import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const { makeForm } = portalRecipeFixtures;
const origin = 'http://127.0.0.1:4173';
const load = 'fetchExtensionForEndUser';
const fieldId = 'fld_attachments';
const english = 'No signature methods are enabled.';
const french = 'Aucune méthode de signature n’est activée.';
const allOff = {
    allowTypedSignature: false,
    allowDrawnSignature: false,
    allowUploadedSignature: false,
};
const storedAttachment = {
    id: 'att_existing',
    url: 'https://attachments.example.test/signature-existing.pdf',
    filename: 'Signature existante.pdf',
    type: 'application/pdf',
    size: 123,
};
const scenes = [
    {
        name: 'all-disabled',
        mode: 'hand-signature',
        methods: allOff,
        alert: english,
    },
    {
        name: 'ordinary-upload',
        mode: 'upload-file',
        methods: allOff,
    },
    {
        name: 'french-stored',
        mode: 'hand-signature',
        methods: allOff,
        alert: french,
        stored: [storedAttachment],
        adjacent: true,
    },
    {
        name: 'draw-default',
        mode: 'hand-signature',
        methods: { allowTypedSignature: false, allowUploadedSignature: false },
    },
    {
        name: 'type-and-upload-default-off',
        mode: 'hand-signature',
        methods: { allowDrawnSignature: false },
        alert: english,
    },
    {
        name: 'type-enabled',
        mode: 'hand-signature',
        methods: { ...allOff, allowTypedSignature: true },
    },
    {
        name: 'upload-enabled',
        mode: 'hand-signature',
        methods: { ...allOff, allowUploadedSignature: true },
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

function fieldSchema(id, name, type, miniExtConfig) {
    return {
        fieldType: type,
        airtableField: {
            id,
            name,
            isComputed: false,
            isPrimaryField: false,
            config: { type, options: null },
        },
        miniExtConfig,
    };
}

function fixtureFor(scene) {
    const accessType = scene.stored
        ? { type: 'edit', childExtensionRecordId: 'rec_signature_existing' }
        : { type: 'create' };
    const loaded = makeForm({ childExtensionInfo: { accessType } });
    const stored = structuredClone(scene.stored ?? []);
    const attachments = fieldSchema(
        fieldId,
        'Attachments',
        'multipleAttachments',
        {
            fieldMode: scene.mode,
            allowedFiles: 1,
            thumbFitType: 'contain',
            ...(scene.stored ? { hideAttachmentName: false } : {}),
            ...scene.methods,
        }
    );
    const schemas = scene.adjacent
        ? [
              fieldSchema(
                  'fld_before',
                  'Before signature',
                  'singleLineText',
                  {}
              ),
              attachments,
              fieldSchema('fld_after', 'After signature', 'singleLineText', {}),
          ]
        : [attachments];
    const data = { [fieldId]: stored, fld_adjacent: 'untouched' };
    if (scene.adjacent)
        Object.assign(data, {
            fld_before: 'Original before',
            fld_after: 'Untouched after',
        });
    Object.assign(loaded, {
        language: scene.stored ? 'fr' : 'en',
        extensionName: 'Signature Form',
    });
    Object.assign(loaded.payload.publicFields.state, {
        multiPageFormMode: 'one-page',
        enableFormComputeMode: false,
    });
    Object.assign(loaded.payload, {
        hasParentExtension: false,
        extensionName: 'Signature Form',
        fieldIdsInForm: schemas.map(({ airtableField }) => airtableField.id),
        fieldNamesToSchemas: Object.fromEntries(
            schemas.map((schema) => [schema.airtableField.name, schema])
        ),
        fieldIdsToSchemas: Object.fromEntries(
            schemas.map((schema) => [schema.airtableField.id, schema])
        ),
        formRecord: { ...loaded.payload.formRecord, data },
        persistedAddOnlyAttachmentValuesByFieldId: { [fieldId]: stored },
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return loaded;
}

async function runScene(browser, assets, scene, baseline) {
    const fixture = fixtureFor(scene);
    const originalData = structuredClone(fixture.payload.formRecord.data);
    const context = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        serviceWorkers: 'block',
    });
    const calls = [];
    const refused = [];
    const errors = [];
    const chooserEvents = [];
    try {
        await context.route('**/*', async (route) => {
            const url = new URL(route.request().url());
            const asset = assets.get(url.pathname);
            if (url.origin === origin && asset)
                return route.fulfill({ contentType: asset[0], body: asset[1] });
            refused.push(url.href);
            return route.abort();
        });
        // The archived proof blocks network connections. Serve only the root
        // read from memory, without modifying the artifact's browser code.
        await context.exposeBinding('__signatureFixture', (_, request) => {
            const url = new URL(request.url);
            const route = url.searchParams.get('route') ?? url.pathname;
            calls.push(route);
            if (url.origin === origin && calls.length === 1 && route === load)
                return fixture;
            throw new Error('Unexpected signature fixture request ' + url.href);
        });
        await context.addInitScript(() => {
            const receipt = {
                chooseClicks: [],
                chooserRequests: [],
                submits: [],
                tabs: [],
            };
            window.__signatureReceipt = receipt;
            window.fetch = async (input, init) => {
                const request = new Request(input, init);
                request.signal.throwIfAborted();
                return Response.json(
                    await window.__signatureFixture({ url: request.url })
                );
            };
            document.addEventListener(
                'click',
                (event) => {
                    const target = event.target;
                    if (
                        !(target instanceof HTMLElement) ||
                        !target.closest('#screen')
                    )
                        return;
                    if (
                        target.closest('button')?.textContent.trim() ===
                        'Choose a file'
                    )
                        receipt.chooseClicks.push(event.isTrusted);
                    if (
                        target instanceof HTMLInputElement &&
                        target.type === 'file'
                    ) {
                        // Observe the actual input activation while preventing a
                        // native chooser from opening or selecting any file.
                        event.preventDefault();
                        receipt.chooserRequests.push(
                            target.dataset.pendingFieldId
                        );
                    }
                },
                true
            );
            document.addEventListener(
                'submit',
                (event) => {
                    if (
                        event.target instanceof HTMLElement &&
                        event.target.closest('#screen')
                    )
                        receipt.submits.push(event.isTrusted);
                },
                true
            );
            document.addEventListener(
                'keydown',
                (event) => {
                    if (
                        event.key === 'Tab' &&
                        event.target instanceof HTMLElement &&
                        event.target.closest('#screen')
                    )
                        receipt.tabs.push({
                            trusted: event.isTrusted,
                            reverse: event.shiftKey,
                        });
                },
                true
            );
        });
        const page = await context.newPage();
        page.setDefaultTimeout(5000);
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('filechooser', () => chooserEvents.push('unintercepted'));
        await page.goto(origin);
        await page.locator('#api-origin').fill(origin);
        await page.locator('#share-id').fill('share_example');
        await page.locator('#connection-form button[type="submit"]').click();
        const summary = page.locator(
            `[data-form-attachment-field-id="${fieldId}"]`
        );
        await summary.waitFor({ state: 'attached' });
        await page.locator('#screen[aria-busy="false"]').waitFor();
        const field = summary.locator('..');
        const form = summary.locator('xpath=ancestor::form[1]');
        const status = form.getByRole('alert').filter({ hasText: /\S/ });
        const choose = field.getByRole('button', {
            name: 'Choose a file',
            exact: true,
        });
        const upload = field.getByRole('button', {
            name: 'Upload selected file',
            exact: true,
        });
        const hasAlert = !baseline && scene.alert !== undefined;
        const observe = () => page.evaluate(() => window.__signatureReceipt);

        assert.deepEqual(calls, [load]);
        assert.equal(
            await field.getByText('Attachments', { exact: true }).count(),
            1
        );
        assert.equal(await status.count(), hasAlert ? 1 : 0, scene.name);
        if (hasAlert) {
            assert.equal(await status.textContent(), scene.alert);
            assert.equal(await field.getByRole('alert').count(), 1);
            assert.equal(
                await field
                    .locator(
                        'input, textarea, select, canvas, button, [tabindex]'
                    )
                    .count(),
                0
            );
        } else {
            assert.equal(await field.locator('input[type="file"]').count(), 1);
            assert.equal(await choose.isEnabled(), true);
            assert.equal(await upload.isVisible(), true);
            await choose.click();
        }

        const storedSummary = await summary.textContent();
        assert.equal(storedSummary, scene.stored?.[0].filename ?? '');
        let adjacent = null;
        if (scene.adjacent) {
            const before = form.locator('input[data-field-id="fld_before"]');
            const after = form.locator('input[data-field-id="fld_after"]');
            assert.equal(await before.inputValue(), 'Original before');
            assert.equal(await after.inputValue(), 'Untouched after');
            await before.fill('Visitor draft before signature');
            await before.click();
            await page.keyboard.press('Tab');
            if (hasAlert) {
                assert.equal(
                    await after.evaluate(
                        (node) => node === document.activeElement
                    ),
                    true
                );
                await page.keyboard.press('Shift+Tab');
                assert.equal(
                    await before.evaluate(
                        (node) => node === document.activeElement
                    ),
                    true
                );
            } else
                assert.equal(
                    await choose.evaluate(
                        (node) => node === document.activeElement
                    ),
                    true
                );
            adjacent = {
                before: await before.inputValue(),
                after: await after.inputValue(),
                tabs: (await observe()).tabs,
            };
            assert.deepEqual(adjacent, {
                before: 'Visitor draft before signature',
                after: 'Untouched after',
                tabs: hasAlert
                    ? [
                          { trusted: true, reverse: false },
                          { trusted: true, reverse: true },
                      ]
                    : [{ trusted: true, reverse: false }],
            });
            assert.equal(await summary.textContent(), storedSummary);
        }

        const receipt = await observe();
        assert.deepEqual(receipt.chooseClicks, hasAlert ? [] : [true]);
        assert.deepEqual(receipt.chooserRequests, hasAlert ? [] : [fieldId]);
        assert.deepEqual(receipt.submits, []);
        assert.deepEqual(chooserEvents, []);
        assert.deepEqual(calls, [load]);
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        assert.deepEqual(fixture.payload.formRecord.data, originalData);
        return {
            scene: scene.name,
            alert: hasAlert ? await status.textContent() : null,
            fileInputs: await field.locator('input[type="file"]').count(),
            uploadOffered: (await upload.count()) === 1,
            chooserRequests: receipt.chooserRequests.length,
            nativeChooserEvents: chooserEvents.length,
            formSubmits: receipt.submits.length,
            storedSummary,
            adjacent,
            calls,
        };
    } finally {
        await context.close();
    }
}

export async function checkStarterFormSignatureNoMethodsBrowser({
    starterDirectory,
    browser,
    baseline = false,
}) {
    const { assets, sha256 } = starterAssets(starterDirectory);
    const cases = [];
    for (const scene of scenes)
        cases.push(await runScene(browser, assets, scene, baseline));
    return {
        browser: browser.version(),
        starterSha256: sha256,
        baseline,
        cases,
    };
}

if (
    process.argv[1] &&
    pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
    const [directory, output, mode = 'candidate'] = process.argv.slice(2);
    assert.ok(
        directory && output && ['baseline', 'candidate'].includes(mode),
        'Provide the built starter directory, report path, and optional baseline mode.'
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
        const report = await checkStarterFormSignatureNoMethodsBrowser({
            starterDirectory: resolve(directory),
            browser,
            baseline: mode === 'baseline',
        });
        mkdirSync(dirname(resolve(output)), { recursive: true });
        const json = JSON.stringify(report, null, 2) + '\n';
        writeFileSync(output, json);
        process.stdout.write(json);
    } finally {
        await browser.close();
    }
}
