import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, it, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';
import type {
    FormFieldBinding,
    FormFieldBindings,
} from '../src/forms/index.js';
import {
    AirtableFieldType,
    type AirtableValue,
    type MiniExtensionsClient,
    type RuntimeFieldSchema,
    type SaveFormInput,
} from '../src/runtime/index.js';
import { formSaveOptions, loadedForm } from './formsFixtures.js';
import { createOwnedCompiler } from './ownedCompiler.js';

const compiler = createOwnedCompiler();
const root = resolve(process.cwd());
let directory: string;
let mountBoundFormField: (
    binding: FormFieldBinding,
    schema: RuntimeFieldSchema,
    changed: () => void,
    address: undefined,
    beforeChange: () => void,
    onError: undefined,
    directRootForm: boolean
) => {
    node: InstanceType<Window['HTMLDivElement']>;
    read(): AirtableValue;
    write(value: AirtableValue): void;
    invalidInput?(): InstanceType<Window['HTMLInputElement']> | null;
    destroy(): void;
};
let createFormFieldBindings: typeof import('../src/forms/index.js').createFormFieldBindings;
let createMiniExtensionsClient: typeof import('../src/runtime/index.js').createMiniExtensionsClient;

before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'sdk-root-form-percent-'));
    const fields = join(directory, 'fields.mjs');
    const owner = join(directory, 'owner.mjs');
    await compiler.build({
        entryPoints: [join(root, 'examples/browser/src/fields.ts')],
        alias: {
            '@miniextensions/sdk/ui': join(root, 'src/ui/index.ts'),
            '@miniextensions/sdk/forms': join(root, 'src/forms/index.ts'),
            '@miniextensions/sdk/formulas': join(root, 'src/formulas/index.ts'),
            '@miniextensions/sdk': join(root, 'src/runtime/index.ts'),
        },
        bundle: true,
        platform: 'node',
        format: 'esm',
        outfile: fields,
        logLevel: 'silent',
    });
    await compiler.build({
        stdin: {
            contents:
                "export {createFormFieldBindings} from './src/forms/index.ts'; export {createMiniExtensionsClient} from './src/runtime/index.ts';",
            resolveDir: root,
        },
        bundle: true,
        platform: 'node',
        format: 'esm',
        outfile: owner,
        logLevel: 'silent',
    });
    ({ mountBoundFormField } = await import(pathToFileURL(fields).href));
    ({ createFormFieldBindings, createMiniExtensionsClient } = await import(
        pathToFileURL(owner).href
    ));
});
after(async () => {
    if (!compiler.canCleanup())
        throw new Error('Compiler did not close; output directory retained.');
    await rm(directory, { recursive: true, force: true });
});

const progress = 'fld_progress';
const numericSettings = {
    required: false,
    readOnly: false,
    numberSeparator: 'period-comma',
    showThousandsSeparator: true,
    allowNegativeNumbers: true,
} as const;
const numericField = (
    id: string,
    name: string,
    type: 'percent' | 'number' | 'currency'
): RuntimeFieldSchema =>
    ({
        fieldType: type,
        airtableField: {
            id,
            name,
            description: null,
            isPrimaryField: false,
            isComputed: false,
            config: {
                type,
                options:
                    type === 'currency'
                        ? { precision: 2, symbol: 'CHF ' }
                        : { precision: 2 },
            },
        },
        miniExtConfig: numericSettings,
    }) as RuntimeFieldSchema;

const mount = (test: TestContext, native = 0.425, directRootForm = true) => {
    const window = new Window({ url: 'https://percent.example.test' });
    const globals = {
        document: window.document,
        HTMLElement: window.HTMLElement,
        HTMLInputElement: window.HTMLInputElement,
        HTMLSelectElement: window.HTMLSelectElement,
        HTMLButtonElement: window.HTMLButtonElement,
        HTMLTextAreaElement: window.HTMLTextAreaElement,
    };
    const previous = Object.keys(globals).map(
        (key) =>
            [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
    );
    Object.assign(globalThis, globals);
    const form = loadedForm();
    const neighbor = form.payload.fieldIdsToSchemas.fld_title;
    assert.ok(neighbor);
    const schemas = {
        [progress]: numericField(
            progress,
            'Progress',
            AirtableFieldType.PERCENT
        ),
        fld_amount: numericField(
            'fld_amount',
            'Amount',
            AirtableFieldType.NUMBER
        ),
        fld_cost: numericField('fld_cost', 'Cost', AirtableFieldType.CURRENCY),
        fld_title: neighbor,
    };
    form.payload.fieldIdsInForm = Object.keys(schemas);
    form.payload.fieldIdsToSchemas = schemas;
    form.payload.fieldNamesToSchemas = Object.fromEntries(
        Object.values(schemas).map((schema) => [
            schema.airtableField.name,
            schema,
        ])
    );
    form.payload.formRecord = {
        type: 'edit',
        recordId: 'record_percent_synthetic',
        tableId: 'table_projects',
        data: {
            [progress]: native,
            fld_amount: 1234.5,
            fld_cost: 1234.5,
            fld_title: 'Preserve neighbor',
        },
    };
    form.payload.formFieldIdsWithUnsavedChanges = [];
    form.payload.urlPrefilledFieldIds = [];
    const saves: SaveFormInput[] = [];
    let requests = 0;
    const client: MiniExtensionsClient = createMiniExtensionsClient({
        apiOrigin: 'https://percent.example.test',
        fetch: async () => {
            requests++;
            throw new Error('Unexpected implicit Form transport.');
        },
    });
    client.forms.save = async (input) => {
        saves.push(input);
        return { type: 'error', formValidationErrors: [], formErrors: {} };
    };
    let scope = { ownerId: 'percent_synthetic', revision: 0 };
    let canWriteProgress = true;
    const saveOptions = formSaveOptions();
    if (directRootForm) saveOptions.context = { type: 'direct-url' };
    const owner: FormFieldBindings = createFormFieldBindings({
        client,
        loaded: form,
        saveOptions,
        getScope: () => scope,
        canWriteField: (id) => id !== progress || canWriteProgress,
    });
    const controls: ReturnType<typeof mountBoundFormField>[] = [];
    test.after(async () => {
        for (const control of controls) control.destroy();
        owner.destroy();
        for (const [key, descriptor] of previous)
            if (descriptor === undefined)
                Reflect.deleteProperty(globalThis, key);
            else Object.defineProperty(globalThis, key, descriptor);
        await window.happyDOM.close();
    });
    const field = (id: keyof typeof schemas) => {
        const owned = owner.field(id);
        const writes: AirtableValue[] = [];
        let changes = 0;
        let beforeChange: (() => void) | undefined;
        let readOnlyConfig = false;
        const control = mountBoundFormField(
            {
                ...owned,
                getSnapshot() {
                    const state = owned.getSnapshot();
                    if (readOnlyConfig && state.field) {
                        const schema = state.field.schema;
                        state.field.schema = {
                            ...schema,
                            miniExtConfig: {
                                ...schema.miniExtConfig,
                                readOnly: true,
                            },
                        } as RuntimeFieldSchema;
                    }
                    return state;
                },
                setValue(value) {
                    writes.push(value);
                    return owned.setValue(value);
                },
            },
            schemas[id],
            () => changes++,
            undefined,
            () => beforeChange?.(),
            undefined,
            directRootForm
        );
        controls.push(control);
        window.document.body.append(control.node);
        const input = control.node.querySelector(
            `input[data-field-id="${id}"]`
        );
        assert.ok(input instanceof window.HTMLInputElement);
        return {
            owned,
            writes,
            control,
            input,
            changes: () => changes,
            beforeChange(next: () => void) {
                beforeChange = next;
            },
            acceptReadOnlyConfig() {
                readOnlyConfig = true;
                control.write(owned.getSnapshot().value ?? null);
            },
            edit(text: string, caret?: number) {
                input.value = text;
                if (caret !== undefined) input.setSelectionRange(caret, caret);
                input.dispatchEvent(
                    new window.Event('input', { bubbles: true })
                );
            },
            trailingChange() {
                input.dispatchEvent(
                    new window.Event('change', { bubbles: true })
                );
            },
        };
    };
    return {
        window,
        owner,
        saves,
        field,
        requests: () => requests,
        setLease(allowed: boolean) {
            canWriteProgress = allowed;
            owner.refresh();
        },
        retire() {
            scope = { ...scope, revision: scope.revision + 1 };
            owner.refresh();
        },
    };
};

for (const [native, display] of [
    [0.425, '42,50'],
    [0.425678, '42,57'],
] as const) {
    it(`presents root Percent ${display} without modifying stored ${native}`, (test) => {
        const h = mount(test, native);
        const f = h.field(progress);
        const before = f.owned.getSnapshot();
        assert.equal(f.input.value, display);
        assert.equal(f.input.type, 'text');
        assert.equal(f.input.inputMode, 'decimal');
        assert.match(f.input.closest('label')?.textContent ?? '', /Progress/);
        const describedBy = f.input.getAttribute('aria-describedby');
        assert.ok(describedBy);
        const unit = h.window.document.getElementById(describedBy);
        assert.ok(unit instanceof h.window.HTMLElement);
        assert.equal(unit.textContent, '%');
        assert.equal(unit.hidden, false);

        f.input.focus();
        f.input.blur();
        f.trailingChange();
        assert.equal(f.input.value, display);
        assert.equal(f.control.read(), native);
        assert.deepEqual(f.writes, []);
        assert.equal(f.changes(), 0);
        assert.equal(f.owned.getSnapshot().revision, before.revision);
        assert.equal(f.owned.getSnapshot().dirty, false);
        assert.equal(h.requests(), 0);
        assert.deepEqual(h.saves, []);
    });
}

it('keeps extra local Percent digits and the caret through same-value echoes', (test) => {
    const h = mount(test);
    const f = h.field(progress);
    f.input.focus();
    for (const [text, native] of [
        ['7', 0.07],
        ['75', 0.75],
        ['75,', 0.75],
        ['75,2', 75.2 / 100],
        ['75,25', 75.25 / 100],
        ['75,257', 75.257 / 100],
    ] as const) {
        f.edit(text, 1);
        assert.equal(f.owned.getSnapshot().value, native);
        f.control.write(native);
        assert.equal(f.input.value, text);
        assert.equal(f.input.selectionStart, 1);
        assert.equal(f.input.selectionEnd, 1);
    }
    f.input.blur();
    f.trailingChange();
    assert.equal(f.owned.getSnapshot().dirty, true);
    assert.equal(f.control.read(), 75.257 / 100);
    assert.equal(f.owned.getSnapshot().value, 75.257 / 100);

    f.input.focus();
    assert.deepEqual(f.owned.setValue(0.51234), { accepted: true });
    assert.equal(f.input.value, '51,23');
    assert.equal(f.control.read(), 0.51234);
    assert.equal(h.requests(), 0);
    assert.deepEqual(h.saves, []);
});

it('refuses invalid Percent input and commits an intentional optional clear once', (test) => {
    const h = mount(test);
    const f = h.field(progress);
    f.input.focus();
    for (const invalid of ['75,25junk', '-']) {
        f.edit(invalid);
        assert.equal(f.owned.getSnapshot().value, 0.425);
        assert.equal(f.owned.getSnapshot().dirty, false);
        assert.deepEqual(f.writes, []);
        assert.equal(f.control.invalidInput?.(), f.input);
        assert.throws(() => f.control.read(), /valid (?:value|percentage)/);
    }
    f.edit('');
    f.input.blur();
    f.trailingChange();
    assert.equal(f.owned.getSnapshot().value, null);
    assert.equal(f.owned.getSnapshot().dirty, true);
    assert.equal(f.control.read(), null);
    assert.deepEqual(f.writes, [null]);
    assert.equal(h.requests(), 0);
});

it('rejects retained Percent events after loss of the field lease or owner retirement', (test) => {
    const h = mount(test);
    const f = h.field(progress);
    h.setLease(false);
    assert.equal(f.owned.getSnapshot().canEdit, false);
    f.edit('50');
    f.trailingChange();
    assert.deepEqual(f.writes, []);
    assert.equal(f.owned.getSnapshot().value, 0.425);
    assert.equal(f.owned.getSnapshot().dirty, false);

    h.setLease(true);
    assert.equal(f.owned.getSnapshot().canEdit, true);
    h.retire();
    assert.equal(f.owned.getSnapshot().retired, true);
    f.edit('80');
    f.trailingChange();
    assert.deepEqual(f.writes, []);
    assert.equal(f.changes(), 0);
    assert.equal(h.requests(), 0);
    assert.deepEqual(h.saves, []);
});

it('honors an accepted replacement during an edit and rejects a read-only schema echo', (test) => {
    const h = mount(test);
    const f = h.field(progress);
    f.input.focus();
    f.beforeChange(() => {
        assert.deepEqual(f.owned.setValue(0.63), { accepted: true });
    });
    f.edit('50');
    assert.equal(f.owned.getSnapshot().value, 0.63);
    assert.equal(f.input.value, '63,00');
    assert.deepEqual(f.writes, []);

    f.acceptReadOnlyConfig();
    assert.equal(f.owned.getSnapshot().canEdit, true);
    assert.equal(f.input.disabled, true);
    f.edit('99');
    f.trailingChange();
    assert.equal(f.owned.getSnapshot().value, 0.63);
    assert.deepEqual(f.writes, []);
    assert.equal(f.changes(), 0);
    assert.equal(h.requests(), 0);
});

it('keeps non-root Percent in its existing numeric units', (test) => {
    const child = mount(test, 0.425, false);
    const unscaled = child.field(progress);
    assert.equal(unscaled.input.value, '0.425');
    assert.equal(unscaled.input.getAttribute('aria-describedby'), null);
    unscaled.edit('50');
    assert.equal(unscaled.owned.getSnapshot().value, 50);
});

it('keeps root Number, Currency and the neighboring answer in their existing units', async (test) => {
    const h = mount(test);
    const neighbor = h.field('fld_title');
    const amount = h.field('fld_amount');
    const cost = h.field('fld_cost');
    neighbor.edit('Edited neighbor');
    amount.edit('50');
    cost.edit('50');
    assert.equal(h.requests(), 0);
    assert.equal(h.saves.length, 0);
    await h.owner.save();
    assert.equal(h.saves.length, 1);
    assert.equal(h.saves[0].formRecord.data[progress], 0.425);
    assert.equal(h.saves[0].formRecord.data.fld_amount, 50);
    assert.equal(h.saves[0].formRecord.data.fld_cost, 50);
    assert.equal(h.saves[0].formRecord.data.fld_title, 'Edited neighbor');
    assert.deepEqual(h.saves[0].formFieldIdsWithUnsavedChanges, [
        'fld_title',
        'fld_amount',
        'fld_cost',
    ]);
});
