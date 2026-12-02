import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

export const linkedRecordsReactTypedConsumer = `
import * as React from 'react';
import { renderMultipleRecordLinksField, AirtableForm, AirtableGrid, AirtableList, type LinkedRecordsFieldOptions } from '@miniextensions/sdk/react';
import type { FieldRendererProps, FieldRendererSlots, FormRenderScope, PortalRenderScope } from '@miniextensions/sdk/ui';
const options: LinkedRecordsFieldOptions = {className: 'custom'};
const slots: FieldRendererSlots<React.ReactNode> = {renderMultipleRecordLinksField};
export function Direct(props: FieldRendererProps<'multipleRecordLinks'>) {return renderMultipleRecordLinksField(props, options);}
export function Screens({form, portal}: {form: FormRenderScope; portal: PortalRenderScope}) {
 return <><AirtableForm scope={form} renderers={slots}>{state => <>{state.fields.map(field => field.node)}</>}</AirtableForm><AirtableGrid scope={portal} renderers={slots}>{state => <>{state.rows.map(row => row.cells.map(cell => cell.node))}</>}</AirtableGrid><AirtableList scope={portal} renderers={slots}>{state => <>{state.rows.map(row => row.cells.map(cell => cell.node))}</>}</AirtableList></>;
}
declare const single: FieldRendererProps<'singleSelect'>;
// @ts-expect-error Linked Records never replaces a select slot.
renderMultipleRecordLinksField(single);
// @ts-expect-error Linked Records values are native ID arrays, not rich records.
const invalid: FieldRendererProps<'multipleRecordLinks'>['value'] = [{id: 'rec_one', fields: {}}];
`;

async function checkPortalGridLinkedRecords({
    react,
    forms,
    portals,
    ui,
    h,
    act,
    createRoot,
    document,
}) {
    const { makePortal, page } = portalRecipeFixtures;
    const fieldId = 'fldRelatedProjects';
    const recordId = 'recProject';
    const fieldTitle = 'Related projects';
    const titleOverride = 'Projects alias';
    const names = [
        'Shared label',
        'A long linked record label that wraps inside the grid',
        'Shared label',
    ];
    const [first, second, blank, missing] = [
        'rec00000000000001',
        'rec00000000000002',
        'rec00000000000003',
        'rec00000000000004',
    ];
    const stored = [first, missing, second, blank, first];
    const primary = {
        id: 'fldLinkedTitle',
        name: 'Name',
        description: null,
        isComputed: false,
        isPrimaryField: true,
        config: { type: 'singleLineText', options: null },
    };
    const adjacent = { ...primary, id: 'fldAdjacent', name: 'Adjacent' };
    const stock = react.renderMultipleRecordLinksField;
    const modes = [
        'stock',
        'readonly-cell',
        'hide-title',
        'hidden',
        'display-mask',
        'write-mask',
        'computed',
        'custom',
        'list',
        'editable',
    ];

    for (const mode of modes) {
        const readOnlyCell = mode === 'readonly-cell';
        const bindingConfig = readOnlyCell ? { readOnly: true } : {};
        const field = {
            ...primary,
            id: fieldId,
            name: fieldTitle,
            isComputed: mode === 'computed',
            isPrimaryField: false,
            config: {
                type: 'multipleRecordLinks',
                options: {
                    linkedTableId: 'tblLinkedPills',
                    isReversed: false,
                    prefersSingleRecordLink: false,
                },
            },
        };
        const detail = {
            fieldId,
            fieldName: fieldTitle,
            titleOverride: mode === 'hide-title' ? titleOverride : null,
            isHidden: mode === 'hidden',
            fieldIsInEditingChildForm: false,
            childFormField:
                mode === 'write-mask'
                    ? {
                          idOrName: { type: 'id', id: fieldId },
                          config: {
                              type: 'multipleRecordLinks',
                              config: { maskPasswordOnLoginScreen: true },
                          },
                      }
                    : null,
            miniExtConfig:
                mode === 'display-mask'
                    ? { obscurePassword: true }
                    : mode === 'hide-title'
                      ? { showTitle: false }
                      : bindingConfig,
        };
        const portal = makePortal();
        const config =
            portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
        config.disableInlineEdit = false;
        Object.assign(config.customViews[0].config, {
            layout: 'grid',
            disableInlineEdit: false,
        });
        const details = [detail];
        if (mode === 'stock')
            details.push({
                ...detail,
                fieldId: adjacent.id,
                fieldName: adjacent.name,
            });
        portal.payload.linkedRecordFieldIdToDetailFields = {
            fld_children: details,
        };
        portal.payload.initialLinkedTableStates = {};
        const row = {
            id: recordId,
            fields: { [fieldId]: stored, [adjacent.id]: 'Adjacent value' },
        };
        const result = page([row], null, {
            customViewDetailFields: { fld_children: details },
            tableIdsToLinkedTableStates: {
                tbl_children: {
                    airtableFields:
                        mode === 'stock' ? [field, adjacent] : [field],
                    recordIdsToAirtableRecords: { [recordId]: row },
                },
                tblLinkedPills: {
                    airtableFields: [primary],
                    recordIdsToAirtableRecords: Object.fromEntries(
                        [
                            [first, names[0]],
                            [second, names[1]],
                            [blank, ''],
                        ].map(([id, label]) => [
                            id,
                            { id, fields: { [primary.id]: label } },
                        ])
                    ),
                },
            },
        });
        let reads = 0;
        let selections = 0;
        let submits = 0;
        const forbidden = [];
        const reject = (name) => () => {
            forbidden.push(name);
            throw Error(`Unexpected ${name}`);
        };
        const client = {
            getSession: () => ({ visitor: 'offline' }),
            portals: {
                listLinkedRecords: async () => {
                    reads++;
                    return structuredClone(result);
                },
                updateGridCell: reject('write'),
                listLinkedRecordOptions: reject('portal options'),
                loadChildForm: reject('child Form read'),
            },
            linkedRecords: { loadSelectedRecords: reject('selected read') },
            forms: {
                listLinkedRecordOptions: reject('Form options'),
                save: reject('Save'),
            },
        };
        const getScope = () => ({ ownerId: 'linked-grid', revision: 0 });
        const owner = portals.createPortalListOwner({
            client,
            portal,
            portalFieldId: 'fld_children',
            criteria: {
                selectedCustomViewId: 'view_example',
                searchTerm: null,
                sortFieldsByEndUser: null,
                filtersByEndUser: null,
                searchParamsMap: {},
                supportsEndUserSortCleanup: true,
                supportsEndUserFilterCleanup: true,
            },
            getScope,
        });
        let cell;
        let scope;
        const container = document.createElement('div');
        document.body.append(container);
        const root = createRoot(container);
        try {
            assert.equal(reads, 0);
            assert.equal(
                await owner.readFirst(owner.getSnapshot().revision, {
                    pagesToFetch: 1,
                    refreshLoggedInPortalRecord: false,
                }),
                true
            );
            const revision = owner.getSnapshot().revision;
            cell =
                readOnlyCell || mode === 'editable'
                    ? portals.createPortalCellBinding({
                          client,
                          schema: {
                              fieldType: 'multipleRecordLinks',
                              airtableField: field,
                              miniExtConfig: bindingConfig,
                          },
                          value: stored,
                          input: {
                              portalExtensionAccessToken:
                                  portal.payload.extensionAccessToken,
                              portalFieldId: 'fld_children',
                              recordFieldId: fieldId,
                              recordId,
                              selectedCustomViewId: 'view_example',
                          },
                          getScope,
                          isCurrent: () => owner.isCurrent(revision),
                          recovery: {
                              journal: new forms.RecoveryJournal(),
                              scope: {
                                  owner: 'linked-grid',
                                  parentFieldId: 'fld_children',
                                  tableId: 'tbl_children',
                                  childExtensionId: '',
                                  context: 'modal',
                              },
                              loadVersion: 1,
                          },
                      })
                    : undefined;
            scope = ui.createPortalRenderScope({
                owner,
                client,
                isCurrent: () => true,
                configurationRevision: () => 0,
                resolveCell: () => cell,
            });
            const host = scope.getSnapshot().rows[0].cells[0]?.host;
            const input = host?.getSnapshot().fields?.[0];
            if (mode === 'stock' || readOnlyCell) {
                assert.equal(
                    input.context,
                    readOnlyCell ? 'portal-cell' : 'portal-detail'
                );
                assert.equal(input.capability.type, 'readonly');
                assert.deepEqual(
                    input.linkedRecords.items.map((item) => item.state),
                    ['resolved', 'unavailable', 'resolved', 'blank', 'resolved']
                );
            }
            if (mode === 'editable') {
                assert.equal(input.context, 'portal-cell');
                assert.equal(input.capability.type, 'editable');
            }
            if (readOnlyCell) {
                assert.equal(cell.binding.getSnapshot().canEdit, false);
            }
            const Screen =
                mode === 'list' ? react.AirtableList : react.AirtableGrid;
            const renderers = {
                renderMultipleRecordLinksField:
                    mode === 'custom'
                        ? (props) => h('span', null, `Custom ${props.title}`)
                        : stock,
            };
            Object.defineProperty(renderers, 'renderSingleLineTextField', {
                value: ({ value }) => h('span', null, `Custom ${value}`),
            });
            const onClick = (event) => {
                selections++;
                event.currentTarget.focus();
            };
            const onSubmit = (event) => {
                event.preventDefault();
                submits++;
            };
            const layout = ({ rows }) => {
                const contents = rows[0].cells.map((cell) =>
                    h(
                        'td',
                        { key: cell.fieldId, tabIndex: -1, onClick },
                        cell.node
                    )
                );
                return h(
                    'form',
                    { onSubmit },
                    h('table', null, h('tbody', null, h('tr', null, contents)))
                );
            };
            await act(async () =>
                root.render(h(Screen, { scope, renderers }, layout))
            );
            const pills = [
                ...container.querySelectorAll(
                    '.mx-sdk-portal-grid-linked-pills li'
                ),
            ];
            const controls = 'button,input,select,textarea,[role="combobox"]';
            if (mode === 'stock' || readOnlyCell || mode === 'hide-title') {
                assert.deepEqual(
                    pills.map((pill) => pill.textContent),
                    names,
                    mode
                );
                assert.equal(container.querySelectorAll('li').length, 3);
                assert.equal(container.querySelector(controls), null);
                assert.doesNotMatch(container.textContent, /unavailable/i);
                if (mode !== 'hide-title') {
                    assert.equal(
                        container.querySelector('legend')?.textContent,
                        fieldTitle
                    );
                } else {
                    assert.equal(container.querySelector('legend'), null);
                    assert.equal(
                        container
                            .querySelector('fieldset')
                            .getAttribute('aria-label'),
                        titleOverride
                    );
                }
                if (mode === 'stock')
                    assert.equal(
                        container.querySelector('td + td')?.textContent,
                        'Custom Adjacent value'
                    );
                await act(async () => pills[0].click());
                assert.equal(
                    document.activeElement,
                    container.querySelector('td')
                );
                assert.equal(selections, 1);
            } else {
                assert.deepEqual(pills, []);
                if (mode === 'hidden')
                    assert.equal(container.querySelector('td'), null);
                if (['hidden', 'display-mask', 'write-mask'].includes(mode)) {
                    for (const name of names)
                        assert.ok(!container.textContent.includes(name), mode);
                }
                if (mode === 'custom')
                    assert.equal(
                        container.querySelector('td').textContent,
                        `Custom ${fieldTitle}`
                    );
                if (mode === 'list' || mode === 'computed')
                    assert.equal(
                        container.querySelectorAll('button:disabled').length,
                        6
                    );
                if (mode === 'editable')
                    assert.ok(container.querySelector('button:not(:disabled)'));
            }
            for (const id of stored)
                assert.ok(!container.innerHTML.includes(id));
            assert.deepEqual(
                owner.getRecords(owner.getSnapshot().revision).records[0]
                    .fields[fieldId],
                stored
            );
            if (readOnlyCell) {
                const binding = cell.binding.getSnapshot();
                assert.deepEqual(binding.value, stored);
                assert.equal(binding.dirty, false);
            }
            await act(async () => owner.destroy());
            assert.equal(scope.getSnapshot().retired, true);
            if (host) assert.equal(host.getSnapshot().status, 'retired');
            assert.equal(container.innerHTML, '');
            assert.equal(reads, 1);
            assert.equal(submits, 0);
            assert.deepEqual(forbidden, []);
        } finally {
            await act(async () => root.unmount());
            scope?.destroy();
            cell?.destroy();
            owner.destroy();
            container.remove();
        }
    }
}

/** Both module formats run through installed exports and actual Form and Portal hosts. */
export async function checkLinkedRecordsRendererConsumer({
    consumerDirectory,
    happyDomModulePath,
}) {
    const require = createRequire(join(consumerDirectory, 'package.json'));
    const { Window } = await import(pathToFileURL(happyDomModulePath));
    const window = new Window();
    const keys = [
        'window',
        'document',
        'navigator',
        'HTMLElement',
        'HTMLInputElement',
        'IS_REACT_ACT_ENVIRONMENT',
    ];
    const originals = keys.map((key) =>
        Object.getOwnPropertyDescriptor(globalThis, key)
    );
    for (const key of keys)
        Object.defineProperty(globalThis, key, {
            configurable: true,
            writable: true,
            value: key === 'IS_REACT_ACT_ENVIRONMENT' ? true : window[key],
        });
    const { createElement: h, act, StrictMode } = require('react');
    const { createRoot } = require('react-dom/client');
    let checks = 0;
    const additionResults = [];
    try {
        assert.match(
            readFileSync(
                require.resolve('@miniextensions/sdk/react/linked-records.css'),
                'utf8'
            ),
            /\.mx-sdk-linked-records-field/
        );
        const cases = ['esm', 'cjs'].flatMap((format) =>
            ['presentation', 'one-record', 'unlimited', 'portal-grid'].map(
                (scenario) => ({ format, scenario })
            )
        );
        for (const { format, scenario } of cases) {
            const load = (name) =>
                format === 'cjs'
                    ? require(`@miniextensions/sdk/${name}`)
                    : import(
                          pathToFileURL(
                              join(
                                  consumerDirectory,
                                  `node_modules/@miniextensions/sdk/dist/esm/${name}/index.js`
                              )
                          )
                      );
            const [react, forms, ui] = await Promise.all(
                ['react', 'forms', 'ui'].map(load)
            );
            assert.equal(
                typeof react.renderMultipleRecordLinksField,
                'function'
            );
            if (scenario === 'portal-grid') {
                await checkPortalGridLinkedRecords({
                    react,
                    forms,
                    portals: await load('portals'),
                    ui,
                    h,
                    act,
                    createRoot,
                    document: window.document,
                });
                checks++;
                continue;
            }
            const loaded = portalRecipeFixtures.makeForm({
                childExtensionInfo: { accessType: { type: 'create' } },
            });
            loaded.payload.hasParentExtension = false;
            loaded.payload.fieldIdsInForm = ['links'];
            loaded.payload.formRecord.data.links =
                scenario === 'presentation'
                    ? ['rec_one', 'rec_hidden', 'rec_one']
                    : ['rec_one'];
            const primary = {
                id: 'name',
                name: 'Name',
                description: null,
                isComputed: false,
                isPrimaryField: true,
                config: { type: 'singleLineText', options: null },
            };
            loaded.payload.fieldIdsToSchemas.links = {
                fieldType: 'multipleRecordLinks',
                airtableField: {
                    ...primary,
                    id: 'links',
                    name: 'Projects',
                    isPrimaryField: false,
                    config: {
                        type: 'multipleRecordLinks',
                        options: {
                            linkedTableId: 'labels',
                            isReversed: false,
                            prefersSingleRecordLink: false,
                        },
                    },
                },
                miniExtConfig:
                    scenario === 'one-record'
                        ? { maxRecordsToSelectOrCreate: '1' }
                        : {},
            };
            loaded.payload.linkedRecordFieldIdToDetailFields.links = [
                {
                    fieldId: 'name',
                    fieldName: 'Name',
                    titleOverride: null,
                    isHidden: false,
                    fieldIsInEditingChildForm: false,
                    childFormField: null,
                    miniExtConfig: {},
                },
            ];
            let reads = 0,
                saves = 0;
            const client = {
                getSession: () => ({}),
                linkedRecords: {
                    loadSelectedRecords: async () => {
                        reads++;
                        return {
                            labels: {
                                airtableFields: [primary],
                                recordIdsToAirtableRecords: {
                                    rec_one: {
                                        id: 'rec_one',
                                        fields: { name: 'Visible' },
                                    },
                                },
                            },
                        };
                    },
                },
                forms: {
                    save: async () => {
                        saves++;
                        throw Error('No implicit Save');
                    },
                },
            };
            const owner = forms.createFormFieldBindings({
                loaded,
                client,
                getScope: () => ({
                    ownerId: 'linked-renderer-consumer',
                    revision: 0,
                }),
                saveOptions: {
                    captchaVal: null,
                    isComputeMode: false,
                    context: { type: 'direct-url' },
                    searchQuery: {},
                    conditionalLinkedRecordFieldIdsToFilteringValues: {},
                },
            });
            const host = ui.createFormFieldRendererHost({
                fields: owner,
                fieldId: 'links',
                isCurrent: () => true,
                configurationRevision: () => 0,
            });
            const container = window.document.createElement('div');
            window.document.body.append(container);
            const root = createRoot(container);
            const button = (name) => {
                const button = [...container.querySelectorAll('button')].find(
                    (n) =>
                        n.getAttribute('aria-label') === name ||
                        n.textContent === name
                );
                assert.ok(button, name);
                return button;
            };
            try {
                await act(async () =>
                    root.render(
                        h(
                            StrictMode,
                            null,
                            h(react.FieldRenderer, {
                                host,
                                renderers: {
                                    renderMultipleRecordLinksField:
                                        react.renderMultipleRecordLinksField,
                                },
                            })
                        )
                    )
                );
                assert.equal(reads, 0);
                if (scenario !== 'presentation') {
                    await act(async () => button('Load selected').click());
                    assert.equal(reads, 1);
                    assert.equal(
                        container.querySelector(
                            '.mx-sdk-linked-records-values li span'
                        )?.textContent,
                        'Visible'
                    );
                    await act(async () =>
                        owner.setLinkedOptions('links', [
                            { value: 'rec_new', label: 'New record' },
                        ])
                    );
                    const value = () =>
                        owner.field('links').getSnapshot().value;
                    const add = button('New record');
                    const initiallyDisabled = add.disabled;
                    await act(async () => add.click());
                    const afterFirstAdd = value();
                    let afterRemove = null;
                    let replacement = null;
                    if (scenario === 'one-record') {
                        await act(async () =>
                            button('Remove selected record 1').click()
                        );
                        afterRemove = value();
                        if (afterRemove.length === 0) {
                            assert.equal(button('New record').disabled, false);
                            await act(async () => button('New record').click());
                            replacement = value();
                        }
                    }
                    additionResults.push({
                        format,
                        scenario,
                        initiallyDisabled,
                        afterFirstAdd,
                        afterRemove,
                        replacement,
                        saves,
                    });
                    checks++;
                    continue;
                }
                assert.equal(
                    container.querySelectorAll(
                        '.mx-sdk-linked-records-values li'
                    ).length,
                    3
                );
                assert.doesNotMatch(container.innerHTML, /rec_one|rec_hidden/);
                checks++;
                await act(async () => button('Load selected').click());
                assert.equal(reads, 1);
                assert.equal(
                    [
                        ...container.querySelectorAll(
                            '.mx-sdk-linked-records-values li span'
                        ),
                    ]
                        .map((n) => n.textContent)
                        .join('|'),
                    'Visible|Linked record unavailable|Visible'
                );
                checks++;
                await act(async () =>
                    owner.setLinkedOptions('links', [
                        { value: 'rec_new', label: 'New record' },
                        { value: 'rec_id_fallback', label: 'rec_id_fallback' },
                    ])
                );
                assert.doesNotMatch(container.innerHTML, /rec_id_fallback/);
                assert.ok(button('Unnamed linked record'));
                await act(async () => button('New record').click());
                assert.deepEqual(owner.field('links').getSnapshot().value, [
                    'rec_one',
                    'rec_hidden',
                    'rec_new',
                ]);
                assert.equal(saves, 0);
                checks++;
            } finally {
                await act(async () => root.unmount());
                host.dispose();
                owner.destroy();
                container.remove();
            }
        }
    } finally {
        keys.forEach((key, i) => {
            if (originals[i])
                Object.defineProperty(globalThis, key, originals[i]);
            else Reflect.deleteProperty(globalThis, key);
        });
        await window.happyDOM.close();
    }
    assert.deepEqual(
        additionResults,
        ['esm', 'cjs'].flatMap((format) => [
            {
                format,
                scenario: 'one-record',
                initiallyDisabled: true,
                afterFirstAdd: ['rec_one'],
                afterRemove: [],
                replacement: ['rec_new'],
                saves: 0,
            },
            {
                format,
                scenario: 'unlimited',
                initiallyDisabled: false,
                afterFirstAdd: ['rec_one', 'rec_new'],
                afterRemove: null,
                replacement: null,
                saves: 0,
            },
        ])
    );
    return { checks, additionResults };
}
