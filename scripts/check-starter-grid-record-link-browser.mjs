import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkedKit } from './check-portal-view-loss-ci.mjs';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const env = process.env;
const [proofPath, outputPath] = process.argv.slice(2);
const proof = resolve(proofPath ?? env.SDK_NATIVE_PROOF_DIR);
const output = resolve(outputPath ?? env.SDK_NATIVE_RESULT_DIR);
assert(env.SDK_NATIVE_CHROMIUM);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = readFileSync(join(proof, 'manifest.json'));
const manifest = JSON.parse(manifestBytes);
assert.equal(manifest.schemaVersion, 1);
assert.equal(manifest.provenance.actualPackedStarterBuildReused, true);
if (env.GITHUB_ACTIONS === 'true') {
    assert.equal(proofPath, undefined);
    const kit = checkedKit(env, env.SDK_NATIVE_PACKAGE_DIR);
    const { node, ...ci } = kit.ci;
    assert.deepEqual(manifest.ci, ci);
    assert.deepEqual(manifest.source, kit.source);
    for (const key of ['name', 'filename', 'version', 'bytes', 'sha256'])
        assert.equal(manifest.package[key], kit.package[key]);
}

const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const shareId = 'shr_pagination';
const otherShareId = 'shr_other';
const recordId = 'rec_First';
const explicitRootId = 'rec_explicit_root';
const linkId = 'fld_paginated';
const tableId = 'tbl_paginated';
const primaryId = 'fld_name';
const childId = 'ext_synthetic_child';
const rootRoute = 'fetchExtensionForEndUser';
const recordsRoute = 'fetchRecordsForLinkedTableOnPortal';
const assets = new Map([
    ['/favicon.ico', { body: Buffer.alloc(0), contentType: 'image/x-icon' }],
]);
for (const [path, served, contentType] of [
    ['starter/index.html', '/' + shareId, 'text/html'],
    ['starter/main.js', '/main.js', 'text/javascript'],
    ['starter/styles.css', '/styles.css', 'text/css'],
    ['proof.css', '/proof.css', 'text/css'],
]) {
    const bytes = readFileSync(join(proof, path));
    const receipt = manifest.outputs.find((asset) => asset.path === path);
    assert.equal(receipt?.sha256, hash(bytes), path);
    assert.equal(receipt?.bytes, bytes.length, path);
    let body = bytes;
    if (path.endsWith('/index.html')) {
        const html = bytes.toString('utf8');
        assert.equal(html.split('src="./bootstrap.js"').length, 2);
        body = Buffer.from(
            html.replace('src="./bootstrap.js"', 'src="./main.js"')
        );
    }
    assets.set(served, { body, contentType });
}

const { makePortal, makeForm, page: makePage } = portalRecipeFixtures;
function fixtures(mode) {
    const configuredChild =
        mode === 'other-share' ? 'ext_other_child' : childId;
    const primary = {
        id: primaryId,
        name: 'Name',
        isPrimaryField: true,
        config: { type: 'singleLineText', options: null },
    };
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
    const view = {
        name: 'Pages',
        disableEditingForCustomView: false,
        labelTypeForCustomView: 'custom',
    };
    if (mode === 'hidden-view')
        Object.assign(view, {
            viewBehavior: 'custom',
            hideDownloadCSVButton: true,
            hideViewButton: true,
        });
    const customViews = [{ id: 'view_pages', config: view }];
    if (mode === 'view-changed')
        customViews.push({
            id: 'view_alternate',
            config: { ...view, name: 'Alternate' },
        });
    const schema = {
        fieldType: 'multipleRecordLinks',
        airtableField: link,
        miniExtConfig: {
            layout: mode === 'list' ? 'list' : 'grid',
            onMobileShowRecordsAs: 'list',
            hideDownloadCSVButton: true,
            disableInlineEdit: true,
            allowEditingRecords: true,
            extensionIdForEditing: configuredChild,
            ...(mode === 'hidden-field' ? { hideViewButton: true } : {}),
            customViews,
        },
    };
    const portal = makePortal();
    Object.assign(portal, {
        language: 'en',
        extensionId:
            mode === 'other-share'
                ? 'ext_other_portal'
                : 'ext_pagination_entrypoint',
        workspaceId: 'wsp_synthetic',
    });
    Object.assign(portal.payload, {
        extensionName: 'Pagination Portal',
        baseId: 'app_synthetic',
        fieldIdsInPortal: [linkId],
        usersTableFields: [link],
        fieldIdsToSchemas: { [linkId]: schema },
        fieldNamesToSchemas: { [link.name]: schema },
        linkedRecordFieldIdToDetailFields: {},
        linkedRecordFieldIdToFieldsTitles: {},
        initialLinkedTableStates: {},
        formRecord: {
            type: 'edit',
            tableId: 'tbl_users',
            recordId: 'rec_member',
            data: { [linkId]: [] },
        },
    });
    const names =
        mode === 'missing'
            ? ['Second']
            : mode === 'hidden-field' || mode === 'hidden-view'
              ? ['First']
              : ['First', 'Second'];
    const rows = names.map((name) => ({
        id: 'rec_' + name,
        fields: { [primaryId]: name },
    }));
    const records = makePage(rows, mode === 'missing' ? 'cursor_more' : null);
    records.tableIdsToLinkedTableStates = {
        [tableId]: {
            airtableFields: [primary],
            recordIdsToAirtableRecords: Object.fromEntries(
                rows.map((row) => [row.id, row])
            ),
        },
    };
    const form = (id, embedded) => {
        const response = makeForm({
            childExtensionInfo: {
                accessType: { type: 'edit', childExtensionRecordId: id },
            },
        });
        const field = {
            fieldType: 'singleLineText',
            airtableField: primary,
            miniExtConfig: { readOnly: true },
        };
        Object.assign(response, {
            extensionId: embedded ? configuredChild : 'ext_root_form',
            workspaceId: portal.workspaceId,
        });
        Object.assign(response.payload, {
            extensionName: embedded ? 'Navigation child' : 'Root Form control',
            baseId: portal.payload.baseId,
            hasParentExtension: embedded,
            formRecord: {
                type: 'edit',
                recordId: id,
                tableId,
                data: { [primaryId]: (embedded ? 'Child ' : 'Root ') + id },
            },
            fieldIdsInForm: [primaryId],
            fieldIdsToSchemas: { [primaryId]: field },
            fieldNamesToSchemas: { Name: field },
            urlPrefilledFieldIds: [],
        });
        response.payload.publicFields.state.tableId = tableId;
        return response;
    };
    return {
        portal,
        records,
        rowIds: rows.map((row) => row.id),
        configuredChild,
        child: form(recordId, true),
        root: form(explicitRootId, false),
    };
}

const callsFor = (page) => page.evaluate(() => window.gridRecordProof.calls);
const ready = (page) =>
    page.waitForFunction(() => !document.getElementById('screen').inert);
async function exercise(browser, mode) {
    const context = await browser.newContext({
        viewport: { width: 1000, height: 780 },
        serviceWorkers: 'block',
    });
    const refused = [];
    const errors = [];
    try {
        await context.route('**/*', (route) => {
            const request = route.request();
            const url = new URL(request.url());
            const asset = url.origin === origin && assets.get(url.pathname);
            if (asset && request.method() === 'GET')
                return route.fulfill(asset);
            refused.push({ url: request.url(), method: request.method() });
            return route.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', (error) => errors.push(error.message));
        const data = fixtures(mode);
        const connectedShare = mode === 'other-share' ? otherShareId : shareId;
        const manual = mode === 'ordinary' || mode === 'other-share';
        await page.addInitScript(
            ({
                api,
                connectedShare,
                data,
                manual,
                mode,
                rootRoute,
                recordsRoute,
                recordId,
            }) => {
                const trace = {
                    calls: [],
                    clicks: [],
                    deliveries: [],
                    submits: [],
                };
                window.gridRecordProof = trace;
                window.fetch = async (input, options) => {
                    const url = new URL(
                        typeof input === 'string' || input instanceof URL
                            ? input
                            : input.url,
                        location.href
                    );
                    const route = url.searchParams.get('route') ?? url.pathname;
                    const body = JSON.parse(options?.body ?? '{}');
                    const child =
                        body.childExtensionInfo?.accessType
                            ?.childExtensionRecordId;
                    trace.calls.push({
                        route,
                        child: child ?? null,
                        childExtensionId:
                            body.childExtensionInfo?.childExtensionId ?? null,
                        shareId: body.shareId ?? null,
                        recordId: body.recordId ?? null,
                        view: body.selectedCustomViewId ?? null,
                        cursor: body.airtableOffset ?? null,
                    });
                    if (url.origin !== api || options?.method !== 'POST')
                        throw Error('Unexpected Portal record link request');
                    if (route === recordsRoute) {
                        const first =
                            !trace.deliveries.length &&
                            window.releaseGridRead === undefined;
                        if (
                            first &&
                            (mode === 'owner-changed' ||
                                mode === 'cancelled-load')
                        )
                            await new Promise((resolve) => {
                                window.releaseGridRead = resolve;
                            });
                        trace.deliveries.push({
                            aborted: options.signal?.aborted ?? false,
                        });
                        return Response.json(data.records);
                    }
                    if (route !== rootRoute)
                        throw Error('Unexpected route ' + route);
                    if (!body.childExtensionInfo) {
                        if (body.shareId !== connectedShare)
                            throw Error(
                                'Unexpected root share ' + body.shareId
                            );
                        return Response.json(
                            mode === 'root-form' ? data.root : data.portal
                        );
                    }
                    if (
                        (mode === 'direct' || manual) &&
                        child === recordId &&
                        body.childExtensionInfo.childExtensionId ===
                            data.configuredChild
                    )
                        return Response.json(data.child);
                    throw Error('Unexpected record child ' + child);
                };
                document.addEventListener(
                    'click',
                    (event) => {
                        const button = event.target.closest('button');
                        if (button?.textContent.trim() === 'Open Form')
                            trace.clicks.push({
                                trusted: event.isTrusted,
                                row:
                                    button.closest('tr')?.dataset.recordId ??
                                    null,
                            });
                    },
                    true
                );
                document.addEventListener(
                    'submit',
                    (event) => {
                        if (event.target.closest('#screen'))
                            trace.submits.push(event.isTrusted);
                    },
                    true
                );
            },
            {
                api,
                connectedShare,
                data,
                manual,
                mode,
                rootRoute,
                recordsRoute,
                recordId,
            }
        );
        const url =
            origin +
            '/' +
            shareId +
            (mode === 'ordinary' ? '' : '?recordId=' + recordId);
        await page.goto(url);
        await page.locator('#api-origin').fill(api);
        await page.locator('#share-id').fill(connectedShare);
        if (mode === 'root-form')
            await page.locator('#record-id').fill(explicitRootId);
        await page
            .getByRole('button', { name: 'Connect and load', exact: true })
            .click();
        const screen = page.locator('#screen');
        const panel = screen.locator('[data-outer-form-panel]');
        const first = screen.getByRole('button', {
            name: 'Load records',
            exact: true,
        });
        let rows = [];
        let child = null;
        let closed = false;
        if (mode === 'root-form') {
            await screen
                .getByRole('heading', {
                    name: 'Root Form control',
                    exact: true,
                })
                .waitFor();
            await ready(page);
            assert.equal(
                await screen
                    .locator('[data-field-id="' + primaryId + '"]')
                    .inputValue(),
                'Root ' + explicitRootId
            );
            assert.equal(await panel.count(), 0);
            assert.deepEqual(
                (await callsFor(page)).map((call) => [
                    call.route,
                    call.child,
                    call.recordId,
                ]),
                [[rootRoute, null, explicitRootId]]
            );
        } else {
            await first.waitFor();
            await ready(page);
            assert.deepEqual(
                (await callsFor(page)).map((call) => [
                    call.route,
                    call.child,
                    call.recordId,
                ]),
                [[rootRoute, null, null]]
            );
            assert.equal(await panel.count(), 0);
            if (mode === 'view-changed')
                await screen
                    .getByRole('combobox', {
                        name: 'Configured view',
                        exact: true,
                    })
                    .selectOption('view_alternate');
            await first.click();
            if (mode === 'owner-changed' || mode === 'cancelled-load') {
                await page.waitForFunction(
                    () => typeof window.releaseGridRead === 'function'
                );
                if (mode === 'owner-changed')
                    await page.locator('#visitor').selectOption('B');
                else await page.locator('#cancel').click();
                await page.evaluate(() => window.releaseGridRead());
                await page.waitForFunction(
                    () => window.gridRecordProof.deliveries.length === 1
                );
                await ready(page);
                assert.equal(await panel.count(), 0);
                if (mode === 'owner-changed')
                    await page.locator('#reload').click();
                await first.waitFor();
                await ready(page);
                await first.click();
            }
            if (mode === 'direct') {
                const input = panel.locator(
                    '[data-field-id="' + primaryId + '"]'
                );
                await input.waitFor();
                child = await input.inputValue();
                assert.equal(child, 'Child ' + recordId);
                await ready(page);
                await panel
                    .getByRole('button', { name: 'Close', exact: true })
                    .click();
                closed = true;
            }
            const renderedRows = screen.locator('tr[data-record-id]');
            await renderedRows.first().waitFor();
            await ready(page);
            rows = await renderedRows.evaluateAll((all) =>
                all.map((row) => row.dataset.recordId)
            );
            assert.deepEqual(rows, data.rowIds);
            assert.equal(await panel.count(), 0);
            const expectedPages =
                mode === 'owner-changed' || mode === 'cancelled-load' ? 2 : 1;
            const pageReads = (await callsFor(page)).filter(
                (call) => call.route === recordsRoute
            );
            assert.equal(pageReads.length, expectedPages);
            for (const call of pageReads) {
                assert.equal(
                    call.view,
                    mode === 'view-changed' ? 'view_alternate' : 'view_pages'
                );
                assert.equal(call.cursor, null);
            }
            if (mode === 'missing')
                assert.equal(
                    await screen
                        .getByRole('button', { name: 'Next page', exact: true })
                        .isEnabled(),
                    true
                );
            if (manual) {
                assert.equal((await callsFor(page)).length, 2);
                await screen
                    .locator('tr[data-record-id="' + recordId + '"]')
                    .getByRole('button', { name: 'Open Form', exact: true })
                    .click();
                const input = panel.locator(
                    '[data-field-id="' + primaryId + '"]'
                );
                await input.waitFor();
                child = await input.inputValue();
                assert.equal(child, 'Child ' + recordId);
                await ready(page);
                await panel
                    .getByRole('button', { name: 'Close', exact: true })
                    .click();
                await renderedRows.first().waitFor();
                closed = true;
                assert.equal(await panel.count(), 0);
            }
        }
        const trace = await page.evaluate(() => window.gridRecordProof);
        const shape = trace.calls.map((call) => [call.route, call.child]);
        if (mode === 'root-form') assert.deepEqual(shape, [[rootRoute, null]]);
        else {
            const expected = [
                [rootRoute, null],
                [recordsRoute, null],
            ];
            if (mode === 'owner-changed') expected.push([rootRoute, null]);
            if (mode === 'owner-changed' || mode === 'cancelled-load')
                expected.push([recordsRoute, null]);
            if (mode === 'direct' || manual)
                expected.push([rootRoute, recordId]);
            assert.deepEqual(shape, expected);
        }
        assert.deepEqual(
            trace.clicks,
            mode === 'direct' || manual
                ? [{ trusted: manual, row: recordId }]
                : []
        );
        assert.deepEqual(trace.submits, []);
        if (mode === 'owner-changed' || mode === 'cancelled-load')
            assert.deepEqual(trace.deliveries, [
                { aborted: true },
                { aborted: false },
            ]);
        assert.equal(page.url(), url);
        await page.locator('#disconnect').click();
        assert.equal(
            await screen
                .locator('tr[data-record-id], [data-outer-form-panel]')
                .count(),
            0
        );
        assert.deepEqual(await callsFor(page), trace.calls);
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        return {
            mode,
            rows,
            child,
            closed,
            ...trace,
            refused,
            errors,
            disconnected: true,
        };
    } finally {
        await context.close();
    }
}

mkdirSync(output, { recursive: true });
const report = {
    source: manifest.source,
    ci: manifest.ci,
    package: manifest.package,
    manifestSha256: hash(manifestBytes),
    starterSha256: hash(assets.get('/main.js').body),
    cases: [],
};
const browser = await chromium.launch({
    executablePath: env.SDK_NATIVE_CHROMIUM,
    headless: true,
    chromiumSandbox: true,
    args: ['--disable-background-networking'],
});
try {
    report.chromium = browser.version();
    for (const mode of [
        'direct',
        'ordinary',
        'other-share',
        'hidden-field',
        'hidden-view',
        'missing',
        'view-changed',
        'owner-changed',
        'cancelled-load',
        'list',
        'root-form',
    ])
        report.cases.push(await exercise(browser, mode));
} finally {
    await browser.close();
    report.browserClosed = !browser.isConnected();
    writeFileSync(
        join(output, 'result.json'),
        JSON.stringify(report, null, 2) + '\n',
        { flag: 'wx' }
    );
}
console.log(
    `Installed Portal Grid record link: ${report.cases.length} Chromium cases passed.`
);
