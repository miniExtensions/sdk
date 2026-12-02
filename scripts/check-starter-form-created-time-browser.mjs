// Verify the installed/offline browser starter, with its main.js bytes unchanged.
// node scripts/check-starter-form-created-time-browser.mjs <proof-dir> <receipt.json> [baseline]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const [proofPath, receiptPath, mode = 'candidate'] = process.argv.slice(2);
assert(proofPath && receiptPath && ['baseline', 'candidate'].includes(mode));
const proof = resolve(proofPath);
const starter = join(proof, 'starter');
const html = readFileSync(join(starter, 'index.html'), 'utf8');
// The archived proof shell supplies a different fake backend. Use the same
// starter entry with this test's isolated fixture instead of that bootstrap.
const testHtml = html
    .replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i, '')
    .replace(
        /<script\b[^>]*>[\s\S]*?<\/script>/,
        '<script type="module" src="./main.js"></script>'
    );
const main = readFileSync(join(starter, 'main.js'));
const assets = new Map([
    ['/starter/', ['text/html', testHtml]],
    ['/starter/main.js', ['text/javascript', main]],
    [
        '/starter/styles.css',
        ['text/css', readFileSync(join(starter, 'styles.css'))],
    ],
    ['/styles.css', ['text/css', readFileSync(join(starter, 'styles.css'))]],
]);
if (existsSync(join(proof, 'proof.css'))) {
    assets.set('/proof.css', [
        'text/css',
        readFileSync(join(proof, 'proof.css')),
    ]);
}
const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const timestamp = '2024-02-03T12:13:00.000Z';
const mask = '••••••••';
const initialText = 'Existing record';
const draftText = 'Existing record with local edit';
const recordId = 'rec_created_A_local';
const tableId = 'tbl_created_time_local';
const dateFormat = { name: 'friendly', format: 'LL' };
const fieldCases = [
    {
        id: 'fld_date',
        name: 'Created time, date only',
        result: { type: 'date', options: { dateFormat } },
        output: 'February 3, 2024',
        frenchOutput: '3 février 2024',
        maskFlag: 'obscurePassword',
    },
    {
        id: 'fld_time',
        name: 'Created time, date with time',
        result: {
            type: 'dateTime',
            options: {
                dateFormat,
                timeFormat: { name: '24hour', format: 'HH:mm' },
                timeZone: 'utc',
            },
        },
        output: 'February 3, 2024 12:13',
        frenchOutput: '3 février 2024 12:13',
        maskFlag: 'maskPasswordOnLoginScreen',
    },
];
const originalValues = {
    fld_date: timestamp,
    fld_time: timestamp,
    fld_following: initialText,
};

function makePage(scenario) {
    const create = scenario === 'create';
    const form = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: { type: 'edit', childExtensionRecordId: recordId },
        },
    });
    const fields = [
        ...fieldCases.map(({ id, name, result, maskFlag }) => ({
            fieldType: 'createdTime',
            airtableField: {
                id,
                name,
                description: '',
                isComputed: true,
                isPrimaryField: false,
                config: { type: 'createdTime', options: { result } },
            },
            miniExtConfig: {
                hideFieldIfEmpty: false,
                ...(scenario === 'masked' ? { [maskFlag]: true } : {}),
            },
        })),
        {
            fieldType: 'singleLineText',
            airtableField: {
                id: 'fld_following',
                name: 'Following field',
                isComputed: false,
                isPrimaryField: true,
                config: { type: 'singleLineText', options: null },
            },
            miniExtConfig: { required: false },
        },
    ];
    Object.assign(form, {
        language: scenario === 'french' ? 'fr' : 'en',
        extensionId: 'ext_created_time_local',
    });
    Object.assign(form.payload.publicFields.state, {
        tableId,
        disableCreatingRecords: !create,
        disableAccessingExistingRecords: false,
        accessingRecordsMethod: 'uniqueLinkPerRecord',
        promptUserBeforeSubmission: true,
        enableFormComputeMode: false,
        enableCaptcha: false,
        saveFormProgress: false,
    });
    const data = structuredClone(originalValues);
    Object.assign(form.payload, {
        extensionName: 'Synthetic Created Time native Form',
        hasParentExtension: false,
        fieldIdsInForm: fields.map(({ airtableField }) => airtableField.id),
        fieldIdsToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.id, field])
        ),
        fieldNamesToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.name, field])
        ),
        formRecord: create
            ? { type: 'create', data }
            : { type: 'edit', tableId, recordId, data },
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return form;
}

async function observeField(form, { id, name }) {
    const group = form.getByRole('group', { name, exact: true });
    const control = form.locator(`textarea[data-field-id="${id}"]`);
    return {
        id,
        titleVisible: await form.getByText(name, { exact: true }).isVisible(),
        namedGroups: await group.count(),
        passive: await group.evaluateAll((nodes) => {
            const controlSelector =
                'a, button, input, textarea, select, [contenteditable], [tabindex], [role="textbox"], [role="link"], [role="button"]';
            return nodes.map((node) => ({
                text: node.textContent,
                visible: node.getClientRects().length !== 0,
                passive:
                    !node.parentElement.matches(controlSelector) &&
                    node.parentElement.querySelector(controlSelector) ===
                        null &&
                    node.closest('[inert]') === null,
            }));
        }),
        textareas: await control.evaluateAll((nodes) =>
            nodes.map((node) => ({
                value: node.value,
                disabled: node.disabled,
                readOnly: node.readOnly,
            }))
        ),
    };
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
    for (const [scenario, width, height] of [
        ['root-edit', 375, 780],
        ['root-edit', 1280, 720],
        ['french', 1280, 720],
        ['masked', 375, 780],
        ['create', 1280, 720],
    ]) {
        const formResponse = makePage(scenario);
        const requests = [];
        const blocked = [];
        const errors = [];
        const context = await browser.newContext({
            viewport: { width, height },
            serviceWorkers: 'block',
        });
        try {
            await context.route('**/*', (route) => {
                const url = new URL(route.request().url());
                const asset = url.origin === origin && assets.get(url.pathname);
                if (asset)
                    return route.fulfill({
                        contentType: asset[0],
                        body: asset[1],
                    });
                const operation = url.searchParams.get('route');
                if (url.origin === api) {
                    requests.push(operation);
                    if (
                        operation === 'fetchExtensionForEndUser' &&
                        requests.length === 1
                    )
                        return route.fulfill({ json: formResponse });
                }
                blocked.push(url.href);
                return route.abort();
            });
            const page = await context.newPage();
            page.setDefaultTimeout(8000);
            page.on('pageerror', (error) => errors.push(error.message));
            await page.goto(origin + '/starter/');
            await page.locator('#api-origin').fill(api);
            await page.locator('#share-id').fill('share_example');
            if (scenario !== 'create')
                await page.locator('#record-id').fill(recordId);
            await page
                .getByRole('button', { name: 'Connect and load' })
                .click();

            const following = page.getByRole('textbox', {
                name: 'Following field',
                exact: true,
            });
            await following.waitFor();
            const form = page
                .locator('#screen form')
                .filter({ has: following });
            const fields = await Promise.all(
                fieldCases.map((field) => observeField(form, field))
            );
            const followingBefore = await following.inputValue();
            const followingNode = await following.elementHandle();
            const logout = page.locator('#logout');
            await logout.focus();
            await page.keyboard.press('Tab');
            const forwardFocus = await following.evaluate(
                (node) => node === document.activeElement
            );
            await page.keyboard.press('ArrowRight');
            await page.keyboard.type(' with local edit');
            await page.keyboard.press('Shift+Tab');
            const reverseFocus = await logout.evaluate(
                (node) => node === document.activeElement
            );
            const followingAfter = await following.inputValue();
            const sameFollowingNode = await following.evaluate(
                (node, previous) => node === previous,
                followingNode
            );
            await followingNode.dispose();
            receipt.cases.push({
                scenario,
                width,
                height,
                fields,
                followingBefore,
                followingAfter,
                sameFollowingNode,
                forwardFocus,
                reverseFocus,
                requests,
                blocked,
                errors,
                originalValues: formResponse.payload.formRecord.data,
            });
        } finally {
            await context.close();
        }
    }
    for (const test of receipt.cases) {
        const description = `${test.scenario} at ${test.width}px`;
        assert.equal(test.followingBefore, initialText, description);
        assert.equal(test.followingAfter, draftText, description);
        assert.equal(test.sameFollowingNode, true, description);
        assert.equal(test.forwardFocus, true, description);
        assert.equal(test.reverseFocus, true, description);
        assert.deepEqual(
            test.requests,
            ['fetchExtensionForEndUser'],
            description
        );
        assert.deepEqual(test.blocked, [], description);
        assert.deepEqual(test.errors, [], description);
        assert.deepEqual(test.originalValues, originalValues, description);
        for (const [index, field] of test.fields.entries()) {
            const expected =
                test.scenario === 'french'
                    ? fieldCases[index].frenchOutput
                    : test.scenario === 'masked'
                      ? mask
                      : fieldCases[index].output;
            assert.equal(field.titleVisible, true, description);
            if (mode === 'baseline' || test.scenario === 'create') {
                assert.equal(field.namedGroups, 0, description);
                assert.deepEqual(
                    field.textareas,
                    [
                        {
                            value:
                                test.scenario === 'masked' ? mask : timestamp,
                            disabled: true,
                            readOnly: true,
                        },
                    ],
                    description
                );
            } else {
                assert.equal(field.namedGroups, 1, description);
                assert.deepEqual(
                    field.passive,
                    [{ text: expected, visible: true, passive: true }],
                    description
                );
                assert.deepEqual(field.textareas, [], description);
            }
        }
    }
} finally {
    await browser.close();
    writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
}
console.log(
    `Created Time browser checks passed (${mode}, ${receipt.cases.length} mounts).`
);
