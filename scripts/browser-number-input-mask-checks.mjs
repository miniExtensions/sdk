import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import {
    existsSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { build } from 'esbuild';
import { assertBrowserInputs } from './package-checks.mjs';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

async function checkNumberCaret(page, origin, evidence) {
    const captures = [];
    evidence.caret = { captures };
    await page.goto(origin);
    await page.evaluate(() => window.numberInputMaskProbe.mountForm());
    const input = page.locator('input[data-field-id="fld_number"]');
    const save = page.getByRole('button', { name: 'Save', exact: true });
    const capture = async (phase) => {
        const state = await page.evaluate(() =>
            window.formNumberProbe.snapshot()
        );
        captures.push({ phase, ...state });
        return state;
    };
    try {
        await input.pressSequentially('1.20');
        assert.equal((await capture('initial')).value, '1.20');
        await input.press('Home');
        assert.equal((await capture('home')).start, 0);
        await input.press('3');
        const first = await capture('first-edit');
        await input.press('4');
        const second = await capture('second-edit');
        assert.equal(first.value, '31.20');
        assert.deepEqual([first.start, first.end], [1, 1]);
        assert.equal(second.value, '341.20');
        assert.equal(second.native, 341.2);
        assert.deepEqual(second.saves, []);
        assert(first.focused && second.focused);
        assert(first.trusted && second.trusted);

        await save.click();
        await page.waitForFunction(
            () => window.formNumberProbe.snapshot().saves.length === 1
        );
        assert.deepEqual((await capture('saved')).saves, [341.2]);

        await input.press('ControlOrMeta+A');
        await input.press('-');
        const invalid = await capture('invalid');
        assert.equal(invalid.value, '-');
        assert.equal(invalid.valid, false);
        assert.equal(invalid.native, 341.2);
        await save.click();
        await page.waitForFunction(
            () => window.formNumberProbe.snapshot().saveError
        );
        assert.deepEqual((await capture('invalid-save-blocked')).saves, [
            341.2,
        ]);

        await page.evaluate(() => window.formNumberProbe.reset());
        const reset = await capture('external-reset');
        assert.equal(reset.value, '');
        assert.equal(reset.native, null);
        assert.equal(reset.valid, true);
        assert.deepEqual(reset.saves, [341.2]);
        for (const state of captures) assert.deepEqual(state.requests, []);
        evidence.caret.status = 'passed';
    } finally {
        await page.evaluate(() => window.formNumberProbe.destroy());
    }
}

async function checkCustomNumberMask(page, origin, evidence) {
    const cases = [];
    evidence.custom = { cases };
    for (const mask of [
        'obscurePassword',
        'maskPasswordOnLoginScreen',
        'none',
    ]) {
        await page.goto(origin);
        await page.evaluate(
            (flag) => window.numberInputMaskProbe.mountForm(flag),
            mask
        );
        const read = () =>
            page.evaluate(() => window.formNumberProbe.snapshot());
        const result = { mask, initial: await read() };
        cases.push(result);
        try {
            const masked = mask !== 'none';
            const presentation = {
                type: masked ? 'password' : 'text',
                textSecurity: masked ? 'disc' : 'none',
                value: '1234',
            };
            assert.deepEqual(result.initial.pair.stock, presentation);
            assert.deepEqual(result.initial.pair.custom, presentation);
            assert.equal(result.initial.native, 1234);
            assert.deepEqual(result.initial.saves, []);
            const custom = page.locator(
                '[data-number-renderer="custom"] input'
            );
            await custom.press('ControlOrMeta+A');
            await custom.pressSequentially('5678');
            result.edited = await read();
            assert.equal(result.edited.pair.stock.value, '5678');
            assert.equal(result.edited.pair.custom.value, '5678');
            assert.equal(result.edited.native, 5678);
            assert.equal(result.edited.trusted, true);
            assert.deepEqual(result.edited.saves, []);
            await page
                .getByRole('button', { name: 'Save', exact: true })
                .click();
            await page.waitForFunction(
                () => window.formNumberProbe.snapshot().saves.length === 1
            );
            result.saved = await read();
            assert.deepEqual(result.saved.saves, [5678]);
            assert.deepEqual(result.saved.pair.dirty, [['fld_number']]);
            assert.deepEqual(result.saved.requests, []);
        } finally {
            await page.evaluate(() => window.formNumberProbe.destroy());
        }
    }
    evidence.custom.status = 'passed';
}

// Native keyboard input is essential: assigning/filling a number input cannot
// represent Chrome's nonempty invalid editing buffer with value === ''.
export async function checkNumberInputMaskBrowser({
    browser,
    consumer,
    evidence,
}) {
    assert(
        evidence && typeof evidence === 'object',
        'Number proof evidence required'
    );
    Object.assign(evidence, {
        status: 'running',
        phase: 'building',
        results: [],
        unexpectedRequests: [],
        pageErrors: [],
        cleanup: {},
    });
    const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
    const bounded = async (label, operation) => {
        let timer;
        try {
            return await Promise.race([
                Promise.resolve().then(operation),
                new Promise((_, reject) => {
                    timer = setTimeout(
                        () =>
                            reject(
                                new Error(`${label} timed out after 5000ms`)
                            ),
                        5000
                    );
                }),
            ]);
        } finally {
            clearTimeout(timer);
        }
    };
    let directory, server, context, page, failure;
    try {
        const root = realpathSync(consumer);
        directory = mkdtempSync(join(root, '.number-input-mask-'));
        evidence.starterSources = [
            'fields.ts',
            'boundRichText.ts',
            'dateLocales.ts',
            'dom.ts',
            'privacy.ts',
            'ratingPresentation.ts',
            'customFieldRenderer.ts',
        ].map((name) => {
            const installed = join(
                root,
                'node_modules/@miniextensions/sdk/examples/browser/src',
                name
            );
            const copied = join(directory, name);
            const bytes = readFileSync(installed);
            writeFileSync(copied, bytes);
            assert.deepEqual(readFileSync(copied), bytes);
            return {
                installed: relative(root, installed),
                copied: relative(root, copied),
                bytes: bytes.length,
                sha256: hash(bytes),
            };
        });
        const loaded = portalRecipeFixtures.makeForm({
            childExtensionInfo: { accessType: { type: 'create' } },
        });
        loaded.payload.hasParentExtension = false;
        loaded.payload.fieldIdsInForm.push('fld_number');
        loaded.payload.fieldIdsToSchemas.fld_number = {
            fieldType: 'number',
            airtableField: {
                id: 'fld_number',
                name: 'fld_number',
                isComputed: false,
                isPrimaryField: false,
                description: null,
                config: { type: 'number', options: { precision: 2 } },
            },
            miniExtConfig: {
                conditionalFields: { logicalOperator: 'and', conditions: [] },
            },
        };
        loaded.payload.formRecord.data.fld_number = null;
        const host = `
import { AirtableFieldType } from '@miniextensions/sdk';
import { createFormFieldBindings } from '@miniextensions/sdk/forms';
import { fieldControl, mountBoundFormField } from './fields.ts';
import { mountCustomField } from './customFieldRenderer.ts';
let control, input, config, changes, inputs;
const requests = [];
window.fetch = async (...args) => { requests.push(String(args[0])); throw Error('Unexpected Number transport'); };
const snapshot = () => ({type:input.type,value:input.value,badInput:input.validity.badInput,valid:input.validity.valid,disabled:input.disabled,connected:input.isConnected,changes,inputs:[...inputs],requests:[...requests]});
const mount = (flag, masked) => {
    control?.destroy();
    config = {obscurePassword:false,maskPasswordOnLoginScreen:false};
    if (masked) config[flag] = true;
    changes = 0; inputs = [];
    control = fieldControl({id:'fld_number_mask_synthetic',name:'Synthetic Number',description:null,isComputed:false,isPrimaryField:false,config:{type:AirtableFieldType.NUMBER,options:{precision:0}}},config,null,() => {changes++;});
    document.querySelector('main').replaceChildren(control.node);
    input = control.node.querySelector('input');
    input.addEventListener('input', event => inputs.push({trusted:event.isTrusted,value:input.value,badInput:input.validity.badInput,type:input.type}));
    return snapshot();
};
const mountForm = (mask) => {
    control.destroy();
    const loaded = ${JSON.stringify(loaded)};
    const schema = loaded.payload.fieldIdsToSchemas.fld_number;
    if (mask) {
        schema.miniExtConfig.obscurePassword = mask === 'obscurePassword';
        schema.miniExtConfig.maskPasswordOnLoginScreen = mask === 'maskPasswordOnLoginScreen';
        loaded.payload.formRecord.data.fld_number = 1234;
        loaded.payload.formFieldIdsWithUnsavedChanges = [];
        loaded.payload.urlPrefilledFieldIds = [];
    }
    const saves = [];
    const dirty = [];
    let saveError = false;
    const owner = createFormFieldBindings({
        client: { getSession: () => ({}), forms: { save: async (request) => {
            saves.push(request.formRecord.data.fld_number);
            if (mask) dirty.push(request.formFieldIdsWithUnsavedChanges);
            return { type: 'error', formValidationErrors: [], formErrors: {} };
        } } },
        loaded,
        getScope: () => ({ ownerId: 'A', revision: 0 }),
        canWriteField: () => true,
        saveOptions: { captchaVal: null, isComputeMode: false, context: { type: 'direct-url' }, searchQuery: {}, conditionalLinkedRecordFieldIdsToFilteringValues: {} },
    });
    const binding = owner.field('fld_number');
    const field = mountBoundFormField(binding, schema, () => {});
    const input = field.node.querySelector('input');
    const custom = mask ? mountCustomField(binding, document) : null;
    if (custom) custom.node.dataset.numberRenderer = 'custom';
    const customInput = custom?.node.querySelector('input');
    let trusted = false;
    input.addEventListener('input', (event) => { trusted = event.isTrusted; });
    customInput?.addEventListener('input', (event) => { trusted = event.isTrusted; });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Save';
    button.addEventListener('click', async () => {
        try { await owner.save(); }
        catch { saveError = true; }
    });
    document.querySelector('main').replaceChildren(field.node, ...(custom ? [custom.node] : []), button);
    const describe = (control) => ({
        type: control.type, value: control.value, textSecurity: getComputedStyle(control).webkitTextSecurity,
    });
    window.formNumberProbe = {
        snapshot: () => ({ value: input.value, start: input.selectionStart, end: input.selectionEnd,
            focused: document.activeElement === input, trusted, native: binding.getSnapshot().value,
            valid: binding.scalar.getState().valid, saves: [...saves], saveError, requests: [...requests],
            ...(customInput ? { pair: { stock: describe(input), custom: describe(customInput), dirty: [...dirty] } } : {}) }),
        reset: () => binding.setValue(null),
        destroy: () => { field.destroy(); custom?.destroy(); owner.destroy(); },
    };
};
window.numberInputMaskProbe = {
    mount, mountForm, snapshot,
    policy:(flag, value) => {config[flag] = value; return snapshot();},
    read:() => {
        try { const value = control.read(); return {returned:true,value,state:snapshot()}; }
        catch(error) { return {returned:false,error:error.message,state:snapshot()}; }
    },
};
mount('obscurePassword', false);
`;
        writeFileSync(join(directory, 'host.mjs'), host);
        const bundle = await build({
            absWorkingDir: root,
            entryPoints: [join(directory, 'host.mjs')],
            bundle: true,
            platform: 'browser',
            format: 'esm',
            write: false,
            metafile: true,
        });
        await assertBrowserInputs(bundle.metafile, root);
        evidence.hostSha256 = hash(host);
        evidence.bundleSha256 = hash(bundle.outputFiles[0].contents);
        evidence.bundleInputs = Object.keys(bundle.metafile.inputs).map(
            (input) => {
                const path = realpathSync(resolve(root, input));
                return {
                    path: relative(root, path),
                    sha256: hash(readFileSync(path)),
                };
            }
        );
        const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; connect-src 'none'; img-src data:; base-uri 'none'; form-action 'none'"><link rel="icon" href="data:,"><title>Native Number masking</title></head><body><main></main><script type="module" src="/host.js"></script></body></html>`;
        server = createServer((request, response) => {
            const path = new URL(request.url, 'http://127.0.0.1').pathname;
            if (request.method !== 'GET' || !['/', '/host.js'].includes(path)) {
                response.writeHead(404);
                response.end();
                return;
            }
            response.setHeader(
                'content-type',
                path === '/' ? 'text/html' : 'text/javascript'
            );
            response.end(path === '/' ? html : bundle.outputFiles[0].contents);
        });
        evidence.phase = 'starting-server';
        await bounded(
            'Number server startup',
            () =>
                new Promise((resolve, reject) => {
                    server.once('error', reject);
                    server.listen(0, '127.0.0.1', resolve);
                })
        );
        const origin = `http://127.0.0.1:${server.address().port}`;
        context = await browser.newContext({ serviceWorkers: 'block' });
        context.setDefaultTimeout(5000);
        await context.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (
                url.origin === origin &&
                ['/', '/host.js'].includes(url.pathname)
            )
                return route.continue();
            evidence.unexpectedRequests.push({
                url: route.request().url(),
                method: route.request().method(),
            });
            return route.abort();
        });
        page = await context.newPage();
        page.on('pageerror', (error) =>
            evidence.pageErrors.push(error.message)
        );
        const input = page.locator(
            'input[data-field-id="fld_number_mask_synthetic"]'
        );
        const probe = () =>
            page.evaluate(() => window.numberInputMaskProbe.snapshot());
        const read = () =>
            page.evaluate(() => window.numberInputMaskProbe.read());
        const clear = async () => {
            await input.press('ControlOrMeta+A');
            await input.press('Backspace');
        };
        const failures = [];
        const run = async (flag, masked) => {
            const result = {
                flag,
                direction: masked ? 'password-to-number' : 'number-to-password',
                status: 'running',
                captures: [],
            };
            evidence.results.push(result);
            evidence.phase = `${flag}:${result.direction}`;
            try {
                await page.goto(origin);
                await page.waitForFunction(() =>
                    Boolean(window.numberInputMaskProbe)
                );
                await page.evaluate(
                    ({ flag, masked }) =>
                        window.numberInputMaskProbe.mount(flag, masked),
                    { flag, masked }
                );
                assert.equal(await input.count(), 1);
                await input.focus();
                await input.pressSequentially('1e');
                const before = await probe();
                result.captures.push({
                    phase: 'native-invalid-before-policy',
                    state: before,
                });
                assert.equal(before.connected, true);
                assert.equal(before.disabled, false);
                assert.equal(before.type, masked ? 'password' : 'number');
                assert.equal(before.value, masked ? '1e' : '');
                assert.equal(before.badInput, !masked);
                assert.equal(before.inputs.length, 2);
                assert(before.inputs.every((event) => event.trusted));
                assert.equal(before.inputs[0].value, '1');
                assert.equal(before.inputs[1].value, masked ? '1e' : '');
                assert.equal(
                    before.changes,
                    2,
                    'onChange counts input without reading it.'
                );
                const policy = await page.evaluate(
                    ({ flag, value }) =>
                        window.numberInputMaskProbe.policy(flag, value),
                    { flag, value: !masked }
                );
                assert.equal(
                    policy.type,
                    before.type,
                    'Policy change alone does not read the control.'
                );
                assert.equal(policy.badInput, before.badInput);
                const rejected = await read();
                result.captures.push({
                    phase: 'invalid-read-after-policy',
                    ...rejected,
                });
                assert.equal(
                    rejected.returned,
                    false,
                    'An unfinished native draft must throw, never return null.'
                );
                assert.match(rejected.error, /must be a (valid )?number/);
                assert.equal(rejected.state.type, before.type);
                assert.equal(rejected.state.value, before.value);
                assert.equal(rejected.state.badInput, before.badInput);
                await clear();
                await input.pressSequentially('5678');
                const repaired = await read();
                result.captures.push({
                    phase: 'keyboard-repaired',
                    ...repaired,
                });
                assert.equal(repaired.returned, true);
                assert.equal(repaired.value, 5678);
                assert.equal(
                    repaired.state.type,
                    masked ? 'number' : 'password'
                );
                assert.equal(repaired.state.badInput, false);
                await clear();
                const empty = await read();
                result.captures.push({ phase: 'keyboard-cleared', ...empty });
                assert.equal(empty.returned, true);
                assert.equal(empty.value, null);
                assert.equal(empty.state.value, '');
                assert.equal(empty.state.badInput, false);
                assert.deepEqual(empty.state.requests, []);
                assert(empty.state.inputs.every((event) => event.trusted));
                result.status = 'passed';
            } catch (error) {
                result.status = 'failed';
                result.error = error.message;
                failures.push(error);
            }
        };
        for (const flag of ['obscurePassword', 'maskPasswordOnLoginScreen']) {
            await run(flag, false);
            await run(flag, true);
        }
        assert.deepEqual(evidence.unexpectedRequests, []);
        assert.deepEqual(evidence.pageErrors, []);
        if (failures.length)
            throw new AggregateError(
                failures,
                'Native Number masking regressions failed.'
            );
        evidence.phase = 'stock Form Number caret';
        await checkNumberCaret(page, origin, evidence);
        evidence.phase = 'custom Form Number masking';
        await checkCustomNumberMask(page, origin, evidence);
        assert.deepEqual(evidence.unexpectedRequests, []);
        assert.deepEqual(evidence.pageErrors, []);
        evidence.status = 'passed';
    } catch (error) {
        failure = error;
        evidence.status = 'failed';
        evidence.error = error.message;
    } finally {
        const cleanupErrors = [];
        for (const [name, acquired, cleanup] of [
            ['context', Boolean(context), () => context.close()],
            [
                'server',
                Boolean(server),
                () =>
                    new Promise((resolve, reject) => {
                        server.closeAllConnections();
                        server.close((error) =>
                            error ? reject(error) : resolve()
                        );
                    }),
            ],
            [
                'probe',
                Boolean(directory),
                () => {
                    rmSync(directory, { recursive: true, force: true });
                    assert(!existsSync(directory));
                },
            ],
        ]) {
            if (!acquired) {
                evidence.cleanup[name] = 'not-acquired';
                continue;
            }
            try {
                await bounded(`Number cleanup ${name}`, cleanup);
                evidence.cleanup[name] = 'completed';
            } catch (error) {
                evidence.cleanup[name] = {
                    status: 'failed',
                    error: error.message,
                };
                cleanupErrors.push(error);
            }
        }
        if (cleanupErrors.length) {
            evidence.status = 'failed';
            failure = new AggregateError(
                failure ? [failure, ...cleanupErrors] : cleanupErrors,
                'Number proof and cleanup failed.'
            );
        }
    }
    if (failure) throw failure;
    return evidence;
}
