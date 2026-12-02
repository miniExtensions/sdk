// Replay the shipped browser starter in sandboxed Chromium with synthetic data.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkedKit } from './check-portal-view-loss-ci.mjs';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const env = process.env;
const [proofPath, outputPath] = process.argv.slice(2);
const proof = resolve(proofPath ?? env.SDK_NATIVE_PROOF_DIR);
const output = resolve(outputPath ?? env.SDK_NATIVE_RESULT_DIR);
const chrome = env.SDK_NATIVE_CHROMIUM;
assert(chrome, 'Select the installed Chromium executable');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = readFileSync(join(proof, 'manifest.json'));
const manifest = JSON.parse(manifestBytes);
assert.equal(manifest.schemaVersion, 1);
assert.equal(manifest.provenance.actualPackedStarterBuildReused, true);
if (env.GITHUB_ACTIONS === 'true') {
    assert.equal(proofPath, undefined);
    const kit = checkedKit(env, env.SDK_NATIVE_PACKAGE_DIR);
    assert.deepEqual(manifest.source, kit.source);
    const { node, ...ci } = kit.ci;
    assert.deepEqual(manifest.ci, ci);
    for (const [key, value] of Object.entries(manifest.package))
        assert.equal(value, kit.package[key]);
    assert.equal(manifest.package.sha256, kit.package.sha256);
}

const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const assets = new Map();
for (const [path, contentType] of [
    ['starter/index.html', 'text/html'],
    ['starter/main.js', 'text/javascript'],
    ['starter/styles.css', 'text/css'],
    ['proof.css', 'text/css'],
]) {
    const bytes = readFileSync(join(proof, path));
    const receipt = manifest.outputs.find((entry) => entry.path === path);
    assert.equal(receipt?.sha256, hash(bytes), path);
    assert.equal(receipt.bytes, bytes.length, path);
    let body = bytes;
    if (path === 'starter/index.html') {
        // Replace the generated fixture's scenario bootstrap. Serve exact shipped JS.
        const html = bytes.toString('utf8');
        const bootstrap = 'src="./bootstrap.js"';
        assert.equal(html.split(bootstrap).length, 2);
        body = Buffer.from(html.replace(bootstrap, 'src="./main.js"'));
    }
    assets.set('/' + path, { body, contentType });
}
assets.set('/favicon.ico', {
    body: Buffer.alloc(0),
    contentType: 'image/x-icon',
});

const creator = {
    id: 'usr-created-by-retired',
    name: '<Literal creator>',
    email: 'creator@example.invalid',
    profilePicUrl: '/synthetic-avatar.png',
};
const { name: literal, ...nameless } = creator;
function form(value) {
    const loaded = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: { type: 'edit', childExtensionRecordId: 'rec_creator' },
        },
    });
    const creatorSchema = {
        fieldType: 'createdBy',
        airtableField: {
            id: 'fld_creator',
            name: 'Record creator',
            isComputed: true,
            isPrimaryField: false,
            config: { type: 'createdBy', options: { choices: [] } },
        },
        miniExtConfig: {},
    };
    const nameSchema = {
        fieldType: 'singleLineText',
        airtableField: {
            id: 'fld_name',
            name: 'Name',
            isComputed: false,
            config: { type: 'singleLineText', options: null },
        },
    };
    Object.assign(loaded, { language: 'en', themeColor: 'blue' });
    Object.assign(loaded.payload.publicFields.state, {
        multiPageFormMode: 'one-page',
        enableFormComputeMode: false,
    });
    Object.assign(loaded.payload, {
        hasParentExtension: false,
        fieldIdsInForm: ['fld_creator', 'fld_name'],
        fieldIdsToSchemas: { fld_creator: creatorSchema, fld_name: nameSchema },
        fieldNamesToSchemas: {
            'Record creator': creatorSchema,
            Name: nameSchema,
        },
        formRecord: {
            type: 'edit',
            recordId: 'rec_creator',
            tableId: 'tbl_children',
            data: { fld_creator: value, fld_name: 'Keep draft' },
        },
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return loaded;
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
const browser = await chromium.launch({
    executablePath: chrome,
    headless: true,
    chromiumSandbox: true,
    args: ['--disable-background-networking'],
});
try {
    report.chromium = browser.version();
    for (const [width, height] of [
        [375, 780],
        [1280, 720],
    ]) {
        for (const [value, expected] of [
            [creator, literal],
            [nameless, nameless.email],
        ]) {
            const context = await browser.newContext({
                viewport: { width, height },
                serviceWorkers: 'block',
            });
            const refused = [];
            const errors = [];
            try {
                await context.route('**/*', (route) => {
                    const { origin: requestOrigin, pathname } = new URL(
                        route.request().url()
                    );
                    const asset =
                        requestOrigin === origin && assets.get(pathname);
                    if (asset && route.request().method() === 'GET')
                        return route.fulfill(asset);
                    refused.push(pathname);
                    return route.abort();
                });
                const page = await context.newPage();
                page.setDefaultTimeout(10000);
                page.on('pageerror', (error) => errors.push(error.message));
                await page.addInitScript(
                    ({ api, loaded }) => {
                        const receipt = {
                            routes: [],
                            formSubmits: 0,
                            trustedTabs: 0,
                        };
                        window.creatorReceipt = receipt;
                        window.fetch = async (input, options) => {
                            const url = new URL(
                                typeof input === 'string' ||
                                input instanceof URL
                                    ? input
                                    : input.url,
                                location.href
                            );
                            const route = url.searchParams.get('route');
                            receipt.routes.push(route);
                            if (
                                url.origin !== api ||
                                options?.method !== 'POST' ||
                                route !== 'fetchExtensionForEndUser' ||
                                receipt.routes.length !== 1
                            )
                                throw new Error(
                                    `Unexpected SDK fetch: ${route}`
                                );
                            const { context, shareId, recordId } = JSON.parse(
                                options.body
                            );
                            if (
                                context?.type !== 'direct-url' ||
                                shareId !== 'share_example' ||
                                recordId !== 'rec_creator'
                            )
                                throw new Error('Unexpected Form load input');
                            return Response.json(loaded);
                        };
                        document.addEventListener(
                            'submit',
                            (event) => {
                                if (!event.target.closest('#screen')) return;
                                receipt.formSubmits++;
                                event.preventDefault();
                            },
                            true
                        );
                        document.addEventListener(
                            'keydown',
                            (event) => {
                                if (event.key === 'Tab' && event.isTrusted)
                                    receipt.trustedTabs++;
                            },
                            true
                        );
                    },
                    { api, loaded: form(value) }
                );
                await page.goto(origin + '/starter/index.html');
                await page.locator('#api-origin').fill(api);
                await page.locator('#share-id').fill('share_example');
                await page.locator('#record-id').fill('rec_creator');
                await page
                    .getByRole('button', { name: 'Connect and load' })
                    .click();
                const name = page.locator(
                    '#screen input[data-field-id="fld_name"]'
                );
                await name.waitFor();
                await page.waitForFunction(
                    () =>
                        document
                            .querySelector('#screen')
                            ?.getAttribute('aria-busy') === 'false'
                );
                assert.equal(await name.inputValue(), 'Keep draft');
                const answer = page.locator(
                    '#screen p[data-field-id="fld_creator"]'
                );
                const label = page
                    .locator('#screen')
                    .getByText(expected, { exact: true });
                assert.equal(await label.count(), 1);
                assert.equal(await answer.textContent(), expected);
                assert.equal(await label.isVisible(), true);
                assert.deepEqual(
                    await answer.evaluate((element) => ({
                        children: element.childElementCount,
                        controls: element.parentElement.querySelectorAll(
                            'a, button, select, input, textarea, img, [tabindex]'
                        ).length,
                    })),
                    { children: 0, controls: 0 }
                );
                const screen = await page.locator('#screen').innerText();
                assert(!screen.includes(creator.id));
                assert(!screen.includes(creator.profilePicUrl));
                if (expected === literal)
                    assert(!screen.includes(creator.email));
                await page.locator('#logout').focus();
                await page.keyboard.press('Tab');
                assert.equal(
                    await name.evaluate(
                        (input) => document.activeElement === input
                    ),
                    true
                );
                await page.keyboard.press('ControlOrMeta+A');
                await page.keyboard.type('Edited creator draft');
                assert.equal(await name.inputValue(), 'Edited creator draft');
                assert.equal(await answer.textContent(), expected);
                await page.locator('#disconnect').click();
                assert.equal(
                    await page.locator('#screen [data-field-id]').count(),
                    0
                );
                const counters = await page.evaluate(
                    () => window.creatorReceipt
                );
                assert.deepEqual(counters, {
                    routes: ['fetchExtensionForEndUser'],
                    formSubmits: 0,
                    trustedTabs: 1,
                });
                assert.deepEqual(refused, []);
                assert.deepEqual(errors, []);
                report.cases.push({
                    width,
                    height,
                    display: expected,
                    focusedField: 'fld_name',
                    draft: 'Edited creator draft',
                    ...counters,
                    refused,
                    errors,
                    disconnected: true,
                });
            } finally {
                await context.close();
            }
        }
    }
    assert.equal(report.cases.length, 4);
} finally {
    await browser.close();
    report.browserClosed = !browser.isConnected();
    writeFileSync(
        join(output, 'result.json'),
        JSON.stringify(report, null, 2) + '\n',
        { flag: 'wx' }
    );
}
console.log('Installed root Form Created By: four Chromium cases passed.');
