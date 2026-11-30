import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';
import {
    AirtableFieldType,
    type MiniExtensionsClient,
    type RuntimeAirtableField,
    type RuntimeLinkedRecordDetailField,
} from '../src/runtime/index.js';
import { createOwnedCompiler } from './ownedCompiler.js';
import { portalFixture, portalListPage, portalPage } from './portalFixtures.js';

it('presents returned Select captions on passive Portal rows while preserving computed values', async (test) => {
    const compiler = createOwnedCompiler();
    const directory = await mkdtemp(
        join(tmpdir(), 'sdk-portal-select-labels-')
    );
    test.after(async () => {
        assert.ok(
            compiler.canCleanup(),
            'Portal bundle compiler remained live'
        );
        await rm(directory, { recursive: true, force: true });
    });
    const bundle = join(directory, 'portal.mjs');
    await compiler.build({
        entryPoints: [resolve('examples/browser/src/portal.ts')],
        alias: {
            '@miniextensions/sdk/auth': resolve('src/auth/index.ts'),
            '@miniextensions/sdk/ui': resolve('src/ui/index.ts'),
            '@miniextensions/sdk/forms': resolve('src/forms/index.ts'),
            '@miniextensions/sdk/portals': resolve('src/portals/index.ts'),
            '@miniextensions/sdk/formulas': resolve('src/formulas/index.ts'),
            '@miniextensions/sdk': resolve('src/runtime/index.ts'),
        },
        bundle: true,
        platform: 'node',
        format: 'esm',
        outfile: bundle,
        logLevel: 'silent',
    });
    const window = new Window({
        url: 'https://portal.example.test',
        settings: {
            disableCSSFileLoading: true,
            disableJavaScriptFileLoading: true,
        },
    });
    const { document } = window;
    function Option(text: string, value: string) {
        const node = document.createElement('option');
        node.textContent = text;
        node.value = value;
        return node;
    }
    const globals = {
        document,
        location: window.location,
        Node: window.Node,
        HTMLElement: window.HTMLElement,
        HTMLInputElement: window.HTMLInputElement,
        HTMLSelectElement: window.HTMLSelectElement,
        HTMLButtonElement: window.HTMLButtonElement,
        Option,
    };
    const previousGlobals = Object.keys(globals).map(
        (name) =>
            [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const
    );
    Object.assign(globalThis, globals);
    let view: { node: HTMLElement; destroy(): void } | undefined;
    test.after(async () => {
        try {
            view?.destroy();
        } finally {
            for (const [name, descriptor] of previousGlobals) {
                if (descriptor)
                    Object.defineProperty(globalThis, name, descriptor);
                else Reflect.deleteProperty(globalThis, name);
            }
            await window.happyDOM.close();
        }
    });
    const { createPortalView } = await import(pathToFileURL(bundle).href);
    const title: RuntimeAirtableField = {
        id: 'fld_title',
        name: 'Title',
        description: null,
        isPrimaryField: true,
        isComputed: false,
        config: { type: AirtableFieldType.SINGLE_LINE_TEXT, options: null },
    };
    const choices = [
        { id: 'sel_a', name: 'internal-a' },
        { id: 'sel_b', name: 'internal-b' },
    ];
    const choice: RuntimeAirtableField = {
        ...title,
        id: 'fld_tags',
        name: 'Tags',
        isPrimaryField: false,
        config: {
            type: AirtableFieldType.MULTIPLE_SELECTS,
            options: { choices },
        },
    };
    const status: RuntimeAirtableField = {
        ...choice,
        id: 'fld_status',
        name: 'Status',
        config: {
            type: AirtableFieldType.SINGLE_SELECT,
            options: { choices },
        },
    };
    const conditionsForOption = {
        logicalOperator: 'and' as const,
        conditions: [],
    };
    const display = {
        enableConditionalOptions: true,
        conditionsForOptions: [
            {
                id: 'rule_a',
                config: {
                    optionForConditions: 'sel_a',
                    name: 'Intake',
                    conditionsForOption,
                },
            },
            {
                id: 'rule_b',
                config: {
                    optionForConditions: 'sel_b',
                    name: 'Approved',
                    conditionsForOption,
                },
            },
        ],
    };
    const maskedDisplay = { ...display, obscurePassword: true };
    const fields = [
        title,
        choice,
        { ...choice, id: 'fld_masked', name: 'Masked' },
        { ...choice, id: 'fld_hidden', name: 'Hidden' },
        status,
        {
            ...status,
            id: 'fld_computed_status',
            name: 'Computed Status',
            isComputed: true,
        },
    ];
    const details: RuntimeLinkedRecordDetailField[] = fields.map((field) => ({
        fieldId: field.id,
        fieldName: field.name,
        titleOverride: null,
        isHidden: field.id === 'fld_hidden',
        fieldIsInEditingChildForm: false,
        childFormField: null,
        miniExtConfig:
            field === title
                ? undefined
                : field.id === 'fld_masked'
                  ? maskedDisplay
                  : display,
    }));
    const result = portalListPage({
        recordIds: ['rec_populated', 'rec_blank'],
        customViewDetailFields: { fld_children: details },
        tableIdsToLinkedTableStates: {
            table_children: {
                airtableFields: fields,
                recordIdsToAirtableRecords: {
                    rec_populated: {
                        id: 'rec_populated',
                        fields: {
                            fld_title: 'Adjacent title',
                            fld_tags: ['internal-b', 'internal-a'],
                            fld_masked: ['internal-a'],
                            fld_hidden: ['internal-b'],
                            fld_status: 'internal-a',
                            fld_computed_status: 'internal-a',
                        },
                    },
                    rec_blank: {
                        id: 'rec_blank',
                        fields: {
                            fld_title: 'Adjacent blank',
                            fld_tags: [],
                            fld_masked: [],
                            fld_status: null,
                            fld_computed_status: null,
                        },
                    },
                },
            },
        },
    });
    const original = structuredClone(result);
    const adapter = portalFixture(async () => result);
    const actions: Promise<void>[] = [];
    let submits = 0;
    const rendered: NonNullable<typeof view> = createPortalView({
        page: portalPage({
            disableInlineEdit: true,
            allowEditingRecords: false,
            allowCreatingRecords: false,
        }),
        client: adapter.client,
        getScope: () => ({ ownerId: 'select-labels-visitor', revision: 0 }),
        status() {},
        confirm: async () => false,
        openChild() {
            assert.fail('Passive rows cannot hand off to a child Form.');
        },
        run(
            _label: string,
            action: (context: {
                client: MiniExtensionsClient;
                signal: AbortSignal;
                current(): boolean;
            }) => Promise<void>
        ) {
            const pending = Promise.resolve().then(() =>
                action({
                    client: adapter.client,
                    signal: new AbortController().signal,
                    current: () => true,
                })
            );
            actions.push(pending);
            return pending;
        },
    });
    view = rendered;
    document.body.append(
        rendered.node as unknown as InstanceType<typeof window.HTMLElement>
    );
    rendered.node.addEventListener('submit', (event) => {
        submits++;
        event.preventDefault();
    });
    const load = Array.from(rendered.node.querySelectorAll('button')).find(
        (node) => node.textContent?.trim() === 'Load records'
    );
    assert.ok(load);
    load.click();
    await Promise.all(actions);
    assert.deepEqual(
        Array.from(rendered.node.querySelectorAll('thead th'), (heading) =>
            heading.textContent?.trim()
        ),
        ['Title', 'Tags', 'Masked', 'Status', 'Computed Status', 'Actions']
    );
    assert.deepEqual(
        Array.from(rendered.node.querySelectorAll('tbody tr'), (row) =>
            Array.from(row.querySelectorAll('td'), (cell) =>
                cell.textContent?.trim()
            )
        ),
        [
            [
                'Adjacent title',
                'Approved, Intake',
                '••••••••',
                'Intake',
                'internal-a',
                '',
            ],
            ['Adjacent blank', '', '••••••••', '', '', ''],
        ]
    );
    assert.deepEqual(result, original);
    assert.equal(adapter.calls.length, 1);
    assert.equal(adapter.mutations, 0);
    assert.equal(submits, 0);
});
