import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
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
    type RuntimeFieldSchema,
    type SaveFormInput,
} from '../src/runtime/index.js';
import { formSaveOptions, loadedForm } from './formsFixtures.js';
import { createOwnedCompiler } from './ownedCompiler.js';

const compiler = createOwnedCompiler();

let directory: string;
before(async () => {
    const root = resolve(process.cwd());
    directory = await mkdtemp(join(tmpdir(), 'sdk-validation-presentation-'));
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

describe('actual starter bound validation presentation', () => {
    for (const kind of ['text', 'number'] as const)
        for (const flag of [
            'public',
            'obscurePassword',
            'maskPasswordOnLoginScreen',
        ] as const) {
            it(`preserves parsed ${kind} canonical errors and native data under ${flag} presentation and retirement`, async (test) => {
                const window = new Window();
                const globals = {
                    document: window.document,
                    HTMLInputElement: window.HTMLInputElement,
                    HTMLSelectElement: window.HTMLSelectElement,
                    HTMLTextAreaElement: window.HTMLTextAreaElement,
                };
                const previous = Object.keys(globals).map(
                    (key) =>
                        [
                            key,
                            Object.getOwnPropertyDescriptor(globalThis, key),
                        ] as const
                );
                Object.assign(globalThis, globals);
                test.after(async () => {
                    for (const [key, descriptor] of previous) {
                        if (descriptor)
                            Object.defineProperty(globalThis, key, descriptor);
                        else Reflect.deleteProperty(globalThis, key);
                    }
                    await window.happyDOM.close();
                });
                const loaded = loadedForm();
                const original = loaded.payload.fieldIdsToSchemas.fld_title;
                assert.ok(original);
                const schema: RuntimeFieldSchema =
                    kind === 'number'
                        ? {
                              fieldType: 'number',
                              airtableField: {
                                  ...original.airtableField,
                                  config: {
                                      type: 'number',
                                      options: { precision: 0 },
                                  },
                              },
                          }
                        : original;
                schema.miniExtConfig =
                    flag === 'public' ? {} : { [flag]: true };
                loaded.payload.fieldIdsInForm = ['fld_title'];
                loaded.payload.fieldIdsToSchemas.fld_title = schema;
                loaded.payload.formRecord.data.fld_title =
                    kind === 'number' ? 1234 : 'Initial native value';
                loaded.payload.formFieldIdsWithUnsavedChanges = [];
                loaded.payload.urlPrefilledFieldIds = [];
                const saves: SaveFormInput[] = [];
                const client = createMiniExtensionsClient({
                    apiOrigin: 'https://sdk.example.test',
                    fetch: async (_input, init) => {
                        saves.push(JSON.parse(String(init?.body)));
                        return new Response(
                            JSON.stringify({
                                type: 'error',
                                formValidationErrors: [
                                    {
                                        fieldId: 'fld_title',
                                        fieldTitle: 'SYNTHETIC_CANONICAL_TITLE',
                                        errorMessage:
                                            'SYNTHETIC_CANONICAL_MESSAGE',
                                    },
                                ],
                                formErrors: {
                                    fld_title: 'SYNTHETIC_CANONICAL_FORM_ERROR',
                                },
                            })
                        );
                    },
                });
                const owner = createFormFieldBindings({
                    client,
                    loaded,
                    saveOptions: formSaveOptions(),
                    getScope: () => ({
                        ownerId: 'validation-presentation',
                        revision: 0,
                    }),
                });
                const binding = owner.field('fld_title');
                const native = kind === 'number' ? 5678 : 'Edited native value';
                assert.equal(binding.setValue(native).accepted, true);
                await owner.save();
                assert.equal(saves.length, 1);
                const canonical = owner.controller.getState();
                const accepted = binding.getSnapshot();
                assert.equal(canonical.status, 'validation-error');
                assert.deepEqual(
                    accepted.validation,
                    canonical.validationErrors
                );
                assert.equal(
                    accepted.validation[0]?.fieldTitle,
                    'SYNTHETIC_CANONICAL_TITLE'
                );
                assert.equal(
                    accepted.validation[0]?.errorMessage,
                    'SYNTHETIC_CANONICAL_MESSAGE'
                );
                assert.equal(
                    accepted.validation[1]?.errorMessage,
                    'SYNTHETIC_CANONICAL_FORM_ERROR'
                );
                assert.equal(accepted.value, native);
                const { mountBoundFormField } = await import(
                    pathToFileURL(join(directory, 'fields.mjs')).href
                );
                const control = mountBoundFormField(binding, schema, () =>
                    assert.fail('Presentation must not edit the draft.')
                );
                test.after(() => {
                    control.destroy();
                    owner.destroy();
                });
                window.document.body.append(control.node);
                const status = control.node.querySelector('[role="status"]');
                assert.ok(status);
                if (flag === 'public') {
                    assert.equal(
                        status.textContent,
                        'SYNTHETIC_CANONICAL_MESSAGE\nSYNTHETIC_CANONICAL_FORM_ERROR'
                    );
                } else {
                    assert.equal(
                        status.textContent,
                        'This field needs attention before saving.'
                    );
                    assert.equal(
                        control.node.outerHTML.includes('SYNTHETIC_CANONICAL'),
                        false
                    );
                }
                control.write(native);
                owner.refresh();
                assert.deepEqual(
                    owner.controller.getState().validationErrors,
                    canonical.validationErrors
                );
                assert.deepEqual(
                    owner.controller.getState().result,
                    canonical.result
                );
                assert.deepEqual(
                    owner.controller.getState().draft,
                    canonical.draft
                );
                assert.deepEqual(
                    binding.getSnapshot().validation,
                    accepted.validation
                );
                assert.equal(binding.getSnapshot().value, native);
                assert.equal(saves[0]?.formRecord.data.fld_title, native);
                assert.deepEqual(saves[0]?.formFieldIdsWithUnsavedChanges, [
                    'fld_title',
                ]);
                owner.destroy();
                assert.equal(binding.getSnapshot().retired, true);
                assert.equal(status.textContent, '');
                assert.equal(control.node.hidden, true);
                assert.equal(saves.length, 1);
            });
        }
});

it('keeps plain root read-only URLs safe, fresh and bound to clean native answers', async (test) => {
    const window = new Window();
    const globals = {
        document: window.document,
        HTMLElement: window.HTMLElement,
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
        for (const [key, descriptor] of previous) {
            if (descriptor) Object.defineProperty(globalThis, key, descriptor);
            else Reflect.deleteProperty(globalThis, key);
        }
        await window.happyDOM.close();
    });

    const short = 'https://example.test/brief';
    const long =
        'https://example.test/research/project-notes-and-release-evidence/2026/visitor-form-application-with-long-resource-identifier?campaign=native-layout-comparison-and-keyboard-focus#source';
    const id = 'fld_website';
    const shortId = 'fld_short_website';
    const schema = {
        fieldType: 'url',
        airtableField: {
            id,
            name: 'Website',
            description: null,
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'url', options: null },
        },
        miniExtConfig: {
            readOnly: true,
            displayAsButton: false,
            displayAsAttachments: false,
        },
    } satisfies RuntimeFieldSchema;
    const shortSchema = {
        ...schema,
        airtableField: {
            ...schema.airtableField,
            id: shortId,
            name: 'Short Website storage',
        },
        miniExtConfig: { ...schema.miniExtConfig, title: 'Website' },
    };
    const original = { [id]: long, [shortId]: short };
    const loaded = loadedForm();
    loaded.payload.fieldIdsInForm = [id, shortId];
    loaded.payload.fieldIdsToSchemas = { [id]: schema, [shortId]: shortSchema };
    loaded.payload.fieldNamesToSchemas = {
        Website: schema,
        'Short Website storage': shortSchema,
    };
    loaded.payload.formRecord = {
        type: 'edit',
        recordId: 'rec_url_synthetic',
        tableId: 'table_projects',
        data: { ...original },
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
        getScope: () => ({ ownerId: 'readonly-url-presentation', revision: 0 }),
    });
    const binding = owner.field(id);
    const shortBinding = owner.field(shortId);
    const initial = binding.getSnapshot();
    assert.equal(initial.readOnly, true);
    assert.ok(initial.field);
    const { mountBoundFormField } = await import(
        pathToFileURL(join(directory, 'fields.mjs')).href
    );
    const changed = () => assert.fail('Unexpected native edit');
    const live = mountBoundFormField(
        binding,
        schema,
        changed,
        undefined,
        undefined,
        undefined,
        true
    );
    const liveShort = mountBoundFormField(
        shortBinding,
        shortSchema,
        changed,
        undefined,
        undefined,
        undefined,
        true
    );
    test.after(() => {
        live.destroy();
        liveShort.destroy();
        owner.destroy();
    });
    window.document.body.append(live.node, liveShort.node);
    const liveLink = live.node.querySelector('a[href]');
    const liveShortLink = liveShort.node.querySelector('a[href]');
    assert.ok(liveLink);
    assert.ok(liveShortLink);
    assert.equal(liveShortLink.getAttribute('href'), short);
    assert.equal(liveLink.getAttribute('href'), long);
    assert.equal(liveLink.textContent, long);
    assert.equal(liveLink.tabIndex, 0);
    assert.equal(live.node.inert, false);
    assert.equal(live.editable, false);
    live.write(short);
    liveShort.write(long);
    owner.refresh();
    assert.equal(liveLink.getAttribute('href'), long);
    assert.equal(liveShortLink.getAttribute('href'), short);
    assert.equal(live.read(), long);
    assert.equal(liveShort.read(), short);
    assert.equal(binding.getSnapshot().dirty, false);
    assert.equal(shortBinding.getSnapshot().dirty, false);
    assert.deepEqual(owner.controller.getState().draft?.data, original);
    assert.deepEqual(owner.controller.getState().draft?.dirtyFieldIds, []);

    // Supply accepted presentation notifications with the same draft revision.
    let state = initial;
    const listeners = new Set<(state: FormFieldSnapshot) => void>();
    const fixture: FormFieldBinding = {
        ...binding,
        getSnapshot: () => state,
        setValue: () => assert.fail('Unexpected binding write'),
        subscribe(listener) {
            listeners.add(listener);
            listener(state);
            return () => listeners.delete(listener);
        },
    };
    const update = (patch: Partial<FormFieldSnapshot>) => {
        state = { ...initial, ...patch };
        for (const listener of listeners) listener(state);
    };
    const control = mountBoundFormField(
        fixture,
        schema,
        changed,
        undefined,
        undefined,
        undefined,
        true
    );
    test.after(() => control.destroy());
    window.document.body.append(control.node);
    const link = control.node.querySelector('a');
    assert.ok(link);
    update({ value: short });
    assert.equal(link.getAttribute('href'), short);
    assert.equal(link.textContent, short);
    assert.equal(control.read(), short);
    update({ pending: true });
    assert.equal(control.node.inert, true);
    assert.equal(link.getAttribute('href'), long);
    update({ value: 'example.test/brief' });
    assert.equal(link.getAttribute('href'), short);
    assert.equal(link.textContent, 'example.test/brief');
    for (const value of [
        '',
        null,
        'javascript:alert(1)',
        'data:text/html,unsafe',
        'https://example.test/%0a',
    ]) {
        update({ value });
        assert.equal(link.hasAttribute('href'), false);
        assert.equal(control.node.inert, true);
        assert.equal(link.textContent, '');
        const disabled = control.node.querySelector('input[type="url"]');
        assert.ok(disabled);
        assert.equal(disabled.disabled, true);
        assert.equal(control.read(), value);
    }

    const field = initial.field;
    const masked = {
        ...schema,
        miniExtConfig: {
            ...schema.miniExtConfig,
            maskPasswordOnLoginScreen: true,
        },
    };
    const button = {
        ...schema,
        miniExtConfig: { ...schema.miniExtConfig, displayAsButton: true },
    };
    const attachments = {
        ...schema,
        miniExtConfig: { ...schema.miniExtConfig, displayAsAttachments: true },
    };
    const computed = {
        ...schema,
        airtableField: { ...schema.airtableField, isComputed: true },
    };
    for (const patch of [
        { retired: true },
        { visibility: { type: 'hidden', diagnostics: [] } },
        { field: { ...field, fieldId: 'fld_replacement' } },
        {
            field: {
                ...field,
                schema: {
                    ...schema,
                    airtableField: {
                        ...schema.airtableField,
                        id: 'fld_replacement',
                    },
                },
            },
        },
        { readOnly: false, canEdit: true },
        ...[masked, button, attachments, computed].map((next) => ({
            field: { ...field, schema: next },
        })),
    ] satisfies Partial<FormFieldSnapshot>[]) {
        update({});
        assert.equal(link.getAttribute('href'), long);
        update(patch);
        assert.equal(link.textContent, '');
        assert.equal(link.hasAttribute('href'), false);
    }

    update({});
    const otherSurface = mountBoundFormField(fixture, schema, changed);
    assert.equal(otherSurface.node.querySelector('a[href]'), null);
    assert.ok(otherSurface.node.querySelector('input[type="url"]'));
    otherSurface.destroy();
    for (const switched of [button, attachments, computed]) {
        const other = mountBoundFormField(
            fixture,
            switched,
            changed,
            undefined,
            undefined,
            undefined,
            true
        );
        assert.equal(other.node.querySelector('a[href]'), null);
        other.destroy();
    }
    const editableSchema = { ...schema, miniExtConfig: { readOnly: false } };
    update({
        field: { ...field, schema: editableSchema },
        readOnly: false,
        canEdit: true,
    });
    const editable = mountBoundFormField(
        fixture,
        editableSchema,
        changed,
        undefined,
        undefined,
        undefined,
        true
    );
    const input = editable.node.querySelector('input[type="url"]');
    assert.ok(input);
    assert.equal(input.disabled, false);
    assert.equal(input.value, long);
    editable.destroy();

    update({});
    control.destroy();
    update({ value: short });
    assert.equal(link.textContent, '');
    assert.equal(link.hasAttribute('href'), false);
    assert.equal(listeners.size, 0);
    owner.destroy();
    assert.equal(liveLink.textContent, '');
    assert.equal(liveLink.hasAttribute('href'), false);
    assert.equal(liveShortLink.textContent, '');
    assert.equal(liveShortLink.hasAttribute('href'), false);
});
