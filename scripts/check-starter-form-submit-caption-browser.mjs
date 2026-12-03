// node scripts/check-starter-form-submit-caption-browser.mjs <proof-dir> <receipt.json> [baseline]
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
const html = readFileSync(join(starter, 'index.html'), 'utf8')
    .replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/i, '')
    .replace(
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

const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const tableId = 'tbl_readonly_footer';
const nameId = 'fld_required_name';
const noteId = 'fld_final_note';
const token = 'token_readonly_footer';
const initialRead = 'fetchExtensionForEndUser';
const caption = 'Complete intake';
const saveFallback = 'Save';
const requiredError = 'Required Name is required.';
const expectedSave = (answer, dirty) => ({
    formRecord: { type: 'create', data: { [nameId]: answer } },
    formFieldIdsWithUnsavedChanges: dirty ? [nameId] : [],
    extensionAccessToken: token,
    captchaVal: null,
    isComputeMode: false,
    searchQuery: {},
    context: { type: 'direct-url' },
    conditionalLinkedRecordFieldIdsToFilteringValues: {},
    miniExtStorageV4: {},
});
const cases = [
    { name: 'enabled', custom: caption, exercise: 'save' },
    { name: 'disabled', custom: 'Retained custom action', enabled: false },
    { name: 'blank', custom: '   ', enabled: true },
    { name: 'padded', custom: '  Complete   <intake>  ', enabled: true },
    { name: 'non-boolean', custom: caption, enabled: 'true' },
    { name: 'required-invalid', custom: caption, exercise: 'invalid' },
    { name: 'edit', custom: caption, edit: true },
    {
        name: 'compute',
        custom: caption,
        edit: true,
        state: {
            enableFormComputeMode: true,
            computeMode: 'manual',
            computeModeComputeButtonTitle: 'Calculate intake',
        },
    },
    {
        name: 'compute-create',
        custom: caption,
        state: { enableFormComputeMode: true },
    },
    {
        name: 'review',
        custom: caption,
        state: { promptUserBeforeSubmission: true },
    },
    {
        name: 'multi-page',
        custom: caption,
        state: { multiPageFormMode: 'multi-page' },
    },
    { name: 'parent', custom: caption, parent: true },
];

function fixture(scene) {
    const form = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: scene.edit
                ? { type: 'edit', childExtensionRecordId: 'rec_existing' }
                : { type: 'create' },
        },
    });
    const makeField = (id, name, miniExtConfig) => ({
        fieldType: 'singleLineText',
        airtableField: {
            id,
            name,
            description: '',
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'singleLineText', options: null },
        },
        miniExtConfig,
    });
    const fields = [
        makeField(nameId, 'Required Name', {
            required: true,
            ...(scene.name === 'multi-page'
                ? { enableSectionHeader: true, headerSectionTitle: 'Start' }
                : {}),
        }),
    ];
    if (scene.name === 'multi-page')
        fields.push(
            makeField(noteId, 'Final note', {
                enableSectionHeader: true,
                headerSectionTitle: 'Finish',
            })
        );
    const data = { [nameId]: scene.exercise === 'invalid' ? null : 'Ready' };
    if (scene.name === 'multi-page') data[noteId] = 'Last answer';
    Object.assign(form, {
        language: 'en',
        extensionId: 'ext_readonly_footer',
        workspaceId: 'wsp_readonly_footer',
    });
    Object.assign(form.payload, {
        extensionName: 'Read Only Footer Form',
        baseId: 'app_readonly_footer',
        extensionAccessToken: token,
        hasParentExtension: scene.parent === true,
        formRecord: scene.edit
            ? { type: 'edit', tableId, recordId: 'rec_existing', data }
            : { type: 'create', data },
        fieldIdsInForm: fields.map(({ airtableField }) => airtableField.id),
        fieldIdsToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.id, field])
        ),
        fieldNamesToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.name, field])
        ),
        formFieldIdsWithUnsavedChanges:
            scene.exercise === 'save' ? [nameId] : [],
        urlPrefilledFieldIds: [],
    });
    Object.assign(form.payload.publicFields.state, {
        tableId,
        enableSubmitButtonLabel: scene.enabled ?? true,
        formSaveButtonText: scene.custom,
        promptUserBeforeSubmission: false,
        enableFormComputeMode: false,
        enableCaptcha: false,
        saveFormProgress: false,
        ...(scene.exercise === 'save'
            ? { enableTracking: true, userIPAddressField: 'fld_synthetic_ip' }
            : {}),
        ...scene.state,
    });
    return form;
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
    for (const scene of cases) {
        const checked = {
            name: scene.name,
            routes: [],
            saves: [],
            blocked: [],
            errors: [],
        };
        receipt.cases.push(checked);
        const response = fixture(scene);
        const context = await browser.newContext({
            viewport: { width: 1000, height: 780 },
            serviceWorkers: 'block',
        });
        try {
            await context.route('**/*', (route) => {
                const request = route.request();
                const url = new URL(request.url());
                const asset = url.origin === origin && assets.get(url.pathname);
                if (asset)
                    return route.fulfill({
                        contentType: asset[0],
                        body: asset[1],
                    });
                if (url.origin === api) {
                    const operation = url.searchParams.get('route');
                    checked.routes.push(operation);
                    if (operation === initialRead)
                        return route.fulfill({ json: response });
                    if (
                        operation === 'saveForm' &&
                        request.method() === 'POST'
                    ) {
                        const input = request.postDataJSON();
                        checked.saves.push(input);
                        if (scene.exercise === 'invalid') {
                            return route.fulfill({
                                json: {
                                    type: 'error',
                                    formErrors: { [nameId]: requiredError },
                                    formValidationErrors: [
                                        {
                                            fieldId: nameId,
                                            fieldTitle: 'Required Name',
                                            errorMessage: requiredError,
                                        },
                                    ],
                                },
                            });
                        }
                        return route.fulfill({
                            json: {
                                type: 'saved',
                                tableId,
                                context: { type: 'direct-url' },
                                loggedInUserRecord: null,
                                record: {
                                    id: 'rec_intake',
                                    fields: input.formRecord.data,
                                },
                            },
                        });
                    }
                }
                checked.blocked.push(url.href);
                return route.abort();
            });
            const page = await context.newPage();
            page.setDefaultTimeout(5500);
            page.on('pageerror', (error) => checked.errors.push(error.message));
            await page.goto(origin + '/starter/');
            await page.locator('#api-origin').fill(api);
            await page.locator('#share-id').fill('shr_readonly_footer');
            if (scene.edit)
                await page.locator('#record-id').fill('rec_existing');
            await page
                .getByRole('button', { name: 'Connect and load' })
                .click();
            const input = page.locator(
                `#screen input[data-field-id="${nameId}"]`
            );
            await input.waitFor();
            const form = input.locator('xpath=ancestor::form[1]');
            const button = form.locator('button[type="submit"]');
            if (scene.name === 'compute') await input.fill('Ready to compute');
            if (scene.name === 'multi-page') {
                const next = form.getByRole('button', {
                    name: 'Next',
                    exact: true,
                });
                assert.equal(await button.isVisible(), false);
                await next.click();
                await page
                    .locator(`#screen input[data-field-id="${noteId}"]`)
                    .waitFor();
                checked.initialPage = 'Next';
            }
            await button.waitFor();
            const usesCaption =
                mode === 'candidate' &&
                ['enabled', 'padded', 'required-invalid'].includes(scene.name);
            const expectedText = usesCaption
                ? scene.custom
                : scene.name === 'compute'
                  ? 'Calculate intake'
                  : saveFallback;
            const expectedName = expectedText.trim().replace(/\s+/g, ' ');
            checked.caption = await button.evaluate((node) => ({
                text: node.textContent,
                type: node.type,
                ariaLabel: node.getAttribute('aria-label'),
                ariaLabelledby: node.getAttribute('aria-labelledby'),
                literalText:
                    node.childNodes.length === 1 &&
                    node.firstChild.nodeType === Node.TEXT_NODE,
            }));
            checked.accessibility = (await button.ariaSnapshot()).trim();
            assert.deepEqual(checked.caption, {
                text: expectedText,
                type: 'submit',
                ariaLabel: null,
                ariaLabelledby: null,
                literalText: true,
            });
            assert.equal(
                await form
                    .getByRole('button', {
                        name: expectedName,
                        exact: true,
                    })
                    .count(),
                1
            );
            assert(
                checked.accessibility.startsWith(`- button "${expectedName}"`)
            );
            assert.equal(await button.isEnabled(), true);
            await button.focus();
            checked.focused = await button.evaluate(
                (node) => node === document.activeElement
            );
            assert(checked.focused);
            checked.beforeActivation = [...checked.routes];
            assert.deepEqual(checked.beforeActivation, [initialRead]);
            assert.equal(checked.saves.length, 0);

            if (mode === 'candidate' && scene.exercise === 'save') {
                const notice = form.locator('[data-form-ip-disclosure]');
                await notice.waitFor();
                checked.ipNotice = await notice.textContent();
                assert.equal(
                    checked.ipNotice,
                    'Your IP address will be collected when you submit this form.'
                );
            }

            if (scene.exercise || scene.name === 'review') {
                await button.evaluate((node) => {
                    const form = node.form;
                    window.captionEvents = [];
                    node.addEventListener('click', (event) =>
                        window.captionEvents.push(['click', event.isTrusted])
                    );
                    form.addEventListener('submit', (event) =>
                        window.captionEvents.push([
                            'submit',
                            event.isTrusted,
                            event.submitter === node,
                        ])
                    );
                });
                await page.keyboard.press('Enter');
                if (scene.exercise === 'save') {
                    await page
                        .getByText('Saved record rec_intake.', { exact: false })
                        .waitFor();
                    checked.completion = 'Saved record rec_intake.';
                    assert.deepEqual(checked.routes, [initialRead, 'saveForm']);
                    assert.deepEqual(checked.saves, [
                        expectedSave('Ready', true),
                    ]);
                } else if (scene.exercise === 'invalid') {
                    const error = form.getByText(
                        'Required Name: ' + requiredError,
                        { exact: true }
                    );
                    await error.waitFor();
                    checked.rejected = await error.textContent();
                    checked.status = await page
                        .locator('#status')
                        .textContent();
                    assert.equal(
                        checked.status,
                        'The Form was not saved. Review the validation errors.'
                    );
                    assert.equal(
                        await page.getByText(/Saved record rec_intake/).count(),
                        0
                    );
                    assert.equal(await button.isEnabled(), true);
                    assert.deepEqual(checked.routes, [initialRead, 'saveForm']);
                    assert.deepEqual(checked.saves, [
                        expectedSave(null, false),
                    ]);
                } else {
                    await page.getByRole('dialog').waitFor();
                    checked.review = true;
                    assert.deepEqual(checked.routes, [initialRead]);
                    assert.deepEqual(checked.saves, []);
                }
                checked.activation = await page.evaluate(
                    () => window.captionEvents
                );
                assert.deepEqual(checked.activation, [
                    ['click', true],
                    ['submit', true, true],
                ]);
            }
            assert.deepEqual(checked.errors, []);
            assert.deepEqual(checked.blocked, []);
        } finally {
            await context.close();
        }
    }
} finally {
    await browser.close();
    writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
}
console.log(
    'Packed starter Form submit caption proof passed.',
    receipt.cases.length
);
