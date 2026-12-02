import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const { makePortal, page } = portalRecipeFixtures;
const fieldId = 'fldPortalRichText';
const titleId = 'fldProjectName';
const target = 'recProject';
const sibling = 'recOtherProject';
const literal = 'Updated **rich** text';
const escaped = 'Updated \\*\\*rich\\*\\* text';
const formatted = 'Keep **bold** and [link](https://example.invalid/example).';
const typedNewlines = 'A \\*\nSecond line\n\n';
const escapedNewlines = 'A ' + '\\'.repeat(3) + '*\nSecond line\n\n';
const updateRoute = '/api/trpc/airtable.updatePortalRecord';
const userRoute = '/api/trpc/airtable.getUserRecord';
const loadRoutes = [
    'fetchExtensionForEndUser',
    'fetchRecordsForLinkedTableOnPortal',
];
const api = 'https://sdk.example.test';

const cases = [
    {
        mode: 'write',
        stored: 'Starting evidence',
        visible: 'Starting evidence',
        typed: literal,
        expected: escaped,
    },
    { mode: 'reopen-native', stored: escaped + '\n', visible: literal },
    { mode: 'formatted', stored: formatted + '\n', visible: formatted },
    {
        mode: 'formatted-append',
        stored: formatted + '\n',
        visible: formatted,
        typed: formatted + ' More *literal*.',
        expected: formatted + ' More \\*literal\\*.',
    },
    {
        mode: 'formatted-insert',
        stored: formatted + '\n',
        visible: formatted,
        typed: formatted.replace(' and ', ' with *literal* and '),
        expected: formatted.replace(' and ', ' with \\*literal\\* and '),
    },
    {
        mode: 'prepend-literal-to-formatting',
        stored: '**bold** stays.\n',
        visible: '**bold** stays.',
        typed: '***bold** stays.',
        caret: 1,
        expected: '\\***bold** stays.',
    },
    {
        mode: 'intentional-newlines',
        stored: 'Starting evidence',
        visible: 'Starting evidence',
        typed: typedNewlines,
        expected: escapedNewlines,
    },
    {
        mode: 'reopen-newlines',
        stored: escapedNewlines + '\n',
        visible: typedNewlines,
    },
    {
        mode: 'add-terminal-newline',
        stored: 'One more line\n',
        visible: 'One more line',
        typed: 'One more line\n',
        expected: 'One more line\n',
    },
];

const button = (root, label) =>
    [...root.querySelectorAll('button')].find(
        (node) => node.textContent.trim() === label
    );

async function waitFor(description, read) {
    for (let turn = 0; turn < 100; turn++) {
        const result = read();
        if (result) return result;
        await new Promise((resolve) => setImmediate(resolve));
    }
    assert.fail('Packed Grid Rich Text did not reach ' + description);
}

export async function checkBrowserGridRichTextExample({
    generatedDirectory,
    happyDomModulePath,
}) {
    const { Window } = createRequire(import.meta.url)(happyDomModulePath);
    const main = readFileSync(join(generatedDirectory, 'main.js')).toString(
        'base64'
    );
    const html = readFileSync(
        join(generatedDirectory, 'index.html'),
        'utf8'
    ).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
    const results = [];
    for (const example of cases) {
        const portal = makePortal();
        Object.assign(
            portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig,
            {
                layout: 'grid',
                disableInlineEdit: false,
                customViews: [
                    {
                        id: 'view_example',
                        config: { name: 'Example view', layout: 'grid' },
                    },
                ],
            }
        );
        const rows = [
            {
                id: target,
                fields: {
                    [titleId]: 'Target project',
                    [fieldId]: example.stored,
                },
            },
            {
                id: sibling,
                fields: {
                    [titleId]: 'Neighbor project',
                    [fieldId]: 'Neighbor **sentinel**\n',
                },
            },
        ];
        const siblingBefore = structuredClone(rows[1]);
        const fields = [
            {
                id: titleId,
                name: 'Project',
                config: { type: 'singleLineText', options: null },
            },
            {
                id: fieldId,
                name: 'Evidence',
                config: { type: 'richText', options: null },
            },
        ].map((field) => ({
            ...field,
            isComputed: false,
            isPrimaryField: field.id === titleId,
            description: '',
        }));
        const details = fields.map((field) => ({
            fieldId: field.id,
            fieldName: field.name,
            titleOverride: null,
            isHidden: false,
            fieldIsInEditingChildForm: false,
            childFormField: null,
            miniExtConfig: {},
        }));
        const routes = [];
        const writes = [];
        async function fixtureFetch(input, init) {
            const url = new URL(String(input));
            const route = url.searchParams.get('route') ?? url.pathname;
            routes.push(route);
            assert.equal(url.origin, api);
            if (route === loadRoutes[0]) return Response.json(portal);
            if (route === loadRoutes[1]) {
                const loaded = page(rows, null, {
                    customViewDetailFields: { fld_children: details },
                });
                loaded.tableIdsToLinkedTableStates.tbl_children.airtableFields =
                    fields;
                return Response.json(loaded);
            }
            if (route === updateRoute) {
                const input = JSON.parse(String(init.body));
                assert.equal(init.method, 'POST');
                const write = {
                    recordId: input.recordId,
                    fieldId: input.recordFieldId,
                    viewId: input.selectedCustomViewId,
                    value: input.value,
                };
                writes.push(write);
                assert.equal(write.recordId, target);
                assert.equal(write.fieldId, fieldId);
                assert.equal(typeof write.value, 'string');
                rows[0].fields[fieldId] = write.value + '\n';
                return Response.json({
                    result: {
                        data: {
                            record: rows[0],
                            auditTrail: null,
                            auditTrails: [],
                        },
                    },
                });
            }
            if (route === userRoute)
                return Response.json({
                    result: {
                        data: {
                            id: 'rec_user',
                            fields: portal.payload.formRecord.data,
                        },
                    },
                });
            throw Error('Unexpected Grid Rich Text operation: ' + route);
        }
        const window = new Window({
            url: 'https://example.test',
            settings: {
                disableCSSFileLoading: true,
                disableJavaScriptFileLoading: true,
            },
        });
        const document = window.document;
        function Option(text = '', value = '') {
            const option = document.createElement('option');
            option.textContent = text;
            option.value = value;
            return option;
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
            fetch: fixtureFetch,
        };
        const previous = Object.keys(globals).map((key) => [
            key,
            Object.getOwnPropertyDescriptor(globalThis, key),
        ]);
        try {
            document.write(html);
            Object.assign(globalThis, globals);
            await import(
                'data:text/javascript;base64,' +
                    main +
                    '#grid-rich-text-' +
                    example.mode
            );
            document.getElementById('api-origin').value = api;
            document.getElementById('share-id').value = 'share_example';
            const submit = (form) =>
                form.dispatchEvent(
                    new window.Event('submit', {
                        bubbles: true,
                        cancelable: true,
                    })
                );
            submit(document.getElementById('connection-form'));
            (
                await waitFor('Load records', () =>
                    button(document, 'Load records')
                )
            ).click();
            const row = await waitFor('the target on the accepted Grid', () =>
                document.querySelector(`tr[data-record-id="${target}"]`)
            );
            const headers = [
                ...row.closest('table').querySelectorAll('thead th'),
            ].map((header) => header.textContent);
            const evidenceIndex = headers.indexOf('Evidence');
            assert(evidenceIndex > 0);
            assert.equal(headers[evidenceIndex - 1], 'Project');
            const open = async () => {
                button(row.cells[evidenceIndex], 'Edit cell').click();
                const input = await waitFor('the Rich Text editor', () =>
                    document.querySelector(
                        `textarea[data-field-id="${fieldId}"]`
                    )
                );
                assert.equal(input.value, example.visible);
                assert.deepEqual(routes, loadRoutes);
                assert.deepEqual(writes, []);
                return input;
            };
            const type = (input, value, caret) => {
                input.value = value;
                if (caret !== undefined) input.setSelectionRange(caret, caret);
                input.dispatchEvent(
                    new window.Event('input', { bubbles: true })
                );
            };
            const closed = () =>
                waitFor(
                    'editor close',
                    () =>
                        !document.querySelector(
                            `textarea[data-field-id="${fieldId}"]`
                        ) &&
                        document
                            .getElementById('screen')
                            .getAttribute('aria-busy') === 'false'
                );
            const input = await open();
            if (example.typed !== undefined) {
                type(input, example.typed, example.caret);
                assert.equal(input.value, example.typed);
                submit(input.form);
                await closed();
            } else {
                button(input.form, 'Cancel').click();
                await closed();
                assert.deepEqual(routes, loadRoutes);
                if (example.mode === 'formatted') {
                    const unchanged = await open();
                    submit(unchanged.form);
                    await closed();
                    const reverted = await open();
                    type(reverted, 'Temporary unsaved literal edit');
                    type(reverted, example.visible);
                    submit(reverted.form);
                    await closed();
                }
            }
            const changed = example.expected !== undefined;
            assert.deepEqual(
                routes,
                changed ? [...loadRoutes, updateRoute, userRoute] : loadRoutes
            );
            assert.deepEqual(
                writes,
                changed
                    ? [
                          {
                              recordId: target,
                              fieldId,
                              viewId: 'view_example',
                              value: example.expected,
                          },
                      ]
                    : []
            );
            assert.equal(
                rows[0].fields[fieldId],
                changed ? example.expected + '\n' : example.stored
            );
            assert.equal(rows[0].fields[titleId], 'Target project');
            assert.deepEqual(rows[1], siblingBefore);
            const current = document.querySelector(
                `tr[data-record-id="${target}"]`
            );
            const other = document.querySelector(
                `tr[data-record-id="${sibling}"]`
            );
            assert.equal(
                current.cells[evidenceIndex - 1].firstChild.textContent,
                'Target project'
            );
            assert.equal(
                other.cells[evidenceIndex - 1].firstChild.textContent,
                'Neighbor project'
            );
            assert.equal(
                other.cells[evidenceIndex].firstChild.textContent,
                siblingBefore.fields[fieldId]
            );
            assert.equal(
                document.querySelector('[data-outer-form-panel]'),
                null
            );
            button(document, 'Disconnect').click();
            assert.equal(
                document.querySelector('#screen tbody tr, #screen textarea'),
                null
            );
            results.push({
                mode: example.mode,
                initial: example.visible,
                writes,
                stored: rows[0].fields[fieldId],
                adjacent: rows[0].fields[titleId],
                sibling: rows[1].fields,
                routes,
                disconnected: true,
            });
        } finally {
            for (const [key, descriptor] of previous) {
                if (descriptor === undefined)
                    Reflect.deleteProperty(globalThis, key);
                else Object.defineProperty(globalThis, key, descriptor);
            }
            await window.happyDOM.close();
        }
    }
    return results;
}
