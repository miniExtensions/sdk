import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, it } from 'node:test';
import type {
    AirtableRecord,
    FormLoadedResult,
    RuntimeAirtableField,
} from '../src/runtime/index.js';
import { createOwnedCompiler } from './ownedCompiler.js';

type Options = {
    columns: readonly {
        fieldId: string;
        airtableField: RuntimeAirtableField;
        displayConfig: unknown;
    }[];
    fields: readonly RuntimeAirtableField[];
    record: AirtableRecord;
    reverseFieldId: string | null;
};
type Prefill = { query: string | null };
let portalDuplicatePrefill: (options: Options) => Prefill | null;
let portalDuplicateOpeningFields: (
    prefill: Prefill,
    page: FormLoadedResult
) => { copiedFieldIds: readonly string[]; retainedFieldIds: readonly string[] };
const compiler = createOwnedCompiler();
let directory: string;
before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'sdk-portal-duplicate-'));
    const outfile = join(directory, 'portal-duplicate.mjs');
    await compiler.build({
        entryPoints: [resolve('examples/browser/src/portalDuplicate.ts')],
        bundle: true,
        platform: 'node',
        format: 'esm',
        outfile,
        logLevel: 'silent',
    });
    ({ portalDuplicatePrefill, portalDuplicateOpeningFields } = await import(
        pathToFileURL(outfile).href
    ));
});
after(async () => {
    if (!compiler.canCleanup())
        throw new Error(
            'The browser Duplicate test compiler may still be running.'
        );
    await rm(directory, { recursive: true, force: true });
});

type Config = Options['fields'][number]['config'];
const column = (
    fieldId: string,
    name: string,
    config: Config = { type: 'singleLineText' } as Config,
    options: { isComputed?: boolean; displayConfig?: unknown } = {}
): Options['columns'][number] => ({
    fieldId,
    airtableField: {
        id: fieldId,
        name,
        config,
        isComputed: options.isComputed,
    } as Options['fields'][number],
    displayConfig: options.displayConfig,
});
const prefill = (
    columns: Options['columns'],
    data: Options['record']['fields'],
    {
        extraFields = [],
        reverseFieldId = null,
    }: { extraFields?: Options['fields']; reverseFieldId?: string | null } = {}
) =>
    portalDuplicatePrefill({
        columns,
        fields: [
            ...columns.map(({ airtableField }) => airtableField),
            ...extraFields,
        ],
        record: { id: 'rec_source', fields: data } as Options['record'],
        reverseFieldId,
    });

it('preserves scalar URL encoding, zero and false while excluding private or ambiguous fields', () => {
    const title = column('title', 'Canonical & title');
    const quantity = column('qty', 'Quantity', { type: 'number' } as Config, {
        displayConfig: { readOnly: true },
    });
    const checked = column('checked', 'Checked', {
        type: 'checkbox',
    } as Config);
    const masked = column('private', 'Private', undefined, {
        displayConfig: { obscurePassword: true },
    });
    const computed = column('formula', 'Calculated', undefined, {
        isComputed: true,
    });
    const ambiguous = column('first', 'Ambiguous');
    const reverse = column('reverse', 'Parent', {
        type: 'multipleRecordLinks',
    } as Config);
    const result = prefill(
        [title, quantity, checked, masked, computed, ambiguous, reverse],
        {
            title: 'A + = & 文\nSecond line',
            qty: 0,
            checked: false,
            private: 'Never copy',
            formula: 'Computed',
            first: 'Ambiguous',
            reverse: ['rec_old'],
            hidden: 'Hidden',
        },
        {
            extraFields: [
                column('second', 'Ambiguous').airtableField,
                column('hidden', 'Hidden').airtableField,
            ],
            reverseFieldId: 'reverse',
        }
    );
    assert(result);
    assert.deepEqual(
        Object.fromEntries(new URLSearchParams(result.query ?? '')),
        {
            'prefill_Canonical & title': 'A + = & 文\nSecond line',
            prefill_Quantity: '0',
            prefill_Checked: 'false',
        }
    );
});

it('refuses each populated multiselect representation rather than copying a partial row', () => {
    const columns = [
        column('title', 'Title'),
        column('multi', 'Tags', { type: 'multipleSelects' } as Config),
    ];
    assert.equal(
        prefill(columns, { title: 'Other scalar', multi: ['A', 'B'] }),
        null
    );
    assert.equal(
        prefill(columns, { title: 'Other scalar', multi: ['A,B'] }),
        null
    );
    assert.equal(
        prefill(columns, { title: 'Other scalar', multi: [] })?.query,
        'prefill_Title=Other+scalar'
    );
});

it('retains only current source fields with effective writable child metadata and no static override', () => {
    const title = column('title', 'Title');
    const notes = column('notes', 'Notes', undefined, {
        displayConfig: { readOnly: true },
    });
    const hidden = column('hidden', 'Hidden target');
    const childReadOnly = column('disabled', 'Read-only target');
    const blank = column('blank', 'Blank projected scalar');
    const stale = column('stale', 'Outside the current source projection');
    const result = prefill([title, notes, hidden, childReadOnly, blank], {
        title: 'Static collision',
        notes: 'Accepted',
        hidden: 'Omitted by child',
        disabled: 'Supplied by child',
        blank: null,
    });
    assert(result);
    const schema = (source: Options['columns'][number], readOnly = false) => ({
        fieldType: source.airtableField.config.type,
        airtableField: source.airtableField,
        miniExtConfig: { readOnly },
    });
    const page = {
        payload: {
            formRecord: {
                type: 'create',
                data: {
                    title: 'Static collision',
                    notes: 'Accepted',
                    disabled: 'Supplied by child',
                },
            },
            formFieldIdsWithUnsavedChanges: ['title', 'notes', 'disabled'],
            fieldIdsInForm: ['title', 'notes', 'disabled', 'blank', 'stale'],
            publicFields: {
                state: {
                    prefillURLParamsForAddingRecords:
                        'prefill_Title=Static+collision',
                },
            },
            fieldIdsToSchemas: {
                title: schema(title),
                notes: schema(notes),
                hidden: schema(hidden),
                disabled: schema(childReadOnly, true),
                blank: schema(blank),
                stale: schema(stale),
            },
        },
    } as unknown as FormLoadedResult;
    assert.deepEqual(portalDuplicateOpeningFields(result, page), {
        copiedFieldIds: ['notes'],
        retainedFieldIds: ['notes', 'blank'],
    });
});

it('counts accepted read-only prefills for dismissal while retaining no editable fields', () => {
    const quantity = column('quantity', 'Quantity', {
        type: 'number',
    } as Config);
    const result = prefill([quantity], { quantity: 17.25 });
    assert(result);
    const page = {
        payload: {
            formRecord: { type: 'create', data: { quantity: 17.25 } },
            formFieldIdsWithUnsavedChanges: ['quantity'],
            fieldIdsInForm: ['quantity'],
            publicFields: { state: {} },
            fieldIdsToSchemas: {
                quantity: {
                    fieldType: 'number',
                    airtableField: quantity.airtableField,
                    miniExtConfig: {
                        readOnly: true,
                        allowPrefillingDisabledField: true,
                    },
                },
            },
        },
    } as unknown as FormLoadedResult;
    assert.deepEqual(portalDuplicateOpeningFields(result, page), {
        copiedFieldIds: ['quantity'],
        retainedFieldIds: [],
    });
});
