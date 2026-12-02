// Replay the shipped root Form starter with one synthetic load and explicit Save.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkedKit } from './check-portal-view-loss-ci.mjs';
import { multipleCollaboratorsLoadedFixture } from './multiple-collaborators-consumer-checks.mjs';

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
    assert.deepEqual(manifest.source, kit.source);
    assert.deepEqual(manifest.ci, ci);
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
    const original = readFileSync(join(proof, path));
    const receipt = manifest.outputs.find((asset) => asset.path === path);
    assert.equal(receipt?.sha256, hash(original), path);
    assert.equal(receipt.bytes, original.length, path);
    let body = original;
    if (path.endsWith('/index.html')) {
        const html = original.toString('utf8');
        const bootstrap = 'src="./bootstrap.js"';
        assert.equal(html.split(bootstrap).length, 2);
        body = Buffer.from(html.replace(bootstrap, 'src="./main.js"'));
    }
    assets.set('/' + path, { body, contentType });
}

const people = [
    {
        id: 'usrAllowed',
        name: 'Allowed Collaborator',
        email: 'allowed@example.com',
    },
    {
        id: 'usrSecondAllowed',
        name: 'Second Allowed Collaborator',
        email: 'second-allowed@example.com',
        profilePicUrl: '/synthetic-avatar.png',
        suppliedMetadata: { preserve: true },
    },
];
function fixture(readOnly, initialCount) {
    const { loaded } = multipleCollaboratorsLoadedFixture();
    const payload = loaded.payload;
    const collaborators = structuredClone(payload.fieldIdsToSchemas.source);
    Object.assign(collaborators.airtableField, {
        id: 'fld_people',
        name: 'Collaborators',
    });
    collaborators.airtableField.config.options.choices =
        structuredClone(people);
    collaborators.miniExtConfig = { readOnly };
    const name = {
        fieldType: 'singleLineText',
        airtableField: {
            id: 'fld_name',
            name: 'Name',
            isComputed: false,
            config: { type: 'singleLineText', options: null },
        },
    };
    Object.assign(loaded, { language: 'en', themeColor: 'teal' });
    payload.publicFields.state.multiPageFormMode = 'one-page';
    Object.assign(payload, {
        fieldIdsInForm: ['fld_people', 'fld_name'],
        fieldIdsToSchemas: { fld_people: collaborators, fld_name: name },
        fieldNamesToSchemas: { Collaborators: collaborators, Name: name },
        formRecord: {
            type: 'edit',
            recordId: 'rec_people',
            tableId: 'tbl_children',
            data: {
                fld_people: people.slice(0, initialCount),
                fld_name: 'Keep draft',
            },
        },
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return loaded;
}

async function exerciseAddition(page, screen, names, initial, trace) {
    const add = screen.getByRole('button', {
        name: 'Add collaborator',
        exact: true,
    });
    const search = screen.getByLabel('Search collaborators', { exact: true });
    const options = screen
        .locator('button')
        .filter({ hasText: /@example\.com/ });
    const focus = (locator) =>
        locator.evaluate((node) => document.activeElement === node);
    const query = async (text) => {
        await search.fill(text);
        return options.allTextContents();
    };
    const target = people[1];
    const matching = options.filter({ hasText: target.email });
    const removeLabel = `Remove collaborator ${target.name}`;
    const transferredFocus = initial.length ? removeLabel : 'Add collaborator';
    const startKeyTrace = () =>
        page.evaluate(() => {
            window.removalProof.enterEvents = [];
        });
    const endKeyTrace = () =>
        page.evaluate(() => {
            const events = window.removalProof.enterEvents;
            window.removalProof.enterEvents = null;
            return events.map(({ event, target }) => ({
                type: event.type,
                key: event.key,
                repeat: event.repeat,
                isTrusted: event.isTrusted,
                defaultPrevented: event.defaultPrevented,
                target,
            }));
        });
    const pickerState = async () => {
        const current = await trace();
        return {
            selected: await names.allTextContents(),
            searchVisible: await search.isVisible(),
            focus: await page.evaluate(() => {
                const button = document.activeElement.closest('#screen button');
                return (
                    button?.getAttribute('aria-label') ||
                    button?.textContent.trim() ||
                    null
                );
            }),
            removeClicks: current.removeClicks,
            routes: current.routes,
            submits: current.submits,
            saves: current.saves,
        };
    };
    const enter = (type, target, repeat = false, defaultPrevented = false) => ({
        type,
        key: 'Enter',
        target,
        repeat,
        defaultPrevented,
        isTrusted: true,
    });
    assert.equal(await add.count(), 1, 'Writable field has one Add button');
    assert.equal(await add.getAttribute('type'), 'button');
    await page.locator('#logout').focus();
    for (let tabs = 0; tabs < 3 && !(await focus(add)); tabs++) {
        await page.keyboard.press('Tab');
    }
    assert.equal(await focus(add), true, 'Add is reachable with Tab');
    await page.keyboard.press('Enter');
    assert.equal(await focus(search), true);
    assert.equal(await options.count(), 2 - initial.length);
    assert.equal(
        await options.filter({ hasText: /^Allowed Collaborator/ }).count(),
        1 - initial.length
    );

    const excludedQuery = 'not-offered@example.com';
    assert.deepEqual(await query(excludedQuery), []);
    await page.keyboard.press('Enter');
    assert.equal(await focus(search), true);
    assert.deepEqual(
        await names.allTextContents(),
        initial.map(({ name }) => name)
    );

    const nameQuery = 'sEcOnD aLLoWeD';
    assert.equal((await query(nameQuery)).length, 1);
    assert.match(await matching.innerText(), /Second Allowed Collaborator/);
    await page.keyboard.press('Escape');
    assert.equal(await search.isVisible(), false);
    assert.equal(await focus(add), true);
    assert.deepEqual(
        await names.allTextContents(),
        initial.map(({ name }) => name)
    );

    await page.keyboard.press('Enter');
    assert.equal(await focus(search), true);
    assert.equal(await search.inputValue(), '');
    const emailQuery = target.email.toUpperCase();
    assert.equal((await query(emailQuery)).length, 1);
    assert.match(await matching.innerText(), /Second Allowed Collaborator/);
    assert.match(await matching.innerText(), /second-allowed@example\.com/);
    assert.equal(await matching.locator('img').count(), 0);
    assert.equal(await matching.getAttribute('type'), 'button');
    await page.keyboard.press('Tab');
    assert.equal(await focus(matching), true);
    const optionLabel = await matching.innerText();
    await startKeyTrace();
    await page.keyboard.down('Enter');
    const afterSelection = await pickerState();
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    const afterRepeat = await pickerState();
    const heldEnter = {
        afterSelection,
        afterRepeat,
        keys: await endKeyTrace(),
    };

    const expected = [...initial, target];
    const selectedWithoutSaving = {
        selected: expected.map(({ name }) => name),
        searchVisible: false,
        focus: transferredFocus,
        removeClicks: [],
        routes: ['fetchExtensionForEndUser'],
        submits: [],
        saves: [],
    };
    assert.deepEqual(
        heldEnter,
        {
            afterSelection: selectedWithoutSaving,
            afterRepeat: selectedWithoutSaving,
            keys: [
                enter('keydown', optionLabel),
                enter('keydown', transferredFocus, true, true),
                enter('keyup', transferredFocus),
            ],
        },
        'Held Enter must preserve the selected collaborator and transferred focus'
    );

    let freshRemove;
    if (initial.length === 0) {
        await add.focus();
        await page.keyboard.press('Enter');
        assert.deepEqual(
            await query(emailQuery),
            [],
            'Already selected is excluded'
        );
        await page.keyboard.press('Escape');
        assert.equal(await focus(add), true);
    } else {
        assert.equal(
            await add.isVisible(),
            false,
            'All offered people are selected'
        );
        await startKeyTrace();
        await page.keyboard.press('Enter');
        freshRemove = { state: await pickerState(), keys: await endKeyTrace() };
        assert.deepEqual(freshRemove.keys[0], enter('keydown', removeLabel));
        assert.deepEqual(
            freshRemove.state.selected,
            initial.map(({ name }) => name)
        );
        assert.deepEqual(freshRemove.state.removeClicks, [
            { label: removeLabel, trusted: true },
        ]);
        assert.deepEqual(freshRemove.state.routes, [
            'fetchExtensionForEndUser',
        ]);
        assert.deepEqual(freshRemove.state.submits, []);
        assert.deepEqual(freshRemove.state.saves, []);

        // Restore the actor deliberately before the existing explicit Save.
        await add.focus();
        await page.keyboard.press('Enter');
        assert.equal(await focus(search), true);
        assert.equal((await query(emailQuery)).length, 1);
        await page.keyboard.press('Tab');
        assert.equal(await focus(matching), true);
        await page.keyboard.press('Enter');
        assert.deepEqual(
            await names.allTextContents(),
            selectedWithoutSaving.selected
        );
        assert.equal(await search.isVisible(), false);
    }
    return {
        expected,
        evidence: {
            queries: { excludedQuery, nameQuery, emailQuery },
            heldEnter,
            freshRemove,
        },
    };
}

async function exercise(browser, width, mode) {
    const readOnly = mode === 'readonly';
    const adding = mode === 'add-empty' || mode === 'add-one-selected';
    const initial = people.slice(0, mode === 'add-empty' ? 0 : adding ? 1 : 2);
    const context = await browser.newContext({
        viewport: { width, height: 900 },
        serviceWorkers: 'block',
    });
    const refused = [];
    const errors = [];
    try {
        await context.route('**/*', (route) => {
            const url = new URL(route.request().url());
            const asset = url.origin === origin && assets.get(url.pathname);
            if (asset && route.request().method() === 'GET')
                return route.fulfill(asset);
            refused.push(url.pathname);
            return route.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', (error) => errors.push(error.message));
        await page.addInitScript(
            ({ api, loaded, adding, targetEmail }) => {
                const trace = {
                    routes: [],
                    submits: [],
                    removeClicks: [],
                    enterKeys: 0,
                    saves: [],
                    ...(adding ? { pickerClicks: [] } : {}),
                };
                window.removalProof = { trace, allowSave: false };
                window.fetch = async (input, options) => {
                    const url = new URL(
                        typeof input === 'string' || input instanceof URL
                            ? input
                            : input.url,
                        location.href
                    );
                    const route = url.searchParams.get('route');
                    trace.routes.push(route);
                    if (url.origin !== api || options?.method !== 'POST')
                        throw Error('Unexpected transport');
                    const body = JSON.parse(options.body);
                    if (
                        route === 'fetchExtensionForEndUser' &&
                        trace.routes.length === 1 &&
                        body.recordId === 'rec_people' &&
                        body.shareId === 'share_example' &&
                        body.context?.type === 'direct-url'
                    )
                        return Response.json(loaded);
                    if (
                        route === 'saveForm' &&
                        trace.routes.length === 2 &&
                        window.removalProof.allowSave
                    ) {
                        trace.saves.push(body);
                        return Response.json({
                            type: 'error',
                            formValidationErrors: [
                                {
                                    fieldId: 'fld_name',
                                    fieldTitle: 'Name',
                                    errorMessage: 'Synthetic validation',
                                },
                            ],
                            formErrors: {},
                        });
                    }
                    throw Error(`Unexpected starter operation: ${route}`);
                };
                document.addEventListener(
                    'submit',
                    (event) => {
                        if (event.target.closest('#screen'))
                            trace.submits.push(event.submitter?.textContent);
                    },
                    true
                );
                const isRemove = (node) =>
                    node.closest?.(
                        'button[aria-label^="Remove collaborator "]'
                    );
                const recordEnter = (event) => {
                    if (
                        event.key !== 'Enter' ||
                        !window.removalProof.enterEvents
                    )
                        return;
                    const button = event.target.closest?.('#screen button');
                    const target =
                        button?.getAttribute('aria-label') ||
                        button?.textContent.trim() ||
                        null;
                    window.removalProof.enterEvents.push({ event, target });
                };
                document.addEventListener(
                    'click',
                    (event) => {
                        const button = isRemove(event.target);
                        if (button)
                            trace.removeClicks.push({
                                label: button.getAttribute('aria-label'),
                                trusted: event.isTrusted,
                            });
                        if (adding) {
                            const pickerButton =
                                event.target.closest?.('#screen button');
                            const label =
                                pickerButton?.getAttribute('aria-label') ||
                                pickerButton?.textContent.trim();
                            const action =
                                label === 'Add collaborator'
                                    ? 'open'
                                    : pickerButton?.textContent.includes(
                                            targetEmail
                                        )
                                      ? 'select'
                                      : undefined;
                            if (action)
                                trace.pickerClicks.push({
                                    action,
                                    trusted: event.isTrusted,
                                    detail: event.detail,
                                });
                        }
                    },
                    true
                );
                document.addEventListener(
                    'keydown',
                    (event) => {
                        recordEnter(event);
                        if (
                            event.isTrusted &&
                            event.key === 'Enter' &&
                            isRemove(event.target)
                        )
                            trace.enterKeys++;
                    },
                    true
                );
                document.addEventListener('keyup', recordEnter, true);
            },
            {
                api,
                loaded: fixture(readOnly, initial.length),
                adding,
                targetEmail: people[1].email,
            }
        );
        const trace = () => page.evaluate(() => window.removalProof.trace);
        await page.goto(origin + '/starter/index.html');
        await page.locator('#api-origin').fill(api);
        await page.locator('#share-id').fill('share_example');
        await page.locator('#record-id').fill('rec_people');
        await page.getByRole('button', { name: 'Connect and load' }).click();
        const screen = page.locator('#screen');
        const name = screen.locator('input[data-field-id=fld_name]');
        await name.waitFor();
        await page.waitForFunction(
            () =>
                document.querySelector('#screen')?.getAttribute('aria-busy') ===
                'false'
        );
        assert.equal(await name.inputValue(), 'Keep draft');
        const buttons = screen.getByRole('button', {
            name: /^Remove collaborator /,
        });
        let addEvidence;
        if (readOnly) {
            assert.equal(await buttons.count(), 0);
            assert.equal(
                await screen
                    .getByRole('button', {
                        name: 'Add collaborator',
                        exact: true,
                    })
                    .count(),
                0
            );
            const answer = screen.locator('textarea[data-field-id=fld_people]');
            assert.equal(await answer.evaluate((node) => node.readOnly), true);
            assert.deepEqual(JSON.parse(await answer.inputValue()), people);
        } else {
            const names = screen.locator('ul[data-field-id=fld_people] li');
            assert.deepEqual(
                await names.allTextContents(),
                initial.map(({ name }) => name)
            );
            assert.equal(await buttons.count(), initial.length);
            assert.equal(
                await screen
                    .locator('ul[data-field-id=fld_people] img')
                    .count(),
                0
            );
            await name.fill('Edited adjacent draft');
            let expected = [people[1]];
            if (adding) {
                const result = await exerciseAddition(
                    page,
                    screen,
                    names,
                    initial,
                    trace
                );
                expected = result.expected;
                addEvidence = result.evidence;
            } else {
                const [a, b] = people.map(({ name }) =>
                    screen.getByRole('button', {
                        name: `Remove collaborator ${name}`,
                        exact: true,
                    })
                );
                assert.equal(await a.getAttribute('type'), 'button');
                if (mode === 'enter') {
                    await page.locator('#logout').focus();
                    for (const [key, button] of [
                        ['Tab', a],
                        ['Tab', b],
                        ['Shift+Tab', a],
                    ]) {
                        await page.keyboard.press(key);
                        assert.equal(
                            await button.evaluate(
                                (node) => document.activeElement === node
                            ),
                            true
                        );
                    }
                    await page.keyboard.press('Enter');
                } else {
                    await a.click();
                }
                assert.deepEqual(await names.allTextContents(), [
                    people[1].name,
                ]);
            }
            assert.equal(await name.inputValue(), 'Edited adjacent draft');
            const beforeSave = await trace();
            assert.deepEqual(beforeSave, {
                routes: ['fetchExtensionForEndUser'],
                submits: [],
                saves: [],
                enterKeys:
                    mode === 'add-one-selected' ? 2 : mode === 'enter' ? 1 : 0,
                removeClicks: adding
                    ? initial.length
                        ? [
                              {
                                  label: `Remove collaborator ${people[1].name}`,
                                  trusted: true,
                              },
                          ]
                        : []
                    : [
                          {
                              label: `Remove collaborator ${people[0].name}`,
                              trusted: true,
                          },
                      ],
                ...(adding
                    ? {
                          pickerClicks: [
                              'open',
                              'open',
                              'select',
                              'open',
                              ...(initial.length ? ['select'] : []),
                          ].map((action) => ({
                              action,
                              trusted: true,
                              detail: 0,
                          })),
                      }
                    : {}),
            });
            await page.evaluate(() => {
                window.removalProof.allowSave = true;
            });
            await screen
                .getByRole('button', { name: 'Save', exact: true })
                .click();
            await page.waitForFunction(
                () => window.removalProof.trace.saves.length === 1
            );
            const recorded = await trace();
            assert.deepEqual(recorded.routes, [
                'fetchExtensionForEndUser',
                'saveForm',
            ]);
            assert.deepEqual(recorded.submits, ['Save']);
            assert.equal(recorded.saves.length, 1);
            assert.deepEqual(recorded.saves[0].formRecord, {
                type: 'edit',
                recordId: 'rec_people',
                tableId: 'tbl_children',
                data: {
                    fld_people: expected,
                    fld_name: 'Edited adjacent draft',
                },
            });
            assert.deepEqual(recorded.saves[0].formFieldIdsWithUnsavedChanges, [
                'fld_name',
                'fld_people',
            ]);
        }
        await page.locator('#disconnect').click();
        assert.equal(await screen.locator('[data-field-id]').count(), 0);
        assert.deepEqual(refused, []);
        assert.deepEqual(errors, []);
        const final = await trace();
        if (readOnly)
            assert.deepEqual(final, {
                routes: ['fetchExtensionForEndUser'],
                submits: [],
                saves: [],
                enterKeys: 0,
                removeClicks: [],
            });
        return {
            width,
            mode,
            ...(addEvidence ? { addEvidence } : {}),
            ...final,
            refused,
            errors,
            disconnected: true,
        };
    } finally {
        await context.close();
    }
}

mkdirSync(dirname(output), { recursive: true });
mkdirSync(output);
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
    for (const [width, mode] of [
        [375, 'click'],
        [1280, 'enter'],
        [1280, 'readonly'],
        [375, 'add-empty'],
        [375, 'add-one-selected'],
        [1280, 'add-empty'],
        [1280, 'add-one-selected'],
    ]) {
        try {
            report.cases.push(await exercise(browser, width, mode));
        } catch (error) {
            if (!mode.startsWith('add-')) throw error;
            // Retain the same failure probe at both widths before failing the lane.
            (report.additionFailures ??= []).push({
                width,
                mode,
                message: error.message,
                actual: error.actual,
                expected: error.expected,
            });
        }
    }
    assert.equal(
        report.additionFailures?.length ?? 0,
        0,
        'All four addition cases must pass'
    );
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
    'Installed root Form collaborator controls: seven Chromium cases passed.'
);
