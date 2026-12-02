import assert from 'node:assert/strict';
import { after, before, describe, it, type TestContext } from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';
import {
    AirtableFieldType,
    type AirtableValue,
    type FormLoadedResult,
    type RuntimeFieldSchema,
    type SaveFormInput,
} from '../src/runtime/index.js';
import { loadedForm, formSaveOptions } from './formsFixtures.js';
import { createOwnedCompiler } from './ownedCompiler.js';

const compiler = createOwnedCompiler();

const root = resolve(process.cwd());
let directory: string;
let revision = 0;
before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'sdk-number-input-mask-'));
    const alias = {
        '@miniextensions/sdk/auth': join(root, 'src/auth/index.ts'),
        '@miniextensions/sdk/ui': join(root, 'src/ui/index.ts'),
        '@miniextensions/sdk/forms': join(root, 'src/forms/index.ts'),
        '@miniextensions/sdk/portals': join(root, 'src/portals/index.ts'),
        '@miniextensions/sdk/formulas': join(root, 'src/formulas/index.ts'),
        '@miniextensions/sdk': join(root, 'src/runtime/index.ts'),
    };
    for (const entry of ['main', 'fields'])
        await compiler.build({
            entryPoints: [join(root, `examples/browser/src/${entry}.ts`)],
            alias,
            bundle: true,
            platform: 'node',
            format: 'esm',
            outfile: join(directory, `${entry}.mjs`),
            logLevel: 'silent',
        });
    await compiler.build({
        stdin: {
            contents:
                "export {createFormFieldBindings} from './src/forms/index.ts'; export {createMiniExtensionsClient} from './src/runtime/index.ts';",
            resolveDir: root,
        },
        alias,
        bundle: true,
        platform: 'node',
        format: 'esm',
        outfile: join(directory, 'owner.mjs'),
        logLevel: 'silent',
    });
});
after(async () => {
    if (!compiler.canCleanup())
        throw new Error('Compiler did not close; output directory retained.');
    await rm(directory, { recursive: true, force: true });
});
const example = (name: string) =>
    import(
        `${pathToFileURL(join(directory, `${name}.mjs`)).href}?case=${++revision}`
    );
const waitFor = async (predicate: () => boolean) => {
    for (let turn = 0; turn < 100; turn++) {
        if (predicate()) return;
        await new Promise<void>((done) => setImmediate(done));
    }
    assert.fail('The actual Number starter did not reach the expected state.');
};
const environment = (test: TestContext, fetch?: typeof globalThis.fetch) => {
    const window = new Window({
        url: 'https://app.example.test',
        settings: {
            disableCSSFileLoading: true,
            disableJavaScriptFileLoading: true,
        },
    });
    const globals = {
        document: window.document,
        location: window.location,
        HTMLElement: window.HTMLElement,
        HTMLInputElement: window.HTMLInputElement,
        HTMLSelectElement: window.HTMLSelectElement,
        HTMLButtonElement: window.HTMLButtonElement,
        HTMLTextAreaElement: window.HTMLTextAreaElement,
        ...(fetch === undefined ? {} : { fetch }),
    };
    const previous = Object.keys(globals).map(
        (key) =>
            [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
    );
    Object.assign(globalThis, globals);
    test.after(async () => {
        for (const [key, descriptor] of previous)
            if (descriptor === undefined)
                Reflect.deleteProperty(globalThis, key);
            else Object.defineProperty(globalThis, key, descriptor);
        await window.happyDOM.close();
    });
    return window;
};
type Mask = 'obscurePassword' | 'maskPasswordOnLoginScreen' | 'none';
const numberForm = (
    mask: Mask,
    readOnly = false,
    native: AirtableValue = 1234,
    precision = 0
) => {
    const form = loadedForm();
    const previous = form.payload.fieldIdsToSchemas.fld_title;
    assert.ok(previous);
    // The observed synthetic Number payload includes obscurePassword even though
    // its generated Number config union does not declare that property.
    const schema = {
        fieldType: AirtableFieldType.NUMBER,
        airtableField: {
            ...previous.airtableField,
            config: {
                type: AirtableFieldType.NUMBER,
                options: { precision },
            },
        },
        miniExtConfig: {
            obscurePassword: mask === 'obscurePassword',
            maskPasswordOnLoginScreen: mask === 'maskPasswordOnLoginScreen',
            readOnly,
        },
    } as unknown as RuntimeFieldSchema;
    form.payload.fieldIdsInForm = ['fld_title'];
    form.payload.fieldIdsToSchemas = { fld_title: schema };
    form.payload.fieldNamesToSchemas = { Title: schema };
    form.payload.publicFields.state.tableId = 'table_number_synthetic';
    form.payload.formRecord = {
        type: 'edit',
        recordId: 'record_number_synthetic',
        tableId: 'table_number_synthetic',
        data: { fld_title: native },
    };
    form.payload.formFieldIdsWithUnsavedChanges = [];
    form.payload.urlPrefilledFieldIds = [];
    return { form, schema };
};
const inputIn = (
    window: Window,
    node = window.document,
    fieldId = 'fld_title'
) => {
    const input = node.querySelector(`[data-field-id="${fieldId}"]`);
    assert.ok(input instanceof window.HTMLInputElement);
    return input;
};
const edit = (
    window: Window,
    input: InstanceType<Window['HTMLInputElement']>,
    value: string
) => {
    input.value = value;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
};
const mountMain = async (
    test: TestContext,
    form: FormLoadedResult,
    fieldId = 'fld_title',
    acceptEditSave = false
) => {
    const saves: SaveFormInput[] = [];
    const routes: string[] = [];
    const window = environment(test, async (resource, init) => {
        const url = new URL(String(resource));
        assert.equal(url.origin, 'https://sdk.example.test');
        const route = url.searchParams.get('route');
        if (route) routes.push(route);
        if (route === 'fetchExtensionForEndUser')
            return new Response(JSON.stringify(form));
        if (route === 'saveForm') {
            const save = JSON.parse(String(init?.body)) as SaveFormInput;
            saves.push(save);
            if (acceptEditSave) {
                const record = save.formRecord;
                assert.equal(record.type, 'edit');
                return Response.json({
                    type: 'saved',
                    tableId: record.tableId,
                    context: { type: 'direct-url' },
                    loggedInUserRecord: null,
                    record: { id: record.recordId, fields: record.data },
                });
            }
            return new Response(
                JSON.stringify({
                    type: 'error',
                    formValidationErrors: [],
                    formErrors: {},
                })
            );
        }
        throw new Error('Unexpected synthetic Number request.');
    });
    window.document.write(
        (
            await readFile(join(root, 'examples/browser/index.html'), 'utf8')
        ).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    );
    await example('main');
    const origin = window.document.getElementById('api-origin');
    const share = window.document.getElementById('share-id');
    const connection = window.document.getElementById('connection-form');
    assert.ok(origin instanceof window.HTMLInputElement);
    assert.ok(share instanceof window.HTMLInputElement);
    assert.ok(connection);
    origin.value = 'https://sdk.example.test';
    share.value = 'share_number_synthetic';
    connection.dispatchEvent(
        new window.Event('submit', { bubbles: true, cancelable: true })
    );
    await waitFor(
        () =>
            window.document.querySelector(`[data-field-id="${fieldId}"]`) !==
                null &&
            window.document
                .getElementById('screen')
                ?.getAttribute('aria-busy') === 'false'
    );
    return {
        window,
        saves,
        routes,
        input: inputIn(window, window.document, fieldId),
    };
};
const mountFallback = async (
    test: TestContext,
    mask: Mask,
    readOnly = false,
    extraMask: Record<string, unknown> = {}
) => {
    const window = environment(test);
    const { schema } = numberForm(mask);
    schema.miniExtConfig = {
        ...schema.miniExtConfig,
        ...extraMask,
    } as RuntimeFieldSchema['miniExtConfig'];
    const { fieldControl } = await example('fields');
    let changes = 0;
    const control = fieldControl(
        schema.airtableField,
        schema.miniExtConfig,
        1234,
        () => changes++,
        readOnly
    );
    test.after(() => control.destroy());
    window.document.body.append(control.node);
    return {
        window,
        schema,
        control,
        input: inputIn(window),
        changes: () => changes,
    };
};

const mountBinding = async (
    test: TestContext,
    mask: Mask,
    readOnly = false,
    native: AirtableValue = 1234,
    extraMask: Record<string, unknown> = {},
    root?: { precision: number; direct?: boolean }
) => {
    const window = environment(test);
    const { form, schema } = numberForm(
        mask,
        readOnly,
        native,
        root?.precision
    );
    schema.miniExtConfig = {
        ...schema.miniExtConfig,
        ...extraMask,
    } as RuntimeFieldSchema['miniExtConfig'];
    const { createFormFieldBindings, createMiniExtensionsClient } =
        await example('owner');
    const { mountBoundFormField } = await example('fields');
    const saves: SaveFormInput[] = [];
    let finishSave: (() => void) | undefined;
    let heldSave = false;
    const client = createMiniExtensionsClient({
        apiOrigin: 'https://sdk.example.test',
        fetch: async () => {
            throw new Error('No implicit Number transport');
        },
    });
    client.forms.save = async (input: SaveFormInput) => {
        saves.push(input);
        if (heldSave)
            await new Promise<void>((done) => {
                finishSave = done;
            });
        return { type: 'error', formValidationErrors: [], formErrors: {} };
    };
    let scope = { ownerId: 'number_synthetic', revision: 0 };
    let fieldLease = true;
    const owner = createFormFieldBindings({
        client,
        loaded: form,
        saveOptions: formSaveOptions(),
        getScope: () => scope,
        canWriteField: () => fieldLease,
    });
    const owned = owner.field('fld_title');
    // A caller-owned binding can supply a newer accepted presentation schema
    // while retaining its scalar model. The control must not use mount-time policy.
    let presentation = schema;
    let beforeChange: (() => void) | undefined;
    const writes: AirtableValue[] = [];
    const binding = {
        ...owned,
        getSnapshot() {
            const state = owned.getSnapshot();
            if (state.field) state.field.schema = presentation;
            return state;
        },
        subscribe(listener: () => void) {
            return owned.subscribe(listener);
        },
    };
    let changes = 0;
    const control = mountBoundFormField(
        {
            ...binding,
            setValue(value: AirtableValue) {
                writes.push(value);
                return binding.setValue(value);
            },
        },
        schema,
        () => changes++,
        undefined,
        () => beforeChange?.(),
        undefined,
        root !== undefined && root.direct !== false
    );
    window.document.body.append(control.node);
    test.after(() => {
        control.destroy();
        owner.destroy();
    });
    return {
        window,
        owner,
        binding,
        control,
        saves,
        writes,
        input: inputIn(window),
        changes: () => changes,
        beforeChange(callback: () => void) {
            beforeChange = callback;
        },
        setPolicy(mask: Mask) {
            presentation = numberForm(mask, readOnly, native).schema;
            control.write(native);
        },
        setMaskFlag(
            flag: 'obscurePassword' | 'maskPasswordOnLoginScreen',
            value: unknown
        ) {
            presentation = {
                ...presentation,
                miniExtConfig: { ...presentation.miniExtConfig, [flag]: value },
            } as RuntimeFieldSchema;
            control.write(native);
        },
        setFieldLease(allowed: boolean) {
            fieldLease = allowed;
            owner.refresh();
        },
        retire() {
            scope = { ...scope, revision: scope.revision + 1 };
            control.write(native);
        },
        holdSave() {
            heldSave = true;
        },
        finishSave() {
            assert.ok(finishSave);
            finishSave();
        },
    };
};

const commaNumber = {
    numberSeparator: 'period-comma',
    showThousandsSeparator: true,
    allowNegativeNumbers: true,
};

const twoPageNumberForm = (required: boolean): FormLoadedResult => {
    const { form, schema } = numberForm('none', false, 10, 2);
    const amount = {
        ...schema,
        airtableField: {
            ...schema.airtableField,
            id: 'fld_amount',
            name: 'Amount',
        },
        miniExtConfig: {
            ...commaNumber,
            required,
            enableSectionHeader: true,
            headerSectionTitle: 'Validation',
        },
    } as RuntimeFieldSchema;
    const text = (
        id: string,
        name: string,
        config: RuntimeFieldSchema['miniExtConfig']
    ): RuntimeFieldSchema =>
        ({
            fieldType: 'singleLineText',
            airtableField: {
                id,
                name,
                description: null,
                isPrimaryField: false,
                isComputed: false,
                config: { type: 'singleLineText', options: null },
            },
            miniExtConfig: config,
        }) as RuntimeFieldSchema;
    const message = text('fld_message', 'Message', {
        customErrorMessageForFieldValidation:
            'La valeur doit atteindre le seuil avant de continuer.',
        fieldValidationConditionalFields: {
            logicalOperator: 'and',
            conditions: [
                {
                    id: 'numeric-threshold',
                    type: 'singleCondition',
                    setting: {
                        idOrName: { type: 'id', id: 'fld_amount' },
                        fieldType: 'number',
                        type: 'greaterThanOrEqualsTo',
                        value: 10,
                    },
                },
            ],
        },
    });
    const adjacent = text('fld_adjacent', 'Adjacent', {
        enableSectionHeader: true,
        headerSectionTitle: 'Finish',
    });
    const fields = [amount, message, adjacent];
    form.language = 'fr';
    Object.assign(form.payload.publicFields.state, {
        tableId: 'tbl_numeric_validation',
        multiPageFormMode: 'multi-page',
    });
    Object.assign(form.payload, {
        hasParentExtension: false,
        fieldIdsInForm: fields.map((field) => field.airtableField.id),
        fieldIdsToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.id, field])
        ),
        fieldNamesToSchemas: Object.fromEntries(
            fields.map((field) => [field.airtableField.name, field])
        ),
        formRecord: {
            type: 'edit',
            tableId: 'tbl_numeric_validation',
            recordId: 'rec_numeric_validation',
            data: {
                fld_amount: 10,
                fld_message: 'Explication conservée',
                fld_adjacent: 'Initial adjacent',
            },
        },
    });
    return form;
};

for (const [entry, canonical, required] of [
    ['12,50', 12.5, false],
    ['12', 12, false],
    ['12,50', 12.5, true],
] as const) {
    const scenario = required
        ? 'after a required Amount clear'
        : 'from a fresh root Edit';
    it(`reaches Finish ${scenario} with ${entry} and saves numeric ${canonical} once`, async (test) => {
        const h = await mountMain(
            test,
            twoPageNumberForm(required),
            'fld_amount',
            true
        );
        const form = h.input.closest('form');
        assert.ok(form);
        const visible = (node: { closest(selectors: string): unknown }) =>
            !node.closest('[hidden],[inert]');
        const button = (label: string) => {
            const action = [...form.querySelectorAll('button')].find(
                (candidate) =>
                    candidate.textContent.trim() === label && visible(candidate)
            );
            assert.ok(action);
            return action;
        };
        const enter = (input: typeof h.input, value: string) => {
            input.focus();
            edit(h.window, input, value);
            input.blur();
        };
        const adjacent = inputIn(h.window, h.window.document, 'fld_adjacent');
        const message = inputIn(h.window, h.window.document, 'fld_message');
        button('Next').click();
        await waitFor(() => visible(adjacent));
        enter(adjacent, 'Brouillon adjacent');
        button('Back').click();
        await waitFor(() => visible(h.input));
        enter(h.input, '0');
        button('Next').click();
        assert.equal(visible(h.input), true);
        assert.equal(visible(adjacent), false);
        enter(h.input, '12.50');
        assert.equal(h.input.getAttribute('aria-invalid'), 'true');
        button('Next').click();
        assert.equal(visible(adjacent), false);
        const requiredAlert = () =>
            form.querySelector('[aria-label="Form pages"] [role="alert"]');
        if (required) {
            assert.ok(requiredAlert()?.closest('[hidden]'));
            enter(h.input, '');
            const next = button('Next');
            next.focus();
            next.click();
            const alert = requiredAlert();
            assert.ok(alert && visible(alert));
            assert.equal(
                alert.querySelector('h3')?.textContent,
                'Veuillez corriger les champs suivants:'
            );
            const links = [...alert.querySelectorAll('li a[href]')];
            assert.deepEqual(
                links.map((link) => link.textContent),
                ['Amount']
            );
            const [link] = links;
            assert.ok(link);
            assert.equal(link.getAttribute('href'), '#');
            assert.equal(
                link.closest('li')?.textContent,
                'Amount (Le champ est obligatoire)'
            );
            const url = h.window.location.href;
            const click = new h.window.MouseEvent('click', {
                bubbles: true,
                cancelable: true,
            });
            link.dispatchEvent(click);
            assert.ok(click.defaultPrevented);
            assert.ok(h.window.document.activeElement === h.input);
            assert.equal(h.input.value, '');
            assert.equal(h.input.getAttribute('aria-invalid'), 'false');
            assert.equal(h.window.location.href, url);
            assert.equal(visible(adjacent), false);
            assert.deepEqual(h.routes, ['fetchExtensionForEndUser']);
            assert.equal(h.saves.length, 0);
        }
        enter(h.input, entry);
        assert.equal(h.input.getAttribute('aria-invalid'), 'false');
        if (required) assert.ok(requiredAlert()?.closest('[hidden]'));
        assert.equal(h.input.value, entry === '12' ? '12,00' : entry);
        button('Next').click();
        await waitFor(() => visible(adjacent));
        assert.equal(adjacent.value, 'Brouillon adjacent');
        assert.equal(message.value, 'Explication conservée');
        assert.deepEqual(h.routes, ['fetchExtensionForEndUser']);
        assert.equal(h.saves.length, 0);
        button('Save').click();
        await waitFor(
            () =>
                h.window.document.getElementById('status')?.textContent ===
                'Saved record rec_numeric_validation.'
        );
        assert.equal(h.saves.length, 1);
        assert.deepEqual(h.routes, ['fetchExtensionForEndUser', 'saveForm']);
        assert.deepEqual(h.saves[0]?.formRecord, {
            type: 'edit',
            tableId: 'tbl_numeric_validation',
            recordId: 'rec_numeric_validation',
            data: {
                fld_amount: canonical,
                fld_message: 'Explication conservée',
                fld_adjacent: 'Brouillon adjacent',
            },
        });
        assert.deepEqual(h.saves[0]?.formFieldIdsWithUnsavedChanges, [
            'fld_adjacent',
            'fld_amount',
        ]);
    });
}

it('retires configured Number Review on an invalid edit and requires an input event to repair it', async (test) => {
    const { form, schema } = numberForm('none', false, 7, 2);
    schema.miniExtConfig = {
        ...schema.miniExtConfig,
        ...commaNumber,
    } as RuntimeFieldSchema['miniExtConfig'];
    form.language = 'fr';
    form.payload.hasParentExtension = false;
    form.payload.publicFields.state.promptUserBeforeSubmission = true;
    const h = await mountMain(test, form, 'fld_title', true);
    const card = h.input.closest('form');
    assert.ok(card);
    const { document } = h.window;
    const submit = () =>
        card.dispatchEvent(
            new h.window.Event('submit', { bubbles: true, cancelable: true })
        );
    const openReview = async () => {
        submit();
        await waitFor(() => document.querySelector('dialog') !== null);
        const dialog = document.querySelector('dialog');
        const confirm = [...(dialog?.querySelectorAll('button') ?? [])].find(
            (button) => button.textContent === 'Confirm'
        );
        assert.ok(dialog && confirm);
        return { dialog, confirm };
    };

    assert.equal(h.input.value, '7,00');
    const stale = await openReview();
    assert.ok(h.input.closest('[inert]'));
    edit(h.window, h.input, '-');
    assert.equal(stale.dialog.isConnected, false);
    assert.equal(h.input.value, '-');
    assert.equal(h.input.getAttribute('aria-invalid'), 'true');
    stale.confirm.click();
    await waitFor(() => h.input.closest('[inert]') === null);
    assert.deepEqual(h.routes, ['fetchExtensionForEndUser']);

    h.input.value = '7,00';
    submit();
    await waitFor(() => h.input.closest('[inert]') === null);
    assert.equal(document.querySelector('dialog'), null);
    assert.equal(h.input.getAttribute('aria-invalid'), 'true');
    assert.deepEqual(h.routes, ['fetchExtensionForEndUser']);
    assert.equal(h.saves.length, 0);

    edit(h.window, h.input, '7,00');
    assert.equal(h.input.getAttribute('aria-invalid'), 'false');
    const repaired = await openReview();
    assert.deepEqual(h.routes, ['fetchExtensionForEndUser']);
    repaired.confirm.click();
    await waitFor(
        () =>
            document.getElementById('status')?.textContent ===
            'Saved record record_number_synthetic.'
    );
    assert.deepEqual(h.routes, ['fetchExtensionForEndUser', 'saveForm']);
    assert.equal(h.saves.length, 1);
    assert.equal(h.saves[0].formRecord.data.fld_title, 7);
    assert.deepEqual(h.saves[0].formFieldIdsWithUnsavedChanges, ['fld_title']);
});

it('records one configured Number write on same-value repair and refuses writes while inert', async (test) => {
    const h = await mountBinding(test, 'none', false, 7, commaNumber, {
        precision: 2,
    });
    const wrapper = h.window.document.createElement('div');
    h.control.node.replaceWith(wrapper);
    wrapper.append(h.control.node);
    wrapper.inert = true;
    edit(h.window, h.input, '8,25');
    assert.deepEqual(h.writes, []);
    assert.equal(h.binding.getSnapshot().value, 7);
    assert.equal(h.input.value, '7,00');

    edit(h.window, h.input, '-');
    assert.equal(h.input.value, '-');
    assert.equal(h.input.getAttribute('aria-invalid'), 'true');
    assert.deepEqual(h.writes, []);
    assert.equal(h.binding.getSnapshot().dirty, false);
    wrapper.inert = false;

    h.input.value = '7,00';
    assert.throws(() => h.control.read(), /valid finite number/);
    assert.deepEqual(h.writes, []);
    edit(h.window, h.input, '7,00');
    edit(h.window, h.input, '7,00');
    assert.equal(h.control.read(), 7);
    assert.equal(h.binding.getSnapshot().dirty, true);
    assert.deepEqual(h.writes, [7]);
    assert.equal(h.changes(), 1);
    assert.deepEqual(h.saves, []);
});

it('keeps native grouping at rest and preserves raw Number text and caret through an accepted echo', async (test) => {
    const h = await mountBinding(test, 'none', false, 1234.5, commaNumber, {
        precision: 2,
    });
    assert.equal(h.input.value, '1.234,50');
    h.input.focus();
    assert.equal(h.input.value, '1234,50');
    assert.deepEqual(h.writes, []);
    h.input.value = '001234,567';
    h.input.setSelectionRange(4, 4);
    h.input.dispatchEvent(new h.window.Event('input', { bubbles: true }));
    assert.deepEqual(h.writes, [1234.57]);
    h.control.write(1234.57);
    assert.equal(h.input.value, '001234,567');
    assert.equal(h.input.selectionStart, 4);
    assert.equal(h.control.read(), 1234.57);
    h.input.blur();
    h.input.dispatchEvent(new h.window.Event('change', { bubbles: true }));
    assert.equal(h.input.value, '1.234,57');
    assert.deepEqual(h.writes, [1234.57]);
    assert.equal(h.changes(), 1);
    assert.deepEqual(h.saves, []);
});

it('rejects whole invalid Number input, clears its blocker on repair and writes optional null once', async (test) => {
    const h = await mountBinding(test, 'none', false, 10, commaNumber, {
        precision: 2,
    });
    h.input.focus();
    for (const value of [
        '-',
        '12.50',
        '1.234,50',
        '12,50 extra',
        '9'.repeat(400),
    ]) {
        edit(h.window, h.input, value);
        assert.equal(h.input.value, value);
        assert.equal(h.control.invalidInput?.(), h.input);
        assert.throws(() => h.control.read(), /valid finite number/);
        assert.equal(h.binding.getSnapshot().value, 10);
        assert.equal(h.binding.getSnapshot().dirty, false);
    }
    assert.deepEqual(h.writes, []);
    edit(h.window, h.input, '12,50');
    assert.equal(h.control.invalidInput?.(), null);
    assert.equal(h.input.getAttribute('aria-invalid'), 'false');
    assert.equal(h.control.read(), 12.5);
    edit(h.window, h.input, '');
    assert.equal(h.control.read(), null);
    h.input.blur();
    h.input.dispatchEvent(new h.window.Event('change', { bubbles: true }));
    assert.deepEqual(h.writes, [12.5, null]);
    assert.deepEqual(h.saves, []);
});

it('enforces negative Number policy and binds a required clear as null', async (test) => {
    const h = await mountBinding(
        test,
        'none',
        false,
        10,
        { ...commaNumber, allowNegativeNumbers: false, required: true },
        { precision: 2 }
    );
    edit(h.window, h.input, '-1,25');
    assert.equal(h.control.invalidInput?.(), h.input);
    assert.equal(h.binding.getSnapshot().value, 10);
    assert.deepEqual(h.writes, []);
    edit(h.window, h.input, '');
    assert.ok(
        h.control.invalidInput?.() === null,
        'A clear must not report invalid syntax.'
    );
    assert.equal(h.control.read(), null);
    assert.deepEqual(h.writes, [null]);
    edit(h.window, h.input, '12');
    assert.equal(h.control.invalidInput?.(), null);
    assert.equal(h.control.read(), 12);
    assert.deepEqual(h.writes, [null, 12]);
});

it('rejects a stale root Number edit after replacement, permission loss, masking or retirement', async (test) => {
    const h = await mountBinding(test, 'none', false, 10, commaNumber, {
        precision: 2,
    });
    h.beforeChange(() =>
        assert.deepEqual(h.binding.setValue(44), { accepted: true })
    );
    edit(h.window, h.input, '12,5');
    assert.equal(h.input.value, '44,00');
    assert.deepEqual(h.writes, []);
    h.setFieldLease(false);
    edit(h.window, h.input, '13,5');
    h.setFieldLease(true);
    h.setPolicy('obscurePassword');
    edit(h.window, h.input, '14,5');
    assert.equal(h.input.disabled, true);
    h.retire();
    edit(h.window, h.input, '15,5');
    assert.deepEqual(h.writes, []);
    assert.equal(h.changes(), 0);
    assert.deepEqual(h.saves, []);
});

it('leaves read-only root Number on the previous scalar path', async (test) => {
    const h = await mountBinding(test, 'none', true, 1234.5, commaNumber, {
        precision: 2,
    });
    assert.equal(h.input.value, '1234.5');
    assert.equal(h.input.disabled, true);
    edit(h.window, h.input, '12,50');
    assert.equal(h.binding.getSnapshot().value, 1234.5);
    assert.equal(h.binding.getSnapshot().dirty, false);
    assert.deepEqual(h.writes, []);
});

it('leaves writable non-root Number on the previous scalar grammar', async (test) => {
    const h = await mountBinding(test, 'none', false, 10, commaNumber, {
        precision: 2,
        direct: false,
    });
    edit(h.window, h.input, '12,50');
    assert.equal(h.binding.getSnapshot().value, 10);
    assert.equal(h.control.invalidInput?.(), h.input);
    edit(h.window, h.input, '12.5');
    assert.equal(h.binding.getSnapshot().value, 12.5);
    assert.equal(h.control.invalidInput?.(), null);
});

describe(
    'actual browser starter Number input masking',
    { concurrency: false },
    () => {
        // Equivalent to Abdennour's f356c118 eight failures/four controls. All data
        // and Save responses are synthetic; this does not claim persistence proof.
        for (const mask of [
            'obscurePassword',
            'maskPasswordOnLoginScreen',
            'none',
        ] as const)
            for (const path of ['bound', 'fallback'] as const)
                for (const readOnly of [false, true])
                    it(`${mask} ${path} ${readOnly ? 'readonly' : 'editable'} preserves native Number behavior`, async (test) => {
                        if (path === 'bound') {
                            const h = await mountMain(
                                test,
                                numberForm(mask, readOnly).form
                            );
                            assert.equal(
                                h.input.type,
                                mask === 'none' ? 'text' : 'password'
                            );
                            assert.equal(h.input.value, '1234');
                            assert.equal(h.input.disabled, readOnly);
                            if (readOnly) {
                                h.input.dispatchEvent(
                                    new h.window.Event('input', {
                                        bubbles: true,
                                    })
                                );
                                assert.equal(h.input.value, '1234');
                                assert.equal(h.saves.length, 0);
                                return;
                            }
                            edit(h.window, h.input, '5678');
                            const card = h.input.closest('form');
                            assert.ok(card);
                            card.dispatchEvent(
                                new h.window.Event('submit', {
                                    bubbles: true,
                                    cancelable: true,
                                })
                            );
                            await waitFor(
                                () =>
                                    h.saves.length === 1 &&
                                    h.window.document
                                        .getElementById('screen')
                                        ?.getAttribute('aria-busy') === 'false'
                            );
                            assert.equal(
                                h.saves[0].formRecord.data.fld_title,
                                5678
                            );
                            assert.deepEqual(
                                h.saves[0].formFieldIdsWithUnsavedChanges,
                                ['fld_title']
                            );
                            assert.equal(h.saves.length, 1);
                        } else {
                            const h = await mountFallback(test, mask, readOnly);
                            assert.equal(
                                h.input.type,
                                mask === 'none' ? 'number' : 'password'
                            );
                            assert.equal(h.input.disabled, readOnly);
                            assert.equal(h.control.editable, !readOnly);
                            assert.equal(h.control.read(), 1234);
                            if (!readOnly) {
                                edit(h.window, h.input, '5678');
                                assert.equal(h.control.read(), 5678);
                                assert.equal(h.changes(), 1);
                            }
                            h.control.write(2468);
                            assert.equal(h.control.read(), 2468);
                            if (readOnly) assert.equal(h.changes(), 0);
                        }
                    });
    }
);

describe(
    'Number masking stays isolated from other numeric starter controls',
    { concurrency: false },
    () => {
        const otherNumericFields = [
            {
                type: AirtableFieldType.CURRENCY,
                options: { precision: 2, symbol: '' },
            },
            {
                type: AirtableFieldType.PERCENT,
                options: { precision: 2 },
            },
            {
                type: AirtableFieldType.DURATION,
                options: { durationFormat: 'h:mm:ss' },
            },
            {
                type: AirtableFieldType.RATING,
                options: { max: 5, icon: 'star', color: 'yellowBright' },
            },
        ];
        const numericForm = (physical: (typeof otherNumericFields)[number]) => {
            const { form, schema: numberSchema } = numberForm('none', false, 3);
            const schema = {
                ...numberSchema,
                fieldType: physical.type,
                airtableField: {
                    ...numberSchema.airtableField,
                    config: physical,
                },
                miniExtConfig: {
                    obscurePassword: true,
                    maskPasswordOnLoginScreen: true,
                },
            } as unknown as RuntimeFieldSchema;
            form.payload.fieldIdsToSchemas = { fld_title: schema };
            form.payload.fieldNamesToSchemas = { Title: schema };
            return { form, schema };
        };

        for (const physical of otherNumericFields) {
            it(`keeps fallback ${physical.type} ordinary with both Number mask flags`, async (test) => {
                const window = environment(test);
                const { schema } = numericForm(physical);
                const { fieldControl } = await example('fields');
                let changes = 0;
                const control = fieldControl(
                    schema.airtableField,
                    schema.miniExtConfig,
                    3,
                    () => changes++
                );
                test.after(() => control.destroy());
                window.document.body.append(control.node);
                const input = inputIn(window);
                assert.equal(input.type, 'number');
                assert.equal(input.inputMode, '');
                assert.equal(input.value, '3');
                assert.equal(control.read(), 3);
                edit(window, input, '4');
                assert.equal(control.read(), 4);
                assert.equal(changes, 1);
                control.write(0);
                assert.equal(input.type, 'number');
                assert.equal(control.read(), 0);
                control.write(null);
                assert.equal(control.read(), null);
            });

            if (physical.type === AirtableFieldType.DURATION) continue;
            it(`keeps bound ${physical.type} ordinary with both Number mask flags`, async (test) => {
                const window = environment(test);
                const { form, schema } = numericForm(physical);
                const { createFormFieldBindings, createMiniExtensionsClient } =
                    await example('owner');
                const { mountBoundFormField } = await example('fields');
                let requests = 0;
                const client = createMiniExtensionsClient({
                    apiOrigin: 'https://sdk.example.test',
                    fetch: async () => {
                        requests++;
                        throw new Error('No implicit non-Number transport');
                    },
                });
                const owner = createFormFieldBindings({
                    client,
                    loaded: form,
                    saveOptions: formSaveOptions(),
                    getScope: () => ({
                        ownerId: 'numeric_isolation_synthetic',
                        revision: 0,
                    }),
                });
                const binding = owner.field('fld_title');
                let changes = 0;
                const control = mountBoundFormField(
                    binding,
                    schema,
                    () => changes++
                );
                test.after(() => {
                    control.destroy();
                    owner.destroy();
                });
                window.document.body.append(control.node);
                const input = inputIn(window);
                assert.equal(binding.getSnapshot().scalar?.kind, 'number');
                assert.equal(binding.getSnapshot().canEdit, true);
                assert.equal(input.type, 'text');
                assert.equal(input.inputMode, 'decimal');
                assert.equal(input.value, '3');
                edit(window, input, '4');
                assert.equal(binding.getSnapshot().value, 4);
                assert.equal(control.read(), 4);
                assert.equal(changes, 1);
                binding.setValue(0);
                assert.equal(input.value, '0');
                assert.equal(input.type, 'text');
                assert.equal(requests, 0);
            });
        }
    }
);

describe(
    'masked Number native values, policies and owner admission',
    { concurrency: false },
    () => {
        for (const mask of [
            'obscurePassword',
            'maskPasswordOnLoginScreen',
        ] as const) {
            it(`${mask} keeps bound zero/null and native numeric Save types`, async (test) => {
                const h = await mountMain(
                    test,
                    numberForm(mask, false, 0).form
                );
                assert.equal(h.input.type, 'password');
                assert.equal(h.input.value, '0');
                edit(h.window, h.input, '5678');
                edit(h.window, h.input, '0');
                const form = h.input.closest('form');
                assert.ok(form);
                form.dispatchEvent(
                    new h.window.Event('submit', {
                        bubbles: true,
                        cancelable: true,
                    })
                );
                await waitFor(
                    () =>
                        h.saves.length === 1 &&
                        h.window.document
                            .getElementById('screen')
                            ?.getAttribute('aria-busy') === 'false'
                );
                assert.equal(h.saves[0].formRecord.data.fld_title, 0);
                edit(h.window, h.input, '');
                form.dispatchEvent(
                    new h.window.Event('submit', {
                        bubbles: true,
                        cancelable: true,
                    })
                );
                await waitFor(
                    () =>
                        h.saves.length === 2 &&
                        h.window.document
                            .getElementById('screen')
                            ?.getAttribute('aria-busy') === 'false'
                );
                assert.equal(h.saves[1].formRecord.data.fld_title, null);
                assert.deepEqual(h.saves[1].formFieldIdsWithUnsavedChanges, [
                    'fld_title',
                ]);
            });

            it(`${mask} fallback keeps finite decimal/exponent numbers and refuses invalid drafts`, async (test) => {
                const h = await mountFallback(test, mask);
                for (const [draft, native] of [
                    ['0', 0],
                    ['-0', -0],
                    ['-.5', -0.5],
                    ['1.25', 1.25],
                    ['-12.5e+2', -1250],
                    ['1E-3', 0.001],
                ] as const) {
                    edit(h.window, h.input, draft);
                    assert.equal(h.control.read(), native);
                }
                for (const draft of [
                    ' ',
                    '\t',
                    '0x10',
                    'Infinity',
                    'NaN',
                    '+1',
                    '1.',
                    '1e',
                    '-',
                    '.',
                    '12junk',
                    '1e9999',
                ]) {
                    edit(h.window, h.input, draft);
                    assert.throws(
                        () => h.control.read(),
                        /must be a (valid )?number/
                    );
                    assert.equal(
                        h.input.value,
                        draft,
                        'Invalid password drafts must not be silently discarded.'
                    );
                }
                h.control.write(0);
                assert.equal(h.input.value, '0');
                assert.equal(h.control.read(), 0);
                h.control.write(null);
                assert.equal(h.input.value, '');
                assert.equal(h.control.read(), null);
                edit(h.window, h.input, '5678');
                assert.equal(h.control.read(), 5678);
            });
        }

        it('bound invalid drafts retain native data, block Save and recover without coercion', async (test) => {
            const h = await mountBinding(test, 'obscurePassword');
            for (const draft of [' ', '0x10', 'Infinity', '1e', '12junk']) {
                edit(h.window, h.input, draft);
                assert.equal(h.input.type, 'password');
                assert.equal(h.input.value, draft);
                assert.equal(h.input.getAttribute('aria-invalid'), 'true');
                assert.equal(h.binding.getSnapshot().value, 1234);
                assert.throws(() => h.control.read(), /valid value/);
                assert.equal(h.saves.length, 0);
            }
            edit(h.window, h.input, '0');
            assert.equal(h.control.read(), 0);
            assert.equal(h.input.getAttribute('aria-invalid'), 'false');
            edit(h.window, h.input, '');
            assert.equal(h.control.read(), null);
            assert.equal(h.binding.getSnapshot().dirty, true);
        });

        it('actual starter refuses an invalid masked draft before Save and then saves its numeric recovery', async (test) => {
            const h = await mountMain(
                test,
                numberForm('maskPasswordOnLoginScreen').form
            );
            const form = h.input.closest('form');
            assert.ok(form);
            edit(h.window, h.input, '1e');
            form.dispatchEvent(
                new h.window.Event('submit', {
                    bubbles: true,
                    cancelable: true,
                })
            );
            for (let turn = 0; turn < 5; turn++)
                await new Promise<void>((done) => setImmediate(done));
            assert.equal(h.saves.length, 0);
            assert.equal(h.input.value, '1e');
            assert.equal(h.input.getAttribute('aria-invalid'), 'true');
            edit(h.window, h.input, '5678');
            form.dispatchEvent(
                new h.window.Event('submit', {
                    bubbles: true,
                    cancelable: true,
                })
            );
            await waitFor(
                () =>
                    h.saves.length === 1 &&
                    h.window.document
                        .getElementById('screen')
                        ?.getAttribute('aria-busy') === 'false'
            );
            assert.equal(h.saves[0].formRecord.data.fld_title, 5678);
            assert.deepEqual(h.saves[0].formFieldIdsWithUnsavedChanges, [
                'fld_title',
            ]);
        });

        it('bound current policy transitions preserve native data and an invalid scalar draft', async (test) => {
            const h = await mountBinding(test, 'none');
            edit(h.window, h.input, '1e');
            for (const mask of [
                'obscurePassword',
                'maskPasswordOnLoginScreen',
                'none',
            ] as const) {
                h.setPolicy(mask);
                assert.equal(
                    h.input.type,
                    mask === 'none' ? 'text' : 'password'
                );
                assert.equal(h.input.value, '1e');
                assert.equal(h.binding.getSnapshot().value, 1234);
                assert.equal(h.binding.getSnapshot().dirty, false);
            }
            edit(h.window, h.input, '5678');
            h.setPolicy('obscurePassword');
            assert.equal(h.control.read(), 5678);
            assert.equal(h.input.value, '5678');
            assert.equal(h.changes(), 1);
        });

        it('fallback current mask policy refreshes on reads/writes without sanitizing denied drafts', async (test) => {
            const h = await mountFallback(test, 'none');
            const config = h.schema.miniExtConfig as unknown as Record<
                string,
                unknown
            >;
            config.obscurePassword = true;
            assert.equal(h.control.read(), 1234);
            assert.equal(h.input.type, 'password');
            edit(h.window, h.input, '1e');
            config.obscurePassword = false;
            assert.throws(() => h.control.read(), /must be a number/);
            assert.equal(h.input.value, '1e');
            h.control.write(0);
            assert.equal(h.input.type, 'number');
            assert.equal(h.control.read(), 0);
            config.maskPasswordOnLoginScreen = true;
            h.control.write(null);
            assert.equal(h.input.type, 'password');
            assert.equal(h.control.read(), null);
            config.maskPasswordOnLoginScreen = false;
            h.control.write(2468);
            assert.equal(h.input.type, 'number');
            assert.equal(h.control.read(), 2468);
        });

        for (const reason of [
            'readonly',
            'hidden',
            'pending',
            'retired',
            'destroyed',
        ] as const)
            it(`bound masking preserves ${reason} write admission`, async (test) => {
                const h = await mountBinding(
                    test,
                    'maskPasswordOnLoginScreen',
                    reason === 'readonly'
                );
                let pending: Promise<unknown> | undefined;
                if (reason === 'hidden') h.setFieldLease(false);
                if (reason === 'pending') {
                    edit(h.window, h.input, '2468');
                    h.holdSave();
                    pending = h.owner.save();
                    await waitFor(() => h.binding.getSnapshot().pending);
                }
                if (reason === 'retired') h.retire();
                if (reason === 'destroyed') h.control.destroy();
                const before = h.binding.getSnapshot();
                const changes = h.changes();
                edit(h.window, h.input, '5678');
                assert.equal(h.changes(), changes);
                assert.equal(h.binding.getSnapshot().value, before.value);
                if (reason === 'hidden')
                    assert.equal(h.control.node.hidden, true);
                if (reason === 'retired')
                    assert.equal(h.binding.getSnapshot().retired, true);
                if (reason !== 'destroyed')
                    assert.equal(h.input.disabled, true);
                if (reason === 'pending') {
                    assert.equal(h.saves.length, 1);
                    assert.equal(h.saves[0].formRecord.data.fld_title, 2468);
                    h.finishSave();
                    await pending;
                } else assert.equal(h.saves.length, 0);
            });

        it('fallback destroy prevents notifications and programmatic writes', async (test) => {
            const h = await mountFallback(test, 'obscurePassword');
            h.control.destroy();
            h.control.destroy();
            edit(h.window, h.input, '5678');
            h.control.write(2468);
            assert.equal(h.input.value, '5678');
            assert.equal(h.changes(), 0);
        });
        it('a superseded bound control cannot change the accepted replacement draft', async (test) => {
            const h = await mountBinding(test, 'obscurePassword');
            edit(h.window, h.input, '2468');
            const next = numberForm('maskPasswordOnLoginScreen').form;
            assert.equal(
                await h.owner.reload({ dirty: 'keep', read: async () => next }),
                true
            );
            assert.equal(h.binding.getSnapshot().retired, true);
            const replacement = h.owner.field('fld_title');
            const { mountBoundFormField } = await example('fields');
            let changes = 0;
            const control = mountBoundFormField(
                replacement,
                next.payload.fieldIdsToSchemas.fld_title,
                () => changes++
            );
            test.after(() => control.destroy());
            h.window.document.body.append(control.node);
            const input = control.node.querySelector('input');
            assert.ok(input instanceof h.window.HTMLInputElement);
            assert.equal(input.type, 'password');
            assert.equal(input.value, '2468');
            const oldChanges = h.changes();
            edit(h.window, h.input, '5678');
            assert.equal(h.changes(), oldChanges);
            assert.equal(replacement.getSnapshot().value, 2468);
            edit(h.window, input, '0');
            assert.equal(replacement.getSnapshot().value, 0);
            assert.equal(changes, 1);
            assert.equal(h.saves.length, 0);
        });
        for (const flag of [
            'obscurePassword',
            'maskPasswordOnLoginScreen',
        ] as const)
            for (const value of ['true', null])
                for (const path of ['bound', 'fallback'] as const)
                    it(`${flag}=${JSON.stringify(value)} ${path} conceals an admitted malformed mask without changing native data`, async (test) => {
                        const h =
                            path === 'bound'
                                ? await mountBinding(
                                      test,
                                      'none',
                                      false,
                                      1234,
                                      { [flag]: value }
                                  )
                                : await mountFallback(test, 'none', false, {
                                      [flag]: value,
                                  });
                        assert.equal(h.input.type, 'password');
                        assert.equal(h.input.value, '1234');
                        assert.equal(h.control.read(), 1234);
                        assert.equal(h.input.disabled, false);
                        edit(h.window, h.input, '5678');
                        assert.equal(h.control.read(), 5678);
                    });

        it('bound unknown mask policy transitions conceal values while false and undefined retain ordinary numeric input', async (test) => {
            const h = await mountBinding(test, 'none');
            edit(h.window, h.input, '1e');
            for (const flag of [
                'obscurePassword',
                'maskPasswordOnLoginScreen',
            ] as const) {
                for (const value of ['false', 0, {}, [], null]) {
                    h.setMaskFlag(flag, value);
                    assert.equal(h.input.type, 'password');
                    assert.equal(h.input.value, '1e');
                    assert.equal(h.binding.getSnapshot().value, 1234);
                }
                for (const value of [false, undefined]) {
                    h.setMaskFlag(flag, value);
                    assert.equal(h.input.type, 'text');
                    assert.equal(h.input.value, '1e');
                    assert.equal(h.binding.getSnapshot().value, 1234);
                }
            }
            assert.equal(h.changes(), 0);
            assert.equal(h.saves.length, 0);
        });

        it('fallback unknown mask transitions conceal finite native values without broadening read or readonly behavior', async (test) => {
            const h = await mountFallback(test, 'none', true);
            const config = h.schema.miniExtConfig as unknown as Record<
                string,
                unknown
            >;
            for (const flag of [
                'obscurePassword',
                'maskPasswordOnLoginScreen',
            ] as const) {
                for (const value of ['false', 0, {}, [], null]) {
                    config[flag] = value;
                    assert.equal(h.control.read(), 1234);
                    assert.equal(h.input.type, 'password');
                    assert.equal(h.input.disabled, true);
                }
                for (const value of [false, undefined]) {
                    config[flag] = value;
                    assert.equal(h.control.read(), 1234);
                    assert.equal(h.input.type, 'number');
                    assert.equal(h.input.disabled, true);
                }
            }
            assert.equal(h.changes(), 0);
        });
    }
);
