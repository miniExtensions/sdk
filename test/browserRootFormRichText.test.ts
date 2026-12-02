import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, it, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';
import {
    createFormFieldBindings,
    type FormFieldBinding,
} from '../src/forms/index.js';
import {
    AirtableFieldType,
    createMiniExtensionsClient,
    type AirtableValue,
    type RuntimeFieldSchema,
} from '../src/runtime/index.js';
import { formSaveOptions, loadedForm } from './formsFixtures.js';
import { createOwnedCompiler } from './ownedCompiler.js';

type RichTextOwner = {
    identity: string;
    isCurrent(): boolean;
    validationTargetChanged?(): void;
};
type Control = {
    node: InstanceType<Window['HTMLDivElement']>;
    read(): AirtableValue;
    write(value: AirtableValue): void;
    setActive?(active: boolean): void;
    validationTarget?(): HTMLElement | null;
    destroy(): void;
};
type EditorProps = {
    value: string | null;
    onValueChange(value: string): void;
    identity: string;
    id: string;
    ariaLabelledBy: string;
};
type EditorModule = {
    mountRichTextEditor(
        host: HTMLDivElement,
        onError: (error: unknown) => void
    ): { render(props: EditorProps): void; destroy(): void };
};

const compiler = createOwnedCompiler();
let directory: string;
let mountBoundRichText: (
    options: {
        binding: FormFieldBinding;
        fieldId: string;
        owner: RichTextOwner;
        changed(): void;
        beforeChange?(): void;
        onError?(error: unknown): void;
    },
    loader: (document: Document) => Promise<EditorModule>
) => Control;
let mountBoundFormField: (
    binding: FormFieldBinding,
    schema: RuntimeFieldSchema,
    changed: () => void,
    address: undefined,
    beforeChange: undefined,
    onError: (error: unknown) => void,
    directRootForm: boolean,
    retainExpiredInput: undefined,
    formLanguage: 'en',
    existingRecord: boolean,
    richTextOwner: RichTextOwner
) => Control;

before(async () => {
    const root = resolve(process.cwd());
    directory = await mkdtemp(join(tmpdir(), 'sdk-root-form-rich-text-'));
    const output = join(directory, 'controls.mjs');
    await compiler.build({
        stdin: {
            contents:
                "export {mountBoundFormField} from './examples/browser/src/fields.ts'; export {mountBoundRichText} from './examples/browser/src/boundRichText.ts';",
            resolveDir: root,
        },
        alias: {
            '@miniextensions/sdk/ui': join(root, 'src/ui/index.ts'),
            '@miniextensions/sdk/forms': join(root, 'src/forms/index.ts'),
            '@miniextensions/sdk/formulas': join(root, 'src/formulas/index.ts'),
            '@miniextensions/sdk': join(root, 'src/runtime/index.ts'),
        },
        bundle: true,
        platform: 'node',
        format: 'esm',
        outfile: output,
        logLevel: 'silent',
    });
    ({ mountBoundFormField, mountBoundRichText } = await import(
        pathToFileURL(output).href
    ));
});
after(async () => {
    if (!compiler.canCleanup())
        throw new Error('Compiler did not close; output directory retained.');
    await rm(directory, { recursive: true, force: true });
});

const notes = 'fld_notes';
const neighbor = 'fld_title';
const visibilityDriver = 'fld_show_notes';
const savedMarkdown = '**Saved** details';
const adjacentDraft = 'Edited adjacent draft';
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

const fixture = (
    test: TestContext,
    {
        value = savedMarkdown,
        direct = true,
        existing = true,
        masked = false,
        readOnly = false,
        computed = false,
    } = {}
) => {
    const window = new Window({
        url: 'https://rich-text.example.test',
        settings: { disableCSSFileLoading: true },
    });
    const globals = {
        document: window.document,
        HTMLElement: window.HTMLElement,
        HTMLInputElement: window.HTMLInputElement,
        HTMLTextAreaElement: window.HTMLTextAreaElement,
        HTMLSelectElement: window.HTMLSelectElement,
        HTMLButtonElement: window.HTMLButtonElement,
    };
    const previous = Object.keys(globals).map(
        (key) =>
            [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
    );
    Object.assign(globalThis, globals);
    const loaded = loadedForm();
    const schema: RuntimeFieldSchema = {
        fieldType: AirtableFieldType.RICH_TEXT,
        airtableField: {
            id: notes,
            name: 'Request notes',
            description: null,
            isComputed: computed,
            isPrimaryField: false,
            config: { type: AirtableFieldType.RICH_TEXT, options: null },
        },
        miniExtConfig: {
            ...(masked ? { obscurePassword: true } : {}),
            ...(readOnly ? { readOnly: true } : {}),
            conditionalFields: {
                logicalOperator: 'and',
                conditions: [
                    {
                        id: 'show_saved_notes',
                        type: 'singleCondition',
                        setting: {
                            type: 'is',
                            fieldType: AirtableFieldType.CHECKBOX,
                            idOrName: { type: 'id', id: visibilityDriver },
                            value: true,
                        },
                    },
                ],
            },
        },
    };
    const schemaNeighbor = loaded.payload.fieldIdsToSchemas[neighbor];
    assert.ok(schemaNeighbor);
    const schemas = {
        [notes]: schema,
        [neighbor]: schemaNeighbor,
        [visibilityDriver]: {
            fieldType: AirtableFieldType.CHECKBOX,
            airtableField: {
                id: visibilityDriver,
                name: 'Show notes',
                description: null,
                isComputed: false,
                isPrimaryField: false,
                config: {
                    type: AirtableFieldType.CHECKBOX,
                    options: { icon: 'check', color: 'greenBright' },
                },
            },
        } satisfies RuntimeFieldSchema,
    };
    loaded.payload.fieldIdsInForm = Object.keys(schemas);
    loaded.payload.fieldIdsToSchemas = schemas;
    loaded.payload.fieldNamesToSchemas = Object.fromEntries(
        Object.values(schemas).map((item) => [item.airtableField.name, item])
    );
    const data = {
        [notes]: value,
        [neighbor]: adjacentDraft,
        [visibilityDriver]: true,
    };
    loaded.payload.formRecord = existing
        ? {
              type: 'edit',
              recordId: 'record_rich_text_synthetic',
              tableId: 'table_projects',
              data,
          }
        : { type: 'create', data };
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    let requests = 0;
    const client = createMiniExtensionsClient({
        apiOrigin: 'https://rich-text.example.test',
        fetch: async () => {
            requests++;
            throw new Error('Unexpected Form transport during presentation');
        },
    });
    const saveOptions = formSaveOptions();
    if (direct) saveOptions.context = { type: 'direct-url' };
    let canWrite = true;
    const owner = createFormFieldBindings({
        client,
        loaded,
        saveOptions,
        getScope: () => ({ ownerId: 'rich-text-synthetic', revision: 0 }),
        canWrite: () => canWrite,
    });
    let isCurrent = true;
    const identity = 'record_rich_text_synthetic:fld_notes';
    let validationTargetChanges = 0;
    const richTextOwner = {
        identity,
        isCurrent: () => isCurrent,
        validationTargetChanged: () => validationTargetChanges++,
    };
    const controls: Control[] = [];
    const errors: unknown[] = [];
    test.after(async () => {
        try {
            for (const control of controls) control.destroy();
            owner.destroy();
            assert.deepEqual(errors, []);
            assert.equal(requests, 0);
        } finally {
            for (const [key, descriptor] of previous)
                if (descriptor)
                    Object.defineProperty(globalThis, key, descriptor);
                else Reflect.deleteProperty(globalThis, key);
            await window.happyDOM.close();
        }
    });
    const owned = owner.field(notes);
    const writes: AirtableValue[] = [];
    const binding: FormFieldBinding = {
        ...owned,
        setValue(value) {
            writes.push(value);
            return owned.setValue(value);
        },
    };
    const mountFallback = (fieldId: typeof notes | typeof neighbor) => {
        const control = mountBoundFormField(
            fieldId === notes ? binding : owner.field(fieldId),
            schemas[fieldId],
            () => {},
            undefined,
            undefined,
            (error) => errors.push(error),
            direct,
            undefined,
            'en',
            existing,
            richTextOwner
        );
        controls.push(control);
        window.document.body.append(control.node);
        control.setActive?.(true);
        return control;
    };
    const mountEditor = (beforeChange?: () => void) => {
        let resolveModule!: (value: EditorModule) => void;
        const module = new Promise<EditorModule>((resolve) => {
            resolveModule = resolve;
        });
        const mounts: {
            textbox: HTMLElement;
            renders: EditorProps[];
            destroys: number;
            fail(error: unknown): void;
        }[] = [];
        let loads = 0;
        let changes = 0;
        const control = mountBoundRichText(
            {
                binding,
                fieldId: notes,
                owner: richTextOwner,
                changed: () => changes++,
                beforeChange,
                onError: (error) => errors.push(error),
            },
            (document) => {
                assert.equal(document, window.document);
                loads++;
                return module;
            }
        );
        controls.push(control);
        window.document.body.append(control.node);
        control.setActive?.(true);
        return {
            control,
            mounts,
            loads: () => loads,
            changes: () => changes,
            resolve: async () => {
                resolveModule({
                    mountRichTextEditor(host, fail) {
                        const textbox = host.ownerDocument.createElement('div');
                        textbox.tabIndex = 0;
                        textbox.setAttribute('role', 'textbox');
                        textbox.setAttribute('contenteditable', 'true');
                        host.append(textbox);
                        const state = {
                            textbox,
                            renders: [] as EditorProps[],
                            destroys: 0,
                            fail,
                        };
                        mounts.push(state);
                        return {
                            render(props) {
                                state.renders.push(props);
                                textbox.id = props.id;
                                textbox.setAttribute(
                                    'aria-labelledby',
                                    props.ariaLabelledBy
                                );
                            },
                            destroy() {
                                state.destroys++;
                                textbox.remove();
                            },
                        };
                    },
                });
                await settle();
            },
        };
    };
    return {
        window,
        loaded,
        owner,
        owned,
        identity,
        writes,
        errors,
        validationTargetChanges: () => validationTargetChanges,
        mountEditor,
        mountFallback,
        retire() {
            isCurrent = false;
        },
        makeReadOnly() {
            canWrite = false;
            owner.refresh();
            assert.equal(owned.getSnapshot().canEdit, false);
        },
        conceal() {
            assert.equal(
                owner.field(visibilityDriver).setValue(false).accepted,
                true
            );
            assert.equal(owned.getSnapshot().visibility.type, 'hidden');
        },
        draft() {
            const draft = owner.controller.getState().draft;
            assert.ok(draft);
            return draft;
        },
    };
};

it('passes saved Markdown and its accessible title to the editor without dirtying the fields on mount, focus, echo or cleanup', async (test) => {
    const h = fixture(test);
    const editor = h.mountEditor();
    await editor.resolve();
    assert.equal(editor.loads(), 1);
    assert.equal(editor.mounts.length, 1);
    const [mount] = editor.mounts;
    const props = mount.renders.at(-1);
    assert.ok(props);
    assert.equal(props.value, savedMarkdown);
    assert.ok(props.identity.includes(h.identity));
    assert.equal(
        h.window.document
            .getElementById(props.ariaLabelledBy)
            ?.textContent?.trim(),
        'Request notes'
    );
    mount.textbox.focus();
    assert.equal(h.window.document.activeElement, mount.textbox);
    mount.textbox.blur();
    props.onValueChange(savedMarkdown);
    editor.control.write(savedMarkdown);
    assert.deepEqual(h.draft().dirtyFieldIds, []);
    assert.equal(h.draft().data[notes], savedMarkdown);
    assert.equal(h.draft().data[neighbor], adjacentDraft);
    assert.equal(editor.control.read(), savedMarkdown);
    editor.control.destroy();
    props.onValueChange('Late callback after cleanup');
    assert.equal(mount.destroys, 1);
    assert.deepEqual(h.writes, []);
    assert.equal(editor.changes(), 0);
    assert.deepEqual(h.draft().dirtyFieldIds, []);
});

it('exposes only the current mounted editor as the validation target', async (test) => {
    const h = fixture(test);
    const editor = h.mountEditor();
    const decoy = h.window.document.createElement('div');
    decoy.setAttribute('role', 'textbox');
    decoy.setAttribute('contenteditable', 'true');
    editor.control.node.prepend(decoy);
    assert.equal(editor.control.validationTarget?.(), null);
    assert.equal(h.validationTargetChanges(), 0);

    await editor.resolve();
    await h.window.happyDOM.waitUntilComplete();
    const [{ textbox }] = editor.mounts;
    assert.equal(textbox.isConnected, true);
    assert.equal(editor.control.validationTarget?.(), textbox);
    assert.equal(h.validationTargetChanges(), 1);
    editor.control.write(savedMarkdown);
    await settle();
    assert.equal(h.validationTargetChanges(), 1);
    assert.equal(h.window.document.activeElement, h.window.document.body);

    h.retire();
    assert.equal(textbox.isConnected, true);
    assert.equal(editor.control.validationTarget?.(), null);
    editor.control.destroy();
    assert.equal(textbox.isConnected, false);
    assert.equal(editor.control.validationTarget?.(), null);
    assert.deepEqual(h.draft().dirtyFieldIds, []);
    assert.deepEqual(h.writes, []);
});

it('keeps editor failures local and rejects further writes from the failed editor', async (test) => {
    const h = fixture(test);
    const editor = h.mountEditor();
    await editor.resolve();
    const [mount] = editor.mounts;
    const props = mount.renders.at(-1);
    assert.ok(props);
    mount.fail(new Error('Synthetic editor failure'));
    assert.equal(editor.control.validationTarget?.(), null);
    assert.equal(
        editor.control.node.querySelector('[role="status"]')?.textContent,
        'The Rich Text editor is unavailable.'
    );
    props.onValueChange('Late callback from failed editor');
    assert.deepEqual(h.writes, []);
    assert.deepEqual(h.errors, []);
    assert.deepEqual(h.draft().dirtyFieldIds, []);
});

it('writes exact editor Markdown once and leaves only the edited Rich Text dirty', async (test) => {
    const h = fixture(test, { value: 'Saved details' });
    const editor = h.mountEditor();
    await editor.resolve();
    const [mount] = editor.mounts;
    const props = mount.renders.at(-1);
    assert.ok(props);
    props.onValueChange(savedMarkdown);
    editor.control.write(savedMarkdown);
    const echo = mount.renders.at(-1);
    assert.ok(echo);
    assert.equal(echo.value, savedMarkdown);
    assert.equal(echo.identity, props.identity);
    echo.onValueChange(savedMarkdown);
    assert.deepEqual(h.writes, [savedMarkdown]);
    assert.equal(editor.changes(), 1);
    assert.equal(editor.control.read(), savedMarkdown);
    assert.deepEqual(h.draft().dirtyFieldIds, [notes]);
    assert.equal(h.draft().data[neighbor], adjacentDraft);
});

it('rejects a format callback when beforeChange replaces the accepted value', async (test) => {
    const h = fixture(test);
    const newer = '**Newly accepted** notes';
    const editor = h.mountEditor(() => {
        assert.equal(h.owned.setValue(newer).accepted, true);
    });
    await editor.resolve();
    const [mount] = editor.mounts;
    const props = mount.renders.at(-1);
    assert.ok(props);
    props.onValueChange('Obsolete selection');
    assert.equal(h.owned.getSnapshot().value, newer);
    assert.equal(mount.renders.at(-1)?.value, newer);
    assert.deepEqual(h.writes, []);
    assert.equal(editor.changes(), 0);
});

it('fences an earlier editor callback after a same-owner accepted value replacement', async (test) => {
    const h = fixture(test);
    const editor = h.mountEditor();
    await editor.resolve();
    const [mount] = editor.mounts;
    const earlier = mount.renders.at(-1);
    assert.ok(earlier);
    assert.equal(h.owned.setValue('Replacement notes').accepted, true);
    earlier.onValueChange('Obsolete formatted notes');
    assert.equal(h.owned.getSnapshot().value, 'Replacement notes');
    assert.deepEqual(h.writes, []);
    assert.equal(editor.changes(), 0);
    const latest = mount.renders.at(-1);
    assert.ok(latest);
    assert.equal(latest.value, 'Replacement notes');
    assert.equal(latest.identity, earlier.identity);
    latest.onValueChange('**Replacement** notes');
    assert.deepEqual(h.writes, ['**Replacement** notes']);
    assert.equal(editor.changes(), 1);
    assert.equal(h.owned.getSnapshot().value, '**Replacement** notes');
    assert.deepEqual(h.draft().dirtyFieldIds, [notes]);
});

for (const lost of ['ownership', 'editability'] as const) {
    it(`rejects a format callback when beforeChange revokes ${lost}`, async (test) => {
        const h = fixture(test);
        const editor = h.mountEditor(
            lost === 'ownership' ? h.retire : h.makeReadOnly
        );
        await editor.resolve();
        const [mount] = editor.mounts;
        const props = mount.renders.at(-1);
        assert.ok(props);
        props.onValueChange('Obsolete draft');
        assert.equal(mount.destroys, 1);
        assert.equal(h.owned.getSnapshot().value, savedMarkdown);
        assert.deepEqual(h.draft().dirtyFieldIds, []);
        assert.deepEqual(h.writes, []);
        assert.equal(editor.changes(), 0);
    });
}

it('retires a mounted editor with its binding and refuses callbacks held by the replaced owner', async (test) => {
    const h = fixture(test);
    const editor = h.mountEditor();
    await editor.resolve();
    const [mount] = editor.mounts;
    const props = mount.renders.at(-1);
    assert.ok(props);
    const accepted = structuredClone(h.loaded);
    accepted.payload.formRecord.data[notes] = 'Reopened newer notes';
    h.retire();
    assert.equal(
        await h.owner.reload({ dirty: 'discard', read: async () => accepted }),
        true
    );
    assert.equal(h.owned.getSnapshot().retired, true);
    props.onValueChange('Callback from the retired binding');
    assert.equal(mount.destroys, 1);
    assert.deepEqual(h.writes, []);
    assert.equal(editor.changes(), 0);
    assert.equal(h.draft().data[notes], 'Reopened newer notes');
    assert.deepEqual(h.draft().dirtyFieldIds, []);
});

for (const exit of ['concealment', 'retirement'] as const) {
    it(`drops a late editor module after ${exit}`, async (test) => {
        const h = fixture(test);
        const editor = h.mountEditor();
        await settle();
        assert.equal(editor.loads(), 1);
        if (exit === 'concealment') h.conceal();
        else h.retire();
        await editor.resolve();
        assert.deepEqual(editor.mounts, []);
        assert.deepEqual(h.writes, []);
        assert.equal(editor.changes(), 0);
        assert.equal(h.draft().data[notes], savedMarkdown);
        assert.equal(h.owned.getSnapshot().dirty, false);
    });
}

for (const route of [
    'plain',
    'child',
    'create',
    'masked',
    'read-only',
    'computed',
] as const) {
    it(`keeps ${route} controls on the ordinary fallback without loading the Rich Text editor`, async (test) => {
        const h = fixture(test, {
            direct: route !== 'child',
            existing: route !== 'create',
            masked: route === 'masked',
            readOnly: route === 'read-only',
            computed: route === 'computed',
        });
        const control = h.mountFallback(route === 'plain' ? neighbor : notes);
        await settle();
        assert.equal(
            control.node.querySelector('[contenteditable="true"]'),
            null
        );
        assert.equal(
            h.window.document.querySelector(
                'link[href$="/rich-text-editor.css"]'
            ),
            null
        );
        assert.deepEqual(h.errors, []);
        if (route === 'plain') {
            const input = control.node.querySelector(
                'input[data-field-id="fld_title"]'
            );
            assert.ok(input instanceof h.window.HTMLInputElement);
            assert.equal(input.value, adjacentDraft);
            input.value = 'Updated plain text';
            input.dispatchEvent(new h.window.Event('input', { bubbles: true }));
            assert.equal(h.draft().data[neighbor], 'Updated plain text');
            assert.deepEqual(h.draft().dirtyFieldIds, [neighbor]);
        } else {
            const input = control.node.querySelector(
                'textarea[data-field-id="fld_notes"]'
            );
            assert.ok(input instanceof h.window.HTMLTextAreaElement);
            assert.deepEqual(h.draft().dirtyFieldIds, []);
        }
    });
}
