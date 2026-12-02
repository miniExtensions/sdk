import assert from 'node:assert/strict';
import { after, before, describe, it, type TestContext } from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createOwnedCompiler } from './ownedCompiler.js';
import { Window } from 'happy-dom';
import {
    AirtableFieldType,
    createMiniExtensionsClient,
    type AirtableValue,
    type ListPortalLinkedRecordsResult,
    type RuntimeAirtableField,
    type RuntimeLinkedRecordDetailField,
    type UpdateGridCellInput,
} from '../src/runtime/index.js';
import type { PortalCollectionSnapshot } from '../src/portals/index.js';
import {
    lookupPortalPage,
    portalListPage,
    portalPage,
} from './portalFixtures.js';

const root = resolve(process.cwd());
const compiler = createOwnedCompiler();
// Exact synthetic identities/values from the peer's seven diagnostic fixtures.
const fieldId = 'fld_synthetic_title';
const tableId = 'table_children';
const recordId = 'rec_synthetic_child';
const permittedValue = 'Synthetic permitted value';
const editedValue = 'Synthetic edited value';
let directory: string;
let revision = 0;

type SnapshotObservationContext = {
    scope: { ownerId: string; revision: number };
    client: ReturnType<typeof createMiniExtensionsClient>;
    view: { node: HTMLElement };
    window: Window;
};
type SnapshotObserver = (
    snapshot: PortalCollectionSnapshot,
    context: SnapshotObservationContext
) => void;

before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'sdk-portal-detail-identity-'));
    const portalsEntry = join(root, 'src/portals/index.ts');
    const observedPortals = join(directory, 'observed-portals.ts');
    // Keep the actual SDK collection and its gates. Observe only its accepted
    // read result, after snapshot cloning, so a getter measures presentation.
    await writeFile(
        observedPortals,
        `import * as actual from ${JSON.stringify(portalsEntry)};
export * from ${JSON.stringify(portalsEntry)};
export function createPortalCollection(...args) {
    const collection = actual.createPortalCollection(...args);
    return Object.freeze({
        ...collection,
        async readFirst(...inputs) {
            const outcome = await collection.readFirst(...inputs);
            if (outcome.type === 'loaded')
                globalThis.__portalSummarySnapshotObserver?.(outcome.snapshot);
            return outcome;
        },
    });
}
`
    );
    // Run the actual starter/SDK with a synthetic HTTP boundary and this
    // test-only observation seam; all other collection methods stay actual.
    await compiler.build({
        entryPoints: [join(root, 'examples/browser/src/portal.ts')],
        alias: {
            '@miniextensions/sdk/auth': join(root, 'src/auth/index.ts'),
            '@miniextensions/sdk/ui': join(root, 'src/ui/index.ts'),
            '@miniextensions/sdk/forms': join(root, 'src/forms/index.ts'),
            '@miniextensions/sdk/portals': observedPortals,
            '@miniextensions/sdk/formulas': join(root, 'src/formulas/index.ts'),
            '@miniextensions/sdk': join(root, 'src/runtime/index.ts'),
        },
        bundle: true,
        platform: 'node',
        format: 'esm',
        outfile: join(directory, 'portal.mjs'),
        logLevel: 'silent',
    });
});
after(async () => {
    if (!compiler.canCleanup()) {
        throw new Error(
            'Cannot clean up while compiler children may still be running.'
        );
    }
    await rm(directory, { recursive: true, force: true });
});

const physicalField = (): RuntimeAirtableField => ({
    id: fieldId,
    name: 'Synthetic title',
    description: null,
    isComputed: false,
    isPrimaryField: false,
    config: { type: AirtableFieldType.SINGLE_LINE_TEXT, options: null },
});
const detailField = (): RuntimeLinkedRecordDetailField => ({
    fieldId,
    fieldName: 'Synthetic title',
    titleOverride: null,
    isHidden: false,
    fieldIsInEditingChildForm: true,
    childFormField: {
        idOrName: { type: 'id', id: fieldId },
        config: {
            type: AirtableFieldType.SINGLE_LINE_TEXT,
            config: { readOnly: false },
        },
    },
    miniExtConfig: { readOnly: false },
});
const listPage = (): ListPortalLinkedRecordsResult =>
    portalListPage({
        recordIds: [recordId],
        customViewDetailFields: { fld_children: [detailField()] },
        tableIdsToLinkedTableStates: {
            [tableId]: {
                airtableFields: [physicalField()],
                recordIdsToAirtableRecords: {
                    [recordId]: {
                        id: recordId,
                        fields: {
                            [fieldId]: permittedValue,
                        },
                    },
                },
            },
        },
    });
const details = (page: ListPortalLinkedRecordsResult) => {
    assert.ok(page.customViewDetailFields);
    return page.customViewDetailFields.fld_children!;
};
const suppliedChild = (): NonNullable<
    RuntimeLinkedRecordDetailField['childFormField']
> => ({
    idOrName: { type: 'id', id: fieldId },
    config: {
        type: AirtableFieldType.SINGLE_LINE_TEXT,
        config: { readOnly: false },
    },
});

const mount = async (
    test: TestContext,
    returned: ListPortalLinkedRecordsResult,
    page = portalPage({ disableInlineEdit: false }),
    observeSnapshot?: SnapshotObserver,
    expectedRows: number | null = 1,
    viewportWidth = 1024
) => {
    const window = new Window({
        url: 'https://app.example.test',
        width: viewportWidth,
        settings: {
            disableCSSFileLoading: true,
            disableJavaScriptFileLoading: true,
        },
    });
    function Option(text = '', value = '') {
        const option = window.document.createElement('option');
        option.textContent = text;
        option.value = value;
        return option;
    }
    let observationContext: SnapshotObservationContext | undefined;
    const globals = {
        document: window.document,
        location: window.location,
        HTMLElement: window.HTMLElement,
        HTMLInputElement: window.HTMLInputElement,
        HTMLSelectElement: window.HTMLSelectElement,
        HTMLButtonElement: window.HTMLButtonElement,
        Option,
        __portalSummarySnapshotObserver: (
            snapshot: PortalCollectionSnapshot
        ) => {
            if (observationContext !== undefined)
                observeSnapshot?.(snapshot, observationContext);
        },
    };
    const previous = Object.keys(globals).map(
        (key) =>
            [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
    );
    Object.assign(globalThis, globals);
    let destroyView = () => {};
    test.after(async () => {
        destroyView();
        for (const [key, descriptor] of previous) {
            if (descriptor === undefined)
                Reflect.deleteProperty(globalThis, key);
            else Object.defineProperty(globalThis, key, descriptor);
        }
        await window.happyDOM.close();
    });
    const { createPortalView } = await import(
        `${pathToFileURL(join(directory, 'portal.mjs')).href}?case=${++revision}`
    );
    const saves: UpdateGridCellInput[] = [];
    const routes: string[] = [];
    const failures: unknown[] = [];
    const statusMessages: string[] = [];
    const client = createMiniExtensionsClient({
        apiOrigin: 'https://sdk.example.test',
        session: { visitor: 'synthetic-detail-owner' },
        fetch: async (input, init) => {
            const url = new URL(String(input));
            const route = url.searchParams.get('route') ?? url.pathname;
            routes.push(route);
            if (route === 'fetchRecordsForLinkedTableOnPortal')
                return new Response(JSON.stringify(returned));
            if (route === '/api/trpc/airtable.updatePortalRecord') {
                const save = JSON.parse(
                    String(init?.body)
                ) as UpdateGridCellInput;
                saves.push(structuredClone(save));
                return new Response(
                    JSON.stringify({
                        result: {
                            data: {
                                record: {
                                    id: recordId,
                                    fields: {
                                        [save.recordFieldId]: save.value,
                                    },
                                },
                                auditTrail: null,
                                auditTrails: [],
                            },
                        },
                    })
                );
            }
            if (route === '/api/trpc/airtable.getUserRecord')
                return new Response(
                    JSON.stringify({
                        result: {
                            data: {
                                id: page.payload.formRecord.recordId,
                                fields: page.payload.formRecord.data,
                            },
                        },
                    })
                );
            throw new Error(`Unexpected synthetic route: ${route}`);
        },
    });
    const actions: Promise<void>[] = [];
    const scope = { ownerId: 'detail-owner', revision: 0 };
    const view = createPortalView({
        page,
        client,
        initialCriteria: {
            selectedCustomViewId: 'view_example',
            searchTerm: null,
            sortFieldsByEndUser: null,
            filtersByEndUser: null,
            searchParamsMap: {},
            supportsEndUserSortCleanup: true,
            supportsEndUserFilterCleanup: true,
        },
        getScope: () => scope,
        run: (
            _description: string,
            action: (context: {
                client: typeof client;
                signal: AbortSignal;
                current(): boolean;
            }) => Promise<void>
        ) => {
            const pending = Promise.resolve()
                .then(() =>
                    action({
                        client,
                        signal: new AbortController().signal,
                        current: () => view.node.isConnected,
                    })
                )
                .catch((error: unknown) => {
                    failures.push(error);
                });
            actions.push(pending);
            return pending;
        },
        status: (message: string) => {
            statusMessages.push(message);
        },
        confirm: async () => false,
        openChild: () => {
            throw new Error('Unexpected synthetic child open.');
        },
    });
    observationContext = { scope, client, view, window };
    window.document.body.append(view.node);
    destroyView = () => view.destroy();
    // The example is dynamically bundled; recover its public DOM node type so
    // button queries retain their native click/textContent types under strict TS.
    const node: HTMLElement = view.node;
    const buttons = (title: string) =>
        Array.from(node.querySelectorAll('button')).filter(
            (button) => button.textContent?.trim() === title
        );
    const click = async (title: string) => {
        const matches = buttons(title);
        assert.equal(matches.length, 1, `Expected one actual ${title} control`);
        matches[0]!.click();
        await Promise.all(actions);
    };
    await click('Load records');
    assert.deepEqual(failures, []);
    if (expectedRows !== null)
        assert.equal(
            view.node.querySelectorAll('tbody tr').length,
            expectedRows
        );
    return {
        window,
        view,
        page,
        saves,
        routes,
        failures,
        statusMessages,
        buttons,
        click,
        settle: () => Promise.all(actions),
    };
};

const editAndSave = async (
    test: TestContext,
    returned: ListPortalLinkedRecordsResult
) => {
    const untouched = structuredClone(returned);
    const fixture = await mount(test, returned);
    await fixture.click('Edit cell');
    const input = fixture.view.node.querySelector(
        `input[data-field-id="${fieldId}"]`
    );
    assert.ok(input instanceof fixture.window.HTMLInputElement);
    assert.equal(input.value, permittedValue);
    input.value = editedValue;
    input.dispatchEvent(new fixture.window.Event('input', { bubbles: true }));
    const form = input.closest('form');
    assert.ok(form);
    form.dispatchEvent(
        new fixture.window.Event('submit', { bubbles: true, cancelable: true })
    );
    // The submit listener synchronously records its action before the first await.
    await fixture.settle();
    assert.deepEqual(fixture.failures, []);
    assert.equal(fixture.saves.length, 1);
    const save = fixture.saves[0]!;
    assert.equal(
        save.portalExtensionAccessToken,
        fixture.page.payload.extensionAccessToken
    );
    assert.equal(save.portalFieldId, 'fld_children');
    assert.equal(save.recordId, recordId);
    assert.equal(save.recordFieldId, fieldId);
    assert.equal(save.selectedCustomViewId, 'view_example');
    assert.equal(save.value, editedValue);
    assert.equal(
        fixture.routes.filter(
            (route) => route === 'fetchRecordsForLinkedTableOnPortal'
        ).length,
        1
    );
    assert.equal(
        fixture.routes.filter(
            (route) => route === '/api/trpc/airtable.getUserRecord'
        ).length,
        1
    );
    assert.deepEqual(
        returned,
        untouched,
        'Returned native values and metadata stay untouched'
    );
};

const refuseDetail = async (
    test: TestContext,
    returned: ListPortalLinkedRecordsResult
) => {
    const untouched = structuredClone(returned);
    const fixture = await mount(test, returned);
    const node: HTMLElement = fixture.view.node;
    assert.equal(fixture.buttons('Edit cell').length, 0);
    assert.equal(node.querySelector(`input[data-field-id="${fieldId}"]`), null);
    assert.equal(node.textContent?.includes(permittedValue), false);
    assert.equal(node.outerHTML.includes(permittedValue), false);
    for (const control of node.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement
    >('input, textarea'))
        assert.equal(control.value.includes(permittedValue), false);
    assert.deepEqual(fixture.saves, []);
    assert.deepEqual(fixture.routes, ['fetchRecordsForLinkedTableOnPortal']);
    assert.deepEqual(fixture.failures, []);
    assert.deepEqual(returned, untouched);
};

type PeerCase = {
    number: number;
    name: string;
    accepted: boolean;
    change(detail: RuntimeLinkedRecordDetailField): void;
};
const peerCases: PeerCase[] = [
    {
        number: 1,
        name: 'supplied child ID mismatches the physical field',
        accepted: false,
        change(detail) {
            detail.childFormField = {
                ...suppliedChild(),
                idOrName: {
                    type: 'id',
                    id: 'fld_different_synthetic_field',
                },
            };
        },
    },
    {
        number: 2,
        name: 'supplied child uses the mismatched name selector',
        accepted: false,
        change(detail) {
            detail.childFormField = {
                ...suppliedChild(),
                idOrName: { type: 'name', name: 'Different synthetic title' },
            };
        },
    },
    {
        number: 3,
        name: 'supplied child has no idOrName',
        accepted: false,
        change(detail) {
            const child = suppliedChild();
            Reflect.deleteProperty(child, 'idOrName');
            detail.childFormField = child;
        },
    },
    {
        number: 4,
        name: 'supplied child NUMBER type mismatches SINGLE_LINE_TEXT',
        accepted: false,
        change(detail) {
            detail.childFormField = {
                idOrName: { type: 'id', id: fieldId },
                config: {
                    type: AirtableFieldType.NUMBER,
                    config: { readOnly: false },
                },
            };
        },
    },
    {
        number: 5,
        name: 'membership false and null child preserves returned-config fallback',
        accepted: true,
        change(detail) {
            detail.fieldIsInEditingChildForm = false;
            detail.childFormField = null;
        },
    },
    {
        number: 6,
        name: 'membership false retains the matching supplied child',
        accepted: true,
        change(detail) {
            detail.fieldIsInEditingChildForm = false;
        },
    },
    {
        number: 7,
        name: 'missing membership flag retains the matching supplied child',
        accepted: true,
        change(detail) {
            Reflect.deleteProperty(detail, 'fieldIsInEditingChildForm');
        },
    },
];

describe('actual starter exact seven peer Portal detail diagnostics', () => {
    it('keeps the unmodified peer baseline Edit and native Save', async (test) => {
        await editAndSave(test, listPage());
    });
    for (const peer of peerCases) {
        it(`peer ${peer.number}: ${peer.name}`, async (test) => {
            const returned = listPage();
            peer.change(details(returned)[0]!);
            if (peer.accepted) await editAndSave(test, returned);
            else await refuseDetail(test, returned);
        });
    }
});

describe('Portal row summaries use returned display policy', () => {
    it('formats physical Percent and Currency cells without changing stored values', async (test) => {
        const returned = listPage();
        const state = returned.tableIdsToLinkedTableStates[tableId]!;
        const francs = {
            type: AirtableFieldType.CURRENCY,
            options: { symbol: 'CHF', precision: 2 },
        } as const;
        const euros = {
            type: AirtableFieldType.CURRENCY,
            options: { symbol: '€', precision: 3 },
        } as const;
        const columns = [
            { id: 'fld_tenths', name: 'Tenths', precision: 1, value: 0.126 },
            { id: 'fld_whole', name: 'Whole', precision: 0, value: 0.126 },
            { id: 'fld_number', name: 'Number', value: 0.126 },
            { id: 'fld_zero', name: 'Zero', precision: 0, value: 0 },
            { id: 'fld_blank', name: 'Blank', precision: 1, value: null },
            {
                id: 'fld_masked',
                name: 'Masked',
                precision: 1,
                value: 0.875,
                masked: true,
            },
            { id: 'fld_chf', name: 'CHF', config: francs, value: 12.345 },
            { id: 'fld_eur', name: 'EUR', config: euros, value: 12.345 },
            { id: 'fld_raw_amount', name: 'Raw amount', value: 12.345 },
            { id: 'fld_chf_zero', name: 'Zero CHF', config: francs, value: 0 },
            {
                id: 'fld_eur_blank',
                name: 'Blank EUR',
                config: euros,
                value: null,
            },
            {
                id: 'fld_masked_eur',
                name: 'Masked EUR',
                config: euros,
                value: 98.765,
                masked: true,
            },
            {
                id: 'fld_text_amount',
                name: 'Raw text amount',
                config: francs,
                value: '12.345',
            },
        ];
        state.airtableFields = columns.map(
            ({ id, name, precision, config }): RuntimeAirtableField => {
                const field = { ...physicalField(), id, name };
                if (config) return { ...field, config };
                return precision === undefined
                    ? {
                          ...field,
                          config: {
                              type: AirtableFieldType.NUMBER,
                              options: { precision: 0 },
                          },
                      }
                    : {
                          ...field,
                          config: {
                              type: AirtableFieldType.PERCENT,
                              options: { precision },
                          },
                      };
            }
        );
        state.recordIdsToAirtableRecords[recordId]!.fields = Object.fromEntries(
            columns.map(({ id, value }) => [id, value])
        );
        returned.customViewDetailFields!.fld_children = columns.map(
            ({ id, name, masked }) => ({
                ...detailField(),
                fieldId: id,
                fieldName: name,
                childFormField: null,
                fieldIsInEditingChildForm: false,
                miniExtConfig: masked ? { obscurePassword: true } : {},
            })
        );
        const before = structuredClone(returned);
        const fixture = await mount(test, returned);
        const node: HTMLElement = fixture.view.node;
        const table = node.querySelector('table');
        assert.ok(table);
        assert.deepEqual(
            Array.from(
                table.querySelectorAll('thead th'),
                (cell) => cell.textContent
            ),
            [...columns.map(({ name }) => name), 'Actions']
        );
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(fixture.saves, []);
        assert.deepEqual(returned, before);
        const cells = Array.from(table.querySelectorAll('tbody td')).slice(
            0,
            columns.length
        );
        assert.deepEqual(
            cells.map((cell) =>
                Array.from(cell.childNodes)
                    .filter((node) => node.nodeType === 3)
                    .map((node) => node.textContent)
                    .join('')
            ),
            [
                '12.6%',
                '13%',
                '0.126',
                '0%',
                '',
                '••••••••',
                'CHF12.35',
                '€12.345',
                '12.345',
                'CHF0.00',
                '',
                '••••••••',
                '12.345',
            ]
        );
    });

    const cases: {
        name: string;
        config: unknown;
        numeric?: boolean;
        value: AirtableValue;
        expected: string;
    }[] = [
        {
            name: 'text obscurePassword',
            config: { obscurePassword: true },
            value: permittedValue,
            expected: '••••••••',
        },
        {
            name: 'text login mask',
            config: { maskPasswordOnLoginScreen: true },
            value: permittedValue,
            expected: '••••••••',
        },
        {
            name: 'Number obscurePassword and zero',
            config: { obscurePassword: true },
            numeric: true,
            value: 0,
            expected: '••••••••',
        },
        {
            name: 'Number login mask',
            config: { maskPasswordOnLoginScreen: true },
            numeric: true,
            value: 1234,
            expected: '••••••••',
        },
        {
            name: 'masked empty text',
            config: { obscurePassword: true },
            value: '',
            expected: '••••••••',
        },
        {
            name: 'masked null Number',
            config: { maskPasswordOnLoginScreen: true },
            numeric: true,
            value: null,
            expected: '••••••••',
        },
        {
            name: 'malformed obscurePassword',
            config: { obscurePassword: 'false' },
            value: permittedValue,
            expected: 'Value unavailable',
        },
        {
            name: 'malformed login mask',
            config: { maskPasswordOnLoginScreen: null },
            numeric: true,
            value: 1234,
            expected: 'Value unavailable',
        },
        {
            name: 'malformed flag alongside a true mask',
            config: { obscurePassword: true, maskPasswordOnLoginScreen: [] },
            value: permittedValue,
            expected: 'Value unavailable',
        },
        {
            name: 'explicit false flags',
            config: {
                obscurePassword: false,
                maskPasswordOnLoginScreen: false,
            },
            numeric: true,
            value: 42,
            expected: '42',
        },
        {
            name: 'absent display configuration',
            config: undefined,
            value: permittedValue,
            expected: permittedValue,
        },
        {
            name: 'null display configuration',
            config: null,
            numeric: true,
            value: 0,
            expected: '0',
        },
    ];
    for (const example of cases) {
        it(`keeps ${example.name} presentation separate from native data and child writes`, async (test) => {
            const returned = listPage();
            const detail = details(returned)[0]!;
            detail.miniExtConfig =
                example.config as RuntimeLinkedRecordDetailField['miniExtConfig'];
            if (example.numeric) {
                returned.tableIdsToLinkedTableStates[
                    tableId
                ]!.airtableFields[0] = {
                    ...physicalField(),
                    config: {
                        type: AirtableFieldType.NUMBER,
                        options: { precision: 0 },
                    },
                };
                detail.childFormField = {
                    idOrName: { type: 'id', id: fieldId },
                    config: {
                        type: AirtableFieldType.NUMBER,
                        config: { readOnly: false },
                    },
                };
            }
            returned.tableIdsToLinkedTableStates[
                tableId
            ]!.recordIdsToAirtableRecords[recordId]!.fields[fieldId] =
                example.value;
            const untouched = structuredClone(returned);
            const fixture = await mount(test, returned);
            const cell = fixture.view.node.querySelector('tbody td');
            assert.ok(cell);
            assert.equal(cell.textContent, `${example.expected}Edit cell`);
            assert.equal(cell.title, '');
            if (
                example.value === permittedValue &&
                example.expected !== permittedValue
            ) {
                assert.equal(
                    fixture.view.node.textContent.includes(permittedValue),
                    false
                );
                assert.equal(
                    fixture.view.node.outerHTML.includes(permittedValue),
                    false
                );
            }
            assert.deepEqual(fixture.saves, []);
            assert.deepEqual(fixture.routes, [
                'fetchRecordsForLinkedTableOnPortal',
            ]);
            assert.deepEqual(
                returned,
                untouched,
                'Presentation must not alter native values or child write policy.'
            );
        });
    }

    it('keeps an ordinary returned row visible while its child editor stays masked without dispatching a write', async (test) => {
        const returned = listPage();
        const detail = details(returned)[0]!;
        detail.miniExtConfig = {};
        detail.childFormField = {
            idOrName: { type: 'id', id: fieldId },
            config: {
                type: AirtableFieldType.SINGLE_LINE_TEXT,
                config: { obscurePassword: true },
            },
        };
        const untouched = structuredClone(returned);
        const fixture = await mount(test, returned);
        assert.equal(
            fixture.view.node.querySelector('tbody td')?.textContent,
            `${permittedValue}Edit cell`
        );
        await fixture.click('Edit cell');
        const input = fixture.view.node.querySelector(
            `input[data-field-id="${fieldId}"]`
        );
        assert.ok(input instanceof fixture.window.HTMLInputElement);
        assert.equal(input.type, 'password');
        assert.equal(input.value, permittedValue);
        assert.deepEqual(fixture.saves, []);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(returned, untouched);
    });
});

describe('Portal Grid Checkbox Button captions', () => {
    const list = 'fetchRecordsForLinkedTableOnPortal';
    const update = '/api/trpc/airtable.updatePortalRecord';
    const refresh = '/api/trpc/airtable.getUserRecord';
    const display = {
        checkboxStyle: 'button',
        uncheckedStateLabel: '  Approve  ',
        checkedStateLabel: '\tApproved ',
    } as const;
    const conditionalFields = {
        logicalOperator: 'and' as const,
        conditions: [
            {
                id: 'nested_empty_group',
                type: 'groupCondition' as const,
                logicalOperator: 'and' as const,
                conditions: [],
            },
        ],
    };
    const emptyConditionalFields = { ...conditionalFields, conditions: [] };
    const checkboxList = (
        configuration: RuntimeLinkedRecordDetailField['miniExtConfig'] = display
    ) => {
        const returned = listPage();
        const detail = details(returned)[0]!;
        const type = AirtableFieldType.CHECKBOX;
        detail.fieldName = 'Form Lock';
        detail.miniExtConfig = configuration;
        detail.childFormField = {
            idOrName: { type: 'id', id: fieldId },
            config: {
                type,
                config: {
                    checkboxStyle: 'toggle',
                    title: 'Child Form approval',
                },
            },
        };
        const table = returned.tableIdsToLinkedTableStates[tableId]!;
        table.airtableFields = [
            {
                ...physicalField(),
                name: 'Form Lock',
                config: {
                    type,
                    options: { icon: 'check', color: 'greenBright' },
                },
            },
        ];
        returned.recordIds = [recordId, 'rec_checked', 'rec_unchecked'];
        table.recordIdsToAirtableRecords = {
            [recordId]: { id: recordId, fields: {} },
            rec_checked: { id: 'rec_checked', fields: { [fieldId]: true } },
            rec_unchecked: {
                id: 'rec_unchecked',
                fields: { [fieldId]: false },
            },
        };
        return returned;
    };
    const cells = (node: HTMLElement) =>
        Array.from(node.querySelectorAll('tbody tr'), (row) => {
            const cell = row.querySelector('td');
            assert.ok(cell);
            return cell;
        });
    const captions = (node: HTMLElement) =>
        cells(node).map((cell) =>
            cell.firstChild?.nodeType === 3 ? cell.firstChild.textContent : ''
        );

    it('shows available captions as text and writes exact booleans only on explicit cell Save', async (test) => {
        const unexpectedFetch = test.mock.method(globalThis, 'fetch', () =>
            assert.fail('Unexpected external request')
        );
        const returned = checkboxList();
        const original = structuredClone(returned);
        const fixture = await mount(test, returned, undefined, undefined, 3);
        const node: HTMLElement = fixture.view.node;
        assert.deepEqual(captions(node), ['Approve', 'Approved', 'Approve']);
        for (const cell of cells(node)) {
            assert.equal(cell.closest('[aria-hidden="true"]'), null);
            assert.deepEqual(
                Array.from(
                    cell.querySelectorAll('button'),
                    (button) => button.textContent
                ),
                ['Edit cell']
            );
        }
        assert.deepEqual(fixture.routes, [list]);
        assert.deepEqual(fixture.saves, []);

        for (const [index, next] of [true, false].entries()) {
            const edit = node.querySelector<HTMLButtonElement>(
                `tr[data-record-id="${recordId}"] td button`
            );
            assert.ok(edit);
            edit.focus();
            assert.equal(fixture.window.document.activeElement, edit);
            assert.equal(fixture.saves.length, index);
            edit.click();
            const input = node.querySelector<HTMLInputElement>(
                `input[data-field-id="${fieldId}"]`
            );
            assert.ok(input);
            assert.equal(input.type, 'checkbox');
            assert.equal(
                input.closest('label')?.textContent,
                'Child Form approval'
            );
            assert.equal(input.checked, !next);
            input.focus();
            input.click();
            assert.equal(input.checked, next);
            assert.equal(fixture.saves.length, index);
            assert.deepEqual(
                fixture.routes,
                index === 0 ? [list] : [list, update, refresh]
            );

            await fixture.click('Save cell');
            assert.deepEqual(fixture.failures, []);
            assert.equal(fixture.saves.length, index + 1);
            assert.deepEqual(fixture.saves[index], {
                portalExtensionAccessToken:
                    fixture.page.payload.extensionAccessToken,
                portalFieldId: 'fld_children',
                recordId,
                recordFieldId: fieldId,
                selectedCustomViewId: 'view_example',
                value: next,
            });
            assert.deepEqual(captions(node), [
                next ? 'Approved' : 'Approve',
                'Approved',
                'Approve',
            ]);
        }
        assert.deepEqual(fixture.routes, [
            list,
            update,
            refresh,
            update,
            refresh,
        ]);
        assert.equal(unexpectedFetch.mock.callCount(), 0);
        assert.deepEqual(returned, original);
    });

    for (const { name, configuration, expected } of [
        {
            name: 'alternate captions',
            configuration: {
                ...display,
                uncheckedStateLabel: '  Review ',
                checkedStateLabel: ' Acceptée ',
            },
            expected: ['Review', 'Acceptée', 'Review'],
        },
        {
            name: 'blank and missing labels',
            configuration: {
                checkboxStyle: 'button',
                checkedStateLabel: ' \t ',
            },
            expected: ['false', 'true', 'false'],
        },
        {
            name: 'default Checkmark',
            configuration: {},
            expected: ['', 'true', 'false'],
        },
        {
            name: 'Toggle with captions present',
            configuration: { ...display, checkboxStyle: 'toggle' },
            expected: ['', 'true', 'false'],
        },
        {
            name: 'masking takes precedence',
            configuration: { ...display, obscurePassword: true },
            expected: Array(3).fill('••••••••'),
        },
        {
            name: 'Calendly-enabled display',
            configuration: { ...display, enableCalendlyIntegration: true },
            expected: ['', 'true', 'false'],
        },
        {
            name: 'read-only display',
            configuration: { ...display, readOnly: true },
            expected: ['', 'true', 'false'],
        },
        {
            name: 'active conditional display',
            configuration: { ...display, conditionalFields },
            expected: ['', 'true', 'false'],
        },
        {
            name: 'empty conditional display',
            configuration: {
                ...display,
                conditionalFields: emptyConditionalFields,
            },
            expected: ['Approve', 'Approved', 'Approve'],
        },
        {
            name: 'hide-if-empty display with one checked row',
            configuration: { ...display, hideFieldIfEmpty: true },
            expected: ['', 'Approved', 'false'],
        },
    ] as const) {
        it(`keeps the expected resting state for ${name}`, async (test) => {
            const fixture = await mount(
                test,
                checkboxList(configuration),
                undefined,
                undefined,
                3
            );
            assert.deepEqual(captions(fixture.view.node), expected);
            assert.equal(fixture.buttons('Edit cell').length, 3);
            assert.deepEqual(fixture.routes, [list]);
            assert.deepEqual(fixture.saves, []);
        });
    }

    for (const [name, page] of [
        ['noneditable Grid', () => portalPage({ disableInlineEdit: true })],
        [
            'lookup relationship',
            () => lookupPortalPage({ disableInlineEdit: false }),
        ],
    ] as const) {
        it(`keeps existing summaries outside a direct editable Grid for ${name}`, async (test) => {
            const fixture = await mount(
                test,
                checkboxList(),
                page(),
                undefined,
                3
            );
            assert.deepEqual(captions(fixture.view.node), [
                '',
                'true',
                'false',
            ]);
            assert.deepEqual(fixture.routes, [list]);
            assert.deepEqual(fixture.saves, []);
        });
    }

    it('keeps an invalid native Checkbox value literal and excludes an inadmissible field identity', async (test) => {
        const returned = checkboxList();
        returned.tableIdsToLinkedTableStates[
            tableId
        ]!.recordIdsToAirtableRecords[recordId]!.fields[fieldId] =
            'invalid value';
        const fixture = await mount(test, returned, undefined, undefined, 3);
        assert.equal(captions(fixture.view.node)[0], 'invalid value');
        // A child identity mismatch retires the visible column on the new read.
        const field = details(returned)[0]!;
        field.childFormField!.idOrName = { type: 'id', id: 'fld_other' };
        await fixture.click('Load records');
        assert.equal(fixture.buttons('Edit cell').length, 0);
        assert.doesNotMatch(
            fixture.view.node.textContent,
            /Approve|invalid value/
        );
        assert.deepEqual(fixture.routes, [list, list]);
        assert.deepEqual(fixture.saves, []);
    });
});

for (const flag of ['displayAsButton', 'displayAsAttachments']) {
    it(`keeps native Grid editing and saving with ${flag} on the returned detail`, async (test) => {
        const returned = listPage();
        details(returned)[0]!.miniExtConfig = { [flag]: true };
        await editAndSave(test, returned);
    });
}

describe('Portal row summaries guard native reads and formatting lifetime', () => {
    const neighborId = 'fld_summary_neighbor';
    const neighborName = 'Visible summary neighbor';
    const neighborValue = 'Ordinary neighboring value';
    const changedSearch = 'synthetic replacement criteria';
    const exerciseGetter = async (
        test: TestContext,
        config: unknown,
        expected: string,
        expectedReads: number,
        options: {
            onRead?: SnapshotObserver;
            retired?: boolean;
            criteriaRetired?: boolean;
        } = {}
    ) => {
        const returned = listPage();
        details(returned)[0]!.miniExtConfig =
            config as RuntimeLinkedRecordDetailField['miniExtConfig'];
        details(returned).push({
            ...detailField(),
            fieldId: neighborId,
            fieldName: neighborName,
            miniExtConfig: {},
            childFormField: {
                idOrName: { type: 'id', id: neighborId },
                config: {
                    type: AirtableFieldType.SINGLE_LINE_TEXT,
                    config: { readOnly: false },
                },
            },
        });
        const state = returned.tableIdsToLinkedTableStates[tableId]!;
        state.airtableFields.push({
            ...physicalField(),
            id: neighborId,
            name: neighborName,
        });
        state.recordIdsToAirtableRecords[recordId]!.fields[neighborId] =
            neighborValue;
        const untouched = structuredClone(returned);
        let observations = 0;
        let reads = 0;
        const fixture = await mount(
            test,
            returned,
            portalPage({ disableInlineEdit: false }),
            (snapshot, context) => {
                observations++;
                const acceptedRecord =
                    snapshot.tableIdsToLinkedTableStates[tableId]!
                        .recordIdsToAirtableRecords[recordId]!;
                // Initial summary rows are detached. Later sort/filter editor
                // snapshots may clone these fields after the table is attached;
                // count and retire only during the actual summary construction.
                Object.defineProperty(acceptedRecord.fields, fieldId, {
                    configurable: true,
                    enumerable: true,
                    get: () => {
                        if (context.view.node.querySelector('tbody') === null) {
                            reads++;
                            options.onRead?.(snapshot, context);
                        }
                        return permittedValue;
                    },
                });
            },
            options.criteriaRetired || options.retired ? 0 : 1
        );
        assert.equal(
            observations,
            1,
            'Observe exactly one actual accepted read.'
        );
        assert.equal(
            reads,
            expectedReads,
            'Count only row-summary native reads.'
        );
        if (options.criteriaRetired) {
            const search = fixture.window.document.querySelector(
                'input[placeholder="Search this table"]'
            );
            assert.ok(search instanceof fixture.window.HTMLInputElement);
            assert.equal(search.value, changedSearch);
            assert.ok(
                fixture.view.node.textContent.includes(
                    'Choose Load records to fetch this view.'
                ),
                'The actual search reset must leave its positive reload hint.'
            );
            assert.equal(fixture.view.node.querySelectorAll('table').length, 0);
        } else if (options.retired) {
            assert.equal(fixture.view.node.isConnected, true);
            assert.equal(fixture.buttons('Load records').length, 1);
            assert.equal(fixture.view.node.querySelectorAll('table').length, 0);
        } else {
            assert.deepEqual(
                Array.from(
                    (fixture.view.node as HTMLElement).querySelectorAll(
                        'thead th'
                    ),
                    (header) => header.textContent
                ),
                ['Synthetic title', neighborName, 'Actions'],
                'Require the real rendered table, not an empty-screen pass.'
            );
            const cells = fixture.view.node.querySelectorAll('tbody td');
            assert.equal(cells.length, 3);
            assert.equal(cells[0]?.textContent, `${expected}Edit cell`);
            assert.equal(cells[0]?.title, '');
            assert.equal(cells[1]?.textContent, `${neighborValue}Edit cell`);
        }
        if (expected !== permittedValue) {
            assert.equal(
                fixture.view.node.textContent.includes(permittedValue),
                false
            );
            assert.equal(
                fixture.view.node.outerHTML.includes(permittedValue),
                false
            );
        }
        assert.deepEqual(fixture.saves, []);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(fixture.failures, []);
        assert.deepEqual(returned, untouched);
    };

    for (const example of [
        {
            name: 'obscurePassword true',
            config: { obscurePassword: true },
            expected: '••••••••',
        },
        {
            name: 'maskPasswordOnLoginScreen true',
            config: { maskPasswordOnLoginScreen: true },
            expected: '••••••••',
        },
        {
            name: 'malformed obscurePassword',
            config: { obscurePassword: 'false' },
            expected: 'Value unavailable',
        },
        {
            name: 'malformed maskPasswordOnLoginScreen',
            config: { maskPasswordOnLoginScreen: null },
            expected: 'Value unavailable',
        },
        {
            name: 'true mask with a malformed other flag',
            config: { obscurePassword: true, maskPasswordOnLoginScreen: [] },
            expected: 'Value unavailable',
        },
    ]) {
        it(`never reads the native value during summary construction under ${example.name}`, async (test) => {
            await exerciseGetter(test, example.config, example.expected, 0);
        });
    }

    for (const flag of ['displayAsButton', 'displayAsAttachments']) {
        for (const value of [true, null, 'false', 0, [], {}]) {
            it(`never reads or publishes the raw sentinel for ${flag}=${JSON.stringify(value)}`, async (test) => {
                await exerciseGetter(
                    test,
                    { [flag]: value },
                    'Value unavailable',
                    0
                );
            });
        }
        for (const maskFlag of [
            'obscurePassword',
            'maskPasswordOnLoginScreen',
        ]) {
            it(`keeps ${maskFlag} priority over ${flag} without a native read`, async (test) => {
                await exerciseGetter(
                    test,
                    { [maskFlag]: true, [flag]: true },
                    '••••••••',
                    0
                );
            });
        }
        it(`keeps false ${flag} ordinary and lazy`, async (test) => {
            await exerciseGetter(test, { [flag]: false }, permittedValue, 1);
        });
        it(`rejects a ${flag} change made by the native getter`, async (test) => {
            await exerciseGetter(test, {}, 'Value unavailable', 1, {
                onRead: (snapshot) => {
                    Object.assign(snapshot.detailFields[0]!.miniExtConfig!, {
                        [flag]: true,
                    });
                },
            });
        });
    }

    for (const config of [undefined, null]) {
        it(`keeps ${String(config)} configuration ordinary with one native read`, async (test) => {
            await exerciseGetter(test, config, permittedValue, 1);
        });
    }

    it('reads an ordinary native getter once during summary construction as an armed control', async (test) => {
        await exerciseGetter(test, {}, permittedValue, 1);
    });

    it('rejects the formatted value when its returned display policy is replaced', async (test) => {
        let capturedPolicy: unknown;
        let replacementPolicy: unknown;
        await exerciseGetter(test, {}, 'Value unavailable', 1, {
            onRead: (snapshot) => {
                const detail = snapshot.detailFields[0]!;
                capturedPolicy = detail.miniExtConfig;
                detail.miniExtConfig = {};
                replacementPolicy = detail.miniExtConfig;
            },
        });
        assert.deepEqual(capturedPolicy, {});
        assert.deepEqual(replacementPolicy, capturedPolicy);
        assert.notEqual(replacementPolicy, capturedPolicy);
    });

    it('rejects the formatted value after the actual owner scope retires', async (test) => {
        const retiredScopes: SnapshotObservationContext['scope'][] = [];
        await exerciseGetter(test, {}, 'Value unavailable', 1, {
            retired: true,
            onRead: (_snapshot, { scope }) => {
                scope.revision++;
                retiredScopes.push(scope);
            },
        });
        assert.equal(retiredScopes.length, 1);
        assert.equal(retiredScopes[0]?.revision, 1);
    });

    it('rejects the formatted value after the actual client session changes', async (test) => {
        const changedClients: SnapshotObservationContext['client'][] = [];
        await exerciseGetter(test, {}, 'Value unavailable', 1, {
            retired: true,
            onRead: (_snapshot, { client }) => {
                client.setSession({
                    visitor: 'synthetic-replacement-detail-owner',
                });
                changedClients.push(client);
            },
        });
        assert.equal(changedClients.length, 1);
        assert.equal(
            changedClients[0]?.getSession().visitor,
            'synthetic-replacement-detail-owner'
        );
    });

    it('keeps the actual criteria reset visible when search changes during formatting', async (test) => {
        await exerciseGetter(test, {}, 'Value unavailable', 1, {
            criteriaRetired: true,
            onRead: (_snapshot, { window }) => {
                const search = window.document.querySelector(
                    'input[placeholder="Search this table"]'
                );
                assert.ok(search instanceof window.HTMLInputElement);
                search.value = changedSearch;
                search.dispatchEvent(
                    new window.Event('input', { bubbles: true })
                );
            },
        });
    });
});

describe('Portal row-summary publication stays owned through later columns', () => {
    const laterFieldId = 'fld_later_publication_trigger';
    const laterFieldName = 'Later publication trigger';
    const laterValue = 'Synthetic later column value';
    const changedSearch = 'synthetic later-column criteria';
    const changedVisitor = 'synthetic-later-column-owner';
    const exerciseLaterColumn = async (
        test: TestContext,
        retirement: 'owner' | 'session' | 'criteria' | null
    ) => {
        const returned = listPage();
        details(returned)[0]!.miniExtConfig = {};
        details(returned).push({
            ...detailField(),
            fieldId: laterFieldId,
            fieldName: laterFieldName,
            miniExtConfig: {},
            childFormField: {
                idOrName: { type: 'id', id: laterFieldId },
                config: {
                    type: AirtableFieldType.SINGLE_LINE_TEXT,
                    config: { readOnly: false },
                },
            },
        });
        const state = returned.tableIdsToLinkedTableStates[tableId]!;
        state.airtableFields.push({
            ...physicalField(),
            id: laterFieldId,
            name: laterFieldName,
        });
        state.recordIdsToAirtableRecords[recordId]!.fields[laterFieldId] =
            laterValue;
        const untouched = structuredClone(returned);
        const observations: SnapshotObservationContext[] = [];
        const readOrder: string[] = [];
        let firstReads = 0;
        let laterReads = 0;
        const fixture = await mount(
            test,
            returned,
            portalPage({ disableInlineEdit: false }),
            (snapshot, context) => {
                observations.push(context);
                const fields =
                    snapshot.tableIdsToLinkedTableStates[tableId]!
                        .recordIdsToAirtableRecords[recordId]!.fields;
                // One-shot accessors observe actual detached summary creation.
                // Later SDK editor clones see ordinary native properties and
                // cannot repeat the trigger or inflate these counters.
                Object.defineProperty(fields, fieldId, {
                    configurable: true,
                    enumerable: true,
                    get: () => {
                        Object.defineProperty(fields, fieldId, {
                            configurable: true,
                            enumerable: true,
                            writable: true,
                            value: permittedValue,
                        });
                        firstReads++;
                        readOrder.push('first');
                        return permittedValue;
                    },
                });
                Object.defineProperty(fields, laterFieldId, {
                    configurable: true,
                    enumerable: true,
                    get: () => {
                        Object.defineProperty(fields, laterFieldId, {
                            configurable: true,
                            enumerable: true,
                            writable: true,
                            value: laterValue,
                        });
                        laterReads++;
                        readOrder.push('second');
                        if (retirement === 'owner') context.scope.revision++;
                        if (retirement === 'session')
                            context.client.setSession({
                                visitor: changedVisitor,
                            });
                        if (retirement === 'criteria') {
                            const search =
                                context.window.document.querySelector(
                                    'input[placeholder="Search this table"]'
                                );
                            assert.ok(
                                search instanceof
                                    context.window.HTMLInputElement
                            );
                            search.value = changedSearch;
                            search.dispatchEvent(
                                new context.window.Event('input', {
                                    bubbles: true,
                                })
                            );
                        }
                        return laterValue;
                    },
                });
            },
            null
        );
        assert.equal(observations.length, 1);
        assert.equal(firstReads, 1);
        assert.equal(laterReads, 1);
        assert.deepEqual(readOrder, ['first', 'second']);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(fixture.saves, []);
        assert.deepEqual(fixture.failures, []);
        assert.deepEqual(returned, untouched);
        assert.equal(fixture.view.node.isConnected, true);
        assert.equal(fixture.buttons('Load records').length, 1);
        if (retirement === 'owner')
            assert.equal(observations[0]!.scope.revision, 1);
        if (retirement === 'session')
            assert.equal(
                observations[0]!.client.getSession().visitor,
                changedVisitor
            );
        if (retirement === 'criteria') {
            const search = fixture.window.document.querySelector(
                'input[placeholder="Search this table"]'
            );
            assert.ok(search instanceof fixture.window.HTMLInputElement);
            assert.equal(search.value, changedSearch);
            assert.ok(
                fixture.view.node.textContent.includes(
                    'Choose Load records to fetch this view.'
                )
            );
        }
        if (retirement === null) {
            assert.equal(
                fixture.statusMessages.filter((message) =>
                    /^Loaded \d+ records\./.test(message)
                ).length,
                1
            );
            assert.deepEqual(
                Array.from(
                    (fixture.view.node as HTMLElement).querySelectorAll(
                        'thead th'
                    ),
                    (header) => header.textContent
                ),
                ['Synthetic title', laterFieldName, 'Actions']
            );
            assert.equal(
                fixture.view.node.querySelectorAll('tbody tr').length,
                1
            );
            const cells = fixture.view.node.querySelectorAll('tbody td');
            assert.equal(cells[0]?.textContent, `${permittedValue}Edit cell`);
            assert.equal(cells[1]?.textContent, `${laterValue}Edit cell`);
        } else {
            assert.equal(
                fixture.statusMessages.filter((message) =>
                    /^Loaded \d+ records\./.test(message)
                ).length,
                0,
                'A retired read must not report that its old records loaded.'
            );
            assert.equal(
                fixture.view.node.textContent.includes(permittedValue),
                false
            );
            assert.equal(
                fixture.view.node.outerHTML.includes(permittedValue),
                false
            );
            assert.equal(
                fixture.view.node.querySelectorAll('table').length,
                0,
                'Retirement in a later column must refuse the whole detached table.'
            );
        }
    };

    it('does not publish an earlier plain cell after a later column retires the owner', async (test) => {
        await exerciseLaterColumn(test, 'owner');
    });
    it('does not publish an earlier plain cell after a later column changes the session', async (test) => {
        await exerciseLaterColumn(test, 'session');
    });
    it('preserves the actual criteria reset when a later column changes search', async (test) => {
        await exerciseLaterColumn(test, 'criteria');
    });
    it('publishes both actual plain columns when the armed later getter keeps ownership', async (test) => {
        await exerciseLaterColumn(test, null);
    });
});

describe('additional Portal identity controls beyond the seven peer diagnostics', () => {
    it('keeps null-child fallback when the editing membership flag is true', async (test) => {
        const returned = listPage();
        details(returned)[0]!.childFormField = null;
        await editAndSave(test, returned);
    });

    it('keeps coherent child write config separate from returned display policy', async (test) => {
        const returned = listPage();
        details(returned)[0]!.miniExtConfig = { readOnly: true };
        await editAndSave(test, returned);
    });

    it('uses exact physical IDs when distinct fields share a display name', async (test) => {
        const returned = listPage();
        returned.tableIdsToLinkedTableStates[tableId]!.airtableFields.push({
            ...physicalField(),
            id: 'fld_other_title',
        });
        returned.tableIdsToLinkedTableStates[
            tableId
        ]!.recordIdsToAirtableRecords[recordId]!.fields.fld_other_title =
            'Other native title';
        await editAndSave(test, returned);
    });

    it('refuses the malformed detail locally while keeping a valid neighboring editor', async (test) => {
        const returned = listPage();
        const neighborId = 'fld_neighbor_title';
        const neighborValue = 'Synthetic neighboring value';
        details(returned)[0]!.childFormField = {
            ...suppliedChild(),
            idOrName: { type: 'id', id: 'fld_different_synthetic_field' },
        };
        details(returned).push({
            ...detailField(),
            fieldId: neighborId,
            fieldName: 'Neighbor title',
            childFormField: {
                ...suppliedChild(),
                idOrName: { type: 'id', id: neighborId },
            },
        });
        returned.tableIdsToLinkedTableStates[tableId]!.airtableFields.push({
            ...physicalField(),
            id: neighborId,
            name: 'Neighbor title',
        });
        returned.tableIdsToLinkedTableStates[
            tableId
        ]!.recordIdsToAirtableRecords[recordId]!.fields[neighborId] =
            neighborValue;
        const untouched = structuredClone(returned);
        const fixture = await mount(test, returned);
        const node: HTMLElement = fixture.view.node;
        assert.equal(fixture.buttons('Edit cell').length, 1);
        assert.equal(node.textContent?.includes(permittedValue), false);
        assert.equal(node.textContent?.includes(neighborValue), true);
        await fixture.click('Edit cell');
        const input = fixture.window.document.querySelector(
            `input[data-field-id="${neighborId}"]`
        );
        assert.ok(input instanceof fixture.window.HTMLInputElement);
        assert.equal(input.value, neighborValue);
        assert.equal(
            node.querySelector(`input[data-field-id="${fieldId}"]`),
            null
        );
        assert.deepEqual(fixture.saves, []);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(returned, untouched);
    });

    const ambiguous: [string, (page: ListPortalLinkedRecordsResult) => void][] =
        [
            [
                'returned detail ID is duplicated',
                (returned) => {
                    details(returned).push(
                        structuredClone(details(returned)[0]!)
                    );
                },
            ],
            [
                'selected-table physical ID is duplicated',
                (returned) => {
                    returned.tableIdsToLinkedTableStates[
                        tableId
                    ]!.airtableFields.push(physicalField());
                },
            ],
            [
                'physical ID also appears in another returned table',
                (returned) => {
                    returned.tableIdsToLinkedTableStates.table_other = {
                        airtableFields: [physicalField()],
                        recordIdsToAirtableRecords: {},
                    };
                },
            ],
        ];
    for (const [name, change] of ambiguous) {
        it(`refuses native display and inline edits when ${name}`, async (test) => {
            const returned = listPage();
            change(returned);
            await refuseDetail(test, returned);
        });
    }
});

type HiddenDuplicateCase = {
    name: string;
    source: 'selected-custom-view' | 'legacy-fallback';
    hiddenFirst: boolean;
};
// Keep these pure fixtures usable by the separate installed-starter native proof.
const hiddenDuplicateCases: HiddenDuplicateCase[] = [
    {
        name: 'selected custom view: visible then hidden duplicate',
        source: 'selected-custom-view',
        hiddenFirst: false,
    },
    {
        name: 'selected custom view: hidden then visible duplicate',
        source: 'selected-custom-view',
        hiddenFirst: true,
    },
    {
        name: 'legacy fallback: visible then hidden duplicate',
        source: 'legacy-fallback',
        hiddenFirst: false,
    },
    {
        name: 'legacy fallback: hidden then visible duplicate',
        source: 'legacy-fallback',
        hiddenFirst: true,
    },
];
const hiddenDuplicateFixture = (fixtureCase: HiddenDuplicateCase) => {
    const page = portalPage({ disableInlineEdit: false });
    const returned = listPage();
    const neighborId = 'fld_neighbor_title';
    const neighborValue = 'Synthetic neighboring value';
    const neighborEditedValue = 'Synthetic neighboring edit';
    const visible = detailField();
    const hidden = { ...detailField(), isHidden: true };
    const rawDetails = [
        ...(fixtureCase.hiddenFirst ? [hidden, visible] : [visible, hidden]),
        {
            ...detailField(),
            fieldId: neighborId,
            fieldName: 'Neighbor title',
            childFormField: {
                ...suppliedChild(),
                idOrName: { type: 'id' as const, id: neighborId },
            },
        },
    ];
    if (fixtureCase.source === 'legacy-fallback') {
        returned.customViewDetailFields = null;
        page.payload.linkedRecordFieldIdToDetailFields.fld_children =
            rawDetails;
    } else {
        returned.customViewDetailFields = { fld_children: rawDetails };
    }
    returned.tableIdsToLinkedTableStates[tableId]!.airtableFields.push({
        ...physicalField(),
        id: neighborId,
        name: 'Neighbor title',
    });
    returned.tableIdsToLinkedTableStates[tableId]!.recordIdsToAirtableRecords[
        recordId
    ]!.fields[neighborId] = neighborValue;
    return { page, returned, neighborId, neighborValue, neighborEditedValue };
};

const assertAmbiguousTargetAbsent = (
    fixture: Awaited<ReturnType<typeof mount>>
) => {
    const node: HTMLElement = fixture.view.node;
    assert.equal(node.textContent?.includes(permittedValue), false);
    assert.equal(node.outerHTML.includes(permittedValue), false);
    assert.equal(node.querySelector(`[data-field-id="${fieldId}"]`), null);
    for (const control of node.querySelectorAll<
        HTMLInputElement | HTMLTextAreaElement
    >('input, textarea'))
        assert.equal(control.value.includes(permittedValue), false);
    assert.equal(
        fixture.saves.some((save) => save.recordFieldId === fieldId),
        false
    );
};
const saveNeighborAndRefuseTarget = async (
    test: TestContext,
    input: ReturnType<typeof hiddenDuplicateFixture>
) => {
    const { page, returned, neighborId, neighborValue, neighborEditedValue } =
        input;
    const untouched = structuredClone(returned);
    const untouchedPage = structuredClone(page);
    const fixture = await mount(test, returned, page);
    assertAmbiguousTargetAbsent(fixture);
    assert.equal(fixture.view.node.textContent?.includes(neighborValue), true);
    assert.equal(fixture.buttons('Edit cell').length, 1);
    assert.equal(fixture.saves.length, 0);
    await fixture.click('Edit cell');
    assertAmbiguousTargetAbsent(fixture);
    const control = fixture.view.node.querySelector(
        `input[data-field-id="${neighborId}"]`
    );
    assert.ok(control instanceof fixture.window.HTMLInputElement);
    assert.equal(control.value, neighborValue);
    control.value = neighborEditedValue;
    control.dispatchEvent(new fixture.window.Event('input', { bubbles: true }));
    const form = control.closest('form');
    assert.ok(form);
    form.dispatchEvent(
        new fixture.window.Event('submit', { bubbles: true, cancelable: true })
    );
    await fixture.settle();
    assert.deepEqual(fixture.failures, []);
    assert.equal(fixture.saves.length, 1);
    const save = fixture.saves[0]!;
    assert.equal(
        save.portalExtensionAccessToken,
        page.payload.extensionAccessToken
    );
    assert.equal(save.portalFieldId, 'fld_children');
    assert.equal(save.recordId, recordId);
    assert.equal(save.recordFieldId, neighborId);
    assert.equal(save.selectedCustomViewId, 'view_example');
    assert.equal(save.value, neighborEditedValue);
    assertAmbiguousTargetAbsent(fixture);
    assert.equal(
        fixture.view.node.textContent?.includes(neighborEditedValue),
        true
    );
    assert.deepEqual(fixture.routes, [
        'fetchRecordsForLinkedTableOnPortal',
        '/api/trpc/airtable.updatePortalRecord',
        '/api/trpc/airtable.getUserRecord',
    ]);
    assert.deepEqual(returned, untouched);
    assert.deepEqual(page, untouchedPage);
};

describe('raw hidden duplicate Portal detail identities', () => {
    for (const fixtureCase of hiddenDuplicateCases) {
        it(`rejects ${fixtureCase.name} while a unique neighbor saves`, async (test) => {
            await saveNeighborAndRefuseTarget(
                test,
                hiddenDuplicateFixture(fixtureCase)
            );
        });
    }

    it('uses only the selected custom list despite duplicate legacy and other-key details', async (test) => {
        const input = hiddenDuplicateFixture(hiddenDuplicateCases[0]!);
        const neighbor = details(input.returned).find(
            (field) => field.fieldId === input.neighborId
        );
        assert.ok(neighbor);
        input.page.payload.linkedRecordFieldIdToDetailFields.fld_children = [
            detailField(),
            structuredClone(neighbor),
            { ...structuredClone(neighbor), isHidden: true },
        ];
        input.returned.customViewDetailFields = {
            fld_children: [neighbor],
            fld_other_portal: [
                structuredClone(neighbor),
                { ...structuredClone(neighbor), isHidden: true },
            ],
        };
        await saveNeighborAndRefuseTarget(test, input);
    });

    for (const ownEntry of ['empty', 'missing'] as const) {
        it(`keeps an ${ownEntry} selected entry empty without legacy fallback`, async (test) => {
            const input = hiddenDuplicateFixture(hiddenDuplicateCases[2]!);
            const legacy =
                input.page.payload.linkedRecordFieldIdToDetailFields
                    .fld_children!;
            input.returned.customViewDetailFields = {
                ...(ownEntry === 'empty' ? { fld_children: [] } : {}),
                fld_other_portal: structuredClone(legacy),
            };
            const untouched = structuredClone(input.returned);
            const untouchedPage = structuredClone(input.page);
            const fixture = await mount(test, input.returned, input.page);
            assertAmbiguousTargetAbsent(fixture);
            assert.equal(fixture.buttons('Edit cell').length, 0);
            assert.equal(
                fixture.view.node.textContent?.includes(input.neighborValue),
                false
            );
            assert.equal(
                fixture.view.node.outerHTML.includes(input.neighborValue),
                false
            );
            assert.equal(
                fixture.view.node.querySelector(
                    `[data-field-id="${input.neighborId}"]`
                ),
                null
            );
            assert.deepEqual(fixture.saves, []);
            assert.deepEqual(fixture.failures, []);
            assert.deepEqual(fixture.routes, [
                'fetchRecordsForLinkedTableOnPortal',
            ]);
            assert.deepEqual(input.returned, untouched);
            assert.deepEqual(input.page, untouchedPage);
        });
    }
});

describe('read-only Portal Grid column widths', () => {
    const widthKey =
        'portalGridPreference-v1:column-width:ext_sdk_witness:fld_projects:view_accepted:fld_detail';
    const separator = '[role="separator"]';
    const detailHandle = `${separator}[aria-label="Resize Detail"]`;

    const widthFixture = (editable = false) => {
        const columns = [
            ['fld_title', 'Title', 'Accepted title column'],
            ['fld_detail', 'Detail', 'Detail'],
            ['fld_hidden', 'Hidden detail', 'Hidden header decoy'],
        ] as const;
        const rows = [
            {
                id: 'rec_B',
                fields: {
                    fld_title: 'Accepted B',
                    fld_detail: 'Accepted detail B',
                    fld_hidden: 'Hidden B decoy',
                },
            },
            {
                id: 'rec_A',
                fields: {
                    fld_title: 'Accepted A',
                    fld_detail: '',
                    Detail: 'Conflicting field-name cache decoy',
                    fld_hidden: 'Hidden A decoy',
                },
            },
        ];
        const page = portalPage({
            layout: 'grid',
            onMobileShowRecordsAs: 'list',
            allowEditingRecords: true,
            allowCreatingRecords: false,
            disableInlineEdit: !editable,
            showHideFieldsButton: false,
            customViews: [
                {
                    id: 'view_accepted',
                    config: {
                        name: 'Accepted',
                        disableEditingForCustomView: !editable,
                        labelTypeForCustomView: 'custom',
                    },
                },
            ],
        });
        const schema = page.payload.fieldIdsToSchemas.fld_children;
        assert.ok(schema);
        const linkedField = schema.airtableField;
        assert.equal(
            linkedField.config.type,
            AirtableFieldType.MULTIPLE_RECORD_LINKS
        );
        linkedField.id = 'fld_projects';
        linkedField.name = 'Projects';
        linkedField.config.options.linkedTableId = 'tbl_projects';
        page.extensionId = 'ext_sdk_witness';
        page.language = 'en';
        page.payload.fieldIdsToSchemas.fld_projects = schema;
        page.payload.fieldIdsInPortal = [linkedField.id];
        page.payload.usersTableFields = [linkedField];
        page.payload.formRecord.data = {
            fld_projects: rows.map((row) => row.id),
        };
        const returned = portalListPage({
            recordIds: rows.map((row) => row.id),
            customViewDetailFields: {
                fld_projects: columns.map(
                    ([fieldId, fieldName, titleOverride]) => ({
                        fieldId,
                        fieldName,
                        titleOverride,
                        isHidden: fieldId === 'fld_hidden',
                        miniExtConfig: {},
                        fieldIsInEditingChildForm: false,
                        childFormField: null,
                    })
                ),
            },
            tableIdsToLinkedTableStates: {
                tbl_projects: {
                    airtableFields: columns.map(([id, name]) => ({
                        ...physicalField(),
                        id,
                        name,
                        isPrimaryField: id === 'fld_title',
                    })),
                    recordIdsToAirtableRecords: {
                        ...Object.fromEntries(rows.map((row) => [row.id, row])),
                        rec_C: {
                            id: 'rec_C',
                            fields: { fld_detail: 'Excluded detail decoy' },
                        },
                    },
                },
            },
        });
        return { page, returned };
    };

    const pointer = (
        window: Window,
        target: {
            dispatchEvent(event: InstanceType<Window['PointerEvent']>): boolean;
        },
        type: string,
        clientX: number,
        pointerId = 1
    ) =>
        target.dispatchEvent(
            new window.PointerEvent(type, {
                clientX,
                pointerId,
                pointerType: 'mouse',
                isPrimary: pointerId === 1,
                button: 0,
                buttons:
                    type === 'pointerdown' || type === 'pointermove' ? 1 : 0,
                bubbles: true,
                cancelable: true,
            })
        );

    const recordWidthWrites = (window: Window) => {
        const write = window.localStorage.setItem.bind(window.localStorage);
        const writes: [string, string][] = [];
        Object.defineProperty(window.localStorage, 'setItem', {
            configurable: true,
            value(key: string, value: string) {
                writes.push([key, String(value)]);
                write(key, value);
            },
        });
        return writes;
    };

    it('stores the connected Detail header width once on release and restores it after reloading', async (test) => {
        const { page, returned } = widthFixture();
        const fixture = await mount(test, returned, page, undefined, 2, 1000);
        const { window } = fixture;
        const document = window.document;
        const node = document.body;
        const headers = [...node.querySelectorAll('th')];
        assert.deepEqual(
            headers.map((header) => header.textContent),
            ['Accepted title column', 'Detail', 'Actions']
        );
        assert.deepEqual(
            [...node.querySelectorAll(separator)].map((handle) =>
                handle.getAttribute('aria-label')
            ),
            ['Resize Accepted title column', 'Resize Detail']
        );
        const rows = () =>
            [...node.querySelectorAll('tr')]
                .filter((row) => row.dataset.recordId !== undefined)
                .map((row) => [
                    row.dataset.recordId,
                    row.children[0]?.textContent?.trim(),
                    row.children[1]?.textContent?.trim(),
                ]);
        const expectedRows = [
            ['rec_B', 'Accepted B', 'Accepted detail B'],
            ['rec_A', 'Accepted A', ''],
        ];
        assert.deepEqual(rows(), expectedRows);
        const detail = headers[1]!;
        const table = detail.closest('table');
        assert.ok(table);
        const detailWidthStyle = () =>
            table.querySelectorAll('col')[1]?.style.width;
        const handle = detail.querySelector(detailHandle);
        assert.ok(handle instanceof window.HTMLElement);
        assert.equal(handle.tabIndex, 0);
        assert.equal(handle.getAttribute('aria-orientation'), 'vertical');
        assert.equal(window.localStorage.getItem(widthKey), null);
        const writes = recordWidthWrites(window);
        let detailWidth = 200;
        for (const [index, header] of headers.entries()) {
            Object.defineProperty(header, 'clientWidth', {
                configurable: true,
                get: () => (index === 1 ? detailWidth : 200),
            });
        }
        pointer(window, handle, 'pointerdown', 200);
        pointer(window, document, 'pointermove', 240);
        assert.equal(detailWidthStyle(), '240px');
        pointer(window, document, 'pointercancel', 240);
        pointer(window, document, 'pointerup', 240);
        assert.equal(detailWidthStyle(), undefined);
        assert.deepEqual(writes, []);
        pointer(window, handle, 'pointerdown', 200);
        pointer(window, document, 'pointermove', 260, 2);
        pointer(window, document, 'pointerup', 260, 2);
        assert.equal(detailWidthStyle(), undefined);
        pointer(window, document, 'pointermove', 240);
        assert.equal(detailWidthStyle(), '240px');
        assert.deepEqual(writes, []);
        detailWidth = 287;
        assert.ok(detail.isConnected);
        pointer(window, document, 'pointerup', 240);
        pointer(window, document, 'pointerup', 240);
        assert.deepEqual(writes, [[widthKey, '287']]);
        assert.equal(window.localStorage.getItem(widthKey), '287');
        assert.equal(detailWidthStyle(), '287px');
        assert.deepEqual(rows(), expectedRows);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);

        // A fresh accepted render neither settles the old pointer nor loses the preference.
        pointer(window, handle, 'pointerdown', 240);
        pointer(window, document, 'pointermove', 280);
        await fixture.click('Load records');
        assert.equal(handle.isConnected, false);
        pointer(window, document, 'pointerup', 280);
        const restored = node.querySelector(detailHandle)?.closest('th');
        assert.ok(restored);
        assert.notEqual(restored, detail);
        const restoredColumn = restored
            .closest('table')
            ?.querySelectorAll('col')[1];
        assert.equal(restoredColumn?.style.width, '287px');
        assert.deepEqual(writes, [[widthKey, '287']]);
        assert.deepEqual(rows(), expectedRows);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(fixture.saves, []);
        assert.deepEqual(fixture.failures, []);
    });

    it('retires a drag before an undelivered scroller resize and ignores the retired observer', async (test) => {
        const { page, returned } = widthFixture();
        const observations: {
            notify(): void;
            target?: unknown;
            disconnected: boolean;
        }[] = [];
        let scrollerWidth = 900;
        let scrollerMeasurements = 0;
        const fixture = await mount(
            test,
            returned,
            page,
            (_snapshot, { window }) => {
                if (observations.length > 0) return;
                const scroller = window.document.querySelector('.table-scroll');
                assert.ok(scroller);
                window.localStorage.setItem(widthKey, '287');
                Object.defineProperty(scroller, 'getBoundingClientRect', {
                    value() {
                        scrollerMeasurements++;
                        return new window.DOMRect(0, 0, scrollerWidth, 100);
                    },
                });
                Object.defineProperty(window, 'ResizeObserver', {
                    value: function TestResizeObserver(notify: () => void) {
                        const observation: (typeof observations)[number] = {
                            notify,
                            disconnected: false,
                        };
                        observations.push(observation);
                        return {
                            observe(target: unknown) {
                                observation.target = target;
                            },
                            disconnect() {
                                observation.disconnected = true;
                            },
                        };
                    },
                });
            },
            2,
            1000
        );
        const { window } = fixture;
        const document = window.document;
        const table = document.querySelector('table');
        const handle = document.querySelector(detailHandle);
        assert.ok(table && handle instanceof window.HTMLElement);
        assert.equal(observations.length, 1);
        const oldObserver = observations[0]!;
        assert.equal(oldObserver.target, table.parentElement);
        const writes = recordWidthWrites(window);
        const columnWidths = () =>
            [...table.querySelectorAll('col')].map((col) => col.style.width);
        for (const [index, header] of table.querySelectorAll('th').entries()) {
            Object.defineProperty(header, 'clientWidth', {
                get: () =>
                    Number.parseFloat(columnWidths()[index] ?? '') ||
                    scrollerWidth / 3,
            });
        }
        scrollerWidth = 840;
        oldObserver.notify();
        assert.deepEqual(columnWidths(), ['280px', '287px', '280px']);

        pointer(window, handle, 'pointerdown', 200);
        pointer(window, document, 'pointermove', 240);
        assert.deepEqual(columnWidths(), ['280px', '327px', '280px']);
        scrollerWidth = 720;
        // The pointer release precedes the observer notification.
        pointer(window, document, 'pointerup', 240);
        assert.deepEqual(columnWidths(), ['240px', '287px', '240px']);
        assert.equal(document.activeElement, handle);
        assert.deepEqual(writes, []);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);

        await fixture.click('Load records');
        assert.equal(oldObserver.disconnected, true);
        assert.equal(handle.isConnected, false);
        assert.equal(observations.length, 2);
        const currentObserver = observations[1]!;
        assert.equal(currentObserver.target, oldObserver.target);
        const beforeStale = scrollerMeasurements;
        scrollerWidth = 690;
        oldObserver.notify();
        assert.equal(scrollerMeasurements, beforeStale);
        currentObserver.notify();
        assert.equal(scrollerMeasurements, beforeStale + 1);
        assert.equal(window.localStorage.getItem(widthKey), '287');
        assert.deepEqual(writes, []);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(fixture.saves, []);
        assert.deepEqual(fixture.failures, []);
    });

    it('omits resize controls from the editable Grid', async (test) => {
        const { page, returned } = widthFixture(true);
        const { view } = await mount(test, returned, page, undefined, 2, 1000);
        assert.ok(view.node.querySelector('thead'));
        assert.equal(view.node.querySelector(separator), null);
    });

    it('omits resize controls from the read-only mobile List', async (test) => {
        const { page, returned } = widthFixture();
        const { view } = await mount(
            test,
            returned,
            page,
            undefined,
            null,
            480
        );
        assert.equal(
            view.node.querySelectorAll('[data-portal-record-list] > li').length,
            2
        );
        assert.equal(view.node.querySelector(separator), null);
    });
});

describe('read-only Portal Grid Website buttons', () => {
    const address = 'https://example.com/project-website';
    const caption = 'Open project website';
    const website = { type: AirtableFieldType.URL, options: null } as const;
    const buttonConfig = {
        readOnly: true,
        displayAsButton: true,
        validUrlButtonLabel: caption,
    };
    const websiteList = () => {
        const returned = listPage();
        const detail = details(returned)[0]!;
        detail.fieldName = 'Website';
        detail.childFormField = null;
        detail.miniExtConfig = buttonConfig;
        const state = returned.tableIdsToLinkedTableStates[tableId]!;
        state.airtableFields[0] = {
            ...physicalField(),
            name: 'Website',
            config: website,
        };
        state.recordIdsToAirtableRecords[recordId]!.fields[fieldId] = address;
        return returned;
    };
    const observeSummaryRead =
        (
            onRead: (snapshot: PortalCollectionSnapshot) => void
        ): SnapshotObserver =>
        (snapshot, { view }) => {
            const record =
                snapshot.tableIdsToLinkedTableStates[tableId]!
                    .recordIdsToAirtableRecords[recordId]!;
            Object.defineProperty(record.fields, fieldId, {
                configurable: true,
                enumerable: true,
                get() {
                    if (view.node.querySelector('tbody') === null)
                        onRead(snapshot);
                    return address;
                },
            });
        };

    it('contains only the Website link click and keeps default activation and the cell surface', async (test) => {
        const returned = websiteList();
        const before = structuredClone(returned);
        const fixture = await mount(
            test,
            returned,
            portalPage({ disableInlineEdit: true })
        );
        const cell = fixture.view.node.querySelector('tbody td');
        assert.ok(cell);
        assert.equal(cell.textContent, caption);
        assert.equal(cell.children.length, 1);
        const link = cell.querySelector('a[href]');
        assert.ok(link);
        assert.equal(link.getAttribute('href'), address);
        assert.equal(link.getAttribute('target'), '_blank');
        assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
        assert.equal(link.tabIndex, 0);
        let cellClicks = 0;
        cell.addEventListener('click', () => cellClicks++);
        const click = new fixture.window.Event('click', {
            bubbles: true,
            cancelable: true,
        });
        assert.equal(link.dispatchEvent(click), true);
        assert.equal(click.defaultPrevented, false);
        assert.equal(cellClicks, 0);
        const focused = fixture.window.document.activeElement;
        const markup = cell.outerHTML;
        cell.dispatchEvent(
            new fixture.window.Event('click', { bubbles: true })
        );
        assert.equal(cellClicks, 1);
        assert.equal(fixture.window.document.activeElement, focused);
        assert.equal(cell.outerHTML, markup);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(fixture.saves, []);
        assert.deepEqual(fixture.failures, []);
        assert.deepEqual(returned, before);
    });

    for (const example of [
        {
            language: 'fr',
            configured: '  Open project website \t',
            expected: caption,
        },
        { language: 'en', configured: '  ', expected: 'Open link' },
        { language: 'fr', configured: undefined, expected: 'Ouvrir le lien' },
    ] as const) {
        it(`uses the ${example.configured?.trim() ? 'trimmed' : example.language + ' fallback'} Website caption`, async (test) => {
            const returned = websiteList();
            const { validUrlButtonLabel: _caption, ...config } = buttonConfig;
            details(returned)[0]!.miniExtConfig =
                example.configured === undefined
                    ? config
                    : { ...config, validUrlButtonLabel: example.configured };
            const before = structuredClone(returned);
            const page = portalPage({ disableInlineEdit: true });
            page.language = example.language;
            const fixture = await mount(test, returned, page);
            const link = fixture.view.node.querySelector('tbody td a[href]');
            assert.equal(link?.textContent, example.expected);
            assert.equal(link?.getAttribute('href'), address);
            assert.deepEqual(fixture.routes, [
                'fetchRecordsForLinkedTableOnPortal',
            ]);
            assert.deepEqual(fixture.saves, []);
            assert.deepEqual(returned, before);
        });
    }

    const fallbacks: readonly {
        name: string;
        expected: string | null;
        config?: RuntimeLinkedRecordDetailField['miniExtConfig'];
        value?: AirtableValue;
        physicalConfig?: RuntimeAirtableField['config'];
        computed?: boolean;
        hidden?: boolean;
        list?: boolean;
        noSummaryRead?: boolean;
    }[] = [
        {
            name: 'plain Website',
            config: { readOnly: true },
            expected: address,
        },
        {
            name: 'display mask',
            config: { ...buttonConfig, obscurePassword: true },
            expected: '••••••••',
            noSummaryRead: true,
        },
        {
            name: 'login mask',
            config: { ...buttonConfig, maskPasswordOnLoginScreen: true },
            expected: '••••••••',
            noSummaryRead: true,
        },
        { name: 'hidden Website', hidden: true, expected: null },
        { name: 'blank address', value: '', expected: 'Value unavailable' },
        { name: 'null address', value: null, expected: 'Value unavailable' },
        {
            name: 'invalid address',
            value: 'not a website',
            expected: 'Value unavailable',
        },
        {
            name: 'editable Website',
            config: { ...buttonConfig, readOnly: false },
            expected: 'Value unavailableEdit cell',
        },
        {
            name: 'computed Website metadata',
            computed: true,
            expected: 'Value unavailable',
        },
        {
            name: 'other scalar',
            physicalConfig: physicalField().config,
            expected: 'Value unavailable',
        },
        {
            name: 'List configuration',
            list: true,
            expected: 'Value unavailable',
        },
        {
            name: 'attachment mode takes precedence',
            config: { ...buttonConfig, displayAsAttachments: true },
            expected: 'Value unavailable',
            noSummaryRead: true,
        },
        {
            name: 'ordinary physical attachment summary',
            config: { readOnly: true, hideAttachmentName: false },
            physicalConfig: {
                type: AirtableFieldType.MULTIPLE_ATTACHMENTS,
                options: { isReversed: false },
            },
            value: [{ url: address, filename: 'project.pdf' }],
            expected: 'project.pdf',
        },
    ];
    for (const example of fallbacks) {
        it(`preserves the ${example.name} presentation`, async (test) => {
            const returned = websiteList();
            const state = returned.tableIdsToLinkedTableStates[tableId]!;
            const detail = details(returned)[0]!;
            detail.miniExtConfig = example.config ?? buttonConfig;
            detail.isHidden = example.hidden === true;
            state.airtableFields[0]!.config = example.physicalConfig ?? website;
            state.airtableFields[0]!.isComputed = example.computed === true;
            if (example.value !== undefined)
                state.recordIdsToAirtableRecords[recordId]!.fields[fieldId] =
                    example.value;
            const before = structuredClone(returned);
            const page = portalPage({
                disableInlineEdit: false,
                ...(example.list ? { layout: 'list' } : {}),
            });
            let reads = 0;
            const fixture = await mount(
                test,
                returned,
                page,
                example.noSummaryRead
                    ? observeSummaryRead(() => reads++)
                    : undefined
            );
            if (example.noSummaryRead) assert.equal(reads, 0);
            const table: HTMLTableElement | null =
                fixture.view.node.querySelector('table');
            assert.ok(table);
            assert.equal(table.querySelector('tbody a[href]'), null);
            if (example.expected === null)
                assert.deepEqual(
                    Array.from(
                        table.querySelectorAll('th'),
                        (header) => header.textContent
                    ),
                    ['Actions']
                );
            else
                assert.equal(
                    table.querySelector('tbody td')?.textContent,
                    example.expected
                );
            assert.deepEqual(fixture.routes, [
                'fetchRecordsForLinkedTableOnPortal',
            ]);
            assert.deepEqual(fixture.saves, []);
            assert.deepEqual(returned, before);
        });
    }

    it('rechecks the returned button caption before publishing the link', async (test) => {
        const returned = websiteList();
        let reads = 0;
        const fixture = await mount(
            test,
            returned,
            portalPage({ disableInlineEdit: true }),
            observeSummaryRead((snapshot) => {
                reads++;
                Object.assign(snapshot.detailFields[0]!.miniExtConfig!, {
                    validUrlButtonLabel: 'Replacement caption',
                });
            })
        );
        assert.equal(reads, 1);
        const cell = fixture.view.node.querySelector('tbody td');
        assert.equal(cell?.textContent, 'Value unavailable');
        assert.equal(cell?.querySelector('a[href]'), null);
        assert.deepEqual(fixture.routes, [
            'fetchRecordsForLinkedTableOnPortal',
        ]);
        assert.deepEqual(fixture.saves, []);
    });
});
