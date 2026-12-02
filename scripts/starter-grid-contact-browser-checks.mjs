import assert from 'node:assert/strict';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const adjacent = 'fld_adjacent';
const number = '+233 20 123 4567';
const protectedDigits = '7788990';
const protectedPhone = '+233 20 ' + protectedDigits;
const draft = 'Keep adjacent draft';
const emptyLabel = 'Pas de Valeur';
const markup = '<img src=x> & "text"';

const phoneCases = [
    {
        mode: 'populated',
        value: number,
        text: number,
        link: true,
        activate: true,
    },
    { mode: 'null', value: null, text: emptyLabel },
    { mode: 'empty', value: '', text: emptyLabel },
    { mode: 'masked', value: protectedPhone, text: '••••••••', redacted: true },
    {
        mode: 'child-mask',
        value: protectedPhone,
        text: '••••••••',
        redacted: true,
    },
    { mode: 'hidden', value: protectedPhone, redacted: true },
    { mode: 'literal', value: markup, text: markup, link: true },
    { mode: 'writable', value: number, text: number, editable: true },
];

const address = 'Case.Tag@Example.COM';
const protectedEmail = 'private-owner@Example.COM';
const emailCases = [
    {
        mode: 'populated',
        value: address,
        text: address,
        href: 'mailto:Case.Tag@Example.COM',
        activate: true,
    },
    ...[
        ['hash', 'order#42@example.com', 'order%2342@example.com'],
        ['query', 'orders?west@example.com', 'orders%3Fwest@example.com'],
        ['percent', 'sales%2Fdesk@example.com', 'sales%252Fdesk@example.com'],
        ['plus', 'Tag+Next@Example.COM', 'Tag+Next@Example.COM'],
    ].map(([mode, value, recipient]) => ({
        mode,
        value,
        text: value,
        href: 'mailto:' + recipient,
        activate: true,
    })),
    { mode: 'null', value: null, text: '' },
    { mode: 'empty', value: '', text: '' },
    { mode: 'masked', value: protectedEmail, text: '••••••••', redacted: true },
    {
        mode: 'child-mask',
        value: protectedEmail,
        text: '••••••••',
        redacted: true,
    },
    { mode: 'hidden', value: protectedEmail, redacted: true },
    { mode: 'computed', value: address, text: address },
    { mode: 'writable', value: address, text: address, editable: true },
    {
        mode: 'attachment-display',
        value: address,
        text: 'Value unavailable',
        displayConfig: { displayAsAttachments: true },
    },
    {
        mode: 'button-display',
        value: address,
        text: 'Value unavailable',
        displayConfig: { displayAsButton: true },
    },
    {
        mode: 'authored-uri',
        value: 'mailto:' + address + '?subject=Hi',
        text: 'mailto:' + address + '?subject=Hi',
    },
    {
        mode: 'literal',
        value: '<img src=x> ' + address,
        text: '<img src=x> ' + address,
    },
    {
        mode: 'mobile-list',
        value: address,
        text: address,
        mobileList: true,
    },
];

const phone = {
    fieldId: 'fld_phone',
    rowId: 'rec_phone',
    name: 'Contact phone',
    type: 'phoneNumber',
    scheme: 'tel:',
    protectedText: protectedDigits,
    rel: 'noreferrer',
};
const email = {
    fieldId: 'fld_email',
    rowId: 'rec_email',
    name: 'Contact email',
    type: 'email',
    scheme: 'mailto:',
    protectedText: protectedEmail,
    rel: null,
};

function fixture(example, { fieldId, rowId, name, type }) {
    const { makePortal, page } = portalRecipeFixtures;
    const loaded = makePortal();
    loaded.language = 'fr';
    const editable = example.editable === true;
    Object.assign(loaded.payload.fieldIdsToSchemas.fld_children.miniExtConfig, {
        layout: 'grid',
        disableInlineEdit: !editable,
        ...(example.mobileList && {
            allowCreatingRecords: false,
            onMobileShowRecordsAs: 'list',
        }),
        customViews: [
            {
                id: 'view_example',
                config: {
                    name: 'Example view',
                    layout: 'grid',
                    disableEditingForCustomView: !editable,
                },
            },
        ],
    });
    const fieldConfig = {
        readOnly: !editable,
        ...(type === 'phoneNumber' && {
            showCountryCodes: true,
            defaultCountryCode: 'GH',
        }),
        ...example.displayConfig,
    };
    const detail = (id, fieldName, miniExtConfig) => ({
        fieldId: id,
        fieldName,
        miniExtConfig,
        titleOverride: null,
        isHidden: false,
        fieldIsInEditingChildForm: false,
        childFormField: null,
    });
    const contact = detail(fieldId, name, fieldConfig);
    if (example.mode === 'hidden') contact.isHidden = true;
    if (example.mode === 'masked') fieldConfig.obscurePassword = true;
    if (example.mode === 'child-mask') {
        contact.fieldIsInEditingChildForm = true;
        contact.childFormField = {
            idOrName: { type: 'id', id: fieldId },
            config: {
                type,
                config: { ...fieldConfig, obscurePassword: true },
            },
        };
    }
    const rows = page(
        [
            {
                id: rowId,
                fields: { [fieldId]: example.value, [adjacent]: draft },
            },
        ],
        null,
        {
            customViewDetailFields: {
                fld_children: [contact, detail(adjacent, 'Adjacent draft', {})],
            },
        }
    );
    rows.tableIdsToLinkedTableStates.tbl_children.airtableFields = [
        {
            id: fieldId,
            name,
            isComputed: example.mode === 'computed',
            isPrimaryField: false,
            config: { type, options: null },
        },
        {
            id: adjacent,
            name: 'Adjacent draft',
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'singleLineText', options: null },
        },
    ];
    return { loaded, rows };
}

async function checkCase(browser, { origin, api, assets }, example, profile) {
    const { name, rowId, scheme } = profile;
    const rowSelector = example.mobileList
        ? `ul[data-portal-record-list] > li[data-record-id="${rowId}"]`
        : `tr[data-record-id="${rowId}"]`;
    const linkSelector = `a[href^="${scheme}"]`;
    const href = example.href ?? (example.link ? scheme + example.value : null);
    const context = await browser.newContext({
        viewport: { width: example.mobileList ? 375 : 1280, height: 800 },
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
            ({ api, loaded, rows, linkSelector }) => {
                const trace = {
                    routes: [],
                    submits: 0,
                    entered: 0,
                    activations: [],
                    rowClicks: 0,
                };
                window.gridContactProof = trace;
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
                        if (route === 'fetchRecordsForLinkedTableOnPortal')
                            return Response.json(rows);
                    }
                    throw Error(
                        'Unexpected installed contact operation: ' + route
                    );
                };
                document.addEventListener(
                    'keydown',
                    (event) => {
                        if (
                            event.key === 'Enter' &&
                            event.isTrusted &&
                            event.target.closest?.(linkSelector)
                        )
                            trace.entered++;
                    },
                    true
                );
                document.addEventListener(
                    'submit',
                    (event) => {
                        if (!event.target.closest('#screen')) return;
                        trace.submits++;
                        event.preventDefault();
                    },
                    true
                );
            },
            { api, linkSelector, ...fixture(example, profile) }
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
        const row = screen.locator(rowSelector);
        await row.waitFor();
        await page.waitForFunction(
            () =>
                document.getElementById('screen')?.getAttribute('aria-busy') ===
                'false'
        );
        const original = await row.elementHandle();
        await original.evaluate((node) =>
            node.addEventListener(
                'click',
                () => window.gridContactProof.rowClicks++
            )
        );
        let contact, neighbor;
        if (example.mobileList) {
            assert.equal(await screen.locator('table').count(), 0);
            contact = row.locator(`[data-field-id="${profile.fieldId}"] dd`);
            neighbor = row.locator(`[data-field-id="${adjacent}"] dd`);
        } else {
            const headers = await row
                .locator('xpath=ancestor::table')
                .locator('thead th')
                .allTextContents();
            const index = headers.indexOf(name);
            assert.equal(index, example.mode === 'hidden' ? -1 : 0);
            contact = index < 0 ? null : row.locator('td').nth(index);
            neighbor = row.locator('td').nth(headers.indexOf('Adjacent draft'));
        }
        const plainText = (cell) =>
            cell.evaluate((node) =>
                [...node.childNodes]
                    .filter((child) => child.nodeType === Node.TEXT_NODE)
                    .map((child) => child.textContent)
                    .join('')
            );
        const adjacentText = await plainText(neighbor);
        assert.equal(adjacentText, draft);

        const link = row.locator(linkSelector);
        assert.equal(await link.count(), href === null ? 0 : 1);
        let anchor, retired, retainedLink;
        if (contact) {
            assert.equal(
                await contact.locator('a').count(),
                href === null ? 0 : 1
            );
            const displayed = example.editable
                ? await plainText(contact)
                : await contact.textContent();
            assert.equal(displayed, example.text);
            assert.equal(
                await contact
                    .locator('button, input, select, textarea')
                    .count(),
                example.editable ? 1 : 0
            );
            if (example.editable)
                assert.equal(
                    await contact
                        .getByRole('button', { name: 'Edit cell', exact: true })
                        .count(),
                    1
                );
        }
        if (href !== null) {
            assert.equal(
                await row
                    .getByRole('link', { name: example.value, exact: true })
                    .count(),
                1
            );
            anchor = {
                text: await link.textContent(),
                href: await link.getAttribute('href'),
                target: await link.getAttribute('target'),
                rel: await link.getAttribute('rel'),
            };
            assert.deepEqual(anchor, {
                text: example.value,
                href,
                target: '_blank',
                rel: profile.rel,
            });
            if (scheme === 'mailto:') {
                const parsed = new URL(anchor.href);
                assert.equal(
                    decodeURIComponent(parsed.pathname),
                    example.value
                );
                assert.equal(parsed.search, '');
                assert.equal(parsed.hash, '');
            }
            retainedLink = await link.elementHandle();
        }
        assert.equal(await row.locator('img[src=x], script').count(), 0);
        if (example.redacted) {
            const leaked = await screen.evaluate(
                (node, digits) =>
                    node.textContent.includes(digits) ||
                    [node, ...node.querySelectorAll('*')].some((element) =>
                        [...element.attributes].some((attribute) =>
                            attribute.value.includes(digits)
                        )
                    ),
                profile.protectedText
            );
            assert.equal(leaked, false);
        }
        if (example.activate) {
            // The starter's mounted listener runs first on this target.
            // Observe whether the starter leaves the external action active.
            await link.evaluate((node) => {
                node.addEventListener('click', (event) => {
                    const active = !event.defaultPrevented;
                    event.preventDefault();
                    window.gridContactProof.activations.push({
                        href: node.getAttribute('href'),
                        trusted: event.isTrusted,
                        detail: event.detail,
                        active,
                        intercepted: event.defaultPrevented,
                    });
                });
            });
            await load.focus();
            for (let index = 0; index < 18; index++) {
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
            await page.keyboard.press('Enter');
            assert(
                await link.evaluate((node) => document.activeElement === node)
            );
            assert.equal(context.pages().length, 1);
        }
        assert.equal(page.url(), url);
        assert(
            await original.evaluate(
                (node, selector) => node === document.querySelector(selector),
                rowSelector
            )
        );
        assert.equal(await row.getAttribute('aria-selected'), null);
        assert.equal(
            await screen.locator('form, [data-outer-form-panel]').count(),
            0
        );
        assert.equal(await plainText(neighbor), draft);
        await page.locator('#disconnect').click();
        assert.equal(await row.count(), 0);
        assert.equal(await screen.locator(linkSelector).count(), 0);
        if (retainedLink) {
            retired = await retainedLink.evaluate((node) => ({
                connected: node.isConnected,
                href: node.getAttribute('href'),
            }));
            assert.deepEqual(retired, { connected: false, href: null });
            await retainedLink.dispose();
        }
        await original.dispose();
        const trace = await page.evaluate(() => window.gridContactProof);
        assert.deepEqual(trace, {
            routes: [
                'fetchExtensionForEndUser',
                'fetchRecordsForLinkedTableOnPortal',
            ],
            submits: 0,
            entered: example.activate ? 1 : 0,
            activations: example.activate
                ? [
                      {
                          href,
                          trusted: true,
                          detail: 0,
                          active: true,
                          intercepted: true,
                      },
                  ]
                : [],
            rowClicks: 0,
        });
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        return {
            mode: example.mode,
            text: example.text,
            anchor,
            adjacent: adjacentText,
            sameRow: true,
            selected: false,
            openedChild: false,
            ...trace,
            refused,
            errors,
            retired,
            disconnected: true,
        };
    } finally {
        await context.close();
    }
}

export async function checkStarterGridPhone(browser, harness, results) {
    for (const example of phoneCases)
        results.push(await checkCase(browser, harness, example, phone));
}

export async function checkStarterGridEmail(browser, harness, results) {
    for (const example of emailCases)
        results.push(await checkCase(browser, harness, example, email));
}
