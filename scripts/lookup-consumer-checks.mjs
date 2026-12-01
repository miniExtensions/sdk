import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { portalRecipeFixtures as fixtures } from './portal-recipe-checks.mjs';

export const lookupReactTypedConsumer = `
import type { ReactNode } from 'react';
import { LookupField, renderLookupField, AirtableForm, AirtableGrid, AirtableList, type LookupFieldProps, type LookupFieldOptions } from '@miniextensions/sdk/react';
import type { FieldRendererProps, FieldRendererSlots, FormRenderScope, PortalRenderScope } from '@miniextensions/sdk/ui';
const options: LookupFieldOptions = {className:'lookup-consumer'};
// @ts-expect-error Lookup grants no editor option.
const write: LookupFieldOptions = {setValue: (value: unknown) => {}};
// @ts-expect-error Lookup has no Clear action.
const clear: LookupFieldOptions = {clearLabel:'Clear'};
// @ts-expect-error Lookup grants no hydration option.
const hydrate: LookupFieldOptions = {readSelected: () => {}};
// @ts-expect-error LookupField is not a core export.
import { LookupField as coreLookup } from '@miniextensions/sdk';
// @ts-expect-error Lookup renderer is not a headless UI export.
import { renderLookupField as headlessLookup } from '@miniextensions/sdk/ui';
// @ts-expect-error The internal control is not a public React export.
import { LookupControl } from '@miniextensions/sdk/react';
export const renderers: FieldRendererSlots<ReactNode> = {renderMultipleLookupValuesField: props => renderLookupField(props,options)};
export function Bound(props:LookupFieldProps) {return <LookupField {...props} {...options}/>;}
export function Override(props:LookupFieldProps) {return <LookupField {...props} render={({snapshot}) => <span>{String(snapshot.value ?? '')}</span>}/>;}
export function Kinds(lookup:FieldRendererProps<'multipleLookupValues'>,rollup:FieldRendererProps<'rollup'>,formula:FieldRendererProps<'formula'>) {
 const readonly: {type:'readonly'}=lookup.capability;
 // @ts-expect-error Physical Rollup has a different scalar/array contract.
 renderLookupField(rollup);
 // @ts-expect-error Physical Formula is not a Lookup.
 renderLookupField(formula);
 // @ts-expect-error Lookup scalar values are not admitted.
 const scalar: FieldRendererProps<'multipleLookupValues'>['value']=1;
 // @ts-expect-error Lookup has no editable capability.
 const editable: FieldRendererProps<'multipleLookupValues'>['capability']={type:'editable',setValue:()=>({accepted:true})};
 return readonly;
}
export function Compositions({form,portal}:{form:FormRenderScope;portal:PortalRenderScope}) {return <>
 <AirtableForm scope={form} renderers={renderers}>{state=>state.fields.map(field=>field.node)}</AirtableForm>
 <AirtableGrid scope={portal} renderers={renderers}>{state=>state.rows.flatMap(row=>row.cells.map(cell=>cell.node))}</AirtableGrid>
 <AirtableList scope={portal} renderers={renderers}>{state=>state.rows.flatMap(row=>row.cells.map(cell=>cell.node))}</AirtableList>
 </>;}
`;

/** Synthetic accepted arrays; no collection hydration or invented provenance. */
export function lookupLoadedFixture() {
    const loaded = fixtures.makeForm({
        childExtensionInfo: { accessType: { type: 'create' } },
    });
    loaded.payload.hasParentExtension = false;
    loaded.payload.publicFields.state = {
        ...loaded.payload.publicFields.state,
        multiPageFormMode: 'multi-page',
        promptUserBeforeSubmission: false,
        enableFormComputeMode: false,
        autoSubmitAfterPrefill: false,
    };
    const number = { type: 'number', options: { precision: 2 } },
        text = { type: 'singleLineText', options: null };
    const data = [
        ['amount', number, [-1234.567], '-1234.57'],
        [
            'text',
            text,
            ['<img src="https://secret.invalid/image">\n**literal**'],
            '<img src="https://secret.invalid/image">\n**literal**',
        ],
        ['empty', number, [], ''],
        ['null', number, null, ''],
        ['missing', number, undefined, ''],
        ['error', number, { error: '#ERROR!' }, '#ERROR!'],
        [
            'special',
            number,
            [0, { specialValue: 'Infinity' }, null, 0],
            '0.00, Infinity, 0.00',
        ],
        [
            'choices',
            { type: 'multipleSelects', options: { choices: [] } },
            ['a', 'a', 'b'],
            'a, a, b',
        ],
        [
            'attachments',
            { type: 'multipleAttachments', options: { isReversed: false } },
            [{ filename: 'file.txt', url: 'https://files.invalid/supplied' }],
            'file.txt (https://files.invalid/supplied)',
        ],
        [
            'button',
            { type: 'button', options: null },
            [{ url: 'https://example.invalid/supplied', label: 'Go' }],
            'https://example.invalid/supplied',
        ],
        [
            'linked',
            {
                type: 'multipleRecordLinks',
                options: {
                    linkedTableId: 'private_target_table',
                    isReversed: false,
                    prefersSingleRecordLink: false,
                },
            },
            ['rec12345678901234', 'Supplied label', 'rec12345678901234'],
            'Unavailable, Supplied label, Unavailable',
        ],
        [
            'nested',
            {
                type: 'multipleLookupValues',
                options: {
                    isValid: true,
                    recordLinkFieldId: 'source_link',
                    fieldIdInLinkedTable: 'foreign_field',
                    result: number,
                },
            },
            [1, 2],
            '1.00, 2.00',
        ],
        ['invalid', null, { error: '#REF!' }, '#REF!'],
        ['invalid-empty', null, [1], ''],
        [
            'masked',
            text,
            ['PRIVATE_MASKED_VALUE https://private.invalid'],
            '••••••••',
        ],
        ['masked-error', null, { error: 'PRIVATE_NATIVE_ERROR' }, '••••••••'],
    ];
    loaded.payload.fieldIdsInForm = data.map(([id]) => id);
    for (const [id, result, value] of data) {
        if (value === undefined) delete loaded.payload.formRecord.data[id];
        else loaded.payload.formRecord.data[id] = value;
        loaded.payload.fieldIdsToSchemas[id] = {
            fieldType: 'multipleLookupValues',
            airtableField: {
                id,
                name: id,
                description: null,
                isComputed: false,
                isPrimaryField: false,
                config: {
                    type: 'multipleLookupValues',
                    options: {
                        isValid: result !== null,
                        result,
                        recordLinkFieldId: 'private_source_link',
                        fieldIdInLinkedTable: 'private_source_field',
                    },
                },
            },
            miniExtConfig: {
                hideFieldIfEmpty: false,
                ...(id.startsWith('masked')
                    ? { obscurePassword: true }
                    : {
                          renderLookupAsHTML: true,
                          renderLookupAsAttachment: true,
                          displayAsButton: true,
                      }),
            },
        };
    }
    return {
        loaded,
        expected: data.map(([id, , , expected]) => [id, expected]),
    };
}

/** Match the shipped starter's root record editor with synthetic transport. */
export function starterPlainTextLookupFixture(variant = 'exact') {
    const { loaded } = lookupLoadedFixture();
    const template = loaded.payload.fieldIdsToSchemas.text;
    const long =
        'Verify the stored spelling, spacing and wrap after this handoff';
    const mixed = variant === 'omitted' || variant === 'malformed';
    const firstValues = mixed
        ? ['Good', 'Also good']
        : [
              'Ready',
              variant === 'literal'
                  ? '  ' + long + '\n**literal** Ω <tag>  '
                  : long,
          ];
    const rows = [
        {
            id: 'fld_two',
            title: 'Two-member Lookup',
            values: firstValues,
            storedValues:
                variant === 'omitted'
                    ? ['Good', { text: ' ' }, 'Also good']
                    : variant === 'malformed'
                      ? ['Good', 42, 'Also good']
                      : firstValues,
            malformed: variant === 'malformed',
            maskPolicy: 'obscurePassword',
        },
        {
            id: 'fld_one',
            title: 'One-member Lookup',
            values: ['Only one result'],
            maskPolicy: 'maskPasswordOnLoginScreen',
        },
    ].map((row) => ({
        storedValues: row.values,
        malformed: false,
        ...row,
        masked: variant === 'masked',
    }));
    const note = 'Keep this existing record note.';
    const following = {
        fieldType: 'singleLineText',
        airtableField: {
            id: 'fld_note',
            name: 'Delivery note',
            isComputed: false,
            config: { type: 'singleLineText', options: null },
        },
    };
    const idEntries = [['fld_note', following]];
    const titleEntries = [['Delivery note', following]];
    for (const [index, row] of rows.entries()) {
        const lookup = structuredClone(template);
        Object.assign(lookup.airtableField, {
            id: row.id,
            name: row.title,
            isComputed: true,
            isPrimaryField: false,
        });
        lookup.airtableField.config.options.recordLinkFieldId = [
            'fld_link_a',
            'fld_link_b',
        ][index];
        lookup.miniExtConfig = {
            readOnly: true,
            hideFieldIfEmpty: false,
            ...(row.masked ? { [row.maskPolicy]: true } : {}),
        };
        idEntries.push([row.id, lookup]);
        titleEntries.push([row.title, lookup]);
    }
    Object.assign(loaded, { language: 'en', themeColor: 'blue' });
    loaded.payload.publicFields.state.multiPageFormMode = 'one-page';
    Object.assign(loaded.payload, {
        fieldIdsInForm: [...rows.map((row) => row.id), 'fld_note'],
        fieldIdsToSchemas: Object.fromEntries(idEntries),
        fieldNamesToSchemas: Object.fromEntries(titleEntries),
        formRecord: {
            type: 'edit',
            recordId: 'rec_local',
            tableId: 'tbl_children',
            data: {
                ...Object.fromEntries(
                    rows.map((row) => [row.id, row.storedValues])
                ),
                fld_note: note,
            },
        },
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return { loaded, rows, note };
}

const starterLookupMask = '••••••••';
const lookupMemberSelector = '.starter-readonly-lookup-member';
const lookupMessageSelector = '.starter-readonly-lookup-message';
const readStarterLookupFields = (window, form, rows, baseline) => {
    return rows.map(
        ({ id, title, values, storedValues, masked, malformed }) => {
            const box = form.querySelector(`textarea[data-field-id="${id}"]`);
            const field = form.querySelector(`div[data-field-id="${id}"]`);
            if (baseline) {
                assert.ok(
                    !field,
                    'Expected no passive Lookup on the baseline.'
                );
                assert.ok(
                    box?.disabled,
                    'Expected the legacy disabled Lookup textarea.'
                );
                assert.equal(
                    box.value,
                    masked
                        ? starterLookupMask
                        : JSON.stringify(storedValues, null, 2)
                );
                return { id, textarea: box.value, disabled: box.disabled };
            }
            assert.ok(!box, 'Expected no legacy Lookup textarea.');
            assert.ok(field, 'Expected a passive Lookup field.');
            assert.equal(field.closest('[inert], [hidden]'), null);
            assert.ok(
                [...field.children].some((node) => node.textContent === title)
            );
            assert.equal(
                field.querySelector(
                    'input, textarea, select, button, a, img, strong, [contenteditable], [tabindex], [role="button"]'
                ),
                null
            );
            const nodes = [...field.querySelectorAll(lookupMemberSelector)];
            const members = nodes.map((node) => node.textContent);
            assert.deepEqual(members, masked ? [] : values);
            for (const node of nodes) {
                assert.equal(node.tagName, 'P');
                assert.equal(
                    window.getComputedStyle(node).whiteSpace,
                    'pre-wrap'
                );
                assert.equal(node.childElementCount, 0);
            }
            const items = [
                ...field.querySelectorAll(
                    `${lookupMemberSelector}, ${lookupMessageSelector}`
                ),
            ].map((node) => node.textContent);
            assert.deepEqual(
                items,
                masked
                    ? [starterLookupMask]
                    : malformed
                      ? [values[0], 'Value unavailable', values[1]]
                      : values
            );
            if (masked)
                for (const value of values)
                    assert.equal(field.textContent.includes(value), false);
            return { id, title, members, items };
        }
    );
};

/** Check packed starter data and presentation without provider or write access. */
export async function checkBrowserPlainTextLookupExample({
    generatedDirectory,
    happyDomModulePath,
    baseline = false,
}) {
    const { Window } = await import(pathToFileURL(happyDomModulePath));
    const html = readFileSync(join(generatedDirectory, 'index.html'), 'utf8');
    const css = readFileSync(join(generatedDirectory, 'styles.css'), 'utf8');
    const moduleUrl =
        'data:text/javascript;base64,' +
        readFileSync(join(generatedDirectory, 'main.js')).toString('base64');
    const results = [];
    const variants = baseline
        ? ['exact', 'masked']
        : ['exact', 'literal', 'masked', 'omitted', 'malformed'];
    for (const width of [375, 1280]) {
        for (const variant of variants) {
            const { loaded, rows, note } =
                starterPlainTextLookupFixture(variant);
            const original = structuredClone(loaded.payload.formRecord);
            const routes = [];
            let submits = 0;
            const window = new Window({
                url: 'https://example.test',
                width,
                height: 900,
                settings: {
                    disableCSSFileLoading: true,
                    disableJavaScriptFileLoading: true,
                },
            });
            const { document } = window;
            const globals = {
                document,
                location: window.location,
                Node: window.Node,
                HTMLElement: window.HTMLElement,
                HTMLInputElement: window.HTMLInputElement,
                HTMLSelectElement: window.HTMLSelectElement,
                HTMLButtonElement: window.HTMLButtonElement,
                fetch: async (input) => {
                    const route = new URL(String(input)).searchParams.get(
                        'route'
                    );
                    routes.push(route);
                    assert.deepEqual(routes, ['fetchExtensionForEndUser']);
                    return Response.json(loaded);
                },
            };
            const previous = Object.keys(globals).map((key) => [
                key,
                Object.getOwnPropertyDescriptor(globalThis, key),
            ]);
            try {
                document.write(
                    html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
                );
                const style = document.createElement('style');
                style.textContent = css;
                document.head.append(style);
                Object.assign(globalThis, globals);
                await import(`${moduleUrl}#plain-lookup-${width}-${variant}`);
                document.getElementById('api-origin').value =
                    'https://sdk.example.test';
                document.getElementById('share-id').value = 'share_example';
                document.getElementById('connection-form').dispatchEvent(
                    new window.Event('submit', {
                        bubbles: true,
                        cancelable: true,
                    })
                );
                const noteSelector = 'input[data-field-id="fld_note"]';
                for (
                    let turn = 0;
                    turn < 200 && !document.querySelector(noteSelector);
                    turn++
                )
                    await new Promise((resolve) => setImmediate(resolve));
                const draft = document.querySelector(noteSelector);
                assert.ok(draft, 'Packed Lookup Form did not mount.');
                const form = draft.closest('form');
                assert.ok(form);
                if (baseline) {
                    const walker = document.createTreeWalker(
                        form,
                        window.NodeFilter.SHOW_TEXT
                    );
                    const expected = rows.flatMap((row) => row.values);
                    while (walker.nextNode())
                        assert.ok(
                            !expected.includes(walker.currentNode.textContent),
                            'Baseline exposed a standalone Lookup member.'
                        );
                }
                form.addEventListener('submit', (event) => {
                    event.preventDefault();
                    submits++;
                });
                assert.equal(draft.value, note);
                const fields = readStarterLookupFields(
                    window,
                    form,
                    rows,
                    baseline
                );
                draft.focus();
                assert.equal(document.activeElement, draft);
                draft.value = 'Updated delivery note.';
                draft.dispatchEvent(
                    new window.Event('input', { bubbles: true })
                );
                await new Promise((resolve) => setImmediate(resolve));
                const editedDraft = document.querySelector(noteSelector)?.value;
                assert.equal(editedDraft, 'Updated delivery note.');
                assert.deepEqual(
                    readStarterLookupFields(window, form, rows, baseline),
                    fields
                );
                assert.deepEqual(loaded.payload.formRecord, original);
                assert.deepEqual(routes, ['fetchExtensionForEndUser']);
                assert.equal(submits, 0);
                results.push({
                    width,
                    variant,
                    fields,
                    originalNote: note,
                    editedDraft,
                    originalRecordUnchanged: true,
                    routes,
                    submits,
                });
            } finally {
                for (const [key, descriptor] of previous) {
                    if (descriptor)
                        Object.defineProperty(globalThis, key, descriptor);
                    else Reflect.deleteProperty(globalThis, key);
                }
                await window.happyDOM.close();
            }
        }
    }
    return results;
}

export async function checkLookupConsumer({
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
    try {
        for (const format of ['esm', 'cjs']) {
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
            const [ui, forms, react] = await Promise.all(
                ['ui', 'forms', 'react'].map(load)
            );
            assert.equal(ui.renderLookupField, undefined);
            assert.equal(typeof react.LookupField, 'function');
            const { loaded, expected } = lookupLoadedFixture();
            let requests = 0,
                amountProps;
            const fields = forms.createFormFieldBindings({
                loaded,
                client: {
                    getSession: () => ({}),
                    forms: {
                        save: async () => {
                            requests++;
                            throw Error('No Lookup Save');
                        },
                    },
                },
                getScope: () => ({ ownerId: 'lookup-consumer', revision: 0 }),
                saveOptions: {
                    captchaVal: null,
                    isComputeMode: false,
                    context: { type: 'direct-url' },
                    searchQuery: {},
                    conditionalLinkedRecordFieldIdsToFilteringValues: {},
                },
            });
            const scope = ui.createFormRenderScope({
                fields,
                isCurrent: () => true,
                configurationRevision: () => 0,
            });
            const container = window.document.createElement('div');
            window.document.body.append(container);
            const root = createRoot(container);
            try {
                const renderers = {
                    renderMultipleLookupValuesField: (props) => {
                        if (props.fieldId === 'amount') amountProps = props;
                        return h(
                            'div',
                            { 'data-field': props.fieldId },
                            react.renderLookupField(props)
                        );
                    },
                };
                await act(async () =>
                    root.render(
                        h(
                            StrictMode,
                            null,
                            h(
                                react.AirtableForm,
                                { scope, renderers },
                                (state) =>
                                    state.fields.map((field) => field.node)
                            )
                        )
                    )
                );
                for (const [id, expectedText] of expected) {
                    assert.equal(
                        container.querySelector(`[data-field="${id}"] output`)
                            .textContent,
                        expectedText
                    );
                    assert.equal(fields.field(id).getSnapshot().canEdit, false);
                    checks++;
                }
                assert.equal(
                    container.querySelector('input,button,a,img,iframe'),
                    null
                );
                assert.equal(container.innerHTML.includes('PRIVATE_'), false);
                assert.equal(
                    container.innerHTML.includes('rec12345678901234'),
                    false
                );
                assert.equal(requests, 0);
                assert(amountProps);
                for (const value of [
                    1,
                    [[1]],
                    new Array(1),
                    [{ linkedRecordId: 'rec12345678901234', value: 1 }],
                ]) {
                    await act(async () =>
                        root.render(
                            react.renderLookupField({ ...amountProps, value })
                        )
                    );
                    assert.equal(
                        container.querySelector('output').textContent,
                        'Unavailable'
                    );
                    checks++;
                }
                const bad = {
                    ...amountProps,
                    field: {
                        ...amountProps.field,
                        config: {
                            ...amountProps.field.config,
                            options: {
                                ...amountProps.field.config.options,
                                result: { type: 'manualSort', options: null },
                            },
                        },
                    },
                };
                await act(async () =>
                    root.render(react.renderLookupField(bad))
                );
                assert.equal(
                    container.querySelector('output').textContent,
                    'Unavailable'
                );
                checks++;
                const binding = fields.field('amount');
                const before = binding.getSnapshot();
                binding.setValue = () => {
                    throw Error('Do not borrow a Lookup setter');
                };
                await act(async () =>
                    root.render(h(react.LookupField, { binding }))
                );
                assert.equal(
                    container.querySelector('output').textContent,
                    '-1234.57'
                );
                assert.deepEqual(binding.getSnapshot().value, before.value);
                assert.equal(binding.getSnapshot().dirty, before.dirty);
                await act(async () => fields.destroy());
                assert.equal(container.querySelector('output'), null);
                checks++;
            } finally {
                await act(async () => root.unmount());
                scope.destroy();
                fields.destroy();
                container.remove();
            }
        }
    } finally {
        keys.forEach((key, index) => {
            if (originals[index])
                Object.defineProperty(globalThis, key, originals[index]);
            else Reflect.deleteProperty(globalThis, key);
        });
        await window.happyDOM.close();
    }
    return { checks };
}
