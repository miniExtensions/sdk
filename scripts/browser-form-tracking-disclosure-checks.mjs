import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { assertBrowserInputs } from './package-checks.mjs';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

const english = 'Your IP address will be collected when you submit this form.';
const french =
    'Votre adresse IP sera collectée lorsque vous soumettrez ce formulaire.';
const alertSelector = '[data-form-ip-disclosure]';
const visible = (node) =>
    !node.closest('[hidden], [inert], [aria-hidden="true"]');
const cases = [
    { name: 'multipage', multipage: true, notice: english },
    {
        name: 'last-physical-page-hidden',
        multipage: true,
        hiddenTail: true,
        notice: english,
    },
    { name: 'single-page-french', language: 'fr', notice: french },
    { name: 'tracking-disabled', tracking: false },
    { name: 'missing-ip-destination', ipDestination: null },
    { name: 'read-only', readOnly: true },
    { name: 'hide-finder-linked-only', hiddenFinder: 'only' },
    {
        name: 'hide-finder-with-writable-sibling',
        hiddenFinder: 'with-sibling',
        notice: english,
    },
    {
        name: 'required-final-answer-missing',
        multipage: true,
        requiredFinal: true,
        notice: english,
    },
];

function makeFixture({
    language = 'en',
    multipage = false,
    tracking = true,
    ipDestination = 'fld_ip_address',
    readOnly = false,
    requiredFinal = false,
    hiddenTail = false,
    hiddenFinder,
}) {
    const page = portalRecipeFixtures.makeForm({
        childExtensionInfo: { accessType: { type: 'create' } },
    });
    const fieldDefinitions = [
        ['fld_first', 'First Page Name', 'First page'],
        ['fld_second', 'Second Page Name', 'Second page'],
    ];
    if (hiddenTail)
        fieldDefinitions.push(['fld_hidden', 'Hidden Page Name', 'Third page']);
    const fields = fieldDefinitions.map(([id, name, headerSectionTitle]) => ({
        fieldType: 'singleLineText',
        airtableField: {
            id,
            name,
            isComputed: false,
            isPrimaryField: false,
            config: { type: 'singleLineText', options: null },
        },
        miniExtConfig: {
            ...(multipage ? { headerSectionTitle } : {}),
            ...(readOnly ? { readOnly: true } : {}),
            ...(requiredFinal && id === 'fld_second' ? { required: true } : {}),
            ...(id === 'fld_hidden'
                ? {
                      conditionalFields: {
                          logicalOperator: 'and',
                          conditions: [
                              {
                                  id: 'hidden_tail_condition',
                                  type: 'singleCondition',
                                  setting: {
                                      type: 'contains',
                                      fieldType: 'singleLineText',
                                      idOrName: { type: 'id', id: 'fld_first' },
                                      value: 'show optional tail',
                                  },
                              },
                          ],
                      },
                  }
                : {}),
        },
    }));
    const data = {
        fld_first: 'First initial value',
        fld_second: requiredFinal ? '' : 'Second initial value',
        ...(hiddenTail ? { fld_hidden: 'Third hidden value' } : {}),
    };
    if (hiddenFinder) {
        const sibling = hiddenFinder === 'with-sibling';
        fields.splice(sibling ? 1 : 0);
        fields.unshift({
            fieldType: 'multipleRecordLinks',
            airtableField: {
                id: 'fld_link',
                name: 'Existing links',
                isComputed: false,
                isPrimaryField: false,
                config: {
                    type: 'multipleRecordLinks',
                    options: {
                        linkedTableId: 'tbl_target',
                        inverseLinkFieldId: 'fld_inverse',
                        prefersSingleRecordLink: false,
                    },
                },
            },
            miniExtConfig: {
                recordFinderMode: 'hide-finder',
                allowUnlinkingRecords: false,
                allowCreatingRecords: false,
            },
        });
        delete data.fld_second;
        if (!sibling) delete data.fld_first;
        data.fld_link = [];
    }
    Object.assign(page, { language, extensionId: 'ext_tracking_disclosure' });
    Object.assign(page.payload.publicFields.state, {
        tableId: 'tbl_tracking_disclosure',
        multiPageFormMode: multipage ? 'multi-page' : 'one-page',
        enableTracking: tracking,
        userIPAddressField: ipDestination,
        userLatitudeField: null,
        userLongitudeField: null,
    });
    Object.assign(page.payload, {
        extensionName: 'Tracking disclosure fixture',
        hasParentExtension: false,
        formRecord: { type: 'create', data },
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
    return page;
}

async function checkFixture(Window, html, bundledEntry, options) {
    const window = new Window({
        url: 'https://tracking.example.test',
        settings: {
            disableCSSFileLoading: true,
            disableJavaScriptFileLoading: true,
        },
    });
    const document = window.document;
    const page = makeFixture(options);
    const routes = [];
    const gestureCounts = {
        geolocationReads: 0,
        permissionReads: 0,
        terminalSubmits: 0,
    };
    const failOnSubmit = () => {
        gestureCounts.terminalSubmits++;
        assert.fail('Unexpected terminal Form submit');
    };
    const originalSubmit = window.HTMLFormElement.prototype.submit;
    const globals = {
        document,
        location: window.location,
        navigator: window.navigator,
        Node: window.Node,
        HTMLElement: window.HTMLElement,
        HTMLInputElement: window.HTMLInputElement,
        HTMLSelectElement: window.HTMLSelectElement,
        HTMLButtonElement: window.HTMLButtonElement,
        Option(text = '', value = '') {
            const option = document.createElement('option');
            option.textContent = text;
            option.value = value;
            return option;
        },
        async fetch(input) {
            const url = new URL(String(input));
            const route = url.searchParams.get('route');
            routes.push(route);
            assert.equal(url.origin, 'https://api.example.test');
            assert.equal(route, 'fetchExtensionForEndUser');
            return Response.json(page);
        },
    };
    const previous = Object.keys(globals).map((key) => [
        key,
        Object.getOwnPropertyDescriptor(globalThis, key),
    ]);
    try {
        for (const [key, value] of Object.entries(globals))
            Object.defineProperty(globalThis, key, {
                configurable: true,
                writable: true,
                value,
            });
        for (const [name, counter] of [
            ['geolocation', 'geolocationReads'],
            ['permissions', 'permissionReads'],
        ])
            Object.defineProperty(window.navigator, name, {
                get() {
                    gestureCounts[counter]++;
                    assert.fail(`Unexpected navigator.${name} read`);
                },
            });
        window.HTMLFormElement.prototype.submit = failOnSubmit;
        document.write(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, ''));
        const connect = document.getElementById('connection-form');
        document.addEventListener(
            'submit',
            (event) => {
                if (event.target === connect) return;
                event.preventDefault();
                failOnSubmit();
            },
            true
        );
        await import(
            `${pathToFileURL(bundledEntry).href}?tracking=${options.name}`
        );
        document.getElementById('api-origin').value =
            'https://api.example.test';
        document.getElementById('share-id').value = 'shr_tracking_disclosure';
        connect.dispatchEvent(
            new window.Event('submit', { bubbles: true, cancelable: true })
        );

        for (let turn = 0; turn < 100; turn++) {
            if (document.querySelector('#screen form')) break;
            await new Promise((resolve) => setImmediate(resolve));
        }
        const form = document.querySelector('#screen form');
        assert(form, document.getElementById('status').textContent);
        const save = form.querySelector('button[type="submit"]');
        assert(save, 'Expected the Form submission action');
        const noticeCounts = [];
        const assertNotice = (expected) => {
            const notices = [...form.querySelectorAll(alertSelector)].filter(
                visible
            );
            noticeCounts.push(notices.length);
            assert.equal(notices.length, expected === undefined ? 0 : 1);
            const alerts = [...form.querySelectorAll('[role="alert"]')]
                .filter(visible)
                .map((node) => node.textContent.trim())
                .filter(Boolean);
            assert.deepEqual(alerts, expected === undefined ? [] : [expected]);
            if (!notices.length) return undefined;
            const [notice] = notices;
            assert.equal(notice.getAttribute('role'), 'alert');
            assert.equal(notice.textContent.trim(), expected);
            const actions = save.closest('.actions');
            assert(
                actions.contains(notice) ||
                    actions.previousElementSibling === notice ||
                    actions.nextElementSibling === notice,
                'Expected the disclosure beside the submission actions'
            );
            return notice;
        };
        const field = (id) => {
            const input = form.querySelector(`[data-field-id="${id}"]`);
            assert(input);
            return input;
        };
        const write = (id, value) => {
            const input = field(id);
            assert(visible(input) && !input.readOnly && !input.disabled);
            input.value = value;
            input.dispatchEvent(new window.Event('input', { bubbles: true }));
        };
        const pageMarker = () =>
            form.querySelector('[aria-label="Form pages"] [aria-live]')
                .textContent;
        const navigate = (name) => {
            const button = [...form.querySelectorAll('.actions button')].find(
                (node) => node.textContent.trim() === name
            );
            assert(button && visible(button) && !button.disabled);
            button.click();
        };
        if (options.multipage) {
            assert.equal(pageMarker(), 'Page 1 of 2');
            assert.equal(visible(save), false);
            assertNotice(undefined);
            write('fld_first', 'First local draft');
            navigate('Next');
            assert.equal(pageMarker(), 'Page 2 of 2');
            assert(visible(save));
            assert.equal(save.disabled, options.requiredFinal === true);
            if (options.hiddenTail) {
                const tail = form.querySelector(
                    '[data-form-page-field-id="fld_hidden"]'
                );
                assert(tail && !visible(tail));
                assert.equal(field('fld_hidden').value, 'Third hidden value');
            }
            const firstNotice = assertNotice(options.notice);
            if (!options.requiredFinal)
                write('fld_second', 'Second local draft');
            navigate('Back');
            assert.equal(pageMarker(), 'Page 1 of 2');
            assert.equal(visible(save), false);
            assertNotice(undefined);
            assert.equal(field('fld_first').value, 'First local draft');
            navigate('Next');
            assert.equal(pageMarker(), 'Page 2 of 2');
            assert(visible(save));
            assert.equal(save.disabled, options.requiredFinal === true);
            assert.equal(assertNotice(options.notice), firstNotice);
            assert.deepEqual(noticeCounts, [0, 1, 0, 1]);
            assert.equal(
                field('fld_second').value,
                options.requiredFinal ? '' : 'Second local draft'
            );
        } else if (options.hiddenFinder) {
            const inputs = [...form.querySelectorAll('input, select, textarea')]
                .filter(
                    (input) =>
                        visible(input) && !input.readOnly && !input.disabled
                )
                .map((input) => input.dataset.fieldId);
            const sibling = options.hiddenFinder === 'with-sibling';
            assert.deepEqual(inputs, sibling ? ['fld_first'] : []);
            const fieldButtons = [...form.querySelectorAll('button')].filter(
                (button) =>
                    visible(button) &&
                    !button.disabled &&
                    !button.closest('.actions')
            );
            assert.equal(
                fieldButtons.length,
                0,
                'Expected no linked field actions'
            );
            assertNotice(options.notice);
            if (sibling) {
                assert(visible(save) && !save.disabled);
                assert.equal(field('fld_first').value, 'First initial value');
                write('fld_first', 'Writable sibling draft');
                assert.equal(
                    field('fld_first').value,
                    'Writable sibling draft'
                );
            }
        } else {
            assertNotice(options.notice);
            assert.equal(field('fld_first').value, 'First initial value');
            assert.equal(field('fld_second').value, 'Second initial value');
            if (options.readOnly) {
                for (const id of ['fld_first', 'fld_second']) {
                    const input = field(id);
                    assert(input.readOnly || input.disabled);
                }
            } else assert(visible(save) && !save.disabled);
        }
        assert(
            !form.textContent.includes(
                'Your location will be collected when you submit this form.'
            ) &&
                !form.textContent.includes(
                    'Votre localisation sera collectée lorsque vous soumettrez ce formulaire.'
                ),
            'An IP-only Form must not render a location notice'
        );
        assert.deepEqual(routes, ['fetchExtensionForEndUser']);
        assert.deepEqual(gestureCounts, {
            geolocationReads: 0,
            permissionReads: 0,
            terminalSubmits: 0,
        });
        console.log(
            `[packed Form tracking disclosure] ${options.name}: ${noticeCounts.join('/')} alerts, one synthetic load, zero side effects`
        );
    } finally {
        window.HTMLFormElement.prototype.submit = originalSubmit;
        try {
            await window.happyDOM.close();
        } finally {
            for (const [key, descriptor] of previous) {
                if (descriptor)
                    Object.defineProperty(globalThis, key, descriptor);
                else Reflect.deleteProperty(globalThis, key);
            }
        }
    }
}

export async function checkBrowserFormTrackingDisclosure({
    consumerDirectory,
    happyDomModulePath,
}) {
    const consumer = realpathSync(consumerDirectory);
    const { Window } = createRequire(import.meta.url)(happyDomModulePath);
    const entry = join(consumer, 'src/main.ts');
    const html = readFileSync(join(consumer, 'index.html'), 'utf8');
    assert.deepEqual(
        readFileSync(entry),
        readFileSync(
            join(
                consumer,
                'node_modules/@miniextensions/sdk/examples/browser/src/main.ts'
            )
        )
    );
    const output = await mkdtemp(join(consumer, '.form-tracking-check-'));
    try {
        const bundledEntry = join(output, 'main.mjs');
        const bundled = await build({
            absWorkingDir: consumer,
            entryPoints: [entry],
            bundle: true,
            platform: 'browser',
            format: 'esm',
            outfile: bundledEntry,
            logLevel: 'silent',
            metafile: true,
        });
        await assertBrowserInputs(bundled.metafile, consumer);
        for (const options of cases) {
            try {
                await checkFixture(Window, html, bundledEntry, options);
            } catch (cause) {
                throw new Error(
                    `Packed Form tracking disclosure failed: ${options.name}`,
                    { cause }
                );
            }
        }
        return { checks: cases.length };
    } finally {
        await rm(output, { recursive: true, force: true });
    }
}
