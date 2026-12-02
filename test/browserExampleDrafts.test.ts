import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';
import {
    FormDraftStore,
    type FormDraftScope,
    type DraftSelectChoice,
} from '../src/forms/drafts.js';
import { createOwnedCompiler } from './ownedCompiler.js';

type Attachment = { url: string; filename: string; size: number };
type Value = string | null | Attachment[];
const scope: FormDraftScope = {
    extensionId: 'form_example',
    recordId: null,
    parent: null,
};
const upload: Attachment = {
    url: 'https://files.example/uploaded-note.txt',
    filename: 'uploaded-note.txt',
    size: 17,
};

describe('browser example Form drafts', () => {
    it('reconstructs edited fields, completed uploads, and loaded prefills after leaving the screen', () => {
        const visitor = new FormDraftStore<Value>();
        const baseline = {
            title: 'Original title',
            hiddenParent: 'parent_record',
            attachment: [],
        };
        const draft = visitor.open(scope, baseline, ['hiddenParent']);
        visitor.write(draft, 'title', 'Visitor A unsaved draft');
        visitor.write(draft, 'attachment', [upload]);

        // The renderer is reconstructed from the original server payload.
        const restored = visitor.open(scope, baseline, ['hiddenParent']);
        assert.deepEqual(visitor.snapshot(restored), {
            data: {
                title: 'Visitor A unsaved draft',
                hiddenParent: 'parent_record',
                attachment: [upload],
            },
            dirtyFieldIds: ['hiddenParent', 'title', 'attachment'],
        });
        assert.deepEqual(baseline, {
            title: 'Original title',
            hiddenParent: 'parent_record',
            attachment: [],
        });
    });

    it('keeps visitor, record, and parent Portal field drafts independent', () => {
        const a = new FormDraftStore<Value>();
        const b = new FormDraftStore<Value>();
        const recordA = { ...scope, recordId: 'record_a' };
        const recordB = { ...scope, recordId: 'record_b' };
        const parent = {
            portalId: 'portal_example',
            recordId: 'portal_user',
            portalFieldId: 'projects_field',
        };
        const firstChildScope = { ...scope, parent };
        const secondChildScope = {
            ...scope,
            parent: { ...parent, portalFieldId: 'tasks_field' },
        };
        a.write(
            a.open(recordA, { title: 'Original' }, []),
            'title',
            'A record A draft'
        );
        a.write(
            a.open(recordB, { title: 'Original' }, []),
            'title',
            'A record B draft'
        );
        b.write(
            b.open(recordA, { title: 'Original' }, []),
            'title',
            'B record A draft'
        );
        a.write(
            a.open(firstChildScope, { title: null }, []),
            'title',
            'Project draft'
        );
        a.write(
            a.open(secondChildScope, { title: null }, []),
            'title',
            'Task draft'
        );

        assert.equal(
            a.read(a.open(recordA, {}, []), 'title'),
            'A record A draft'
        );
        assert.equal(
            a.read(a.open(recordB, {}, []), 'title'),
            'A record B draft'
        );
        assert.equal(
            b.read(b.open(recordA, {}, []), 'title'),
            'B record A draft'
        );
        assert.equal(
            a.read(a.open(firstChildScope, {}, []), 'title'),
            'Project draft'
        );
        assert.equal(
            a.read(a.open(secondChildScope, {}, []), 'title'),
            'Task draft'
        );
    });

    it('retains newly created select choice metadata and its unsaved selection', () => {
        const visitor = new FormDraftStore<Value>();
        const draft = visitor.open(scope, { category: null }, []);
        const choice: DraftSelectChoice = {
            id: 'choice_example',
            name: 'New choice',
            color: 'blueLight2',
            newOption: true,
        };
        visitor.addChoice(draft, 'category', choice);
        visitor.write(draft, 'category', choice.name);

        const restored = visitor.open(scope, { category: null }, []);
        assert.equal(visitor.read(restored, 'category'), 'New choice');
        assert.deepEqual(visitor.choices(restored, 'category'), [choice]);
        assert.deepEqual(visitor.snapshot(restored)?.dirtyFieldIds, [
            'category',
        ]);
    });

    it('restores the original order of previously added choices when metadata is reused', () => {
        const visitor = new FormDraftStore<Value>();
        const draft = visitor.open(scope, { category: null }, []);
        const delta: DraftSelectChoice = { id: 'sel_delta', name: 'Delta' };
        const epsilon: DraftSelectChoice = {
            id: 'sel_epsilon',
            name: 'Epsilon',
        };
        visitor.addChoice(draft, 'category', delta);
        visitor.addChoice(draft, 'category', epsilon);
        const updated: DraftSelectChoice = { ...delta, color: 'blueLight2' };
        visitor.addChoice(draft, 'category', updated);

        const restored = visitor.open(scope, { category: null }, []);
        assert.deepEqual(visitor.choices(restored, 'category'), [
            updated,
            epsilon,
        ]);
        assert.equal(visitor.revision(restored), 0);
        assert.deepEqual(visitor.snapshot(restored)?.dirtyFieldIds, []);
    });

    it('discards only the saved or explicitly discarded Form and rejects its old asynchronous handle', () => {
        const visitor = new FormDraftStore<Value>();
        const first = visitor.open(
            { ...scope, recordId: 'record_a' },
            { title: 'A original' },
            []
        );
        const second = visitor.open(
            { ...scope, recordId: 'record_b' },
            { title: 'B original' },
            []
        );
        visitor.write(first, 'title', 'A draft');
        visitor.write(second, 'title', 'B draft');
        visitor.discard(first);
        const replacement = visitor.open(
            { ...scope, recordId: 'record_a' },
            { title: 'A saved' },
            []
        );

        assert.equal(visitor.write(first, 'attachment', [upload]), false);
        assert.equal(
            visitor.addChoice(first, 'category', {
                id: 'late_choice',
                name: 'Late choice',
            }),
            false
        );
        assert.deepEqual(visitor.snapshot(replacement), {
            data: { title: 'A saved' },
            dirtyFieldIds: [],
        });
        assert.equal(visitor.read(second, 'title'), 'B draft');
        visitor.discard(first);
        assert.equal(visitor.read(replacement, 'title'), 'A saved');
    });

    it('clears a replaced session or connection without accepting an old upload completion', async () => {
        const visitor = new FormDraftStore<Value>();
        const old = visitor.open(scope, { title: 'Old screen' }, []);
        let finishUpload: (value: Value) => void = () => {
            throw new Error('Upload not started.');
        };
        const pendingUpload = new Promise<Value>((resolve) => {
            finishUpload = resolve;
        });
        const completion = pendingUpload.then((attachment) =>
            visitor.write(old, 'attachment', attachment)
        );
        visitor.write(old, 'title', 'Old unsaved draft');
        visitor.clear();
        const fresh = visitor.open(scope, { title: 'New session screen' }, []);
        finishUpload([upload]);

        assert.equal(await completion, false);
        assert.deepEqual(visitor.snapshot(fresh), {
            data: { title: 'New session screen' },
            dirtyFieldIds: [],
        });
        assert.equal(visitor.snapshot(old), null);
    });

    it('copies native values and schema metadata so callers cannot mutate another render or the save baseline', () => {
        const visitor = new FormDraftStore<Value>();
        const initial = { attachment: [upload] };
        const draft = visitor.open(scope, initial, []);
        const selected: Attachment[] = [
            { ...upload, filename: 'selected.txt' },
        ];
        visitor.write(draft, 'attachment', selected);
        selected[0].filename = 'external mutation.txt';
        const values = visitor.snapshot(draft);
        if (values == null || !Array.isArray(values.data.attachment))
            throw new Error('Expected a native attachment draft.');
        values.data.attachment[0].filename = 'snapshot mutation.txt';
        const choice = { id: 'choice_example', name: 'Created choice' };
        visitor.addChoice(draft, 'category', choice);
        choice.name = 'external choice mutation';
        visitor.choices(draft, 'category')[0].name = 'snapshot choice mutation';

        assert.deepEqual(visitor.read(draft, 'attachment'), [
            { ...upload, filename: 'selected.txt' },
        ]);
        assert.deepEqual(visitor.choices(draft, 'category'), [
            { id: 'choice_example', name: 'Created choice' },
        ]);
        assert.deepEqual(initial, { attachment: [upload] });
    });
});

it('reopens an accepted starter Edit with only newer native field writes dirty', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'sdk-stay-draft-'));
    const compiler = createOwnedCompiler();
    try {
        const outfile = join(directory, 'drafts.mjs');
        await compiler.build({
            entryPoints: [resolve('examples/browser/src/drafts.ts')],
            alias: {
                '@miniextensions/sdk/forms': resolve('src/forms/index.ts'),
            },
            bundle: true,
            platform: 'node',
            format: 'esm',
            outfile,
            logLevel: 'silent',
        });
        const { createBrowserFormDraftStores } = await import(
            pathToFileURL(outfile).href
        );
        const store = createBrowserFormDraftStores().ordinary;
        const record = { ...scope, recordId: 'record_edit' };
        const other = store.open(
            { ...scope, recordId: 'other' },
            { message: 'Other' },
            []
        );
        const draft = store.open(
            record,
            {
                message: 'Before',
                older: 'Prefill',
                repeat: 'Before',
                neighbor: 'Retained',
            },
            ['older']
        );
        const choice = { id: 'choice_saved', name: 'Retain choice metadata' };
        store.addChoice(draft, 'category', choice);
        store.write(draft, 'message', 'Typed');
        store.write(draft, 'repeat', 'Same');
        const submitted = store.revision(draft);
        const submittedFields = store.fieldEditRevisions(draft);
        store.write(draft, 'repeat', 'Intermediate');
        store.write(draft, 'repeat', 'Same');
        store.write(draft, 'neighbor', 'Newer draft');
        const latestFields = store.fieldEditRevisions(draft);
        assert.deepEqual([...submittedFields.keys()], ['message', 'repeat']);
        assert.equal(
            latestFields.get('message'),
            submittedFields.get('message')
        );
        assert.notEqual(
            latestFields.get('repeat'),
            submittedFields.get('repeat')
        );
        assert.notEqual(
            latestFields.get('neighbor'),
            submittedFields.get('neighbor')
        );
        assert.equal(store.markSaved(draft, submitted), false);

        const next = store.reopenSavedEdit(
            draft,
            submitted,
            record,
            {
                message: 'Accepted canonical text',
                older: 'Accepted prefill',
                repeat: 'Accepted repeat',
                neighbor: 'Retained',
            },
            ['category']
        );
        assert.ok(next);
        assert.equal(store.snapshot(draft), null);
        assert.deepEqual(store.snapshot(next), {
            data: {
                message: 'Accepted canonical text',
                older: 'Accepted prefill',
                repeat: 'Same',
                neighbor: 'Newer draft',
            },
            dirtyFieldIds: ['repeat', 'neighbor'],
        });
        assert.deepEqual(store.choices(next, 'category'), [choice]);
        assert.equal(
            store.reopenSavedEdit(draft, submitted, record, {}, []),
            null
        );
        assert.equal(store.open(record, {}, []), next);
        assert.deepEqual(store.snapshot(other), {
            data: { message: 'Other' },
            dirtyFieldIds: [],
        });
    } finally {
        if (!compiler.canCleanup())
            throw new Error('The draft regression compiler did not close.');
        await rm(directory, { recursive: true, force: true });
    }
});
