// node scripts/check-starter-form-multiline-character-limit-browser.mjs <proof-dir> <receipt.json> [baseline]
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
// Keep the bundled starter bytes and use this fixture's synthetic transport.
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
if (existsSync(join(proof, 'proof.css')))
    assets.set('/proof.css', [
        'text/css',
        readFileSync(join(proof, 'proof.css')),
    ]);

const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const tableId = 'tbl_complete_multiline_save';
const recordId = 'rec_complete_multiline_save';
const notesId = 'fld_notes';
const adjacentId = 'fld_adjacent';
const sibling = 'Keep adjacent draft';
const pastedText = 'A😀B';
const acceptedText = 'A😀';

function makeForm(scenario) {
    const creating = scenario === 'create';
    const form = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: creating
                ? { type: 'create' }
                : { type: 'edit', childExtensionRecordId: recordId },
        },
    });
    const notesConfig = scenario === 'uncapped' ? {} : { characterLimit: 3 };
    if (scenario === 'read-only') notesConfig.readOnly = true;
    if (scenario === 'masked') notesConfig.obscurePassword = true;
    if (scenario === 'login-masked')
        notesConfig.maskPasswordOnLoginScreen = true;
    if (scenario === 'conditional')
        notesConfig.conditionalFields = {
            logicalOperator: 'and',
            conditions: [
                {
                    id: 'notes-visible',
                    type: 'singleCondition',
                    setting: {
                        type: 'is',
                        fieldType: 'singleLineText',
                        idOrName: { type: 'id', id: adjacentId },
                        value: sibling,
                    },
                },
            ],
        };
    const fields = [
        [notesId, 'Notes', 'multilineText', notesConfig],
        [adjacentId, 'Adjacent sentinel', 'singleLineText', {}],
    ].map(([id, name, type, miniExtConfig]) => ({
        fieldType: type,
        airtableField: {
            id,
            name,
            description: '',
            isPrimaryField: false,
            isComputed: false,
            config: { type, options: null },
        },
        miniExtConfig,
    }));
    Object.assign(form, {
        language: 'en',
        extensionId: 'ext_complete_multiline_save',
    });
    Object.assign(form.payload.publicFields.state, {
        tableId,
        enableCaptcha: false,
        enableFormComputeMode: false,
        promptUserBeforeSubmission: false,
        saveFormProgress: false,
    });
    const data = {
        [notesId]: scenario === 'stored-over-limit' ? pastedText : '',
        [adjacentId]: sibling,
    };
    Object.assign(form.payload, {
        hasParentExtension: false,
        extensionName: 'Complete multiline Form witness',
        extensionAccessToken: 'm'.repeat(30),
        formRecord: creating
            ? { type: 'create', data }
            : { type: 'edit', tableId, recordId, data },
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
        'capped',
        'uncapped',
        'stored-over-limit',
        'conditional',
        'read-only',
        'masked',
        'login-masked',
        'create',
    ]) {
        const checked = {
            scenario,
            routes: [],
            saves: [],
            blocked: [],
            errors: [],
        };
        receipt.cases.push(checked);
        const response = makeForm(scenario);
        const original = structuredClone(response.payload.formRecord.data);
        const context = await browser.newContext({ serviceWorkers: 'block' });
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
                        return route.fulfill({
                            json: {
                                type: 'saved',
                                tableId,
                                context: { type: 'direct-url' },
                                loggedInUserRecord: null,
                                record: {
                                    id: recordId,
                                    fields: formRecord.data,
                                },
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
            await page.locator('#share-id').fill('shr_complete_multiline_save');
            if (scenario !== 'create')
                await page.locator('#record-id').fill(recordId);
            await page
                .getByRole('button', { name: 'Connect and load' })
                .click();

            const adjacent = page.locator(
                `input[data-field-id="${adjacentId}"]`
            );
            await adjacent.waitFor();
            const form = page.locator('#screen form').filter({ has: adjacent });
            const notes = form.locator(`textarea[data-field-id="${notesId}"]`);
            const counter = form.locator('[title="Character Limit"]');
            const limited =
                mode === 'candidate' &&
                ['capped', 'stored-over-limit', 'conditional'].includes(
                    scenario
                );
            const observe = async () => ({
                value: await notes.inputValue(),
                maxLength: await notes.getAttribute('maxlength'),
                counter: (await counter.count())
                    ? await counter.textContent()
                    : null,
            });
            const expected = (value, enabled = limited) => ({
                value,
                maxLength: enabled ? '3' : null,
                counter: enabled ? `${value.length}/3` : null,
            });
            checked.initial = await observe();
            assert.deepEqual(
                checked.initial,
                expected(original[notesId]),
                scenario
            );
            if (limited)
                assert.equal(await counter.isVisible(), true, scenario);
            assert.equal(await adjacent.inputValue(), sibling);
            if (scenario === 'read-only')
                assert.equal(await notes.isDisabled(), true);

            if (scenario === 'capped' || scenario === 'uncapped') {
                checked.clipboard = [];
                await context.grantPermissions(
                    ['clipboard-read', 'clipboard-write'],
                    { origin }
                );
                await page.evaluate(
                    (text) => navigator.clipboard.writeText(text),
                    pastedText
                );
                const paste = async () => {
                    await notes.evaluate((input) => {
                        input.addEventListener(
                            'paste',
                            (event) => {
                                input.dataset.proofPaste = JSON.stringify({
                                    trusted: event.isTrusted,
                                    text: event.clipboardData?.getData(
                                        'text/plain'
                                    ),
                                });
                            },
                            { once: true }
                        );
                    });
                    await notes.press('ControlOrMeta+v');
                    const clipboard = JSON.parse(
                        await notes.getAttribute('data-proof-paste')
                    );
                    checked.clipboard.push(clipboard);
                    assert.deepEqual(clipboard, {
                        trusted: true,
                        text: pastedText,
                    });
                    return observe();
                };
                const afterPaste = limited ? acceptedText : pastedText;
                checked.paste = await paste();
                assert.deepEqual(checked.paste, expected(afterPaste), scenario);
                await notes.press('Backspace');
                checked.delete = await observe();
                assert.deepEqual(
                    checked.delete,
                    expected(limited ? 'A' : acceptedText)
                );
                // Select the remainder before pasting the original string again.
                await notes.press('ControlOrMeta+a');
                checked.repaste = await paste();
                assert.deepEqual(checked.repaste, expected(afterPaste));
                if (scenario === 'capped') {
                    await notes.evaluate((input, value) => {
                        input.value = value;
                        input.dispatchEvent(
                            new Event('input', { bubbles: true })
                        );
                    }, pastedText);
                    checked.programmatic = await observe();
                    assert.deepEqual(
                        checked.programmatic,
                        expected(pastedText)
                    );
                    await notes.press('ControlOrMeta+a');
                    checked.beforeSave = await paste();
                    assert.deepEqual(checked.beforeSave, expected(afterPaste));
                }
            }
            if (scenario === 'conditional') {
                await adjacent.fill('Hide Notes');
                await notes.waitFor({ state: 'hidden' });
                checked.hidden = await observe();
                assert.deepEqual(checked.hidden, expected('', false));
                await adjacent.fill(sibling);
                await notes.waitFor();
                checked.restored = await observe();
                assert.deepEqual(checked.restored, expected(''));
            }

            if (scenario === 'stored-over-limit')
                await adjacent.fill(sibling + ' edited');
            assert.deepEqual(
                checked.routes,
                ['fetchExtensionForEndUser'],
                scenario
            );
            assert.deepEqual(checked.saves, [], scenario);

            if (scenario === 'capped' || scenario === 'stored-over-limit') {
                const stored = scenario === 'stored-over-limit';
                const fields = {
                    [notesId]: stored || !limited ? pastedText : acceptedText,
                    [adjacentId]: stored ? sibling + ' edited' : sibling,
                };
                assert.equal(await adjacent.inputValue(), fields[adjacentId]);
                const retained = await notes.elementHandle();
                assert.ok(retained);
                await form
                    .getByRole('button', { name: 'Save', exact: true })
                    .click();
                const acknowledgement = page.getByText(
                    `Saved record ${recordId}.`,
                    { exact: true }
                );
                await acknowledgement.waitFor();
                checked.acknowledgement = await acknowledgement.textContent();
                assert.deepEqual(checked.routes, [
                    'fetchExtensionForEndUser',
                    'saveForm',
                ]);
                assert.deepEqual(checked.saves, [
                    {
                        formRecord: {
                            type: 'edit',
                            tableId,
                            recordId,
                            data: fields,
                        },
                        formFieldIdsWithUnsavedChanges: [
                            stored ? adjacentId : notesId,
                        ],
                    },
                ]);
                checked.retired = await retained.evaluate((input) => ({
                    connected: input.isConnected,
                    maxLength: input.getAttribute('maxlength'),
                    counter:
                        input.parentElement?.parentElement?.querySelector(
                            '[title="Character Limit"]'
                        )?.textContent ?? null,
                }));
                assert.deepEqual(checked.retired, {
                    connected: false,
                    maxLength: null,
                    counter: null,
                });
                await retained.dispose();
            }
            assert.deepEqual(response.payload.formRecord.data, original);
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
console.log(
    'Packed Form multiline character-limit proof passed.',
    receipt.cases.length
);
