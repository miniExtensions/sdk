import assert from 'node:assert/strict';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const fieldId = 'fld_phone';
const adjacent = 'fld_adjacent';
const number = '+233 20 123 4567';
const protectedDigits = '7788990';
const protectedPhone = '+233 20 ' + protectedDigits;
const draft = 'Keep adjacent draft';
const emptyLabel = 'Pas de Valeur';
const markup = '<img src=x> & "text"';

const cases = [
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

function fixture(example) {
    const { makePortal, page } = portalRecipeFixtures;
    const loaded = makePortal();
    loaded.language = 'fr';
    const editable = example.editable === true;
    Object.assign(loaded.payload.fieldIdsToSchemas.fld_children.miniExtConfig, {
        layout: 'grid',
        disableInlineEdit: !editable,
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
    const phoneConfig = {
        readOnly: !editable,
        showCountryCodes: true,
        defaultCountryCode: 'GH',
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
    const phone = detail(fieldId, 'Contact phone', phoneConfig);
    if (example.mode === 'hidden') phone.isHidden = true;
    if (example.mode === 'masked') phoneConfig.obscurePassword = true;
    if (example.mode === 'child-mask') {
        phone.fieldIsInEditingChildForm = true;
        phone.childFormField = {
            idOrName: { type: 'id', id: fieldId },
            config: {
                type: 'phoneNumber',
                config: { ...phoneConfig, obscurePassword: true },
            },
        };
    }
    const rows = page(
        [
            {
                id: 'rec_phone',
                fields: { [fieldId]: example.value, [adjacent]: draft },
            },
        ],
        null,
        {
            customViewDetailFields: {
                fld_children: [phone, detail(adjacent, 'Adjacent draft', {})],
            },
        }
    );
    rows.tableIdsToLinkedTableStates.tbl_children.airtableFields = [
        {
            id: fieldId,
            name: 'Contact phone',
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'phoneNumber', options: null },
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

async function checkCase(browser, { origin, api, assets }, example) {
    const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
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
            ({ api, loaded, rows }) => {
                const trace = {
                    routes: [],
                    submits: 0,
                    entered: 0,
                    activations: [],
                    rowClicks: 0,
                };
                window.gridPhoneProof = trace;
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
                        'Unexpected installed Phone operation: ' + route
                    );
                };
                const telephone = (target) =>
                    target.closest?.('a[href^="tel:"]');
                document.addEventListener(
                    'keydown',
                    (event) => {
                        if (
                            event.key === 'Enter' &&
                            event.isTrusted &&
                            telephone(event.target)
                        )
                            trace.entered++;
                    },
                    true
                );
                document.addEventListener(
                    'click',
                    (event) => {
                        const link = telephone(event.target);
                        if (!link) return;
                        // Stop the external protocol at the fixture boundary while
                        // letting the real starter link handle click propagation.
                        const active = !event.defaultPrevented;
                        event.preventDefault();
                        trace.activations.push({
                            href: link.getAttribute('href'),
                            trusted: event.isTrusted,
                            detail: event.detail,
                            active,
                            intercepted: event.defaultPrevented,
                        });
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
        const row = screen.locator('tr[data-record-id="rec_phone"]');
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
                () => window.gridPhoneProof.rowClicks++
            )
        );
        const headers = await row
            .locator('xpath=ancestor::table')
            .locator('thead th')
            .allTextContents();
        const index = headers.indexOf('Contact phone');
        assert.equal(index, example.mode === 'hidden' ? -1 : 0);
        const neighbor = row
            .locator('td')
            .nth(headers.indexOf('Adjacent draft'));
        const plainText = (cell) =>
            cell.evaluate((node) =>
                [...node.childNodes]
                    .filter((child) => child.nodeType === Node.TEXT_NODE)
                    .map((child) => child.textContent)
                    .join('')
            );
        const adjacentText = await plainText(neighbor);
        assert.equal(adjacentText, draft);

        const phone = index < 0 ? null : row.locator('td').nth(index);
        const link = row.locator('a[href^="tel:"]');
        assert.equal(await link.count(), example.link ? 1 : 0);
        let anchor, retired, retainedLink;
        if (phone) {
            const displayed = example.editable
                ? await plainText(phone)
                : await phone.textContent();
            assert.equal(displayed, example.text);
            assert.equal(
                await phone.locator('button, input, select, textarea').count(),
                example.editable ? 1 : 0
            );
            if (example.editable)
                assert.equal(
                    await phone
                        .getByRole('button', { name: 'Edit cell', exact: true })
                        .count(),
                    1
                );
        }
        if (example.link) {
            anchor = {
                text: await link.textContent(),
                href: await link.getAttribute('href'),
                target: await link.getAttribute('target'),
                rel: await link.getAttribute('rel'),
            };
            assert.deepEqual(anchor, {
                text: example.value,
                href: 'tel:' + example.value,
                target: '_blank',
                rel: 'noreferrer',
            });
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
                protectedDigits
            );
            assert.equal(leaked, false);
        }
        if (example.activate) {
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
                (node) =>
                    node ===
                    document.querySelector('tr[data-record-id="rec_phone"]')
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
        assert.equal(await screen.locator('a[href^="tel:"]').count(), 0);
        if (retainedLink) {
            retired = await retainedLink.evaluate((node) => ({
                connected: node.isConnected,
                href: node.getAttribute('href'),
            }));
            assert.deepEqual(retired, { connected: false, href: null });
            await retainedLink.dispose();
        }
        await original.dispose();
        const trace = await page.evaluate(() => window.gridPhoneProof);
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
                          href: 'tel:' + number,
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
    for (const example of cases)
        results.push(await checkCase(browser, harness, example));
}
