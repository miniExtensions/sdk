// Verify the shipped starter's source link with hermetic trusted Chromium input.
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

const fieldId = 'fld_external_source_canonical';
const href = 'https://example.test/source';
const plain = 'Unlisted Ω <img src=x>';
const sourceValue = `${plain} ${href}`;
function fixture(mode) {
    const loaded = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: { type: 'edit', childExtensionRecordId: 'rec_fixture' },
        },
    });
    const source = {
        fieldType: 'externalSyncSource',
        airtableField: {
            id: fieldId,
            name: 'External source',
            description: '',
            isPrimaryField: false,
            isComputed: true,
            config: { type: 'externalSyncSource', options: { choices: [] } },
        },
        miniExtConfig: mode === 'masked' ? { obscurePassword: true } : {},
    };
    if (mode === 'hidden')
        source.miniExtConfig.conditionalFields = {
            logicalOperator: 'and',
            conditions: [
                {
                    id: 'source-visible',
                    type: 'singleCondition',
                    setting: {
                        type: 'is',
                        fieldType: 'singleLineText',
                        idOrName: { type: 'id', id: 'fld_note' },
                        value: 'show',
                    },
                },
            ],
        };
    const note = {
        fieldType: 'singleLineText',
        miniExtConfig: {},
        airtableField: {
            id: 'fld_note',
            name: 'Adjacent draft',
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'singleLineText', options: null },
        },
    };
    loaded.language = 'en';
    Object.assign(loaded.payload.publicFields.state, {
        multiPageFormMode: 'one-page',
        enableFormComputeMode: false,
    });
    Object.assign(loaded.payload, {
        hasParentExtension: false,
        fieldIdsInForm: [fieldId, 'fld_note'],
        fieldNamesToSchemas: {
            'External source': source,
            'Adjacent draft': note,
        },
        fieldIdsToSchemas: { [fieldId]: source, fld_note: note },
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    loaded.payload.formRecord.data = {
        [fieldId]: mode === 'plain' ? plain : sourceValue,
        fld_note: 'Keep draft',
    };
    return loaded;
}

async function exercise(browser, mode) {
    const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        serviceWorkers: 'block',
    });
    const refused = [];
    const errors = [];
    let popups = 0;
    try {
        await context.route('**/*', (route) => {
            const url = new URL(route.request().url());
            const asset = url.origin === origin && assets.get(url.pathname);
            if (asset && route.request().method() === 'GET')
                return route.fulfill(asset);
            refused.push(url.pathname);
            return route.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('popup', () => popups++);
        await page.addInitScript(
            ({ api, loaded, providerUrl, fieldId }) => {
                const trace = { routes: [], submits: 0, enter: 0, clicks: [] };
                window.sourceProof = trace;
                window.fetch = async (input, options) => {
                    const url = new URL(
                        typeof input === 'string' || input instanceof URL
                            ? input
                            : input.url,
                        location.href
                    );
                    const route = url.searchParams.get('route');
                    trace.routes.push(route);
                    if (
                        url.origin !== api ||
                        options?.method !== 'POST' ||
                        route !== 'fetchExtensionForEndUser' ||
                        trace.routes.length !== 1
                    )
                        throw Error(`Unexpected starter operation: ${route}`);
                    const body = JSON.parse(options.body);
                    if (
                        body.context?.type !== 'direct-url' ||
                        body.shareId !== 'share_example' ||
                        body.recordId !== 'rec_fixture'
                    )
                        throw Error('Unexpected load input');
                    return Response.json(loaded);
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
                const exactAnchor = (target) => {
                    const link = target.closest?.('a');
                    return link?.href === providerUrl &&
                        link.closest(`p[data-field-id="${fieldId}"]`)
                        ? link
                        : null;
                };
                document.addEventListener(
                    'keydown',
                    (event) => {
                        if (
                            event.key === 'Enter' &&
                            event.isTrusted &&
                            exactAnchor(event.target)
                        )
                            trace.enter++;
                    },
                    true
                );
                document.addEventListener(
                    'click',
                    (event) => {
                        const link = exactAnchor(event.target);
                        if (!link) return;
                        event.preventDefault();
                        trace.clicks.push({
                            href: link.href,
                            target: link.target,
                            rel: link.rel,
                            trusted: event.isTrusted,
                            prevented: event.defaultPrevented,
                        });
                    },
                    true
                );
            },
            { api, loaded: fixture(mode), providerUrl: href, fieldId }
        );
        const url = origin + '/starter/index.html';
        await page.goto(url);
        await page.locator('#api-origin').fill(api);
        await page.locator('#share-id').fill('share_example');
        await page.locator('#record-id').fill('rec_fixture');
        await page.getByRole('button', { name: 'Connect and load' }).click();
        const screen = page.locator('#screen');
        const note = screen.locator('input[data-field-id=fld_note]');
        await note.waitFor();
        await page.waitForFunction(
            () =>
                document.querySelector('#screen')?.getAttribute('aria-busy') ===
                'false'
        );
        assert.equal(await note.inputValue(), 'Keep draft');
        const answer = screen.locator(`p[data-field-id="${fieldId}"]`);
        const links = screen.locator(`p[data-field-id="${fieldId}"] a`);
        let selected;
        let draft = 'Keep draft';
        if (mode === 'link') {
            const link = answer.getByRole('link', { name: href, exact: true });
            assert.equal(await links.count(), 1);
            assert.equal(await answer.textContent(), sourceValue);
            assert.equal(await link.getAttribute('href'), href);
            selected = await answer.evaluate((node) => {
                const selection = window.getSelection();
                selection.selectAllChildren(node);
                const text = selection.toString();
                selection.removeAllRanges();
                return { text, userSelect: getComputedStyle(node).userSelect };
            });
            assert.equal(selected.text, sourceValue);
            assert.notEqual(selected.userSelect, 'none');
            draft = 'Edited adjacent draft';
            await note.fill(draft);
            await page.locator('#logout').focus();
            await page.keyboard.press('Tab');
            assert.equal(
                await link.evaluate((node) => document.activeElement === node),
                true
            );
            await page.keyboard.press('Enter');
            assert.equal(
                await link.evaluate((node) => document.activeElement === node),
                true
            );
            assert.equal(await answer.textContent(), sourceValue);
        } else {
            assert.equal(await links.count(), 0);
            if (mode === 'plain')
                assert.equal(await answer.textContent(), plain);
            if (mode === 'masked')
                assert(!(await screen.textContent()).includes(href));
            if (mode === 'hidden') {
                assert.equal(await answer.isVisible(), false);
                assert(!(await screen.textContent()).includes(href));
            }
        }
        assert.equal(await note.inputValue(), draft);
        assert.equal(
            await screen
                .locator(
                    'img[src=x], textarea[data-field-id="' + fieldId + '"]'
                )
                .count(),
            0
        );
        assert.equal(page.url(), url);
        assert.equal(popups, 0);
        const trace = await page.evaluate(() => window.sourceProof);
        assert.deepEqual(trace, {
            routes: ['fetchExtensionForEndUser'],
            submits: 0,
            enter: mode === 'link' ? 1 : 0,
            clicks:
                mode === 'link'
                    ? [
                          {
                              href,
                              target: '_blank',
                              rel: 'noopener noreferrer',
                              trusted: true,
                              prevented: true,
                          },
                      ]
                    : [],
        });
        await page.locator('#disconnect').click();
        assert.equal(await screen.locator('[data-field-id]').count(), 0);
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        return {
            mode,
            draft,
            selected,
            ...trace,
            refused,
            errors,
            popups,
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
const browser = await chromium.launch({
    executablePath: env.SDK_NATIVE_CHROMIUM,
    headless: true,
    chromiumSandbox: true,
    args: ['--disable-background-networking'],
});
try {
    report.chromium = browser.version();
    for (const mode of ['link', 'plain', 'masked', 'hidden'])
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
    'Installed root Form External Sync Source: four Chromium cases passed.'
);
