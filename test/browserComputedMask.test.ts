import assert from 'node:assert/strict';
import { after, before, describe, it, type TestContext } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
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
    directory = await mkdtemp(join(tmpdir(), 'sdk-computed-mask-'));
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
    const buttons = () => Array.from(node.querySelectorAll('button'));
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
