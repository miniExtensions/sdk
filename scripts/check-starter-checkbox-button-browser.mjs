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

const approvalId = 'fld_approval';
const siblingId = 'fld_visible';
const adjacentId = 'fld_adjacent';
const recordId = 'rec_checkbox_A';
const tableId = 'tbl_checkbox_intent';
const adjacentText = 'Keep adjacent draft';
function fixture(mode) {
    const { makeForm } = portalRecipeFixtures;
    const requiredNavigation = mode === 'required-navigation';
    const page = makeForm({
        childExtensionInfo: {
            accessType: { type: 'edit', childExtensionRecordId: recordId },
        },
    });
    const field = (id, name, type, miniExtConfig) => ({
        fieldType: type,
        airtableField: {
            id,
            name,
            description: '',
            isComputed: false,
            isPrimaryField: false,
            config: {
                type,
                options:
                    type === 'checkbox'
                        ? { color: 'blueBright', icon: 'check' }
                        : null,
            },
        },
        miniExtConfig,
    });
    const fields = [
        field(approvalId, 'Approved', 'checkbox', {
            checkboxStyle: mode === 'box' ? 'checkbox' : 'button',
            checkedStateLabel: mode === 'fallback-caption' ? '  ' : 'Enabled',
            uncheckedStateLabel: mode === 'fallback-caption' ? '' : 'Disabled',
            required: requiredNavigation,
            readOnly: mode === 'readonly',
        }),
        field(siblingId, 'Show approval', 'checkbox', {}),
        field(
            adjacentId,
            'Adjacent',
            'singleLineText',
            requiredNavigation ? { headerSectionTitle: 'Details' } : {}
        ),
    ];
    Object.assign(page, { language: 'en', extensionId: 'ext_checkbox_intent' });
    Object.assign(page.payload.publicFields.state, {
        tableId,
        enableFormComputeMode: mode === 'compute',
        enableCaptcha: false,
        autoSubmitAfterPrefill: mode === 'auto-submit',
    });
    if (requiredNavigation)
        page.payload.publicFields.state.multiPageFormMode = 'multi-page';
    const data = {
        [approvalId]: null,
        [siblingId]: true,
        [adjacentId]: adjacentText,
    };
    Object.assign(page.payload, {
        extensionName: 'Checkbox intent Form',
        extensionAccessToken: 'c'.repeat(30),
        hasParentExtension: false,
        formRecord:
            mode === 'create'
                ? { type: 'create', tableId, data }
                : { type: 'edit', tableId, recordId, data },
        fieldIdsInForm: fields.map(({ airtableField }) => airtableField.id),
        fieldIdsToSchemas: Object.fromEntries(
            fields.map((f) => [f.airtableField.id, f])
        ),
        fieldNamesToSchemas: Object.fromEntries(
            fields.map((f) => [f.airtableField.name, f])
        ),
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return page;
}

async function exercise(browser, mode) {
    const width = mode === 'fallback-caption' ? 375 : 1280;
    const context = await browser.newContext({
        viewport: { width, height: 720 },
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
        await page.addInitScript(
            ({ api, loaded, mode, recordId, tableId }) => {
                const trace = {
                    routes: [],
                    saves: [],
                    formSubmits: [],
                    checkboxClicks: [],
                    stockLabelClicks: [],
                };
                window.checkboxProof = trace;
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
                        if (route === 'fetchExtensionForEndUser')
                            return Response.json(loaded);
                        if (route === 'saveForm' && mode === 'button') {
                            const body = JSON.parse(options.body);
                            trace.saves.push({
                                record: body.formRecord,
                                dirty: body.formFieldIdsWithUnsavedChanges,
                            });
                            return Response.json({
                                type: 'saved',
                                tableId,
                                record: {
                                    id: recordId,
                                    fields: body.formRecord.data,
                                },
                                loggedInUserRecord: null,
                                context: { type: 'direct-url' },
                            });
                        }
                    }
                    throw Error('Unexpected Checkbox fixture route ' + route);
                };
                document.addEventListener(
                    'submit',
                    (event) => {
                        if (event.target.closest('#screen'))
                            trace.formSubmits.push(event.isTrusted);
                    },
                    true
                );
                document.addEventListener(
                    'click',
                    (event) => {
                        if (
                            event.target instanceof HTMLLabelElement &&
                            event.target.control?.dataset.fieldId ===
                                'fld_approval'
                        )
                            trace.stockLabelClicks.push(event.isTrusted);
                        const field = event.target.closest(
                            '[data-field-id="fld_approval"]'
                        );
                        if (field)
                            trace.checkboxClicks.push({
                                trusted: event.isTrusted,
                                detail: event.detail,
                                tag: field.tagName,
                                type: field.type,
                            });
                    },
                    true
                );
            },
            { api, loaded: fixture(mode), mode, recordId, tableId }
        );
        const url = origin + '/starter/index.html';
        await page.goto(url);
        await page.locator('#api-origin').fill(api);
        await page.locator('#share-id').fill('shr_checkbox_intent');
        await page
            .getByRole('button', { name: 'Connect and load', exact: true })
            .click();
        const screen = page.locator('#screen');
        const approval = screen.locator(`[data-field-id="${approvalId}"]`);
        const adjacent = screen.getByRole('textbox', {
            name: 'Adjacent',
            exact: true,
        });
        const sibling = screen.locator(`input[data-field-id="${siblingId}"]`);
        await approval.waitFor();
        const activeButton = !['box', 'readonly', 'create'].includes(mode);
        const observations = [];
        if (activeButton) {
            const group = screen.getByRole('group', {
                name: 'Approved',
                exact: true,
            });
            const title = group.getByText('Approved', { exact: true });
            const state = group.locator('button[data-field-id="fld_approval"]');
            assert.equal(await group.locator('label').count(), 0);
            assert.equal(
                await group.getAttribute('aria-labelledby'),
                await title.getAttribute('id')
            );
            assert.equal(await group.getByRole('checkbox').count(), 0);
            assert.equal(await state.getAttribute('type'), 'button');
            const read = async (pressed) => {
                const name =
                    mode === 'fallback-caption'
                        ? String(pressed)
                        : pressed
                          ? 'Enabled'
                          : 'Disabled';
                assert.equal(
                    await group
                        .getByRole('button', { name, exact: true })
                        .count(),
                    1
                );
                assert.equal(await state.textContent(), name);
                assert.equal(
                    await state.getAttribute('aria-pressed'),
                    String(pressed)
                );
                observations.push({ name, pressed });
            };
            await read(false);
            if (mode === 'required-navigation') {
                assert.equal(await adjacent.isVisible(), false);
                const next = screen.getByRole('button', {
                    name: 'Next',
                    exact: true,
                });
                await next.click();
                const summary = screen.getByRole('alert').filter({
                    hasText: 'Please correct the following fields:',
                });
                await summary.waitFor();
                const link = summary.getByRole('link', {
                    name: 'Approved',
                    exact: true,
                });
                await link.evaluate((anchor) => {
                    const events = [];
                    window.checkboxProof.summaryEvents = events;
                    anchor.addEventListener('focus', (event) =>
                        events.push({
                            type: event.type,
                            trusted: event.isTrusted,
                        })
                    );
                    anchor.addEventListener('keydown', (event) =>
                        events.push({
                            type: event.type,
                            key: event.key,
                            trusted: event.isTrusted,
                        })
                    );
                    anchor.addEventListener('click', (event) =>
                        events.push({
                            type: event.type,
                            detail: event.detail,
                            trusted: event.isTrusted,
                            defaultPrevented: event.defaultPrevented,
                        })
                    );
                });
                for (let step = 0; step < 16; step++) {
                    await page.keyboard.press('Tab');
                    if (
                        await link.evaluate(
                            (anchor) => anchor === document.activeElement
                        )
                    )
                        break;
                }
                assert.equal(
                    await link.evaluate(
                        (anchor) => anchor === document.activeElement
                    ),
                    true
                );
                await page.keyboard.press('Enter');
                assert.equal(
                    await state.evaluate(
                        (control) => control === document.activeElement
                    ),
                    true
                );
                await read(false);
                assert.equal(await adjacent.isVisible(), false);
                assert.equal(await summary.isVisible(), true);
                assert.equal(page.url(), url);
                const afterSummary = await page.evaluate(
                    () => window.checkboxProof
                );
                assert.deepEqual(afterSummary.summaryEvents, [
                    { type: 'focus', trusted: true },
                    { type: 'keydown', key: 'Enter', trusted: true },
                    {
                        type: 'click',
                        detail: 0,
                        trusted: true,
                        defaultPrevented: true,
                    },
                ]);
                assert.deepEqual(afterSummary.checkboxClicks, []);
                assert.deepEqual(afterSummary.formSubmits, []);
                assert.deepEqual(afterSummary.saves, []);
                assert.deepEqual(afterSummary.routes, [
                    'fetchExtensionForEndUser',
                ]);
                await page.keyboard.press('Space');
                await read(true);
                await next.click();
                await adjacent.waitFor();
                assert.equal(await summary.count(), 0);
                observations.push({
                    focusedFromSummary: true,
                    afterSummary: {
                        routes: afterSummary.routes,
                        submits: afterSummary.formSubmits,
                        activeName: 'Disabled',
                        pressed: false,
                        onApprovalPage: true,
                    },
                    reachedDetails: true,
                });
            } else if (mode !== 'fallback-caption') {
                await state.click();
                await read(true);
                await title.click();
                await read(true);
                await state.click();
                await read(false);
            } else {
                await state.focus();
                await page.keyboard.press('Space');
                await read(true);
                await page.keyboard.press('Enter');
                await read(false);
            }
        } else {
            const box = screen.getByRole('checkbox', {
                name: 'Approved',
                exact: true,
            });
            assert.equal(
                await screen
                    .getByRole('group', { name: 'Approved', exact: true })
                    .count(),
                0
            );
            assert.equal(await box.isChecked(), false);
            observations.push({
                name: 'Approved',
                checked: false,
                disabled: await box.isDisabled(),
            });
            if (mode === 'box') {
                const label = box.locator('xpath=ancestor::label');
                await label.scrollIntoViewIfNeeded();
                const titlePoint = await label.evaluate((element) => {
                    const title = element.firstChild;
                    if (
                        title?.nodeType !== Node.TEXT_NODE ||
                        title.textContent !== 'Approved'
                    )
                        throw Error('Missing stock checkbox title.');
                    const range = document.createRange();
                    range.selectNodeContents(title);
                    const { x, y, width, height } =
                        range.getBoundingClientRect();
                    const point = { x: x + width / 2, y: y + height / 2 };
                    if (document.elementFromPoint(point.x, point.y) !== element)
                        throw Error(
                            'Stock checkbox title was outside the click area.'
                        );
                    return point;
                });
                await page.mouse.click(titlePoint.x, titlePoint.y);
                assert.equal(await box.isChecked(), true);
                observations.push({ name: 'Approved', checked: true });
            }
            if (mode === 'readonly') assert.equal(await box.isDisabled(), true);
        }
        assert.equal(await sibling.isChecked(), true);
        assert.equal(await adjacent.inputValue(), adjacentText);
        const before = await page.evaluate(() => window.checkboxProof);
        assert.deepEqual(before.routes, ['fetchExtensionForEndUser']);
        assert.deepEqual(before.saves, []);
        assert.deepEqual(before.formSubmits, []);
        assert.deepEqual(before.stockLabelClicks, mode === 'box' ? [true] : []);
        if (activeButton && mode !== 'fallback-caption')
            assert.deepEqual(
                before.checkboxClicks,
                Array(mode === 'required-navigation' ? 1 : 2).fill({
                    trusted: true,
                    detail: mode === 'required-navigation' ? 0 : 1,
                    tag: 'BUTTON',
                    type: 'button',
                })
            );
        if (mode === 'button') {
            await screen
                .getByRole('button', { name: 'Save', exact: true })
                .click();
            await page.waitForFunction(
                () => window.checkboxProof.saves.length === 1
            );
        }
        const trace = await page.evaluate(() => window.checkboxProof);
        assert.deepEqual(
            trace.routes,
            mode === 'button'
                ? ['fetchExtensionForEndUser', 'saveForm']
                : ['fetchExtensionForEndUser']
        );
        assert.deepEqual(trace.formSubmits, mode === 'button' ? [true] : []);
        assert.deepEqual(
            trace.saves,
            mode === 'button'
                ? [
                      {
                          record: {
                              type: 'edit',
                              tableId,
                              recordId,
                              data: {
                                  [approvalId]: false,
                                  [siblingId]: true,
                                  [adjacentId]: adjacentText,
                              },
                          },
                          dirty: [approvalId],
                      },
                  ]
                : []
        );
        if (mode === 'fallback-caption')
            assert.deepEqual(
                trace.checkboxClicks,
                Array(2).fill({
                    trusted: true,
                    detail: 0,
                    tag: 'BUTTON',
                    type: 'button',
                })
            );
        assert.equal(page.url(), url);
        await page.locator('#disconnect').click();
        assert.equal(await approval.count(), 0);
        assert.deepEqual(
            await page.evaluate(() => window.checkboxProof.routes),
            trace.routes
        );
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        return {
            mode,
            width,
            observations,
            routesBeforeSave: before.routes,
            sibling: true,
            adjacent: adjacentText,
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
    for (const mode of [
        'button',
        'fallback-caption',
        'box',
        'readonly',
        'create',
        'compute',
        'auto-submit',
        'required-navigation',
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
    `Installed root Checkbox Button: ${report.cases.length} Chromium cases passed.`
);
