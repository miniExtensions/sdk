// Exercise the distributed starter with the same synthetic Grid as #8800.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const origin = 'http://127.0.0.1:4173';
const tableId = 'tblRatings';
const portalFieldId = 'fldLinkedRecords';
const ratingId = 'fldReducedRating';
const targetId = 'recReducedRating';
const neighborId = 'recNeighbor';
const titleId = 'fld_title';
const title = 'Reduced Rating';
const load = 'fetchExtensionForEndUser';
const list = 'fetchRecordsForLinkedTableOnPortal';
const update = '/api/trpc/airtable.updatePortalRecord';
const refresh = '/api/trpc/airtable.getUserRecord';
const fill = '#D54401';
const warning =
    'The current value of this field is greater than the maximum allowed (5/3).';
const { makePortal, page: portalPage, deferred } = portalRecipeFixtures;

function witness(promise, label) {
    let timer;
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(label)), 5000);
        }),
    ]).finally(() => clearTimeout(timer));
}

function starterAssets(starterDirectory) {
    const proof = existsSync(join(starterDirectory, 'starter', 'main.js'));
    const directory = proof
        ? join(starterDirectory, 'starter')
        : starterDirectory;
    const main = readFileSync(join(directory, 'main.js'));
    const html = readFileSync(join(directory, 'index.html'), 'utf8');
    const assets = new Map([
        [
            '/',
            [
                'text/html',
                html.replace('src="./bootstrap.js"', 'src="./main.js"'),
            ],
        ],
        ['/main.js', ['text/javascript', main]],
        [
            '/styles.css',
            ['text/css', readFileSync(join(directory, 'styles.css'))],
        ],
        ['/favicon.ico', ['image/x-icon', Buffer.alloc(0)]],
    ]);
    if (proof)
        assets.set('/proof.css', [
            'text/css',
            readFileSync(join(starterDirectory, 'proof.css')),
        ]);
    return { assets, sha256: createHash('sha256').update(main).digest('hex') };
}

function makeFixture(scene) {
    const nativeIds = (envelope) =>
        JSON.parse(
            JSON.stringify(envelope)
                .replaceAll('fld_children', portalFieldId)
                .replaceAll('tbl_children', tableId)
                .replaceAll('"Children"', '"Linked records"')
        );
    const portal = nativeIds(makePortal());
    const config =
        portal.payload.fieldIdsToSchemas[portalFieldId].miniExtConfig;
    config.disableInlineEdit = scene === 'readonly';
    config.layout = 'grid';
    config.customViews = [
        {
            id: 'view_example',
            config: { name: 'Example view', layout: 'grid' },
        },
    ];
    const columns = [
        {
            id: titleId,
            name: 'Title',
            isPrimaryField: true,
            config: { type: 'singleLineText', options: null },
        },
        {
            id: ratingId,
            name: title,
            isPrimaryField: false,
            config: {
                type: 'rating',
                options: { color: 'orangeBright', icon: 'heart', max: 3 },
            },
        },
    ].map((field) => ({ ...field, isComputed: false, description: '' }));
    const details = columns.map(({ id, name }) => ({
        fieldId: id,
        fieldName: name,
        titleOverride: null,
        isHidden: false,
        fieldIsInEditingChildForm: false,
        childFormField: null,
        miniExtConfig:
            id === ratingId && scene === 'masked'
                ? { obscurePassword: true }
                : {},
    }));
    const rows = [
        { id: targetId, fields: { [ratingId]: 5, [titleId]: 'Target' } },
        {
            id: neighborId,
            fields: {
                [ratingId]: scene === 'blank' ? null : 2,
                [titleId]: 'Neighbor',
            },
        },
    ];
    const listResult = () => {
        const result = nativeIds(
            portalPage(rows, null, {
                customViewDetailFields: { [portalFieldId]: details },
            })
        );
        result.tableIdsToLinkedTableStates[tableId].airtableFields = columns;
        return result;
    };
    return { rows, portal, listResult };
}

async function runScene(browser, assets, scene) {
    const { rows, portal, listResult } = makeFixture(scene);
    const context = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        serviceWorkers: 'block',
    });
    const releaseWrite = deferred();
    const writeDispatched = deferred();
    const releaseRefresh = deferred();
    const refreshDispatched = deferred();
    const calls = [];
    const refused = [];
    const writes = [];
    const errors = [];
    let page;
    try {
        await context.route('**/*', async (route) => {
            const request = route.request();
            const url = new URL(request.url());
            const asset =
                url.origin === origin &&
                request.method() === 'GET' &&
                assets.get(url.pathname);
            if (asset)
                return route.fulfill({ contentType: asset[0], body: asset[1] });
            refused.push(request.url());
            return route.abort();
        });
        // The official proof keeps connect-src 'none'. Supply each SDK response
        // in memory so both the archived and newly packed bundles share a probe.
        await context.exposeBinding(
            '__ratingGridFixture',
            async (_, request) => {
                const url = new URL(request.url);
                if (url.origin === origin) {
                    const name = url.searchParams.get('route') ?? url.pathname;
                    calls.push(name);
                    if (name === load) return portal;
                    if (name === list) return listResult();
                    if (name === refresh) {
                        refreshDispatched.resolve();
                        if (scene === 'repair') await releaseRefresh.promise;
                        return {
                            result: {
                                data: {
                                    id: 'rec_user',
                                    fields: portal.payload.formRecord.data,
                                },
                            },
                        };
                    }
                    if (name === update) {
                        const body = request.body;
                        writes.push(body);
                        writeDispatched.resolve();
                        if (scene === 'repair') await releaseWrite.promise;
                        const record = rows.find(
                            ({ id }) => id === body.recordId
                        );
                        if (record && body.recordFieldId === ratingId) {
                            record.fields[ratingId] = body.value;
                            return {
                                result: {
                                    data: {
                                        record,
                                        auditTrail: null,
                                        auditTrails: [],
                                    },
                                },
                            };
                        }
                    }
                }
                refused.push(request.url);
                throw new Error(
                    'Unexpected Grid fixture request ' + request.url
                );
            }
        );
        await context.addInitScript(() => {
            window.fetch = async (input, init) => {
                const request = new Request(input, init);
                request.signal.throwIfAborted();
                const response = await window.__ratingGridFixture({
                    url: request.url,
                    body: request.body === null ? null : await request.json(),
                });
                request.signal.throwIfAborted();
                return Response.json(response);
            };
        });
        page = await context.newPage();
        page.setDefaultTimeout(5000);
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(origin);
        await page.locator('#api-origin').fill(origin);
        await page.locator('#share-id').fill('share_example');
        await page
            .getByRole('button', { name: 'Connect and load', exact: true })
            .click();
        await page
            .getByRole('button', { name: 'Load records', exact: true })
            .click();

        const row = (id) => page.locator(`tr[data-record-id="${id}"]`);
        await row(targetId).waitFor();
        const headers = (await page.locator('thead th').allTextContents()).map(
            (text) => text.trim()
        );
        assert.ok(headers.includes(title));
        assert.ok(headers.includes('Title'));
        const rating = (id) =>
            row(id).locator('td').nth(headers.indexOf(title));
        const target = rating(targetId);
        const neighbor = rating(neighborId);
        const titleCell = (id) =>
            row(id).locator('td').nth(headers.indexOf('Title'));
        const resting = (cell, value) =>
            cell.getByRole('button', {
                name:
                    value === null
                        ? `${title} No rating`
                        : `${title} (${value}/3)`,
                exact: true,
            });
        const slider = (cell) =>
            cell.getByRole('slider', { name: title, exact: true });
        const fix = target.getByRole('button', { name: 'Fix it', exact: true });
        const assertWarning = async () => {
            const message = target.locator('.starter-grid-rating-warning');
            assert.equal(await message.count(), 1);
            assert.ok((await message.textContent()).startsWith(warning));
        };
        const assertTitles = async () => {
            const titleText = (id) =>
                titleCell(id).evaluate((cell) =>
                    Array.from(cell.childNodes)
                        .filter(({ nodeType }) => nodeType === Node.TEXT_NODE)
                        .map(({ textContent }) => textContent)
                        .join('')
                        .trim()
                );
            assert.equal(await titleText(targetId), 'Target');
            assert.equal(await titleText(neighborId), 'Neighbor');
        };
        const initialNeighbor = scene === 'blank' ? null : 2;
        const assertStored = (
            targetValue = 5,
            neighborValue = initialNeighbor
        ) =>
            assert.deepEqual(
                rows.map(({ fields }) => fields[ratingId]),
                [targetValue, neighborValue]
            );
        const assertNoWrites = () => assert.deepEqual(writes, []);
        const assertHearts = async (cell, fills) => {
            const paths = await cell.locator('svg path').evaluateAll((icons) =>
                icons.map((icon) => ({
                    path: icon.getAttribute('d'),
                    fill: icon.getAttribute('fill'),
                }))
            );
            assert.deepEqual(
                paths.map((icon) => icon.fill),
                fills
            );
            assert.ok(
                paths.every(({ path }) =>
                    path.startsWith('M7.29583817,13.7871612')
                )
            );
        };
        const open = async (cell, value) => {
            await resting(cell, value).waitFor({ state: 'visible' });
            if (value === null) await resting(cell, value).click();
            else await resting(cell, value).locator('svg').first().click();
            await slider(cell).waitFor({ state: 'visible' });
            assert.equal(await slider(cell).getAttribute('min'), '1');
            assert.equal(await slider(cell).getAttribute('max'), '3');
        };
        const assertWrite = (id, value) => {
            assert.equal(writes.length, 1);
            const [body] = writes;
            assert.deepEqual(
                {
                    portalFieldId: body.portalFieldId,
                    recordFieldId: body.recordFieldId,
                    recordId: body.recordId,
                    selectedCustomViewId: body.selectedCustomViewId,
                    value: body.value,
                },
                {
                    portalFieldId,
                    recordFieldId: ratingId,
                    recordId: id,
                    selectedCustomViewId: 'view_example',
                    value,
                }
            );
        };

        assert.deepEqual(calls, [load, list]);
        await assertTitles();
        assertStored();
        const observed = {};
        if (scene === 'readonly' || scene === 'masked') {
            const text = (await target.textContent()).trim();
            if (scene === 'readonly') {
                assert.equal(text, '5');
                assert.equal(
                    await target
                        .getByRole('button', { name: 'Edit cell', exact: true })
                        .count(),
                    0
                );
            } else {
                assert.match(text, /^••••••••/);
                assert.doesNotMatch(text, /5/);
            }
            assert.equal(
                await target.locator('svg, input[type="range"]').count(),
                0
            );
            assert.equal(await resting(target, 5).count(), 0);
            assertNoWrites();
            assert.deepEqual(calls, [load, list]);
            observed.text = text;
        } else {
            const restingAccessibility = await target.ariaSnapshot();
            assert.match(restingAccessibility, /Reduced Rating \(5\/3\)/);
            assert.equal(await slider(target).count(), 0);
            assert.equal(await fix.count(), 0);
            await assertHearts(target, [fill, fill, fill]);
            await assertHearts(
                neighbor,
                initialNeighbor === null ? [] : [fill, fill, '#e5e7eb']
            );

            if (scene === 'repair') {
                // Existing generic Title editing stays a separate, draft-only path.
                await titleCell(targetId)
                    .getByRole('button', { name: 'Edit cell', exact: true })
                    .click();
                await page
                    .getByRole('heading', { name: 'Edit Title', exact: true })
                    .waitFor();
                await page
                    .getByRole('button', { name: 'Cancel', exact: true })
                    .click();
                await open(target, 5);
                assert.equal(
                    await slider(target).getAttribute('aria-valuetext'),
                    '(5/3)'
                );
                const warningId =
                    await slider(target).getAttribute('aria-describedby');
                assert.ok(warningId);
                assert.ok(
                    (
                        await target
                            .locator(`[id="${warningId}"]`)
                            .textContent()
                    ).includes(warning)
                );
                await assertWarning();
                assertNoWrites();
                observed.entry = {
                    restingAccessibility,
                    valueText: '(5/3)',
                    maximum: 3,
                    warning,
                    writes: 0,
                };
                await slider(target).press('Escape');
                await resting(target, 5).waitFor({ state: 'visible' });
                assertNoWrites();
                await open(target, 5);
                await titleCell(neighborId).click({ position: { x: 6, y: 6 } });
                await resting(target, 5).waitFor({ state: 'visible' });
                assertNoWrites();
                assertStored();
                observed.leave = { stored: 5, writes: 0 };

                await open(target, 5);
                await slider(target).press('End');
                await slider(target).press('ArrowRight');
                assert.equal(await slider(target).inputValue(), '3');
                await assertWarning();
                assertNoWrites();

                const retained = await fix.elementHandle();
                await fix.click();
                await witness(
                    writeDispatched.promise,
                    'Repair did not dispatch.'
                );
                await page.waitForFunction(
                    () => document.querySelector('#screen')?.inert
                );
                assertWrite(targetId, 3);
                await assertWarning();
                assertStored();
                await retained.evaluate((button) => button.click());
                await assertWarning();
                assertWrite(targetId, 3);
                observed.held = {
                    warning,
                    stored: rows[0].fields[ratingId],
                    writes: writes.length,
                };
                releaseWrite.resolve();
                await witness(
                    refreshDispatched.promise,
                    'Parent refresh did not dispatch.'
                );
                await assertWarning();
                assertStored(3);
                assertWrite(targetId, 3);
                observed.awaitingPublication = {
                    warning,
                    stored: rows[0].fields[ratingId],
                };
                releaseRefresh.resolve();
                await resting(target, 3).waitFor({ state: 'visible' });
                assert.equal(await fix.count(), 0);
                assert.doesNotMatch(
                    await target.textContent(),
                    /maximum allowed/
                );
                assertStored(3);
                assertWrite(targetId, 3);
                assert.deepEqual(calls, [load, list, update, refresh]);
                observed.publishedAccessibility = await target.ariaSnapshot();
            } else if (scene === 'in-range' || scene === 'blank') {
                const expected = initialNeighbor === null ? 1 : 3;
                await open(neighbor, initialNeighbor);
                assertNoWrites();
                await slider(neighbor).press('ArrowRight');
                await resting(neighbor, expected).waitFor({ state: 'visible' });
                assertStored(5, expected);
                assertWrite(neighborId, expected);
                assert.deepEqual(calls, [load, list, update, refresh]);
            } else {
                const oldEntry = await resting(target, 5).elementHandle();
                await open(target, 5);
                const oldFix = await fix.elementHandle();
                await page.locator('#visitor').selectOption('B');
                await row(targetId).waitFor({ state: 'detached' });
                assert.equal(
                    await oldEntry.evaluate((node) => node.isConnected),
                    false
                );
                assert.equal(
                    await oldFix.evaluate((node) => node.isConnected),
                    false
                );
                await oldEntry.evaluate((button) => button.click());
                await oldFix.evaluate((button) => button.click());
                assert.equal(await page.getByRole('slider').count(), 0);
                assert.deepEqual(calls.slice(0, 2), [load, list]);
                assert.ok(calls.slice(2).every((route) => route === load));
                assertNoWrites();
                assertStored();
                observed.staleControlsRejected = true;
            }
        }
        if (scene !== 'stale-owner') await assertTitles();
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        assert.equal(page.url(), origin + '/');
        return { scene, tableId, rows, calls, writes, ...observed };
    } catch (error) {
        console.error(
            JSON.stringify({
                scene,
                calls,
                refused,
                writes,
                errors,
                status: await page
                    ?.locator('#status')
                    .textContent({ timeout: 1000 })
                    .catch(() => null),
            })
        );
        throw error;
    } finally {
        releaseWrite.resolve();
        releaseRefresh.resolve();
        await context.close();
    }
}

export async function checkStarterPortalGridRatingBrowser({
    starterDirectory,
    browser,
}) {
    const { assets, sha256 } = starterAssets(starterDirectory);
    const cases = [];
    for (const scene of [
        'repair',
        'in-range',
        'blank',
        'stale-owner',
        'readonly',
        'masked',
    ])
        cases.push(await runScene(browser, assets, scene));
    return { browser: browser.version(), starterSha256: sha256, cases };
}

if (
    process.argv[1] &&
    pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
    const [directory, output] = process.argv.slice(2);
    assert.ok(
        directory && output,
        'Provide a built starter directory and result path.'
    );
    const { chromium } = createRequire(import.meta.url)('playwright');
    const executablePath = process.env.SDK_NATIVE_CHROMIUM;
    const browser = await chromium.launch({
        ...(executablePath ? { executablePath } : { channel: 'chrome' }),
        headless: true,
        chromiumSandbox: true,
        args: ['--disable-background-networking'],
    });
    try {
        const report = await checkStarterPortalGridRatingBrowser({
            starterDirectory: resolve(directory),
            browser,
        });
        const serialized = JSON.stringify(report, null, 2) + '\n';
        writeFileSync(output, serialized);
        process.stdout.write(serialized);
    } finally {
        await browser.close();
    }
}
