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
const shareId = 'shr_view_names';
const rootRead = 'fetchExtensionForEndUser';
const viewRead = 'fetchRecordsForLinkedTableOnPortal';
const airtableId = 'viw_synthetic_title';
const selected = 'airtable-label';
const pinned = 'custom-label';
const current = 'Current Airtable name';
const renamed = 'Renamed Airtable view';
const maker = 'Pinned by maker';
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
    const entry = manifest.outputs.find((asset) => asset.path === path);
    assert.equal(entry?.sha256, hash(bytes), path);
    assert.equal(entry?.bytes, bytes.length, path);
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

const { makePortal, page: makePage } = portalRecipeFixtures;
function fixture(scenario, airtableName) {
    const portal = makePortal();
    const payload = portal.payload;
    payload.publicFields = {
        type: 'portal',
        state: { viewsDisplayMode: 'buttons' },
    };
    payload.viewIdsToAirtableViews = {
        [airtableId]: { name: airtableName, visibleFieldIds: [] },
    };
    const config = payload.fieldIdsToSchemas.fld_children.miniExtConfig;
    payload.fieldNamesToSchemas.Children =
        payload.fieldIdsToSchemas.fld_children;
    if (scenario === 'published') {
        config.customViews = [
            {
                id: selected,
                config: {
                    customViewAirtableViewId: airtableId,
                    name: 'Retained custom label',
                },
            },
            {
                id: pinned,
                config: {
                    customViewAirtableViewId: airtableId,
                    labelTypeForCustomView: 'custom',
                    name: maker,
                },
            },
        ];
    } else if (scenario === 'fallbacks') {
        payload.viewIdsToAirtableViews.viw_blank = {
            name: '',
            visibleFieldIds: [],
        };
        config.customViews = [
            {
                id: 'missing',
                config: {
                    customViewAirtableViewId: 'viw_missing',
                    name: 'Retained missing-view caption',
                },
            },
            {
                id: 'no-label',
                config: { customViewAirtableViewId: 'viw_missing' },
            },
            {
                id: 'blank-airtable',
                config: {
                    customViewAirtableViewId: 'viw_blank',
                    name: 'Caption must not override blank metadata',
                },
            },
            {
                id: 'blank-custom',
                config: {
                    customViewAirtableViewId: airtableId,
                    labelTypeForCustomView: 'custom',
                    name: '  ',
                },
            },
            {
                id: 'custom-filter',
                config: {
                    customViewAirtableViewId: airtableId,
                    customViewFilteringAndSortingView: 'custom',
                    name: 'Custom filtering caption',
                },
            },
        ];
    } else {
        delete config.customViews;
    }
    return portal;
}

async function exercise(browser, scenario) {
    const context = await browser.newContext({
        viewport: { width: 1000, height: 780 },
        serviceWorkers: 'block',
    });
    const calls = [];
    const refused = [];
    const errors = [];
    const observations = [];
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
        let rootLoads = 0;
        await context.exposeBinding(
            '__portalViewLabelsFixture',
            (_source, input) => {
                const url = new URL(input.url);
                const route = url.searchParams.get('route');
                const body = input.body;
                calls.push([route, body.selectedCustomViewId ?? null]);
                assert.equal(url.origin, api);
                assert.equal(input.method, 'POST');
                if (route === rootRead) {
                    assert.equal(body.shareId, shareId);
                    assert.equal(body.childExtensionInfo, undefined);
                    rootLoads++;
                    return fixture(
                        scenario,
                        rootLoads === 1 ? current : renamed
                    );
                }
                assert.equal(route, viewRead);
                assert.equal(body.portalFieldId, 'fld_children');
                assert.ok(
                    [selected, pinned].includes(body.selectedCustomViewId)
                );
                assert.equal(body.airtableOffset, null);
                return makePage([
                    {
                        id: 'rec_one',
                        fields: { fld_title: 'Synthetic record' },
                    },
                ]);
            }
        );
        await context.addInitScript(() => {
            window.starterViewLabelSubmits = [];
            window.fetch = async (input, options) => {
                const request = new Request(input, options);
                request.signal.throwIfAborted();
                const result = await window.__portalViewLabelsFixture({
                    url: request.url,
                    method: request.method,
                    body: await request.json(),
                });
                request.signal.throwIfAborted();
                return Response.json(result);
            };
            document.addEventListener(
                'submit',
                (event) => {
                    if (event.target.closest('#screen'))
                        window.starterViewLabelSubmits.push(event.isTrusted);
                },
                true
            );
        });

        const page = await context.newPage();
        page.setDefaultTimeout(5000);
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(origin + '/' + shareId);
        await page.locator('#api-origin').fill(api);
        await page.locator('#share-id').fill(shareId);
        await page
            .getByRole('button', { name: 'Connect and load', exact: true })
            .click();
        const screen = page.locator('#screen');
        const view = screen.getByRole('combobox', {
            name: 'Configured view',
            exact: true,
        });
        const load = screen.getByRole('button', {
            name: 'Load records',
            exact: true,
        });
        const ready = () =>
            page.waitForFunction(
                () => !document.getElementById('screen').inert
            );
        const settle = () =>
            page.evaluate(
                () =>
                    new Promise((resolve) =>
                        requestAnimationFrame(() =>
                            requestAnimationFrame(resolve)
                        )
                    )
            );
        const assertOptions = async (stage, expected, selection) => {
            await ready();
            assert.equal(await view.isVisible(), true);
            const options = view.locator('option');
            const visible = await options.evaluateAll((all) =>
                all.map((option) => [
                    option.value,
                    option.label,
                    option.textContent,
                ])
            );
            assert.deepEqual(
                visible,
                expected.map(([id, label]) => [id, label, label])
            );
            const accessible = [];
            for (const [index, [, label]] of expected.entries()) {
                const option = options
                    .nth(index)
                    .and(
                        view.getByRole('option', { name: label, exact: true })
                    );
                assert.equal(
                    await option.count(),
                    1,
                    stage + ' option ' + index
                );
                accessible.push(label);
            }
            assert.equal(await view.inputValue(), selection);
            observations.push({
                stage,
                visible,
                accessible,
                selection,
                calls: structuredClone(calls),
            });
        };
        await view.waitFor();
        if (scenario === 'published') {
            const choices = [
                [selected, current],
                [pinned, maker],
            ];
            await assertOptions('accepted', choices, selected);
            assert.deepEqual(calls, [[rootRead, null]]);
            await load.click();
            await screen.locator('tr[data-record-id="rec_one"]').waitFor();
            await view.selectOption(pinned);
            await settle();
            await assertOptions('bare-switch', choices, pinned);
            assert.deepEqual(calls, [
                [rootRead, null],
                [viewRead, selected],
            ]);
            await load.click();
            await screen.locator('tr[data-record-id="rec_one"]').waitFor();
            await view.selectOption(selected);
            await settle();
            assert.deepEqual(calls, [
                [rootRead, null],
                [viewRead, selected],
                [viewRead, pinned],
            ]);
            await page.locator('#reload').click();
            await view
                .getByRole('option', { name: renamed, exact: true })
                .waitFor({ state: 'attached' });
            await assertOptions(
                'fresh-accepted-response',
                [
                    [selected, renamed],
                    [pinned, maker],
                ],
                selected
            );
            assert.deepEqual(calls, [
                [rootRead, null],
                [viewRead, selected],
                [viewRead, pinned],
                [rootRead, null],
            ]);
        } else if (scenario === 'fallbacks') {
            await assertOptions(
                'native-fallback-precedence',
                [
                    ['missing', 'Retained missing-view caption'],
                    ['no-label', 'Default view'],
                    ['blank-airtable', 'Default view'],
                    ['blank-custom', 'Default view'],
                    ['custom-filter', 'Custom filtering caption'],
                ],
                'missing'
            );
        } else {
            await assertOptions('legacy', [['', 'Legacy default view']], '');
        }
        if (scenario !== 'published')
            assert.deepEqual(calls, [[rootRead, null]]);
        const submits = await page.evaluate(
            () => window.starterViewLabelSubmits
        );
        assert.deepEqual(submits, []);
        const total = calls.length;
        await page.locator('#disconnect').click();
        assert.equal(await view.count(), 0);
        assert.equal(calls.length, total);
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        return {
            scenario,
            observations,
            calls,
            submits,
            refused,
            errors,
            disconnected: true,
        };
    } catch (error) {
        console.error(
            JSON.stringify({ scenario, calls, refused, errors, observations })
        );
        throw error;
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
    for (const scenario of ['published', 'fallbacks', 'legacy'])
        report.cases.push(await exercise(browser, scenario));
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
    'Installed Portal view labels: ' +
        report.cases.length +
        ' Chromium cases passed.'
);
