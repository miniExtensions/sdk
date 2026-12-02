// Verify the shipped starter Grid links with hermetic trusted Chromium input.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkedKit } from './check-portal-view-loss-ci.mjs';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';
import {
    checkStarterGridEmail,
    checkStarterGridPhone,
} from './starter-grid-contact-browser-checks.mjs';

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
    assert.equal(receipt.bytes, bytes.length, path);
    let body = bytes;
    if (path.endsWith('/index.html')) {
        const html = bytes.toString('utf8');
        const bootstrap = 'src="./bootstrap.js"';
        assert.equal(html.split(bootstrap).length, 2);
        body = Buffer.from(html.replace(bootstrap, 'src="./main.js"'));
    }
    assets.set('/' + path, { body, contentType });
}

const fieldId = 'fld_button';
const neighbor = 'Unchanged neighbor';
const destination = 'https://grid-button.example.test/open';
const relative = '/grid-button-destination';
const cases = [
    {
        mode: 'popup',
        value: { label: 'Button', url: destination },
        editable: true,
        href: destination,
        target: '_blank',
        text: 'Button',
    },
    {
        mode: 'same-tab',
        value: { label: 'Open safe link', url: relative },
        openLinkType: '_self',
        href: relative,
        target: '_self',
        text: 'Open safe link',
    },
    { mode: 'empty', value: null, openLinkType: '_self', text: '' },
    {
        mode: 'unsafe',
        value: { label: '<img src=x>', url: 'javascript:void(0)' },
        text: '<img src=x>',
    },
    {
        mode: 'masked',
        value: { label: 'Masked action', url: destination },
        obscurePassword: true,
        text: '••••••••',
    },
    {
        mode: 'webhook',
        value: { label: 'Webhook action', url: destination },
        openLinkType: 'triggerWebhookPOST',
    },
];

function fixture({ value, editable, openLinkType, obscurePassword }) {
    const { makePortal, page } = portalRecipeFixtures;
    const loaded = makePortal();
    Object.assign(loaded.payload.fieldIdsToSchemas.fld_children.miniExtConfig, {
        layout: 'grid',
        disableInlineEdit: !editable,
        customViews: [
            {
                id: 'view_example',
                config: { name: 'Example view', layout: 'grid' },
            },
        ],
    });
    const details = [
        {
            fieldId,
            fieldName: 'Project action',
            miniExtConfig: { openLinkType, obscurePassword },
        },
        { fieldId: 'fldAdjacent', fieldName: 'Name', miniExtConfig: {} },
    ].map((detail) => ({
        ...detail,
        titleOverride: null,
        isHidden: false,
        fieldIsInEditingChildForm: false,
        childFormField: null,
    }));
    const rows = page(
        [
            {
                id: 'recProject',
                fields: { [fieldId]: value, fldAdjacent: neighbor },
            },
        ],
        null,
        { customViewDetailFields: { fld_children: details } }
    );
    rows.tableIdsToLinkedTableStates.tbl_children.airtableFields = [
        {
            id: fieldId,
            name: 'Project action',
            isComputed: true,
            isPrimaryField: false,
            description: '',
            config: { type: 'button', options: null },
        },
        {
            id: 'fldAdjacent',
            name: 'Name',
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'singleLineText', options: null },
        },
    ];
    return { loaded, rows };
}

async function exercise(browser, example) {
    const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        serviceWorkers: 'block',
    });
    const refused = [];
    const errors = [];
    const destinationRequests = [];
    let navigationArmed = false;
    let popups = 0;
    try {
        await context.route('**/*', (route) => {
            const request = route.request();
            const url = new URL(request.url());
            const asset = url.origin === origin && assets.get(url.pathname);
            if (asset && request.method() === 'GET')
                return route.fulfill(asset);
            if (navigationArmed && url.href === destination) {
                destinationRequests.push({
                    url: url.href,
                    method: request.method(),
                    navigation: request.isNavigationRequest(),
                    resource: request.resourceType(),
                });
                return route.fulfill({
                    contentType: 'text/html',
                    body: '<h1>Synthetic Grid Button destination</h1>',
                });
            }
            refused.push({ url: request.url(), method: request.method() });
            return route.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('popup', () => popups++);
        await page.addInitScript(
            ({ api, loaded, rows }) => {
                const trace = { routes: [], submits: 0, enter: 0, clicks: [] };
                window.gridButtonProof = trace;
                const expected = [
                    'fetchExtensionForEndUser',
                    'fetchRecordsForLinkedTableOnPortal',
                ];
                window.fetch = async (input, options) => {
                    const url = new URL(
                        typeof input === 'string' || input instanceof URL
                            ? input
                            : input.url,
                        location.href
                    );
                    const route = url.searchParams.get('route');
                    trace.routes.push(route ?? url.pathname);
                    if (
                        url.origin !== api ||
                        options?.method !== 'POST' ||
                        route !== expected[trace.routes.length - 1]
                    )
                        throw Error(`Unexpected Grid operation: ${route}`);
                    return Response.json(route === expected[0] ? loaded : rows);
                };
                document.addEventListener(
                    'submit',
                    (event) => {
                        if (!event.target.closest('#screen')) return;
                        trace.submits++;
                        event.preventDefault();
                    },
                    true
                );
                function actionLink(target) {
                    return target.closest?.(
                        'tr[data-record-id="recProject"] a'
                    );
                }
                document.addEventListener(
                    'keydown',
                    (event) => {
                        if (
                            event.key === 'Enter' &&
                            event.isTrusted &&
                            actionLink(event.target)
                        )
                            trace.enter++;
                    },
                    true
                );
                document.addEventListener(
                    'click',
                    (event) => {
                        const link = actionLink(event.target);
                        if (!link) return;
                        trace.clicks.push({
                            href: link.getAttribute('href'),
                            target: link.target,
                            trusted: event.isTrusted,
                            detail: event.detail,
                        });
                    },
                    true
                );
            },
            { api, ...fixture(example) }
        );
        const url = origin + '/starter/index.html';
        await page.goto(url);
        await page.locator('#api-origin').fill(api);
        await page.locator('#share-id').fill('share_example');
        await page.getByRole('button', { name: 'Connect and load' }).click();
        const load = page.getByRole('button', {
            name: 'Load records',
            exact: true,
        });
        await load.click();
        const screen = page.locator('#screen');
        const row = screen.locator('tr[data-record-id="recProject"]');
        await row.waitFor();
        await page.waitForFunction(
            () =>
                document.querySelector('#screen')?.getAttribute('aria-busy') ===
                'false'
        );
        const headers = await row
            .locator('xpath=ancestor::table')
            .locator('thead th')
            .allTextContents();
        const actionIndex = headers.indexOf('Project action');
        assert(actionIndex >= 0);
        assert.equal(headers[actionIndex + 1], 'Name');
        const action = row.locator('td').nth(actionIndex);
        const adjacent = row.locator('td').nth(actionIndex + 1);
        const link = action.locator('a[href]');
        const rowState = () =>
            row.evaluate((node, index) => {
                const screen = document.querySelector('#screen');
                return {
                    recordId: node.dataset.recordId,
                    selected: node.matches('[aria-selected="true"]'),
                    adjacent: [...node.cells[index].childNodes]
                        .filter((child) => child.nodeType === Node.TEXT_NODE)
                        .map((child) => child.textContent)
                        .join(''),
                    forms: screen.querySelectorAll(
                        'form, [data-outer-form-panel]'
                    ).length,
                    openForms: [...node.querySelectorAll('button')].filter(
                        (button) => button.textContent === 'Open Form'
                    ).length,
                };
            }, actionIndex + 1);
        const before = await rowState();
        assert.equal(before.recordId, 'recProject');
        assert.equal(before.selected, false);
        assert.equal(before.adjacent, neighbor);
        assert.equal(before.forms, 0);
        assert.equal(
            await action.locator('form, button, input, img').count(),
            0
        );
        const text = await action.textContent();
        if (example.text !== undefined) assert.equal(text, example.text);
        let anchor;
        let verifiedDestination;
        let retainedLink;
        if (example.href !== undefined) {
            assert.equal(await link.count(), 1);
            anchor = {
                href: await link.getAttribute('href'),
                target: await link.getAttribute('target'),
                rel: await link.getAttribute('rel'),
            };
            assert.deepEqual(anchor, {
                href: example.href,
                target: example.target,
                rel: 'noopener noreferrer',
            });
            retainedLink = await link.elementHandle();
        } else {
            assert.equal(await link.count(), 0);
        }
        if (example.mode === 'popup') {
            await load.focus();
            for (let i = 0; i < 18; i++) {
                await page.keyboard.press('Tab');
                if (
                    await link.evaluate(
                        (node) => document.activeElement === node
                    )
                )
                    break;
            }
            assert(
                await link.evaluate((node) => document.activeElement === node)
            );
            navigationArmed = true;
            const [popup] = await Promise.all([
                page.waitForEvent('popup', { timeout: 8000 }),
                page.keyboard.press('Enter'),
            ]);
            await popup
                .getByRole('heading', {
                    name: 'Synthetic Grid Button destination',
                })
                .waitFor();
            assert.equal(popup.url(), destination);
            assert.equal(
                await popup.evaluate(() => window.opener === null),
                true
            );
            verifiedDestination = popup.url();
            await popup.close();
            assert.equal(context.pages().length, 1);
        }
        const isPopup = example.mode === 'popup';
        assert.deepEqual(
            destinationRequests,
            isPopup
                ? [
                      {
                          url: destination,
                          method: 'GET',
                          navigation: true,
                          resource: 'document',
                      },
                  ]
                : []
        );
        assert.equal(popups, isPopup ? 1 : 0);
        assert.equal(page.url(), url);
        assert.deepEqual(await rowState(), before);
        assert.equal(await action.textContent(), text);
        const trace = await page.evaluate(() => window.gridButtonProof);
        assert.deepEqual(trace, {
            routes: [
                'fetchExtensionForEndUser',
                'fetchRecordsForLinkedTableOnPortal',
            ],
            submits: 0,
            enter: isPopup ? 1 : 0,
            clicks: isPopup
                ? [
                      {
                          href: destination,
                          target: '_blank',
                          trusted: true,
                          detail: 0,
                      },
                  ]
                : [],
        });
        await page.locator('#disconnect').click();
        assert.equal(await row.count(), 0);
        let retired;
        if (retainedLink) {
            retired = await retainedLink.evaluate((node) => ({
                connected: node.isConnected,
                href: node.getAttribute('href'),
            }));
            assert.deepEqual(retired, { connected: false, href: null });
            await retainedLink.dispose();
        }
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        return {
            mode: example.mode,
            text,
            anchor,
            row: before,
            ...trace,
            verifiedDestination,
            destinationRequests,
            popups,
            refused,
            errors,
            retired,
            disconnected: true,
        };
    } finally {
        await context.close();
    }
}

mkdirSync(dirname(output), { recursive: true });
mkdirSync(output);
const report = {
    source: manifest.source,
    ci: manifest.ci,
    package: manifest.package,
    manifestSha256: hash(manifestBytes),
    starterSha256: hash(assets.get('/starter/main.js').body),
    cases: [],
};
const phoneReport = { ...report, cases: [] };
const emailReport = { ...report, cases: [] };
const browser = await chromium.launch({
    executablePath: env.SDK_NATIVE_CHROMIUM,
    headless: true,
    chromiumSandbox: true,
    args: ['--disable-background-networking'],
});
try {
    report.chromium = browser.version();
    phoneReport.chromium = report.chromium;
    emailReport.chromium = report.chromium;
    for (const example of cases)
        report.cases.push(await exercise(browser, example));
    await checkStarterGridPhone(
        browser,
        { origin, api, assets },
        phoneReport.cases
    );
    await checkStarterGridEmail(
        browser,
        { origin, api, assets },
        emailReport.cases
    );
} finally {
    await browser.close();
    report.browserClosed = !browser.isConnected();
    writeFileSync(
        join(output, 'result.json'),
        JSON.stringify(report, null, 2) + '\n',
        { flag: 'wx' }
    );
    phoneReport.browserClosed = report.browserClosed;
    writeFileSync(
        join(output, 'phone-result.json'),
        JSON.stringify(phoneReport, null, 2) + '\n',
        { flag: 'wx' }
    );
    emailReport.browserClosed = report.browserClosed;
    writeFileSync(
        join(output, 'email-result.json'),
        JSON.stringify(emailReport, null, 2) + '\n',
        { flag: 'wx' }
    );
}
console.log(
    `Installed physical Portal Grid Button: ${report.cases.length} Chromium cases passed.`
);
console.log(
    `Installed read-only Portal Grid Phone: ${phoneReport.cases.length} Chromium cases passed.`
);
console.log(
    `Installed read-only Portal Grid Email: ${emailReport.cases.length} Chromium cases passed.`
);
