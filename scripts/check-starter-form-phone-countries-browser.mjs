// node scripts/check-starter-form-phone-countries-browser.mjs <proof-dir> <receipt.json> [baseline]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const [proofPath, receiptPath, mode = 'candidate'] = process.argv.slice(2);
assert(proofPath && receiptPath && ['candidate', 'baseline'].includes(mode));
const proof = resolve(proofPath);
const starter = join(proof, 'starter');
const main = readFileSync(join(starter, 'main.js'));
const styles = readFileSync(join(starter, 'styles.css'));
// Use the shipped entry with a synthetic transport in place of the proof shell.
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
]);
if (existsSync(join(proof, 'proof.css'))) {
    assets.set('/proof.css', [
        'text/css',
        readFileSync(join(proof, 'proof.css')),
    ]);
}

const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const recordId = 'rec_phone_create_save_A';
const tableId = 'tbl_phone_create_save';
const phoneId = 'fld_contact_phone';
const adjacentId = 'fld_adjacent';
const literal = '+44 (20) 7946-0958';
const canonical = '+442079460958';
const formatted = '+44 20 7946 0958';
const sibling = 'Keep sibling value';
const phonePlaceholder = 'Include country code';

function makeForm(test) {
    const editing = test === 'edit';
    const form = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: editing
                ? { type: 'edit', childExtensionRecordId: recordId }
                : { type: 'create' },
        },
    });
    const fields = [
        {
            id: phoneId,
            name: 'Contact phone',
            type: 'phoneNumber',
            config: {
                showCountryCodes: test !== 'disabled',
                ...(test === 'blank-placeholder'
                    ? { placeholderText: phonePlaceholder }
                    : { defaultCountryCode: 'US' }),
                ...(test === 'masked' ? { obscurePassword: true } : {}),
                ...(test === 'read-only' ? { readOnly: true } : {}),
            },
        },
        {
            id: adjacentId,
            name: 'Adjacent',
            type: 'singleLineText',
            config: {},
        },
    ].map(({ id, name, type, config }) => ({
        fieldType: type,
        airtableField: {
            id,
            name,
            description: '',
            isPrimaryField: false,
            isComputed: false,
            config: { type, options: null },
        },
        miniExtConfig: config,
    }));
    if (test === 'conditional') {
        fields[0].miniExtConfig.conditionalFields = {
            logicalOperator: 'and',
            conditions: [
                {
                    id: 'phone-visible',
                    type: 'singleCondition',
                    setting: {
                        type: 'is',
                        fieldType: 'singleLineText',
                        idOrName: { type: 'id', id: adjacentId },
                        value: 'show',
                    },
                },
            ],
        };
    }
    Object.assign(form, {
        language: 'en',
        extensionId: 'ext_phone_create_save',
    });
    Object.assign(form.payload.publicFields.state, {
        tableId,
        enableCaptcha: false,
        enableFormComputeMode: false,
        saveFormProgress: false,
    });
    const data = { [phoneId]: null, [adjacentId]: '' };
    Object.assign(form.payload, {
        hasParentExtension: false,
        extensionName: 'Phone create/save witness',
        extensionAccessToken: 'q'.repeat(30),
        formRecord: editing
            ? { type: 'edit', tableId, recordId, data }
            : { type: 'create', data },
        fieldIdsInForm: fields.map(({ airtableField }) => airtableField.id),
        fieldIdsToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.id, field])
        ),
        fieldNamesToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.name, field])
        ),
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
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
    for (const scenario of [
        'blank-placeholder',
        'enabled',
        'disabled',
        'masked',
        'read-only',
        'edit',
        'conditional',
    ]) {
        const checked = {
            scenario,
            routes: [],
            saves: [],
            accepted: [],
            blocked: [],
            errors: [],
        };
        receipt.cases.push(checked);
        const response = makeForm(scenario);
        const context = await browser.newContext({
            viewport: { width: 1280, height: 720 },
            serviceWorkers: 'block',
        });
        try {
            await context.route('**/*', async (route) => {
                const request = route.request();
                const url = new URL(request.url());
                const asset =
                    url.origin === origin ? assets.get(url.pathname) : null;
                if (asset)
                    return route.fulfill({
                        contentType: asset[0],
                        body: asset[1],
                    });
                const operation = url.searchParams.get('route');
                if (url.origin === api) {
                    checked.routes.push(operation);
                    if (operation === 'fetchExtensionForEndUser')
                        return route.fulfill({ json: response });
                    if (
                        operation === 'saveForm' &&
                        request.method() === 'POST'
                    ) {
                        const { formRecord, formFieldIdsWithUnsavedChanges } =
                            request.postDataJSON();
                        checked.saves.push({
                            formRecord,
                            formFieldIdsWithUnsavedChanges,
                        });
                        const record = {
                            id: recordId,
                            fields: structuredClone(formRecord.data),
                        };
                        checked.accepted.push(record);
                        return route.fulfill({
                            json: {
                                type: 'saved',
                                tableId,
                                context: { type: 'direct-url' },
                                loggedInUserRecord: null,
                                record,
                            },
                        });
                    }
                }
                checked.blocked.push(url.href);
                return route.abort();
            });
            const page = await context.newPage();
            page.setDefaultTimeout(8000);
            page.on('pageerror', (error) => checked.errors.push(error.message));
            await page.goto(origin + '/starter/');
            await page.locator('#api-origin').fill(api);
            await page.locator('#share-id').fill('shr_phone_create_save');
            if (scenario === 'edit')
                await page.locator('#record-id').fill(recordId);
            await page
                .getByRole('button', { name: 'Connect and load' })
                .click();

            const adjacent = page.locator(`[data-field-id="${adjacentId}"]`);
            await adjacent.waitFor();
            const form = page.locator('#screen form').filter({ has: adjacent });
            const phone = form.locator(
                `input[data-field-id="${phoneId}"], input[type="tel"]`
            );
            const country = form.locator('select');
            const conditional = scenario === 'conditional';
            const blankPlaceholder = scenario === 'blank-placeholder';
            const enabled =
                (scenario === 'enabled' || conditional || blankPlaceholder) &&
                mode === 'candidate';
            assert.equal(await adjacent.inputValue(), '', scenario);
            if (conditional) {
                await phone.waitFor({ state: 'hidden' });
                checked.initiallyHidden = true;
                assert.equal(await country.isVisible(), false);
                await adjacent.fill('show');
                await phone.waitFor();
            }
            checked.inputType = await phone.getAttribute('type');
            checked.countryCount = await country.count();
            assert.equal(checked.countryCount, enabled ? 1 : 0, scenario);
            checked.inputTextBefore = await phone.inputValue();
            // The vendor's blank international editor can display the default
            // calling-code prefix even though the bound draft is still null.
            assert.ok(
                enabled
                    ? ['', '+1'].includes(checked.inputTextBefore)
                    : checked.inputTextBefore === '',
                scenario
            );

            if (enabled) {
                checked.countryBefore = await country.inputValue();
                assert.equal(
                    checked.countryBefore,
                    blankPlaceholder ? '' : 'US',
                    scenario
                );
                await country.focus();
                await page.keyboard.press('Tab');
                checked.tabToPhone = await phone.evaluate(
                    (input) => document.activeElement === input
                );
                await page.keyboard.press('Shift+Tab');
                checked.tabBackToCountry = await country.evaluate(
                    (select) => document.activeElement === select
                );
                assert.equal(checked.tabToPhone, true);
                assert.equal(checked.tabBackToCountry, true);
            }

            if (blankPlaceholder) {
                checked.placeholder = await phone.getAttribute('placeholder');
                checked.placeholderShown = await phone.evaluate((input) =>
                    input.matches(':placeholder-shown')
                );
                assert.equal(checked.inputType, enabled ? 'tel' : 'text');
                assert.equal(checked.inputTextBefore, '');
                assert.equal(checked.placeholder, phonePlaceholder);
                assert.equal(checked.placeholderShown, true);
                assert.equal(await phone.isVisible(), true);
                if (enabled) {
                    checked.countryLabel = await country
                        .locator('option:checked')
                        .textContent();
                    assert.equal(checked.countryLabel, 'International');
                }
            } else if (scenario === 'masked') {
                assert.equal(checked.inputType, 'password');
            } else if (scenario === 'read-only') {
                assert.equal(
                    await phone.evaluate(
                        (input) => input.disabled || input.readOnly
                    ),
                    true
                );
            } else {
                await phone.evaluate((input) => {
                    input.addEventListener(
                        'input',
                        (event) => {
                            input.dataset.proofTrustedInput = String(
                                event.isTrusted
                            );
                        },
                        { once: true }
                    );
                });
                if (!conditional) {
                    await adjacent.focus();
                    await page.keyboard.insertText(sibling);
                }
                await phone.focus();
                await page.keyboard.press('ControlOrMeta+a');
                await page.keyboard.insertText(literal);
                checked.trustedInput =
                    (await phone.getAttribute('data-proof-trusted-input')) ===
                    'true';
                checked.inputText = await phone.inputValue();
                checked.adjacentText = await adjacent.inputValue();
                checked.countryAfter = enabled
                    ? await country.inputValue()
                    : null;
                assert.equal(checked.trustedInput, true, scenario);
                assert.equal(
                    checked.inputText,
                    enabled ? formatted : literal,
                    scenario
                );
                assert.equal(
                    checked.adjacentText,
                    conditional ? 'show' : sibling,
                    scenario
                );
                if (enabled) assert.equal(checked.countryAfter, 'GB');
                if (enabled && !conditional) {
                    await phone.evaluate((input) =>
                        input.setSelectionRange(
                            input.value.length,
                            input.value.length
                        )
                    );
                    await page.keyboard.press('Backspace');
                    checked.afterBackspace = await phone.inputValue();
                    assert.equal(
                        checked.afterBackspace,
                        formatted.slice(0, -1)
                    );
                    await page.keyboard.insertText('8');
                    assert.equal(await phone.inputValue(), formatted);
                }
            }

            if (conditional) {
                const retained = await phone.elementHandle();
                assert.ok(retained);
                await adjacent.fill('hide');
                await phone.waitFor({ state: 'hidden' });
                assert.equal(await country.isVisible(), false);
                if (enabled) {
                    checked.hiddenValue = await retained.evaluate(
                        (input) => input.value
                    );
                    assert.equal(checked.hiddenValue, '');
                    // Exercise a stale input event on the previous visible owner.
                    await retained.evaluate((input) => {
                        input.value = '+1 202 555 0150';
                        input.dispatchEvent(
                            new Event('input', { bubbles: true })
                        );
                    });
                }
                await retained.dispose();
                await adjacent.fill('show');
                await phone.waitFor();
                checked.restoredText = await phone.inputValue();
                assert.equal(
                    checked.restoredText,
                    enabled ? formatted : literal
                );
                if (enabled) assert.equal(await country.inputValue(), 'GB');
                await adjacent.fill('hide');
                await phone.waitFor({ state: 'hidden' });
                assert.equal(await country.isVisible(), false);
                checked.hiddenAgain = true;
            }

            checked.beforeSave = [...checked.routes];
            assert.deepEqual(
                checked.beforeSave,
                ['fetchExtensionForEndUser'],
                scenario
            );
            assert.equal(checked.saves.length, 0, scenario);
            if (scenario === 'enabled' || scenario === 'disabled') {
                await form
                    .getByRole('button', { name: 'Save', exact: true })
                    .click();
                const acknowledgement = page.getByText(
                    `Saved record ${recordId}.`,
                    {
                        exact: true,
                    }
                );
                await acknowledgement.waitFor();
                checked.acknowledgement = await acknowledgement.textContent();
                assert.deepEqual(checked.routes, [
                    'fetchExtensionForEndUser',
                    'saveForm',
                ]);
                const [saved] = checked.saves;
                assert.equal(checked.saves.length, 1);
                assert.equal(saved.formRecord.type, 'create');
                const expected = {
                    [phoneId]: enabled ? canonical : literal,
                    [adjacentId]: sibling,
                };
                assert.deepEqual(saved.formRecord.data, expected);
                assert.deepEqual(
                    [...saved.formFieldIdsWithUnsavedChanges].sort(),
                    [phoneId, adjacentId].sort()
                );
                assert.deepEqual(checked.accepted, [
                    { id: recordId, fields: expected },
                ]);
                await phone.waitFor({ state: 'detached' });
                checked.formRetired = true;
            }
            assert.deepEqual(checked.blocked, [], scenario);
            assert.deepEqual(checked.errors, [], scenario);
        } finally {
            await context.close();
        }
    }
} finally {
    await browser.close();
    writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
}
console.log('Packed Phone country browser proof passed.', receipt.cases.length);
