import { checkPortalFilterCases } from './browser-portal-filter-checks.mjs';
import { checkPortalAttachmentCases } from './browser-portal-attachment-checks.mjs';
import { checkPortalSortCases } from './browser-portal-sort-checks.mjs';
import { observePortalCollaboratorSummaries } from './browser-portal-collaborator-checks.mjs';
import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { assertBrowserInputs } from './package-checks.mjs';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const { makePortal, makeForm, page, record, deferred } = portalRecipeFixtures;
const buttons = (root, title) =>
    [...root.querySelectorAll('button')].filter(
        (node) => node.textContent?.trim() === title
    );
const button = (root, title) => {
    const found = buttons(root, title)[0];
    assert(found, `Missing actual example button: ${title}`);
    return found;
};
const outerFormClose = (root) =>
    root.querySelector(
        '[data-outer-form-panel] > button[data-outer-form-panel-close]'
    );
const closeOuterForm = (root) => {
    const close = outerFormClose(root);
    assert(close, 'Missing the outer Form panel Close button.');
    close.click();
};
const rowIds = (root) =>
    [...root.querySelectorAll('tbody tr')].map((row) => row.dataset.recordId);
const change = (window, node, type = 'change') =>
    node.dispatchEvent(new window.Event(type, { bubbles: true }));
const submit = (window, node) =>
    node.dispatchEvent(
        new window.Event('submit', { bubbles: true, cancelable: true })
    );
const waitFor = async (predicate) => {
    for (let turn = 0; turn < 100; turn++) {
        if (predicate()) return;
        await new Promise((resolve) => setImmediate(resolve));
    }
    assert.fail('Actual packed example did not reach the expected state.');
};
const confirmEditClose = async (root) => {
    closeOuterForm(root);
    await waitFor(() => root.querySelector('dialog[open]') != null);
    const dialog = root.querySelector('dialog[open]');
    assert.match(dialog.textContent, /Close Edit form\?/);
    button(dialog, 'Confirm close').click();
    await waitFor(() => outerFormClose(root) == null);
};
const editablePortal = () => {
    const portal = makePortal();
    const config = portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
    config.disableInlineEdit = false;
    config.customViews = [
        { id: 'view_example', config: { name: 'Example view' } },
        { id: 'view_other', config: { name: 'Other view' } },
        {
            id: 'view_readonly',
            config: { name: 'Read only', disableEditingForCustomView: true },
        },
    ];
    return portal;
};
const lookupPortal = () => {
    const portal = editablePortal();
    const schema = portal.payload.fieldIdsToSchemas.fld_children;
    const result = structuredClone(schema.airtableField.config);
    schema.fieldType = 'multipleLookupValues';
    schema.airtableField.isComputed = true;
    schema.airtableField.config = {
        type: 'multipleLookupValues',
        options: {
            isValid: true,
            recordLinkFieldId: 'fld_lookup_driver',
            fieldIdInLinkedTable: 'fld_lookup_source',
            result,
        },
    };
    return portal;
};
const kanbanPortal = () => {
    const portal = editablePortal();
    const config = portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
    config.layout = 'kanban';
    config.kanbanCategoryField = 'fld_quantity';
    return portal;
};
const kanbanPage = (offset = null) => {
    const result = page([record('rec_one', 'Current', 'Todo')], offset);
    result.tableIdsToLinkedTableStates.tbl_children.airtableFields[1].config = {
        type: 'singleSelect',
        options: {
            choices: [
                { id: 'sel_todo', name: 'Todo' },
                { id: 'sel_done', name: 'Done' },
            ],
        },
    };
    return result;
};

function readOnlyPagingPortal(layout, language, custom) {
    const portal = editablePortal();
    portal.language = language;
    const config = portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
    Object.assign(config, {
        layout,
        disableInlineEdit: true,
        allowCreatingRecords: false,
        allowUsersToUnlinkRecords: false,
    });
    if (custom !== undefined) config.customNoRecordsFoundMessage = custom;
    for (const view of config.customViews)
        view.config.disableEditingForCustomView = true;
    return portal;
}

const portalEmptyNotice = '[data-portal-empty-records]';

async function checkTerminalEmptyPages(mount) {
    const french = 'Pas de Enregistrements';
    const cases = [
        { custom: 'Nothing assigned yet', expected: 'Nothing assigned yet' },
        { expected: french },
        { custom: '   ', expected: french },
        { later: true },
    ];
    for (const layout of ['grid', 'list']) {
        for (const { custom, expected, later } of cases) {
            const nextReply = deferred();
            const cursor = later ? 'page_2' : 'opaque:/empty?token=next+page==';
            const pages = [page([], cursor), nextReply.promise];
            const h = await mount({
                portal: readOnlyPagingPortal(
                    layout,
                    later ? 'en' : 'fr',
                    custom
                ),
                handlers: { list: () => pages.shift() },
            });
            try {
                const root = h.view.node;
                const next = button(root, 'Next page');
                const noticeText = () => {
                    assert.doesNotMatch(
                        root.textContent,
                        /No matching records\./
                    );
                    return [...root.querySelectorAll(portalEmptyNotice)].map(
                        (node) => node.textContent
                    );
                };
                await h.click('Load records');
                assert.deepEqual(noticeText(), []);
                assert.equal(next.disabled, false);
                next.click();
                await waitFor(() => h.calls.length === 2);
                assert.deepEqual(noticeText(), []);
                nextReply.resolve(
                    page(later ? [record('rec_later', 'Later')] : [])
                );
                await h.settle();
                assert.deepEqual(noticeText(), expected ? [expected] : []);
                assert.deepEqual(rowIds(root), later ? ['rec_later'] : []);
                assert.equal(next.disabled, true);
                assert.deepEqual(
                    h.calls.map(({ operation, input }) => [
                        operation,
                        input.airtableOffset,
                    ]),
                    [
                        ['list', null],
                        ['list', cursor],
                    ]
                );
                assert.deepEqual(h.handoffs, []);
                assert.deepEqual(h.failures, []);
                assert.deepEqual(h.networkAttempts, []);
            } finally {
                await h.dispose();
            }
        }
    }
}

async function checkResponsiveReadOnlyGrid(mount) {
    const portal = readOnlyPagingPortal('grid', 'en', 'Nothing assigned yet');
    const config = portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
    config.onMobileShowRecordsAs = 'list';
    config.showHideFieldsButton = true;
    const details =
        portal.payload.linkedRecordFieldIdToDetailFields.fld_children;
    const [primary, detail] = details;
    detail.titleOverride = '   ';
    detail.fieldName = 'Stale field-name decoy';
    details.push(
        {
            ...detail,
            fieldId: 'fld_hidden',
            fieldName: 'Hidden detail',
            titleOverride: 'Hidden detail',
            isHidden: true,
        },
        {
            ...detail,
            fieldId: 'fld_no_caption',
            fieldName: 'Unlabelled detail',
            titleOverride: 'Label suppressed',
            miniExtConfig: { showTitle: false },
        }
    );
    const cursor = 'opaque:/next?token=keep+this==';
    const first = page(
        [
            record('rec_b', 'Accepted B', 'Accepted detail B'),
            record('rec_a', 'Accepted A', ''),
        ],
        cursor,
        { customViewDetailFields: { fld_children: details } }
    );
    const table = first.tableIdsToLinkedTableStates.tbl_children;
    table.airtableFields[1].config = { type: 'singleLineText' };
    for (const { fieldId, fieldName } of details.slice(2))
        table.airtableFields.push({
            ...table.airtableFields[1],
            id: fieldId,
            name: fieldName,
        });
    table.recordIdsToAirtableRecords.rec_b.fields.fld_no_caption =
        'Unlabelled value';
    Object.assign(table.recordIdsToAirtableRecords.rec_a.fields, {
        Quantity: 'Field-name decoy',
        fld_hidden: 'Hidden value decoy',
        Title: 'Field-name title decoy',
    });
    table.recordIdsToAirtableRecords.rec_excluded = record(
        'rec_excluded',
        'Unreturned record decoy'
    );
    const listSelector = 'ul[data-portal-record-list]';
    const ids = ['rec_b', 'rec_a'];
    const assertList = (root, hideCaptions = false) => {
        const quantityCaption = hideCaptions ? '' : 'Quantity';
        assert.equal(root.querySelectorAll(listSelector).length, 1);
        const list = root.querySelector(listSelector);
        const items = [...list.children];
        assert(items.every((item) => item.localName === 'li'));
        assert.deepEqual(
            items.map((item) => item.dataset.recordId),
            ids
        );
        assert.deepEqual(
            items.map((item) => {
                const quantity = item.querySelector(
                    'dl > [data-field-id="fld_quantity"]'
                );
                const unlabeled = item.querySelector(
                    'dl > [data-field-id="fld_no_caption"]'
                );
                return [
                    item.querySelector(
                        'p[data-portal-record-title][data-field-id="fld_title"]'
                    )?.textContent,
                    quantity?.querySelector('dt')?.textContent,
                    quantity?.querySelector('dt')?.hidden,
                    quantity?.querySelector('dd')?.textContent,
                    unlabeled?.querySelector('dt')?.hidden,
                    unlabeled?.querySelector('dd')?.textContent,
                ];
            }),
            [
                [
                    'Accepted B',
                    quantityCaption,
                    hideCaptions,
                    'Accepted detail B',
                    true,
                    'Unlabelled value',
                ],
                ['Accepted A', quantityCaption, hideCaptions, '', true, ''],
            ]
        );
        assert.doesNotMatch(list.textContent, /decoy|Hidden detail/);
        assert.deepEqual(rowIds(root), []);
        assert.equal(buttons(root, 'Hide Columns').length, 0);
    };
    const nextReply = deferred();
    const pages = [first, nextReply.promise, page([])];
    const h = await mount({
        portal,
        handlers: { list: () => pages.shift() },
    });
    try {
        const root = h.view.node;
        const next = button(root, 'Next page');
        const resize = (width) =>
            h.window.happyDOM.setViewport({ width, height: 780 });
        resize(639);
        await h.click('Load records');
        assertList(root);
        resize(640);
        await waitFor(() => rowIds(root).length === 2);
        assert.deepEqual(rowIds(root), ids);
        assert.equal(root.querySelector(listSelector), null);
        button(root, 'Hide Columns').click();
        const chooser = root.querySelector('dialog[open]');
        assert(chooser);
        const hiddenInGrid = chooser.querySelector(
            '[role="switch"][aria-label="Label suppressed"]'
        );
        assert(hiddenInGrid);
        hiddenInGrid.click();
        assert.equal(hiddenInGrid.getAttribute('aria-checked'), 'false');
        assert.doesNotMatch(
            root.querySelector('table').textContent,
            /Unlabelled value/
        );
        button(chooser, 'Close').click();
        assert.equal(h.calls.length, 1);

        next.click();
        await waitFor(() => h.calls.length === 2);
        resize(639);
        await waitFor(() => root.querySelector(listSelector) != null);
        assertList(root);
        assert.equal(next.disabled, true);
        assert.equal(root.querySelector(portalEmptyNotice), null);
        nextReply.resolve({
            ...first,
            airtableOffset: null,
            recordIds: [],
        });
        await h.settle();
        assertList(root);
        assert.equal(root.querySelector(portalEmptyNotice), null);

        await h.click('Load records');
        const noticeText = () =>
            [...root.querySelectorAll(portalEmptyNotice)].map(
                (notice) => notice.textContent
            );
        assert.deepEqual(noticeText(), ['Nothing assigned yet']);
        resize(640);
        await waitFor(() => root.querySelector('table') != null);
        assert.deepEqual(noticeText(), ['Nothing assigned yet']);
        assert.deepEqual(
            h.calls.map(({ operation, input }) => [
                operation,
                input.airtableOffset,
            ]),
            [
                ['list', null],
                ['list', cursor],
                ['list', null],
            ]
        );
        assert.deepEqual(h.failures, []);
        assert.deepEqual(h.handoffs, []);
        assert.deepEqual(h.networkAttempts, []);
    } finally {
        await h.dispose();
    }

    const captionPortal = structuredClone(portal);
    const captionConfig =
        captionPortal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
    captionConfig.hidePreviewFieldsTitles = true;
    Object.assign(captionConfig.customViews[1].config, {
        viewBehavior: 'custom',
        layout: 'grid',
        onMobileShowRecordsAs: 'list',
        hidePreviewFieldsTitles: false,
    });
    const captions = await mount({
        portal: captionPortal,
        handlers: { list: () => ({ ...first, airtableOffset: null }) },
    });
    try {
        const root = captions.view.node;
        captions.window.happyDOM.setViewport({ width: 639, height: 780 });
        await captions.click('Load records');
        assertList(root, true);
        const view = root.querySelectorAll('.toolbar select')[1];
        view.value = 'view_other';
        change(captions.window, view);
        await captions.click('Load records');
        assertList(root);
        assert.deepEqual(
            captions.calls.map(({ operation, input }) => [
                operation,
                input.selectedCustomViewId,
            ]),
            [
                ['list', 'view_example'],
                ['list', 'view_other'],
            ]
        );
        assert.deepEqual(captions.handoffs, []);
        assert.deepEqual(captions.failures, []);
        assert.deepEqual(captions.networkAttempts, []);
    } finally {
        await captions.dispose();
    }

    for (const primaryMode of [
        'absent detail',
        'hidden detail',
        'ambiguous details',
        'ambiguous schemas',
        'duplicate schema ID',
        'unreturned schema',
        'configured field',
        'unreturned configured field',
    ]) {
        const configured = structuredClone(portal);
        const returned = structuredClone(first);
        returned.airtableOffset = null;
        const schema = returned.tableIdsToLinkedTableStates.tbl_children;
        const returnedDetails = returned.customViewDetailFields.fld_children;
        returnedDetails.shift();
        if (primaryMode === 'hidden detail')
            returnedDetails.push({ ...primary, isHidden: true });
        else if (primaryMode === 'ambiguous details')
            returnedDetails.push(primary, { ...primary, isHidden: true });
        else if (primaryMode === 'ambiguous schemas')
            schema.airtableFields[1].isPrimaryField = true;
        else if (primaryMode === 'duplicate schema ID')
            schema.airtableFields.push({
                ...schema.airtableFields[0],
                isPrimaryField: false,
            });
        else if (primaryMode === 'unreturned schema')
            schema.airtableFields.shift();
        else if (
            primaryMode === 'configured field' ||
            primaryMode === 'unreturned configured field'
        )
            configured.payload.fieldIdsToSchemas.fld_children.miniExtConfig.customPrimaryField =
                primaryMode === 'configured field'
                    ? 'fld_quantity'
                    : 'fld_missing';
        const h = await mount({
            portal: configured,
            handlers: { list: () => returned },
        });
        try {
            h.window.happyDOM.setViewport({ width: 639, height: 780 });
            await h.click('Load records');
            const list = h.view.node.querySelector(
                'ul[data-portal-record-list]'
            );
            assert(list, primaryMode);
            assert.equal(list.children.length, 2, primaryMode);
            assert.deepEqual(
                [...list.querySelectorAll('p[data-portal-record-title]')]
                    .map((title) => [title.dataset.fieldId, title.textContent])
                    .filter(([, text]) => text !== ''),
                primaryMode === 'absent detail'
                    ? [
                          ['fld_title', 'Accepted B'],
                          ['fld_title', 'Accepted A'],
                      ]
                    : primaryMode === 'configured field'
                      ? [['fld_quantity', 'Accepted detail B']]
                      : [],
                primaryMode
            );
            assert.doesNotMatch(list.textContent, /decoy/, primaryMode);
            assert.deepEqual(
                h.calls.map(({ operation }) => operation),
                ['list']
            );
            assert.deepEqual(h.handoffs, []);
            assert.deepEqual(h.failures, []);
            assert.deepEqual(h.networkAttempts, []);
        } finally {
            await h.dispose();
        }
    }
}

async function checkResponsiveReadOnlyPhone(mount) {
    const portal = readOnlyPagingPortal('grid', 'fr');
    portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig.onMobileShowRecordsAs =
        'list';
    const details =
        portal.payload.linkedRecordFieldIdToDetailFields.fld_children;
    const phoneDetail = details[1];
    Object.assign(phoneDetail, { fieldName: 'Phone', titleOverride: 'Phone' });
    const maskedField = 'fld_private_phone';
    details.push({
        ...phoneDetail,
        fieldId: maskedField,
        fieldName: 'Private phone',
        titleOverride: 'Private phone',
        fieldIsInEditingChildForm: true,
        childFormField: {
            idOrName: { type: 'id', id: maskedField },
            config: { type: 'phoneNumber', config: { obscurePassword: true } },
        },
    });
    const literal = '+233 20 123 4567';
    const protectedPhone = '+233 20 7788990';
    const rows = page([
        record('rec_phone', 'Present', literal),
        record('rec_empty_phone', 'Empty', null),
    ]);
    const table = rows.tableIdsToLinkedTableStates.tbl_children;
    const phoneSchema = table.airtableFields[1];
    Object.assign(phoneSchema, {
        name: 'Phone',
        isComputed: false,
        config: { type: 'phoneNumber', options: null },
    });
    table.airtableFields.push({
        ...phoneSchema,
        id: maskedField,
        name: 'Private phone',
    });
    for (const item of Object.values(table.recordIdsToAirtableRecords))
        item.fields[maskedField] = protectedPhone;
    const h = await mount({ portal, handlers: { list: () => rows } });
    try {
        const root = h.view.node;
        const resize = (width) =>
            h.window.happyDOM.setViewport({ width, height: 780 });
        resize(500);
        await h.click('Load records');
        for (const width of [500, 1000, 500]) {
            const isList = width === 500;
            const rowSelector = isList
                ? '[data-portal-record-list] > li'
                : 'table tbody > tr';
            resize(width);
            await waitFor(
                () => root.querySelectorAll(rowSelector).length === 2
            );
            const cells = [...root.querySelectorAll(rowSelector)].map((row) =>
                isList
                    ? ['fld_quantity', maskedField].map(
                          (id) =>
                              row.querySelector(`[data-field-id="${id}"] dd`)
                                  ?.textContent
                      )
                    : [row.cells[1].textContent, row.cells[2].textContent]
            );
            assert.deepEqual(cells, [
                [literal, '••••••••'],
                [isList ? '' : 'Pas de Valeur', '••••••••'],
            ]);
            assert.deepEqual(
                [...root.querySelectorAll('a[href^="tel:"]')].map((link) =>
                    link.getAttribute('href')
                ),
                isList ? [] : [`tel:${literal}`]
            );
            assert.doesNotMatch(root.textContent, /7788990/);
        }
        assert.deepEqual(
            h.calls.map(({ operation }) => operation),
            ['list']
        );
        assert.deepEqual(h.handoffs, []);
        assert.deepEqual(h.failures, []);
        assert.deepEqual(h.networkAttempts, []);
    } finally {
        await h.dispose();
    }
}

async function checkTerminalEmptyOwnership(mount) {
    const custom = '  <strong>Nothing assigned yet</strong>  ';
    const olderCursor = 'opaque:/old?token=next+page==';
    const currentCursor = 'opaque:/current?token=next+page==';
    const finalCursor = 'opaque:/final?token=next+page==';

    const failedFirst = deferred();
    const freshFirst = deferred();
    const lateNext = deferred();
    const failedNext = deferred();
    const pages = [
        failedFirst.promise,
        page([]),
        freshFirst.promise,
        lateNext.promise,
        page([], currentCursor),
        failedNext.promise,
        page([record('rec_later', 'Later')], finalCursor),
        page([]),
    ];
    const h = await mount({
        portal: readOnlyPagingPortal('grid', 'fr', custom),
        handlers: {
            list: async () => {
                assert(
                    pages.length > 0,
                    'Unexpected automatic collection read.'
                );
                return pages.shift();
            },
        },
    });
    try {
        const root = h.view.node;
        const first = button(root, 'Load records');
        const next = button(root, 'Next page');
        const assertNoNotice = () => {
            assert.equal(root.querySelectorAll(portalEmptyNotice).length, 0);
            assert.doesNotMatch(
                root.textContent,
                /No matching records\.|Pas de Enregistrements|Nothing assigned yet/
            );
        };
        assertNoNotice();
        assert.equal(h.calls.length, 0);
        first.click();
        await waitFor(() => h.calls.length === 1);
        assertNoNotice();
        failedFirst.reject(new Error('Synthetic first-page failure.'));
        await h.settle();
        assertNoNotice();
        assert.equal(next.disabled, true);

        await h.click('Load records');
        const notice = root.querySelector(portalEmptyNotice);
        assert(notice, 'The accepted terminal empty page has one notice.');
        assert.equal(root.querySelectorAll(portalEmptyNotice).length, 1);
        assert.equal(notice.textContent, custom);
        assert.equal(notice.children.length, 0, 'Custom copy is literal text.');
        assert.equal(next.disabled, true);

        first.click();
        await waitFor(() => h.calls.length === 3);
        assertNoNotice();
        freshFirst.resolve(page([], olderCursor));
        await h.settle();
        assertNoNotice();
        assert.equal(next.disabled, false);
        next.click();
        await waitFor(() => h.calls.length === 4);
        assertNoNotice();

        const view = root.querySelectorAll('.toolbar select')[1];
        view.value = 'view_other';
        change(h.window, view);
        assertNoNotice();
        assert.equal(next.disabled, true);
        assert.equal(h.calls.length, 4);
        first.click();
        await waitFor(() => !next.disabled);
        lateNext.resolve(page([]));
        await h.settle();
        assertNoNotice();
        assert.equal(next.disabled, false);

        next.click();
        await waitFor(() => h.calls.length === 6);
        assertNoNotice();
        failedNext.reject(new Error('Synthetic next-page failure.'));
        await h.settle();
        assertNoNotice();
        assert.equal(next.disabled, true);
        await h.click('Load records');
        await h.click('Next page');
        assert.deepEqual(rowIds(root), ['rec_later']);
        assertNoNotice();
        assert.equal(next.disabled, true);
        assert.deepEqual(
            h.calls.map(({ operation, input }) => [
                operation,
                input.selectedCustomViewId,
                input.airtableOffset,
            ]),
            [
                null,
                null,
                null,
                olderCursor,
                null,
                currentCursor,
                null,
                finalCursor,
            ].map((offset, index) => [
                'list',
                index < 4 ? 'view_example' : 'view_other',
                offset,
            ])
        );
        assert.deepEqual(h.calls.at(-1).input.alreadyLoadedRecordIds, [
            'rec_later',
        ]);
        assert.deepEqual(
            h.failures.map(({ message }) => message),
            ['Synthetic first-page failure.', 'Synthetic next-page failure.']
        );
        assert.deepEqual(h.handoffs, []);
        assert.deepEqual(h.networkAttempts, []);
    } finally {
        await h.dispose();
    }

    for (const portal of [editablePortal(), kanbanPortal()]) {
        const config =
            portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
        config.customNoRecordsFoundMessage = custom;
        if (config.layout === 'kanban')
            config.customViews[0].config.disableEditingForCustomView = true;
        const h = await mount({
            portal,
            handlers: { list: () => page([], olderCursor) },
        });
        try {
            await h.click('Load records');
            assert.equal(
                h.view.node.querySelectorAll(portalEmptyNotice).length,
                0
            );
            assert.equal(
                [...h.view.node.querySelectorAll('p')].filter(
                    (node) => node.textContent === 'No matching records.'
                ).length,
                1
            );
            assert.equal(button(h.view.node, 'Next page').disabled, false);
            assert.deepEqual(
                h.calls.map(({ operation }) => operation),
                ['list']
            );
            assert.deepEqual(h.handoffs, []);
            assert.deepEqual(h.failures, []);
            assert.deepEqual(h.networkAttempts, []);
        } finally {
            await h.dispose();
        }
    }
}

const linkedCellFixture = () => {
    const portal = editablePortal();
    portal.payload.linkedRecordFieldIdToDetailFields.fld_children = [
        {
            fieldId: 'fld_links',
            fieldName: 'Linked choices',
            isHidden: false,
            miniExtConfig: {},
            childFormField: {
                idOrName: { type: 'id', id: 'fld_links' },
                config: { type: 'multipleRecordLinks', config: {} },
            },
            fieldIsInEditingChildForm: true,
        },
    ];
    const loaded = page([record('rec_one', 'Original', 1)]);
    loaded.tableIdsToLinkedTableStates.tbl_children.airtableFields.push({
        id: 'fld_links',
        name: 'Linked choices',
        isComputed: false,
        config: {
            type: 'multipleRecordLinks',
            options: {
                linkedTableId: 'tbl_targets',
                isReversed: false,
                prefersSingleRecordLink: false,
            },
        },
    });
    loaded.tableIdsToLinkedTableStates.tbl_children.recordIdsToAirtableRecords.rec_one.fields.fld_links =
        [];
    return { portal, loaded };
};

const checkReadOnlyGridNumberSummaries = async (mount) => {
    const cases = [
        {
            name: 'read-only Grid',
            values: [0, 1234.5, -12.345, null, undefined],
            expected: ['0,00', '1 234,50', '-12,35', '', ''],
        },
        {
            name: 'read-only custom Grid without grouping',
            layout: { disableInlineEdit: false },
            view: {
                viewBehavior: 'custom',
                layout: 'grid',
                disableInlineEdit: true,
            },
            display: { showThousandsSeparator: false },
            expected: ['1234,50'],
        },
        {
            name: 'Grid view with editing disabled',
            layout: { disableInlineEdit: false },
            view: { disableEditingForCustomView: true },
            expected: ['1 234,50'],
        },
        {
            name: 'editable Grid',
            layout: { disableInlineEdit: false },
            editable: true,
            expected: ['1234.5'],
        },
        {
            name: 'individually read-only Number in an editable custom Grid',
            view: { viewBehavior: 'custom', layout: 'grid' },
            child: { readOnly: true },
            expected: ['1234.5'],
        },
        {
            name: 'read-only List',
            layout: { layout: 'list' },
            expected: ['1234.5'],
        },
        {
            name: 'computed Number',
            isComputed: true,
            expected: ['1234.5'],
        },
        {
            name: 'masked Number',
            display: { obscurePassword: true },
            expected: ['••••••••'],
        },
        {
            name: 'Percent',
            type: 'percent',
            values: [0.375],
            expected: ['37.50%'],
        },
    ];
    for (const example of cases) {
        const portal = editablePortal();
        const config =
            portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
        Object.assign(
            config,
            { layout: 'grid', disableInlineEdit: true },
            example.layout
        );
        Object.assign(config.customViews[0].config, example.view);
        const [adjacent, number] =
            portal.payload.linkedRecordFieldIdToDetailFields.fld_children;
        const type = example.type ?? 'number';
        const records = (example.values ?? [1234.5]).map((value, index) =>
            record(`rec_number_${index}`, `Unchanged neighbor ${index}`, value)
        );
        const loaded = page(records, null, {
            customViewDetailFields: {
                fld_children: [
                    adjacent,
                    {
                        ...number,
                        miniExtConfig: {
                            numberSeparator: 'space-comma',
                            showThousandsSeparator: true,
                            ...example.display,
                        },
                        childFormField: {
                            idOrName: { type: 'id', id: number.fieldId },
                            config: {
                                type,
                                config: {
                                    numberSeparator: 'period-comma',
                                    showThousandsSeparator: false,
                                    ...example.child,
                                },
                            },
                        },
                    },
                ],
            },
        });
        Object.assign(
            loaded.tableIdsToLinkedTableStates.tbl_children.airtableFields[1],
            {
                isComputed: example.isComputed === true,
                config: { type, options: { precision: 2 } },
            }
        );
        const original = structuredClone({ portal, loaded });
        const h = await mount({ portal, handlers: { list: () => loaded } });
        try {
            let submits = 0;
            h.view.node.addEventListener('submit', () => submits++);
            await h.click('Load records');
            const rows = [...h.view.node.querySelectorAll('tbody tr')];
            assert.deepEqual(
                rows.map((row) => {
                    const [title, amount] = row.querySelectorAll('td');
                    return [
                        row.dataset.recordId,
                        title.firstChild?.textContent ?? '',
                        amount.textContent,
                    ];
                }),
                records.map(({ id, fields }, index) => [
                    id,
                    fields.fld_title,
                    example.expected[index] +
                        (example.editable ? 'Edit cell' : ''),
                ]),
                example.name
            );
            assert.deepEqual(
                h.calls.map(({ operation }) => operation),
                ['list']
            );
            assert.deepEqual(h.handoffs, []);
            assert.deepEqual(h.failures, []);
            assert.deepEqual(h.networkAttempts, []);
            assert.deepEqual({ portal, loaded }, original);
            assert.equal(submits, 0);
        } finally {
            await h.dispose();
        }
    }
};

const checkSingleSelectSummaries = async (mount) => {
    const cases = [
        { name: 'captions on', captions: true },
        { name: 'captions off', captions: false },
        { name: 'masked', captions: true, masked: true },
        { name: 'retired owner', captions: true, retired: true },
    ];
    const observations = [];
    for (const { name, captions, masked, retired } of cases) {
        const portal = makePortal();
        const fieldConfig =
            portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
        Object.assign(fieldConfig, {
            allowEditingRecords: false,
            allowCreatingRecords: false,
            allowUsersToUnlinkRecords: false,
        });
        const [title, detail] =
            portal.payload.linkedRecordFieldIdToDetailFields.fld_children;
        const rows = [
            ['rec_status_open', 'Adjacent open', 'airtable-open'],
            ['rec_status_done', 'Adjacent done', 'airtable-done'],
            ['rec_status_retired', 'Adjacent retired', 'retired-choice'],
            ['rec_status_null', 'Adjacent blank', null],
        ];
        if (masked || retired) rows.splice(1);
        const loaded = page(
            rows.map(([id, title, status]) => ({
                ...record(id, title),
                fields: { fld_title: title, fld_status: status },
            })),
            null,
            {
                customViewDetailFields: {
                    fld_children: [
                        title,
                        {
                            ...detail,
                            fieldId: 'fld_status',
                            fieldName: 'Status',
                            titleOverride: null,
                            miniExtConfig: {
                                obscurePassword: masked === true,
                                enableConditionalOptions: captions,
                                conditionsForOptions: [
                                    ['sel_open', 'Open for review'],
                                    ['sel_done', 'Work completed'],
                                ].map(([id, label]) => ({
                                    id: `rule_${id}`,
                                    config: {
                                        optionForConditions: id,
                                        name: label,
                                        conditionsForOption: {
                                            logicalOperator: 'and',
                                            conditions: [],
                                        },
                                    },
                                })),
                            },
                        },
                    ],
                },
            }
        );
        loaded.tableIdsToLinkedTableStates.tbl_children.airtableFields[1] = {
            id: 'fld_status',
            name: 'Status',
            isComputed: false,
            config: {
                type: 'singleSelect',
                options: {
                    choices: [
                        {
                            id: 'sel_open',
                            name: 'airtable-open',
                        },
                        {
                            id: 'sel_done',
                            name: 'airtable-done',
                        },
                    ],
                },
            },
        };
        const original = structuredClone({ portal, loaded });
        const h = await mount({
            portal,
            handlers: { list: () => loaded },
        });
        const document = h.window.document;
        const clone = globalThis.structuredClone;
        const createElement = document.createElement;
        const cells = [];
        let acceptedRecords;
        let statusReads = 0;
        let submits = 0;
        const restoreValues = [];
        h.view.node.addEventListener('submit', (event) => {
            submits++;
            event.preventDefault();
        });
        // Observe the accepted clone at the DOM boundary. The
        // stubbed transport and production collection still clone
        // ordinary native payloads before the formatter can read.
        globalThis.structuredClone = (value, options) => {
            const copy = clone(value, options);
            if (
                value?.detailFields?.some(
                    ({ fieldId }) => fieldId === 'fld_status'
                )
            )
                acceptedRecords =
                    copy.tableIdsToLinkedTableStates.tbl_children
                        .recordIdsToAirtableRecords;
            return copy;
        };
        document.createElement = function (tag, ...args) {
            const node = createElement.call(this, tag, ...args);
            if (tag === 'tbody') {
                assert(
                    acceptedRecords,
                    'The starter accepted the list response.'
                );
                for (const [id] of rows) {
                    const fields = acceptedRecords[id].fields;
                    const original = Object.getOwnPropertyDescriptor(
                        fields,
                        'fld_status'
                    );
                    restoreValues.push(() =>
                        Object.defineProperty(fields, 'fld_status', original)
                    );
                    Object.defineProperty(fields, 'fld_status', {
                        get() {
                            statusReads++;
                            return original.value;
                        },
                    });
                }
            } else if (tag === 'td') {
                // The adjacent title has already been formatted.
                if (retired && cells.length === 0) h.switchOwner('visitor_B');
                cells.push(node);
                // Later criteria setup also copies the accepted
                // snapshot. Count only reads during row rendering.
                if (cells.length === rows.length * 3)
                    while (restoreValues.length) restoreValues.pop()();
            }
            return node;
        };
        try {
            assert.equal(h.calls.length, 0);
            await h.click('Load records');
            assert.deepEqual(
                h.calls.map(({ operation, input }) => [
                    operation,
                    input.portalFieldId,
                ]),
                [['list', 'fld_children']],
                name
            );
            assert.deepEqual(h.failures, [], name);
            assert.deepEqual(h.networkAttempts, [], name);
            assert.deepEqual(h.handoffs, [], name);
            assert.equal(submits, 0, name);
            assert.equal(buttons(h.view.node, 'Edit cell').length, 0, name);
            assert.equal(buttons(h.view.node, 'Open Form').length, 0, name);
            assert.equal(h.view.node.querySelector('form'), null, name);
            assert.deepEqual({ portal, loaded }, original, name);
            const table = h.view.node.querySelector('table');
            if (retired) {
                assert.equal(table, null, name);
                assert.equal(cells[0].textContent, rows[0][1]);
                assert.equal(cells[1].title, '');
                assert.equal(cells[1].isConnected, false);
                observations.push([name, [cells[1].textContent], statusReads]);
            } else {
                assert(table, name);
                assert.deepEqual(
                    [...table.querySelectorAll('th')].map(
                        (cell) => cell.textContent
                    ),
                    ['Title', 'Status', 'Actions']
                );
                assert.deepEqual(
                    rowIds(table),
                    rows.map(([id]) => id)
                );
                const titles = [
                    ...table.querySelectorAll('tbody td:first-child'),
                ];
                assert.deepEqual(
                    titles.map((cell) => cell.textContent),
                    rows.map(([, title]) => title)
                );
                const statuses = [
                    ...table.querySelectorAll('tbody td:nth-child(2)'),
                ];
                assert(statuses.every((cell) => cell.title === ''));
                if (masked)
                    assert.doesNotMatch(
                        table.outerHTML,
                        /airtable-open|Open for review/
                    );
                observations.push([
                    name,
                    statuses.map((cell) => cell.textContent),
                    statusReads,
                ]);
            }
        } finally {
            globalThis.structuredClone = clone;
            delete document.createElement;
            while (restoreValues.length) restoreValues.pop()();
            await h.dispose();
        }
    }
    assert.deepEqual(observations, [
        [
            'captions on',
            ['Open for review', 'Work completed', 'retired-choice', ''],
            4,
        ],
        [
            'captions off',
            ['airtable-open', 'airtable-done', 'retired-choice', ''],
            4,
        ],
        ['masked', ['••••••••'], 0],
        ['retired owner', ['Value unavailable'], 0],
    ]);
};

/** Run the copied browser sources with only the installed archive as their SDK. */
export async function checkBrowserPortalExample({
    consumerDirectory,
    happyDomModulePath,
}) {
    const consumer = realpathSync(consumerDirectory);
    const require = createRequire(import.meta.url);
    const { Window } = require(happyDomModulePath);
    const consumerRequire = createRequire(join(consumer, 'package.json'));
    const { createMiniExtensionsClient } = consumerRequire(
        '@miniextensions/sdk'
    );
    for (const name of ['portal', 'main', 'portalSort', 'portalFilter']) {
        const bundled = await build({
            absWorkingDir: consumer,
            entryPoints: [join(consumer, 'src', `${name}.ts`)],
            bundle: true,
            platform: 'browser',
            format: 'esm',
            outfile: join(consumer, '.generated', `${name}-checks.mjs`),
            logLevel: 'silent',
            metafile: true,
        });
        await assertBrowserInputs(bundled.metafile, consumer);
    }
    let revision = 0;
    const loadExample = (name) =>
        import(
            `${pathToFileURL(join(consumer, '.generated', `${name}-checks.mjs`)).href}?case=${++revision}`
        );
    const environments = [];
    const environment = async (fetch) => {
        const window = new Window({
            url: 'https://example.test',
            settings: {
                disableCSSFileLoading: true,
                disableJavaScriptFileLoading: true,
            },
        });
        window.document.write(
            readFileSync(join(consumer, 'index.html'), 'utf8').replace(
                /<script\b[^>]*>[\s\S]*?<\/script>/g,
                ''
            )
        );
        function Option(text = '', value = '') {
            const option = window.document.createElement('option');
            option.textContent = text;
            option.value = value;
            return option;
        }
        const globals = {
            document: window.document,
            location: window.location,
            Node: window.Node,
            HTMLElement: window.HTMLElement,
            HTMLInputElement: window.HTMLInputElement,
            HTMLSelectElement: window.HTMLSelectElement,
            HTMLButtonElement: window.HTMLButtonElement,
            Option,
            fetch:
                fetch ??
                (async () => {
                    throw new Error('Packed example attempted live network.');
                }),
        };
        const previous = Object.keys(globals).map((key) => [
            key,
            Object.getOwnPropertyDescriptor(globalThis, key),
        ]);
        Object.assign(globalThis, globals);
        let closed = false;
        const close = async () => {
            if (closed) return;
            closed = true;
            for (const [key, descriptor] of previous) {
                if (descriptor === undefined)
                    Reflect.deleteProperty(globalThis, key);
                else Object.defineProperty(globalThis, key, descriptor);
            }
            await window.happyDOM.close();
        };
        environments.push(close);
        return { window, close };
    };
    const mount = async ({
        portal = editablePortal(),
        handlers = {},
        initialCriteria,
        confirm = async () => true,
    } = {}) => {
        const networkAttempts = [];
        const rejectNetwork = async (input) => {
            networkAttempts.push(input);
            throw new Error('Unexpected packed fixture network.');
        };
        const { window, close } = await environment(rejectNetwork);
        const { createPortalView } = await loadExample('portal');
        const calls = [];
        const handoffs = [];
        const failures = [];
        const statuses = [];
        const actions = [];
        let scopeRevision = 0;
        let scopeOwner = 'visitor_A';
        let controller;
        const client = createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: rejectNetwork,
        });
        const invoke = async (operation, input, options, fallback) => {
            const call = { operation, input: structuredClone(input), options };
            calls.push(call);
            return (handlers[operation] ?? fallback)(call);
        };
        client.portals.listLinkedRecords = (input, options) =>
            invoke('list', input, options, () => page([]));
        client.loadExtension = (input, options) =>
            invoke('child', input, options, ({ input }) => makeForm(input));
        client.portals.updateGridCell = (input, options) =>
            invoke('grid', input, options, () => {
                throw new Error('Unexpected grid write.');
            });
        client.portals.getUserRecord = (input, options) =>
            invoke('parent', input, options, () => null);
        client.portals.unlinkRecord = (input, options) =>
            invoke('unlink', input, options, () => {
                throw new Error('Unexpected unlink write.');
            });
        const view = createPortalView({
            page: portal,
            client,
            initialCriteria,
            getScope: () => ({ ownerId: scopeOwner, revision: scopeRevision }),
            run: (_description, action) => {
                controller = new AbortController();
                const ownController = controller;
                const ownRevision = scopeRevision;
                const pending = Promise.resolve()
                    .then(() =>
                        action({
                            client,
                            signal: ownController.signal,
                            current: () =>
                                !ownController.signal.aborted &&
                                ownRevision === scopeRevision,
                        })
                    )
                    .catch((error) => failures.push(error));
                actions.push(pending);
                return pending;
            },
            status: (...args) => statuses.push(args),
            confirm,
            openChild: (...args) => handoffs.push(args),
        });
        window.document.getElementById('screen').append(view.node);
        const settle = async () => Promise.all(actions);
        const click = async (title) => {
            button(view.node, title).click();
            await settle();
        };
        const dispose = async () => {
            view.destroy();
            await close();
        };
        return {
            window,
            view,
            client,
            portal,
            calls,
            handoffs,
            failures,
            statuses,
            networkAttempts,
            settle,
            click,
            dispose,
            abort: () => controller.abort(),
            retire: () => {
                scopeRevision += 1;
                view.retireCollection();
            },
            switchOwner: (ownerId) => {
                scopeOwner = ownerId;
                scopeRevision += 1;
                view.retireCollection();
            },
        };
    };
    const failures = [];
    let checks = 0;
    const recoveryMain = async ({
        attachments = false,
        delayedEdit = null,
        delayedDelete = null,
        deletable = false,
        failedUpload = false,
        obscurePassword = false,
    } = {}) => {
        const portal = editablePortal();
        const calls = [];
        let ownerId = 'rec_user';
        let latest = page(
            [record('rec_same_title', 'Same title')],
            'offset_more'
        );
        let delayedEditUsed = false;
        let childTitle = null;
        const fetch = async (input, init) => {
            const url = new URL(String(input));
            const route = url.searchParams.get('route') ?? url.pathname;
            if (init?.method === 'PUT') {
                assert.equal(url.origin, 'https://upload.example.test');
                calls.push({ route: 'synthetic-put', init });
                return new Response(null, { status: 204 });
            }
            const body = JSON.parse(String(init?.body ?? '{}'));
            calls.push({ route, body });
            if (route === 'fetchExtensionForEndUser') {
                if (!body.childExtensionInfo) {
                    const fresh = structuredClone(portal);
                    fresh.payload.formRecord.recordId = ownerId;
                    return new Response(JSON.stringify(fresh));
                }
                if (
                    body.childExtensionInfo.accessType.type === 'edit' &&
                    delayedEdit != null &&
                    !delayedEditUsed
                ) {
                    delayedEditUsed = true;
                    await delayedEdit.promise;
                }
                const form = makeForm(body);
                if (childTitle != null)
                    form.payload.formRecord.data.fld_title = childTitle;
                if (deletable) {
                    form.payload.publicFields = {
                        state: { allowDeletingRecords: true },
                    };
                    form.enableCommentsOnChildForms = true;
                }
                if (obscurePassword) {
                    const schema = {
                        fieldType: 'singleLineText',
                        airtableField: {
                            id: 'fld_password',
                            name: 'Private input',
                            config: { type: 'singleLineText' },
                        },
                        miniExtConfig: { obscurePassword: true },
                    };
                    form.payload.fieldIdsInForm.push('fld_password');
                    form.payload.fieldIdsToSchemas.fld_password = schema;
                    form.payload.fieldNamesToSchemas['Private input'] = schema;
                    form.payload.formRecord.data.fld_password = '';
                }
                if (attachments) {
                    const schema = {
                        fieldType: 'multipleAttachments',
                        airtableField: {
                            id: 'fld_files',
                            name: 'Files',
                            config: { type: 'multipleAttachments' },
                        },
                    };
                    form.payload.fieldIdsInForm.push('fld_files');
                    form.payload.fieldIdsToSchemas.fld_files = schema;
                    form.payload.fieldNamesToSchemas.Files = schema;
                    form.payload.formRecord.data.fld_files = [];
                }
                return new Response(JSON.stringify(form));
            }
            if (route === 'fetchRecordsForLinkedTableOnPortal')
                return new Response(JSON.stringify(latest));
            if (route === '/api/trpc/airtable.getUserRecord')
                return new Response(
                    JSON.stringify({
                        result: {
                            data: {
                                id: ownerId,
                                fields: portal.payload.formRecord.data,
                            },
                        },
                    })
                );
            if (route === '/api/trpc/publicExtensions.createPublicUploadLink') {
                if (failedUpload)
                    throw new Error(
                        'Synthetic upload signing response lost after request dispatch.'
                    );
                return new Response(
                    JSON.stringify({
                        result: {
                            data: {
                                signedUrl:
                                    'https://upload.example.test/synthetic-object',
                                publicUrl:
                                    'https://files.example.test/old-upload',
                            },
                        },
                    })
                );
            }
            if (route === 'saveForm')
                throw new Error(
                    'Synthetic connection lost after dispatch; outcome is unknown.'
                );
            if (route === '/api/trpc/airtable.deleteRecord' && deletable) {
                if (delayedDelete != null) await delayedDelete.promise;
                return new Response(JSON.stringify({ result: { data: null } }));
            }
            throw new Error(`Unexpected packed recovery route: ${route}`);
        };
        const { window, close } = await environment(fetch);
        await loadExample('main');
        const document = window.document;
        const count = (route) =>
            calls.filter((call) => call.route === route).length;
        const connect = async () => {
            document.getElementById('api-origin').value =
                'https://sdk.example.test';
            document.getElementById('share-id').value = 'share_example';
            submit(window, document.getElementById('connection-form'));
            await waitFor(() => buttons(document, 'Load records').length === 1);
        };
        const aba = () => {
            const visitor = document.getElementById('visitor');
            visitor.value = 'B';
            change(window, visitor);
            visitor.value = 'A';
            change(window, visitor);
        };
        const unknownCreate = async () => {
            button(document, 'Create record').click();
            await waitFor(() => outerFormClose(document) != null);
            const title = document.querySelector(
                'input[data-field-id="fld_title"]'
            );
            title.value = 'Same title';
            change(window, title, 'input');
            if (attachments) {
                const file = document.querySelector('input[type="file"]');
                Object.defineProperty(file, 'files', {
                    configurable: true,
                    value: [
                        new File(['old uploaded bytes'], 'old.txt', {
                            type: 'text/plain',
                        }),
                    ],
                });
                button(document, 'Upload selected file').click();
                await waitFor(
                    () =>
                        count('synthetic-put') === 1 &&
                        document.getElementById('screen').inert === false
                );
                assert.match(
                    document.querySelector(
                        '[data-form-attachment-field-id="fld_files"]'
                    ).textContent,
                    /^Attachment$/
                );
                assert.equal(
                    file.value,
                    '',
                    'Successful upload dequeues its native file selection.'
                );
                Object.defineProperty(file, 'files', {
                    configurable: true,
                    value: [
                        new File(['unsubmitted bytes'], 'never-uploaded.txt', {
                            type: 'text/plain',
                        }),
                    ],
                });
            }
            const form = title.closest('form');
            submit(window, form);
            submit(window, form);
            await waitFor(
                () =>
                    count('saveForm') === 1 &&
                    document.getElementById('screen').inert === false
            );
            assert.equal(button(document, 'Save').disabled, true);
            assert.match(
                document.getElementById('screen').textContent,
                /Earlier outcome not confirmed/
            );
            return form;
        };
        await connect();
        return {
            window,
            document,
            calls,
            count,
            connect,
            aba,
            unknownCreate,
            close,
            owner: (value) => {
                ownerId = value;
            },
            latest: (value) => {
                latest = value;
            },
            childTitle: (value) => {
                childTitle = value;
            },
        };
    };
    const assertReference = (root, retainedText) => {
        const panel = [
            ...root.querySelectorAll(
                'details[aria-label="Earlier local input (reference only)"]'
            ),
        ].find((node) => node.textContent.includes(retainedText));
        assert(
            panel,
            `Earlier local input must retain ${retainedText} separately from the active Form.`
        );
        assert.equal(
            panel.querySelector('input, select, textarea'),
            null,
            'Earlier input is a read-only reference, never an editable or automatically merged draft.'
        );
        return panel;
    };
    const check = async (name, exercise) => {
        try {
            await exercise();
            checks += 1;
            console.log(`Packed browser Portal ${checks}: ${name} passed`);
        } catch (cause) {
            failures.push(
                new Error(`Packed browser Portal: ${name}`, { cause })
            );
        } finally {
            // Each real example instance gets its own DOM and global restoration.
            while (environments.length) await environments.pop()();
        }
    };
    const mountSelectPrefillInteraction = async (
        initiallyFormatted = false
    ) => {
        const colorField = {
            id: 'fld_colors',
            name: 'Colors',
            description: null,
            isComputed: false,
            isPrimaryField: false,
            config: {
                type: 'multipleSelects',
                options: {
                    choices: [
                        { id: 'sel_red', name: 'Red' },
                        { id: 'sel_blue', name: 'Blue' },
                    ],
                },
            },
        };
        let nativeColors = ['Legacy', 'Red'];
        let parentQuery = ['**prefill_Title**=Red'];
        let formatted = initiallyFormatted;
        let parentLoads = 0;
        let reads = 0;
        let parentRefreshes = 0;
        const gridWrites = [];
        const childLoads = [];
        const saves = [];
        const unexpected = [];
        const freshPortal = () => {
            const portal = editablePortal();
            portal.payload.formRecord.data.fld_prefill =
                structuredClone(parentQuery);
            portal.payload.fieldIdsToSchemas.fld_prefill = {
                fieldType: 'multipleLookupValues',
                airtableField: {
                    id: 'fld_prefill',
                    name: 'Current parent lookup',
                    description: null,
                    isPrimaryField: false,
                    isComputed: true,
                    config: {
                        type: 'multipleLookupValues',
                        options: {
                            isValid: true,
                            recordLinkFieldId: 'fld_children',
                            fieldIdInLinkedTable: 'fld_query',
                            result: formatted
                                ? { type: 'richText', options: null }
                                : { type: 'singleLineText', options: null },
                        },
                    },
                },
            };
            portal.payload.linkedRecordFieldIdToDetailFields.fld_children = [
                {
                    fieldId: 'fld_colors',
                    fieldName: 'Colors',
                    titleOverride: null,
                    isHidden: false,
                    fieldIsInEditingChildForm: true,
                    childFormField: null,
                    miniExtConfig: {
                        singleOrMultiSelectLimitSelectionOptions: ['sel_blue'],
                        maxNumberOfSelections: 2,
                    },
                },
            ];
            return portal;
        };
        const fetch = async (input, init) => {
            const url = new URL(String(input));
            const route = url.searchParams.get('route') ?? url.pathname;
            const body = JSON.parse(String(init?.body ?? '{}'));
            if (route === 'fetchExtensionForEndUser') {
                if (body.childExtensionInfo) {
                    childLoads.push(structuredClone(body));
                    return new Response(JSON.stringify(makeForm(body)));
                }
                parentLoads += 1;
                return new Response(JSON.stringify(freshPortal()));
            }
            if (route === 'fetchRecordsForLinkedTableOnPortal') {
                reads += 1;
                const result = page([
                    { id: 'rec_one', fields: { fld_colors: nativeColors } },
                ]);
                result.tableIdsToLinkedTableStates.tbl_children.airtableFields =
                    [colorField];
                return new Response(JSON.stringify(result));
            }
            if (route === '/api/trpc/airtable.updatePortalRecord') {
                gridWrites.push(structuredClone(body));
                nativeColors = structuredClone(body.value);
                // These are synthetic server-returned values and metadata.
                // No lookup expression or query grammar is evaluated here.
                parentQuery = ['**prefill_Title**=Blue'];
                formatted = true;
                return new Response(
                    JSON.stringify({
                        result: {
                            data: {
                                record: {
                                    id: 'rec_one',
                                    fields: { fld_colors: nativeColors },
                                },
                                auditTrail: null,
                                auditTrails: [],
                            },
                        },
                    })
                );
            }
            if (route === '/api/trpc/airtable.getUserRecord') {
                parentRefreshes += 1;
                return new Response(
                    JSON.stringify({
                        result: {
                            data: {
                                id: 'rec_user',
                                fields: { fld_prefill: parentQuery },
                            },
                        },
                    })
                );
            }
            if (route === 'saveForm') {
                saves.push(structuredClone(body));
                return new Response(
                    JSON.stringify({
                        type: 'error',
                        formValidationErrors: [],
                        formErrors: {},
                    })
                );
            }
            unexpected.push(route);
            throw new Error(
                'Unexpected packed select-prefill interaction route.'
            );
        };
        const { window } = await environment(fetch);
        await loadExample('main');
        const document = window.document;
        document.getElementById('api-origin').value =
            'https://sdk.example.test';
        document.getElementById('share-id').value = 'share_example';
        const idle = () =>
            document.getElementById('screen').getAttribute('aria-busy') ===
            'false';
        submit(window, document.getElementById('connection-form'));
        await waitFor(() => parentLoads === 1 && idle());
        const load = async () => {
            const before = reads;
            button(document, 'Load records').click();
            await waitFor(() => reads === before + 1 && idle());
        };
        const reload = async () => {
            const before = parentLoads;
            document.getElementById('reload').click();
            await waitFor(() => parentLoads === before + 1 && idle());
        };
        const create = async () => {
            const before = childLoads.length;
            button(document, 'Create record').click();
            await waitFor(() => childLoads.length === before + 1 && idle());
        };
        return {
            window,
            document,
            idle,
            load,
            reload,
            create,
            gridWrites,
            childLoads,
            saves,
            unexpected,
            parentRefreshes: () => parentRefreshes,
        };
    };
    const interactionPrefill = (query) => ({
        toLinkToParent: {
            reversedFieldIdToPrefill: 'fld_parent',
            parentFormRecordId: 'rec_user',
        },
        prefillQueryForChildExtension: query,
    });
    try {
        await check(
            'formats read-only physical Barcode cells as literal text in the installed starter',
            async () => {
                const portal = makePortal();
                Object.assign(
                    portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig,
                    {
                        allowEditingRecords: false,
                        allowCreatingRecords: false,
                        allowUsersToUnlinkRecords: false,
                    }
                );
                const markup = '<em>部品 & lot</em>';
                const cases = [
                    [
                        'leading_zeroes',
                        { text: '00001234', type: 'ean13' },
                        '00001234',
                    ],
                    ['unicode', { text: '部品-A/07' }, '部品-A/07'],
                    ['markup', { text: markup }, markup],
                    ['symbology_only', { type: 'pdf417' }, ''],
                    ['empty_object', {}, ''],
                    ['empty_text', { text: '' }, ''],
                    ['null', null, ''],
                    ['omitted', undefined, ''],
                    [
                        'malformed',
                        { text: 123, secret: 'hidden payload' },
                        'Unavailable',
                    ],
                ];
                const [title] =
                    portal.payload.linkedRecordFieldIdToDetailFields
                        .fld_children;
                const loaded = page(
                    cases.map(([name, value]) => ({
                        id: `rec_${name}`,
                        fields: {
                            fld_title: `Keep ${name}`,
                            ...(value === undefined
                                ? {}
                                : { fldBarcode: value }),
                        },
                    })),
                    null,
                    {
                        customViewDetailFields: {
                            fld_children: [
                                title,
                                {
                                    fieldId: 'fldBarcode',
                                    fieldName: 'Barcode',
                                    titleOverride: null,
                                    isHidden: false,
                                    fieldIsInEditingChildForm: false,
                                    childFormField: null,
                                },
                            ],
                        },
                    }
                );
                loaded.tableIdsToLinkedTableStates.tbl_children.airtableFields[1] =
                    {
                        id: 'fldBarcode',
                        name: 'Barcode',
                        isComputed: false,
                        config: { type: 'barcode', options: null },
                    };
                const original = structuredClone({ portal, loaded });
                const h = await mount({
                    portal,
                    handlers: { list: () => loaded },
                });
                let submits = 0;
                h.view.node.addEventListener('submit', (event) => {
                    submits++;
                    event.preventDefault();
                });
                try {
                    assert.deepEqual(h.calls, []);
                    await h.click('Load records');
                    assert.deepEqual(
                        h.calls.map(({ operation, input }) => [
                            operation,
                            input.portalFieldId,
                        ]),
                        [['list', 'fld_children']]
                    );
                    const table = h.view.node.querySelector('table');
                    assert(table);
                    assert.deepEqual(
                        rowIds(table),
                        cases.map(([name]) => `rec_${name}`)
                    );
                    assert.deepEqual(
                        [...table.querySelectorAll('tbody td:first-child')].map(
                            (cell) => cell.textContent
                        ),
                        cases.map(([name]) => `Keep ${name}`)
                    );
                    const barcodeCells = [
                        ...table.querySelectorAll('tbody td:nth-child(2)'),
                    ];
                    assert.deepEqual(
                        barcodeCells.map((cell) => cell.textContent),
                        cases.map(([, , expected]) => expected)
                    );
                    assert(
                        barcodeCells.every((cell) => cell.children.length === 0)
                    );
                    assert.equal(
                        h.view.node.querySelector('dialog, video, form'),
                        null
                    );
                    assert.deepEqual(h.handoffs, []);
                    assert.deepEqual(h.failures, []);
                    assert.deepEqual(h.networkAttempts, []);
                    assert.equal(submits, 0);
                    assert.deepEqual({ portal, loaded }, original);
                } finally {
                    await h.dispose();
                }
            }
        );
        await check(
            'formats physical DateTime columns across daylight saving in the installed starter',
            async () => {
                const portal = editablePortal();
                portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig.disableInlineEdit = true;
                const beforeJump = '2026-03-08T09:59:00Z';
                const afterJump = '2026-03-08T10:00:00Z';
                const records = [
                    record('rec_one', 'Before jump'),
                    record('rec_after', 'After jump'),
                    record('rec_null', 'Null'),
                    record('rec_omitted', 'Omitted'),
                ];
                [
                    [beforeJump, 'Keep before'],
                    [afterJump, 'Keep after'],
                    [null, 'Keep null'],
                    [undefined, 'Keep omitted'],
                ].forEach(([value, neighbor], index) => {
                    const fields = records[index].fields;
                    if (value !== undefined) {
                        fields.fld_fixed = value;
                        fields.fld_client = value;
                    }
                    fields.fld_neighbor = neighbor;
                    if (index === 0) fields.fld_masked = beforeJump;
                });
                const loaded = page(records);
                const table = loaded.tableIdsToLinkedTableStates.tbl_children;
                const dateTime = (timeZone) => ({
                    type: 'dateTime',
                    options: {
                        dateFormat: { name: 'iso', format: 'YYYY-MM-DD' },
                        timeFormat: { name: '24hour', format: 'HH:mm' },
                        timeZone,
                    },
                });
                const fields = [
                    [
                        'fld_fixed',
                        'Los Angeles appointment',
                        dateTime('America/Los_Angeles'),
                    ],
                    ['fld_client', 'Client appointment', dateTime('client')],
                    [
                        'fld_neighbor',
                        'Neighbor',
                        { type: 'singleLineText', options: null },
                    ],
                    [
                        'fld_masked',
                        'Masked appointment',
                        dateTime('America/Los_Angeles'),
                    ],
                ];
                for (const [id, name, config] of fields) {
                    table.airtableFields.push({
                        id,
                        name,
                        isComputed: false,
                        config,
                    });
                    portal.payload.linkedRecordFieldIdToDetailFields.fld_children.push(
                        {
                            fieldId: id,
                            fieldName: name,
                            isHidden: false,
                            miniExtConfig:
                                id === 'fld_masked'
                                    ? { obscurePassword: true }
                                    : {},
                            childFormField: null,
                            fieldIsInEditingChildForm: false,
                        }
                    );
                }
                const source = structuredClone(loaded);
                const h = await mount({
                    portal,
                    handlers: { list: () => loaded },
                });
                let submits = 0;
                h.view.node.addEventListener('submit', () => submits++, true);
                try {
                    assert.deepEqual(h.calls, []);
                    await h.click('Load records');
                    assert.deepEqual(h.failures, []);
                    assert.deepEqual(
                        h.calls.map((call) => call.operation),
                        ['list']
                    );
                    assert.deepEqual(h.handoffs, []);
                    assert.deepEqual(loaded, source);
                    assert.deepEqual(
                        rowIds(h.view.node),
                        records.map(({ id }) => id)
                    );
                    const headings = [
                        ...h.view.node.querySelectorAll('thead th'),
                    ].map((node) => node.textContent.trim());
                    const columns = fields.map(([, name]) => {
                        const column = headings.indexOf(name);
                        assert.ok(
                            column >= 0,
                            'Missing installed DateTime fixture column ' + name
                        );
                        return column;
                    });
                    const cells = [
                        ...h.view.node.querySelectorAll('tbody tr'),
                    ].map((row) => {
                        const children = [...row.querySelectorAll('td')];
                        return columns.map((column) => {
                            const cell = children[column];
                            assert.equal(
                                cell.querySelectorAll(
                                    'input, textarea, select, button, [contenteditable]'
                                ).length,
                                0
                            );
                            return cell.textContent.trim();
                        });
                    });
                    assert.equal(submits, 0);
                    // UTC has its own fixed oracle. In other environments,
                    // follow the installed native display-zone policy.
                    const formatClientTime = (value) => {
                        const { formatDateInputValue } = consumerRequire(
                            '@miniextensions/sdk/ui'
                        );
                        return formatDateInputValue({
                            airtableValue: value,
                            airtableFieldConfig: dateTime('client'),
                        });
                    };
                    const clientTimes =
                        Intl.DateTimeFormat().resolvedOptions().timeZone ===
                        'UTC'
                            ? ['2026-03-08 09:59', '2026-03-08 10:00']
                            : [beforeJump, afterJump].map(formatClientTime);
                    assert.deepEqual(cells, [
                        [
                            '2026-03-08 01:59',
                            clientTimes[0],
                            'Keep before',
                            '••••••••',
                        ],
                        [
                            '2026-03-08 03:00',
                            clientTimes[1],
                            'Keep after',
                            '••••••••',
                        ],
                        ['', '', 'Keep null', '••••••••'],
                        ['', '', 'Keep omitted', '••••••••'],
                    ]);
                } finally {
                    await h.dispose();
                }
            }
        );
        await check(
            'formats physical Duration, Percent and Currency columns in the installed starter',
            async () => {
                const portal = editablePortal();
                const values = record('rec_one', 'Timed record', 3661);
                values.fields.fld_elapsed = 3661;
                values.fields.fld_minutes = 60;
                values.fields.fld_percent_tenths = 0.126;
                values.fields.fld_percent_whole = 0.126;
                values.fields.fld_fraction = 0.126;
                values.fields.fld_percent_zero = 0;
                values.fields.fld_percent_masked = 0.875;
                values.fields.fld_currency_chf = -1234.5678;
                values.fields.fld_currency_eur = values.fields.fld_currency_chf;
                values.fields.fld_currency_number =
                    values.fields.fld_currency_chf;
                values.fields.fld_currency_zero = 0;
                values.fields.fld_currency_blank = null;
                values.fields.fld_currency_masked = 1234.5678;
                const loaded = page([values]);
                const table = loaded.tableIdsToLinkedTableStates.tbl_children;
                const durations = [
                    ['fld_elapsed', 'Elapsed', 'h:mm:ss'],
                    ['fld_minutes', 'Minutes', 'h:mm'],
                    ['fld_blank', 'Blank duration', 'h:mm:ss'],
                ];
                const percents = [
                    ['fld_percent_tenths', 'Tenths percent', 1],
                    ['fld_percent_whole', 'Whole percent', 0],
                    ['fld_percent_zero', 'Zero percent', 0],
                    ['fld_percent_blank', 'Blank percent', 1],
                    ['fld_percent_masked', 'Masked percent', 1],
                ];
                const currencies = [
                    ['fld_currency_chf', 'CHF amount', 'CHF ', 2],
                    ['fld_currency_eur', 'EUR amount', '€', 3],
                    ['fld_currency_zero', 'Zero currency', 'CHF ', 2],
                    ['fld_currency_blank', 'Blank currency', '€', 3],
                    ['fld_currency_masked', 'Masked currency', '€', 3],
                ];
                const numericColumns = [
                    ...durations.map(([id, name, durationFormat]) => [
                        id,
                        name,
                        { type: 'duration', options: { durationFormat } },
                    ]),
                    ...percents.map(([id, name, precision]) => [
                        id,
                        name,
                        { type: 'percent', options: { precision } },
                    ]),
                    ...currencies.map(([id, name, symbol, precision]) => [
                        id,
                        name,
                        { type: 'currency', options: { symbol, precision } },
                    ]),
                    [
                        'fld_fraction',
                        'Fraction',
                        { type: 'number', options: { precision: 0 } },
                    ],
                    [
                        'fld_currency_number',
                        'Same amount as Number',
                        { type: 'number', options: { precision: 2 } },
                    ],
                ];
                for (const [id, name, config] of numericColumns) {
                    table.airtableFields.push({
                        id,
                        name,
                        isComputed: false,
                        config,
                    });
                    portal.payload.linkedRecordFieldIdToDetailFields.fld_children.push(
                        {
                            fieldId: id,
                            fieldName: name,
                            isHidden: false,
                            childFormField: null,
                            fieldIsInEditingChildForm: false,
                            ...(id === 'fld_percent_masked' ||
                            id === 'fld_currency_masked'
                                ? { miniExtConfig: { obscurePassword: true } }
                                : {}),
                        }
                    );
                }
                const source = structuredClone(loaded);
                const h = await mount({
                    portal,
                    handlers: { list: () => loaded },
                });
                try {
                    assert.deepEqual(h.calls, []);
                    await h.click('Load records');
                    assert.deepEqual(
                        h.calls.map((call) => call.operation),
                        ['list']
                    );
                    assert.deepEqual(h.failures, []);
                    assert.deepEqual(loaded, source);
                    assert.deepEqual(rowIds(h.view.node), ['rec_one']);
                    const tableNode = h.view.node.querySelector('table');
                    const headings = [
                        ...tableNode.querySelectorAll('thead th'),
                    ].map((node) => node.textContent.trim());
                    const cells = [
                        ...tableNode.querySelectorAll(
                            'tbody tr[data-record-id="rec_one"] td'
                        ),
                    ];
                    const displayed = [
                        'Elapsed',
                        'Minutes',
                        'Count',
                        'Blank duration',
                        'Tenths percent',
                        'Whole percent',
                        'Fraction',
                        'Zero percent',
                        'Blank percent',
                        'Masked percent',
                        'CHF amount',
                        'EUR amount',
                        'Same amount as Number',
                        'Zero currency',
                        'Blank currency',
                        'Masked currency',
                    ].map((name) => {
                        const index = headings.indexOf(name);
                        assert.ok(
                            index >= 0,
                            'Expected installed column ' + name
                        );
                        return [...cells[index].childNodes]
                            .filter((node) => node.nodeType === 3)
                            .map((node) => node.textContent)
                            .join('')
                            .trim();
                    });
                    assert.deepEqual(displayed, [
                        '1:01:01',
                        '0:01',
                        '3661',
                        '',
                        '12.6%',
                        '13%',
                        '0.126',
                        '0%',
                        '',
                        '••••••••',
                        '-CHF 1,234.57',
                        '-€1,234.568',
                        '-1234.5678',
                        'CHF 0.00',
                        '',
                        '••••••••',
                    ]);
                } finally {
                    await h.dispose();
                }
            }
        );
        await check(
            'composed Portal select save and explicit Reload bind current formatted lookup prefill at actual child load and Save',
            async () => {
                const h = await mountSelectPrefillInteraction();
                await h.load();
                assert.equal(h.gridWrites.length, 0);
                assert.equal(h.childLoads.length, 0);
                assert.equal(h.saves.length, 0);
                button(h.document, 'Edit cell').click();
                const select = h.document.querySelector(
                    'select[data-field-id="fld_colors"]'
                );
                assert(select);
                for (const option of select.options)
                    option.selected = option.value === 'Blue';
                change(h.window, select);
                for (const value of ['Red', 'sel_blue']) {
                    const injected = h.document.createElement('option');
                    injected.value = value;
                    injected.selected = true;
                    select.append(injected);
                    change(h.window, select);
                }
                submit(h.window, select.closest('form'));
                await waitFor(() => h.gridWrites.length === 1 && h.idle());
                assert.deepEqual(h.gridWrites[0], {
                    portalExtensionAccessToken: 'portal_access_example',
                    portalFieldId: 'fld_children',
                    recordFieldId: 'fld_colors',
                    recordId: 'rec_one',
                    value: ['Blue'],
                    selectedCustomViewId: 'view_example',
                });
                assert.equal(h.parentRefreshes(), 1);
                assert.equal(
                    button(h.document, 'Create record').disabled,
                    true
                );
                assert.equal(h.childLoads.length, 0);
                assert.equal(h.saves.length, 0);
                await h.reload();
                assert.equal(
                    h.gridWrites.length,
                    1,
                    'Reload must never replay the Grid update.'
                );
                await h.load();
                await h.create();
                const expected = interactionPrefill('prefill_Title=Blue');
                assert.deepEqual(h.childLoads[0].context, {
                    type: 'modal',
                    linkedTableIdOfLinkedRecordField: 'tbl_children',
                    prefillDataForLinkedRecordsForm: expected,
                });
                assert.deepEqual(h.childLoads[0].childExtensionAccessData, {
                    parentExtensionAccessToken: 'portal_access_example',
                    fieldIdUsedToAccessExtension: 'fld_children',
                });
                assert.equal(
                    h.saves.length,
                    0,
                    'Opening a child Form cannot automatically save it.'
                );
                const title = h.document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                assert(title);
                title.value = 'Explicit packed composed request';
                change(h.window, title, 'input');
                submit(h.window, title.closest('form'));
                await waitFor(() => h.saves.length === 1 && h.idle());
                assert.deepEqual(h.saves[0].context, {
                    type: 'modal',
                    prefillData: expected,
                });
                assert.equal(
                    h.saves[0].formRecord.data.fld_title,
                    'Explicit packed composed request'
                );
                assert.equal(h.gridWrites.length, 1);
                assert.deepEqual(h.unexpected, []);
            }
        );
        await check(
            'composed Portal A-to-B-to-A select draft sends no writes and fresh child load preserves current lookup and parent context',
            async () => {
                const h = await mountSelectPrefillInteraction(true);
                await h.load();
                button(h.document, 'Edit cell').click();
                const select = h.document.querySelector(
                    'select[data-field-id="fld_colors"]'
                );
                assert(select);
                for (const option of select.options)
                    option.selected = option.value === 'Blue';
                change(h.window, select);
                const editor = select.closest('form');
                const visitor = h.document.getElementById('visitor');
                visitor.value = 'B';
                change(h.window, visitor);
                submit(h.window, editor);
                visitor.value = 'A';
                change(h.window, visitor);
                assert.equal(
                    h.document.querySelector(
                        'select[data-field-id="fld_colors"]'
                    ),
                    select
                );
                assert.deepEqual(
                    [...select.options]
                        .filter((option) => option.selected)
                        .map((option) => option.value),
                    ['Blue']
                );
                submit(h.window, editor);
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(h.gridWrites.length, 0);
                assert.equal(h.childLoads.length, 0);
                assert.equal(h.saves.length, 0);
                await h.reload();
                await h.load();
                await h.create();
                assert.deepEqual(h.childLoads[0].context, {
                    type: 'modal',
                    linkedTableIdOfLinkedRecordField: 'tbl_children',
                    prefillDataForLinkedRecordsForm:
                        interactionPrefill('prefill_Title=Red'),
                });
                assert.deepEqual(h.childLoads[0].childExtensionAccessData, {
                    parentExtensionAccessToken: 'portal_access_example',
                    fieldIdUsedToAccessExtension: 'fld_children',
                });
                assert.equal(h.gridWrites.length, 0);
                assert.equal(h.saves.length, 0);
                assert.deepEqual(h.unexpected, []);
            }
        );
        await check(
            'lookup tables retain the outer field across paging and existing-child edits without create or parent unlink controls',
            async () => {
                let reads = 0;
                const h = await mount({
                    portal: lookupPortal(),
                    handlers: {
                        list: () =>
                            ++reads === 1
                                ? page(
                                      [record('rec_one', 'Lookup first')],
                                      'lookup_cursor'
                                  )
                                : page([
                                      record(
                                          'rec_one',
                                          'Lookup first refreshed'
                                      ),
                                      record('rec_two', 'Lookup second'),
                                  ]),
                    },
                });
                const table = h.view.node.querySelector('select');
                assert.deepEqual(
                    [...table.options].map((option) => option.value),
                    ['fld_children']
                );
                assert.equal(
                    button(h.view.node, 'Create record').disabled,
                    true
                );
                await h.click('Create record');
                assert.equal(h.calls.length, 0);
                await h.click('Load records');
                assert.deepEqual(rowIds(h.view.node), ['rec_one']);
                assert.match(h.view.node.textContent, /Lookup first/);
                await h.click('Next page');
                assert.deepEqual(rowIds(h.view.node), ['rec_one', 'rec_two']);
                const listCalls = h.calls.filter(
                    (call) => call.operation === 'list'
                );
                assert.equal(listCalls.length, 2);
                for (const call of listCalls) {
                    assert.equal(call.input.portalFieldId, 'fld_children');
                    assert.equal(
                        call.input.extensionAccessToken,
                        'portal_access_example'
                    );
                    assert.equal(
                        call.input.selectedCustomViewId,
                        'view_example'
                    );
                }
                assert.equal(
                    listCalls[1].input.airtableOffset,
                    'lookup_cursor'
                );
                assert.deepEqual(listCalls[1].input.alreadyLoadedRecordIds, [
                    'rec_one',
                ]);
                assert.equal(
                    button(h.view.node, 'Create record').disabled,
                    true
                );
                assert.equal(buttons(h.view.node, 'Unlink').length, 0);
                await h.click('Create record');
                assert.equal(h.calls.length, 2);
                await h.click('Open Form');
                const edit = h.calls.findLast(
                    (call) => call.operation === 'child'
                ).input;
                assert.deepEqual(edit.childExtensionAccessData, {
                    parentExtensionAccessToken: 'portal_access_example',
                    fieldIdUsedToAccessExtension: 'fld_children',
                });
                assert.deepEqual(edit.childExtensionInfo, {
                    childExtensionId: 'child_example',
                    accessType: {
                        type: 'edit',
                        childExtensionRecordId: 'rec_one',
                        childExtensionFieldId: null,
                    },
                });
                assert.deepEqual(edit.context, {
                    type: 'modal',
                    linkedTableIdOfLinkedRecordField: 'tbl_children',
                    prefillDataForLinkedRecordsForm: null,
                });
                assert.deepEqual(h.handoffs[0][1], {
                    type: 'modal',
                    prefillData: null,
                });
                assert.equal(h.failures.length, 0);
                assert.equal(
                    h.calls.some((call) =>
                        ['grid', 'unlink', 'save'].includes(call.operation)
                    ),
                    false
                );
                await h.dispose();
            }
        );

        await check(
            'invalid or non-linked lookup results are absent from the actual table selector and dispatch no read or child load',
            async () => {
                for (const result of [
                    null,
                    { type: 'number', options: { precision: 0 } },
                    {
                        type: 'multipleRecordLinks',
                        options: { linkedTableId: '' },
                    },
                ]) {
                    const portal = lookupPortal();
                    portal.payload.fieldIdsToSchemas.fld_children.airtableField.config.options.result =
                        result;
                    const h = await mount({ portal });
                    assert.equal(
                        h.view.node.querySelector('select').options.length,
                        0
                    );
                    assert.equal(
                        button(h.view.node, 'Create record').disabled,
                        true
                    );
                    await h.click('Load records');
                    await h.click('Create record');
                    assert.equal(h.calls.length, 0);
                    assert.deepEqual(rowIds(h.view.node), []);
                    await h.dispose();
                }
            }
        );

        await check(
            'plain returned Detail remains visible while child password config masks only the editor before and after native Grid saves',
            async () => {
                const portal = editablePortal();
                const detail =
                    portal.payload.linkedRecordFieldIdToDetailFields
                        .fld_children[0];
                detail.miniExtConfig = { obscurePassword: false };
                detail.childFormField = {
                    idOrName: { type: 'id', id: 'fld_title' },
                    config: {
                        type: 'singleLineText',
                        config: { obscurePassword: true },
                    },
                };
                const original = 'Case-Sensitive Original';
                const saved = 'Different-length Saved Value';
                const h = await mount({
                    portal,
                    handlers: {
                        list: () => page([record('rec_one', original, 4)]),
                        grid: ({ input }) => ({
                            record: record(input.recordId, input.value, 4),
                            auditTrail: null,
                            auditTrails: [],
                        }),
                    },
                });
                await h.click('Load records');
                const cell = () => h.view.node.querySelector('tbody td');
                assert.equal(cell().textContent, `${original}Edit cell`);
                assert.equal(cell().title, '');
                assert.equal(h.view.node.textContent.includes(original), true);
                await h.click('Edit cell');
                let input = h.view.node.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                assert.equal(input.type, 'password');
                assert.equal(input.value, original);
                input.value = saved;
                change(h.window, input, 'input');
                submit(h.window, input.closest('form'));
                await h.settle();
                assert.equal(cell().textContent, `${saved}Edit cell`);
                assert.equal(h.view.node.textContent.includes(saved), true);
                assert.deepEqual(
                    h.calls
                        .filter(({ operation }) => operation === 'grid')
                        .map(({ input }) => input.value),
                    [saved]
                );
                await h.click('Edit cell');
                input = h.view.node.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                assert.equal(input.type, 'password');
                assert.equal(input.value, saved);
                assert.deepEqual(h.failures, []);
                await h.dispose();
            }
        );

        await check(
            'published Detail password config masks every row value including empty and null values',
            async () => {
                const portal = editablePortal();
                portal.payload.linkedRecordFieldIdToDetailFields.fld_children[0].miniExtConfig =
                    { obscurePassword: true };
                const h = await mount({
                    portal,
                    handlers: {
                        list: () =>
                            page([
                                record('rec_secret', 'Private content'),
                                record('rec_empty', ''),
                                record('rec_null', null),
                            ]),
                    },
                });
                await h.click('Load records');
                assert.deepEqual(
                    [...h.view.node.querySelectorAll('tbody tr')].map(
                        (row) => row.querySelector('td').textContent
                    ),
                    [
                        '••••••••Edit cell',
                        '••••••••Edit cell',
                        '••••••••Edit cell',
                    ]
                );
                assert.equal(
                    h.view.node.textContent.includes('Private content'),
                    false
                );
                assert.equal(
                    h.calls.filter(({ operation }) => operation === 'grid')
                        .length,
                    0
                );
                await h.dispose();
            }
        );

        await check(
            'masked returned Detail cannot be weakened by an ordinary child write config',
            async () => {
                const portal = editablePortal();
                const detail =
                    portal.payload.linkedRecordFieldIdToDetailFields
                        .fld_children[0];
                detail.miniExtConfig = { obscurePassword: true };
                detail.childFormField = {
                    idOrName: { type: 'id', id: 'fld_title' },
                    config: {
                        type: 'singleLineText',
                        config: { obscurePassword: false },
                    },
                };
                const h = await mount({
                    portal,
                    handlers: {
                        list: () =>
                            page([record('rec_one', 'Ordinary title', 42)]),
                    },
                });
                await h.click('Load records');
                assert.deepEqual(
                    [...h.view.node.querySelectorAll('tbody td')]
                        .slice(0, 2)
                        .map((cell) => cell.textContent),
                    ['••••••••Edit cell', '42Edit cell']
                );
                assert.equal(
                    h.view.node.textContent.includes('Ordinary title'),
                    false
                );
                await h.click('Edit cell');
                const input = h.view.node.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                assert.equal(
                    input.type,
                    'text',
                    'The unmasked child still owns editor policy.'
                );
                assert.equal(input.value, 'Ordinary title');
                assert.equal(
                    h.calls.filter(({ operation }) => operation === 'grid')
                        .length,
                    0
                );
                await h.dispose();
            }
        );

        await check(
            'installed starter row summaries preserve masks and scope Number formatting and Website links to their admitted cells',
            async () => {
                await checkReadOnlyGridNumberSummaries(mount);
                const address = 'https://example.com/project-website';
                const caption = 'Open project website';
                const websiteButton = {
                    readOnly: true,
                    displayAsButton: true,
                    validUrlButtonLabel: caption,
                };
                const cases = [
                    {
                        config: { obscurePassword: true },
                        value: 'Private text',
                        numeric: false,
                        expected: '••••••••',
                    },
                    {
                        config: { maskPasswordOnLoginScreen: true },
                        value: 'Private text',
                        numeric: false,
                        expected: '••••••••',
                    },
                    {
                        config: { obscurePassword: true },
                        value: 0,
                        numeric: true,
                        expected: '••••••••',
                    },
                    {
                        config: { maskPasswordOnLoginScreen: true },
                        value: 1234,
                        numeric: true,
                        expected: '••••••••',
                    },
                    {
                        config: { obscurePassword: 'false' },
                        value: 'Private text',
                        numeric: false,
                        expected: 'Value unavailable',
                    },
                    {
                        config: { maskPasswordOnLoginScreen: null },
                        value: 1234,
                        numeric: true,
                        expected: 'Value unavailable',
                    },
                    {
                        config: {
                            obscurePassword: true,
                            maskPasswordOnLoginScreen: [],
                        },
                        value: 'Private text',
                        numeric: false,
                        expected: 'Value unavailable',
                    },
                    {
                        config: undefined,
                        value: 'Ordinary text',
                        numeric: false,
                        expected: 'Ordinary text',
                    },
                    { config: null, value: 0, numeric: true, expected: '0' },
                    {
                        config: {
                            obscurePassword: false,
                            maskPasswordOnLoginScreen: false,
                        },
                        value: 42,
                        numeric: true,
                        expected: '42',
                    },
                    {
                        config: {
                            ...websiteButton,
                            validUrlButtonLabel: `  ${caption}  `,
                        },
                        value: address,
                        website: true,
                        href: address,
                        expected: caption,
                        refresh: true,
                    },
                    {
                        config: { ...websiteButton, validUrlButtonLabel: ' ' },
                        value: address,
                        website: true,
                        href: address,
                        expected: 'Open link',
                    },
                    {
                        config: { readOnly: true, displayAsButton: true },
                        language: 'fr',
                        value: address,
                        website: true,
                        href: address,
                        expected: 'Ouvrir le lien',
                    },
                    {
                        config: { readOnly: true },
                        value: address,
                        website: true,
                        expected: address,
                    },
                    {
                        config: { ...websiteButton, obscurePassword: true },
                        value: address,
                        website: true,
                        expected: '••••••••',
                    },
                    {
                        config: websiteButton,
                        value: 'not a website',
                        website: true,
                        expected: 'Value unavailable',
                    },
                ];
                for (const example of cases) {
                    const portal = editablePortal();
                    if (example.language !== undefined)
                        portal.language = example.language;
                    const detail =
                        portal.payload.linkedRecordFieldIdToDetailFields
                            .fld_children[0];
                    detail.miniExtConfig = example.config;
                    const fieldType = example.website
                        ? 'url'
                        : example.numeric
                          ? 'number'
                          : 'singleLineText';
                    detail.childFormField = {
                        idOrName: { type: 'id', id: 'fld_title' },
                        config: {
                            type: fieldType,
                            config: example.website ? { readOnly: true } : {},
                        },
                    };
                    const loaded = page([record('rec_one', example.value, 0)]);
                    if (example.numeric)
                        loaded.tableIdsToLinkedTableStates.tbl_children.airtableFields[0].config =
                            { type: 'number', options: { precision: 0 } };
                    if (example.website)
                        loaded.tableIdsToLinkedTableStates.tbl_children.airtableFields[0].config =
                            { type: 'url', options: null };
                    const untouched = structuredClone({ portal, loaded });
                    let listReads = 0;
                    const h = await mount({
                        portal,
                        handlers: {
                            list: () => {
                                if (++listReads === 2 && example.refresh)
                                    throw new Error(
                                        'Synthetic failed Portal refresh'
                                    );
                                return loaded;
                            },
                        },
                    });
                    await h.click('Load records');
                    const cell = h.view.node.querySelector('tbody td');
                    assert.equal(
                        cell.textContent,
                        example.website
                            ? example.expected
                            : `${example.expected}Edit cell`
                    );
                    const link = cell.querySelector('a[href]');
                    if (example.href) {
                        assert.equal(link.getAttribute('href'), example.href);
                        assert.equal(link.target, '_blank');
                        assert.equal(link.rel, 'noopener noreferrer');
                        assert.equal(link.tabIndex, 0);
                    } else assert.equal(link, null);
                    assert.equal(cell.title, '');
                    if (example.value === 'Private text')
                        assert.equal(
                            h.view.node.outerHTML.includes(example.value),
                            false
                        );
                    assert.deepEqual(
                        h.calls.map(({ operation }) => operation),
                        ['list']
                    );
                    assert.deepEqual(
                        { portal, loaded },
                        untouched,
                        'Display must preserve native values and child configuration.'
                    );
                    assert.deepEqual(h.failures, []);
                    if (example.refresh) {
                        await h.click('Load records');
                        assert.equal(h.failures.length, 1);
                        assert.equal(
                            h.failures[0].message,
                            'Synthetic failed Portal refresh'
                        );
                        assert.equal(link.isConnected, true);
                        assert.equal(link.getAttribute('href'), null);
                        assert.equal(link.getAttribute('tabindex'), null);
                        assert.equal(link.inert, true);
                        assert.equal(cell.querySelector('a[href]'), null);
                        await h.click('Load records');
                        const fresh =
                            h.view.node.querySelector('tbody td a[href]');
                        assert.ok(fresh && fresh !== link);
                        assert.equal(fresh.textContent, example.expected);
                        assert.equal(fresh.getAttribute('href'), example.href);
                        assert.equal(fresh.inert, false);
                        assert.equal(fresh.tabIndex, 0);
                        assert.equal(link.isConnected, false);
                        assert.equal(link.getAttribute('href'), null);
                        assert.equal(h.failures.length, 1);
                        assert.deepEqual(
                            h.calls.map(({ operation }) => operation),
                            ['list', 'list', 'list']
                        );
                        assert.deepEqual(h.handoffs, []);
                        assert.deepEqual(h.networkAttempts, []);
                        assert.deepEqual({ portal, loaded }, untouched);
                    }
                    await h.dispose();
                }
            }
        );

        await check(
            'read-only Grid column preferences repaint only the accepted view',
            async () => {
                const portal = editablePortal();
                const config =
                    portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
                config.disableInlineEdit = true;
                config.showHideFieldsButton = true;
                const accepted = page([
                    record('rec_B', 'Accepted B', 'Accepted detail B'),
                    record('rec_A', 'Accepted A', ''),
                ]);
                const fields =
                    accepted.tableIdsToLinkedTableStates.tbl_children
                        .airtableFields;
                fields[0].isPrimaryField = true;
                fields[1].config = { type: 'singleLineText', options: null };
                const details =
                    portal.payload.linkedRecordFieldIdToDetailFields
                        .fld_children;
                details.find(
                    (field) => field.fieldId === fields[0].id
                ).titleOverride = 'Accepted title column';
                details.find(
                    (field) => field.fieldId === fields[1].id
                ).titleOverride = 'Detail';
                const h = await mount({
                    portal,
                    handlers: { list: () => structuredClone(accepted) },
                });
                const { node } = h.view;
                const view = node.querySelectorAll('select')[1];
                const headers = () =>
                    [...node.querySelectorAll('th')].map(
                        (cell) => cell.textContent
                    );
                const full = ['Accepted title column', 'Detail', 'Actions'];
                const compact = ['Accepted title column', 'Actions'];
                await h.click('Load records');
                assert.deepEqual(headers(), full);
                const opener = button(node, 'Hide Columns');
                opener.click();
                const dialog = node.querySelector('dialog[open]');
                assert(dialog);
                assert.equal(dialog.getAttribute('aria-label'), 'Hide Columns');
                const switches = [
                    ...dialog.querySelectorAll('[role="switch"]'),
                ];
                assert.deepEqual(
                    switches.map((choice) => choice.getAttribute('aria-label')),
                    ['Detail']
                );
                const [detail] = switches;
                assert.equal(h.window.document.activeElement === detail, true);
                detail.click();
                assert.equal(h.window.document.activeElement === detail, true);
                assert.equal(detail.getAttribute('aria-checked'), 'false');
                assert.deepEqual(headers(), compact);
                dialog.dispatchEvent(
                    new h.window.Event('cancel', { cancelable: true })
                );
                assert.equal(h.window.document.activeElement === opener, true);
                assert.equal(dialog.open, false);
                opener.click();
                view.value = 'view_other';
                change(h.window, view);
                assert.equal(opener.isConnected, false);
                assert.equal(dialog.isConnected, false);
                await h.click('Load records');
                assert.deepEqual(headers(), full);
                const replacement = button(node, 'Hide Columns');
                replacement.focus();
                detail.click();
                button(dialog, 'Close').click();
                assert.equal(
                    h.window.document.activeElement === replacement,
                    true
                );
                assert.deepEqual(headers(), full);
                view.value = 'view_example';
                change(h.window, view);
                await h.click('Load records');
                assert.deepEqual(headers(), compact);
                button(node, 'Hide Columns').click();
                const currentDialog = node.querySelector('dialog[open]');
                currentDialog.querySelector('[role="switch"]').click();
                assert.deepEqual(headers(), full);
                assert.deepEqual(rowIds(node), ['rec_B', 'rec_A']);
                assert.deepEqual(
                    [...node.querySelectorAll('tbody tr')].map(
                        (row) => row.cells[1].textContent
                    ),
                    ['Accepted detail B', '']
                );
                assert.deepEqual(
                    h.calls.map(({ operation, input }) => [
                        operation,
                        input.selectedCustomViewId,
                    ]),
                    [
                        ['list', 'view_example'],
                        ['list', 'view_other'],
                        ['list', 'view_example'],
                    ]
                );
                assert.deepEqual(h.handoffs, []);
                assert.deepEqual(h.networkAttempts, []);
                assert.deepEqual(h.failures, []);
                await h.dispose();

                for (const primary of [
                    'missing configured',
                    'ambiguous physical',
                    'duplicate descriptor',
                ]) {
                    const unavailable = structuredClone(portal);
                    const data = structuredClone(accepted);
                    const field =
                        unavailable.payload.fieldIdsToSchemas.fld_children;
                    const table = data.tableIdsToLinkedTableStates.tbl_children;
                    if (primary === 'missing configured')
                        field.miniExtConfig.customPrimaryField = 'fld_missing';
                    else if (primary === 'ambiguous physical')
                        table.airtableFields[1].isPrimaryField = true;
                    else {
                        const raw =
                            unavailable.payload
                                .linkedRecordFieldIdToDetailFields.fld_children;
                        raw.push({
                            ...raw.find(
                                (detail) => detail.fieldId === fields[0].id
                            ),
                            isHidden: true,
                        });
                    }
                    const unavailableGrid = await mount({
                        portal: unavailable,
                        handlers: { list: () => data },
                    });
                    const root = unavailableGrid.view.node;
                    await unavailableGrid.click('Load records');
                    assert.deepEqual(rowIds(root), ['rec_B', 'rec_A'], primary);
                    assert.deepEqual(
                        [...root.querySelectorAll('th')].map(
                            (header) => header.textContent
                        ),
                        primary === 'duplicate descriptor'
                            ? ['Detail', 'Actions']
                            : full,
                        primary
                    );
                    assert.equal(
                        buttons(root, 'Hide Columns').length,
                        0,
                        primary
                    );
                    assert.equal(
                        unavailableGrid.window.localStorage.length,
                        0,
                        primary
                    );
                    assert.deepEqual(
                        unavailableGrid.calls.map(({ operation }) => operation),
                        ['list']
                    );
                    assert.deepEqual(unavailableGrid.failures, []);
                    await unavailableGrid.dispose();
                }
            }
        );

        await check(
            'physical read-only Single Select rows use returned captions without reading masked or retired Status values',
            () => checkSingleSelectSummaries(mount)
        );

        await check(
            'physical read-only Multiple collaborators match the Grid labels and blank cells',
            async () => {
                const [plain] = await observePortalCollaboratorSummaries(
                    mount,
                    portalRecipeFixtures
                );
                assert.deepEqual(
                    plain.rows.map((row) => row[2]),
                    [
                        'Zeta Person, fallback@example.invalid, Alpha Person, Zeta Person',
                        '',
                        '',
                        '',
                        '',
                        '',
                        'Zeta Person, Alpha Person',
                        'Alpha Person, fallback@example.invalid, Zeta Person, Zeta Person',
                    ]
                );
            }
        );

        await check(
            'explicit first/next pages and immutable fixed criteria',
            async () => {
                const first = page(
                    [
                        record('rec_one', 'First', 4),
                        record('rec_two', 'Second', 7),
                    ],
                    'offset_one'
                );
                first.tableIdsToLinkedTableStates.tbl_nested = {
                    airtableFields: [],
                    recordIdsToAirtableRecords: {
                        rec_nested: {
                            id: 'rec_nested',
                            fields: { fld_label: 'Nested' },
                        },
                    },
                };
                first.recordIds.push('rec_one');
                const second = page([
                    record('rec_one', 'Replacement'),
                    record('rec_three', 'Third', 9),
                ]);
                const pages = [first, second];
                const h = await mount({
                    handlers: { list: () => pages.shift() },
                });
                assert.equal(
                    h.calls.length,
                    0,
                    'Rendering must not read or write.'
                );
                await h.click('Load records');
                assert.deepEqual(rowIds(h.view.node), ['rec_one', 'rec_two']);
                await h.click('Next page');
                assert.deepEqual(rowIds(h.view.node), [
                    'rec_one',
                    'rec_two',
                    'rec_three',
                ]);
                const replaced = h.view.node.querySelector(
                    '[data-record-id="rec_one"]'
                );
                assert.equal(
                    replaced.querySelectorAll('td')[0].textContent,
                    'ReplacementEdit cell'
                );
                assert.equal(
                    replaced.querySelectorAll('td')[1].textContent,
                    'Edit cell'
                );
                assert.equal(
                    h.view.node.querySelector('[data-record-id="rec_nested"]'),
                    null
                );
                assert.equal(button(h.view.node, 'Next page').disabled, true);
                for (const call of h.calls) {
                    assert.equal(call.operation, 'list');
                    assert.equal(call.input.portalFieldId, 'fld_children');
                    assert.equal(
                        call.input.selectedCustomViewId,
                        'view_example'
                    );
                    assert.equal(call.input.searchTerm, null);
                    assert.equal(call.input.sortFieldsByEndUser, null);
                    assert.equal(call.input.filtersByEndUser, null);
                    assert.deepEqual(call.input.searchParamsMap, {});
                    assert.equal(call.input.pagesToFetch, 1);
                }
                assert.deepEqual(h.calls[0].input.alreadyLoadedRecordIds, []);
                assert.equal(h.calls[0].input.airtableOffset, null);
                assert.equal(
                    h.calls[0].input.refreshLoggedInPortalRecord,
                    true
                );
                assert.deepEqual(h.calls[1].input.alreadyLoadedRecordIds, [
                    'rec_one',
                    'rec_two',
                ]);
                assert.equal(h.calls[1].input.airtableOffset, 'offset_one');
                assert.equal(
                    h.calls[1].input.refreshLoggedInPortalRecord,
                    false
                );
                assert.equal(h.failures.length, 0);
                await h.dispose();
            }
        );

        await check(
            'field/view/search changes retire late reads without auto dispatch',
            async () => {
                for (const kind of ['field', 'view', 'search']) {
                    const late = deferred();
                    const portal = editablePortal();
                    const alternate = structuredClone(
                        portal.payload.fieldIdsToSchemas.fld_children
                    );
                    alternate.airtableField.id = 'fld_alternate';
                    alternate.airtableField.name = 'Alternate';
                    portal.payload.fieldIdsToSchemas.fld_alternate = alternate;
                    portal.payload.fieldIdsInPortal.push('fld_alternate');
                    portal.payload.linkedRecordFieldIdToDetailFields.fld_alternate =
                        structuredClone(
                            portal.payload.linkedRecordFieldIdToDetailFields
                                .fld_children
                        );
                    let reads = 0;
                    const h = await mount({
                        portal,
                        handlers: {
                            list: () =>
                                ++reads === 1
                                    ? late.promise
                                    : page([record('rec_fresh', 'Fresh')]),
                        },
                    });
                    button(h.view.node, 'Load records').click();
                    await waitFor(() => reads === 1);
                    const selects =
                        h.view.node.querySelectorAll('.toolbar select');
                    if (kind === 'field') {
                        selects[0].value = 'fld_alternate';
                        change(h.window, selects[0]);
                    } else if (kind === 'view') {
                        selects[1].value = 'view_other';
                        change(h.window, selects[1]);
                    } else {
                        const search = h.view.node.querySelector(
                            'input[placeholder="Search this table"]'
                        );
                        search.value = 'new query';
                        change(h.window, search, 'input');
                    }
                    assert.equal(reads, 1);
                    assert.deepEqual(rowIds(h.view.node), []);
                    assert.equal(
                        button(h.view.node, 'Next page').disabled,
                        true
                    );
                    late.resolve(
                        page([record('rec_stale', 'Stale')], 'stale_offset')
                    );
                    await h.settle();
                    assert.deepEqual(rowIds(h.view.node), []);
                    await h.click('Load records');
                    assert.deepEqual(rowIds(h.view.node), ['rec_fresh']);
                    const input = h.calls.filter(
                        (call) => call.operation === 'list'
                    )[1].input;
                    assert.equal(
                        input.portalFieldId,
                        kind === 'field' ? 'fld_alternate' : 'fld_children'
                    );
                    assert.equal(
                        input.selectedCustomViewId,
                        kind === 'view' ? 'view_other' : 'view_example'
                    );
                    assert.equal(
                        input.searchTerm,
                        kind === 'search' ? 'new query' : null
                    );
                    assert.deepEqual(input.alreadyLoadedRecordIds, []);
                    assert.equal(input.airtableOffset, null);
                    await h.dispose();
                }
            }
        );

        await check(
            'cleanup clears rows/cursor/child eligibility and empty detail projection stays empty',
            async () => {
                const pages = [
                    page([record('rec_one', 'First')], 'offset_one'),
                    page([], null, {
                        endUserSortCleanup: { sortFields: [] },
                        endUserFilterCleanup: { filters: null },
                    }),
                    page([record('rec_fresh', 'Hidden fallback')], null, {
                        customViewDetailFields: {},
                    }),
                ];
                const h = await mount({
                    handlers: { list: () => pages.shift() },
                });
                await h.click('Load records');
                const oldChild = button(h.view.node, 'Open Form');
                await h.click('Next page');
                assert.deepEqual(rowIds(h.view.node), []);
                assert.equal(button(h.view.node, 'Next page').disabled, true);
                assert.equal(
                    button(h.view.node, 'Create record').disabled,
                    true
                );
                oldChild.click();
                await h.settle();
                await h.click('Load records');
                assert.equal(
                    h.calls.length,
                    2,
                    'Cleanup requires explicit Portal recovery, never a silent read.'
                );
                assert.equal(h.handoffs.length, 0);
                await h.click('Review criteria cleanup');
                await waitFor(() =>
                    h.statuses.some(([text]) =>
                        text.includes('Cleanup accepted')
                    )
                );
                assert.equal(h.calls.length, 2);
                assert.equal(
                    button(h.view.node, 'Create record').disabled,
                    true
                );
                await h.click('Load records');
                assert.deepEqual(rowIds(h.view.node), ['rec_fresh']);
                assert.deepEqual(
                    [...h.view.node.querySelectorAll('thead th')].map(
                        (node) => node.textContent
                    ),
                    ['Actions']
                );
                assert.doesNotMatch(h.view.node.textContent, /Hidden fallback/);
                await h.dispose();
            }
        );

        for (const scenario of [
            'disabled',
            'absent',
            'stale source',
            'missing source',
            'missing source schema',
            'non-readable source schema',
            'invalid value',
            'missing value',
            'empty value',
            'blank value',
        ]) {
            await check(
                `actual packed create child omits query prefill for ${scenario}`,
                async () => {
                    const portal = editablePortal();
                    const config =
                        portal.payload.fieldIdsToSchemas.fld_children
                            .miniExtConfig;
                    if (scenario === 'disabled')
                        config.prefillChildFormForCreatingRecords = false;
                    else if (scenario === 'absent')
                        delete config.prefillChildFormForCreatingRecords;
                    else if (scenario === 'stale source')
                        config.prefillFieldForCreatingChildExtension =
                            'fld_removed';
                    else if (scenario === 'missing source')
                        delete config.prefillFieldForCreatingChildExtension;
                    else if (scenario === 'missing source schema')
                        delete portal.payload.fieldIdsToSchemas.fld_prefill;
                    else if (scenario === 'non-readable source schema') {
                        const schema =
                            portal.payload.fieldIdsToSchemas.fld_prefill;
                        schema.fieldType = 'number';
                        schema.airtableField.config = {
                            type: 'number',
                            options: { precision: 0 },
                        };
                    } else if (scenario === 'invalid value')
                        portal.payload.formRecord.data.fld_prefill = [
                            'not-a-query',
                        ];
                    else if (scenario === 'missing value')
                        delete portal.payload.formRecord.data.fld_prefill;
                    else
                        portal.payload.formRecord.data.fld_prefill =
                            scenario === 'empty value' ? '' : ' \t\n ';
                    const h = await mount({ portal });
                    await h.click('Create record');
                    assert.deepEqual(
                        h.calls.map((call) => call.operation),
                        ['child'],
                        'Opening the child loads once and never writes.'
                    );
                    assert.equal(h.failures.length, 0);
                    const create = h.calls[0].input;
                    assert.deepEqual(create.childExtensionAccessData, {
                        parentExtensionAccessToken: 'portal_access_example',
                        fieldIdUsedToAccessExtension: 'fld_children',
                    });
                    assert.deepEqual(create.childExtensionInfo, {
                        childExtensionId: 'child_example',
                        accessType: { type: 'create' },
                    });
                    const prefill = {
                        toLinkToParent: {
                            reversedFieldIdToPrefill: 'fld_parent',
                            parentFormRecordId: 'rec_user',
                        },
                        prefillQueryForChildExtension: null,
                    };
                    assert.deepEqual(create.context, {
                        type: 'modal',
                        linkedTableIdOfLinkedRecordField: 'tbl_children',
                        prefillDataForLinkedRecordsForm: prefill,
                    });
                    assert.equal(h.handoffs.length, 1);
                    assert.deepEqual(h.handoffs[0][1], {
                        type: 'modal',
                        prefillData: prefill,
                    });
                    await h.dispose();
                }
            );
        }

        await check(
            'actual packed child query formats barcode and rich-text sources with native load/save context',
            async () => {
                for (const [config, value, expected] of [
                    [
                        { type: 'barcode', options: null },
                        { text: ' ?prefill_Title=Barcode%20Value ' },
                        ' ?prefill_Title=Barcode%20Value ',
                    ],
                    [
                        { type: 'richText', options: null },
                        '**prefill_Title**=Readable',
                        'prefill_Title=Readable',
                    ],
                ]) {
                    const portal = editablePortal();
                    const schema = portal.payload.fieldIdsToSchemas.fld_prefill;
                    schema.fieldType = config.type;
                    schema.airtableField.config = config;
                    portal.payload.formRecord.data.fld_prefill = value;
                    const h = await mount({ portal });
                    await h.click('Create record');
                    assert.deepEqual(
                        h.calls.map((call) => call.operation),
                        ['child']
                    );
                    assert.equal(h.failures.length, 0);
                    const prefill = {
                        toLinkToParent: {
                            reversedFieldIdToPrefill: 'fld_parent',
                            parentFormRecordId: 'rec_user',
                        },
                        prefillQueryForChildExtension: expected,
                    };
                    assert.deepEqual(h.calls[0].input.context, {
                        type: 'modal',
                        linkedTableIdOfLinkedRecordField: 'tbl_children',
                        prefillDataForLinkedRecordsForm: prefill,
                    });
                    assert.deepEqual(h.handoffs[0][1], {
                        type: 'modal',
                        prefillData: prefill,
                    });
                    await h.dispose();
                }
            }
        );

        await check(
            'create/edit canonical plans and only current main-view records can edit',
            async () => {
                let reads = 0;
                const h = await mount({
                    handlers: {
                        list: () => {
                            reads += 1;
                            if (reads === 1)
                                return page([
                                    record('rec_one', 'Main'),
                                    record('rec_nested', 'Initially main'),
                                ]);
                            const next = page([
                                record('rec_current', 'Current'),
                            ]);
                            next.tableIdsToLinkedTableStates.tbl_children.recordIdsToAirtableRecords.rec_one =
                                record('rec_one', 'Cache only');
                            next.tableIdsToLinkedTableStates.tbl_nested = {
                                airtableFields: [],
                                recordIdsToAirtableRecords: {
                                    rec_nested: record(
                                        'rec_nested',
                                        'Nested only'
                                    ),
                                },
                            };
                            return next;
                        },
                    },
                });
                await h.click('Create record');
                assert.equal(
                    h.calls.length,
                    1,
                    'Create may load a Form before a list, without creating a record.'
                );
                const create = h.calls[0].input;
                assert.deepEqual(create.childExtensionAccessData, {
                    parentExtensionAccessToken: 'portal_access_example',
                    fieldIdUsedToAccessExtension: 'fld_children',
                });
                assert.deepEqual(create.childExtensionInfo, {
                    childExtensionId: 'child_example',
                    accessType: { type: 'create' },
                });
                const prefill = {
                    toLinkToParent: {
                        reversedFieldIdToPrefill: 'fld_parent',
                        parentFormRecordId: 'rec_user',
                    },
                    prefillQueryForChildExtension: 'prefill_Title=Example',
                };
                assert.deepEqual(create.context, {
                    type: 'modal',
                    linkedTableIdOfLinkedRecordField: 'tbl_children',
                    prefillDataForLinkedRecordsForm: prefill,
                });
                assert.deepEqual(h.handoffs[0][1], {
                    type: 'modal',
                    prefillData: prefill,
                });
                assert.deepEqual(h.handoffs[0][2], {
                    portalId: 'portal_example',
                    recordId: 'rec_user',
                    portalFieldId: 'fld_children',
                });
                await h.click('Load records');
                const oldChildren = buttons(h.view.node, 'Open Form');
                await h.click('Open Form');
                const edit = h.calls.findLast(
                    (call) => call.operation === 'child'
                ).input;
                assert.deepEqual(edit.childExtensionInfo.accessType, {
                    type: 'edit',
                    childExtensionRecordId: 'rec_one',
                    childExtensionFieldId: null,
                });
                assert.deepEqual(edit.context, {
                    type: 'modal',
                    linkedTableIdOfLinkedRecordField: 'tbl_children',
                    prefillDataForLinkedRecordsForm: null,
                });
                assert.deepEqual(h.handoffs[1][1], {
                    type: 'modal',
                    prefillData: null,
                });
                await h.click('Load records');
                assert.deepEqual(rowIds(h.view.node), ['rec_current']);
                const childCalls = h.calls.filter(
                    (call) => call.operation === 'child'
                ).length;
                const childHandoffs = h.handoffs.length;
                for (const old of oldChildren) {
                    old.click();
                    await h.settle();
                }
                assert.equal(
                    h.calls.filter((call) => call.operation === 'child').length,
                    childCalls
                );
                assert.equal(h.handoffs.length, childHandoffs);
                assert.equal(h.failures.length, 0);
                await h.click('Open Form');
                assert.equal(h.handoffs.length, 3);
                assert.equal(
                    h.handoffs[2][0].payload.formRecord.recordId,
                    'rec_current'
                );
                await h.dispose();
            }
        );

        await check(
            'paged emptiness follows accepted ownership, and failure or retirement blocks stale pages and children',
            async () => {
                for (const cancelled of [false, true]) {
                    const late = deferred();
                    let reads = 0;
                    const h = await mount({
                        handlers: {
                            list: () => {
                                reads += 1;
                                if (reads === 2) return late.promise;
                                return page(
                                    [record('rec_one', 'Accepted')],
                                    'offset_one'
                                );
                            },
                        },
                    });
                    await h.click('Load records');
                    const child = button(h.view.node, 'Open Form');
                    button(h.view.node, 'Next page').click();
                    await waitFor(() => reads === 2);
                    if (cancelled) {
                        h.abort();
                        late.resolve(page([record('rec_late', 'Late')]));
                    } else
                        late.reject(new Error('Synthetic next-page failure.'));
                    await h.settle();
                    assert.deepEqual(rowIds(h.view.node), ['rec_one']);
                    assert.equal(
                        button(h.view.node, 'Next page').disabled,
                        true
                    );
                    assert.equal(
                        button(h.view.node, 'Create record').disabled,
                        true
                    );
                    child.click();
                    await h.settle();
                    assert.equal(
                        h.calls.filter((call) => call.operation === 'child')
                            .length,
                        0
                    );
                    await h.click('Load records');
                    await h.click('Open Form');
                    assert.equal(h.handoffs.length, 1);
                    await h.dispose();
                }
                const lateChild = deferred();
                const h = await mount({
                    handlers: { child: () => lateChild.promise },
                });
                button(h.view.node, 'Create record').click();
                await waitFor(() => h.calls.length === 1);
                h.retire();
                lateChild.resolve(makeForm(h.calls[0].input));
                await h.settle();
                assert.equal(h.handoffs.length, 0);
                assert.equal(
                    button(h.view.node, 'Create record').disabled,
                    true
                );
                await h.dispose();
                await checkTerminalEmptyPages(mount);
                await checkTerminalEmptyOwnership(mount);
                await checkResponsiveReadOnlyGrid(mount);
                await checkResponsiveReadOnlyPhone(mount);
            }
        );

        await check(
            'view/config permissions and returned child identity gate handoff',
            async () => {
                const h = await mount({
                    handlers: { list: () => page([record('rec_one', 'Main')]) },
                });
                await h.click('Load records');
                const oldChild = button(h.view.node, 'Open Form');
                const viewSelect =
                    h.view.node.querySelectorAll('.toolbar select')[1];
                viewSelect.value = 'view_readonly';
                change(h.window, viewSelect);
                await h.click('Load records');
                assert.equal(buttons(h.view.node, 'Open Form').length, 0);
                oldChild.click();
                await h.settle();
                assert.equal(
                    h.calls.filter((call) => call.operation === 'child').length,
                    0
                );
                assert.equal(h.handoffs.length, 0);
                assert.equal(h.failures.length, 0);
                await h.dispose();

                const portal = editablePortal();
                portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig.allowCreatingRecords = false;
                const forbidden = await mount({ portal });
                assert.equal(
                    button(forbidden.view.node, 'Create record').disabled,
                    true
                );
                assert.equal(forbidden.calls.length, 0);
                await forbidden.dispose();

                for (const invalid of ['extension', 'record', 'table']) {
                    const mismatch = await mount({
                        handlers: {
                            list: () => page([record('rec_one', 'Main')]),
                            child: ({ input }) => {
                                const form = makeForm(input);
                                if (invalid === 'extension')
                                    form.extensionId = 'wrong_child';
                                if (invalid === 'record')
                                    form.payload.formRecord.recordId =
                                        'wrong_record';
                                if (invalid === 'table')
                                    form.payload.formRecord.tableId =
                                        'wrong_table';
                                return form;
                            },
                        },
                    });
                    await mismatch.click('Load records');
                    await mismatch.click('Open Form');
                    assert.equal(mismatch.handoffs.length, 0);
                    assert.equal(mismatch.failures.length, 1);
                    assert.match(
                        mismatch.failures[0].message,
                        /does not match this request/
                    );
                    await mismatch.dispose();
                }
            }
        );

        await check(
            'parent refresh rebinds create prefills; a failed refresh blocks child reuse',
            async () => {
                for (const failed of [false, true]) {
                    const h = await mount({
                        handlers: {
                            list: () =>
                                page([record('rec_one', 'Editable', 1)]),
                            grid: ({ input }) => ({
                                record: {
                                    id: input.recordId,
                                    fields: {
                                        [input.recordFieldId]: input.value,
                                    },
                                },
                                auditTrail: null,
                                auditTrails: [],
                            }),
                            parent: () => {
                                if (failed)
                                    throw new Error(
                                        'Synthetic parent refresh failure.'
                                    );
                                return {
                                    id: 'rec_user',
                                    fields: {
                                        fld_prefill: 'prefill_Title=Updated',
                                    },
                                };
                            },
                        },
                    });
                    await h.click('Load records');
                    const oldChild = button(h.view.node, 'Open Form');
                    button(h.view.node, 'Edit cell').click();
                    const control = h.view.node.querySelector(
                        'input[data-field-id="fld_title"]'
                    );
                    assert(control);
                    control.value = 'Saved title';
                    change(h.window, control);
                    submit(h.window, control.closest('form'));
                    await h.settle();
                    assert.equal(
                        h.calls.filter((call) => call.operation === 'grid')
                            .length,
                        1
                    );
                    oldChild.click();
                    await h.settle();
                    assert.equal(
                        h.calls.filter((call) => call.operation === 'child')
                            .length,
                        0
                    );
                    assert.equal(
                        button(h.view.node, 'Create record').disabled,
                        true
                    );
                    await h.click('Load records');
                    if (failed) {
                        assert.equal(
                            h.calls.filter((call) => call.operation === 'list')
                                .length,
                            1
                        );
                        assert.equal(h.failures.length, 1);
                    } else {
                        await h.click('Create record');
                        assert.equal(h.handoffs.length, 1);
                        assert.equal(
                            h.handoffs[0][1].prefillData
                                .prefillQueryForChildExtension,
                            'prefill_Title=Updated'
                        );
                    }
                    await h.dispose();
                }
            }
        );

        await check(
            'readonly attachment preview preserves accepted read/child context without dispatch',
            async () => {
                const result = page(
                    [
                        {
                            id: 'rec_one',
                            fields: {
                                fld_title: [
                                    {
                                        id: 'att_example',
                                        url: 'https://files.example.test/example',
                                        filename: 'example.txt',
                                    },
                                ],
                            },
                        },
                    ],
                    'offset_one'
                );
                result.tableIdsToLinkedTableStates.tbl_children.airtableFields[0] =
                    {
                        id: 'fld_title',
                        name: 'Attachments',
                        config: { type: 'multipleAttachments' },
                    };
                const h = await mount({ handlers: { list: () => result } });
                await h.click('Load records');
                button(h.view.node, 'Edit cell').click();
                const preview = [...h.view.node.querySelectorAll('form')].find(
                    (form) =>
                        form.textContent.includes(
                            'Use the child Form to change attachments.'
                        )
                );
                assert(preview);
                assert.equal(
                    preview.querySelector('input, textarea, select'),
                    null
                );
                assert.equal(buttons(preview, 'Save cell').length, 0);
                const calls = h.calls.length;
                submit(h.window, preview);
                await h.settle();
                assert.equal(
                    h.calls.filter((call) => call.operation === 'grid').length,
                    0
                );
                assert.equal(h.calls.length, calls);
                assert.equal(h.failures.length, 0);
                assert(preview.isConnected);
                assert.equal(button(h.view.node, 'Next page').disabled, false);
                assert.equal(
                    button(h.view.node, 'Create record').disabled,
                    false
                );
                await h.click('Create record');
                assert.equal(h.handoffs.length, 1);
                await h.dispose();
            }
        );

        await check(
            'actual main cancelled/rejected Grid writes preserve drafts and require Portal Reload without replay',
            async () => {
                for (const cancelled of [true, false]) {
                    const portal = editablePortal();
                    const lateGrid = deferred();
                    const calls = [];
                    let gridWrites = 0;
                    let serverPrefill = 'prefill_Title=Example';
                    const fetch = async (input, init) => {
                        const url = new URL(String(input));
                        const route =
                            url.searchParams.get('route') ?? url.pathname;
                        const body = JSON.parse(String(init?.body ?? '{}'));
                        calls.push({ route, body });
                        if (route === 'fetchExtensionForEndUser') {
                            if (body.childExtensionInfo)
                                return new Response(
                                    JSON.stringify(makeForm(body))
                                );
                            const fresh = structuredClone(portal);
                            fresh.payload.formRecord.data.fld_prefill =
                                serverPrefill;
                            return new Response(JSON.stringify(fresh));
                        }
                        if (route === 'fetchRecordsForLinkedTableOnPortal')
                            return new Response(
                                JSON.stringify(
                                    page(
                                        [record('rec_one', 'Current', 1)],
                                        'offset_one'
                                    )
                                )
                            );
                        if (route === '/api/trpc/airtable.updatePortalRecord') {
                            gridWrites += 1;
                            serverPrefill = 'prefill_Title=Committed';
                            if (cancelled) return lateGrid.promise;
                            throw new Error(
                                'Synthetic connection lost after server commit.'
                            );
                        }
                        throw new Error(
                            `Unexpected packed Grid recovery route: ${route}`
                        );
                    };
                    const { window, close } = await environment(fetch);
                    await loadExample('main');
                    const document = window.document;
                    document.getElementById('api-origin').value =
                        'https://sdk.example.test';
                    document.getElementById('share-id').value = 'share_example';
                    submit(window, document.getElementById('connection-form'));
                    await waitFor(
                        () => buttons(document, 'Load records').length === 1
                    );
                    button(document, 'Load records').click();
                    await waitFor(
                        () => buttons(document, 'Edit cell').length > 0
                    );
                    button(document, 'Edit cell').click();
                    const control = document.querySelector(
                        'input[data-field-id="fld_title"]'
                    );
                    assert(control);
                    control.value = 'Saved draft';
                    change(window, control, 'input');
                    const editor = control.closest('form');
                    submit(window, editor);
                    await waitFor(() => gridWrites === 1);
                    if (cancelled) {
                        assert.equal(
                            document.getElementById('screen').inert,
                            true
                        );
                        assert.equal(
                            document.getElementById('cancel').disabled,
                            false
                        );
                        document.getElementById('cancel').click();
                    }
                    await waitFor(
                        () => document.getElementById('screen').inert === false
                    );
                    assert.equal(
                        document.querySelector(
                            'input[data-field-id="fld_title"]'
                        ),
                        control
                    );
                    assert.equal(control.value, 'Saved draft');
                    assert.equal(button(document, 'Next page').disabled, true);
                    assert.equal(
                        button(document, 'Create record').disabled,
                        true
                    );
                    const before = calls.length;
                    button(document, 'Open Form').click();
                    button(document, 'Load records').click();
                    submit(window, editor);
                    await new Promise((resolve) => setImmediate(resolve));
                    assert.equal(
                        calls.length,
                        before,
                        'An uncertain write cannot authorize reads, children, or a repeat Save.'
                    );
                    assert.equal(gridWrites, 1);
                    const visitor = document.getElementById('visitor');
                    visitor.value = 'B';
                    change(window, visitor);
                    visitor.value = 'A';
                    change(window, visitor);
                    assert.equal(
                        document.querySelector(
                            'input[data-field-id="fld_title"]'
                        ),
                        control
                    );
                    assert.equal(control.value, 'Saved draft');
                    assert.equal(
                        button(document, 'Create record').disabled,
                        true
                    );
                    if (cancelled) {
                        lateGrid.resolve(
                            new Response(
                                JSON.stringify({
                                    result: {
                                        data: {
                                            record: {
                                                id: 'rec_one',
                                                fields: {
                                                    fld_title: 'Saved draft',
                                                },
                                            },
                                            auditTrail: null,
                                            auditTrails: [],
                                        },
                                    },
                                })
                            )
                        );
                        await new Promise((resolve) => setImmediate(resolve));
                        assert.equal(
                            calls.length,
                            before,
                            'A late cancelled response cannot refresh or recover the Portal.'
                        );
                        assert.equal(
                            button(document, 'Create record').disabled,
                            true
                        );
                    }
                    document.getElementById('reload').click();
                    await waitFor(
                        () =>
                            document.querySelector(
                                'input[data-field-id="fld_title"]'
                            ) === null &&
                            document.getElementById('screen').inert === false
                    );
                    assert.equal(
                        calls.filter(
                            (call) =>
                                call.route === 'fetchExtensionForEndUser' &&
                                !call.body.childExtensionInfo
                        ).length,
                        2
                    );
                    assert.equal(
                        gridWrites,
                        1,
                        'Reload reads; it never replays the Grid write.'
                    );
                    button(document, 'Create record').click();
                    await waitFor(() => outerFormClose(document) != null);
                    const child = calls.findLast(
                        (call) =>
                            call.route === 'fetchExtensionForEndUser' &&
                            call.body.childExtensionInfo
                    );
                    assert.equal(
                        child.body.context.prefillDataForLinkedRecordsForm
                            .prefillQueryForChildExtension,
                        'prefill_Title=Committed'
                    );
                    assert.equal(
                        calls.filter(
                            (call) =>
                                call.route ===
                                '/api/trpc/airtable.getUserRecord'
                        ).length,
                        0
                    );
                    button(document, 'Disconnect').click();
                    await close();
                }
            }
        );

        await check(
            'actual main uncertain Kanban moves preserve choices and require Portal Reload without replay',
            async () => {
                for (const mode of ['cancel', 'rejected', 'no-login']) {
                    const portal = kanbanPortal();
                    const lateMove = deferred();
                    const calls = [];
                    let moves = 0;
                    let serverPrefill = 'prefill_Title=Example';
                    const fetch = async (input, init) => {
                        const url = new URL(String(input));
                        const route =
                            url.searchParams.get('route') ?? url.pathname;
                        const body = JSON.parse(String(init?.body ?? '{}'));
                        calls.push({ route, body });
                        if (route === 'fetchExtensionForEndUser') {
                            if (body.childExtensionInfo)
                                return new Response(
                                    JSON.stringify(makeForm(body))
                                );
                            const fresh = structuredClone(portal);
                            fresh.payload.formRecord.data.fld_prefill =
                                serverPrefill;
                            return new Response(JSON.stringify(fresh));
                        }
                        if (route === 'fetchRecordsForLinkedTableOnPortal')
                            return new Response(
                                JSON.stringify(kanbanPage('offset_one'))
                            );
                        if (
                            route ===
                            '/api/trpc/airtable.updateRecordKanbanCategory'
                        ) {
                            moves += 1;
                            serverPrefill = 'prefill_Title=Committed';
                            if (mode === 'cancel') return lateMove.promise;
                            if (mode === 'no-login')
                                return new Response(
                                    JSON.stringify({
                                        result: { data: { type: 'no-login' } },
                                    })
                                );
                            throw new Error(
                                'Synthetic move response lost after server commit.'
                            );
                        }
                        throw new Error(
                            `Unexpected packed Kanban recovery route: ${route}`
                        );
                    };
                    const { window, close } = await environment(fetch);
                    await loadExample('main');
                    const document = window.document;
                    document.getElementById('api-origin').value =
                        'https://sdk.example.test';
                    document.getElementById('share-id').value = 'share_example';
                    submit(window, document.getElementById('connection-form'));
                    await waitFor(
                        () => buttons(document, 'Load records').length === 1
                    );
                    assert.equal(moves, 0);
                    button(document, 'Load records').click();
                    await waitFor(
                        () => buttons(document, 'Move category').length === 1
                    );
                    const category = document.querySelector(
                        'select[aria-label="Category for rec_one"]'
                    );
                    assert(category);
                    category.value = 'Done';
                    change(window, category);
                    assert.equal(
                        moves,
                        0,
                        'Choosing a category is only a local draft.'
                    );
                    button(document, 'Move category').click();
                    await waitFor(() => moves === 1);
                    if (mode === 'cancel') {
                        assert.equal(
                            document.getElementById('screen').inert,
                            true
                        );
                        assert.equal(
                            document.getElementById('cancel').disabled,
                            false
                        );
                        document.getElementById('cancel').click();
                    }
                    await waitFor(
                        () => document.getElementById('screen').inert === false
                    );
                    assert.equal(
                        document.querySelector(
                            'select[aria-label="Category for rec_one"]'
                        ),
                        category
                    );
                    assert.equal(category.value, 'Done');
                    assert.equal(button(document, 'Next page').disabled, true);
                    assert.equal(
                        button(document, 'Create record').disabled,
                        true
                    );
                    const before = calls.length;
                    button(document, 'Move category').click();
                    button(document, 'Open Form').click();
                    button(document, 'Load records').click();
                    await new Promise((resolve) => setImmediate(resolve));
                    assert.equal(
                        calls.length,
                        before,
                        'An uncertain move cannot dispatch a second Move, child, or collection read.'
                    );
                    assert.equal(moves, 1);
                    const visitor = document.getElementById('visitor');
                    visitor.value = 'B';
                    change(window, visitor);
                    visitor.value = 'A';
                    change(window, visitor);
                    assert.equal(
                        document.querySelector(
                            'select[aria-label="Category for rec_one"]'
                        ),
                        category
                    );
                    assert.equal(category.value, 'Done');
                    button(document, 'Move category').click();
                    await new Promise((resolve) => setImmediate(resolve));
                    assert.equal(
                        calls.length,
                        before,
                        'Visitor switches cannot lift uncertain-write recovery.'
                    );
                    if (mode === 'cancel') {
                        lateMove.resolve(
                            new Response(
                                JSON.stringify({
                                    result: {
                                        data: {
                                            type: 'logged-in',
                                            loggedInUserRecord: {
                                                id: 'rec_user',
                                                fields: {
                                                    fld_prefill: serverPrefill,
                                                },
                                            },
                                        },
                                    },
                                })
                            )
                        );
                        await new Promise((resolve) => setImmediate(resolve));
                        assert.equal(calls.length, before);
                        assert.equal(
                            button(document, 'Create record').disabled,
                            true
                        );
                    }
                    document.getElementById('reload').click();
                    await waitFor(
                        () =>
                            document.querySelector(
                                'select[aria-label="Category for rec_one"]'
                            ) === null &&
                            document.getElementById('screen').inert === false
                    );
                    assert.equal(
                        calls.filter(
                            (call) =>
                                call.route === 'fetchExtensionForEndUser' &&
                                !call.body.childExtensionInfo
                        ).length,
                        2
                    );
                    assert.equal(
                        moves,
                        1,
                        'Reload never replays a category move.'
                    );
                    button(document, 'Create record').click();
                    await waitFor(() => outerFormClose(document) != null);
                    const child = calls.findLast(
                        (call) =>
                            call.route === 'fetchExtensionForEndUser' &&
                            call.body.childExtensionInfo
                    );
                    assert.equal(
                        child.body.context.prefillDataForLinkedRecordsForm
                            .prefillQueryForChildExtension,
                        'prefill_Title=Committed'
                    );
                    assert.equal(
                        calls.filter(
                            (call) =>
                                call.route ===
                                '/api/trpc/airtable.getUserRecord'
                        ).length,
                        0
                    );
                    button(document, 'Disconnect').click();
                    await close();
                }
            }
        );

        await check(
            'actual main accepted Kanban moves retain cached choices and refresh child prefills without automatic reads',
            async () => {
                const portal = kanbanPortal();
                const calls = [];
                const fetch = async (input, init) => {
                    const url = new URL(String(input));
                    const route = url.searchParams.get('route') ?? url.pathname;
                    const body = JSON.parse(String(init?.body ?? '{}'));
                    calls.push({ route, body });
                    if (route === 'fetchExtensionForEndUser')
                        return new Response(
                            JSON.stringify(
                                body.childExtensionInfo
                                    ? makeForm(body)
                                    : portal
                            )
                        );
                    if (route === 'fetchRecordsForLinkedTableOnPortal')
                        return new Response(
                            JSON.stringify(kanbanPage('offset_one'))
                        );
                    if (
                        route ===
                        '/api/trpc/airtable.updateRecordKanbanCategory'
                    )
                        return new Response(
                            JSON.stringify({
                                result: {
                                    data: {
                                        type: 'logged-in',
                                        loggedInUserRecord: {
                                            id: 'rec_user',
                                            fields: {
                                                fld_prefill:
                                                    'prefill_Title=Updated',
                                            },
                                        },
                                    },
                                },
                            })
                        );
                    throw new Error(
                        `Unexpected accepted Kanban route: ${route}`
                    );
                };
                const { window, close } = await environment(fetch);
                await loadExample('main');
                const document = window.document;
                document.getElementById('api-origin').value =
                    'https://sdk.example.test';
                document.getElementById('share-id').value = 'share_example';
                submit(window, document.getElementById('connection-form'));
                await waitFor(
                    () => buttons(document, 'Load records').length === 1
                );
                button(document, 'Load records').click();
                await waitFor(
                    () => buttons(document, 'Move category').length === 1
                );
                const category = document.querySelector(
                    'select[aria-label="Category for rec_one"]'
                );
                category.value = 'Done';
                change(window, category);
                const before = calls.length;
                const visitor = document.getElementById('visitor');
                visitor.value = 'B';
                change(window, visitor);
                visitor.value = 'A';
                change(window, visitor);
                assert.equal(
                    document.querySelector(
                        'select[aria-label="Category for rec_one"]'
                    ),
                    category
                );
                assert.equal(category.value, 'Done');
                assert.equal(
                    calls.length,
                    before,
                    'Cached category choices never write during visitor switches.'
                );
                button(document, 'Move category').click();
                await waitFor(
                    () =>
                        rowIds(document).length === 0 &&
                        document.getElementById('screen').inert === false
                );
                const move = calls.find(
                    (call) =>
                        call.route ===
                        '/api/trpc/airtable.updateRecordKanbanCategory'
                );
                assert(move);
                assert.deepEqual(move.body, {
                    extensionAccessToken: 'portal_access_example',
                    portalFieldId: 'fld_children',
                    recordId: 'rec_one',
                    categoryFieldValue: 'Done',
                    selectedCustomViewId: 'view_example',
                });
                assert.equal(
                    calls.filter(
                        (call) =>
                            call.route === 'fetchRecordsForLinkedTableOnPortal'
                    ).length,
                    1
                );
                assert.equal(button(document, 'Next page').disabled, true);
                assert.equal(button(document, 'Create record').disabled, false);
                const opener = button(document, 'Create record');
                opener.click();
                await waitFor(
                    () =>
                        outerFormClose(document) != null &&
                        document.getElementById('screen').inert === false
                );
                const child = calls.findLast(
                    (call) =>
                        call.route === 'fetchExtensionForEndUser' &&
                        call.body.childExtensionInfo
                );
                assert.equal(
                    child.body.context.prefillDataForLinkedRecordsForm
                        .prefillQueryForChildExtension,
                    'prefill_Title=Updated'
                );
                assert.equal(
                    calls.filter(
                        (call) =>
                            call.route === 'fetchExtensionForEndUser' &&
                            !call.body.childExtensionInfo
                    ).length,
                    1
                );
                const beforeClose = calls.length;
                closeOuterForm(document);
                assert.equal(document.querySelector('dialog[open]'), null);
                assert.equal(document.activeElement, opener);
                assert.equal(calls.length, beforeClose);
                button(document, 'Load records').click();
                await waitFor(
                    () => buttons(document, 'Move category').length === 1
                );
                assert.equal(
                    calls.filter(
                        (call) =>
                            call.route === 'fetchRecordsForLinkedTableOnPortal'
                    ).length,
                    2
                );
                assert.equal(
                    calls.filter(
                        (call) =>
                            call.route ===
                            '/api/trpc/airtable.updateRecordKanbanCategory'
                    ).length,
                    1
                );
                button(document, 'Disconnect').click();
                await close();
            }
        );

        await check(
            'actual main A→B→A discards delayed reads/children and preserves accepted Form drafts',
            async () => {
                const portal = editablePortal();
                const lateRead = deferred();
                const lateChild = deferred();
                const lists = [];
                const children = [];
                let writes = 0;
                const fetch = async (input, init) => {
                    const route = new URL(String(input)).searchParams.get(
                        'route'
                    );
                    const body = JSON.parse(String(init?.body ?? '{}'));
                    if (
                        route === 'fetchExtensionForEndUser' &&
                        !body.childExtensionInfo
                    )
                        return new Response(JSON.stringify(portal));
                    if (route === 'fetchRecordsForLinkedTableOnPortal') {
                        lists.push(body);
                        const result =
                            lists.length === 1
                                ? await lateRead.promise
                                : page(
                                      [record('rec_one', 'Current')],
                                      'offset_one'
                                  );
                        return new Response(JSON.stringify(result));
                    }
                    if (
                        route === 'fetchExtensionForEndUser' &&
                        body.childExtensionInfo
                    ) {
                        children.push(body);
                        const result =
                            children.length === 1
                                ? await lateChild.promise
                                : makeForm(body);
                        return new Response(JSON.stringify(result));
                    }
                    writes += 1;
                    throw new Error(`Unexpected packed main route: ${route}`);
                };
                const { window, close } = await environment(fetch);
                await loadExample('main');
                const document = window.document;
                document.getElementById('api-origin').value =
                    'https://sdk.example.test';
                document.getElementById('share-id').value = 'share_example';
                submit(window, document.getElementById('connection-form'));
                await waitFor(
                    () => buttons(document, 'Load records').length === 1
                );
                const visitor = document.getElementById('visitor');
                const aba = () => {
                    visitor.value = 'B';
                    change(window, visitor);
                    visitor.value = 'A';
                    change(window, visitor);
                };
                button(document, 'Load records').click();
                await waitFor(() => lists.length === 1);
                aba();
                lateRead.resolve(
                    page([record('rec_stale', 'Stale')], 'stale_offset')
                );
                await new Promise((resolve) => setImmediate(resolve));
                assert.deepEqual(rowIds(document), []);
                assert.equal(button(document, 'Next page').disabled, true);
                button(document, 'Load records').click();
                await waitFor(() => rowIds(document).includes('rec_one'));
                button(document, 'Open Form').click();
                await waitFor(() => children.length === 1);
                aba();
                lateChild.resolve(makeForm(children[0]));
                await new Promise((resolve) => setImmediate(resolve));
                assert(
                    outerFormClose(document) == null,
                    'No outer Form panel should be mounted.'
                );
                assert.equal(buttons(document, 'Back to Portal').length, 0);
                assert.equal(button(document, 'Create record').disabled, true);
                button(document, 'Load records').click();
                await waitFor(
                    () => button(document, 'Create record').disabled === false
                );
                button(document, 'Open Form').click();
                await waitFor(() => outerFormClose(document) != null);
                const title = document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                assert(title);
                title.value = 'Accepted draft';
                change(window, title);
                aba();
                assert.equal(
                    document.querySelector('input[data-field-id="fld_title"]')
                        .value,
                    'Accepted draft'
                );
                assert.equal(children.length, 2);
                assert.equal(
                    writes,
                    0,
                    'No transition or read may submit a write.'
                );
                button(document, 'Disconnect').click();
                await close();
            }
        );
        await check(
            'actual main ordinary row Edit keeps its exact opener and draft through Close',
            async () => {
                const h = await recoveryMain();
                const { document, window } = h;
                h.latest(
                    page([
                        record('rec_sibling', 'Sibling row'),
                        record('rec_selected', 'Selected row'),
                    ])
                );
                button(document, 'Load records').click();
                const screen = document.getElementById('screen');
                let submits = 0;
                screen.addEventListener('submit', () => submits++);
                const idle = () => !screen.inert;
                await waitFor(
                    () => rowIds(document).includes('rec_selected') && idle()
                );
                const opener = button(
                    document.querySelector('[data-record-id="rec_selected"]'),
                    'Open Form'
                );
                const open = async () => {
                    opener.click();
                    await waitFor(
                        () => outerFormClose(document) != null && idle()
                    );
                };
                const titleInput = () =>
                    document.querySelector('input[data-field-id="fld_title"]');
                const childLoads = () =>
                    h.calls.flatMap(({ route, body }) =>
                        route === 'fetchExtensionForEndUser' &&
                        body.childExtensionInfo
                            ? [body.childExtensionInfo.accessType]
                            : []
                    );
                await open();
                assert.equal(childLoads().length, 1);
                closeOuterForm(document);
                assert(document.querySelector('dialog[open]') == null);
                assert(
                    document.activeElement === opener,
                    'Clean Close must restore exact row focus.'
                );
                assert.equal(childLoads().length, 1);

                await open();
                const input = titleInput();
                const form = input.closest('form');
                const close = outerFormClose(document);
                const panel = close.closest('[data-outer-form-panel]');
                const draft = 'Private synthetic row draft';
                input.value = draft;
                change(window, input, 'input');
                closeOuterForm(document);
                await waitFor(
                    () => document.querySelector('dialog[open]') != null
                );
                const prompt = document.querySelector('dialog[open]');
                assert.match(prompt.textContent, /Close Edit form\?/);
                button(prompt, 'Keep editing').click();
                await new Promise((resolve) => setImmediate(resolve));
                assert(
                    panel.isConnected &&
                        panel.contains(form) &&
                        outerFormClose(document) === close &&
                        titleInput() === input &&
                        input.closest('form') === form,
                    'Cancel must retain the exact panel, Form, and Title.'
                );
                assert.equal(input.value, draft);
                assert(
                    document.activeElement === close,
                    'Cancel must focus the existing Close.'
                );
                assert.equal(childLoads().length, 2);
                await confirmEditClose(document);
                assert(
                    document.activeElement === opener,
                    'Confirmed Close must restore exact row focus.'
                );
                assert.equal(childLoads().length, 2);
                assert.deepEqual(rowIds(document), [
                    'rec_sibling',
                    'rec_selected',
                ]);

                await open();
                assert.equal(titleInput().value, draft);
                assert.deepEqual(
                    childLoads(),
                    Array(3).fill({
                        type: 'edit',
                        childExtensionRecordId: 'rec_selected',
                        childExtensionFieldId: null,
                    })
                );
                assert.deepEqual(
                    h.calls.map(({ route }) => route),
                    [
                        'fetchExtensionForEndUser',
                        'fetchRecordsForLinkedTableOnPortal',
                        ...Array(3).fill('fetchExtensionForEndUser'),
                    ]
                );
                assert.equal(submits, 0);
                await h.close();
            }
        );
        for (const lateInput of [false, true]) {
            await check(
                lateInput
                    ? 'actual main outer Create rejects confirmation after a late invalid Quantity'
                    : 'actual main outer Create retains an invalid raw Quantity on Close',
                async () => {
                    const h = await recoveryMain();
                    const { document, window } = h;
                    const dialog = () => document.querySelector('dialog[open]');
                    const quantityInput = () =>
                        document.querySelector(
                            'input[data-field-id="fld_quantity"]'
                        );
                    const openCreate = async () => {
                        button(document, 'Create record').click();
                        await waitFor(
                            () =>
                                outerFormClose(document) != null &&
                                document.getElementById('screen').inert ===
                                    false
                        );
                    };
                    const childReads = () =>
                        h.calls.filter(
                            ({ route, body }) =>
                                route === 'fetchExtensionForEndUser' &&
                                body.childExtensionInfo
                        ).length;
                    await openCreate();
                    const quantity = quantityInput();
                    assert.equal(quantity.value, '2');
                    const card = quantity.closest('form');
                    let formSubmits = 0;
                    card.addEventListener('submit', () => formSubmits++);
                    if (lateInput) {
                        const title = card.querySelector(
                            'input[data-field-id="fld_title"]'
                        );
                        title.value = 'Locally edited title';
                        change(window, title, 'input');
                        closeOuterForm(document);
                        await waitFor(() => dialog() != null);
                    }
                    quantity.value = '2x';
                    change(window, quantity, 'input');
                    assert.equal(quantity.getAttribute('aria-invalid'), 'true');
                    if (lateInput) button(dialog(), 'Confirm close').click();
                    else closeOuterForm(document);
                    await new Promise((resolve) => setImmediate(resolve));
                    assert.equal(dialog(), null);
                    assert(
                        quantityInput() === quantity &&
                            quantity.closest('form') === card,
                        'Invalid input must keep its exact field and Form mounted.'
                    );
                    assert.equal(quantity.value, '2x');
                    assert(
                        document.activeElement === quantity,
                        'Refused Close must focus the exact invalid field.'
                    );
                    assert.equal(
                        document.getElementById('status').textContent,
                        'Correct the highlighted value before closing the Create form.'
                    );
                    assert.equal(childReads(), 1);
                    quantity.value = '3';
                    change(window, quantity, 'input');
                    closeOuterForm(document);
                    await waitFor(() => dialog() != null);
                    button(dialog(), 'Confirm close').click();
                    await waitFor(
                        () => buttons(document, 'Create record').length === 1
                    );
                    assert.equal(childReads(), 1);
                    await openCreate();
                    assert.equal(quantityInput().value, '3');
                    assert.equal(childReads(), 2);
                    assert.equal(formSubmits, 0);
                    assert.deepEqual(
                        h.calls.map(({ route }) => route),
                        Array(3).fill('fetchExtensionForEndUser')
                    );
                    await h.close();
                }
            );
        }
        await check(
            'actual main unknown create survives criteria, owner changes, logout, Reload and new clients without candidate inference',
            async () => {
                const h = await recoveryMain();
                const { document, window } = h;
                await h.unknownCreate();
                closeOuterForm(document);
                const unknown = () =>
                    assert.match(
                        document.getElementById('screen').textContent,
                        /Earlier outcome not confirmed/
                    );
                unknown();
                button(document, 'Check latest requests').click();
                await waitFor(() =>
                    rowIds(document).includes('rec_same_title')
                );
                unknown();
                assert.equal(h.count('saveForm'), 1);
                assert.equal(
                    buttons(document, 'Inspect earlier request').length,
                    1
                );
                assert.match(
                    document.getElementById('screen').textContent,
                    /more available/i
                );
                assert.doesNotMatch(
                    document.getElementById('status').textContent,
                    /Saved record/
                );
                const view = document.querySelectorAll('.toolbar select')[1];
                assert(view);
                view.value = 'view_other';
                change(window, view);
                unknown();
                h.latest(page([]));
                button(document, 'Check latest requests').click();
                await waitFor(
                    () =>
                        h.count('fetchRecordsForLinkedTableOnPortal') === 2 &&
                        document.getElementById('screen').inert === false
                );
                unknown();
                assert.deepEqual(rowIds(document), []);
                assert.equal(button(document, 'Next page').disabled, true);
                assert.equal(
                    h.calls.findLast(
                        (call) =>
                            call.route === 'fetchRecordsForLinkedTableOnPortal'
                    ).body.selectedCustomViewId,
                    'view_other'
                );
                h.aba();
                unknown();
                const visitor = document.getElementById('visitor');
                visitor.value = 'B';
                change(window, visitor);
                h.owner('rec_other');
                document.getElementById('reload').click();
                await waitFor(
                    () =>
                        buttons(document, 'Load records').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                assert.doesNotMatch(
                    document.getElementById('screen').textContent,
                    /Earlier outcome not confirmed/
                );
                visitor.value = 'A';
                change(window, visitor);
                h.owner('rec_user');
                unknown();
                document.getElementById('logout').click();
                document.getElementById('reload').click();
                await waitFor(
                    () =>
                        buttons(document, 'Load records').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                unknown();
                await h.connect();
                unknown();
                assert.equal(
                    h.count('saveForm'),
                    1,
                    'Session, view and client transitions cannot replay the old create.'
                );
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main separate-request warning cancels without writes and accepted fresh blank drops old draft, files and uploaded references',
            async () => {
                const h = await recoveryMain({ attachments: true });
                const { document, window } = h;
                const oldForm = await h.unknownCreate();
                const oldAttemptId = document
                    .getElementById('screen')
                    .textContent.match(/attempt-\d+/)?.[0];
                assert(oldAttemptId);
                const save = h.calls.find((call) => call.route === 'saveForm');
                assert.match(JSON.stringify(save.body), /Same title/);
                assert.match(JSON.stringify(save.body), /old-upload/);
                closeOuterForm(document);
                const childrenBefore = h.calls.filter(
                    (call) =>
                        call.route === 'fetchExtensionForEndUser' &&
                        call.body.childExtensionInfo
                ).length;
                button(document, 'Create record').click();
                await waitFor(() => document.querySelector('dialog') != null);
                assert.match(
                    document.querySelector('dialog').textContent,
                    /duplicate/i
                );
                button(document.querySelector('dialog'), 'Cancel').click();
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(h.count('saveForm'), 1);
                assert.equal(
                    h.calls.filter(
                        (call) =>
                            call.route === 'fetchExtensionForEndUser' &&
                            call.body.childExtensionInfo
                    ).length,
                    childrenBefore
                );
                button(document, 'Create record').click();
                await waitFor(() => document.querySelector('dialog') != null);
                const start = button(
                    document.querySelector('dialog'),
                    'Start separate request'
                );
                start.click();
                start.click();
                await waitFor(
                    () => buttons(document, 'Back to Portal').length === 1
                );
                assert.equal(
                    h.calls.filter(
                        (call) =>
                            call.route === 'fetchExtensionForEndUser' &&
                            call.body.childExtensionInfo
                    ).length,
                    childrenBefore + 1,
                    'Double activation starts one fresh child load.'
                );
                assert.equal(
                    document.querySelector('input[data-field-id="fld_title"]')
                        .value,
                    'Initial child'
                );
                assert.doesNotMatch(
                    document.querySelector(
                        '[data-form-attachment-field-id="fld_files"]'
                    ).textContent,
                    /old-upload|old\.txt/
                );
                assert.equal(
                    document.querySelector('input[type="file"]').files.length,
                    0
                );
                assert.equal(button(document, 'Save').disabled, false);
                const newAttemptId = document
                    .getElementById('screen')
                    .textContent.match(/New local attempt: (attempt-\d+)/)?.[1];
                assert(newAttemptId);
                assert.notEqual(
                    newAttemptId,
                    oldAttemptId,
                    'A separate request has a distinct local intent ID.'
                );
                assert.equal(
                    h.count('saveForm'),
                    1,
                    'Acknowledging a new request does not autosave it.'
                );
                assert.equal(
                    h.count(
                        '/api/trpc/publicExtensions.createPublicUploadLink'
                    ),
                    1
                );
                assert.equal(h.count('synthetic-put'), 1);
                submit(window, oldForm);
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(
                    h.count('saveForm'),
                    1,
                    'A detached old form cannot replay its save.'
                );
                assert.equal(h.count('synthetic-put'), 1);
                button(document, 'Back to Portal').click();
                assert.match(
                    document.getElementById('screen').textContent,
                    /Earlier outcome not confirmed/
                );
                assert(
                    document
                        .getElementById('screen')
                        .textContent.includes(oldAttemptId),
                    'The original unknown attempt remains in the journal.'
                );
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main expired recovery candidates cannot open an editor and manual association leaves the original outcome unknown',
            async () => {
                const delayedEdit = deferred();
                const h = await recoveryMain({ delayedEdit, deletable: true });
                const { document, window } = h;
                await h.unknownCreate();
                closeOuterForm(document);
                button(document, 'Check latest requests').click();
                await waitFor(
                    () =>
                        buttons(document, 'Inspect earlier request').length ===
                        1
                );
                button(document, 'Inspect earlier request').click();
                await waitFor(() =>
                    h.calls.some(
                        (call) =>
                            call.body?.childExtensionInfo?.accessType?.type ===
                            'edit'
                    )
                );
                h.aba();
                delayedEdit.resolve();
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(
                    buttons(document, 'Back to Portal').length,
                    0,
                    'A child response from an expired collection cannot become an editor.'
                );
                assert.equal(h.count('saveForm'), 1);
                button(document, 'Check latest requests').click();
                await waitFor(
                    () =>
                        buttons(document, 'Inspect earlier request').length ===
                            1 &&
                        document.getElementById('screen').inert === false
                );
                button(document, 'Inspect earlier request').click();
                await waitFor(
                    () => buttons(document, 'Use this request').length === 1
                );
                assert.equal(button(document, 'Save').disabled, true);
                const candidateDelete = button(document, 'Delete this record');
                assert.equal(candidateDelete.disabled, true);
                candidateDelete.dispatchEvent(new window.Event('click'));
                button(document, 'Load comments').dispatchEvent(
                    new window.Event('click')
                );
                const candidateComment = document.querySelector(
                    'textarea[placeholder="Write a comment"]'
                );
                candidateComment.value = 'Unacknowledged candidate comment';
                button(document, 'Add comment').dispatchEvent(
                    new window.Event('click')
                );
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(document.querySelector('dialog'), null);
                assert.equal(h.count('/api/trpc/airtable.deleteRecord'), 0);
                assert.equal(
                    h.count('/api/trpc/airtable.getAirtableCommentsForRecord'),
                    0
                );
                assert.equal(
                    h.count('/api/trpc/airtable.addAirtableCommentForRecord'),
                    0
                );
                button(document, 'Use this request').click();
                await waitFor(() => document.querySelector('dialog') != null);
                button(
                    document.querySelector('dialog'),
                    'Use this request'
                ).click();
                await waitFor(
                    () => button(document, 'Save').disabled === false
                );
                assert.doesNotMatch(
                    document.getElementById('status').textContent,
                    /Saved record/
                );
                assert.equal(
                    h.count('saveForm'),
                    1,
                    'Choosing an existing request is not a save or proof of the original create.'
                );
                button(document, 'Back to Portal').click();
                assert.match(
                    document.getElementById('screen').textContent,
                    /Earlier outcome not confirmed/
                );
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main ordinary reopen of an uncertain edit inspects fresh server values and cannot silently replay the retained dirty draft',
            async () => {
                const h = await recoveryMain();
                const { document, window } = h;
                button(document, 'Load records').click();
                await waitFor(() =>
                    rowIds(document).includes('rec_same_title')
                );
                button(document, 'Open Form').click();
                await waitFor(() => outerFormClose(document) != null);
                const oldTitle = document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                oldTitle.value = 'Retained dirty edit';
                change(window, oldTitle, 'input');
                const oldForm = oldTitle.closest('form');
                submit(window, oldForm);
                await waitFor(
                    () =>
                        h.count('saveForm') === 1 &&
                        document.getElementById('screen').inert === false
                );
                assert.equal(button(document, 'Save').disabled, true);
                assert.equal(
                    h.calls.find((call) => call.route === 'saveForm').body
                        .formRecord.data.fld_title,
                    'Retained dirty edit'
                );
                // An independent server change must not be mistaken for the failed local draft.
                h.childTitle('Fresh server title after uncertain edit');
                h.latest(
                    page([
                        record(
                            'rec_same_title',
                            'Fresh server title after uncertain edit'
                        ),
                    ])
                );
                closeOuterForm(document);
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        buttons(document, 'Open Form').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                // Deliberately use the ordinary path rather than Inspect earlier request.
                button(document, 'Open Form').click();
                await waitFor(
                    () => buttons(document, 'Use this request').length === 1
                );
                assert(
                    outerFormClose(document) == null,
                    'No outer Form panel should be mounted.'
                );
                assert.equal(buttons(document, 'Back to Portal').length, 1);
                assert.equal(button(document, 'Save').disabled, true);
                assert.equal(
                    h.count('saveForm'),
                    1,
                    'A fresh read must never save automatically.'
                );
                const inspectedTitle = document.querySelector(
                    'input[data-field-id="fld_title"]'
                ).value;
                assertReference(document, 'Retained dirty edit');
                button(document, 'Use this request').click();
                await waitFor(() => document.querySelector('dialog') != null);
                button(
                    document.querySelector('dialog'),
                    'Use this request'
                ).click();
                await waitFor(
                    () => button(document, 'Save').disabled === false
                );
                assert.equal(
                    h.count('saveForm'),
                    1,
                    'Acknowledgment is not a retry or save.'
                );
                const acceptedTitle = document.querySelector(
                    'input[data-field-id="fld_title"]'
                ).value;
                assertReference(document, 'Retained dirty edit');
                submit(window, button(document, 'Save').closest('form'));
                await waitFor(
                    () =>
                        h.count('saveForm') === 2 &&
                        document.getElementById('screen').inert === false
                );
                const saves = h.calls.filter(
                    (call) => call.route === 'saveForm'
                );
                // Exercise the whole unsafe path before asserting, so the failure receipt
                // proves both misleading inspection and the resulting silent replay.
                assert.deepEqual(
                    {
                        inspectedTitle,
                        acceptedTitle,
                        submittedTitle: saves[1].body.formRecord.data.fld_title,
                    },
                    {
                        inspectedTitle:
                            'Fresh server title after uncertain edit',
                        acceptedTitle:
                            'Fresh server title after uncertain edit',
                        submittedTitle:
                            'Fresh server title after uncertain edit',
                    },
                    'Fresh inspection/acknowledgment must not unlock the old dirty values as a new edit.'
                );
                assert.equal(
                    saves[1].body.formRecord.recordId,
                    'rec_same_title'
                );
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main ordinary reopen after uncertain edit upload uses fresh server values and retains only a generic attachment notice without replay',
            async () => {
                const h = await recoveryMain({
                    attachments: true,
                    failedUpload: true,
                });
                const { document, window } = h;
                button(document, 'Load records').click();
                await waitFor(() =>
                    rowIds(document).includes('rec_same_title')
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () => buttons(document, 'Upload selected file').length === 1
                );
                const oldTitle = document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                oldTitle.value = 'Retained dirty edit before upload';
                change(window, oldTitle, 'input');
                const oldFile = document.querySelector('input[type="file"]');
                Object.defineProperty(oldFile, 'files', {
                    configurable: true,
                    value: [
                        new File(
                            ['Synthetic uncertain upload bytes'],
                            'uncertain-upload.txt',
                            { type: 'text/plain' }
                        ),
                    ],
                });
                const oldUpload = button(document, 'Upload selected file');
                oldUpload.click();
                const signRoute =
                    '/api/trpc/publicExtensions.createPublicUploadLink';
                await waitFor(
                    () =>
                        h.count(signRoute) === 1 &&
                        document.getElementById('screen').inert === false
                );
                assert.equal(button(document, 'Save').disabled, true);
                assert.equal(
                    h.count('synthetic-put'),
                    0,
                    'The synthetic signing response is lost before any PUT.'
                );
                assert.equal(h.count('saveForm'), 0);
                h.childTitle('Fresh server title after uncertain upload');
                h.latest(
                    page([
                        record(
                            'rec_same_title',
                            'Fresh server title after uncertain upload'
                        ),
                    ])
                );
                closeOuterForm(document);
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        buttons(document, 'Open Form').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () => buttons(document, 'Use this request').length === 1
                );
                assert(
                    outerFormClose(document) == null,
                    'No outer Form panel should be mounted.'
                );
                assert.equal(buttons(document, 'Back to Portal').length, 1);
                assert.equal(
                    document.querySelector('input[data-field-id="fld_title"]')
                        .value,
                    'Fresh server title after uncertain upload'
                );
                assertReference(document, 'Retained dirty edit before upload');
                const reference = assertReference(
                    document,
                    'Attachment details are not retained.'
                );
                assert.doesNotMatch(
                    reference.textContent,
                    /Synthetic uncertain upload bytes|uncertain-upload\.txt|https:\/\//,
                    'Attachment recovery retains a generic notice without filenames, bytes or transport capabilities.'
                );
                assert.equal(
                    document.querySelector('input[type="file"]').files.length,
                    0
                );
                assert.doesNotMatch(
                    document.querySelector(
                        '[data-form-attachment-field-id="fld_files"]'
                    ).textContent,
                    /uncertain-upload/
                );
                button(document, 'Use this request').click();
                await waitFor(() => document.querySelector('dialog') != null);
                button(
                    document.querySelector('dialog'),
                    'Use this request'
                ).click();
                await waitFor(
                    () => button(document, 'Save').disabled === false
                );
                assert.equal(
                    document.querySelector('input[data-field-id="fld_title"]')
                        .value,
                    'Fresh server title after uncertain upload'
                );
                assertReference(document, 'Retained dirty edit before upload');
                assertReference(
                    document,
                    'Attachment details are not retained.'
                );
                // Neither a retained old upload action nor a fresh empty picker may replay the file.
                oldUpload.dispatchEvent(new window.Event('click'));
                button(document, 'Upload selected file').click();
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(h.count(signRoute), 1);
                assert.equal(h.count('synthetic-put'), 0);
                assert.equal(h.count('saveForm'), 0);
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main obscured dirty Form input stays masked and never becomes plaintext recovery reference text',
            async () => {
                const h = await recoveryMain({ obscurePassword: true });
                const { document, window } = h;
                button(document, 'Load records').click();
                await waitFor(() =>
                    rowIds(document).includes('rec_same_title')
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () =>
                        document.querySelector(
                            'input[data-field-id="fld_password"]'
                        ) != null
                );
                const title = document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                title.value = 'Safe ordinary input reference';
                change(window, title, 'input');
                const password = document.querySelector(
                    'input[data-field-id="fld_password"]'
                );
                const secret = 'SYNTHETIC-PRIVATE-INPUT-DO-NOT-DISPLAY';
                assert.equal(
                    password.type,
                    'password',
                    'The exact published obscurePassword descriptor masks the native input.'
                );
                password.value = secret;
                change(window, password, 'input');
                assert.equal(password.type, 'password');
                assert.equal(
                    password.value,
                    secret,
                    'Masking preserves the native Form input value before dispatch.'
                );
                submit(window, password.closest('form'));
                await waitFor(
                    () =>
                        h.count('saveForm') === 1 &&
                        document.getElementById('screen').inert === false
                );
                assert.equal(
                    h.calls.find((call) => call.route === 'saveForm').body
                        .formRecord.data.fld_password,
                    secret,
                    'The synthetic save uses the native value; this test is about recovery presentation.'
                );
                const reference = assertReference(
                    document,
                    'Safe ordinary input reference'
                );
                assert.equal(password.type, 'password');
                assert.equal(password.value, secret);
                assert.equal(
                    reference.textContent.includes(secret),
                    false,
                    'An obscured dirty field must not be rendered in plaintext in the recovery reference.'
                );
                assert.equal(
                    document
                        .getElementById('screen')
                        .textContent.includes(secret),
                    false
                );
                h.childTitle('Fresh server title for obscured input');
                h.latest(
                    page([
                        record(
                            'rec_same_title',
                            'Fresh server title for obscured input'
                        ),
                    ])
                );
                closeOuterForm(document);
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        buttons(document, 'Open Form').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () => buttons(document, 'Use this request').length === 1
                );
                assert(
                    outerFormClose(document) == null,
                    'No outer Form panel should be mounted.'
                );
                assert.equal(buttons(document, 'Back to Portal').length, 1);
                assert.equal(
                    document.querySelector(
                        'input[data-field-id="fld_password"]'
                    ).type,
                    'password'
                );
                assert.equal(
                    document.querySelector(
                        'input[data-field-id="fld_password"]'
                    ).value,
                    ''
                );
                assert.equal(
                    assertReference(
                        document,
                        'Safe ordinary input reference'
                    ).textContent.includes(secret),
                    false
                );
                assert.equal(h.count('saveForm'), 1);
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main previously uploaded noneditable attachments retain a generic notice after uncertain save and fresh inspection without replay',
            async () => {
                const h = await recoveryMain({ attachments: true });
                const { document, window } = h;
                button(document, 'Load records').click();
                await waitFor(() =>
                    rowIds(document).includes('rec_same_title')
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () => buttons(document, 'Upload selected file').length === 1
                );
                const title = document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                title.value = 'Retained uploaded-file note';
                change(window, title, 'input');
                const originalFile =
                    document.querySelector('input[type="file"]');
                Object.defineProperty(originalFile, 'files', {
                    configurable: true,
                    value: [
                        new File(
                            ['SYNTHETIC-UPLOADED-FILE-BYTES'],
                            'retained-upload.txt',
                            { type: 'text/plain' }
                        ),
                    ],
                });
                const originalUpload = button(document, 'Upload selected file');
                originalUpload.click();
                const signRoute =
                    '/api/trpc/publicExtensions.createPublicUploadLink';
                await waitFor(
                    () =>
                        h.count('synthetic-put') === 1 &&
                        document.getElementById('screen').inert === false
                );
                const originalAttachments = document.querySelector(
                    '[data-form-attachment-field-id="fld_files"]'
                );
                assert.equal(originalAttachments.tagName, 'P');
                assert.match(originalAttachments.textContent, /^Attachment$/);
                assert.doesNotMatch(
                    originalAttachments.textContent,
                    /retained-upload|https:\/\//
                );
                submit(window, title.closest('form'));
                await waitFor(
                    () =>
                        h.count('saveForm') === 1 &&
                        document.getElementById('screen').inert === false
                );
                const firstSave = h.calls.find(
                    (call) => call.route === 'saveForm'
                );
                assert.equal(
                    firstSave.body.formRecord.data.fld_files[0].filename,
                    'retained-upload.txt'
                );
                assert.match(
                    JSON.stringify(firstSave.body.formRecord.data.fld_files),
                    /https:\/\/files\.example\.test\/old-upload/
                );
                h.childTitle('Fresh server title with no uploaded attachment');
                h.latest(
                    page([
                        record(
                            'rec_same_title',
                            'Fresh server title with no uploaded attachment'
                        ),
                    ])
                );
                closeOuterForm(document);
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        buttons(document, 'Open Form').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () => buttons(document, 'Use this request').length === 1
                );
                assert(
                    outerFormClose(document) == null,
                    'No outer Form panel should be mounted.'
                );
                assert.equal(buttons(document, 'Back to Portal').length, 1);
                assert.equal(
                    document.querySelector('input[data-field-id="fld_title"]')
                        .value,
                    'Fresh server title with no uploaded attachment'
                );
                const freshAttachments = document.querySelector(
                    '[data-form-attachment-field-id="fld_files"]'
                );
                assert.equal(freshAttachments.tagName, 'P');
                assert.equal(freshAttachments.textContent, '');
                assert.equal(
                    document.querySelector('input[type="file"]').files.length,
                    0
                );
                const reference = assertReference(
                    document,
                    'Attachment details are not retained.'
                );
                assert.doesNotMatch(
                    reference.textContent,
                    /https:\/\/|old-upload|retained-upload\.txt|SYNTHETIC-UPLOADED-FILE-BYTES/,
                    'Retained attachment input exposes no filename, upload URL, reference or file bytes.'
                );
                assert.equal(h.count('saveForm'), 1);
                assert.equal(h.count(signRoute), 1);
                assert.equal(h.count('synthetic-put'), 1);
                button(document, 'Use this request').click();
                await waitFor(() => document.querySelector('dialog') != null);
                button(
                    document.querySelector('dialog'),
                    'Use this request'
                ).click();
                await waitFor(
                    () => button(document, 'Save').disabled === false
                );
                assertReference(
                    document,
                    'Attachment details are not retained.'
                );
                assert.equal(
                    h.count('saveForm'),
                    1,
                    'Acknowledgment does not save attachment refs or replay the upload.'
                );
                originalUpload.dispatchEvent(new window.Event('click'));
                button(document, 'Upload selected file').click();
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(h.count(signRoute), 1);
                assert.equal(h.count('synthetic-put'), 1);
                submit(window, button(document, 'Save').closest('form'));
                await waitFor(
                    () =>
                        h.count('saveForm') === 2 &&
                        document.getElementById('screen').inert === false
                );
                assert.deepEqual(
                    h.calls.filter((call) => call.route === 'saveForm')[1].body
                        .formRecord.data.fld_files,
                    [],
                    'A separate explicit edit starts from the fresh native attachment baseline.'
                );
                assert.equal(h.count(signRoute), 1);
                assert.equal(h.count('synthetic-put'), 1);
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main acknowledged child Delete retires cached rows and callbacks until explicit Reload',
            async () => {
                const h = await recoveryMain({ deletable: true });
                const { document, window } = h;
                h.latest(
                    page(
                        [
                            record('rec_one', 'Delete me'),
                            record('rec_two', 'Keep me'),
                        ],
                        'old_cursor'
                    )
                );
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        rowIds(document).length === 2 &&
                        document.getElementById('screen').inert === false
                );
                const retained = [
                    'Load records',
                    'Next page',
                    'Create record',
                    'Open Form',
                ].map((title) => button(document, title));
                const oldPortal = retained[0].closest('section');
                button(document, 'Open Form').click();
                await waitFor(
                    () =>
                        buttons(document, 'Delete this record').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                const close = outerFormClose(document);
                const oldDelete = button(document, 'Delete this record');
                oldDelete.click();
                await waitFor(() => document.querySelector('dialog') != null);
                button(
                    document.querySelector('dialog'),
                    'Delete record'
                ).click();
                await waitFor(
                    () =>
                        h.count('/api/trpc/airtable.deleteRecord') === 1 &&
                        document.getElementById('screen').inert === false
                );
                assert.match(
                    document.getElementById('screen').textContent,
                    /Choose Reload when ready/
                );
                assert.equal(oldPortal.isConnected, false);
                assert.deepEqual(rowIds(document), []);
                const callsAfterDelete = h.calls.length;
                for (const action of [...retained, close, oldDelete])
                    action.dispatchEvent(new window.Event('click'));
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(
                    h.calls.length,
                    callsAfterDelete,
                    'Retained callbacks cannot read or mutate the deleted context.'
                );
                assert.match(
                    document.getElementById('screen').textContent,
                    /Choose Reload when ready/
                );
                assert.deepEqual(
                    h.calls.find(
                        (call) =>
                            call.route === '/api/trpc/airtable.deleteRecord'
                    ).body,
                    { extensionAccessToken: 'child_access_example' }
                );
                assert.equal(h.count('fetchRecordsForLinkedTableOnPortal'), 1);
                assert.equal(h.count('fetchExtensionForEndUser'), 2);
                h.latest(page([record('rec_two', 'Keep me')]));
                document.getElementById('reload').click();
                await waitFor(
                    () =>
                        buttons(document, 'Load records').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        rowIds(document).includes('rec_two') &&
                        document.getElementById('screen').inert === false
                );
                assert.deepEqual(rowIds(document), ['rec_two']);
                button(document, 'Open Form').click();
                await waitFor(
                    () =>
                        outerFormClose(document) != null &&
                        document.getElementById('screen').inert === false
                );
                assert.equal(
                    h.calls.findLast((call) => call.body?.childExtensionInfo)
                        ?.body.childExtensionInfo.accessType
                        .childExtensionRecordId,
                    'rec_two'
                );
                const replacementField = document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                const replacementForm = replacementField.closest('form');
                const replacementClose = outerFormClose(document);
                replacementField.value = 'Unsaved replacement child answer';
                change(window, replacementField, 'input');
                const callsBeforeOldClose = h.calls.length;
                assert.equal(close.isConnected, false);
                assert.notEqual(replacementClose, close);
                close.dispatchEvent(new window.Event('click'));
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(
                    replacementForm.isConnected,
                    true,
                    'A detached Close callback must not navigate away from the replacement child.'
                );
                assert.equal(
                    document.querySelector('input[data-field-id="fld_title"]'),
                    replacementField
                );
                assert.equal(
                    replacementField.value,
                    'Unsaved replacement child answer'
                );
                assert.equal(outerFormClose(document), replacementClose);
                assert.equal(replacementClose.isConnected, true);
                assert.equal(h.calls.length, callsBeforeOldClose);
                assert.equal(h.count('/api/trpc/airtable.deleteRecord'), 1);
                assert.equal(h.count('saveForm'), 0);
                await confirmEditClose(document);
                assert.equal(replacementForm.isConnected, false);
                assert.deepEqual(rowIds(document), ['rec_two']);
                assert.equal(h.calls.length, callsBeforeOldClose);
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main cancelled child Delete confirmation preserves the draft and cached Portal without a request',
            async () => {
                const h = await recoveryMain({ deletable: true });
                const { document, window } = h;
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        rowIds(document).length === 1 &&
                        document.getElementById('screen').inert === false
                );
                const oldPortal = button(document, 'Load records').closest(
                    'section'
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () =>
                        buttons(document, 'Delete this record').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                const title = document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                title.value = 'Keep this unsaved answer';
                change(window, title, 'input');
                const before = h.calls.length;
                button(document, 'Delete this record').click();
                await waitFor(() => document.querySelector('dialog') != null);
                button(document.querySelector('dialog'), 'Cancel').click();
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(title.value, 'Keep this unsaved answer');
                assert.equal(h.calls.length, before);
                await confirmEditClose(document);
                assert.equal(oldPortal.isConnected, true);
                assert.deepEqual(rowIds(document), ['rec_same_title']);
                assert.equal(h.count('/api/trpc/airtable.deleteRecord'), 0);
                assert.equal(h.count('saveForm'), 0);
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main cancelled dispatched child Delete requires explicit Reload and fresh rows before a successor opens',
            async () => {
                const delayedDelete = deferred();
                const h = await recoveryMain({
                    deletable: true,
                    delayedDelete,
                });
                const { document, window } = h;
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        rowIds(document).length === 1 &&
                        document.getElementById('screen').inert === false
                );
                const retainedPortal = [
                    'Load records',
                    'Next page',
                    'Create record',
                    'Open Form',
                ].map((title) => button(document, title));
                retainedPortal.at(-1).click();
                await waitFor(
                    () =>
                        buttons(document, 'Delete this record').length === 1 &&
                        document.getElementById('screen').inert === false
                );
                const retainedClose = outerFormClose(document);
                const retainedDelete = button(document, 'Delete this record');
                retainedDelete.click();
                await waitFor(() => document.querySelector('dialog') != null);
                button(
                    document.querySelector('dialog'),
                    'Delete record'
                ).click();
                await waitFor(
                    () => h.count('/api/trpc/airtable.deleteRecord') === 1
                );
                button(document, 'Cancel request').click();
                await new Promise((resolve) => setImmediate(resolve));
                const screen = document.getElementById('screen');
                const statusNode = document.getElementById('status');
                assert.match(
                    statusNode.textContent,
                    /delete outcome is unknown|write may already have committed/i
                );
                assert.deepEqual(
                    {
                        reloadHint: screen.textContent.includes(
                            'Choose Reload when ready'
                        ),
                        delete: buttons(document, 'Delete this record').length,
                        close: outerFormClose(document) != null,
                        rows: rowIds(document),
                    },
                    { reloadHint: true, delete: 0, close: false, rows: [] }
                );
                const callsAfterCancel = h.calls.length;
                for (const action of [
                    retainedDelete,
                    retainedClose,
                    ...retainedPortal,
                ])
                    action.dispatchEvent(new window.Event('click'));
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(h.calls.length, callsAfterCancel);
                assert.match(screen.textContent, /Choose Reload when ready/);
                assert.deepEqual(rowIds(document), []);
                h.aba();
                assert.match(screen.textContent, /Choose Reload when ready/);
                assert.equal(h.calls.length, callsAfterCancel);

                h.latest(page([record('rec_fresh', 'Fresh record')]));
                const rootLoads = h.count('fetchExtensionForEndUser');
                const collectionLoads = h.count(
                    'fetchRecordsForLinkedTableOnPortal'
                );
                document.getElementById('reload').click();
                await waitFor(
                    () =>
                        buttons(document, 'Load records').length === 1 &&
                        !screen.inert
                );
                assert.equal(
                    h.count('fetchExtensionForEndUser'),
                    rootLoads + 1
                );
                assert.equal(
                    h.count('fetchRecordsForLinkedTableOnPortal'),
                    collectionLoads
                );
                assert.deepEqual(rowIds(document), []);
                button(document, 'Load records').click();
                await waitFor(
                    () =>
                        rowIds(document).includes('rec_fresh') && !screen.inert
                );
                assert.deepEqual(rowIds(document), ['rec_fresh']);
                assert.equal(
                    h.count('fetchRecordsForLinkedTableOnPortal'),
                    collectionLoads + 1
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () =>
                        buttons(document, 'Delete this record').length === 1 &&
                        !screen.inert
                );
                assert.equal(
                    h.calls.findLast((call) => call.body?.childExtensionInfo)
                        ?.body.childExtensionInfo.accessType
                        .childExtensionRecordId,
                    'rec_fresh'
                );
                const input = document.querySelector(
                    'input[data-field-id="fld_title"]'
                );
                input.value = 'Unsaved fresh child answer';
                change(window, input, 'input');
                const successor = screen.firstElementChild;
                const status = statusNode.textContent;
                const callsBeforeLateDelete = h.calls.length;
                delayedDelete.resolve();
                await new Promise((resolve) => setImmediate(resolve));
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(screen.firstElementChild, successor);
                assert.equal(statusNode.textContent, status);
                assert.equal(
                    document.querySelector('input[data-field-id="fld_title"]'),
                    input
                );
                assert.equal(input.value, 'Unsaved fresh child answer');
                assert.equal(h.calls.length, callsBeforeLateDelete);
                assert.equal(h.count('/api/trpc/airtable.deleteRecord'), 1);
                assert.equal(h.count('saveForm'), 0);
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main expired edit blocks Delete, comments and retained controls without dispatch',
            async () => {
                const h = await recoveryMain({ deletable: true });
                const { document, window } = h;
                button(document, 'Load records').click();
                await waitFor(() =>
                    rowIds(document).includes('rec_same_title')
                );
                button(document, 'Open Form').click();
                await waitFor(
                    () => buttons(document, 'Delete this record').length === 1
                );
                const originalDelete = button(document, 'Delete this record');
                const originalForm = originalDelete.closest('form');
                const originalLoadComments = button(document, 'Load comments');
                const originalAddComment = button(document, 'Add comment');
                document.querySelector(
                    'textarea[placeholder="Write a comment"]'
                ).value = 'Retained old comment';
                assert.equal(originalDelete.disabled, false);
                originalDelete.click();
                await waitFor(() => document.querySelector('dialog') != null);
                const retainedConfirmation = button(
                    document.querySelector('dialog'),
                    'Delete record'
                );
                assert.equal(h.count('/api/trpc/airtable.deleteRecord'), 0);
                h.aba();
                const expiredDelete = button(document, 'Delete this record');
                assert.equal(expiredDelete.disabled, true);
                assert.equal(button(document, 'Save').disabled, true);
                const expiredLoadComments = button(document, 'Load comments');
                const expiredAddComment = button(document, 'Add comment');
                assert.equal(expiredLoadComments.disabled, true);
                assert.equal(expiredAddComment.disabled, true);
                document.querySelector(
                    'textarea[placeholder="Write a comment"]'
                ).value = 'Expired current comment';
                assert.equal(document.querySelector('dialog'), null);
                // Programmatic events bypass disabled native-button behavior;
                // the actual owner/plan gate must still prevent dispatch.
                retainedConfirmation.dispatchEvent(new window.Event('click'));
                originalDelete.dispatchEvent(new window.Event('click'));
                expiredDelete.dispatchEvent(new window.Event('click'));
                for (const retained of [
                    originalLoadComments,
                    originalAddComment,
                    expiredLoadComments,
                    expiredAddComment,
                ])
                    retained.dispatchEvent(new window.Event('click'));
                submit(window, originalForm);
                submit(window, expiredDelete.closest('form'));
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(document.querySelector('dialog'), null);
                assert.equal(
                    h.count('/api/trpc/airtable.deleteRecord'),
                    0,
                    'An expired edit or retained confirmation cannot authorize Delete.'
                );
                assert.equal(h.count('saveForm'), 0);
                assert.equal(
                    h.count('/api/trpc/airtable.getAirtableCommentsForRecord'),
                    0
                );
                assert.equal(
                    h.count('/api/trpc/airtable.addAirtableCommentForRecord'),
                    0
                );
                const expiredForm = expiredDelete.closest('form');
                const callsBeforeBack = h.calls.length;
                assert(outerFormClose(document) == null);
                button(document, 'Back to Portal').click();
                assert.equal(
                    expiredForm.isConnected,
                    false,
                    'The current Back control must allow navigation from an expired child.'
                );
                assert.equal(
                    button(document, 'Load records').isConnected,
                    true
                );
                assert.equal(h.calls.length, callsBeforeBack);
                button(document, 'Disconnect').click();
                await h.close();
            }
        );
        await check(
            'actual main standalone unknown create keeps its conservative latch across Reload and new clients without inventing a request list',
            async () => {
                let saves = 0;
                let loads = 0;
                const fetch = async (input) => {
                    const route = new URL(String(input)).searchParams.get(
                        'route'
                    );
                    if (route === 'fetchExtensionForEndUser') {
                        loads += 1;
                        const form = makeForm({
                            childExtensionInfo: {
                                accessType: { type: 'create' },
                            },
                        });
                        form.payload.hasParentExtension = false;
                        return new Response(JSON.stringify(form));
                    }
                    if (route === 'saveForm') {
                        saves += 1;
                        throw new Error(
                            'Synthetic standalone response lost after dispatch.'
                        );
                    }
                    throw new Error(
                        `Unexpected standalone recovery route: ${route}`
                    );
                };
                const { window, close } = await environment(fetch);
                await loadExample('main');
                const document = window.document;
                const connect = async () => {
                    document.getElementById('api-origin').value =
                        'https://sdk.example.test';
                    document.getElementById('share-id').value =
                        'standalone_share';
                    submit(window, document.getElementById('connection-form'));
                    await waitFor(
                        () =>
                            buttons(document, 'Save').length === 1 &&
                            document.getElementById('screen').inert === false
                    );
                };
                const assertBlocked = () => {
                    assert.equal(button(document, 'Save').disabled, true);
                    assert.match(
                        document.getElementById('screen').textContent,
                        /Earlier outcome not confirmed/
                    );
                    assert.match(
                        document.getElementById('screen').textContent,
                        /usual request access|form owner/
                    );
                    assert.equal(
                        buttons(document, 'Check latest requests').length,
                        0
                    );
                    assert.equal(buttons(document, 'Create record').length, 0);
                    submit(window, document.querySelector('#screen form'));
                };
                await connect();
                submit(window, document.querySelector('#screen form'));
                await waitFor(
                    () =>
                        saves === 1 &&
                        document.getElementById('screen').inert === false
                );
                assertBlocked();
                document.getElementById('reload').click();
                await waitFor(
                    () =>
                        loads === 2 &&
                        document.getElementById('screen').inert === false
                );
                assertBlocked();
                await connect();
                assertBlocked();
                await new Promise((resolve) => setImmediate(resolve));
                assert.equal(
                    saves,
                    1,
                    'The standalone latch cannot be bypassed by Reload or replacing the client.'
                );
                button(document, 'Disconnect').click();
                await close();
            }
        );
        for (const teardown of ['Logout', 'Disconnect']) {
            await check(
                `actual packed main ${teardown} scrubs private recovery reference input while keeping unknown-create replay blocked`,
                async () => {
                    const privateText = 'Previous visitor private narrative';
                    const privateFilename =
                        'previous-visitor-private-attachment.pdf';
                    const privateTitle = 'Previous visitor private field label';
                    const first = makeForm({
                        childExtensionInfo: { accessType: { type: 'create' } },
                    });
                    first.payload.hasParentExtension = false;
                    first.payload.fieldIdsInForm = ['fld_title', 'fld_files'];
                    first.payload.fieldIdsToSchemas.fld_title.airtableField.name =
                        privateTitle;
                    first.payload.fieldIdsToSchemas.fld_title.miniExtConfig = {
                        title: privateTitle,
                    };
                    first.payload.fieldIdsToSchemas.fld_files = {
                        fieldType: 'multipleAttachments',
                        airtableField: {
                            id: 'fld_files',
                            name: 'Files',
                            config: { type: 'multipleAttachments' },
                        },
                    };
                    first.payload.formRecord.data.fld_files = [
                        {
                            url: 'https://files.example.test/private-reference',
                            filename: privateFilename,
                        },
                    ];
                    first.payload.formFieldIdsWithUnsavedChanges = [
                        'fld_files',
                    ];
                    first.payload.urlPrefilledFieldIds = [];
                    const fresh = structuredClone(first);
                    fresh.payload.fieldIdsToSchemas.fld_title.airtableField.name =
                        'Current public title';
                    fresh.payload.fieldIdsToSchemas.fld_title.miniExtConfig = {
                        title: 'Current public title',
                    };
                    fresh.payload.formRecord.data.fld_title =
                        'Fresh public baseline';
                    fresh.payload.formRecord.data.fld_files = [];
                    fresh.payload.formFieldIdsWithUnsavedChanges = [];
                    const firstNative = structuredClone(
                        first.payload.formRecord
                    );
                    const freshNative = structuredClone(
                        fresh.payload.formRecord
                    );
                    const saves = [];
                    let loads = 0;
                    const fetch = async (input, init) => {
                        const route = new URL(String(input)).searchParams.get(
                            'route'
                        );
                        if (route === 'fetchExtensionForEndUser') {
                            loads += 1;
                            return new Response(
                                JSON.stringify(loads === 1 ? first : fresh)
                            );
                        }
                        assert.equal(route, 'saveForm');
                        saves.push(JSON.parse(String(init?.body)));
                        throw new Error(
                            'Synthetic standalone response lost after dispatch.'
                        );
                    };
                    const { window, close } = await environment(fetch);
                    await loadExample('main');
                    const document = window.document;
                    const idle = () =>
                        document
                            .getElementById('screen')
                            .getAttribute('aria-busy') === 'false';
                    const reference = () =>
                        document.querySelector(
                            'details[aria-label="Earlier local input (reference only)"]'
                        );
                    const connect = async () => {
                        document.getElementById('api-origin').value =
                            'https://sdk.example.test';
                        document.getElementById('share-id').value =
                            'privacy_standalone_share';
                        submit(
                            window,
                            document.getElementById('connection-form')
                        );
                        await waitFor(
                            () =>
                                document.querySelector(
                                    '[data-field-id="fld_title"]'
                                ) != null && idle()
                        );
                    };
                    await connect();
                    const oldTitle = document.querySelector(
                        '[data-field-id="fld_title"]'
                    );
                    oldTitle.value = privateText;
                    change(window, oldTitle, 'input');
                    const oldCard = oldTitle.closest('form');
                    submit(window, oldCard);
                    await waitFor(() => saves.length === 1 && idle());
                    assert.deepEqual(saves[0].formRecord.data, {
                        ...first.payload.formRecord.data,
                        fld_title: privateText,
                    });
                    assert.deepEqual(saves[0].formFieldIdsWithUnsavedChanges, [
                        'fld_files',
                        'fld_title',
                    ]);
                    const savedNative = structuredClone(saves[0]);
                    assert(!reference().textContent.includes(privateFilename));
                    assert(
                        reference().textContent.includes(
                            'Attachment details are not retained.'
                        )
                    );
                    for (const secret of [privateText, privateTitle])
                        assert(reference().textContent.includes(secret));
                    document.getElementById('reload').click();
                    await waitFor(() => loads === 2 && idle());
                    assert.equal(
                        document.querySelector('[data-field-id="fld_title"]')
                            .value,
                        'Fresh public baseline'
                    );
                    assert.equal(
                        document.querySelector(
                            '[data-form-attachment-field-id="fld_files"]'
                        ).textContent,
                        ''
                    );
                    assert(!reference().textContent.includes(privateFilename));
                    assert(
                        reference().textContent.includes(
                            'Attachment details are not retained.'
                        )
                    );
                    assert(
                        reference().textContent.includes(privateText),
                        'Same-person Reload retains the earlier value only as reference input.'
                    );
                    assert.equal(
                        reference().textContent.includes(privateTitle),
                        false
                    );
                    assert.match(
                        reference().textContent,
                        /Current public title/
                    );
                    assert.equal(oldTitle.isConnected, false);
                    assert.equal(button(document, 'Save').disabled, true);
                    submit(window, oldCard);
                    submit(window, document.querySelector('#screen form'));
                    await new Promise((resolve) => setImmediate(resolve));
                    assert.equal(
                        saves.length,
                        1,
                        'Same-person Reload must not replay the uncertain create from either old or current Form.'
                    );
                    assert.deepEqual(saves[0], savedNative);
                    assert.deepEqual(first.payload.formRecord, firstNative);
                    assert.deepEqual(fresh.payload.formRecord, freshNative);
                    document
                        .getElementById(
                            teardown === 'Logout' ? 'logout' : 'disconnect'
                        )
                        .click();
                    if (teardown === 'Logout') {
                        document.getElementById('reload').click();
                        await waitFor(() => loads === 3 && idle());
                    } else await connect();
                    assert.equal(loads, 3);
                    assert.equal(
                        reference() === null,
                        true,
                        'Explicit privacy teardown must remove earlier reference input after anonymous reconnect.'
                    );
                    for (const secret of [
                        privateText,
                        privateFilename,
                        privateTitle,
                    ])
                        assert.equal(
                            document.body.textContent.includes(secret),
                            false
                        );
                    assert.match(
                        document.getElementById('session-summary').textContent,
                        /Anonymous/
                    );
                    assert.equal(
                        document.querySelector('[data-field-id="fld_title"]')
                            .value,
                        'Fresh public baseline'
                    );
                    assert.equal(
                        document.querySelector(
                            '[data-form-attachment-field-id="fld_files"]'
                        ).textContent,
                        ''
                    );
                    assert.equal(button(document, 'Save').disabled, true);
                    assert.match(
                        document.getElementById('screen').textContent,
                        /Earlier outcome not confirmed/
                    );
                    submit(window, oldCard);
                    submit(window, document.querySelector('#screen form'));
                    await new Promise((resolve) => setImmediate(resolve));
                    assert.equal(
                        saves.length,
                        1,
                        'Privacy teardown must retain the uncertain-create operation guard.'
                    );
                    assert.deepEqual(saves[0], savedNative);
                    assert.deepEqual(first.payload.formRecord, firstNative);
                    assert.deepEqual(fresh.payload.formRecord, freshNative);
                    document.getElementById('disconnect').click();
                    await close();
                }
            );
        }
        await check(
            'linked-cell candidate captions require current unambiguous display authority and preserve native selections',
            async () => {
                const cases = [
                    { name: 'visible', expected: 'Permitted caption' },
                    { name: 'zero', type: 'number', value: 0, expected: '0' },
                    {
                        name: 'false',
                        type: 'checkbox',
                        value: false,
                        expected: 'false',
                    },
                    {
                        name: 'obscurePassword',
                        expected: '••••••••',
                        unread: true,
                    },
                    {
                        name: 'maskPasswordOnLoginScreen',
                        expected: '••••••••',
                        unread: true,
                    },
                    {
                        name: 'outer obscurePassword',
                        outerFlag: 'obscurePassword',
                        expected: '••••••••',
                        unread: true,
                    },
                    {
                        name: 'outer maskPasswordOnLoginScreen',
                        outerFlag: 'maskPasswordOnLoginScreen',
                        expected: '••••••••',
                        unread: true,
                    },
                    {
                        name: 'malformed outer mask',
                        outerFlag: 'obscurePassword',
                        outerValue: 'false',
                        unread: true,
                    },
                    { name: 'hidden', unread: true },
                    { name: 'missing', unread: true },
                    { name: 'malformed', unread: true },
                    { name: 'ambiguous', unread: true },
                    { name: 'ambiguous-primary', unread: true },
                    { name: 'missing-view-policy', unread: true },
                    { name: 'malformed-view-policy', unread: true },
                    { name: 'own-undefined' },
                    { name: 'own-blank' },
                ];
                for (const scenario of cases) {
                    const { portal, loaded } = linkedCellFixture();
                    const primary = {
                        id: 'fld_name',
                        name: 'Name',
                        isPrimaryField: true,
                        isComputed: false,
                        config: { type: scenario.type ?? 'singleLineText' },
                    };
                    const detail = {
                        fieldId: primary.id,
                        fieldName: primary.name,
                        isHidden: false,
                        miniExtConfig: {},
                        childFormField: null,
                        fieldIsInEditingChildForm: false,
                    };
                    portal.payload.linkedRecordFieldIdToDetailFields.fld_links =
                        [detail];
                    if (
                        [
                            'obscurePassword',
                            'maskPasswordOnLoginScreen',
                        ].includes(scenario.name)
                    )
                        detail.miniExtConfig[scenario.name] = true;
                    if (scenario.outerFlag)
                        portal.payload.linkedRecordFieldIdToDetailFields.fld_children[0].miniExtConfig[
                            scenario.outerFlag
                        ] = scenario.outerValue ?? true;
                    if (scenario.name === 'hidden') detail.isHidden = true;
                    if (scenario.name === 'missing')
                        delete portal.payload.linkedRecordFieldIdToDetailFields
                            .fld_links;
                    if (scenario.name === 'malformed')
                        detail.isHidden = 'false';
                    if (scenario.name === 'ambiguous')
                        portal.payload.linkedRecordFieldIdToDetailFields.fld_links.push(
                            { ...detail }
                        );
                    if (scenario.name === 'missing-view-policy')
                        loaded.customViewDetailFields = {
                            fld_children:
                                portal.payload.linkedRecordFieldIdToDetailFields
                                    .fld_children,
                        };
                    if (scenario.name === 'malformed-view-policy')
                        loaded.customViewDetailFields = {
                            fld_children:
                                portal.payload.linkedRecordFieldIdToDetailFields
                                    .fld_children,
                            fld_links: [
                                {
                                    ...detail,
                                    miniExtConfig: { obscurePassword: 'false' },
                                },
                            ],
                        };
                    let valueReads = 0;
                    const fields = { Name: 'Forbidden name fallback' };
                    Object.defineProperty(fields, 'fld_name', {
                        enumerable: true,
                        get: () => {
                            valueReads += 1;
                            if (scenario.unread)
                                throw new Error(
                                    'Private caption value was read.'
                                );
                            if (scenario.name === 'own-undefined')
                                return undefined;
                            if (scenario.name === 'own-blank') return '';
                            return scenario.value ?? 'Permitted caption';
                        },
                    });
                    const h = await mount({
                        portal,
                        handlers: {
                            list: () => loaded,
                            grid: ({ input }) => ({
                                record: {
                                    id: input.recordId,
                                    fields: { fld_links: input.value },
                                },
                                auditTrail: null,
                                auditTrails: [],
                            }),
                        },
                    });
                    let optionReads = 0;
                    h.client.linkedRecords.listPortalOptions = async () => {
                        optionReads += 1;
                        return {
                            records: [{ id: 'rec_candidate', fields }],
                            offset: null,
                            tableIdsToLinkedTableStates: {
                                tbl_targets: {
                                    airtableFields:
                                        scenario.name === 'ambiguous-primary'
                                            ? [
                                                  primary,
                                                  {
                                                      ...primary,
                                                      id: 'fld_other',
                                                  },
                                              ]
                                            : [primary],
                                    recordIdsToAirtableRecords: {},
                                },
                            },
                        };
                    };
                    await h.click('Load records');
                    button(h.view.node, 'Edit cell').click();
                    const native = h.view.node.querySelector(
                        'textarea[data-field-id="fld_links"]'
                    );
                    const initialNative = native.value;
                    await h.click('Search choices');
                    const choice = h.view.node.querySelector(
                        '.choice-list input[type=checkbox]'
                    );
                    assert(choice, scenario.name);
                    assert.equal(
                        choice.closest('label').textContent.trim(),
                        scenario.expected ?? 'Linked record',
                        scenario.name
                    );
                    assert.equal(native.value, initialNative, scenario.name);
                    assert.equal(choice.checked, false, scenario.name);
                    assert.equal(optionReads, 1, scenario.name);
                    if (scenario.unread)
                        assert.equal(valueReads, 0, scenario.name);
                    assert.deepEqual(
                        h.calls.map((call) => call.operation),
                        ['list'],
                        scenario.name
                    );
                    choice.checked = true;
                    change(h.window, choice);
                    assert.deepEqual(
                        JSON.parse(native.value),
                        ['rec_candidate'],
                        scenario.name
                    );
                    submit(h.window, choice.closest('form'));
                    await h.settle();
                    assert.deepEqual(
                        h.calls
                            .filter((call) => call.operation === 'grid')
                            .map((call) => call.input.value),
                        [['rec_candidate']],
                        scenario.name
                    );
                    assert.equal(optionReads, 1, scenario.name);
                    assert.deepEqual(h.failures, [], scenario.name);
                    await h.dispose();
                }
            }
        );
        await check(
            'linked-cell More retires mounted captions after observed display-policy changes without changing selection',
            async () => {
                for (const emptyMore of [false, true]) {
                    const { portal, loaded } = linkedCellFixture();
                    const detail = {
                        fieldId: 'fld_name',
                        fieldName: 'Name',
                        isHidden: false,
                        miniExtConfig: {},
                        childFormField: null,
                        fieldIsInEditingChildForm: false,
                    };
                    portal.payload.linkedRecordFieldIdToDetailFields.fld_links =
                        [detail];
                    // Observe the actual detached page accepted by the starter;
                    // keep structuredClone's behavior and restore it before actions.
                    const clone = globalThis.structuredClone;
                    let acceptedDetail;
                    let h;
                    globalThis.structuredClone = (value, options) => {
                        const copy = clone(value, options);
                        if (value === portal)
                            acceptedDetail =
                                copy.payload.linkedRecordFieldIdToDetailFields
                                    .fld_links[0];
                        return copy;
                    };
                    try {
                        h = await mount({
                            portal,
                            handlers: {
                                list: () => loaded,
                                grid: ({ input }) => ({
                                    record: {
                                        id: input.recordId,
                                        fields: { fld_links: input.value },
                                    },
                                    auditTrail: null,
                                    auditTrails: [],
                                }),
                            },
                        });
                    } finally {
                        globalThis.structuredClone = clone;
                    }
                    assert(acceptedDetail);
                    assert.notEqual(acceptedDetail, detail);
                    const optionCalls = [];
                    let valueReads = 0;
                    h.client.linkedRecords.listPortalOptions = async (
                        input
                    ) => {
                        optionCalls.push(structuredClone(input));
                        const number = optionCalls.length;
                        return {
                            records:
                                emptyMore && number === 2
                                    ? []
                                    : [
                                          {
                                              id: `rec_caption_${number}`,
                                              fields: {
                                                  get fld_name() {
                                                      valueReads += 1;
                                                      return `Permitted caption ${number}`;
                                                  },
                                              },
                                          },
                                      ],
                            offset: number < 3 ? `offset_${number}` : null,
                            tableIdsToLinkedTableStates: {
                                tbl_targets: {
                                    airtableFields: [
                                        {
                                            id: 'fld_name',
                                            name: 'Name',
                                            isPrimaryField: true,
                                            isComputed: false,
                                            config: { type: 'singleLineText' },
                                        },
                                    ],
                                    recordIdsToAirtableRecords: {},
                                },
                            },
                        };
                    };
                    await h.click('Load records');
                    button(h.view.node, 'Edit cell').click();
                    const native = h.view.node.querySelector(
                        'textarea[data-field-id="fld_links"]'
                    );
                    const captions = () =>
                        [
                            ...h.view.node.querySelectorAll(
                                '.choice-list label'
                            ),
                        ].map((label) => label.textContent.trim());
                    await h.click('Search choices');
                    const first = h.view.node.querySelector(
                        '.choice-list input[type=checkbox]'
                    );
                    assert.deepEqual(captions(), ['Permitted caption 1']);
                    first.checked = true;
                    change(h.window, first);
                    const selectedNative = native.value;
                    assert.deepEqual(JSON.parse(selectedNative), [
                        'rec_caption_1',
                    ]);
                    acceptedDetail.isHidden = true;
                    await h.click('More choices');
                    assert.deepEqual(
                        captions(),
                        Array(emptyMore ? 1 : 2).fill('Linked record'),
                        'Both empty and nonempty More must retire mounted captions.'
                    );
                    assert.equal(
                        h.view.node.querySelector(
                            '.choice-list input[type=checkbox]'
                        ),
                        first
                    );
                    assert.equal(first.checked, true);
                    assert.equal(native.value, selectedNative);
                    acceptedDetail.isHidden = false;
                    await h.click('More choices');
                    assert.deepEqual(
                        captions(),
                        Array(emptyMore ? 2 : 3).fill('Linked record'),
                        'Later nonempty More must not revive retired captions.'
                    );
                    assert.equal(
                        h.view.node.querySelector(
                            '.choice-list input[type=checkbox]'
                        ),
                        first
                    );
                    assert.equal(first.checked, true);
                    assert.equal(native.value, selectedNative);
                    assert.equal(
                        valueReads,
                        1,
                        'Observed A→B→A must not restore retired caption authority.'
                    );
                    assert.deepEqual(
                        optionCalls.map((call) => call.offset),
                        [null, 'offset_1', 'offset_2']
                    );
                    assert.deepEqual(
                        h.calls.map((call) => call.operation),
                        ['list']
                    );
                    submit(h.window, first.closest('form'));
                    await h.settle();
                    assert.deepEqual(
                        h.calls
                            .filter((call) => call.operation === 'grid')
                            .map((call) => call.input.value),
                        [['rec_caption_1']]
                    );
                    assert.equal(optionCalls.length, 3);
                    assert.deepEqual(h.failures, []);
                    await h.dispose();
                }
            }
        );
        await check(
            'linked-cell captions discard late and reentrant results after Cancel, replacement, search, and owner return',
            async () => {
                for (const retirement of [
                    'cancel',
                    'replacement',
                    'search',
                    'owner-return',
                    'format-close',
                ]) {
                    const { portal, loaded } = linkedCellFixture();
                    portal.payload.linkedRecordFieldIdToDetailFields.fld_links =
                        [
                            {
                                fieldId: 'fld_name',
                                fieldName: 'Name',
                                isHidden: false,
                                miniExtConfig: {},
                                childFormField: null,
                                fieldIsInEditingChildForm: false,
                            },
                        ];
                    const pending = deferred();
                    const h = await mount({
                        portal,
                        handlers: { list: () => loaded },
                    });
                    let reads = 0;
                    let valueReads = 0;
                    h.client.linkedRecords.listPortalOptions = async () => {
                        reads += 1;
                        return pending.promise;
                    };
                    await h.click('Load records');
                    button(h.view.node, 'Edit cell').click();
                    const search = h.view.node.querySelector(
                        'input[placeholder="Search permitted linked records"]'
                    );
                    const oldChoices =
                        h.view.node.querySelector('.choice-list');
                    button(h.view.node, 'Search choices').click();
                    await waitFor(() => reads === 1);
                    if (
                        retirement === 'cancel' ||
                        retirement === 'replacement'
                    ) {
                        button(h.view.node, 'Cancel').click();
                        if (retirement === 'replacement')
                            button(h.view.node, 'Edit cell').click();
                    } else if (retirement === 'search') {
                        search.value = 'replacement query';
                        change(h.window, search, 'input');
                    } else if (retirement === 'owner-return') {
                        h.switchOwner('visitor_B');
                        h.switchOwner('visitor_A');
                    }
                    const fields = {};
                    Object.defineProperty(fields, 'fld_name', {
                        enumerable: true,
                        get: () => {
                            valueReads += 1;
                            if (retirement === 'format-close')
                                button(h.view.node, 'Cancel').click();
                            return 'Retired private candidate';
                        },
                    });
                    pending.resolve({
                        records: [{ id: 'rec_retired_candidate', fields }],
                        offset: null,
                        tableIdsToLinkedTableStates: {
                            tbl_targets: {
                                airtableFields: [
                                    {
                                        id: 'fld_name',
                                        name: 'Name',
                                        isPrimaryField: true,
                                        isComputed: false,
                                        config: { type: 'singleLineText' },
                                    },
                                ],
                                recordIdsToAirtableRecords: {},
                            },
                        },
                    });
                    await h.settle();
                    assert.equal(oldChoices.textContent, '', retirement);
                    assert.equal(
                        h.view.node.textContent.includes(
                            'Retired private candidate'
                        ),
                        false,
                        retirement
                    );
                    assert.equal(
                        valueReads,
                        retirement === 'format-close' ? 1 : 0,
                        retirement
                    );
                    assert.equal(reads, 1, retirement);
                    assert.deepEqual(
                        h.calls.map((call) => call.operation),
                        ['list'],
                        retirement
                    );
                    assert.deepEqual(h.failures, [], retirement);
                    await h.dispose();
                }
            }
        );
        await check(
            'searched linked-cell paging retains page-one native admission and rejects stale owner/criteria actions',
            async () => {
                for (const stale of [
                    null,
                    'owner',
                    'owner-return',
                    'criteria',
                    'cancel',
                    'replacement',
                ]) {
                    const { portal, loaded } = linkedCellFixture();
                    const h = await mount({
                        portal,
                        handlers: {
                            list: () => loaded,
                            grid: ({ input }) => ({
                                record: {
                                    id: input.recordId,
                                    fields: { fld_links: input.value },
                                },
                                auditTrail: null,
                                auditTrails: [],
                            }),
                        },
                    });
                    const optionCalls = [];
                    h.client.linkedRecords.listPortalOptions = async (
                        input
                    ) => {
                        optionCalls.push(structuredClone(input));
                        const second =
                            input.offset != null ||
                            input.filter.searchTerm === 'Acme two';
                        return {
                            records: [
                                {
                                    id: second
                                        ? 'rec_page_two'
                                        : 'rec_page_one',
                                    fields: {
                                        fld_name: second
                                            ? 'Acme Two'
                                            : 'Acme One',
                                    },
                                },
                            ],
                            offset: second ? null : 'next',
                            tableIdsToLinkedTableStates: {
                                tbl_targets: {
                                    airtableFields: [
                                        {
                                            id: 'fld_name',
                                            name: 'Name',
                                            isPrimaryField: true,
                                            isComputed: false,
                                            config: { type: 'singleLineText' },
                                        },
                                    ],
                                    recordIdsToAirtableRecords: {},
                                },
                            },
                        };
                    };
                    await h.click('Load records');
                    button(h.view.node, 'Edit cell').click();
                    const search = h.view.node.querySelector(
                        'input[placeholder="Search permitted linked records"]'
                    );
                    assert(search);
                    search.value = 'Acme';
                    change(h.window, search, 'input');
                    const native = h.view.node.querySelector(
                        'textarea[data-field-id="fld_links"]'
                    );
                    assert(native);
                    const initialNative = native.value;
                    await h.click('Search choices');
                    assert.equal(native.value, initialNative);
                    const first = h.view.node.querySelector(
                        '.choice-list input[type=checkbox]'
                    );
                    assert(first);
                    assert.equal(first.checked, false);
                    assert.equal(
                        first.closest('label').textContent.trim(),
                        'Linked record'
                    );
                    await h.click('More choices');
                    assert.equal(native.value, initialNative);
                    assert.deepEqual(
                        [
                            ...h.view.node.querySelectorAll(
                                '.choice-list label'
                            ),
                        ].map((label) => label.textContent.trim()),
                        ['Linked record', 'Linked record']
                    );
                    assert.deepEqual(
                        h.calls.map((call) => call.operation),
                        ['list'],
                        'Caption rendering must not hydrate, write, or refresh the parent.'
                    );
                    assert.equal(
                        h.view.node.querySelectorAll(
                            '.choice-list input[type=checkbox]'
                        ).length,
                        2
                    );
                    assert.deepEqual(
                        optionCalls.map((c) => [c.filter.searchTerm, c.offset]),
                        [
                            ['Acme', null],
                            ['Acme', 'next'],
                        ]
                    );
                    const form = first.closest('form');
                    if (stale === null) {
                        first.checked = true;
                        change(h.window, first);
                        assert.deepEqual(JSON.parse(native.value), [
                            'rec_page_one',
                        ]);
                        search.value = 'Acme two';
                        change(h.window, search, 'input');
                        let submits = 0;
                        form.addEventListener('submit', () => submits++);
                        const composingEnter = new h.window.KeyboardEvent(
                            'keydown',
                            {
                                key: 'Enter',
                                isComposing: true,
                                bubbles: true,
                                cancelable: true,
                            }
                        );
                        assert.equal(
                            search.dispatchEvent(composingEnter),
                            true
                        );
                        await h.settle();
                        assert.equal(optionCalls.length, 2);
                        const enter = new h.window.KeyboardEvent('keydown', {
                            key: 'Enter',
                            bubbles: true,
                            cancelable: true,
                        });
                        assert.equal(search.dispatchEvent(enter), false);
                        await h.settle();
                        assert.deepEqual(
                            optionCalls.map((c) => [
                                c.filter.searchTerm,
                                c.offset,
                            ]),
                            [
                                ['Acme', null],
                                ['Acme', 'next'],
                                ['Acme two', null],
                            ]
                        );
                        assert.equal(submits, 0);
                        assert.deepEqual(
                            h.calls.map((call) => call.operation),
                            ['list']
                        );
                        assert.equal(search.closest('form'), form);
                        assert.equal(form.isConnected, true);
                        const result = form.querySelectorAll(
                            '.choice-list input[type=checkbox]'
                        );
                        assert.equal(result.length, 1);
                        assert.equal(result[0].checked, false);
                        assert.deepEqual(JSON.parse(native.value), [
                            'rec_page_one',
                        ]);
                        await h.click('Save cell');
                        assert.equal(submits, 1);
                    } else if (stale === 'owner' || stale === 'owner-return') {
                        h.switchOwner('visitor_B');
                        if (stale === 'owner-return')
                            h.switchOwner('visitor_A');
                    } else if (stale === 'cancel' || stale === 'replacement') {
                        await h.click('Cancel');
                        if (stale === 'replacement') {
                            button(h.view.node, 'Edit cell').click();
                            assert.equal(
                                h.view.node.querySelector('.choice-list')
                                    .textContent,
                                ''
                            );
                        }
                    } else if (stale === 'criteria') {
                        const view = [
                            ...h.view.node.querySelectorAll('select'),
                        ].find((s) =>
                            [...s.options].some((o) => o.value === 'view_other')
                        );
                        view.value = 'view_other';
                        change(h.window, view);
                    }
                    if (stale !== null) {
                        first.checked = true;
                        change(h.window, first);
                        submit(h.window, form);
                        await h.settle();
                    }
                    const writes = h.calls.filter(
                        (c) => c.operation === 'grid'
                    );
                    if (stale) assert.equal(writes.length, 0);
                    else
                        assert.deepEqual(
                            writes.map((c) => c.input),
                            [
                                {
                                    portalExtensionAccessToken:
                                        'portal_access_example',
                                    portalFieldId: 'fld_children',
                                    recordFieldId: 'fld_links',
                                    recordId: 'rec_one',
                                    value: ['rec_page_one'],
                                    selectedCustomViewId: 'view_example',
                                },
                            ]
                        );
                    assert.equal(optionCalls.length, stale !== null ? 2 : 3);
                    assert.equal(
                        h.calls.filter((call) => call.operation === 'list')
                            .length,
                        1
                    );
                    await h.dispose();
                }
            }
        );
        await check(
            'shared Portal binding retains native edited text and rejects old row entry across view/owner replacement',
            async () => {
                for (const replacement of ['view', 'owner']) {
                    const h = await mount({
                        handlers: {
                            list: () =>
                                page([record('rec_one', 'Original', 1)]),
                            grid: ({ input }) => ({
                                record: {
                                    id: input.recordId,
                                    fields: { fld_title: input.value },
                                },
                                auditTrail: null,
                                auditTrails: [],
                            }),
                        },
                    });
                    await h.click('Load records');
                    const oldEdit = button(h.view.node, 'Edit cell');
                    oldEdit.click();
                    const input = h.view.node.querySelector(
                        'input[data-field-id="fld_title"]'
                    );
                    input.value = 'Bound cell edit';
                    change(h.window, input, 'input');
                    assert.equal(input.value, 'Bound cell edit');
                    assert.equal(
                        h.calls.filter((c) => c.operation === 'grid').length,
                        0
                    );
                    if (replacement === 'owner') h.switchOwner('visitor_B');
                    else {
                        const view = [
                            ...h.view.node.querySelectorAll('select'),
                        ].find((s) =>
                            [...s.options].some((o) => o.value === 'view_other')
                        );
                        view.value = 'view_other';
                        change(h.window, view);
                    }
                    await h.click('Load records');
                    oldEdit.dispatchEvent(
                        new h.window.Event('click', { bubbles: true })
                    );
                    assert.equal(
                        h.view.node.querySelector(
                            'input[data-field-id="fld_title"]'
                        ),
                        null,
                        'Retained row must not open an editor on the successor.'
                    );
                    submit(h.window, input.closest('form'));
                    await h.settle();
                    assert.equal(
                        h.calls.filter((c) => c.operation === 'grid').length,
                        0
                    );
                    button(h.view.node, 'Edit cell').click();
                    const fresh = h.view.node.querySelector(
                        'input[data-field-id="fld_title"]'
                    );
                    fresh.value = 'Successor edit';
                    change(h.window, fresh, 'input');
                    submit(h.window, fresh.closest('form'));
                    await h.settle();
                    assert.deepEqual(
                        h.calls
                            .filter((c) => c.operation === 'grid')
                            .map((c) => c.input.value),
                        ['Successor edit']
                    );
                    await h.dispose();
                }
            }
        );
        await checkPortalAttachmentCases({ check, mount, editablePortal });
        const baselineChecks = checks;
        await checkPortalSortCases({
            check,
            mount,
            environment,
            loadExample,
            editablePortal,
            consumer,
        });
        const sortChecks = checks - baselineChecks;
        const beforeFilters = checks;
        await checkPortalFilterCases({
            check,
            mount,
            environment,
            loadExample,
            editablePortal,
            consumer,
        });
        const filterChecks = checks - beforeFilters;
        if (failures.length)
            throw new AggregateError(
                failures,
                'Packed browser Portal example regressions failed.'
            );
        return { checks: baselineChecks, sortChecks, filterChecks };
    } finally {
        while (environments.length) await environments.pop()();
    }
}
