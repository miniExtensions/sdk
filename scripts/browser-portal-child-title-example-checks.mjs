import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const { makePortal, makeForm, page } = portalRecipeFixtures;
const rowId = 'rec_First';
const linkId = 'fld_paginated';
const tableId = 'tbl_paginated';
const childId = 'ext_synthetic_child';
const custom = {
    id: 'fld_modal_heading',
    name: 'Record heading',
    isPrimaryField: false,
    config: { type: 'singleLineText', options: null },
};
const primary = {
    id: 'fld_name',
    name: 'Name',
    isPrimaryField: true,
    config: { type: 'singleLineText', options: null },
};
const override = { ...custom, id: 'fld_view_heading' };
const link = {
    id: linkId,
    name: 'Paginated records',
    config: {
        type: 'multipleRecordLinks',
        options: {
            linkedTableId: tableId,
            isReversed: false,
            prefersSingleRecordLink: false,
        },
    },
};
const unnamed = 'Unnamed record';
const accepted = 'Accepted heading';
const decoy = 'Cached heading decoy';
const literal = '<img src=x> Ω & heading';
const loadRoute = 'fetchExtensionForEndUser';
const listRoute = 'fetchRecordsForLinkedTableOnPortal';
const api = 'https://sdk.example.test';

const controls = [
    ...[500, 1000].flatMap((width) =>
        ['accepted', 'withheld', 'hidden'].map((policy) => ({
            width,
            policy,
            name: policy + '-' + width,
            title: policy === 'accepted' ? accepted : unnamed,
        }))
    ),
    { width: 500, name: 'literal', value: literal, title: literal },
    {
        width: 1000,
        name: 'masked-french',
        policy: 'masked',
        language: 'fr',
        title: 'Enregistrement sans nom',
    },
    {
        width: 1000,
        name: 'custom-view',
        customView: 'override',
        title: 'View heading',
    },
    {
        width: 1000,
        name: 'custom-view-omitted',
        customView: 'omitted',
        title: null,
    },
    {
        width: 500,
        name: 'append-keeps-accepted',
        append: true,
        title: accepted,
    },
    {
        width: 1000,
        name: 'append-withheld-no-decoy',
        policy: 'withheld',
        append: true,
        title: unnamed,
    },
    {
        width: 1000,
        name: 'append-revokes-hidden',
        append: true,
        appendHidden: true,
        title: unnamed,
    },
];

function fixture(example) {
    const portal = makePortal();
    portal.language = example.language ?? 'en';
    portal.extensionId = 'ext_pagination_entrypoint';
    portal.workspaceId = 'wsp_synthetic';
    const view = {
        name: 'Pages',
        disableEditingForCustomView: false,
        labelTypeForCustomView: 'custom',
    };
    if (example.customView) {
        Object.assign(view, {
            viewBehavior: 'custom',
            layout: 'grid',
            disableInlineEdit: true,
        });
        if (example.customView === 'override')
            view.customPrimaryField = override.id;
    }
    const schema = {
        fieldType: 'multipleRecordLinks',
        airtableField: link,
        miniExtConfig: {
            layout: 'grid',
            onMobileShowRecordsAs: 'list',
            hideDownloadCSVButton: true,
            disableInlineEdit: true,
            allowEditingRecords: true,
            openRecordsAs: 'modal',
            customPrimaryField: custom.id,
            extensionIdForEditing: childId,
            customViews: [{ id: 'view_pages', config: view }],
        },
    };
    const airtableFields = [primary, custom, override];
    const cached = {
        id: rowId,
        fields: { [primary.id]: 'First', [custom.id]: decoy },
    };
    Object.assign(portal.payload, {
        extensionName: 'Pagination Portal',
        baseId: 'app_synthetic',
        fieldIdsInPortal: [linkId],
        usersTableFields: [link],
        fieldIdsToSchemas: { [linkId]: schema },
        fieldNamesToSchemas: { [link.name]: schema },
        linkedRecordFieldIdToDetailFields: {},
        linkedRecordFieldIdToFieldsTitles: {},
        initialLinkedTableStates: {
            [tableId]: {
                airtableFields,
                recordIdsToAirtableRecords: { [rowId]: cached },
            },
        },
        formRecord: {
            type: 'edit',
            tableId: 'tbl_users',
            recordId: 'rec_member',
            data: { [linkId]: [] },
        },
    });
    function list(records, offset, hidden) {
        const details = [custom, override].map((field) => ({
            fieldId: field.id,
            fieldName: field.name,
            titleOverride: null,
            isHidden: field === custom && hidden,
            miniExtConfig:
                field === custom && example.policy === 'masked'
                    ? { obscurePassword: true }
                    : { showTitle: false },
            fieldIsInEditingChildForm: false,
            childFormField: null,
        }));
        const result = page(records, offset, {
            customViewDetailFields: { [linkId]: details },
        });
        result.tableIdsToLinkedTableStates = {
            [tableId]: {
                airtableFields,
                recordIdsToAirtableRecords: Object.fromEntries(
                    records.map((row) => [row.id, row])
                ),
            },
        };
        return result;
    }
    const row = {
        id: rowId,
        fields: { [primary.id]: 'First', [override.id]: 'View heading' },
    };
    if (example.policy !== 'withheld')
        row.fields[custom.id] = example.value ?? accepted;
    const first = list(
        [row],
        example.append ? 'next' : null,
        example.policy === 'hidden'
    );
    const next = list(
        [
            {
                id: 'rec_Second',
                fields: {
                    [primary.id]: 'Second',
                    [custom.id]: 'Other heading',
                },
            },
        ],
        null,
        example.appendHidden === true
    );
    next.tableIdsToLinkedTableStates[tableId].recordIdsToAirtableRecords[
        rowId
    ] = cached;
    return { portal, first, next };
}

const button = (root, name) =>
    [...root.querySelectorAll('button')].find(
        (node) => node.textContent.trim() === name
    );

async function waitFor(label, read) {
    for (let turn = 0; turn < 100; turn++) {
        const value = read();
        if (value) return value;
        await new Promise((resolve) => setImmediate(resolve));
    }
    assert.fail('Packed Portal did not reach ' + label);
}

export async function checkBrowserPortalChildTitleExample({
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
    for (const example of controls) {
        const { portal, first, next } = fixture(example);
        const calls = [];
        const window = new Window({
            url: 'https://example.test',
            width: example.width,
            height: 780,
            settings: {
                disableCSSFileLoading: true,
                disableJavaScriptFileLoading: true,
            },
        });
        const document = window.document;
        const fixtureFetch = async (input, init) => {
            const url = new URL(String(input)),
                route = url.searchParams.get('route') ?? url.pathname;
            const body = JSON.parse(String(init?.body ?? '{}'));
            const childRecord =
                body.childExtensionInfo?.accessType?.childExtensionRecordId ??
                null;
            calls.push({ route, childRecord });
            assert.equal(url.origin, api);
            assert.equal(init.method, 'POST');
            if (route === listRoute) {
                const count = calls.filter(
                    (call) => call.route === listRoute
                ).length;
                assert(count <= (example.append ? 2 : 1));
                return Response.json(count === 1 ? first : next);
            }
            assert.equal(route, loadRoute);
            if (!body.childExtensionInfo) return Response.json(portal);
            assert.equal(childRecord, rowId);
            assert.equal(body.childExtensionInfo.childExtensionId, childId);
            const form = makeForm(body);
            const schema = {
                fieldType: 'singleLineText',
                airtableField: primary,
                miniExtConfig: { readOnly: true },
            };
            form.extensionId = childId;
            form.workspaceId = portal.workspaceId;
            Object.assign(form.payload, {
                extensionName: 'Navigation child',
                baseId: portal.payload.baseId,
                formRecord: {
                    type: 'edit',
                    tableId,
                    recordId: rowId,
                    data: { [primary.id]: 'Child rec_First' },
                },
                fieldIdsInForm: [primary.id],
                fieldIdsToSchemas: { [primary.id]: schema },
                fieldNamesToSchemas: { Name: schema },
                urlPrefilledFieldIds: [],
            });
            form.payload.publicFields.state.tableId = tableId;
            return Response.json(form);
        };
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
                    '#portal-child-title-' +
                    example.name
            );
            document.getElementById('api-origin').value = api;
            document.getElementById('share-id').value = 'shr_pagination';
            document.getElementById('connection-form').dispatchEvent(
                new window.Event('submit', {
                    bubbles: true,
                    cancelable: true,
                })
            );
            (
                await waitFor('Load records', () =>
                    button(document, 'Load records')
                )
            ).click();
            const screen = document.getElementById('screen');
            const getRow = (id) =>
                !screen.inert &&
                screen.querySelector(`tr[data-record-id="${id}"]`);
            await waitFor('the selected record', () => getRow(rowId));
            if (example.append) {
                button(screen, 'Next page').click();
                await waitFor('the appended page', () => getRow('rec_Second'));
            }
            const opener = button(getRow(rowId), 'Open Form');
            opener.click();
            const child = await waitFor(
                'the child field',
                () =>
                    !screen.inert &&
                    screen.querySelector(
                        '[data-outer-form-panel] [data-field-id="fld_name"]'
                    )
            );
            const panel = child.closest('[data-outer-form-panel]');
            const titles = [
                ...panel.querySelectorAll('[data-portal-child-record-title]'),
            ];
            assert.equal(titles.length, example.title === null ? 0 : 1);
            if (titles.length) {
                assert.equal(titles[0].textContent, example.title);
                assert.equal(titles[0].title, example.title);
                assert.equal(titles[0].childElementCount, 0);
            }
            const headings = [...panel.querySelectorAll('h2')].map(
                (node) => node.textContent
            );
            assert.deepEqual(
                headings,
                example.title === null
                    ? ['Navigation child']
                    : [example.title, 'Navigation child']
            );
            assert.equal(panel.getAttribute('aria-label'), 'Edit record');
            assert.equal(child.value, 'Child rec_First');
            assert.equal(panel.textContent.includes(decoy), false);
            assert.equal(panel.querySelector('img[src=x]'), null);
            button(panel, 'Close').click();
            await waitFor(
                'Close returning to the selected row',
                () =>
                    getRow(rowId) &&
                    !screen.querySelector('[data-outer-form-panel]')
            );
            assert.equal(document.activeElement, opener);
            button(document, 'Disconnect').click();
            assert.equal(
                screen.querySelector(
                    '[data-portal-child-record-title], tbody tr'
                ),
                null
            );
            assert.deepEqual(calls, [
                { route: loadRoute, childRecord: null },
                ...Array.from({ length: example.append ? 2 : 1 }, () => ({
                    route: listRoute,
                    childRecord: null,
                })),
                { route: loadRoute, childRecord: rowId },
            ]);
            results.push({
                name: example.name,
                width: example.width,
                title: example.title,
                headings,
                label: 'Edit record',
                childValue: child.value,
                calls,
                restoredOpener: true,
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
