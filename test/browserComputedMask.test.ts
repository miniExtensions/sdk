import assert from 'node:assert/strict';
import { after, before, describe, it, type TestContext } from 'node:test';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';
import {
    createFormFieldBindings,
    type FormFieldBinding,
    type FormFieldSnapshot,
} from '../src/forms/index.js';
import {
    createMiniExtensionsClient,
    type AirtableValue,
    type RuntimeFieldSchema,
    type SaveFormInput,
} from '../src/runtime/index.js';
import { formSaveOptions, loadedForm } from './formsFixtures.js';
import { createOwnedCompiler } from './ownedCompiler.js';

const compiler = createOwnedCompiler();

let directory: string;
before(async () => {
    const root = resolve(process.cwd());
    // The compiled starter's Node sanitizer resolves its lazy jsdom dependency
    // from the bundle's location.
    const output = join(root, 'dist');
    await mkdir(output, { recursive: true });
    directory = await mkdtemp(join(output, 'sdk-computed-mask-'));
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
        outfile: join(directory, 'fields.mjs'),
        logLevel: 'silent',
    });
});

after(async () => {
    if (!compiler.canCleanup())
        throw new Error('Compiler did not close; output directory retained.');
    await rm(directory, { recursive: true, force: true });
});

const schema = (
    kind: 'formula' | 'rollup',
    numeric: boolean,
    policy: RuntimeFieldSchema['miniExtConfig'],
    id = 'fld_computed'
): RuntimeFieldSchema => {
    const field = {
        id,
        name: 'Synthetic computed',
        description: null,
        isPrimaryField: false,
        isComputed: true,
    };
    const options = {
        isValid: true as const,
        result: numeric
            ? { type: 'number' as const, options: { precision: 2 } }
            : { type: 'singleLineText' as const, options: null },
    };
    return kind === 'formula'
        ? {
              fieldType: 'formula',
              airtableField: { ...field, config: { type: 'formula', options } },
              miniExtConfig: policy,
          }
        : {
              fieldType: 'rollup',
              airtableField: { ...field, config: { type: 'rollup', options } },
              miniExtConfig: policy,
          };
};

async function environment(test: TestContext) {
    const window = new Window();
    const globals = {
        document: window.document,
        HTMLInputElement: window.HTMLInputElement,
        HTMLSelectElement: window.HTMLSelectElement,
        HTMLTextAreaElement: window.HTMLTextAreaElement,
    };
    const previous = Object.keys(globals).map(
        (key) =>
            [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
    );
    Object.assign(globalThis, globals);
    test.after(async () => {
        for (const [key, value] of previous) {
            if (value) Object.defineProperty(globalThis, key, value);
            else Reflect.deleteProperty(globalThis, key);
        }
        await window.happyDOM.close();
    });
    const fields = await import(
        pathToFileURL(join(directory, 'fields.mjs')).href
    );
    return { window, ...fields };
}

describe('starter readonly computed masking', () => {
    for (const kind of ['formula', 'rollup'] as const)
        for (const numeric of [false, true])
            for (const flag of ['obscurePassword', 'maskPasswordOnLoginScreen'])
                it(`masks ${kind} ${numeric ? 'number' : 'text'} under ${flag} before DOM assignment`, async (test) => {
                    const { window, formFieldControl } =
                        await environment(test);
                    let changes = 0;
                    const initial = numeric
                        ? 98765
                        : 'SYNTHETIC_PRIVATE_INITIAL';
                    const next = numeric
                        ? 54321
                        : 'SYNTHETIC_PRIVATE_REPLACEMENT';
                    const control = formFieldControl(
                        schema(kind, numeric, { [flag]: true }),
                        initial,
                        () => changes++
                    );
                    test.after(() => control.destroy());
                    window.document.body.append(control.node);
                    const input = control.node.querySelector('textarea');
                    assert.ok(input);
                    const check = (native: AirtableValue) => {
                        assert.equal(input.value, '••••••••');
                        assert.equal(input.textContent, '');
                        assert.equal(
                            control.node.outerHTML.includes(String(native)),
                            false
                        );
                        assert.equal(control.read(), native);
                        assert.equal(input.readOnly, true);
                        assert.equal(input.disabled, true);
                        assert.equal(control.editable, false);
                    };
                    check(initial);
                    control.write(next);
                    check(next);
                    input.dispatchEvent(new window.Event('input'));
                    input.dispatchEvent(new window.Event('change'));
                    assert.equal(changes, 0);
                    control.destroy();
                    assert.equal(input.value, '');
                    control.write(initial);
                    input.dispatchEvent(new window.Event('change'));
                    assert.equal(input.value, '');
                    assert.equal(control.read(), next);
                    assert.equal(changes, 0);
                });

    it('masks blanks, arrays and error objects without formatting; preserves unmasked values', async (test) => {
        const { formFieldControl } = await environment(test);
        let conversions = 0;
        const error = {
            error: 'SYNTHETIC_ERROR',
            toJSON() {
                conversions++;
                throw new Error('Masked values must not be formatted.');
            },
        };
        for (const value of [null, '', ' \t ', 0, ['SYNTHETIC_LINK'], error]) {
            const control = formFieldControl(
                schema('formula', false, { obscurePassword: true }),
                value,
                () => assert.fail('Readonly presentation cannot edit.')
            );
            assert.equal(
                control.node.querySelector('textarea')?.value,
                '••••••••'
            );
            assert.equal(control.read(), value);
            control.write(value);
            assert.equal(
                control.node.querySelector('textarea')?.value,
                '••••••••'
            );
            control.destroy();
        }
        assert.equal(conversions, 0);
        for (const value of [null, '', ' \t ', 0, 12.5, 'Public value']) {
            const control = formFieldControl(
                schema('rollup', false, {
                    obscurePassword: false,
                    maskPasswordOnLoginScreen: false,
                }),
                value,
                () => {}
            );
            assert.equal(
                control.node.querySelector('textarea')?.value,
                value == null ? '' : String(value)
            );
            assert.equal(control.read(), value);
            control.destroy();
        }
    });

    it('refreshes current masking without a draft revision and preserves native Save data', async (test) => {
        const { window, mountBoundFormField } = await environment(test);
        const loaded = loadedForm();
        const computed = schema('formula', false, {});
        loaded.payload.fieldIdsInForm = ['fld_title', 'fld_computed'];
        loaded.payload.fieldIdsToSchemas.fld_computed = computed;
        loaded.payload.formRecord.data.fld_computed =
            'SYNTHETIC_PRIVATE_NATIVE';
        loaded.payload.formFieldIdsWithUnsavedChanges = [];
        loaded.payload.urlPrefilledFieldIds = [];
        const saves: SaveFormInput[] = [];
        const owner = createFormFieldBindings({
            client: createMiniExtensionsClient({
                apiOrigin: 'https://sdk.example.test',
                fetch: async (_input, init) => {
                    saves.push(JSON.parse(String(init?.body)));
                    return new Response(
                        JSON.stringify({
                            type: 'error',
                            formValidationErrors: [],
                            formErrors: {},
                        })
                    );
                },
            }),
            loaded,
            saveOptions: formSaveOptions(),
            getScope: () => ({ ownerId: 'computed-mask', revision: 0 }),
        });
        const binding = owner.field('fld_computed');
        assert.equal(binding.scalar, null);
        assert.equal(binding.date, null);
        // The owner clones its initial payload. Model a caller's accepted
        // metadata notifications without mutating that private owner snapshot.
        let acceptedSchema = computed;
        let visible = true;
        const presentationBinding: FormFieldBinding = {
            ...binding,
            getSnapshot() {
                const state = binding.getSnapshot();
                if (state.field) state.field.schema = acceptedSchema;
                if (!visible)
                    state.visibility = { type: 'hidden', diagnostics: [] };
                return state;
            },
            subscribe(listener) {
                return binding.subscribe(() =>
                    listener(presentationBinding.getSnapshot())
                );
            },
        };
        const control = mountBoundFormField(presentationBinding, computed, () =>
            assert.fail('Readonly presentation cannot edit.')
        );
        test.after(() => {
            control.destroy();
            owner.destroy();
        });
        window.document.body.append(control.node);
        const input = control.node.querySelector('textarea');
        assert.ok(input);
        const revision = binding.getSnapshot().revision;
        assert.equal(input.value, 'SYNTHETIC_PRIVATE_NATIVE');
        computed.miniExtConfig = { maskPasswordOnLoginScreen: true };
        owner.refresh();
        assert.equal(binding.getSnapshot().revision, revision);
        assert.equal(input.value, '••••••••');
        computed.miniExtConfig.maskPasswordOnLoginScreen = false;
        owner.refresh();
        assert.equal(input.value, 'SYNTHETIC_PRIVATE_NATIVE');
        visible = false;
        owner.refresh();
        assert.equal(binding.getSnapshot().revision, revision);
        assert.equal(input.value, '');
        assert.equal(control.node.hidden, true);
        control.write('SYNTHETIC_PRIVATE_NATIVE');
        assert.equal(input.value, '');
        visible = true;
        owner.refresh();
        assert.equal(input.value, 'SYNTHETIC_PRIVATE_NATIVE');
        acceptedSchema = schema('formula', false, { obscurePassword: true });
        owner.refresh();
        assert.equal(binding.getSnapshot().revision, revision);
        assert.equal(input.value, '••••••••');
        control.write('SYNTHETIC_PRIVATE_NATIVE');
        assert.equal(input.value, '••••••••');
        assert.equal(binding.setValue('Forbidden edit').accepted, false);
        assert.equal(
            owner.field('fld_title').setValue('Edited neighbor').accepted,
            true
        );
        await owner.save();
        assert.equal(saves.length, 1);
        assert.equal(
            saves[0]?.formRecord.data.fld_computed,
            'SYNTHETIC_PRIVATE_NATIVE'
        );
        assert.equal(saves[0]?.formRecord.data.fld_title, 'Edited neighbor');
        assert.deepEqual(saves[0]?.formFieldIdsWithUnsavedChanges, [
            'fld_title',
        ]);
        owner.destroy();
        assert.equal(binding.getSnapshot().retired, true);
        assert.equal(input.value, '');
        assert.equal(control.node.hidden, true);
        control.write('SYNTHETIC_RETIRED_REPLACEMENT');
        assert.equal(input.value, '');
        assert.equal(
            loaded.payload.formRecord.data.fld_computed,
            'SYNTHETIC_PRIVATE_NATIVE'
        );
        assert.equal(saves.length, 1);
    });

    for (const newRevision of [false, true])
        it(`never formats the old masked value when a replacement is unmasked with ${newRevision ? 'a new' : 'the same'} revision`, async (test) => {
            const { mountBoundFormField } = await environment(test);
            const loaded = loadedForm();
            const computed = schema('formula', false, {
                obscurePassword: true,
            });
            loaded.payload.fieldIdsInForm = ['fld_title', 'fld_computed'];
            loaded.payload.fieldIdsToSchemas.fld_computed = computed;
            loaded.payload.formRecord.data.fld_computed =
                'Native retained answer';
            const owner = createFormFieldBindings({
                client: createMiniExtensionsClient({
                    apiOrigin: 'https://sdk.example.test',
                    fetch: async () =>
                        assert.fail('Presentation must perform no request.'),
                }),
                loaded,
                saveOptions: formSaveOptions(),
                getScope: () => ({ ownerId: 'computed-order', revision: 0 }),
            });
            const binding = owner.field('fld_computed');
            let conversions = 0;
            const oldValue = {
                error: 'SYNTHETIC_OLD_MASKED',
                toJSON() {
                    conversions++;
                    throw new Error('Old masked answer formatted.');
                },
            };
            let value: AirtableValue = oldValue;
            let currentSchema = computed;
            let revision = binding.getSnapshot().revision!;
            const current = () => {
                const state = binding.getSnapshot();
                if (state.field) state.field.schema = currentSchema;
                state.value = value;
                state.revision = revision;
                return state;
            };
            let notify = () => {};
            const wrappedBinding: FormFieldBinding = {
                ...binding,
                getSnapshot: current,
                subscribe(listener) {
                    notify = () => listener(current());
                    return () => {
                        notify = () => {};
                    };
                },
            };
            const control = mountBoundFormField(wrappedBinding, computed, () =>
                assert.fail('Readonly presentation cannot edit.')
            );
            test.after(() => {
                control.destroy();
                owner.destroy();
            });
            assert.equal(
                control.node.querySelector('textarea')?.value,
                '••••••••'
            );
            value = 'Public replacement';
            currentSchema = schema('formula', false, {});
            if (newRevision) revision++;
            notify();
            assert.equal(conversions, 0);
            assert.equal(
                control.node.querySelector('textarea')?.value,
                'Public replacement'
            );
            assert.equal(control.read(), 'Public replacement');
        });
});

describe('starter read-only Barcode presentation', () => {
    const cases = [
        {
            name: 'direct root',
            root: true,
            masked: false,
            hide: false,
            value: { text: '004', type: 'code128' },
            displayed: '004',
        },
        {
            name: 'masked direct root',
            root: true,
            masked: true,
            hide: false,
            value: { text: '004', type: 'code128' },
            displayed: '••••••••',
        },
        {
            name: 'blank direct root',
            root: true,
            masked: false,
            hide: true,
            value: { text: '  ', type: 'code128' },
            displayed: '',
        },
        {
            name: 'non-root generic',
            root: false,
            masked: false,
            hide: false,
            value: { text: '004', type: 'code128' },
            displayed: JSON.stringify(
                { text: '004', type: 'code128' },
                null,
                2
            ),
        },
    ] as const;

    for (const scene of cases) {
        it(`preserves native data in a ${scene.name} control`, async (test) => {
            const { window, mountBoundFormField } = await environment(test);
            const loaded = loadedForm();
            loaded.payload.formRecord = {
                type: 'edit',
                tableId: 'table_projects',
                recordId: 'record_barcode_fixture',
                data: loaded.payload.formRecord.data,
            };
            // Older wire responses can carry the shared mask flag on Barcode.
            const config = {
                readOnly: true,
                hideFieldIfEmpty: true,
                ...(scene.masked ? { obscurePassword: true } : {}),
            };
            const barcode: RuntimeFieldSchema = {
                fieldType: 'barcode',
                airtableField: {
                    id: 'fld_barcode',
                    name: 'Barcode',
                    description: null,
                    isComputed: false,
                    isPrimaryField: false,
                    config: { type: 'barcode', options: null },
                },
                miniExtConfig: config,
            };
            loaded.payload.fieldIdsInForm.push('fld_barcode');
            loaded.payload.fieldIdsToSchemas.fld_barcode = barcode;
            loaded.payload.formRecord.data.fld_barcode = scene.value;
            const owner = createFormFieldBindings({
                client: createMiniExtensionsClient({
                    apiOrigin: 'https://sdk.example.test',
                    fetch: async () =>
                        assert.fail(
                            'Read-only presentation attempted a request.'
                        ),
                }),
                loaded,
                saveOptions: formSaveOptions(),
                getScope: () => ({
                    ownerId: 'barcode-presentation',
                    revision: 0,
                }),
            });
            const binding = owner.field('fld_barcode');
            const initial = owner.controller.getState().draft;
            const control = mountBoundFormField(
                binding,
                barcode,
                () => assert.fail('Read-only presentation changed the draft.'),
                undefined,
                undefined,
                undefined,
                scene.root
            );
            test.after(() => {
                control.destroy();
                owner.destroy();
            });
            window.document.body.append(control.node);
            const value = control.node.querySelector('textarea');
            assert.equal(value?.value, scene.displayed);
            assert.equal(control.node.hidden, scene.hide);
            assert.equal(control.editable, false);
            assert.deepEqual(control.read(), scene.value);
            assert.deepEqual(owner.controller.getState().draft, initial);
        });
    }
});

it('renders only current plain Created Time without changing the bound timestamp', async (test) => {
    const { mountBoundFormField } = await environment(test);
    const id = 'fld_created';
    const timestamp = '2024-02-03T12:13:00.000Z';
    const nextTimestamp = '2025-04-16T12:13:00.000Z';
    const dateFormat = { name: 'friendly', format: 'LL' } as const;
    const schema = {
        fieldType: 'createdTime',
        airtableField: {
            id,
            name: 'Created',
            description: null,
            isPrimaryField: false,
            isComputed: true,
            config: {
                type: 'createdTime',
                options: {
                    result: {
                        type: 'date',
                        options: { dateFormat },
                    },
                },
            },
        },
        miniExtConfig: {},
    } satisfies RuntimeFieldSchema;
    const loaded = loadedForm();
    loaded.payload.fieldIdsInForm = [id];
    loaded.payload.fieldIdsToSchemas[id] = schema;
    loaded.payload.fieldNamesToSchemas.Created = schema;
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_created',
        tableId: 'table_projects',
        data: { [id]: timestamp },
    };
    const unexpected = () => assert.fail('Readonly Created Time cannot write.');
    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: unexpected,
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'rec_created', revision: 0 }),
    });
    test.after(() => owner.destroy());
    const bound = owner.field(id);
    const initial = bound.getSnapshot();
    const field = initial.field;
    assert.ok(field);
    const draft = owner.controller.getState().draft;
    assert.equal(draft?.data[id], timestamp);
    let snapshot = initial;
    const listeners = new Set<(state: FormFieldSnapshot) => void>();
    const binding: FormFieldBinding = {
        ...bound,
        getSnapshot: () => snapshot,
        setValue: unexpected,
        subscribe(listener) {
            listener(snapshot);
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    };
    const mount = (mountedSchema: RuntimeFieldSchema = schema) =>
        mountBoundFormField(
            binding,
            mountedSchema,
            unexpected,
            undefined,
            unexpected,
            unexpected,
            true,
            undefined,
            'en',
            true
        );
    const control = mount();
    test.after(() => control.destroy());
    const answer = control.node.querySelector('[role="group"]');
    assert.ok(answer);
    assert.equal(control.editable, false);
    assert.equal(control.read(), timestamp);
    assert.equal(answer.getAttribute('aria-label'), 'Created');
    assert.equal(answer.textContent, 'February 3, 2024');
    assert.equal(
        control.node.querySelector('input,textarea,button,a,[tabindex]'),
        null
    );
    const publish = (patch: Partial<FormFieldSnapshot>) => {
        snapshot = Object.defineProperties(
            { ...initial },
            Object.getOwnPropertyDescriptors(patch)
        );
        for (const listener of listeners) listener(snapshot);
        assert.equal(snapshot.revision, initial.revision);
        assert.deepEqual(owner.controller.getState().draft, draft);
    };
    const timeFormat = { name: '24hour', format: 'HH:mm' } as const;
    const validDateTime = {
        type: 'dateTime',
        options: { dateFormat, timeFormat, timeZone: 'utc' },
    };
    const incomplete = [
        ['missing date format', { type: 'date', options: {} }],
        [
            'malformed date format',
            {
                type: 'date',
                options: { dateFormat: { ...dateFormat, format: 42 } },
            },
        ],
        [
            'missing time format',
            {
                type: 'dateTime',
                options: { dateFormat, timeZone: 'utc' },
            },
        ],
        [
            'missing zone',
            { type: 'dateTime', options: { dateFormat, timeFormat } },
        ],
        [
            'unknown zone',
            {
                type: 'dateTime',
                options: { dateFormat, timeFormat, timeZone: 'Unknown/Zone' },
            },
        ],
    ] as const;
    const withResult = (result: unknown) =>
        ({
            ...schema,
            airtableField: {
                ...schema.airtableField,
                config: { type: 'createdTime', options: { result } },
            },
        }) as RuntimeFieldSchema;
    await test.test(
        'incomplete metadata at mount leaves a named blank value',
        () => {
            for (const [label, result] of incomplete) {
                const incompleteSchema = withResult(result);
                snapshot = {
                    ...initial,
                    field: { ...field, schema: incompleteSchema },
                };
                const mounted = mount(incompleteSchema);
                try {
                    const passive =
                        mounted.node.querySelector('[role="group"]');
                    assert.ok(passive, label);
                    assert.equal(
                        passive.getAttribute('aria-label'),
                        'Created',
                        label
                    );
                    assert.equal(passive.textContent, '', label);
                    assert.equal(
                        mounted.node.querySelector('input,textarea'),
                        null,
                        label
                    );
                    assert.equal(mounted.read(), timestamp, label);
                } finally {
                    mounted.destroy();
                    snapshot = initial;
                }
            }
        }
    );
    await test.test(
        'an incomplete same-revision update clears the old text and preserves the new timestamp',
        () => {
            for (const [label, result] of incomplete) {
                const dateTime = result.type === 'dateTime';
                const readySchema = dateTime
                    ? withResult(validDateTime)
                    : schema;
                const readyField = { ...field, schema: readySchema };
                const timeSuffix = dateTime ? ' 12:13' : '';
                publish({ field: readyField });
                assert.equal(
                    answer.textContent,
                    `February 3, 2024${timeSuffix}`,
                    label
                );
                const incompleteField = {
                    ...field,
                    schema: withResult(result),
                };
                assert.doesNotThrow(
                    () =>
                        publish({
                            field: incompleteField,
                            value: nextTimestamp,
                        }),
                    label
                );
                assert.equal(answer.textContent, '', label);
                assert.equal(control.read(), nextTimestamp, label);
                publish({
                    field: {
                        ...incompleteField,
                        schema: {
                            ...incompleteField.schema,
                            miniExtConfig: { obscurePassword: true },
                        } as RuntimeFieldSchema,
                    },
                    get value() {
                        return assert.fail(
                            'Masked timestamps must not be read.'
                        );
                    },
                });
                assert.equal(answer.textContent, '••••••••', label);
                publish({ field: readyField, value: nextTimestamp });
                assert.equal(
                    answer.textContent,
                    `April 16, 2025${timeSuffix}`,
                    label
                );
            }
        }
    );
    publish({ value: nextTimestamp, pending: true });
    assert.equal(answer.textContent, 'April 16, 2025');
    assert.equal(control.node.getAttribute('aria-busy'), 'true');
    control.write(timestamp);
    assert.equal(answer.textContent, 'April 16, 2025');
    const publishConcealed = (patch: Partial<FormFieldSnapshot>) =>
        publish(
            Object.defineProperty(patch, 'value', {
                get: () =>
                    assert.fail('Concealed timestamps must not be read.'),
            })
        );
    for (const flag of ['obscurePassword', 'maskPasswordOnLoginScreen']) {
        publishConcealed({
            field: {
                ...field,
                schema: { ...schema, miniExtConfig: { [flag]: true } },
            },
            error: 'Private field detail',
        });
        assert.equal(answer.textContent, '••••••••');
        assert.equal(
            control.node.querySelector('[role="status"]')?.textContent,
            'This field needs attention before saving.'
        );
    }
    for (const patch of [
        { visibility: { type: 'hidden', diagnostics: [] } },
        { field: { ...field, fieldId: 'fld_replacement' } },
        {
            field: {
                ...field,
                schema: {
                    ...schema,
                    airtableField: { ...schema.airtableField, id: 'fld_other' },
                },
            },
        },
        { retired: true },
    ] satisfies Partial<FormFieldSnapshot>[]) {
        publish({});
        assert.equal(answer.textContent, 'February 3, 2024');
        publishConcealed(patch);
        assert.equal(control.node.hidden, true);
        assert.equal(control.node.inert, true);
        assert.equal(answer.textContent, '');
        assert.equal(answer.hasAttribute('aria-label'), false);
    }
    publish({});
    control.destroy();
    assert.equal(answer.textContent, '');
    assert.equal(listeners.size, 0);
});

describe('starter readonly plain-text Lookup', () => {
    const id = 'fld_lookup';
    const lookup = {
        fieldType: 'multipleLookupValues',
        airtableField: {
            id,
            name: 'Stored lookup',
            description: null,
            // The runtime derives computed admission from the physical kind.
            isComputed: false,
            isPrimaryField: false,
            config: {
                type: 'multipleLookupValues',
                options: {
                    isValid: true,
                    recordLinkFieldId: 'fld_links',
                    fieldIdInLinkedTable: 'fld_source',
                    result: { type: 'singleLineText', options: null },
                },
            },
        },
        miniExtConfig: { title: 'Existing Lookup', hideFieldIfEmpty: false },
    } satisfies RuntimeFieldSchema;
    const literal = '  Ω,  spaced\n**<tag>literal</tag>**  ';
    const original = [literal, 'Repeated', 'Repeated'];

    const openOwner = (recordId: string, values: AirtableValue) => {
        const loaded = loadedForm();
        loaded.payload.fieldIdsInForm = [id];
        loaded.payload.fieldIdsToSchemas = { [id]: lookup };
        loaded.payload.fieldNamesToSchemas = { 'Stored lookup': lookup };
        loaded.payload.formRecord = {
            type: 'edit',
            recordId,
            tableId: 'table_projects',
            data: { [id]: values },
        };
        loaded.payload.formFieldIdsWithUnsavedChanges = [];
        loaded.payload.urlPrefilledFieldIds = [];
        const owner = createFormFieldBindings({
            client: createMiniExtensionsClient({
                apiOrigin: 'https://sdk.example.test',
                fetch: async () =>
                    assert.fail('Lookup presentation cannot dispatch.'),
            }),
            loaded,
            saveOptions: formSaveOptions(),
            getScope: () => ({ ownerId: recordId, revision: 0 }),
        });
        return { owner, loaded };
    };

    it('keeps native occurrences and field-local validation only on the current admitted root edit', async (test) => {
        const { window, mountBoundFormField } = await environment(test);
        const { owner, loaded } = openOwner('rec_lookup_original', original);
        const { owner: replacement } = openOwner('rec_lookup_replacement', [
            'Other record',
        ]);
        test.after(() => {
            owner.destroy();
            replacement.destroy();
        });
        const binding = owner.field(id);
        assert.equal(binding.getSnapshot().visibility.type, 'visible');
        assert.equal(binding.getSnapshot().dirty, false);
        const unexpectedChange = () =>
            assert.fail('Lookup presentation is readonly.');
        const mount = (
            source: FormFieldBinding,
            schema: RuntimeFieldSchema = lookup,
            root = true,
            edit = true
        ) =>
            mountBoundFormField(
                source,
                schema,
                unexpectedChange,
                undefined,
                undefined,
                undefined,
                root,
                undefined,
                'en',
                edit
            );
        const members = (control: { node: HTMLElement }) =>
            [
                ...control.node.querySelectorAll(
                    '.starter-readonly-lookup-member'
                ),
            ].map((member) => member.textContent);
        const live = mount(binding);
        test.after(() => live.destroy());
        window.document.body.append(live.node);
        assert.deepEqual(members(live), original);
        assert.equal(live.node.inert, false);
        assert.equal(live.editable, false);
        assert.equal(
            live.node.querySelector('input,textarea,button,a,[tabindex],tag'),
            null
        );
        assert.equal(
            live.node.querySelector('.starter-readonly-lookup-title')
                ?.textContent,
            'Existing Lookup'
        );
        const originalNode = live.node.querySelector(
            '.starter-readonly-lookup-member'
        );
        assert.ok(originalNode);
        assert.deepEqual(binding.getSnapshot().value, original);

        const initial = binding.getSnapshot();
        const field = initial.field;
        assert.ok(field);
        let current = initial;
        const listeners = new Set<(snapshot: FormFieldSnapshot) => void>();
        const bound: FormFieldBinding = {
            ...binding,
            getSnapshot: () => current,
            setValue: unexpectedChange,
            subscribe(listener) {
                listeners.add(listener);
                listener(current);
                return () => listeners.delete(listener);
            },
        };
        const publish = (snapshot: FormFieldSnapshot) => {
            current = snapshot;
            assert.equal(current.revision, initial.revision);
            for (const listener of listeners) listener(current);
        };
        const control = mount(bound);
        test.after(() => control.destroy());
        const status = control.node.querySelector('[role="status"]');
        assert.ok(status);
        const raw = 'Synthetic Lookup validation';
        const generic = 'This field needs attention before saving.';
        const validation = [
            { fieldId: id, fieldTitle: 'Existing Lookup', errorMessage: raw },
        ];
        const show = (value: unknown) =>
            publish({ ...initial, validation, value: value as AirtableValue });
        const message = () =>
            control.node.querySelector('.starter-readonly-lookup-message')
                ?.textContent;
        show(['Replacement']);
        assert.deepEqual(members(control), ['Replacement']);
        assert.equal(status.textContent, raw);
        assert.equal(control.canPresentValidationDetails?.(current), true);
        publish({ ...current, pending: true });
        assert.equal(control.node.getAttribute('aria-busy'), 'true');
        publish({ ...current, pending: false });
        assert.equal(control.node.getAttribute('aria-busy'), 'false');

        const omitted = { text: ' ' };
        show(['Good', omitted, 'Also good']);
        assert.deepEqual(members(control), ['Good', 'Also good']);
        assert.equal(message(), undefined);
        assert.equal(status.textContent, raw);
        assert.equal(control.canPresentValidationDetails?.(current), true);

        show(['Good', omitted, 42, 'Also good']);
        assert.deepEqual(members(control), ['Good', 'Also good']);
        assert.equal(message(), 'Value unavailable');
        assert.equal(
            control.node.querySelectorAll('.starter-readonly-lookup-message')
                .length,
            1
        );
        assert.equal(status.textContent, generic);

        show([
            'First',
            omitted,
            42,
            null,
            { secret: 'private object' },
            '  ',
            literal,
            ['private nested'],
            'Last',
            'Last',
        ]);
        assert.deepEqual(members(control), ['First', literal, 'Last', 'Last']);
        assert.deepEqual(
            [
                ...control.node.querySelectorAll(
                    '.starter-readonly-lookup-member,.starter-readonly-lookup-message'
                ),
            ].map((node) => node.textContent),
            [
                'First',
                'Value unavailable',
                'Value unavailable',
                literal,
                'Value unavailable',
                'Last',
                'Last',
            ]
        );
        assert.doesNotMatch(control.node.textContent, /private|42/);
        assert.equal(status.textContent, generic);
        assert.equal(control.canPresentValidationDetails?.(current), false);
        for (const value of ['private scalar', { error: 'private envelope' }]) {
            show(value);
            assert.equal(message(), 'Value unavailable');
            assert.equal(status.textContent, generic);
            assert.doesNotMatch(control.node.textContent, /private/);
        }
        for (const value of [null, undefined, []]) {
            show(value);
            assert.equal(message(), 'No Value');
            assert.equal(status.textContent, raw);
        }
        show([null, ' \n ']);
        assert.deepEqual(members(control), []);
        assert.equal(message(), undefined);

        const guard = (patch: Partial<FormFieldSnapshot>) =>
            publish({
                ...initial,
                ...patch,
                validation,
                get value() {
                    return assert.fail(
                        'Masked or inaccessible Lookup was read.'
                    );
                },
            });
        for (const flag of ['obscurePassword', 'maskPasswordOnLoginScreen']) {
            show(original);
            const detached = control.node.querySelector(
                '.starter-readonly-lookup-member'
            );
            assert.ok(detached);
            guard({
                field: {
                    ...field,
                    schema: { ...lookup, miniExtConfig: { [flag]: true } },
                },
            });
            assert.equal(detached.textContent, '');
            assert.equal(message(), '••••••••');
            assert.equal(status.textContent, generic);
            assert.equal(control.canPresentValidationDetails?.(current), false);
        }

        const numberLookup: RuntimeFieldSchema = {
            ...lookup,
            airtableField: {
                ...lookup.airtableField,
                config: {
                    ...lookup.airtableField.config,
                    options: {
                        ...lookup.airtableField.config.options,
                        result: { type: 'number', options: { precision: 0 } },
                    },
                },
            },
        };
        for (const patch of [
            { field: { ...field, fieldId: 'fld_other' } },
            { field: { ...field, schema: numberLookup } },
            { readOnly: false, canEdit: true },
        ] satisfies Partial<FormFieldSnapshot>[]) {
            guard(patch);
            assert.equal(message(), 'Value unavailable');
            assert.equal(status.textContent, generic);
        }
        guard({ visibility: { type: 'hidden', diagnostics: [] } });
        assert.equal(control.node.hidden, true);
        assert.equal(control.node.textContent.includes(literal), false);
        assert.equal(message(), undefined);
        assert.equal(status.textContent, '');
        guard({ retired: true });
        assert.equal(message(), undefined);
        assert.equal(status.textContent, '');

        for (const [schema, root, edit] of [
            [lookup, false, true],
            [lookup, true, false],
            [numberLookup, true, true],
            ...[
                'displayAsButton',
                'displayAsAttachments',
                'renderLookupAsAttachment',
                'renderLookupAsHTML',
            ].map(
                (flag) =>
                    [
                        { ...lookup, miniExtConfig: { [flag]: true } },
                        true,
                        true,
                    ] as const
            ),
        ] as const) {
            const outside = mount(binding, schema, root, edit);
            assert.deepEqual(members(outside), []);
            assert.equal(
                outside.node.querySelector('textarea')?.value,
                JSON.stringify(original, null, 2)
            );
            outside.destroy();
        }
        owner.destroy();
        assert.equal(originalNode.textContent, '');
        assert.equal(live.node.hidden, true);
        const other = mount(replacement.field(id));
        test.after(() => other.destroy());
        assert.deepEqual(members(other), ['Other record']);
        assert.deepEqual(members(live), []);
        assert.deepEqual(loaded.payload.formRecord.data[id], original);

        show(original);
        control.destroy();
        assert.deepEqual(members(control), []);
        assert.equal(status.textContent, '');
        assert.equal(listeners.size, 0);
    });
});

describe('starter readonly AI Text', () => {
    const id = 'fld_ai_native';
    const aiSchema = {
        fieldType: 'aiText',
        airtableField: {
            id,
            name: 'AI storage',
            description: null,
            isComputed: true,
            isPrimaryField: false,
            config: { type: 'aiText', options: {} },
        },
        miniExtConfig: { title: 'AI output' },
    } satisfies RuntimeFieldSchema;
    const supplied = '  Supplied Ω\n<strong>**literal**</strong>  ';
    const envelope = {
        state: 'generated',
        isStale: false,
        value: supplied,
    } as const;
    const newEnvelope = { ...envelope, value: 'Replacement answer' };

    const createOwner = (recordId: string, value: AirtableValue) => {
        const loaded = loadedForm();
        loaded.payload.fieldIdsInForm = [id];
        loaded.payload.fieldIdsToSchemas = { [id]: aiSchema };
        loaded.payload.fieldNamesToSchemas = { 'AI storage': aiSchema };
        loaded.payload.formRecord = {
            type: 'edit',
            recordId,
            tableId: 'table_projects',
            data: { [id]: value },
        };
        const owner = createFormFieldBindings({
            client: createMiniExtensionsClient({
                apiOrigin: 'https://sdk.example.test',
                fetch: async () => assert.fail('Unexpected transport'),
            }),
            loaded,
            saveOptions: formSaveOptions(),
            getScope: () => ({ ownerId: recordId, revision: 0 }),
        });
        return { owner, loaded };
    };

    it('presents only admitted current answers and clears retired record text', async (test) => {
        const { window, mountBoundFormField } = await environment(test);
        const { owner, loaded } = createOwner('rec_ai_first', envelope);
        const binding = owner.field(id);
        const { owner: nextOwner } = createOwner('rec_ai_second', newEnvelope);
        test.after(() => {
            owner.destroy();
            nextOwner.destroy();
        });
        const changed = () => assert.fail('Readonly presentation cannot edit.');
        const mount = (
            current: FormFieldBinding,
            direct = true,
            existing = true,
            language: 'en' | 'fr' | 'de' = 'en'
        ) =>
            mountBoundFormField(
                current,
                aiSchema,
                changed,
                undefined,
                undefined,
                undefined,
                direct,
                undefined,
                language,
                existing
            );
        const live = mount(binding);
        test.after(() => live.destroy());
        window.document.body.append(live.node);
        const paragraph = live.node.querySelector(`p[data-field-id="${id}"]`);
        assert.ok(paragraph);
        assert.equal(paragraph.textContent, supplied);
        assert.equal(live.node.inert, false);
        assert.equal(live.editable, false);
        assert.equal(
            live.node.querySelector('input, textarea, button, a, strong'),
            null
        );
        assert.equal(
            live.node.querySelector('.starter-readonly-ai-title')?.textContent,
            'AI output'
        );
        assert.deepEqual(binding.getSnapshot().value, envelope);

        // Model accepted value/policy notifications independent of the draft revision.
        const initial = binding.getSnapshot();
        assert.ok(initial.field);
        let state = initial;
        const listeners = new Set<(state: FormFieldSnapshot) => void>();
        const presentationBinding: FormFieldBinding = {
            ...binding,
            getSnapshot: () => state,
            setValue: changed,
            subscribe(listener) {
                listeners.add(listener);
                listener(state);
                return () => listeners.delete(listener);
            },
        };
        const publish = (patch: Partial<FormFieldSnapshot>) => {
            state = { ...initial, ...patch };
            assert.equal(state.revision, initial.revision);
            for (const listener of listeners) listener(state);
        };
        const updated = mount(presentationBinding);
        test.after(() => updated.destroy());
        const answer = updated.node.querySelector(`p[data-field-id="${id}"]`);
        assert.ok(answer);
        const inline = updated.node.querySelector('[role="status"]');
        assert.ok(inline);
        const raw = 'Synthetic AI validation';
        const generic = 'This field needs attention before saving.';
        const validation = [
            { fieldId: id, fieldTitle: 'AI output', errorMessage: raw },
        ];
        assert.equal(updated.node.getAttribute('aria-busy'), 'false');
        publish({ value: newEnvelope, pending: true });
        assert.equal(answer.textContent, 'Replacement answer');
        assert.equal(updated.node.getAttribute('aria-busy'), 'true');
        assert.equal(inline.textContent, '');
        publish({ value: newEnvelope, validation });
        assert.equal(updated.node.getAttribute('aria-busy'), 'false');
        assert.equal(inline.textContent, raw);
        assert.equal(updated.canPresentValidationDetails?.(state), true);
        for (const state of [
            'empty',
            'loading',
            'generated',
            'error',
            'legacy',
        ] as const) {
            for (const isStale of [false, true]) {
                publish({
                    value: {
                        state,
                        isStale,
                        value: supplied,
                        errorType: 'private-state-detail',
                    } as AirtableValue,
                });
                assert.equal(answer.textContent, supplied);
            }
        }
        for (const value of [
            undefined,
            null,
            { ...envelope, value: '' },
            { state: 'empty' },
            { state: 'generated', value: null },
        ]) {
            publish({ value: value as AirtableValue });
            assert.equal(answer.textContent, 'No Value');
        }
        for (const [language, expected] of [
            ['fr', 'Pas de Valeur'],
            ['de', ''],
        ] as const) {
            const localized = mount(presentationBinding, true, true, language);
            publish({ value: null });
            assert.equal(
                localized.node.querySelector('p[data-field-id]')?.textContent,
                expected
            );
            publish({});
            assert.equal(
                localized.node.querySelector('p[data-field-id]')?.textContent,
                supplied
            );
            localized.destroy();
        }
        publish({ value: { ...envelope, value: ' \n  ' } });
        assert.equal(answer.textContent, ' \n  ');
        publish({ value: { ...envelope, error: 'Literal envelope' } });
        assert.equal(answer.textContent, 'Literal envelope');
        for (const value of [
            42,
            'unexpected scalar',
            { state: 'generated', value: 12 },
            { error: 'private error' },
            { state: 'error', error: 'private error' },
            { ...envelope, error: 42 },
            { ...envelope, specialValue: 'Infinity' },
        ]) {
            publish({
                value: value as AirtableValue,
                error: 'private binding detail',
            });
            assert.equal(answer.textContent, 'Value unavailable');
            assert.equal(inline.textContent, generic);
            assert.equal(updated.canPresentValidationDetails?.(state), false);
            assert.doesNotMatch(
                updated.node.textContent,
                /private|unexpected|Infinity/
            );
        }

        const guarded = {
            state: 'generated',
            get value(): string {
                return assert.fail('A masked or inaccessible value was read.');
            },
        } as AirtableValue;
        const field = initial.field;
        for (const flag of ['obscurePassword', 'maskPasswordOnLoginScreen']) {
            publish({
                value: guarded,
                validation,
                field: {
                    ...field,
                    schema: { ...aiSchema, miniExtConfig: { [flag]: true } },
                },
            });
            assert.equal(answer.textContent, '••••••••');
            assert.equal(inline.textContent, generic);
            assert.equal(updated.canPresentValidationDetails?.(state), false);
        }
        for (const patch of [
            { field: null },
            { field: { ...field, fieldId: 'fld_other' } },
            { field: { ...field, fieldType: 'formula' } },
            {
                field: {
                    ...field,
                    schema: {
                        ...aiSchema,
                        airtableField: {
                            ...aiSchema.airtableField,
                            id: 'fld_other',
                        },
                    },
                },
            },
            {
                field: {
                    ...field,
                    schema: {
                        ...aiSchema,
                        airtableField: {
                            ...aiSchema.airtableField,
                            isComputed: false,
                        },
                    },
                },
            },
            { readOnly: false, canEdit: true },
        ] satisfies Partial<FormFieldSnapshot>[]) {
            publish({ ...patch, value: guarded, validation });
            assert.equal(answer.textContent, 'Value unavailable');
            assert.equal(inline.textContent, generic);
            assert.equal(updated.canPresentValidationDetails?.(state), false);
        }
        publish({
            visibility: { type: 'hidden', diagnostics: [] },
            value: guarded,
            validation,
        });
        assert.equal(answer.textContent, '');
        assert.equal(inline.textContent, '');
        assert.equal(updated.node.hidden, true);
        assert.equal(updated.canPresentValidationDetails?.(state), false);
        publish({ retired: true, value: guarded, validation });
        assert.equal(answer.textContent, '');
        assert.equal(inline.textContent, '');
        assert.equal(updated.canPresentValidationDetails?.(state), false);

        for (const [direct, existing] of [
            [false, true],
            [true, false],
        ]) {
            const other = mount(binding, direct, existing);
            assert.equal(other.node.querySelector('p[data-field-id]'), null);
            assert.equal(
                other.node.querySelector('textarea')?.value,
                JSON.stringify(envelope, null, 2)
            );
            other.destroy();
        }

        owner.destroy();
        assert.equal(binding.getSnapshot().retired, true);
        assert.equal(paragraph.textContent, '');
        assert.equal(live.node.hidden, true);
        const next = mount(nextOwner.field(id));
        test.after(() => next.destroy());
        assert.equal(
            next.node.querySelector('p[data-field-id]')?.textContent,
            'Replacement answer'
        );
        assert.equal(paragraph.textContent, '');
        assert.deepEqual(loaded.payload.formRecord.data[id], envelope);

        publish({ pending: true, validation });
        assert.equal(answer.textContent, supplied);
        assert.equal(inline.textContent, raw);
        updated.destroy();
        assert.equal(answer.textContent, '');
        assert.equal(inline.textContent, '');
        assert.equal(updated.node.getAttribute('aria-busy'), 'false');
        assert.equal(updated.canPresentValidationDetails?.(state), false);
        assert.equal(listeners.size, 0);
    });
});

it('refreshes a read-only root Form creator without editing the neighboring draft', async (test) => {
    const { window, mountBoundFormField } = await environment(test);
    const id = 'fld_creator';
    const schema = {
        fieldType: 'createdBy',
        airtableField: {
            id,
            name: 'Record creator',
            description: null,
            isComputed: true,
            isPrimaryField: false,
            config: { type: 'createdBy', options: { choices: [] } },
        },
        miniExtConfig: {},
    } satisfies RuntimeFieldSchema;
    const actor = {
        id: 'usr_synthetic',
        name: '<Literal creator>',
        email: 'creator@example.invalid',
        profilePicUrl: '/synthetic-avatar.png',
    };
    const loaded = loadedForm();
    const title = loaded.payload.fieldIdsToSchemas.fld_title!;
    loaded.payload.fieldIdsInForm = [id, 'fld_title'];
    loaded.payload.fieldIdsToSchemas = { [id]: schema, fld_title: title };
    loaded.payload.fieldNamesToSchemas = {
        'Record creator': schema,
        Title: title,
    };
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_creator',
        tableId: 'table_projects',
        data: { [id]: actor, fld_title: 'Keep draft' },
    };
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: async () => assert.fail('Unexpected transport'),
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'rec_creator', revision: 0 }),
    });
    test.after(() => owner.destroy());
    const nameBinding = owner.field('fld_title');
    const name = mountBoundFormField(nameBinding, title, () => {});
    test.after(() => name.destroy());
    assert.ok(name.plainTextInput);
    name.plainTextInput.value = 'Edited creator draft';
    name.plainTextInput.dispatchEvent(new window.Event('input'));
    const draft = owner.controller.getState().draft;
    assert.deepEqual(draft?.dirtyFieldIds, ['fld_title']);
    assert.equal(draft?.data.fld_title, 'Edited creator draft');
    const bound = owner.field(id);
    const initial = bound.getSnapshot();
    const field = initial.field;
    assert.ok(field);

    // Independently deliver accepted presentation snapshots at this draft revision.
    const listeners = new Set<(snapshot: FormFieldSnapshot) => void>();
    let snapshot = initial;
    const readOnly = () => assert.fail('The creator must not write');
    const control = mountBoundFormField(
        {
            ...bound,
            getSnapshot: () => snapshot,
            setValue: readOnly,
            subscribe(listener: (snapshot: FormFieldSnapshot) => void) {
                listeners.add(listener);
                listener(snapshot);
                return () => listeners.delete(listener);
            },
        },
        schema,
        readOnly,
        undefined,
        undefined,
        undefined,
        true,
        undefined,
        'en',
        true
    );
    test.after(() => control.destroy());
    window.document.body.append(control.node, name.node);
    const answer = control.node.querySelector(`p[data-field-id="${id}"]`);
    assert.ok(answer);
    assert.equal(answer.textContent, actor.name);
    assert.equal(control.editable, false);
    assert.equal(control.read(), null);
    assert.equal(
        control.node.querySelector('input, textarea, img, button, a'),
        null
    );

    const publish = (patch: Partial<FormFieldSnapshot>, text: string) => {
        snapshot = Object.defineProperties(
            { ...initial },
            Object.getOwnPropertyDescriptors(patch)
        );
        for (const listener of listeners) listener(snapshot);
        assert.equal(answer.textContent, text);
        assert.equal(snapshot.revision, nameBinding.getSnapshot().revision);
        assert.equal(name.plainTextInput?.value, 'Edited creator draft');
        assert.deepEqual(owner.controller.getState().draft, draft);
    };
    const replacement = {
        ...actor,
        id: 'usr_second',
        name: 'Replacement creator',
    };
    publish({ value: replacement }, replacement.name);
    publish({ value: { ...replacement, name: '' } }, actor.email);
    publish(
        { value: { id: replacement.id, email: actor.email } as AirtableValue },
        actor.email
    );
    for (const value of [
        { name: 'Missing ID', email: actor.email },
        { ...actor, id: 42 },
        { id: actor.id, name: 'Missing email' },
        { ...actor, email: false },
        [actor],
    ])
        publish({ value: value as AirtableValue }, 'Value unavailable');
    const concealed = {
        get value(): AirtableValue {
            return assert.fail('An unavailable creator value was read');
        },
    };
    const maskedConfig = { title: 'Record creator', obscurePassword: true };
    publish({ value: replacement }, replacement.name);
    publish(
        {
            field: {
                ...field,
                schema: { ...schema, miniExtConfig: maskedConfig },
            },
            get value() {
                return concealed.value;
            },
        },
        '••••••••'
    );
    publish(
        {
            visibility: { type: 'hidden', diagnostics: [] },
            get value() {
                return concealed.value;
            },
        },
        ''
    );
    assert.equal(control.node.hidden, true);
    assert.equal(control.node.inert, true);
    publish(
        { field: { ...field, fieldId: 'fld_other' }, value: replacement },
        ''
    );
    publish({ retired: true, value: replacement }, '');
    publish({ value: replacement }, replacement.name);
    control.destroy();
    assert.equal(answer.textContent, '');
    assert.equal(listeners.size, 0);
});

it('shows only the current stored last modifier in the existing-record root Form', async (test) => {
    const { window, mountBoundFormField } = await environment(test);
    const id = 'fld_modifier';
    const offered = {
        id: 'usr_offered',
        name: 'Offered actor',
        email: 'offered@example.invalid',
    };
    const retired = {
        id: 'usr_retired',
        name: '<Stored retired actor>',
        email: 'retired@example.invalid',
    };
    const schema = {
        fieldType: 'lastModifiedBy',
        airtableField: {
            id,
            name: 'Last modified by',
            description: null,
            isComputed: true,
            isPrimaryField: false,
            config: { type: 'lastModifiedBy', options: { choices: [offered] } },
        },
        miniExtConfig: {},
    } satisfies RuntimeFieldSchema;
    const loaded = loadedForm();
    const title = loaded.payload.fieldIdsToSchemas.fld_title!;
    loaded.payload.fieldIdsInForm = [id, 'fld_title'];
    loaded.payload.fieldIdsToSchemas = { [id]: schema, fld_title: title };
    loaded.payload.fieldNamesToSchemas = {
        'Last modified by': schema,
        Title: title,
    };
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_modifier',
        tableId: 'table_projects',
        data: { [id]: retired, fld_title: 'Keep draft' },
    };
    const unexpected = () =>
        assert.fail(
            'The last modifier cannot be edited or dispatch transport.'
        );
    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: unexpected,
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'rec_modifier', revision: 0 }),
    });
    test.after(() => owner.destroy());
    const bound = owner.field(id);
    const initial = bound.getSnapshot();
    const field = initial.field;
    assert.ok(field);
    const mount = (binding: FormFieldBinding, root = true, edit = true) =>
        mountBoundFormField(
            binding,
            schema,
            unexpected,
            undefined,
            unexpected,
            unexpected,
            root,
            undefined,
            'en',
            edit
        );

    let state = initial;
    const listeners = new Set<(value: FormFieldSnapshot) => void>();
    const control = mount({
        ...bound,
        getSnapshot: () => state,
        setValue: unexpected,
        subscribe(listener) {
            listeners.add(listener);
            listener(state);
            return () => listeners.delete(listener);
        },
    });
    test.after(() => control.destroy());
    const note = mountBoundFormField(owner.field('fld_title'), title, () => {});
    test.after(() => note.destroy());
    window.document.body.append(control.node, note.node);
    const answer = (control.node as HTMLDivElement).querySelector(
        'p[data-field-id]'
    );
    assert.ok(answer);
    assert.equal(answer.textContent, retired.name);
    assert.equal(
        control.node.firstElementChild?.textContent,
        'Last modified by'
    );
    assert.equal(control.editable, false);
    assert.deepEqual(control.read(), retired);
    assert.equal(
        control.node.querySelector(
            'input, textarea, select, button, a, [tabindex], [contenteditable]'
        ) === null,
        true
    );
    assert.equal(control.node.outerHTML.includes(retired.email), false);
    assert.equal(control.node.outerHTML.includes(retired.id), false);
    assert.equal(answer.children.length, 0);

    assert.ok(note.plainTextInput);
    note.plainTextInput.value = 'Edited adjacent draft';
    note.plainTextInput.dispatchEvent(new window.Event('input'));
    const expectedDraft = {
        data: { [id]: retired, fld_title: 'Edited adjacent draft' },
        dirtyFieldIds: ['fld_title'],
    };
    const publish = (patch: Partial<FormFieldSnapshot>, text: string) => {
        state = Object.defineProperties(
            { ...initial },
            Object.getOwnPropertyDescriptors(patch)
        );
        for (const listener of listeners) listener(state);
        assert.equal(answer.textContent, text);
        assert.equal(note.plainTextInput.value, 'Edited adjacent draft');
        assert.deepEqual(owner.controller.getState().draft, expectedDraft);
    };
    publish({ value: offered }, offered.name);
    publish({ value: { ...retired, name: '' } }, '');
    publish(
        { value: { ...retired, name: 42 } as unknown as AirtableValue },
        ''
    );
    const concealed = {
        get value(): AirtableValue {
            return assert.fail('A concealed modifier was read.');
        },
    };
    for (const mask of ['obscurePassword', 'maskPasswordOnLoginScreen'])
        publish(
            {
                field: {
                    ...field,
                    schema: { ...schema, miniExtConfig: { [mask]: true } },
                },
                get value() {
                    return concealed.value;
                },
            },
            '••••••••'
        );
    publish(
        {
            visibility: { type: 'hidden', diagnostics: [] },
            get value() {
                return concealed.value;
            },
        },
        ''
    );
    assert.equal(control.node.hidden, true);
    assert.equal(control.node.inert, true);
    publish(
        {
            field: { ...field, fieldId: 'fld_other' },
            get value() {
                return concealed.value;
            },
        },
        ''
    );
    publish(
        {
            retired: true,
            get value() {
                return concealed.value;
            },
        },
        ''
    );
    assert.equal(control.node.hidden, true);
    assert.equal(control.node.inert, true);
    control.destroy();
    assert.equal(listeners.size, 0);

    for (const [root, edit] of [
        [false, true],
        [true, false],
    ]) {
        const other = mount(bound, root, edit);
        assert.equal(
            other.node.querySelector('p[data-field-id]') === null,
            true
        );
        assert.equal(
            other.node.querySelector('textarea')?.value,
            JSON.stringify(retired, null, 2)
        );
        other.destroy();
    }
    assert.deepEqual(owner.controller.getState().draft, expectedDraft);
});

it('removes one native collaborator through the current root Form binding', async (test) => {
    const { window, mountBoundFormField } = await environment(test);
    const id = 'fld_people';
    const actors = [
        {
            id: 'usr_a',
            name: 'Allowed Collaborator',
            email: 'a@example.invalid',
        },
        {
            id: 'usr_b',
            name: '<Literal collaborator>',
            email: 'b@example.invalid',
            profilePicUrl: '/synthetic-avatar.png',
            extra: { supplied: true },
        },
    ];
    const schema = {
        fieldType: 'multipleCollaborators',
        airtableField: {
            id,
            name: 'Collaborators',
            description: null,
            isPrimaryField: false,
            isComputed: false,
            config: {
                type: 'multipleCollaborators',
                options: { choices: actors },
            },
        },
        miniExtConfig: { readOnly: false },
    } satisfies RuntimeFieldSchema;
    const loaded = loadedForm();
    loaded.payload.fieldIdsInForm = [id, 'fld_title'];
    loaded.payload.fieldIdsToSchemas[id] = schema;
    loaded.payload.fieldNamesToSchemas.Collaborators = schema;
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_people',
        tableId: 'table_projects',
        data: { [id]: actors, fld_title: 'Keep draft' },
    };
    let visible = true;
    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: async () => assert.fail('Unexpected transport'),
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'rec_people', revision: 0 }),
        canWriteField: (fieldId) => fieldId !== id || visible,
    });
    test.after(() => owner.destroy());
    const title = mountBoundFormField(
        owner.field('fld_title'),
        loaded.payload.fieldIdsToSchemas.fld_title!,
        () => {}
    );
    test.after(() => title.destroy());
    assert.ok(title.plainTextInput);
    title.plainTextInput.value = 'Edited adjacent draft';
    title.plainTextInput.dispatchEvent(new window.Event('input'));
    const form = window.document.createElement('form');
    form.addEventListener('submit', () => assert.fail('Unexpected submit'));
    let changes = 0;
    let beforeChange = () => {};
    let currentConfig: RuntimeFieldSchema['miniExtConfig'] =
        schema.miniExtConfig;
    const binding = owner.field(id);
    // Drive accepted presentation changes while keeping the real draft writer.
    const presented = (state: FormFieldSnapshot): FormFieldSnapshot =>
        state.field === null
            ? state
            : {
                  ...state,
                  field: {
                      ...state.field,
                      schema: {
                          ...schema,
                          miniExtConfig: currentConfig,
                      } as RuntimeFieldSchema,
                  },
              };
    const controlBinding: FormFieldBinding = {
        ...binding,
        getSnapshot: () => presented(binding.getSnapshot()),
        subscribe: (listener) =>
            binding.subscribe((state) => listener(presented(state))),
    };
    const control = mountBoundFormField(
        controlBinding,
        schema,
        () => changes++,
        undefined,
        () => beforeChange(),
        (error: unknown) => {
            throw error;
        },
        true,
        undefined,
        'en',
        true
    );
    test.after(() => control.destroy());
    form.append(control.node, title.node);
    window.document.body.append(form);
    const node = control.node as HTMLDivElement;
    const names = () =>
        Array.from(node.querySelectorAll('li'), (item) => item.textContent);
    const buttons = () =>
        Array.from(
            node.querySelectorAll<HTMLButtonElement>(
                'button[aria-label^="Remove collaborator "]'
            )
        );
    assert.deepEqual(
        names(),
        actors.map(({ name }) => name)
    );
    assert.equal(control.node.querySelector('img, em'), null);
    const [removeA, oldRemoveB] = buttons();
    assert.ok(removeA && oldRemoveB);
    assert.equal(
        removeA.getAttribute('aria-label'),
        'Remove collaborator Allowed Collaborator'
    );
    assert.equal(removeA.type, 'button');
    const before = owner.controller.getState().draftRevision!;
    removeA.click();
    assert.equal(changes, 1);
    assert.equal(owner.controller.getState().draftRevision, before + 1);
    assert.deepEqual(names(), [actors[1]!.name]);
    const expected = {
        data: { [id]: [actors[1]], fld_title: 'Edited adjacent draft' },
        dirtyFieldIds: ['fld_title', id],
    };
    assert.deepEqual(owner.controller.getState().draft, expected);
    // A retained button from the previous list cannot remove the survivor.
    oldRemoveB.click();
    assert.equal(changes, 1);
    const [removeB] = buttons();
    assert.ok(removeB);
    beforeChange = () => {
        const masked = { readOnly: false, obscurePassword: true };
        currentConfig = masked;
        owner.refresh();
    };
    removeB.click();
    assert.deepEqual(names(), []);
    assert.deepEqual(buttons(), []);
    assert.match(control.node.textContent, /••••••••/);
    currentConfig = { readOnly: true };
    owner.refresh();
    assert.deepEqual(names(), [actors[1]!.name]);
    assert.deepEqual(buttons(), []);
    currentConfig = schema.miniExtConfig;
    owner.refresh();
    visible = false;
    owner.refresh();
    assert.equal(control.node.hidden, true);
    assert.deepEqual(names(), []);
    assert.equal(title.plainTextInput.value, 'Edited adjacent draft');
    assert.equal(owner.controller.getState().draftRevision, before + 1);
    assert.equal(changes, 1);
    assert.deepEqual(owner.controller.getState().draft, expected);
    owner.destroy();
    assert.deepEqual(buttons(), []);
    control.destroy();
});

it('clears and chooses one native person through the current root Form binding', async (test) => {
    const { window, mountBoundFormField } = await environment(test);
    const id = 'fld_assigned';
    const first = {
        id: 'usr_a',
        name: 'Allowed A',
        email: 'a@example.invalid',
    };
    const second = {
        id: 'usr_b',
        name: 'Allowed B',
        email: 'b@example.invalid',
    };
    const retired = {
        id: 'usr_c',
        name: 'Retired C',
        email: 'c@example.invalid',
    };
    const schema = {
        fieldType: 'singleCollaborator',
        airtableField: {
            id,
            name: 'Assigned collaborator',
            description: null,
            isPrimaryField: false,
            isComputed: false,
            config: {
                type: 'singleCollaborator',
                options: { choices: [first, second] },
            },
        },
        miniExtConfig: {},
    } satisfies RuntimeFieldSchema;
    const loaded = loadedForm();
    loaded.payload.fieldIdsInForm = [id, 'fld_title'];
    loaded.payload.fieldIdsToSchemas[id] = schema;
    loaded.payload.fieldNamesToSchemas['Assigned collaborator'] = schema;
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_people',
        tableId: 'table_projects',
        data: { [id]: retired, fld_title: 'Keep draft' },
    };
    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: async () => assert.fail('Unexpected transport'),
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'rec_people', revision: 0 }),
    });
    test.after(() => owner.destroy());
    const binding = owner.field(id);
    let changes = 0;
    const control = mountBoundFormField(
        binding,
        schema,
        () => changes++,
        undefined,
        undefined,
        undefined,
        true,
        undefined,
        'en',
        true
    );
    test.after(() => control.destroy());
    const form = window.document.createElement('form');
    form.addEventListener('submit', () => assert.fail('Unexpected submit'));
    form.append(control.node);
    window.document.body.append(form);
    const actions = () => [...control.node.querySelectorAll('button')];
    const add = actions().find(
        (button) => button.textContent === 'Choose collaborator'
    );
    const remove = actions().find(
        (button) =>
            button.getAttribute('aria-label') ===
            'Remove collaborator Retired C'
    );
    const search = control.node.querySelector(
        'input[type="search"]'
    ) as HTMLInputElement | null;
    assert.ok(add && remove && search);
    assert.equal(add.hidden, true);
    assert.equal(control.node.querySelector('li')?.textContent, 'Retired C');
    remove.click();
    assert.equal(binding.getSnapshot().value, null);
    assert.equal(window.document.activeElement, add);
    assert.equal(add.hidden, false);
    add.click();
    const offered = () =>
        actions().filter((button) =>
            button.closest('.starter-collaborator-options')
        );
    assert.deepEqual(
        offered().map((button) => button.textContent),
        ['Allowed A · a@example.invalid', 'Allowed B · b@example.invalid']
    );
    search.dispatchEvent(
        new window.KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        })
    );
    assert.equal(binding.getSnapshot().value, null);
    assert.equal(window.document.activeElement, add);
    assert.equal(add.getAttribute('aria-expanded'), 'false');
    add.click();
    search.value = first.email;
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    const [choice] = offered();
    assert.equal(offered().length, 1);
    assert.ok(choice);
    choice.click();
    assert.equal(changes, 2);
    assert.deepEqual(owner.controller.getState().draft, {
        data: { [id]: first, fld_title: 'Keep draft' },
        dirtyFieldIds: [id],
    });
    remove.click();
    choice.click();
    assert.equal(changes, 2);
});

it('adds only a current offered collaborator through the existing root Form binding', async (test) => {
    const { window, mountBoundFormField } = await environment(test);
    const id = 'fld_people';
    const first = {
        id: 'usr_allowed',
        name: 'Allowed Collaborator',
        email: 'initial@example.invalid',
    };
    const second = {
        id: 'usr_second_allowed',
        name: 'Second Allowed Collaborator',
        email: 'second-allowed@example.invalid',
        profilePicUrl: 'https://avatars.example.invalid/old',
    };
    const replacement = {
        ...second,
        name: '<Current Collaborator>',
        email: 'current@example.invalid',
        profilePicUrl: 'https://avatars.example.invalid/current',
        extra: { supplied: true },
    };
    const retainedFirst = {
        ...first,
        profilePicUrl: 'https://avatars.example.invalid/retained',
    };
    const schema = {
        fieldType: 'multipleCollaborators',
        airtableField: {
            id,
            name: 'Collaborators',
            description: null,
            isPrimaryField: false,
            isComputed: false,
            config: {
                type: 'multipleCollaborators',
                options: { choices: [first, second] },
            },
        },
        miniExtConfig: { readOnly: false },
    } satisfies RuntimeFieldSchema;
    const loaded = loadedForm();
    loaded.payload.hasParentExtension = false;
    loaded.payload.fieldIdsInForm = [id, 'fld_title'];
    loaded.payload.fieldIdsToSchemas[id] = schema;
    loaded.payload.fieldNamesToSchemas.Collaborators = schema;
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_people',
        tableId: 'table_projects',
        data: { [id]: [], fld_title: 'Keep draft' },
    };
    let requests = 0;
    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: async () => {
                requests++;
                assert.fail('Unexpected transport');
            },
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'rec_people', revision: 0 }),
    });
    test.after(() => owner.destroy());
    const title = mountBoundFormField(
        owner.field('fld_title'),
        loaded.payload.fieldIdsToSchemas.fld_title!,
        () => {}
    );
    test.after(() => title.destroy());
    assert.ok(title.plainTextInput);
    title.plainTextInput.value = 'Edited adjacent draft';
    title.plainTextInput.dispatchEvent(new window.Event('input'));

    let currentSchema: RuntimeFieldSchema = schema;
    let overrides: Partial<Pick<FormFieldSnapshot, 'retired' | 'visibility'>> =
        {};
    let beforeChange = () => {};
    let changes = 0;
    const writes: AirtableValue[] = [];
    const binding = owner.field(id);
    const presented = (state: FormFieldSnapshot): FormFieldSnapshot => ({
        ...state,
        ...overrides,
        field: state.field && { ...state.field, schema: currentSchema },
    });
    const controlBinding: FormFieldBinding = {
        ...binding,
        getSnapshot: () => presented(binding.getSnapshot()),
        subscribe: (listener) =>
            binding.subscribe((state) => listener(presented(state))),
        setValue(value) {
            writes.push(value);
            return binding.setValue(value);
        },
    };
    const control = mountBoundFormField(
        controlBinding,
        schema,
        () => changes++,
        undefined,
        () => beforeChange(),
        (error: unknown) => {
            throw error;
        },
        true,
        undefined,
        'en',
        true
    );
    test.after(() => control.destroy());
    const form = window.document.createElement('form');
    let submissions = 0;
    form.addEventListener('submit', (event: Event) => {
        event.preventDefault();
        submissions++;
    });
    form.append(control.node, title.node);
    window.document.body.append(form);
    const node = control.node as HTMLDivElement;
    const visible = (element: HTMLElement) => !element.closest('[hidden]');
    const buttons = () =>
        Array.from(node.querySelectorAll('button')).filter(visible);
    const showAdd = () =>
        buttons().find(
            (button) =>
                (button.getAttribute('aria-label') ?? button.textContent) ===
                'Add collaborator'
        );
    const searchInput = () =>
        Array.from(node.querySelectorAll('input')).find(visible);
    const search = (query: string) => {
        if (!searchInput()) {
            const add = showAdd();
            assert.ok(add);
            assert.equal(add.type, 'button');
            add.click();
        }
        const input = searchInput();
        assert.ok(input);
        input.value = query;
        input.dispatchEvent(new window.Event('input', { bubbles: true }));
        return input;
    };
    const options = () =>
        buttons().filter((button) =>
            button.textContent.includes('@example.invalid')
        );
    const pick = (name: string, email: string) => {
        const [option] = options();
        assert.equal(options().length, 1);
        assert.ok(option);
        assert.ok(option.textContent.includes(name));
        assert.ok(option.textContent.includes(email));
        assert.equal(option.type, 'button');
        return option;
    };
    const selected = () =>
        Array.from(
            node.querySelectorAll(`[data-field-id="${id}"] li`),
            (item) => item.textContent
        );
    const keydown = (target: HTMLElement, key: string, repeat = false) => {
        const event = new window.KeyboardEvent('keydown', {
            key,
            repeat,
            bubbles: true,
            cancelable: true,
        });
        target.dispatchEvent(event);
        return event;
    };

    assert.deepEqual(selected(), []);
    const input = search('not-offered@example.invalid');
    assert.equal(
        input.getAttribute('aria-label') ?? input.labels?.[0]?.textContent,
        'Search collaborators'
    );
    assert.equal(window.document.activeElement, input);
    assert.deepEqual(options(), []);
    assert.equal(keydown(input, 'Enter').defaultPrevented, true);
    keydown(input, 'Escape');
    assert.equal(searchInput(), undefined);
    assert.equal(window.document.activeElement, showAdd());
    assert.deepEqual(writes, []);

    search('INITIAL@EXAMPLE.INVALID');
    const firstOption = pick(first.name, first.email);
    firstOption.focus();
    assert.equal(keydown(firstOption, 'Enter').defaultPrevented, false);
    // Happy DOM does not synthesize the native button click from Enter.
    firstOption.click();
    assert.deepEqual(selected(), [first.name]);
    assert.deepEqual(writes, [[first]]);
    assert.equal(changes, 1);
    const focusedAdd = showAdd();
    assert.ok(focusedAdd);
    assert.equal(window.document.activeElement, focusedAdd);
    assert.equal(searchInput(), undefined);
    assert.equal(keydown(focusedAdd, 'Enter', true).defaultPrevented, true);
    assert.equal(searchInput(), undefined);
    assert.deepEqual(writes, [[first]]);
    assert.equal(keydown(focusedAdd, 'Enter').defaultPrevented, false);
    focusedAdd.click();
    assert.equal(window.document.activeElement, searchInput());
    search(first.email);
    assert.deepEqual(options(), []);
    search('sEcOnD AlLoWeD');
    pick(second.name, second.email);
    search('SECOND-ALLOWED@EXAMPLE.INVALID');
    pick(second.name, second.email);

    const retiredBy = [
        () => {
            const masked = { readOnly: false, obscurePassword: true };
            currentSchema = {
                ...schema,
                miniExtConfig: masked,
            };
            owner.refresh();
            assert.match(node.textContent, /••••••••/);
        },
        () => {
            currentSchema = { ...schema, miniExtConfig: { readOnly: true } };
            owner.refresh();
        },
        () => {
            overrides = { visibility: { type: 'hidden', diagnostics: [] } };
            owner.refresh();
        },
        () => control.setActive(false),
        () => {
            overrides = { retired: true };
            owner.refresh();
        },
    ];
    for (const retire of retiredBy) {
        search(second.email);
        const staleOption = pick(second.name, second.email);
        beforeChange = retire;
        staleOption.click();
        assert.equal(showAdd(), undefined);
        assert.equal(searchInput(), undefined);
        assert.deepEqual(writes, [[first]]);
        assert.equal(changes, 1);
        currentSchema = schema;
        overrides = {};
        beforeChange = () => {};
        control.setActive(true);
        owner.refresh();
        staleOption.click();
        assert.deepEqual(writes, [[first]]);
    }

    search(second.email);
    const staleOption = pick(second.name, second.email);
    beforeChange = () => {
        // The current identity remains offered, but its button describes an
        // earlier object. Leave that button attached to test the fresh read.
        currentSchema = {
            ...schema,
            airtableField: {
                ...schema.airtableField,
                config: {
                    ...schema.airtableField.config,
                    options: { choices: [first, replacement] },
                },
            },
        };
    };
    staleOption.click();
    assert.deepEqual(writes, [[first]]);
    assert.equal(changes, 1);
    beforeChange = () => {};
    search(second.email);
    assert.deepEqual(options(), []);
    search(replacement.email);
    beforeChange = () => {
        assert.equal(binding.setValue([retainedFirst]).accepted, true);
    };
    const currentOption = pick(replacement.name, replacement.email);
    currentOption.click();
    currentOption.click();
    assert.deepEqual(selected(), [first.name, replacement.name]);
    assert.deepEqual(writes, [[first], [retainedFirst, replacement]]);
    assert.equal(changes, 2);
    assert.deepEqual(owner.controller.getState().draft, {
        data: {
            [id]: [retainedFirst, replacement],
            fld_title: 'Edited adjacent draft',
        },
        dirtyFieldIds: ['fld_title', id],
    });
    assert.equal(title.plainTextInput.value, 'Edited adjacent draft');
    assert.equal(node.querySelector('img'), null);
    assert.equal(submissions, 0);
    assert.equal(requests, 0);
    control.destroy();
    staleOption.click();
    assert.equal(changes, 2);
});

it('shows only the current unmasked External Sync Source as literal text and safe links', async (test) => {
    const { window, mountBoundFormField } = await environment(test);
    const id = 'fld_external_source_canonical';
    const href = 'https://example.test/source';
    const value = `Unlisted Ω <img src=x> ${href}`;
    const schema = {
        fieldType: 'externalSyncSource',
        airtableField: {
            id,
            name: 'External source',
            description: null,
            isPrimaryField: false,
            isComputed: true,
            config: { type: 'externalSyncSource', options: { choices: [] } },
        },
        miniExtConfig: {},
    } satisfies RuntimeFieldSchema;
    const loaded = loadedForm();
    const noteSchema = loaded.payload.fieldIdsToSchemas.fld_title!;
    loaded.payload.fieldIdsInForm = [id, 'fld_title'];
    loaded.payload.fieldIdsToSchemas[id] = schema;
    loaded.payload.fieldNamesToSchemas['External source'] = schema;
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_source',
        tableId: 'table_projects',
        data: { [id]: value, fld_title: 'Keep draft' },
    };
    const unexpected = () =>
        assert.fail('A source link cannot mutate the Form');
    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: unexpected,
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'rec_source', revision: 0 }),
    });
    test.after(() => owner.destroy());
    const note = mountBoundFormField(
        owner.field('fld_title'),
        noteSchema,
        () => {}
    );
    test.after(() => note.destroy());
    assert.ok(note.plainTextInput);
    note.plainTextInput.value = 'Edited adjacent draft';
    note.plainTextInput.dispatchEvent(new window.Event('input'));
    const draft = owner.controller.getState().draft;
    assert.deepEqual(draft?.dirtyFieldIds, ['fld_title']);
    assert.equal(draft?.data[id], value);
    const bound = owner.field(id);
    const initial = bound.getSnapshot();
    const field = initial.field;
    assert.ok(field);
    let snapshot = initial;
    const listeners = new Set<(state: FormFieldSnapshot) => void>();
    const presentation: FormFieldBinding = {
        ...bound,
        getSnapshot: () => snapshot,
        setValue: unexpected,
        subscribe(listener) {
            listeners.add(listener);
            listener(snapshot);
            return () => listeners.delete(listener);
        },
    };
    const control = mountBoundFormField(
        presentation,
        schema,
        unexpected,
        undefined,
        unexpected,
        unexpected,
        true,
        undefined,
        'en',
        true
    );
    test.after(() => control.destroy());
    window.document.body.append(control.node, note.node);
    const answer = (control.node as HTMLDivElement).querySelector(
        `p[data-field-id="${id}"]`
    );
    assert.ok(answer);
    const link = answer.querySelector('a');
    assert.ok(link);
    assert.equal(answer.textContent, value);
    assert.equal(answer.querySelector('img, textarea'), null);
    assert.equal(link.getAttribute('href'), href);
    assert.equal(link.target, '_blank');
    assert.equal(link.rel, 'noopener noreferrer');
    const publish = (patch: Partial<FormFieldSnapshot>) => {
        snapshot = Object.defineProperties(
            { ...initial },
            Object.getOwnPropertyDescriptors(patch)
        );
        for (const listener of listeners) listener(snapshot);
        assert.equal(snapshot.revision, initial.revision);
        assert.equal(note.plainTextInput.value, 'Edited adjacent draft');
        assert.deepEqual(owner.controller.getState().draft, draft);
    };
    publish({});
    assert.equal(answer.querySelector('a'), link);
    const masked = { title: 'External source', obscurePassword: true };
    const concealed = () => assert.fail('A concealed source was read');
    publish({
        field: { ...field, schema: { ...schema, miniExtConfig: masked } },
        get value() {
            return concealed();
        },
    });
    assert.equal(answer.textContent, '••••••••');
    assert.equal(answer.querySelector('a'), null);
    assert.equal(link.getAttribute('href'), null);
    publish({});
    const nextLink = answer.querySelector('a');
    assert.ok(nextLink);
    publish({
        visibility: { type: 'hidden', diagnostics: [] },
        get value() {
            return concealed();
        },
    });
    assert.equal(control.node.hidden, true);
    assert.equal(answer.textContent, '');
    assert.equal(nextLink.getAttribute('href'), null);
    for (const plain of [
        'Unlisted Ω <img src=x>',
        'ftp://example.test/source',
        'https://example.test/%0a',
    ]) {
        publish({ value: plain });
        assert.equal(answer.textContent, plain);
        assert.equal(answer.querySelector('a, img'), null);
    }
    publish({});
    const finalLink = answer.querySelector('a');
    assert.ok(finalLink);
    control.destroy();
    assert.equal(finalLink.getAttribute('href'), null);
    assert.equal(answer.textContent, '');
    assert.equal(listeners.size, 0);
});

it('edits and clears only the current writable physical Barcode in a root Edit Form', async (test) => {
    const { window, mountBoundFormField } = await environment(test);
    const id = 'fld_barcode';
    const barcode = {
        text: '00042',
        type: 'qr',
        metadata: { source: 'synthetic' },
    };
    const schema = {
        fieldType: 'barcode',
        airtableField: {
            id,
            name: 'Physical source',
            description: null,
            isPrimaryField: false,
            isComputed: false,
            config: { type: 'barcode', options: null },
        },
        miniExtConfig: {
            title: 'Barcode',
            subtitle: 'Barcode help',
            placeholderText: 'Scan or type',
        },
    } satisfies RuntimeFieldSchema;
    const loaded = loadedForm();
    loaded.payload.fieldIdsInForm = [id, 'fld_title'];
    loaded.payload.fieldIdsToSchemas[id] = schema;
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'synthetic_barcode',
        tableId: 'table_projects',
        data: { [id]: barcode, fld_title: 'Keep sibling value' },
    };

    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: async () => assert.fail('Unexpected Barcode transport'),
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'synthetic_barcode', revision: 0 }),
    });
    test.after(() => owner.destroy());
    const binding = owner.field(id);
    let present = (state: FormFieldSnapshot) => state;
    let beforeChange = () => {};
    let changes = 0;
    const writes: AirtableValue[] = [];
    const live: FormFieldBinding = {
        ...binding,
        getSnapshot: () => present(binding.getSnapshot()),
        subscribe: (listener) =>
            binding.subscribe((state) => listener(present(state))),
        setValue(value) {
            writes.push(value);
            return binding.setValue(value);
        },
    };
    const mount = (
        field: RuntimeFieldSchema,
        directRoot = true,
        existing = true
    ) =>
        mountBoundFormField(
            live,
            field,
            () => changes++,
            undefined,
            () => beforeChange(),
            undefined,
            directRoot,
            undefined,
            'en',
            existing
        );

    const form = window.document.createElement('form');
    form.addEventListener('submit', () => assert.fail('Unexpected submit'));
    window.document.body.append(form);
    const control = mount(schema);
    test.after(() => control.destroy());
    const node: HTMLDivElement = control.node;
    form.append(node);
    const input = () =>
        Array.from(node.querySelectorAll('input')).find(
            (candidate) => candidate.getAttribute('data-field-id') === id
        );
    const clear = () =>
        Array.from(node.querySelectorAll('button')).find(
            (button) =>
                (
                    button.getAttribute('aria-label') ?? button.textContent
                ).trim() === 'Clear'
        );
    const edit = (input: HTMLInputElement, text: string) => {
        input.value = text;
        input.dispatchEvent(new window.Event('input', { bubbles: true }));
        input.dispatchEvent(new window.Event('change', { bubbles: true }));
    };

    const editor = input();
    const clearButton = clear();
    assert.ok(editor && clearButton);
    assert.equal(editor.type, 'text');
    assert.equal(editor.value, barcode.text);
    assert.equal(editor.placeholder, 'Scan or type');
    assert.equal(editor.closest('label')?.textContent.trim(), 'Barcode');
    assert.match(control.node.textContent, /Barcode help/);
    assert.equal(clearButton.type, 'button');
    assert.equal(control.node.querySelector('video, canvas'), null);

    const afterEdit = {
        text: '000429',
        type: 'pdf417',
        metadata: { source: 'current-edit', remaining: [0] },
    };
    beforeChange = () => {
        assert.equal(
            binding.setValue({ ...afterEdit, text: '00042' }).accepted,
            true
        );
    };
    edit(editor, '000429');
    assert.deepEqual(writes, [afterEdit]);
    assert.equal(editor.value, '000429');

    const writable = binding.getSnapshot().field;
    assert.ok(writable);
    const masked = {
        ...writable,
        schema: {
            ...schema,
            miniExtConfig: { ...schema.miniExtConfig, obscurePassword: true },
        },
    };
    const privateValue = { ...afterEdit, text: 'SYNTHETIC_MASKED' };
    beforeChange = () => {
        present = (state) => ({ ...state, field: masked, value: privateValue });
    };
    clearButton.click();
    assert.deepEqual(writes, [afterEdit]);
    assert.equal(changes, 1);
    owner.refresh();
    assert.equal(input(), undefined);
    assert.equal(node.querySelector('textarea')?.value, '••••••••');
    present = (state) => state;
    owner.refresh();
    const currentClear = clear();
    assert.ok(currentClear);

    const afterClear = {
        text: '',
        type: 'code128',
        metadata: { source: 'current-clear', remaining: [false] },
    };
    beforeChange = () => {
        assert.equal(
            binding.setValue({ ...afterClear, text: '000429' }).accepted,
            true
        );
    };
    currentClear.click();
    assert.equal(input()?.value, '');
    assert.deepEqual(writes, [afterEdit, afterClear]);
    assert.equal(changes, 2);
    assert.deepEqual(owner.controller.getState().draft, {
        data: { [id]: afterClear, fld_title: 'Keep sibling value' },
        dirtyFieldIds: [id],
    });

    const original = binding.getSnapshot();
    assert.ok(original.field);
    const replacement = { ...original.field, fieldId: 'fld_replacement' };
    const newlyReadOnly = {
        ...original.field,
        schema: {
            ...schema,
            miniExtConfig: { ...schema.miniExtConfig, readOnly: true },
        },
    };
    const computed = {
        ...original.field,
        schema: {
            ...schema,
            airtableField: { ...schema.airtableField, isComputed: true },
        },
    };
    const wouldChange = [
        { retired: true },
        { field: replacement },
        { field: newlyReadOnly },
        { readOnly: true, canEdit: false },
        { field: computed },
        { visibility: { type: 'hidden', diagnostics: [] } },
    ] satisfies Partial<FormFieldSnapshot>[];
    for (const blocked of wouldChange) {
        const current = input();
        assert.ok(current);
        beforeChange = () => {
            // Keep the DOM unchanged until the renderer reads the live
            // snapshot again after the callback.
            present = (state) => ({ ...state, ...blocked });
        };
        edit(current, 'stale attempt');
        assert.deepEqual(writes, [afterEdit, afterClear]);
        assert.equal(changes, 2);
        owner.refresh();
        assert.equal(input(), undefined);
        present = (state) => state;
        beforeChange = () => {};
        owner.refresh();
    }

    const current = input();
    assert.ok(current);
    control.setActive(false);
    edit(current, 'inactive attempt');
    control.setActive(true);
    const lastInput = input();
    assert.ok(lastInput);
    beforeChange = () => control.destroy();
    edit(lastInput, 'destroyed during callback');
    edit(lastInput, 'destroyed before event');
    assert.deepEqual(writes, [afterEdit, afterClear]);
    assert.equal(changes, 2);
    assert.deepEqual(owner.controller.getState().draft, {
        data: { [id]: afterClear, fld_title: 'Keep sibling value' },
        dirtyFieldIds: [id],
    });

    for (const [root, existing] of [
        [false, true],
        [true, false],
    ] as const) {
        const other = mount(schema, root, existing);
        assert.equal(other.node.querySelector('input, button'), null);
        assert.ok(other.node.querySelector('textarea')?.readOnly);
        other.destroy();
    }
});

it('clears only the current writable Email and Website on a mobile root Edit Form', async (test) => {
    const { window, mountBoundFormField } = await environment(test);
    window.happyDOM.setViewport({ width: 390, height: 844 });
    const setUserAgent = (value: string) =>
        Object.defineProperty(window.navigator, 'userAgent', {
            configurable: true,
            value,
        });
    setUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'
    );
    const globals = {
        window: Object.getOwnPropertyDescriptor(globalThis, 'window'),
        navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
    };
    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: window,
    });
    Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: window.navigator,
    });
    test.after(() => {
        for (const [name, descriptor] of Object.entries(globals)) {
            if (descriptor) Object.defineProperty(globalThis, name, descriptor);
            else Reflect.deleteProperty(globalThis, name);
        }
    });

    const emailId = 'fld_email';
    const websiteId = 'fld_website';
    const fields = [
        [emailId, 'Contact email', 'email', 'seed@example.test'],
        [websiteId, 'Website', 'url', 'example.test/path'],
        ['fld_other_null', 'Other null', 'singleLineText', null],
        ['fld_other_absent', 'Other absent', 'singleLineText', undefined],
    ] as const;
    const loaded = loadedForm();
    const initial = {
        [emailId]: fields[0][3],
        [websiteId]: fields[1][3],
        fld_other_null: null,
        fld_title: 'Keep sibling value',
        fld_barcode: {
            text: '00042',
            type: 'qr',
            metadata: { source: 'synthetic' },
        },
    };
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_contact',
        tableId: 'table_projects',
        data: initial,
    };
    loaded.payload.fieldIdsInForm = [...fields.map(([id]) => id), 'fld_title'];
    loaded.payload.formFieldIdsWithUnsavedChanges = [];
    loaded.payload.urlPrefilledFieldIds = [];
    for (const [id, name, type] of fields) {
        const schema = {
            fieldType: type,
            airtableField: {
                id,
                name,
                description: null,
                isComputed: false,
                isPrimaryField: false,
                config: { type, options: null },
            },
            miniExtConfig: {},
        } as RuntimeFieldSchema;
        loaded.payload.fieldIdsToSchemas[id] = schema;
        loaded.payload.fieldNamesToSchemas[name] = schema;
    }

    const saves: SaveFormInput[] = [];
    const owner = createFormFieldBindings({
        client: createMiniExtensionsClient({
            apiOrigin: 'https://sdk.example.test',
            fetch: async (input, init) => {
                assert.equal(
                    new URL(String(input)).searchParams.get('route'),
                    'saveForm'
                );
                saves.push(JSON.parse(String(init?.body)));
                return Response.json({
                    type: 'error',
                    formValidationErrors: [],
                    formErrors: {},
                });
            },
        }),
        loaded,
        saveOptions: formSaveOptions(),
        getScope: () => ({ ownerId: 'rec_contact', revision: 0 }),
    });
    test.after(() => owner.destroy());
    const form = window.document.createElement('form');
    form.addEventListener('submit', () => assert.fail('Unexpected submit'));
    window.document.body.append(form);
    let presentEmail = (state: FormFieldSnapshot) => state;
    let beforeEmailChange = () => {};
    const mount = (
        id: string,
        root = true,
        existing = true,
        language: 'en' | 'es' | 'fr' = 'en'
    ) => {
        const owned = owner.field(id);
        const present = (state: FormFieldSnapshot) =>
            id === emailId ? presentEmail(state) : state;
        const binding: FormFieldBinding = {
            ...owned,
            getSnapshot: () => present(owned.getSnapshot()),
            subscribe: (listener) =>
                owned.subscribe((state) => listener(present(state))),
        };
        const control = mountBoundFormField(
            binding,
            loaded.payload.fieldIdsToSchemas[id],
            () => {},
            undefined,
            id === emailId ? () => beforeEmailChange() : undefined,
            undefined,
            root,
            undefined,
            language,
            existing
        );
        const node: HTMLDivElement = control.node;
        form.append(node);
        test.after(() => control.destroy());
        const input = node.querySelector('input');
        assert.ok(input);
        const clear = (name = 'Clear') =>
            Array.from(node.querySelectorAll('button')).find(
                (button) =>
                    (
                        button.getAttribute('aria-label') ?? button.textContent
                    ).trim() === name &&
                    button.closest('[hidden], [inert]') === null
            );
        return { control, node, input, clear, binding: owned };
    };
    const edit = (input: HTMLInputElement, text: string) => {
        input.focus();
        input.value = text;
        input.dispatchEvent(new window.Event('input', { bubbles: true }));
        input.dispatchEvent(new window.Event('change', { bubbles: true }));
    };

    const email = mount(emailId);
    const website = mount(websiteId);
    assert.ok(email.clear(), 'A populated mobile Email must have Clear');
    assert.ok(website.clear(), 'A populated mobile Website must have Clear');
    for (const [id, language, name] of [
        [emailId, 'es', 'Borrar'],
        [websiteId, 'fr', 'Effacer'],
    ] as const) {
        const localized = mount(id, true, true, language);
        assert.ok(localized.clear(name));
        assert.equal(localized.clear(), undefined);
        localized.control.destroy();
    }
    const emailAfterEdit = initial[emailId] + 'x';
    edit(email.input, emailAfterEdit);
    const initialEmailField = email.binding.getSnapshot().field;
    assert.ok(initialEmailField);
    const fieldWithPolicy = (
        miniExtConfig: RuntimeFieldSchema['miniExtConfig']
    ) => ({
        ...initialEmailField,
        schema: {
            ...initialEmailField.schema,
            miniExtConfig,
        } as RuntimeFieldSchema,
    });
    for (const patch of [
        { field: fieldWithPolicy({ obscurePassword: true }) },
        { field: fieldWithPolicy({ readOnly: true }) },
        { visibility: { type: 'hidden', diagnostics: [] } },
        { readOnly: true, canEdit: false },
        { field: { ...initialEmailField, fieldId: 'fld_replacement' } },
        { field: { ...initialEmailField, fieldType: 'url' } },
        { field: { ...initialEmailField, isComputed: true } },
        { retired: true },
    ] satisfies Partial<FormFieldSnapshot>[]) {
        const staleClear = email.clear();
        assert.ok(staleClear);
        beforeEmailChange = () => {
            presentEmail = (state) => ({ ...state, ...patch });
        };
        staleClear.click();
        assert.equal(email.binding.getSnapshot().value, emailAfterEdit);
        owner.refresh();
        assert.equal(email.clear(), undefined);
        beforeEmailChange = () => {};
        presentEmail = (state) => state;
        owner.refresh();
    }
    assert.equal(website.input.value, initial[websiteId]);

    for (const [control, id, type] of [
        [email, emailId, 'email'],
        [website, websiteId, 'url'],
    ] as const) {
        const other = id === emailId ? website : email;
        const otherValue = other.input.value;
        assert.equal(control.input.type, type);
        edit(control.input, initial[id] + 'x');
        const clear = control.clear();
        assert.ok(clear);
        assert.equal(clear.type, 'button');
        clear.focus();
        assert.equal(window.document.activeElement, clear);
        clear.click();
        assert.equal(control.input.value, '');
        assert.equal(control.binding.getSnapshot().value, '');
        assert.equal(control.clear(), undefined);
        assert.notEqual(window.document.activeElement, control.input);
        assert.equal(other.input.value, otherValue);
        edit(control.input, 'x');
        assert.ok(control.clear());
        edit(control.input, '');
        assert.equal(control.binding.getSnapshot().value, '');
        assert.equal(control.clear(), undefined);
    }
    assert.equal(saves.length, 0);

    await owner.save();
    assert.equal(saves.length, 1);
    assert.deepEqual(saves[0]?.formRecord.data, {
        ...initial,
        [emailId]: '',
        [websiteId]: '',
    });
    assert.deepEqual(saves[0]?.formFieldIdsWithUnsavedChanges, [
        emailId,
        websiteId,
    ]);

    assert.equal(email.binding.setValue(initial[emailId]).accepted, true);
    for (const [root, existing] of [
        [false, true],
        [true, false],
    ] as const) {
        const outOfScope = mount(emailId, root, existing);
        assert.equal(outOfScope.input.value, initial[emailId]);
        assert.equal(outOfScope.clear(), undefined);
        outOfScope.control.destroy();
    }
    const desktopUA =
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_5) AppleWebKit/537.36 Chrome/133.0 Safari/537.36';
    setUserAgent(desktopUA);
    const desktop = mount(emailId);
    assert.equal(window.innerWidth, 390);
    assert.equal(desktop.input.type, 'email');
    assert.equal(desktop.clear(), undefined);
    edit(desktop.input, '');
    assert.equal(desktop.binding.getSnapshot().value, null);
    assert.equal(saves.length, 1);
});
