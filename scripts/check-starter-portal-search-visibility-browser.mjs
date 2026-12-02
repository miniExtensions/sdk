import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const { makePortal, page: collectionPage } = portalRecipeFixtures;
const origin = 'http://127.0.0.1:4173';
const portalRead = 'fetchExtensionForEndUser';
const collectionRead = 'fetchRecordsForLinkedTableOnPortal';
const fieldId = 'fld_projects';
const tableId = 'tbl_projects';
const acceptedView = 'view_accepted';
const secondView = 'view_second';
const term = 'Accepted B';
const both = ['rec_B', 'rec_A'];
const widths = [500, 1000];

const inherited = (hidden) => ({
    hideSearchBarForPortal: !hidden,
    hideSortButtonForPortal: !hidden,
    disableFilteringOnExtension: !hidden,
});
const custom = (search, sort, filter) => ({
    viewBehavior: 'custom',
    layout: 'grid',
    ...(search === undefined ? {} : { hideSearchBarForPortal: search }),
    hideSortButtonForPortal: sort,
    disableFilteringOnExtension: filter,
});
const scenes = [
    {
        name: 'inherited-hidden',
        fieldHidden: true,
        first: inherited(true),
        shown: { search: false, sort: false, filter: false },
    },
    {
        name: 'custom-false',
        fieldHidden: true,
        first: custom(false, true, false),
        shown: { search: true, sort: false, filter: true },
    },
    {
        name: 'custom-omitted',
        fieldHidden: true,
        first: custom(undefined, false, true),
        shown: { search: true, sort: true, filter: false },
    },
    {
        name: 'view-round-trip',
        fieldHidden: false,
        first: inherited(false),
        second: custom(true, true, false),
        shown: { search: true, sort: true, filter: true },
        secondShown: { search: false, sort: false, filter: true },
    },
];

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
    if (proof && existsSync(join(starterDirectory, 'proof.css')))
        assets.set('/proof.css', [
            'text/css',
            readFileSync(join(starterDirectory, 'proof.css')),
        ]);
    return { assets, sha256: createHash('sha256').update(main).digest('hex') };
}

// The English Projects fixture from #8809. The response cache contains every
// row and a decoy, while recordIds alone admits rows from each explicit read.
function makeFixture(scene) {
    const portal = makePortal();
    const columns = [
        { id: 'fld_title', name: 'Title', isPrimaryField: true },
        { id: 'fld_detail', name: 'Detail', isPrimaryField: false },
        { id: 'fld_hidden', name: 'Hidden detail', isPrimaryField: false },
    ].map((column) => ({
        ...column,
        isComputed: false,
        config: { type: 'singleLineText', options: null },
    }));
    const captions = ['Accepted title column', '', 'Hidden header decoy'];
    const details = columns.map((column, index) => ({
        fieldId: column.id,
        fieldName: column.name,
        titleOverride: captions[index],
        isThumbnailField: false,
        miniExtConfig: {},
        isHidden: index === 2,
        fieldIsInEditingChildForm: false,
        childFormField: null,
    }));
    const rows = [
        {
            id: 'rec_B',
            fields: {
                fld_title: 'Accepted B',
                fld_detail: 'Accepted detail B',
                fld_hidden: 'Hidden B decoy',
            },
        },
        {
            id: 'rec_A',
            fields: {
                fld_title: 'Accepted A',
                fld_detail: '',
                Detail: 'Conflicting field-name cache decoy',
                fld_hidden: 'Hidden A decoy',
            },
        },
    ];
    const link = {
        id: fieldId,
        name: 'Projects',
        config: {
            type: 'multipleRecordLinks',
            options: {
                linkedTableId: tableId,
                isReversed: false,
                prefersSingleRecordLink: false,
            },
        },
    };
    const settings = {
        layout: 'grid',
        onMobileShowRecordsAs: 'list',
        hideSearchBarForPortal: scene.fieldHidden,
        hideSortButtonForPortal: scene.fieldHidden,
        disableFilteringOnExtension: scene.fieldHidden,
        allowEditingRecords: true,
        disableInlineEdit: true,
        openRecordsAs: 'modal',
        hideDownloadCSVButton: true,
        extensionIdForCreatingAndEditing: 'ext_synthetic_child',
        extensionIdForEditing: 'ext_synthetic_child',
        lineItemCreateRecordButtonCustomTitle: 'Create witness record',
        customViews: [
            [acceptedView, 'Accepted', scene.first],
            [
                secondView,
                'Second',
                scene.second ?? inherited(scene.fieldHidden),
            ],
        ].map(([id, name, overrides]) => ({
            id,
            config: {
                name,
                disableEditingForCustomView: true,
                labelTypeForCustomView: 'custom',
                ...overrides,
            },
        })),
    };
    const schema = {
        fieldType: 'multipleRecordLinks',
        airtableField: link,
        miniExtConfig: settings,
    };
    portal.extensionId = 'ext_sdk_witness';
    Object.assign(portal.payload, {
        extensionName: 'Witness Portal',
        baseId: 'app_synthetic',
        fieldIdsInPortal: [fieldId],
        usersTableFields: [link],
        fieldIdsToSchemas: { [fieldId]: schema },
        fieldNamesToSchemas: { Projects: schema },
        initialLinkedTableStates: {},
        linkedRecordFieldIdToDetailFields: { [fieldId]: details },
        linkedRecordFieldIdToFieldsTitles: {},
        formRecord: {
            type: 'edit',
            tableId: 'tbl_users',
            recordId: 'rec_member',
            data: { [fieldId]: both },
        },
    });
    return {
        portal,
        collection(searchTerm) {
            const admitted =
                searchTerm === null
                    ? rows
                    : rows.filter(({ fields }) =>
                          fields.fld_title
                              .toLowerCase()
                              .includes(searchTerm.toLowerCase())
                      );
            return collectionPage(admitted, null, {
                customViewDetailFields: { [fieldId]: details },
                tableIdsToLinkedTableStates: {
                    [tableId]: {
                        airtableFields: columns,
                        recordIdsToAirtableRecords: {
                            ...Object.fromEntries(
                                rows.map((row) => [row.id, row])
                            ),
                            rec_C: {
                                id: 'rec_C',
                                fields: {
                                    fld_title: 'Excluded C decoy',
                                    fld_detail: 'Excluded detail decoy',
                                },
                            },
                        },
                    },
                },
            });
        },
    };
}

async function runScene(browser, assets, scene, width) {
    const fixture = makeFixture(scene);
    const context = await browser.newContext({
        viewport: { width, height: 780 },
        serviceWorkers: 'block',
    });
    const calls = [];
    const refused = [];
    const errors = [];
    const observations = [];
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
        // The retained proof has connect-src 'none'; share the same synthetic
        // transport between archived and candidate builds without external IO.
        await context.exposeBinding('__portalSearchFixture', (_, request) => {
            const url = new URL(request.url);
            const route = url.searchParams.get('route') ?? url.pathname;
            if (
                url.origin === origin &&
                route === portalRead &&
                !request.body?.childExtensionInfo
            ) {
                calls.push({ route });
                return fixture.portal;
            }
            if (url.origin === origin && route === collectionRead) {
                const { portalFieldId, selectedCustomViewId, searchTerm } =
                    request.body;
                calls.push({
                    route,
                    portalFieldId,
                    selectedCustomViewId,
                    searchTerm,
                });
                assert.equal(portalFieldId, fieldId);
                assert.ok(
                    [acceptedView, secondView].includes(selectedCustomViewId)
                );
                assert.ok(
                    searchTerm === null || typeof searchTerm === 'string'
                );
                return fixture.collection(searchTerm);
            }
            refused.push(request.url);
            throw new Error('Unexpected Portal fixture route ' + route);
        });
        await context.addInitScript(() => {
            window.__portalSearchTrustedTabs = [];
            document.addEventListener(
                'keydown',
                (event) => {
                    if (event.key === 'Tab')
                        window.__portalSearchTrustedTabs.push(event.isTrusted);
                },
                true
            );
            window.fetch = async (input, init) => {
                const request = new Request(input, init);
                request.signal.throwIfAborted();
                const result = await window.__portalSearchFixture({
                    url: request.url,
                    body: request.body === null ? null : await request.json(),
                });
                request.signal.throwIfAborted();
                return Response.json(result);
            };
        });
        const page = await context.newPage();
        page.setDefaultTimeout(5000);
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(origin);
        await page.locator('#api-origin').fill(origin);
        await page.locator('#share-id').fill('share_example');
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
        const search = screen.getByPlaceholder('Search this table', {
            exact: true,
        });
        const rows = screen.locator('[data-record-id]');
        const idle = () =>
            page.waitForFunction(
                () =>
                    document
                        .querySelector('#screen')
                        ?.getAttribute('aria-busy') === 'false'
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
        const assertCalls = (...lists) =>
            assert.deepEqual(calls, [
                { route: portalRead },
                ...lists.map(([selectedCustomViewId, searchTerm]) => ({
                    route: collectionRead,
                    portalFieldId: fieldId,
                    selectedCustomViewId,
                    searchTerm,
                })),
            ]);
        const tabs = async (visible, stage) => {
            assert.equal(
                await search.count(),
                Number(visible),
                stage + ' Search input count'
            );
            assert.equal(
                await screen
                    .locator('.toolbar label')
                    .evaluateAll(
                        (labels) =>
                            labels.filter(
                                (label) => label.textContent.trim() === 'Search'
                            ).length
                    ),
                Number(visible),
                stage + ' Search label count'
            );
            if (visible)
                assert.equal(await search.getAttribute('maxlength'), '1000');
            await view.focus();
            await page.keyboard.press('Tab');
            const next = visible ? search : load;
            assert.equal(
                await next.evaluate((node) => document.activeElement === node),
                true,
                stage + ' forward Tab'
            );
            await page.keyboard.press('Shift+Tab');
            assert.equal(
                await view.evaluate((node) => document.activeElement === node),
                true,
                stage + ' backwards Tab'
            );
            const trusted = await page.evaluate(() =>
                window.__portalSearchTrustedTabs.slice(-2)
            );
            assert.deepEqual(trusted, [true, true]);
            observations.push({
                stage,
                view: await view.inputValue(),
                search: visible,
                tabTarget: visible ? 'Search' : 'Load records',
                trusted,
            });
        };
        const assertRows = async (expected, shown) => {
            await rows.first().waitFor();
            await idle();
            assert.deepEqual(
                await rows.evaluateAll((items) =>
                    items.map((row) => row.dataset.recordId)
                ),
                expected
            );
            assert.deepEqual(
                await rows.evaluateAll((items) =>
                    items.map(
                        (row) =>
                            (
                                row.querySelector(
                                    '[data-portal-record-title]'
                                ) ?? row.querySelector('td')
                            ).textContent
                    )
                ),
                expected.map((id) =>
                    id === 'rec_B' ? 'Accepted B' : 'Accepted A'
                )
            );
            const viewText = await screen.innerText();
            assert.ok(viewText.includes('Accepted detail B'));
            assert.doesNotMatch(
                viewText,
                /Excluded C|Excluded detail|Hidden [AB] decoy|Conflicting field-name cache/
            );
            assert.equal(
                await screen
                    .locator('section[aria-label="Portal sorting"]')
                    .count(),
                Number(shown.sort)
            );
            assert.equal(
                await screen
                    .locator('section[aria-label="Portal condition filtering"]')
                    .count(),
                Number(shown.filter)
            );
            observations.push({
                admitted: expected,
                sort: shown.sort,
                filter: shown.filter,
            });
        };

        await view.waitFor();
        await idle();
        assert.equal(await view.inputValue(), acceptedView);
        assert.equal(
            await view.locator('option[value="view_second"]').textContent(),
            'Second'
        );
        assertCalls();
        await tabs(scene.shown.search, 'initial');

        if (scene.secondShown === undefined) {
            await load.click();
            await assertRows(both, scene.shown);
            assertCalls([acceptedView, null]);
        } else {
            const priorSearch = await search.elementHandle();
            await page.keyboard.press('Tab');
            assert.equal(
                await search.evaluate(
                    (node) => document.activeElement === node
                ),
                true
            );
            await page.keyboard.type(term);
            assert.equal(await search.inputValue(), term);
            await settle();
            assertCalls();
            await page.keyboard.press('Enter');
            await assertRows(['rec_B'], scene.shown);
            assertCalls([acceptedView, term]);

            await view.selectOption(secondView);
            await tabs(false, 'hidden custom view');
            assert.equal(await rows.count(), 0);
            assert.equal(
                await priorSearch.evaluate((node) => node.isConnected),
                false
            );
            const fireRetiredSearch = () =>
                priorSearch.evaluate((node) => {
                    node.value = 'retired input decoy';
                    node.dispatchEvent(
                        new Event('input', { bubbles: true, composed: true })
                    );
                    node.dispatchEvent(
                        new KeyboardEvent('keydown', {
                            key: 'Enter',
                            bubbles: true,
                            composed: true,
                            cancelable: true,
                        })
                    );
                });
            await fireRetiredSearch();
            await settle();
            assertCalls([acceptedView, term]);
            await load.click();
            await assertRows(both, scene.secondShown);
            assertCalls([acceptedView, term], [secondView, null]);
            // A stale input must neither re-read nor reset the admitted view.
            await fireRetiredSearch();
            await settle();
            await assertRows(both, scene.secondShown);
            assertCalls([acceptedView, term], [secondView, null]);

            await view.selectOption(acceptedView);
            await tabs(true, 'restored inherited view');
            assert.equal(await rows.count(), 0);
            assert.equal(await search.inputValue(), term);
            await fireRetiredSearch();
            await settle();
            assert.equal(await search.inputValue(), term);
            assertCalls([acceptedView, term], [secondView, null]);
            await load.click();
            await assertRows(['rec_B'], scene.shown);
            assertCalls(
                [acceptedView, term],
                [secondView, null],
                [acceptedView, term]
            );
        }
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        assert.equal(page.url(), origin + '/');
        return { scene: scene.name, width, calls, observations };
    } catch (error) {
        console.error(
            JSON.stringify({
                scene: scene.name,
                width,
                calls,
                refused,
                errors,
                observations,
            })
        );
        throw error;
    } finally {
        await context.close();
    }
}

export async function checkStarterPortalSearchVisibilityBrowser({
    starterDirectory,
    browser,
    selected = [],
}) {
    const { assets, sha256 } = starterAssets(starterDirectory);
    const cases = [];
    for (const width of widths)
        for (const scene of scenes)
            if (
                !selected.length ||
                selected.includes(scene.name) ||
                selected.includes(scene.name + ':' + width)
            )
                cases.push(await runScene(browser, assets, scene, width));
    assert.ok(cases.length > 0, 'Unknown Portal Search visibility scene');
    return { browser: browser.version(), starterSha256: sha256, cases };
}

if (
    process.argv[1] &&
    pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
    const [directory, output, ...selected] = process.argv.slice(2);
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
        const report = await checkStarterPortalSearchVisibilityBrowser({
            starterDirectory: resolve(directory),
            browser,
            selected,
        });
        const serialized = JSON.stringify(report, null, 2) + '\n';
        writeFileSync(output, serialized);
        process.stdout.write(serialized);
    } finally {
        await browser.close();
    }
}
