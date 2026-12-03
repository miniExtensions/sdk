// node scripts/check-starter-portal-grid-formula-links-browser.mjs <proof-dir> <receipt.json> [baseline]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const [proof, receiptPath, mode = 'candidate'] = process.argv.slice(2);
assert(proof && receiptPath && ['candidate', 'baseline'].includes(mode));
const starter = join(proof, 'starter');
const main = readFileSync(join(starter, 'main.js'));
const styles = readFileSync(join(starter, 'styles.css'));
const html = readFileSync(join(starter, 'index.html'), 'utf8').replace(
    /<script\b[^>]*>[\s\S]*?<\/script>/,
    '<script type="module" src="./main.js"></script>'
);
const assets = new Map([
    ['/starter/', ['text/html', html]],
    ['/starter/main.js', ['text/javascript', main]],
    ['/starter/styles.css', ['text/css', styles]],
    ['/styles.css', ['text/css', styles]],
    ['/favicon.ico', ['image/x-icon', Buffer.alloc(0)]],
]);
if (existsSync(join(proof, 'proof.css')))
    assets.set('/proof.css', [
        'text/css',
        readFileSync(join(proof, 'proof.css')),
    ]);

const { makePortal, makeForm, page: portalPage } = portalRecipeFixtures;
const origin = 'http://127.0.0.1:4173';
const address = 'https://example.com/formula-ticket?q=synthetic#section';
const sentence = 'Read ' + address + ' for details';
const tableId = 'tbl_paginated';
const linkId = 'fld_paginated';
const childId = 'ext_synthetic_child';
const formulaId = 'fld_formula_result';
const primary = {
    id: 'fld_name',
    name: 'Title',
    isPrimaryField: true,
    isComputed: false,
    config: { type: 'singleLineText', options: null },
};
const formula = {
    id: formulaId,
    name: 'Formula result',
    description: '',
    isComputed: true,
    isPrimaryField: false,
    config: {
        type: 'formula',
        options: {
            isValid: true,
            result: { type: 'singleLineText', options: null },
        },
    },
};
const load = 'fetchExtensionForEndUser';
const read = 'fetchRecordsForLinkedTableOnPortal';
const initialRequests = [
    [load, null],
    [read, null],
];
const childRequest = [load, 'rec_Linked'];
const values = [
    ['Linked', sentence],
    ['Plain', 'Literal formula note'],
    ['Empty', ''],
    ['Missing', undefined],
];
const unsafe = 'Literal <b>javascript:alert(1)</b> and data:text/plain,hello';
const file = 'Local file://example.com/report only';
const multi =
    'First example.com/report, then person@example.com; final https://example.com/end?x=1#done.';
const website = 'https://example.com/website?q=other#separate';
const detail = (field, options = {}) => ({
    fieldId: field.id,
    fieldName: field.name,
    titleOverride: null,
    isHidden: false,
    miniExtConfig: { readOnly: true },
    fieldIsInEditingChildForm: false,
    childFormField: null,
    ...options,
});

function fixture(policy) {
    const portal = makePortal();
    Object.assign(portal, {
        extensionId: 'ext_pagination_entrypoint',
        workspaceId: 'wsp_synthetic',
        language: 'en',
    });
    const link = {
        id: linkId,
        name: 'Paginated records',
        config: {
            type: 'multipleRecordLinks',
            options: {
                linkedTableId: tableId,
                isReversed: false,
                prefersSingleRecordLink: false,
            },
        },
    };
    const schema = {
        fieldType: 'multipleRecordLinks',
        airtableField: link,
        miniExtConfig: {
            layout: 'grid',
            onMobileShowRecordsAs: 'list',
            hideDownloadCSVButton: true,
            disableInlineEdit: true,
            allowEditingRecords: true,
            extensionIdForEditing: childId,
            openRecordsAs: 'modal',
            customViews: [
                {
                    id: 'view_pages',
                    config: {
                        name: 'Pages',
                        disableEditingForCustomView: false,
                        labelTypeForCustomView: 'custom',
                    },
                },
            ],
        },
    };
    Object.assign(portal.payload, {
        extensionName: 'Pagination Portal',
        baseId: 'app_synthetic',
        fieldIdsInPortal: [linkId],
        usersTableFields: [link],
        fieldIdsToSchemas: { [linkId]: schema },
        fieldNamesToSchemas: { [link.name]: schema },
        linkedRecordFieldIdToDetailFields: {},
        linkedRecordFieldIdToFieldsTitles: {},
        initialLinkedTableStates: {},
        formRecord: {
            type: 'edit',
            tableId: 'tbl_users',
            recordId: 'rec_member',
            data: { [linkId]: [] },
        },
    });

    const rows = values.map(([name, value]) => ({
        id: 'rec_' + name,
        fields: {
            [primary.id]: name,
            ...(value === undefined ? {} : { [formulaId]: value }),
        },
    }));
    const fields = [primary, formula];
    const details = [detail(formula)];
    if (policy) {
        const add = (name, value, overrides = {}, presentation = {}) => {
            const field = {
                ...formula,
                id: 'fld_' + fields.length,
                name,
                ...overrides,
            };
            fields.push(field);
            details.push(detail(field, presentation));
            rows[0].fields[field.id] = value;
        };
        add(
            'Masked formula',
            sentence,
            {},
            {
                miniExtConfig: { readOnly: true, obscurePassword: true },
            }
        );
        add(
            'Login-masked formula',
            sentence,
            {},
            {
                miniExtConfig: {
                    readOnly: true,
                    maskPasswordOnLoginScreen: true,
                },
            }
        );
        add('Hidden formula', sentence, {}, { isHidden: true });
        add('Numeric formula', sentence, {
            config: {
                type: 'formula',
                options: {
                    isValid: true,
                    result: { type: 'number', options: { precision: 0 } },
                },
            },
        });
        add('Invalid formula', sentence, {
            config: {
                ...formula.config,
                options: { ...formula.config.options, isValid: false },
            },
        });
        add('Noncomputed formula', sentence, { isComputed: false });
        add('Nonstrings', 42);
        add('Unsafe formula', unsafe);
        add('File formula', file);
        add('Multiple links formula', multi);
        add(
            'Special display formula',
            sentence,
            {},
            {
                miniExtConfig: { readOnly: true, displayAsButton: true },
            }
        );
        add(
            'HTML display formula',
            sentence,
            {},
            {
                miniExtConfig: { readOnly: true, renderFormulaAsHTML: true },
            }
        );
        add(
            'Attachment display formula',
            sentence,
            {},
            {
                miniExtConfig: {
                    readOnly: true,
                    renderFormulaAsAttachment: true,
                },
            }
        );
        add(
            'Website',
            website,
            {
                config: { type: 'url', options: null },
                isComputed: false,
            },
            {
                miniExtConfig: {
                    readOnly: true,
                    displayAsButton: true,
                    validUrlButtonLabel: 'Visit Website',
                },
            }
        );
    }
    const records = portalPage(rows, null, {
        customViewDetailFields: { [linkId]: details },
    });
    records.tableIdsToLinkedTableStates = {
        [tableId]: {
            airtableFields: fields,
            recordIdsToAirtableRecords: Object.fromEntries(
                rows.map((row) => [row.id, row])
            ),
        },
    };
    return { portal, records, rows };
}

function childPage(portal, body) {
    const child = makeForm(body);
    const name = { ...primary, name: 'Name' };
    const schema = {
        fieldType: 'singleLineText',
        airtableField: name,
        miniExtConfig: { readOnly: true },
    };
    Object.assign(child, {
        extensionId: childId,
        workspaceId: portal.workspaceId,
    });
    Object.assign(child.payload, {
        extensionName: 'Navigation child',
        baseId: portal.payload.baseId,
        formRecord: {
            type: 'edit',
            recordId: 'rec_Linked',
            tableId,
            data: { [name.id]: 'Child rec_Linked' },
        },
        fieldIdsInForm: [name.id],
        fieldIdsToSchemas: { [name.id]: schema },
        fieldNamesToSchemas: { Name: schema },
        urlPrefilledFieldIds: [],
    });
    child.payload.publicFields.state.tableId = tableId;
    return child;
}

async function check(browser, checked, policy) {
    const { portal, records, rows } = fixture(policy);
    const originalRows = structuredClone(rows);
    const context = await browser.newContext({
        viewport: { width: 1000, height: 780 },
        serviceWorkers: 'block',
    });
    try {
        await context.route('**/*', (route) => {
            const request = route.request();
            const url = new URL(request.url());
            const asset = url.origin === origin && assets.get(url.pathname);
            if (request.method() === 'GET' && asset)
                return route.fulfill({ contentType: asset[0], body: asset[1] });
            checked.refused.push(request.url());
            return route.abort();
        });
        await context.exposeBinding('__formulaLinksFixture', (_, request) => {
            const url = new URL(request.url);
            const operation = url.searchParams.get('route');
            const body = request.body;
            const selected =
                body?.childExtensionInfo?.accessType?.childExtensionRecordId;
            checked.requests.push([operation, selected ?? null]);
            if (url.origin === origin) {
                if (operation === read) return records;
                if (operation === load && !body?.childExtensionInfo)
                    return portal;
                if (operation === load && !policy && selected === 'rec_Linked')
                    return childPage(portal, body);
            }
            throw new Error(
                'Unexpected Formula Grid fixture request ' + request.url
            );
        });
        // Both an official proof shell and a copied starter use only synthetic responses.
        await context.addInitScript(() => {
            window.fetch = async (input, init) => {
                const request = new Request(input, init);
                request.signal.throwIfAborted();
                const response = await window.__formulaLinksFixture({
                    url: request.url,
                    body: request.body === null ? null : await request.json(),
                });
                request.signal.throwIfAborted();
                return Response.json(response);
            };
        });

        const page = await context.newPage();
        page.setDefaultTimeout(6000);
        page.on('pageerror', (error) => checked.errors.push(error.message));
        await page.goto(origin + '/starter/');
        await page.locator('#api-origin').fill(origin);
        await page.locator('#share-id').fill('shr_pagination');
        await page.getByRole('button', { name: 'Connect and load' }).click();
        await page
            .getByRole('button', { name: 'Load records', exact: true })
            .click();

        const row = (id) => page.locator(`tr[data-record-id="${id}"]`);
        await row('rec_Missing').waitFor();
        const table = page.locator('table').filter({ has: row('rec_Missing') });
        const headers = (await table.locator('thead th').allTextContents()).map(
            (label) => label.trim()
        );
        const cell = (title, id = 'rec_Linked') => {
            const index = headers.indexOf(title);
            assert.notEqual(index, -1, 'Missing Grid column ' + title);
            return row(id).locator('td').nth(index);
        };
        const gridIds = () =>
            table
                .locator('tbody tr[data-record-id]')
                .evaluateAll((elements) =>
                    elements.map((element) => element.dataset.recordId)
                );
        assert.deepEqual(
            await gridIds(),
            rows.map(({ id }) => id)
        );
        checked.cells = await Promise.all(
            rows.map(async ({ id }) => ({
                id,
                ...(await cell('Formula result', id).evaluate((element) => ({
                    text: element.textContent.trim(),
                    links: [...element.querySelectorAll('a[href]')].map(
                        (anchor) => ({
                            text: anchor.textContent,
                            href: anchor.getAttribute('href'),
                            target: anchor.target,
                        })
                    ),
                }))),
            }))
        );
        assert.deepEqual(
            checked.cells,
            values.map(([name, value]) => ({
                id: 'rec_' + name,
                text: value ?? '',
                links:
                    mode === 'candidate' && name === 'Linked'
                        ? [{ text: address, href: address, target: '_blank' }]
                        : [],
            }))
        );
        assert.deepEqual(checked.requests, initialRequests);
        const panel = page.locator('[data-outer-form-panel]');
        await page.evaluate(() => {
            window.formulaSubmits = 0;
            document.addEventListener(
                'submit',
                () => window.formulaSubmits++,
                true
            );
        });
        const anchor = cell('Formula result').getByRole('link', {
            name: address,
            exact: true,
        });
        if (policy) {
            assert.ok(!headers.includes('Hidden formula'));
            for (const title of ['Masked formula', 'Login-masked formula'])
                assert.equal(await cell(title).textContent(), '••••••••');
            for (const title of [
                'Masked formula',
                'Login-masked formula',
                'Numeric formula',
                'Invalid formula',
                'Noncomputed formula',
                'Nonstrings',
                'Unsafe formula',
                'File formula',
                'Special display formula',
                'HTML display formula',
                'Attachment display formula',
            ])
                assert.equal(
                    await cell(title).locator('a[href]').count(),
                    0,
                    title
                );
            const unsafeCell = cell('Unsafe formula');
            assert.equal(await unsafeCell.textContent(), unsafe);
            assert.equal(await unsafeCell.locator('b').count(), 0);
            assert.equal(await cell('File formula').textContent(), file);
            const multiCell = cell('Multiple links formula');
            assert.equal(await multiCell.textContent(), multi);
            const multiLinks = await multiCell
                .getByRole('link')
                .evaluateAll((links) =>
                    links.map((link) => ({
                        text: link.textContent,
                        href: link.getAttribute('href'),
                        target: link.target,
                    }))
                );
            assert.deepEqual(
                multiLinks,
                mode === 'baseline'
                    ? []
                    : [
                          {
                              text: 'example.com/report',
                              href: 'http://example.com/report',
                              target: '_blank',
                          },
                          {
                              text: 'person@example.com',
                              href: 'mailto:person@example.com',
                              target: '_blank',
                          },
                          {
                              text: 'https://example.com/end?x=1#done',
                              href: 'https://example.com/end?x=1#done',
                              target: '_blank',
                          },
                      ]
            );
            const websiteButton = cell('Website').getByRole('link', {
                name: 'Visit Website',
                exact: true,
            });
            assert.equal(await websiteButton.getAttribute('href'), website);
            assert.equal(await websiteButton.getAttribute('target'), '_blank');
            checked.controls = {
                hidden: !headers.includes('Hidden formula'),
                masked: await cell('Masked formula').textContent(),
                loginMasked: await cell('Login-masked formula').textContent(),
                unsafe: await unsafeCell.textContent(),
                file: await cell('File formula').textContent(),
                multiLinks,
                website: await websiteButton.getAttribute('href'),
            };

            if (mode === 'candidate') {
                const retained = await anchor.elementHandle();
                assert.ok(retained);
                await page
                    .getByRole('button', { name: 'Disconnect', exact: true })
                    .click();
                await row('rec_Linked').waitFor({ state: 'detached' });
                checked.retired = await retained.evaluate((element) => {
                    const hrefBeforeClick = element.getAttribute('href');
                    const click = new MouseEvent('click', {
                        cancelable: true,
                        bubbles: true,
                    });
                    element.dispatchEvent(click);
                    return {
                        connected: element.isConnected,
                        hrefBeforeClick,
                        href: element.getAttribute('href'),
                        inert: element.inert,
                        blocked: click.defaultPrevented,
                    };
                });
                assert.deepEqual(checked.retired, {
                    connected: false,
                    hrefBeforeClick: null,
                    href: null,
                    inert: true,
                    blocked: true,
                });
                await retained.dispose();
            }
            assert.deepEqual(checked.requests, initialRequests);
            assert.equal(await panel.count(), 0);
        } else {
            if (mode === 'candidate') {
                // Start at the preceding mounted control and use the actual browser Tab order.
                checked.previousFocus = await anchor.evaluate((element) => {
                    const tabbable = Array.from(
                        document.querySelectorAll(
                            'a[href],button,input,select,textarea,[tabindex],summary'
                        )
                    ).filter(
                        (node) =>
                            node.tabIndex >= 0 &&
                            !node.matches(':disabled') &&
                            node.getClientRects().length > 0 &&
                            !node.closest('[inert]')
                    );
                    const previous = tabbable[tabbable.indexOf(element) - 1];
                    if (!previous)
                        throw new Error(
                            'Formula link has no preceding tab stop'
                        );
                    previous.focus();
                    if (document.activeElement !== previous)
                        throw new Error(
                            'Preceding tab stop did not take focus'
                        );
                    window.formulaKeys = [];
                    document.addEventListener(
                        'keydown',
                        (event) => {
                            window.formulaKeys.push({
                                key: event.key,
                                trusted: event.isTrusted,
                            });
                        },
                        true
                    );
                    window.formulaActivations = [];
                    element.addEventListener('click', (event) => {
                        window.formulaActivations.push({
                            trusted: event.isTrusted,
                            preventedByPresenter: event.defaultPrevented,
                            href: element.getAttribute('href'),
                        });
                        event.preventDefault();
                    });
                    return (
                        previous.textContent.trim() ||
                        previous.id ||
                        previous.tagName
                    );
                });
                await page.keyboard.press('Tab');
                assert.equal(
                    await anchor.evaluate(
                        (element) => document.activeElement === element
                    ),
                    true
                );
                await page.keyboard.press('Enter');
                const activation = await page.evaluate(() => ({
                    keys: window.formulaKeys,
                    activations: window.formulaActivations,
                }));
                checked.activation = activation;
                assert.deepEqual(activation, {
                    keys: [
                        { key: 'Tab', trusted: true },
                        { key: 'Enter', trusted: true },
                    ],
                    activations: [
                        {
                            trusted: true,
                            preventedByPresenter: false,
                            href: address,
                        },
                    ],
                });
                assert.deepEqual(
                    await gridIds(),
                    rows.map(({ id }) => id)
                );
                assert.equal(context.pages().length, 1);
                assert.equal(page.url(), origin + '/starter/');
            }
            assert.deepEqual(checked.requests, initialRequests);
            assert.equal(await panel.count(), 0);
            assert.equal(await page.evaluate(() => window.formulaSubmits), 0);
            await row('rec_Linked')
                .getByRole('button', { name: 'Open Form', exact: true })
                .click();
            const name = panel.locator('[data-field-id="fld_name"]');
            await name.waitFor();
            checked.child = await name.inputValue();
            assert.equal(checked.child, 'Child rec_Linked');
            assert.deepEqual(checked.requests, [
                ...initialRequests,
                childRequest,
            ]);
        }
        checked.submits = await page.evaluate(() => window.formulaSubmits);
        assert.equal(checked.submits, 0);
        assert.deepEqual(rows, originalRows);
        assert.deepEqual(checked.refused, []);
        assert.deepEqual(checked.errors, []);
    } finally {
        await context.close();
    }
}

const browser = await chromium.launch({
    executablePath: process.env.SDK_NATIVE_CHROMIUM ?? '/usr/bin/chromium',
    headless: true,
    args: ['--disable-background-networking'],
});
const receipt = {
    mode,
    chromium: browser.version(),
    mainSha256: createHash('sha256').update(main).digest('hex'),
    cases: [],
};
try {
    for (const policy of [false, true]) {
        const checked = {
            scenario: policy ? 'display-and-retirement' : 'exact-ticket',
            requests: [],
            refused: [],
            errors: [],
        };
        receipt.cases.push(checked);
        await check(browser, checked, policy);
    }
} finally {
    await browser.close();
    writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
}
console.log(
    'Packed Form Grid Formula link proof passed.',
    receipt.cases.length
);
