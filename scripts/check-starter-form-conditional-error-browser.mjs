import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkedKit } from './check-portal-view-loss-ci.mjs';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const env = process.env;
const [proofPath, outputPath] = process.argv.slice(2);
const proof = resolve(proofPath ?? env.SDK_NATIVE_PROOF_DIR);
const output = resolve(outputPath ?? env.SDK_NATIVE_RESULT_DIR);
assert(env.SDK_NATIVE_CHROMIUM);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = readFileSync(join(proof, 'manifest.json'));
const manifest = JSON.parse(manifestBytes);
assert.equal(manifest.schemaVersion, 1);
assert.equal(manifest.provenance.actualPackedStarterBuildReused, true);
if (env.GITHUB_ACTIONS === 'true') {
    assert.equal(proofPath, undefined);
    const kit = checkedKit(env, env.SDK_NATIVE_PACKAGE_DIR);
    const { node, ...ci } = kit.ci;
    assert.deepEqual(manifest.ci, ci);
    assert.deepEqual(manifest.source, kit.source);
    for (const key of ['name', 'filename', 'version', 'bytes', 'sha256'])
        assert.equal(manifest.package[key], kit.package[key]);
}
const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const assets = new Map([
    ['/favicon.ico', { body: Buffer.alloc(0), contentType: 'image/x-icon' }],
]);
for (const [path, contentType] of [
    ['starter/index.html', 'text/html'],
    ['starter/main.js', 'text/javascript'],
    ['starter/styles.css', 'text/css'],
    ['proof.css', 'text/css'],
]) {
    const bytes = readFileSync(join(proof, path));
    const receipt = manifest.outputs.find((asset) => asset.path === path);
    assert.equal(receipt?.sha256, hash(bytes), path);
    assert.equal(receipt?.bytes, bytes.length, path);
    let body = bytes;
    if (path.endsWith('/index.html')) {
        const html = bytes.toString('utf8');
        assert.equal(html.split('src="./bootstrap.js"').length, 2);
        body = Buffer.from(
            html.replace('src="./bootstrap.js"', 'src="./main.js"')
        );
    }
    assets.set('/' + path, { body, contentType });
}

const recordId = 'rec_validation';
const tableId = 'tbl_validation_compiler';
const status = 'fld_status';
const message = 'fld_message';
const adjacent = 'fld_adjacent';
const show = 'fld_show_message';
const intro = 'fld_intro';
const configured = 'Choose Alpha before continuing';
const literal = 'Choose <strong>Alpha</strong> & try again';
const messageValue = 'Retained explanation';
const adjacentValue = 'Keep adjacent';
const choices = [
    { id: 'sel_alpha', name: 'Alpha' },
    { id: 'sel_beta', name: 'Beta' },
];
const rule = (id, setting) => ({
    logicalOperator: 'and',
    conditions: [{ id, type: 'singleCondition', setting }],
});
function fixture(mode) {
    const correction = mode === 'literal' ? literal : configured;
    const finalPage = mode === 'final-page';
    const field = (id, name, type, miniExtConfig, options = null) => ({
        fieldType: type,
        miniExtConfig,
        airtableField: {
            id,
            name,
            description: '',
            isPrimaryField: false,
            isComputed: false,
            config: { type, options },
        },
    });
    const fields = [
        ...(finalPage
            ? [
                  field(intro, 'Introduction', 'singleLineText', {
                      enableSectionHeader: true,
                      headerSectionTitle: 'Validation',
                  }),
              ]
            : []),
        field(
            status,
            'Status',
            'singleSelect',
            {
                type: 'list',
                required: false,
                enableSectionHeader: true,
                headerSectionTitle: finalPage ? 'Finish' : 'Validation',
            },
            { choices }
        ),
        ...(mode === 'literal'
            ? [field(show, 'Show message', 'checkbox', {})]
            : []),
        field(message, 'Message', 'singleLineText', {
            required: false,
            ...(mode === 'fallback'
                ? {}
                : { customErrorMessageForFieldValidation: correction }),
            ...(mode === 'masked' ? { obscurePassword: true } : {}),
            ...(mode === 'literal'
                ? {
                      conditionalFields: rule('show-message', {
                          idOrName: { type: 'id', id: show },
                          fieldType: 'checkbox',
                          type: 'is',
                          value: true,
                      }),
                  }
                : {}),
            fieldValidationConditionalFields: rule('requires-alpha', {
                idOrName: { type: 'id', id: status },
                fieldType: 'singleSelect',
                type: 'is',
                value: 'sel_alpha',
            }),
        }),
        field(adjacent, 'Adjacent', 'singleLineText', {
            required: false,
            ...(finalPage
                ? {}
                : { enableSectionHeader: true, headerSectionTitle: 'Finish' }),
        }),
    ];
    const page = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: { type: 'edit', childExtensionRecordId: recordId },
        },
    });
    Object.assign(page, {
        language: 'en',
        extensionId: 'ext_validation_compiler',
    });
    Object.assign(page.payload.publicFields.state, {
        tableId,
        multiPageFormMode: 'multi-page',
        enableFormComputeMode: false,
        computeMode: 'manual',
        enableCaptcha: false,
        saveFormProgress: false,
    });
    Object.assign(page.payload, {
        hasParentExtension: false,
        extensionName: 'Native predicate validation',
        extensionAccessToken: 't'.repeat(30),
        formRecord: {
            type: 'edit',
            tableId,
            recordId,
            data: {
                [status]: 'Alpha',
                [message]: messageValue,
                [adjacent]: adjacentValue,
                ...(finalPage ? { [intro]: 'Keep introduction' } : {}),
                ...(mode === 'literal' ? { [show]: true } : {}),
            },
        },
        fieldIdsInForm: fields.map((field) => field.airtableField.id),
        fieldIdsToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.id, field])
        ),
        fieldNamesToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.name, field])
        ),
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return { page, correction };
}

async function exercise(browser, mode) {
    const width = mode === 'literal' ? 375 : 1280;
    const finalPage = mode === 'final-page';
    const context = await browser.newContext({
        viewport: { width, height: 720 },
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
        const selected = fixture(mode);
        await page.addInitScript(
            ({ api, loaded }) => {
                const trace = { routes: [], submits: [] };
                window.validationProof = trace;
                window.fetch = async (input, options) => {
                    const url = new URL(
                        typeof input === 'string' || input instanceof URL
                            ? input
                            : input.url,
                        location.href
                    );
                    const route = url.searchParams.get('route') ?? url.pathname;
                    trace.routes.push(route);
                    if (
                        url.origin === api &&
                        options?.method === 'POST' &&
                        route === 'fetchExtensionForEndUser'
                    )
                        return Response.json(loaded);
                    throw Error(
                        'Unexpected conditional validation route ' + route
                    );
                };
                document.addEventListener(
                    'submit',
                    (event) => {
                        if (event.target.closest('#screen'))
                            trace.submits.push(event.isTrusted);
                    },
                    true
                );
            },
            { api, loaded: selected.page }
        );
        const url = origin + '/starter/index.html';
        await page.goto(url);
        await page.locator('#api-origin').fill(api);
        await page.locator('#share-id').fill('shr_validation_compiler');
        await page
            .getByRole('button', { name: 'Connect and load', exact: true })
            .click();
        const screen = page.locator('#screen');
        const alpha = screen.getByRole('radio', { name: 'Alpha', exact: true });
        const beta = screen.getByRole('radio', { name: 'Beta', exact: true });
        const validation = screen.getByRole('heading', {
            name: 'Validation',
            exact: true,
        });
        const finish = screen.getByRole('heading', {
            name: 'Finish',
            exact: true,
        });
        const next = screen.getByRole('button', { name: 'Next', exact: true });
        const messageInput = screen.locator(
            '[data-field-id="' + message + '"]'
        );
        const adjacentInput = screen.locator(
            '[data-field-id="' + adjacent + '"]'
        );
        const wrapper = screen.locator(
            '[data-form-page-field-id="' + message + '"]'
        );
        const notice = wrapper.getByRole('alert');
        const fallback = screen.getByText('Message: conditional validation.', {
            exact: true,
        });
        const showCustom =
            mode === 'configured' || mode === 'literal' || finalPage;
        const fullText = () => page.locator('body').textContent();
        await validation.waitFor();
        if (finalPage) {
            await next.click();
            await finish.waitFor();
        }
        assert.equal(await alpha.isChecked(), true);
        assert.equal(await notice.count(), 0);
        assert.equal(await fallback.count(), 0);
        assert.equal(await messageInput.inputValue(), messageValue);
        const betaState = async () => {
            assert.equal(await beta.isChecked(), true);
            assert.equal(
                await (finalPage ? finish : validation).isVisible(),
                true
            );
            assert.equal(await adjacentInput.isVisible(), finalPage);
            if (!showCustom) {
                assert.equal(await notice.count(), 0);
                assert.equal(
                    (await fullText()).includes(selected.correction),
                    false
                );
                assert.equal(await fallback.isVisible(), true);
                return {
                    fallback: await fallback.textContent(),
                    custom: false,
                };
            }
            assert.equal(await notice.isVisible(), true);
            assert.equal(await notice.textContent(), selected.correction);
            assert.equal(await notice.locator('*').count(), 0);
            const id = await notice.getAttribute('id');
            assert(id);
            assert(
                (await messageInput.getAttribute('aria-describedby'))
                    ?.split(/\s+/)
                    .includes(id)
            );
            assert.equal(await fallback.count(), 0);
            assert.equal(await messageInput.inputValue(), messageValue);
            return {
                text: await notice.textContent(),
                described: true,
                childElements: 0,
            };
        };
        await beta.click();
        const afterBeta = await betaState();
        let refusedNext = null;
        if (finalPage) {
            const save = screen.getByRole('button', {
                name: 'Save',
                exact: true,
            });
            assert.equal(await save.isDisabled(), true);
            await screen
                .getByRole('button', { name: 'Back', exact: true })
                .click();
            await validation.waitFor();
            assert.equal(
                (await fullText()).includes(selected.correction),
                false
            );
            assert.equal(
                await messageInput.getAttribute('aria-describedby'),
                null
            );
            await next.click();
            await finish.waitFor();
            await betaState();
        } else {
            await next.click();
            refusedNext = await betaState();
        }
        if (mode === 'literal') {
            const toggle = screen.getByRole('checkbox', {
                name: 'Show message',
                exact: true,
            });
            const removed = await notice.elementHandle();
            assert(removed);
            await toggle.click();
            assert.equal(await messageInput.isVisible(), false);
            assert.equal(
                (await fullText()).includes(selected.correction),
                false
            );
            assert.deepEqual(
                await removed.evaluate((node) => [
                    node.isConnected,
                    node.textContent,
                ]),
                [false, '']
            );
            await removed.dispose();
            await toggle.click();
            await betaState();
        }
        await alpha.click();
        assert.equal(await notice.count(), 0);
        assert.equal(await fallback.count(), 0);
        assert.equal((await fullText()).includes(selected.correction), false);
        assert.equal(await messageInput.getAttribute('aria-describedby'), null);
        if (!finalPage) await next.click();
        await finish.waitFor();
        assert.equal(await adjacentInput.inputValue(), adjacentValue);
        assert.equal(await messageInput.inputValue(), messageValue);
        assert.equal(await messageInput.isVisible(), finalPage);
        assert.equal(page.url(), url);
        await page.locator('#disconnect').click();
        assert.equal(await messageInput.count(), 0);
        const trace = await page.evaluate(() => window.validationProof);
        assert.deepEqual(trace, {
            routes: ['fetchExtensionForEndUser'],
            submits: [],
        });
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        return {
            mode,
            width,
            afterBeta,
            refusedNext,
            reachedFinish: true,
            message: messageValue,
            adjacent: adjacentValue,
            hiddenClears: mode === 'literal',
            leftAndReturned: finalPage,
            ...trace,
            refused,
            errors,
            disconnected: true,
        };
    } finally {
        await context.close();
    }
}

mkdirSync(output, { recursive: true });
const report = {
    source: manifest.source,
    ci: manifest.ci,
    package: manifest.package,
    manifestSha256: hash(manifestBytes),
    starterSha256: hash(assets.get('/starter/main.js').body),
    cases: [],
};
const browser = await chromium.launch({
    executablePath: env.SDK_NATIVE_CHROMIUM,
    headless: true,
    chromiumSandbox: true,
    args: ['--disable-background-networking'],
});
try {
    report.chromium = browser.version();
    for (const mode of [
        'configured',
        'literal',
        'fallback',
        'masked',
        'final-page',
    ])
        report.cases.push(await exercise(browser, mode));
} finally {
    await browser.close();
    report.browserClosed = !browser.isConnected();
    writeFileSync(
        join(output, 'result.json'),
        JSON.stringify(report, null, 2) + '\n',
        { flag: 'wx' }
    );
}
console.log(
    `Installed Form conditional validation: ${report.cases.length} Chromium cases passed.`
);
