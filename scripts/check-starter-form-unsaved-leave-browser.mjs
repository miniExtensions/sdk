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
const pageUrl = origin + '/starter/index.html';
const assets = new Map([
    ['/favicon.ico', { body: Buffer.alloc(0), contentType: 'image/x-icon' }],
]);
for (const [path, contentType] of [
    ['starter/index.html', 'text/html'],
    ['starter/main.js', 'text/javascript'],
    ['starter/styles.css', 'text/css'],
    ['proof.css', 'text/css'],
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
    assets.set('/' + path, { body, contentType });
}

const tableId = 'tbl_complete_multiline_save';
const originalId = 'rec_complete_multiline_save';
const replacementId = 'rec_replacement';
const notesId = 'fld_notes';
const adjacentId = 'fld_adjacent';
const initial = 'Initial notes';
const replacement = 'Replacement notes';
const sentinel = 'Keep adjacent value';
const changed = '  <b>literal</b>\nsecond line 😀  ';
const { makeForm, makePortal } = portalRecipeFixtures;
function form(recordId) {
    const accessType =
        recordId == null
            ? { type: 'create' }
            : {
                  type: 'edit',
                  childExtensionRecordId: recordId,
              };
    const page = makeForm({ childExtensionInfo: { accessType } });
    const fields = [
        {
            fieldType: 'multilineText',
            airtableField: {
                id: notesId,
                name: 'Notes',
                isComputed: false,
                config: { type: 'multilineText' },
            },
            miniExtConfig: {
                characterLimit: 100,
                placeholderText: 'Add notes',
            },
        },
        {
            fieldType: 'singleLineText',
            airtableField: {
                id: adjacentId,
                name: 'Adjacent sentinel',
                isComputed: false,
                config: { type: 'singleLineText' },
            },
            miniExtConfig: {},
        },
    ];
    const data = {
        [notesId]: recordId === replacementId ? replacement : initial,
        [adjacentId]: sentinel,
    };
    Object.assign(page, {
        language: 'en',
        extensionId: 'ext_complete_multiline_save',
    });
    Object.assign(page.payload.publicFields.state, {
        tableId,
        enableFormComputeMode: false,
        enableCaptcha: false,
        saveFormProgress: false,
        ...(recordId === originalId
            ? {
                  afterFormSubmission: 'stay',
                  successMessageType: 'airtableField',
                  successMessageField: adjacentId,
                  successMessageDelay: 0,
              }
            : {}),
    });
    Object.assign(page.payload, {
        extensionName: 'Complete multiline Form witness',
        extensionAccessToken: 'm'.repeat(30),
        hasParentExtension: false,
        formRecord:
            recordId == null
                ? { type: 'create', data }
                : { type: 'edit', tableId, recordId, data },
        fieldIdsInForm: [notesId, adjacentId],
        fieldIdsToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.id, field])
        ),
        fieldNamesToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.name, field])
        ),
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return page;
}

async function fixture(browser, action, outcome = 'saved') {
    const context = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        serviceWorkers: 'block',
    });
    const refused = [],
        errors = [],
        dialogs = [];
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
        page.on('dialog', async (dialog) => {
            dialogs.push(dialog.type());
            await dialog.dismiss();
        });
        await page.addInitScript(
            ({ api, fixtures, tableId, originalId, notesId, outcome }) => {
                const trace = { routes: [], loads: [], saves: [], submits: [] };
                window.leaveProof = trace;
                const listeners = new Set();
                const add = window.addEventListener.bind(window);
                const remove = window.removeEventListener.bind(window);
                window.addEventListener = (name, listener, options) => {
                    if (name === 'beforeunload') listeners.add(listener);
                    add(name, listener, options);
                };
                window.removeEventListener = (name, listener, options) => {
                    if (name === 'beforeunload') listeners.delete(listener);
                    remove(name, listener, options);
                };
                // Deliberately synthetic. Observe cancellation and any legacy write
                // independently of Chromium's native prompt and text.
                window.inspectLeave = (cancelable) => {
                    const event = new Event('beforeunload', { cancelable });
                    Object.defineProperty(event, 'returnValue', {
                        configurable: true,
                        writable: true,
                        value: undefined,
                    });
                    const dispatchReturned = window.dispatchEvent(event);
                    return {
                        prevented: event.defaultPrevented,
                        dispatchReturned,
                        returnValue: event.returnValue ?? null,
                        trusted: event.isTrusted,
                        listeners: listeners.size,
                        requests: [...trace.routes],
                    };
                };
                window.fetch = async (input, options) => {
                    const url = new URL(
                        typeof input === 'string' || input instanceof URL
                            ? input
                            : input.url,
                        location.href
                    );
                    const route = url.searchParams.get('route') ?? url.pathname;
                    trace.routes.push(route);
                    if (url.origin === api && options?.method === 'POST') {
                        const body = JSON.parse(options.body);
                        if (route === 'fetchExtensionForEndUser') {
                            trace.loads.push({
                                shareId: body.shareId,
                                recordId: body.recordId ?? null,
                            });
                            const key =
                                body.shareId === 'shr_portal'
                                    ? 'portal'
                                    : (body.recordId ?? 'create');
                            if (Object.hasOwn(fixtures, key))
                                return Response.json(fixtures[key]);
                        }
                        if (route === 'saveForm') {
                            trace.saves.push({
                                record: body.formRecord,
                                dirty: body.formFieldIdsWithUnsavedChanges,
                            });
                            await new Promise((resolve) => {
                                window.settleLeaveSave = resolve;
                            });
                            if (outcome === 'validation-error')
                                return Response.json({
                                    type: 'error',
                                    formErrors: {
                                        [notesId]:
                                            'Correct Notes before saving.',
                                    },
                                    formValidationErrors: [],
                                });
                            if (outcome === 'transport-error')
                                throw Error('Synthetic unknown Save outcome.');
                            return Response.json({
                                type: 'saved',
                                tableId,
                                record: {
                                    id: originalId,
                                    fields: body.formRecord.data,
                                },
                                context: { type: 'direct-url' },
                                loggedInUserRecord: null,
                            });
                        }
                    }
                    throw Error('Unexpected leave-proof route ' + route);
                };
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
                tableId,
                originalId,
                notesId,
                outcome,
                fixtures: {
                    [originalId]: form(originalId),
                    [replacementId]: form(replacementId),
                    create: form(null),
                    portal: makePortal(),
                },
            }
        );
        await page.goto(pageUrl);
        await page.locator('#api-origin').fill(api);
        const result = await action(page);
        assert.equal(page.url(), pageUrl);
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        assert.deepEqual(dialogs, []);
        return { ...result, refused, errors, dialogs, disconnected: true };
    } finally {
        await context.close();
    }
}

async function connect(
    page,
    recordId,
    shareId = 'shr_complete_multiline_save'
) {
    await page.locator('#share-id').fill(shareId);
    await page.locator('#record-id').fill(recordId ?? '');
    await page
        .getByRole('button', { name: 'Connect and load', exact: true })
        .click();
}
const notes = (page) =>
    page.locator('#screen textarea[data-field-id="' + notesId + '"]');
const adjacent = (page) =>
    page.locator('#screen input[data-field-id="' + adjacentId + '"]');
async function inspect(page, warns, listeners, requests, cancelable = true) {
    const result = await page.evaluate(
        (cancelable) => window.inspectLeave(cancelable),
        cancelable
    );
    assert.deepEqual(result, {
        prevented: warns,
        dispatchReturned: !warns,
        returnValue: warns ? 'true' : null,
        trusted: false,
        listeners,
        requests,
    });
    return result;
}
const originalLoad = ['fetchExtensionForEndUser'];
const afterSave = [...originalLoad, 'saveForm'];

async function editLifecycle(page) {
    await connect(page, originalId);
    await notes(page).waitFor();
    assert.equal(await notes(page).inputValue(), initial);
    const clean = await inspect(page, false, 1, originalLoad);
    await notes(page).fill(changed);
    const dirty = await inspect(page, true, 1, originalLoad);
    const noncancelable = await inspect(page, false, 1, originalLoad, false);
    assert.equal(await notes(page).inputValue(), changed);
    assert.equal(await adjacent(page).inputValue(), sentinel);
    const old = await notes(page).elementHandle();
    assert(old);
    const save = page
        .locator('#screen')
        .getByRole('button', { name: 'Save', exact: true });
    await save.click();
    await page.waitForFunction(() => window.leaveProof.saves.length === 1);
    const pending = await inspect(page, false, 1, afterSave);
    await page.evaluate(() => window.settleLeaveSave());
    await page.waitForFunction((before) => !before.isConnected, old);
    await old.dispose();
    await notes(page).waitFor();
    await save.waitFor();
    assert.equal(await save.isEnabled(), true);
    assert.equal(await notes(page).inputValue(), changed);
    assert.equal(await adjacent(page).inputValue(), sentinel);
    const settled = await inspect(page, false, 1, afterSave);
    await notes(page).fill('Dirty original again');
    const redirtied = await inspect(page, true, 1, afterSave);
    await connect(page, replacementId);
    await page.waitForFunction(
        ([selector, value]) =>
            document.querySelector(selector)?.value === value,
        ['#screen textarea[data-field-id="' + notesId + '"]', replacement]
    );
    const replacementRoutes = [...afterSave, ...originalLoad];
    const freshReplacement = await inspect(page, false, 1, replacementRoutes);
    await notes(page).fill('Only the replacement is dirty');
    const dirtyReplacement = await inspect(page, true, 1, replacementRoutes);
    await page.locator('#disconnect').click();
    assert.equal(await notes(page).count(), 0);
    const disconnected = await inspect(page, false, 0, replacementRoutes);
    const trace = await page.evaluate(() => window.leaveProof);
    assert.deepEqual(
        trace.loads,
        [originalId, replacementId].map((recordId) => ({
            shareId: 'shr_complete_multiline_save',
            recordId,
        }))
    );
    assert.deepEqual(trace.submits, [true]);
    assert.deepEqual(trace.saves, [
        {
            record: {
                type: 'edit',
                recordId: originalId,
                tableId,
                data: { [notesId]: changed, [adjacentId]: sentinel },
            },
            dirty: [notesId],
        },
    ]);
    return {
        mode: 'edit-lifecycle',
        clean,
        dirty,
        noncancelable,
        pending,
        settled,
        redirtied,
        freshReplacement,
        dirtyReplacement,
        afterDisconnect: disconnected,
        ...trace,
    };
}

async function otherScreens(page) {
    await connect(page, null);
    await notes(page).waitFor();
    await notes(page).fill(changed);
    const create = await inspect(page, false, 0, originalLoad);
    assert.equal(await notes(page).inputValue(), changed);
    assert.equal(await adjacent(page).inputValue(), sentinel);
    await connect(page, null, 'shr_portal');
    await page
        .locator('#screen')
        .getByRole('button', { name: 'Load records', exact: true })
        .waitFor();
    assert.equal(await notes(page).count(), 0);
    const portalRoutes = [...originalLoad, ...originalLoad];
    const portal = await inspect(page, false, 0, portalRoutes);
    await page.locator('#disconnect').click();
    const trace = await page.evaluate(() => window.leaveProof);
    assert.deepEqual(trace.loads, [
        { shareId: 'shr_complete_multiline_save', recordId: null },
        { shareId: 'shr_portal', recordId: null },
    ]);
    assert.deepEqual(trace.saves, []);
    assert.deepEqual(trace.submits, []);
    return { mode: 'out-of-scope', create, portal, ...trace };
}

async function rejectedSave(page, outcome) {
    await connect(page, originalId);
    await notes(page).waitFor();
    await notes(page).fill(changed);
    const dirty = await inspect(page, true, 1, originalLoad);
    const screen = page.locator('#screen');
    await screen.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForFunction(() => window.leaveProof.saves.length === 1);
    const pending = await inspect(page, false, 1, afterSave);
    await page.evaluate(() => window.settleLeaveSave());
    const validation = outcome === 'validation-error';
    const error = validation
        ? 'Correct Notes before saving.'
        : 'We could not confirm the earlier attempt. It may have completed. Check the latest requests before taking another action.';
    await screen.getByText(error, { exact: true }).first().waitFor();
    await page.waitForFunction(
        () => !document.getElementById('reload').disabled
    );
    assert.equal(await notes(page).inputValue(), changed);
    assert.equal(await adjacent(page).inputValue(), sentinel);
    const afterError = await inspect(page, false, 1, afterSave);
    let afterEdit = null;
    let afterReload = null;
    if (validation) {
        const revised = 'A later edit while validation remains visible';
        await notes(page).fill(revised);
        assert.equal(await notes(page).inputValue(), revised);
        assert.equal(
            await screen.getByText(error, { exact: true }).first().isVisible(),
            true
        );
        afterEdit = await inspect(page, false, 1, afterSave);
        const old = await notes(page).elementHandle();
        assert(old);
        await page.locator('#reload').click();
        await page.waitForFunction((before) => !before.isConnected, old);
        await old.dispose();
        await notes(page).waitFor();
        await page.waitForFunction(
            () => !document.getElementById('reload').disabled
        );
        assert.equal(await screen.getByText(error, { exact: true }).count(), 0);
        await notes(page).fill('Fresh accepted edit after reload');
        afterReload = await inspect(page, true, 1, [
            ...afterSave,
            ...originalLoad,
        ]);
    }
    await page.locator('#disconnect').click();
    assert.equal(await notes(page).count(), 0);
    const trace = await page.evaluate(() => window.leaveProof);
    assert.deepEqual(
        trace.loads,
        Array(validation ? 2 : 1).fill({
            shareId: 'shr_complete_multiline_save',
            recordId: originalId,
        })
    );
    assert.deepEqual(trace.submits, [true]);
    assert.deepEqual(trace.saves, [
        {
            record: {
                type: 'edit',
                recordId: originalId,
                tableId,
                data: { [notesId]: changed, [adjacentId]: sentinel },
            },
            dirty: [notesId],
        },
    ]);
    const disconnected = await inspect(page, false, 0, trace.routes);
    return {
        mode: outcome,
        dirty,
        pending,
        afterError,
        afterEdit,
        afterReload,
        afterDisconnect: disconnected,
        ...trace,
    };
}

mkdirSync(output, { recursive: true });
const report = {
    source: manifest.source,
    ci: manifest.ci,
    package: manifest.package,
    manifestSha256: hash(manifestBytes),
    starterSha256: hash(assets.get('/starter/main.js').body),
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
    for (const action of [editLifecycle, otherScreens])
        report.cases.push(await fixture(browser, action));
    for (const outcome of ['validation-error', 'transport-error'])
        report.cases.push(
            await fixture(
                browser,
                (page) => rejectedSave(page, outcome),
                outcome
            )
        );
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
    `Installed Form leave warning: ${report.cases.length} Chromium scenarios passed.`
);
