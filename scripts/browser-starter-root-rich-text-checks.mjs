import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { richTextDocumentNavigationKeys } from './browser-complete-rich-text-checks.mjs';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const recordId = 'rec_rich_text_persistence';
const tableId = 'tbl_rich_text_persistence';
const shareId = 'shr_rich_text_persistence';
const plainNotes = 'Saved details';
const formattedNotes = '**Saved** details';
const adjacentValue = 'Edited adjacent draft';
const editorAssets = ['/rich-text-editor.js', '/rich-text-editor.css'];

function formResponse(data, creating, requiredNotes, nativeRequired) {
    const page = portalRecipeFixtures.makeForm({
        childExtensionInfo: {
            accessType: creating
                ? { type: 'create' }
                : { type: 'edit', childExtensionRecordId: recordId },
        },
    });
    const fields = [
        [
            'fld_notes',
            'Request notes',
            'richText',
            requiredNotes ? { required: true } : {},
        ],
        ...(nativeRequired
            ? [
                  [
                      'fld_validation_name',
                      'Request name',
                      'singleLineText',
                      { required: true },
                  ],
              ]
            : []),
        [
            'fld_adjacent',
            'Adjacent',
            'singleLineText',
            requiredNotes ? { headerSectionTitle: 'Second page' } : {},
        ],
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
    if (requiredNotes)
        page.payload.publicFields.state.multiPageFormMode = 'multi-page';
    Object.assign(page, {
        language: 'en',
        extensionId: 'ext_rich_text_persistence',
    });
    Object.assign(page.payload.publicFields.state, {
        tableId,
        enableCaptcha: false,
        enableFormComputeMode: false,
        saveFormProgress: false,
        promptUserBeforeSubmission: false,
    });
    Object.assign(page.payload, {
        hasParentExtension: false,
        extensionName: 'Rich text persistence Form',
        extensionAccessToken: 't'.repeat(30),
        formRecord: creating
            ? { type: 'create', data }
            : { type: 'edit', recordId, tableId, data },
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
    return page;
}

// Controller reads clone the accepted state. Observe only the detached synthetic
// snapshots, returning the original clone without inserting a product test hook.
function observeFormController() {
    const trace = { drafts: [], submits: [], boldClicks: [] };
    window.starterRichTextTrace = trace;
    const clone = window.structuredClone.bind(window);
    window.structuredClone = (...args) => {
        const result = clone(...args);
        const draft = result?.draft;
        if (
            Number.isInteger(result?.draftRevision) &&
            Array.isArray(draft?.dirtyFieldIds) &&
            Object.hasOwn(draft?.data ?? {}, 'fld_notes') &&
            Object.hasOwn(draft?.data ?? {}, 'fld_adjacent')
        ) {
            const sample = {
                revision: result.draftRevision,
                dirtyIds: [...draft.dirtyFieldIds],
                notes: draft.data.fld_notes,
                adjacent: draft.data.fld_adjacent,
                ...(Object.hasOwn(draft.data, 'fld_validation_name')
                    ? { requiredName: draft.data.fld_validation_name }
                    : {}),
            };
            if (JSON.stringify(sample) !== JSON.stringify(trace.drafts.at(-1)))
                trace.drafts.push(sample);
        }
        return result;
    };
    document.addEventListener(
        'submit',
        (event) => {
            if (event.target.closest('#screen'))
                trace.submits.push({
                    action: event.submitter?.textContent.trim(),
                    trusted: event.isTrusted,
                });
        },
        true
    );
}

async function assertSelection(page, editor) {
    const keys = richTextDocumentNavigationKeys(
        await page.evaluate(() => navigator.platform)
    );
    await editor.click();
    await page.keyboard.press(keys.start);
    for (let index = 0; index < 'Saved'.length; index++)
        await page.keyboard.press('Shift+ArrowRight');
    const range = await editor.evaluate((node) => {
        const selection = document.getSelection();
        return {
            text: selection.toString(),
            anchor: selection.anchorOffset,
            focus: selection.focusOffset,
            withinEditor:
                node.contains(selection.anchorNode) &&
                node.contains(selection.focusNode),
        };
    });
    assert.deepEqual(range, {
        text: 'Saved',
        anchor: 0,
        focus: 5,
        withinEditor: true,
    });
    return range;
}

async function assertPresentation(editor, bold) {
    assert.equal(await editor.textContent(), plainNotes);
    assert(await editor.isEditable());
    const strong = editor.locator('strong');
    assert.equal(await strong.count(), bold ? 1 : 0);
    if (bold) assert.equal(await strong.textContent(), 'Saved');
}

function assertClean(trace, data) {
    assert(
        trace.drafts.length > 0,
        'Expected accepted Form draft observations'
    );
    for (const sample of trace.drafts) {
        assert.deepEqual(sample, {
            revision: 0,
            dirtyIds: [],
            notes: data.fld_notes,
            adjacent: data.fld_adjacent,
            ...(Object.hasOwn(data, 'fld_validation_name')
                ? { requiredName: data.fld_validation_name }
                : {}),
        });
    }
    assert.deepEqual(trace.submits, []);
}

async function pressValidationControl(page, control, name) {
    await control.evaluate((node, action) => {
        const trace = window.starterRichTextTrace;
        trace.validationClicks ??= [];
        node.addEventListener(
            'click',
            (event) =>
                trace.validationClicks.push({
                    action,
                    trusted: event.isTrusted,
                }),
            { once: true }
        );
    }, name);
    await control.focus();
    await page.keyboard.press('Enter');
}

async function assertRequiredNotes({
    page,
    form,
    origin,
    evidence,
    delayEditor,
    retire,
    nativeRequired,
}) {
    const navigation = form.getByRole('region', { name: 'Form pages' });
    const firstPage = navigation.getByText('Page 1 of 2', { exact: true });
    await firstPage.waitFor();
    const next = form.getByRole('button', { name: 'Next', exact: true });
    const editor = form
        .getByRole('textbox', { name: 'Request notes', exact: true })
        .and(form.locator('[contenteditable="true"]'));
    const summary = navigation
        .getByRole('alert')
        .filter({ hasText: 'Please correct the following fields:' });
    const link = summary.getByRole('link', {
        name: 'Request notes',
        exact: true,
    });
    const rows = summary.getByRole('listitem');
    const problem = rows.filter({ hasText: 'Request notes' });
    const expectedRows = nativeRequired ? 2 : 1;
    if (delayEditor) {
        await page.waitForFunction(
            () =>
                document
                    .querySelector('[data-field-id="fld_notes"]')
                    ?.textContent.includes('Loading rich text editor') === true
        );
    } else {
        await editor.waitFor();
        assert(await editor.isEditable());
    }
    await pressValidationControl(page, next, 'Next');
    await summary.waitFor();
    evidence.afterRejectedNext = await page.evaluate(
        () => window.starterRichTextTrace
    );
    evidence.requiredProblem = await problem.textContent();
    assert.equal(evidence.requiredProblem, 'Request notes (Field is required)');
    assert.equal(await rows.count(), expectedRows);
    assert.equal(await problem.count(), 1);
    assert(await firstPage.isVisible());
    assert(
        await form
            .locator('[data-form-page-field-id="fld_adjacent"]')
            .isHidden()
    );

    if (delayEditor) {
        evidence.beforeAssetRelease = {
            summaryRows: await rows.count(),
            notesRows: await problem.count(),
            links: await link.count(),
            editors: await editor.count(),
        };
        assert.deepEqual(evidence.beforeAssetRelease, {
            summaryRows: expectedRows,
            notesRows: 1,
            links: 0,
            editors: 0,
        });
        assert(
            evidence.editorRequests.includes(`${origin}/rich-text-editor.js`),
            'Expected the actual starter to request the delayed editor asset'
        );
        const waitingFocus = retire
            ? page.getByRole('button', { name: 'Disconnect', exact: true })
            : summary.getByRole('link', { name: 'Request name', exact: true });
        const pendingRow = await problem.elementHandle();
        if (retire) {
            await pressValidationControl(page, waitingFocus, 'Disconnect');
            await form.waitFor({ state: 'detached' });
        } else {
            assert(
                await next.evaluate((node) => node === document.activeElement)
            );
            await waitingFocus.focus();
        }
        const originalFocus = await waitingFocus.elementHandle();
        const received = page.waitForResponse(`${origin}/rich-text-editor.js`);
        delayEditor.resolve();
        const response = await received;
        assert.equal(response.status(), 200);
        assert.equal(await response.finished(), null);

        if (retire) {
            // Wait for the already requested module to evaluate. The exact
            // one-request assertion below ensures this used the pending import.
            assert.equal(
                await page.evaluate(async (url) => {
                    const module = await import(url);
                    await new Promise((resolve) =>
                        requestAnimationFrame(resolve)
                    );
                    return typeof module.mountRichTextEditor;
                }, `${origin}/rich-text-editor.js`),
                'function'
            );
            assert.equal(
                evidence.editorRequests.filter((url) =>
                    url.endsWith('/rich-text-editor.js')
                ).length,
                1
            );
            evidence.retiredAfterAsset = {
                links: await link.count(),
                editors: await page.locator('.ProseMirror').count(),
                oldRowConnected: await pendingRow.evaluate(
                    (node) => node.isConnected
                ),
                focusRetained: await waitingFocus.evaluate(
                    (node, original) =>
                        node === original && document.activeElement === node,
                    originalFocus
                ),
            };
            assert.deepEqual(evidence.retiredAfterAsset, {
                links: 0,
                editors: 0,
                oldRowConnected: false,
                focusRetained: true,
            });
            await pendingRow.dispose();
            await originalFocus.dispose();
            return;
        }
        await editor.waitFor();
        await link.waitFor();
        evidence.lazyUpgrade = {
            originalRequiredRow: await problem.evaluate(
                (node, original) => node === original,
                pendingRow
            ),
            originalNativeLinkFocused: await waitingFocus.evaluate(
                (node, original) =>
                    node === original && document.activeElement === node,
                originalFocus
            ),
            summaryRows: await rows.count(),
        };
        assert.deepEqual(evidence.lazyUpgrade, {
            originalRequiredRow: true,
            originalNativeLinkFocused: true,
            summaryRows: expectedRows,
        });
        await pendingRow.dispose();
        await originalFocus.dispose();
    }

    evidence.readyLinkCount = await link.count();
    assert.equal(
        evidence.readyLinkCount,
        1,
        'Required notes must link to its editor'
    );
    assert.equal(await problem.count(), 1);
    const editorId = await editor.evaluate((node) => {
        const trace = window.starterRichTextTrace;
        trace.validationEditorFocuses = 0;
        node.addEventListener('focus', () => trace.validationEditorFocuses++);
        return node.id;
    });
    assert(editorId, 'Expected a stable ID on the actual editor textbox');
    await pressValidationControl(page, link, 'Request notes');
    evidence.focusedEditor = await editor.evaluate((node) => ({
        id: node.id,
        fieldId: node.closest('[data-field-id]')?.dataset.fieldId,
        active: document.activeElement === node,
        connected: node.isConnected,
        isEditable: node.isContentEditable,
        focusCount: window.starterRichTextTrace.validationEditorFocuses,
    }));
    assert.deepEqual(evidence.focusedEditor, {
        id: editorId,
        fieldId: 'fld_notes',
        active: true,
        connected: true,
        isEditable: true,
        focusCount: 1,
    });
    assert.equal(await page.evaluate(() => location.hash), '');
    assert(await firstPage.isVisible());
}

async function exercise({
    browser,
    origin,
    evidence,
    name,
    data,
    savedResult,
}) {
    const creating = name === 'create-excluded';
    const writing = name === 'edit-and-save';
    const formatted = name === 'saved-bold' || name === 'reopen-accepted';
    const requiredNotes = name.startsWith('required-');
    const retiring = name === 'required-retired';
    const nativeRequired = name === 'required-delayed';
    const delayEditor =
        retiring || nativeRequired ? Promise.withResolvers() : null;
    const loaded = formResponse(data, creating, requiredNotes, nativeRequired);
    const caseEvidence = {
        name,
        loadedDirtyIds: loaded.payload.formFieldIdsWithUnsavedChanges,
        editorRequests: [],
        responses: {},
        routes: [],
        unexpectedRequests: [],
        pageErrors: [],
        cleanup: {},
    };
    evidence.cases.push(caseEvidence);
    const context = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        serviceWorkers: 'block',
    });
    let allowSave = false;
    let accepted;
    try {
        await context.route('**/*', async (route) => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.origin === origin && request.method() === 'GET') {
                if (delayEditor && url.pathname === '/rich-text-editor.js')
                    await delayEditor.promise;
                return route.continue();
            }
            const operation = url.searchParams.get('route');
            if (
                url.origin !== origin ||
                url.pathname !== '/api/v1' ||
                request.method() !== 'POST'
            ) {
                caseEvidence.unexpectedRequests.push({
                    origin: url.origin,
                    path: url.pathname,
                    method: request.method(),
                });
                return route.abort();
            }
            const input = request.postDataJSON();
            caseEvidence.routes.push(operation);
            if (
                operation === 'fetchExtensionForEndUser' &&
                caseEvidence.routes.length === 1 &&
                input.recordId === (creating ? null : recordId) &&
                input.shareId === shareId &&
                input.context?.type === 'direct-url'
            )
                return route.fulfill({ json: loaded });
            if (
                operation === 'saveForm' &&
                allowSave &&
                caseEvidence.routes.length === 2
            ) {
                caseEvidence.save = {
                    formRecord: input.formRecord,
                    dirtyIds: input.formFieldIdsWithUnsavedChanges,
                    isComputeMode: input.isComputeMode,
                    context: input.context?.type,
                };
                accepted = {
                    type: 'saved',
                    record: { id: recordId, fields: input.formRecord.data },
                    tableId,
                    loggedInUserRecord: null,
                    context: { type: 'direct-url' },
                };
                return route.fulfill({ json: accepted });
            }
            caseEvidence.unexpectedRequests.push({ operation });
            return route.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        await page.addInitScript(observeFormController);
        page.on('pageerror', (error) =>
            caseEvidence.pageErrors.push(error.message)
        );
        page.on('console', (message) => {
            if (message.type() === 'error')
                caseEvidence.pageErrors.push(message.text());
        });
        page.on('request', (request) => {
            const url = new URL(request.url());
            if (url.origin === origin && editorAssets.includes(url.pathname))
                caseEvidence.editorRequests.push(url.href);
        });
        page.on('response', (response) => {
            const url = new URL(response.url());
            if (url.origin === origin && editorAssets.includes(url.pathname)) {
                (caseEvidence.responses[url.pathname] ??= []).push({
                    url: url.href,
                    status: response.status(),
                    contentType: response.headers()['content-type'],
                });
            }
        });
        const snapshot = () => page.evaluate(() => window.starterRichTextTrace);
        await page.goto(origin);
        assert.deepEqual(
            caseEvidence.editorRequests,
            [],
            'Editor assets must load lazily'
        );
        await page.locator('#api-origin').fill(origin);
        await page.locator('#share-id').fill(shareId);
        if (!creating) await page.locator('#record-id').fill(recordId);
        await Promise.all([
            delayEditor && page.waitForRequest(`${origin}/rich-text-editor.js`),
            page.getByRole('button', { name: 'Connect and load' }).click(),
        ]);
        const form = page.locator('#screen form');
        const adjacent = form.getByRole('textbox', {
            name: 'Adjacent',
            exact: true,
        });
        if (!requiredNotes) {
            await adjacent.waitFor();
            assert.equal(await adjacent.inputValue(), adjacentValue);
            assert(await adjacent.isEditable());
        }
        const notes = form.getByRole('textbox', {
            name: 'Request notes',
            exact: true,
        });

        if (requiredNotes) {
            await assertRequiredNotes({
                page,
                form,
                evidence: caseEvidence,
                origin,
                delayEditor,
                retire: retiring,
                nativeRequired,
            });
            assertClean(caseEvidence.afterRejectedNext, data);
            caseEvidence.afterValidation = await snapshot();
            assertClean(caseEvidence.afterValidation, data);
            assert.deepEqual(caseEvidence.afterValidation.validationClicks, [
                { action: 'Next', trusted: true },
                {
                    action: retiring ? 'Disconnect' : 'Request notes',
                    trusted: true,
                },
            ]);
        } else if (creating) {
            await notes.waitFor();
            assert.equal(
                await notes.evaluate((node) => node.tagName),
                'TEXTAREA'
            );
            assert(await notes.isEditable());
            assert.equal(await notes.inputValue(), plainNotes);
            assert.deepEqual(caseEvidence.editorRequests, []);
            caseEvidence.beforeEdits = await snapshot();
            assertClean(caseEvidence.beforeEdits, data);
        } else {
            const editor = notes.and(page.locator('[contenteditable="true"]'));
            await editor.waitFor();
            await assertPresentation(editor, formatted);
            await page.waitForFunction(() => {
                const surface = document.querySelector(
                    '#screen .me-rich-text-editor'
                );
                return (
                    surface != null &&
                    getComputedStyle(surface).maxHeight === '640px'
                );
            });
            caseEvidence.appliedMaxHeight = await form
                .locator('.me-rich-text-editor')
                .evaluate((node) => getComputedStyle(node).maxHeight);
            for (const [path, mime] of [
                ['/rich-text-editor.js', 'text/javascript'],
                ['/rich-text-editor.css', 'text/css'],
            ]) {
                const replies = caseEvidence.responses[path];
                assert(replies?.length >= 1, `Expected a loaded ${path}`);
                assert(
                    replies.every(
                        (reply) =>
                            reply.status === 200 &&
                            reply.contentType?.startsWith(mime)
                    )
                );
            }
            await editor.focus();
            assert(
                await editor.evaluate((node) => document.activeElement === node)
            );
            caseEvidence.beforeEdits = await snapshot();
            assertClean(caseEvidence.beforeEdits, data);
            assert.deepEqual(caseEvidence.routes, ['fetchExtensionForEndUser']);
            if (name === 'reopen-accepted')
                assert.deepEqual(
                    loaded.payload.formRecord.data,
                    savedResult.record.fields
                );

            if (writing) {
                caseEvidence.selection = await assertSelection(page, editor);
                const bold = page.getByRole('button', {
                    name: 'Bold',
                    exact: true,
                });
                await bold.waitFor();
                assert(await bold.isEnabled());
                // Use the native keyboard activation path covered by the
                // public editor proof and confirm its generated click.
                await bold.evaluate((button) =>
                    button.addEventListener(
                        'click',
                        (event) => {
                            window.starterRichTextTrace.boldClicks.push(
                                event.isTrusted
                            );
                        },
                        { once: true }
                    )
                );
                await bold.focus();
                assert(
                    await bold.evaluate(
                        (button) => document.activeElement === button
                    )
                );
                await page.keyboard.press('Enter');
                caseEvidence.boldActivation = await snapshot();
                await editor.locator('strong').waitFor();
                await assertPresentation(editor, true);
                await page.waitForFunction(
                    () =>
                        window.starterRichTextTrace.drafts.at(-1)?.notes ===
                        '**Saved** details'
                );
                caseEvidence.beforeSave = await snapshot();
                assert.deepEqual(caseEvidence.beforeSave.drafts.at(-1), {
                    revision: 1,
                    dirtyIds: ['fld_notes'],
                    notes: formattedNotes,
                    adjacent: adjacentValue,
                });
                assert.deepEqual(caseEvidence.beforeSave.boldClicks, [true]);
                assert.deepEqual(caseEvidence.beforeSave.submits, []);
                assert.deepEqual(caseEvidence.routes, [
                    'fetchExtensionForEndUser',
                ]);
                assert.equal(await adjacent.inputValue(), adjacentValue);
                const save = form.getByRole('button', {
                    name: 'Save',
                    exact: true,
                });
                assert(await save.isEnabled());
                allowSave = true;
                await save.click();
                await page
                    .getByText(`Saved record ${recordId}.`, { exact: true })
                    .waitFor();
                assert.deepEqual(caseEvidence.save, {
                    formRecord: {
                        type: 'edit',
                        recordId,
                        tableId,
                        data: {
                            fld_notes: formattedNotes,
                            fld_adjacent: adjacentValue,
                        },
                    },
                    dirtyIds: ['fld_notes'],
                    isComputeMode: false,
                    context: 'direct-url',
                });
                assert.deepEqual((await snapshot()).submits, [
                    { action: 'Save', trusted: true },
                ]);
            } else {
                assert.equal(await adjacent.inputValue(), adjacentValue);
            }
        }
        assert.deepEqual(
            caseEvidence.routes,
            writing
                ? ['fetchExtensionForEndUser', 'saveForm']
                : ['fetchExtensionForEndUser']
        );
        if (!retiring)
            await page
                .getByRole('button', { name: 'Disconnect', exact: true })
                .click();
        await form.waitFor({ state: 'detached' });
        assert.equal(await page.locator('.ProseMirror').count(), 0);
        caseEvidence.cleanup.formRetired = true;
        if (creating) assert.deepEqual(caseEvidence.editorRequests, []);
        assert.deepEqual(
            caseEvidence.routes,
            writing
                ? ['fetchExtensionForEndUser', 'saveForm']
                : ['fetchExtensionForEndUser']
        );
        assert.deepEqual(caseEvidence.unexpectedRequests, []);
        assert.deepEqual(caseEvidence.pageErrors, []);
        return accepted;
    } finally {
        delayEditor?.resolve();
        await context.close();
        caseEvidence.cleanup.contextClosed = true;
    }
}

/** Exercise the unchanged built browser starter in fresh synthetic loopback contexts. */
export async function checkStarterRootRichTextBrowser({
    browser,
    starterDirectory,
    evidence = {},
}) {
    const root = await realpath(starterDirectory);
    const assets = new Map(
        await Promise.all(
            [
                ['index.html', 'text/html'],
                ['main.js', 'text/javascript'],
                ['styles.css', 'text/css'],
                ['rich-text-editor.js', 'text/javascript'],
                ['rich-text-editor.css', 'text/css'],
            ].map(async ([name, type]) => {
                const bytes = await readFile(join(root, name));
                return [
                    name,
                    {
                        bytes,
                        type,
                        sha256: createHash('sha256')
                            .update(bytes)
                            .digest('hex'),
                    },
                ];
            })
        )
    );
    const consumerRoot = dirname(root);
    const require = createRequire(join(consumerRoot, 'package.json'));
    const publicStyles = require.resolve(
        '@miniextensions/sdk/react/rich-text.css'
    );
    assert.deepEqual(
        assets.get('rich-text-editor.css').bytes,
        await readFile(publicStyles),
        'The served stylesheet must be the installed SDK public CSS asset'
    );
    Object.assign(evidence, {
        status: 'running',
        chromium: browser.version(),
        installedPublicStyles: relative(consumerRoot, publicStyles),
        assets: Object.fromEntries(
            [...assets].map(([name, asset]) => [
                name,
                { bytes: asset.bytes.length, sha256: asset.sha256 },
            ])
        ),
        cases: [],
        unexpectedRequests: [],
        cleanup: {},
    });
    const server = createServer((request, response) => {
        response.setHeader('Cache-Control', 'no-store');
        if (request.method === 'GET' && request.url === '/favicon.ico') {
            response.writeHead(204).end();
            return;
        }
        const path = request.url === '/' ? 'index.html' : request.url?.slice(1);
        const asset = request.method === 'GET' && assets.get(path);
        if (!asset) {
            evidence.unexpectedRequests.push({
                path: request.url,
                method: request.method,
            });
            response.writeHead(404).end();
            return;
        }
        response
            .writeHead(200, { 'Content-Type': asset.type })
            .end(asset.bytes);
    });
    try {
        await new Promise((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolve);
        });
        const origin = `http://127.0.0.1:${server.address().port}`;
        const run = (name, data, savedResult) =>
            exercise({
                browser,
                origin,
                evidence,
                name,
                savedResult,
                data: structuredClone(data),
            });
        const plainData = {
            fld_notes: plainNotes,
            fld_adjacent: adjacentValue,
        };
        const requiredData = { ...plainData, fld_notes: null };
        await run('required-mounted', requiredData);
        await run('required-delayed', {
            ...requiredData,
            fld_validation_name: null,
        });
        await run('required-retired', requiredData);
        await run('saved-bold', { ...plainData, fld_notes: formattedNotes });
        const saved = await run('edit-and-save', plainData);
        assert(saved, 'Expected one accepted synthetic Save');
        await run('reopen-accepted', saved.record.fields, saved);
        await run('create-excluded', plainData);
        assert.deepEqual(evidence.unexpectedRequests, []);
        evidence.status = 'passed';
    } catch (error) {
        evidence.status = 'failed';
        evidence.error = error.message;
        throw error;
    } finally {
        if (server.listening) {
            const closed = new Promise((resolve, reject) =>
                server.close((error) => (error ? reject(error) : resolve()))
            );
            server.closeAllConnections();
            await closed;
        }
        evidence.cleanup.serverClosed = !server.listening;
    }
    return evidence;
}
