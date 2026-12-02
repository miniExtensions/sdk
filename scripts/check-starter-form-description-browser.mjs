// node scripts/check-starter-form-description-browser.mjs <proof-dir> <receipt.json> [baseline]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const [proofPath, receiptPath, mode = 'candidate'] = process.argv.slice(2);
assert(proofPath && receiptPath && ['baseline', 'candidate'].includes(mode));
const proof = resolve(proofPath);
const starter = existsSync(join(proof, 'starter', 'main.js'))
    ? join(proof, 'starter')
    : proof;
const main = readFileSync(join(starter, 'main.js'));
const styles = readFileSync(join(starter, 'styles.css'));
// Serve the exact starter entry and styles with in-memory fixture transport.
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
const load = 'fetchExtensionForEndUser';
const title = 'Header Description';
const fieldId = 'fld_header_description';
const gateId = 'fld_visibility';
const tableId = 'tbl_header';
const recordId = 'rec_description_edit';
const paragraphs = ['one', 'two', 'three', 'four'].map(
    (word) => `Description from Airtable ${word}`
);
const content = paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join('');
const unsafeContent =
    content
        .replace('<p>', '<p onclick="window.fixtureClicked = true">')
        .replace(
            `<p>${paragraphs[3]}</p>`,
            `<p><a href="https://example.test/instruction">${paragraphs[3]}</a></p>`
        ) + '<script>window.fixtureExecuted = true</script>';

function makeForm(scenario) {
    const editing = scenario === 'edit';
    const conditional = scenario === 'conditional';
    const form = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: editing
                ? { type: 'edit', childExtensionRecordId: recordId }
                : { type: 'create' },
        },
    });
    const schema = {
        fieldType: 'singleLineText',
        airtableField: {
            id: fieldId,
            name: title,
            config: { type: 'singleLineText' },
        },
        miniExtConfig: {},
    };
    if (scenario === 'masked') schema.miniExtConfig.obscurePassword = true;
    if (conditional) {
        schema.miniExtConfig.conditionalFields = {
            logicalOperator: 'and',
            conditions: [
                {
                    id: 'description-visible',
                    type: 'singleCondition',
                    setting: {
                        type: 'is',
                        fieldType: 'singleLineText',
                        idOrName: { type: 'id', id: gateId },
                        value: 'show',
                    },
                },
            ],
        };
    }
    const schemas = [schema];
    if (conditional) {
        schemas.push({
            fieldType: 'singleLineText',
            airtableField: {
                id: gateId,
                name: 'Visibility',
                config: { type: 'singleLineText', options: null },
            },
            miniExtConfig: {},
        });
    }
    const data = {
        [fieldId]:
            scenario === 'blank'
                ? ''
                : scenario === 'sanitize'
                  ? unsafeContent
                  : content,
        ...(conditional ? { [gateId]: 'show' } : {}),
    };
    Object.assign(form, {
        language: scenario === 'french' ? 'fr' : 'en',
        extensionId: 'ext_header_airtable',
    });
    Object.assign(form.payload.publicFields.state, {
        tableId,
        enableFormDescription: scenario !== 'disabled',
        formHeaderTitleType: 'noTitle',
        formTitleDescriptionStatic: null,
        formHeaderDescriptionType: 'airtableField',
        formHeaderDescriptionField: fieldId,
        truncateDescription: scenario !== 'full',
        formHeaderLogoImageURLType: 'static',
        formHeaderLogoImageURLStatic: null,
    });
    Object.assign(form.payload, {
        hasParentExtension: false,
        extensionName: 'Header Form',
        extensionAccessToken: 'token_header',
        baseId: 'app_header',
        formRecord: editing
            ? { type: 'edit', tableId, recordId, data }
            : { type: 'create', data },
        fieldIdsInForm: schemas.map(({ airtableField }) => airtableField.id),
        fieldIdsToSchemas: Object.fromEntries(
            schemas.map((field) => [field.airtableField.id, field])
        ),
        fieldNamesToSchemas: Object.fromEntries(
            schemas.map((field) => [field.airtableField.name, field])
        ),
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return form;
}

function descriptionParagraphs(form) {
    return form.locator('p').filter({ hasText: /^Description from Airtable / });
}

async function assertPlacement(form, answer, expected) {
    const instructions = descriptionParagraphs(form);
    assert.deepEqual(await instructions.allTextContents(), expected);
    const heading = await form
        .getByRole('heading', { name: 'Header Form' })
        .elementHandle();
    const field = await answer.elementHandle();
    try {
        for (const paragraph of await instructions.elementHandles()) {
            try {
                assert.equal(
                    await paragraph.evaluate(
                        (node, [before, after]) =>
                            Boolean(
                                before.compareDocumentPosition(node) &
                                    Node.DOCUMENT_POSITION_FOLLOWING
                            ) &&
                            Boolean(
                                node.compareDocumentPosition(after) &
                                    Node.DOCUMENT_POSITION_FOLLOWING
                            ),
                        [heading, field]
                    ),
                    true
                );
            } finally {
                await paragraph.dispose();
            }
        }
    } finally {
        await heading.dispose();
        await field.dispose();
    }
}

async function disclosureState(form, toggle) {
    const target = await toggle.getAttribute('aria-controls');
    assert.ok(target);
    const viewport = form.locator(`[id=${JSON.stringify(target)}]`);
    assert.equal(await viewport.count(), 1);
    const state = await viewport.evaluate((node) => ({
        cap: node.style.maxHeight,
        computedCap: getComputedStyle(node).maxHeight,
        clientHeight: node.clientHeight,
        scrollHeight: node.scrollHeight,
    }));
    return {
        ...state,
        controlId: target,
        expanded: await toggle.getAttribute('aria-expanded'),
        label: (await toggle.textContent())?.trim(),
        focused: await toggle.evaluate(
            (node) => node === document.activeElement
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
    for (const scenario of [
        'enabled',
        'disabled',
        'blank',
        'full',
        'masked',
        'conditional',
        'edit',
        'french',
        'sanitize',
    ]) {
        const checked = { scenario, routes: [], blocked: [], errors: [] };
        receipt.cases.push(checked);
        const response = makeForm(scenario);
        const expectedDraft = response.payload.formRecord.data[fieldId];
        const presents =
            mode === 'candidate' &&
            !['disabled', 'blank', 'masked', 'edit'].includes(scenario);
        const truncates = presents && scenario !== 'full';
        const [more, less] =
            scenario === 'french'
                ? ['Lire la suite', 'Afficher moins']
                : ['Read more', 'Show less'];
        const context = await browser.newContext({
            viewport: { width: 1280, height: 720 },
            serviceWorkers: 'block',
        });
        try {
            await context.route('**/*', async (route) => {
                const url = new URL(route.request().url());
                const asset =
                    url.origin === origin ? assets.get(url.pathname) : null;
                if (asset) {
                    return route.fulfill({
                        contentType: asset[0],
                        body: asset[1],
                    });
                }
                if (url.origin === api) {
                    const operation = url.searchParams.get('route');
                    checked.routes.push(operation);
                    if (operation === load)
                        return route.fulfill({ json: response });
                } else checked.blocked.push(url.href);
                return route.abort();
            });
            const page = await context.newPage();
            page.setDefaultTimeout(8000);
            page.on('pageerror', (error) => checked.errors.push(error.message));
            await page.goto(origin + '/starter/');
            await page.locator('#api-origin').fill(api);
            await page.locator('#share-id').fill('shr_header');
            if (scenario === 'edit')
                await page.locator('#record-id').fill(recordId);
            await page
                .getByRole('button', { name: 'Connect and load' })
                .click();

            const form = page.locator('#screen form');
            const answer = form.locator(
                `input[data-field-id="${fieldId}"], textarea[data-field-id="${fieldId}"]`
            );
            await answer.waitFor();
            checked.before = {
                paragraphs: await descriptionParagraphs(form).allTextContents(),
                draft: await answer.inputValue(),
            };
            assert.equal(checked.before.draft, expectedDraft, scenario);
            await assertPlacement(form, answer, presents ? paragraphs : []);
            const names = new RegExp(`^(${more}|${less})$`);
            const toggle = form.getByRole('button', { name: names });
            assert.equal(await toggle.count(), truncates ? 1 : 0, scenario);

            if (truncates) {
                const collapsed = await disclosureState(form, toggle);
                checked.collapsed = collapsed;
                assert.equal(collapsed.label, more);
                assert.equal(collapsed.expanded, 'false');
                assert.equal(collapsed.cap, '4.5rem');
                assert.equal(collapsed.computedCap, '72px');
                assert.ok(collapsed.scrollHeight > collapsed.clientHeight);
                const clippedLink =
                    scenario === 'sanitize'
                        ? form.locator(
                              'a[href="https://example.test/instruction"]'
                          )
                        : null;
                if (clippedLink) {
                    const attributes = await clippedLink.evaluate((node) => ({
                        tabindex: node.getAttribute('tabindex'),
                        ariaHidden: node.getAttribute('aria-hidden'),
                    }));
                    checked.clippedLink = attributes;
                    assert.deepEqual(attributes, {
                        tabindex: '-1',
                        ariaHidden: 'true',
                    });
                }

                await page.evaluate(() => {
                    const events = [];
                    document.addEventListener('keydown', (event) => {
                        events.push([event.key, event.isTrusted]);
                        document.documentElement.dataset.proofKeys =
                            JSON.stringify(events);
                    });
                });
                await page.locator('#logout').focus();
                await page.keyboard.press('Tab');
                assert.equal(
                    await toggle.evaluate(
                        (node) => node === document.activeElement
                    ),
                    true
                );
                const original = await toggle.elementHandle();
                try {
                    await page.keyboard.press('Enter');
                    await form
                        .getByRole('button', { name: less, exact: true })
                        .waitFor();
                    checked.expanded = await disclosureState(form, toggle);
                    assert.equal(checked.expanded.expanded, 'true');
                    assert.equal(checked.expanded.computedCap, 'none');
                    assert.equal(
                        checked.expanded.controlId,
                        collapsed.controlId
                    );
                    assert.equal(checked.expanded.focused, true);
                    assert.equal(
                        await toggle.evaluate(
                            (node, first) => node === first,
                            original
                        ),
                        true
                    );
                    assert.ok(
                        checked.expanded.clientHeight > collapsed.clientHeight
                    );
                    assert.deepEqual(
                        await descriptionParagraphs(form).allTextContents(),
                        paragraphs
                    );
                    assert.equal(await answer.inputValue(), expectedDraft);
                    if (clippedLink) {
                        assert.equal(
                            await clippedLink.getAttribute('tabindex'),
                            null
                        );
                        assert.equal(
                            await clippedLink.getAttribute('aria-hidden'),
                            null
                        );
                    }

                    await page.keyboard.press('Space');
                    await form
                        .getByRole('button', { name: more, exact: true })
                        .waitFor();
                    checked.collapsedAgain = await disclosureState(
                        form,
                        toggle
                    );
                    assert.equal(checked.collapsedAgain.expanded, 'false');
                    assert.equal(checked.collapsedAgain.cap, '4.5rem');
                    assert.equal(
                        checked.collapsedAgain.controlId,
                        collapsed.controlId
                    );
                    assert.equal(checked.collapsedAgain.focused, true);
                    if (clippedLink) {
                        assert.equal(
                            await clippedLink.getAttribute('tabindex'),
                            '-1'
                        );
                        assert.equal(
                            await clippedLink.getAttribute('aria-hidden'),
                            'true'
                        );
                    }
                    assert.equal(
                        await toggle.evaluate(
                            (node, first) => node === first,
                            original
                        ),
                        true
                    );
                    checked.trustedKeys = await page.evaluate(() =>
                        JSON.parse(document.documentElement.dataset.proofKeys)
                    );
                    assert.deepEqual(checked.trustedKeys, [
                        ['Tab', true],
                        ['Enter', true],
                        [' ', true],
                    ]);
                } finally {
                    await original.dispose();
                }
            }

            if (scenario === 'full' && presents) {
                checked.full = await descriptionParagraphs(form)
                    .last()
                    .evaluate((last) => {
                        for (
                            let node = last.parentElement;
                            node && node.tagName !== 'FORM';
                            node = node.parentElement
                        ) {
                            if (getComputedStyle(node).maxHeight !== 'none')
                                return false;
                        }
                        return true;
                    });
                assert.equal(checked.full, true);
            }
            if (scenario === 'sanitize' && presents) {
                assert.equal(await form.locator('script,[onclick]').count(), 0);
                assert.equal(
                    await page.evaluate(() =>
                        Boolean(window.fixtureExecuted || window.fixtureClicked)
                    ),
                    false
                );
            }
            if (scenario === 'conditional') {
                const gate = form.locator(`input[data-field-id="${gateId}"]`);
                if (truncates) {
                    await form
                        .getByRole('button', { name: more, exact: true })
                        .click();
                    await form
                        .getByRole('button', { name: less, exact: true })
                        .waitFor();
                }
                await gate.fill('hide');
                await answer.waitFor({ state: 'hidden' });
                assert.equal(await descriptionParagraphs(form).count(), 0);
                assert.equal(await toggle.count(), 0);
                await gate.fill('show');
                await answer.waitFor();
                assert.equal(await answer.inputValue(), expectedDraft);
                assert.deepEqual(
                    await descriptionParagraphs(form).allTextContents(),
                    presents ? paragraphs : []
                );
                if (truncates) {
                    checked.reopened = await disclosureState(form, toggle);
                    assert.equal(checked.reopened.label, more);
                    assert.equal(checked.reopened.expanded, 'false');
                    await form
                        .getByRole('button', { name: more, exact: true })
                        .click();
                    await form
                        .getByRole('button', { name: less, exact: true })
                        .waitFor();
                }
                await answer.fill('');
                assert.equal(await descriptionParagraphs(form).count(), 0);
                assert.equal(await toggle.count(), 0);
                await answer.fill(expectedDraft);
                checked.restoredDraft = await answer.inputValue();
                if (truncates) {
                    assert.equal(
                        (await disclosureState(form, toggle)).expanded,
                        'false'
                    );
                }
            }

            assert.equal(await answer.inputValue(), expectedDraft, scenario);
            if (scenario === 'enabled') {
                const retained = truncates
                    ? await form
                          .locator(
                              `[id=${JSON.stringify(checked.collapsed.controlId)}]`
                          )
                          .elementHandle()
                    : null;
                await page.locator('#visitor').selectOption('B');
                await form.waitFor({ state: 'detached' });
                if (retained) {
                    checked.retiredText = await retained.evaluate(
                        (node) => node.textContent
                    );
                    assert.equal(checked.retiredText, '');
                    await retained.dispose();
                }
            }
            assert.deepEqual(checked.routes, [load], scenario);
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
    'Packed Form description browser proof passed.',
    receipt.cases.length
);
