import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { after, before, describe, it, type TestContext } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Window } from 'happy-dom';
import type {
    FormLoadedResult,
    RuntimeLanguage,
    SaveFormInput,
} from '../src/runtime/index.js';
import { invalidForm, loadedForm } from './formsFixtures.js';
import { createOwnedCompiler } from './ownedCompiler.js';

const root = resolve(process.cwd());
const compiler = createOwnedCompiler();
const tableId = 'tbl_success_redirect';
const recordId = 'rec_same_completion';
let directory: string | undefined;
let moduleRevision = 0;

before(async () => {
    // Keep the bundle beside the emitted test so its lazy parser can resolve
    // checkout dependencies in both ordinary and coverage builds.
    directory = await mkdtemp(
        fileURLToPath(new URL('./sdk-browser-completion-', import.meta.url))
    );
    await compiler.build({
        entryPoints: [join(root, 'examples/browser/src/main.ts')],
        alias: {
            '@miniextensions/sdk/auth': join(root, 'src/auth/index.ts'),
            '@miniextensions/sdk/ui': join(root, 'src/ui/index.ts'),
            '@miniextensions/sdk/forms': join(root, 'src/forms/index.ts'),
            '@miniextensions/sdk/portals': join(root, 'src/portals/index.ts'),
            '@miniextensions/sdk/formulas': join(root, 'src/formulas/index.ts'),
            '@miniextensions/sdk': join(root, 'src/runtime/index.ts'),
        },
        bundle: true,
        platform: 'node',
        format: 'esm',
        outfile: join(directory, 'main.mjs'),
        logLevel: 'silent',
    });
});

after(async () => {
    if (directory == null) return;
    assert.ok(compiler.canCleanup());
    await rm(directory, { recursive: true, force: true });
});

const turn = () => new Promise<void>((done) => setImmediate(done));
const settle = async () => {
    for (let attempt = 0; attempt < 5; attempt++) await turn();
};
const waitFor = async (predicate: () => boolean) => {
    for (let attempt = 0; attempt < 60; attempt++) {
        if (predicate()) return;
        await turn();
    }
    assert.fail('The actual starter did not settle its completion state.');
};

const saveAccepted = () =>
    Response.json({
        type: 'saved',
        record: { id: recordId, fields: {} },
        tableId,
        context: { type: 'direct-url' },
        loggedInUserRecord: null,
    });

const makeForm = ({
    language = 'en',
    action = 'close',
    closeDelay = 0,
    successMessageDelay = null,
    edit = false,
}: {
    language?: RuntimeLanguage;
    action?: 'close' | 'redirect' | 'stay';
    closeDelay?: number;
    successMessageDelay?: number | null;
    edit?: boolean;
} = {}): FormLoadedResult => {
    const form = loadedForm();
    form.language = language;
    form.extensionId = 'ext_success_redirect';
    form.payload.publicFields.state = {
        ...form.payload.publicFields.state,
        tableId,
        afterFormSubmission: action,
        closeDelay,
        successMessageDelay,
        ...(action === 'redirect'
            ? { redirectURLStatic: 'https://later.example.test' }
            : {}),
    };
    Object.assign(form.payload, {
        hasParentExtension: false,
        extensionName: 'Success Redirect Form',
        extensionAccessToken: 'token_success_redirect',
        formRecord: edit
            ? { type: 'edit', tableId, recordId, data: {} }
            : { type: 'create', data: {} },
        fieldIdsInForm: [],
        fieldIdsToSchemas: {},
        fieldNamesToSchemas: {},
        formFieldIdsWithUnsavedChanges: [],
        urlPrefilledFieldIds: [],
    });
    return form;
};

const mount = async (
    test: TestContext,
    form: FormLoadedResult,
    {
        throwOnClose = true,
        onClose,
        retainLoadedForm = false,
    }: {
        throwOnClose?: boolean;
        onClose?(): void;
        retainLoadedForm?: boolean;
    } = {}
) => {
    const window = new Window({
        url: 'https://starter.example.test',
        settings: {
            disableCSSFileLoading: true,
            disableJavaScriptFileLoading: true,
        },
    });
    const { document } = window;
    const routes: Array<string | null> = [];
    const saves: SaveFormInput[] = [];
    const messages: unknown[] = [];
    let closeAttempts = 0;
    const close = () => {
        closeAttempts++;
        onClose?.();
        if (throwOnClose) throw new Error('Synthetic browser close failure');
    };
    window.close = close;
    window.postMessage = (message: unknown) => {
        messages.push(message);
    };
    let receive!: (response: Response) => void;
    const response = new Promise<Response>((resolve) => {
        receive = resolve;
    });

    const markup = await readFile(
        join(root, 'examples/browser/index.html'),
        'utf8'
    );
    document.write(markup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, ''));
    function Option(text = '', value = '') {
        const option = document.createElement('option');
        option.textContent = text;
        option.value = value;
        return option;
    }
    const fixtureGlobals = {
        window,
        close,
        document,
        location: window.location,
        Node: window.Node,
        HTMLElement: window.HTMLElement,
        HTMLInputElement: window.HTMLInputElement,
        HTMLSelectElement: window.HTMLSelectElement,
        HTMLButtonElement: window.HTMLButtonElement,
        Option,
        fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
            const route = new URL(String(input)).searchParams.get('route');
            routes.push(route);
            if (route === 'fetchExtensionForEndUser') {
                const loaded = Response.json(form);
                // Keep the mounted payload observable for the capture test.
                if (retainLoadedForm) loaded.json = async () => form;
                return loaded;
            }
            if (route === 'saveForm') {
                saves.push(JSON.parse(String(init?.body)) as SaveFormInput);
                return response;
            }
            throw new Error('Unexpected completion fixture request.');
        },
    };
    const descriptors = Object.keys(fixtureGlobals).map(
        (key) =>
            [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
    );
    Object.assign(globalThis, fixtureGlobals);
    test.after(async () => {
        for (const [key, descriptor] of descriptors) {
            if (descriptor == null) Reflect.deleteProperty(globalThis, key);
            else Object.defineProperty(globalThis, key, descriptor);
        }
        await window.happyDOM.close();
    });
    assert.ok(directory);
    await import(
        pathToFileURL(join(directory, 'main.mjs')).href +
            '?completion=' +
            ++moduleRevision
    );
    const origin = document.getElementById('api-origin');
    const share = document.getElementById('share-id');
    const connection = document.getElementById('connection-form');
    const screen = document.getElementById('screen');
    assert.ok(origin instanceof window.HTMLInputElement);
    assert.ok(share instanceof window.HTMLInputElement);
    assert.ok(connection && screen);
    origin.value = 'https://sdk.example.test';
    share.value = 'shr_success_redirect';
    connection.dispatchEvent(
        new window.Event('submit', { bubbles: true, cancelable: true })
    );

    const findSave = () =>
        [...screen.querySelectorAll('button')].find(
            (button) =>
                !button.disabled &&
                !button.closest('[hidden]') &&
                button.textContent?.trim() === 'Save'
        );
    await waitFor(() => findSave() != null);
    const save = findSave()!;
    const initialURL = window.location.href;
    const snapshot = () => ({
        closeAttempts,
        text: screen.textContent?.trim(),
        status: document.getElementById('status')?.textContent,
        url: window.location.href,
        messages: [...messages],
        routes: [...routes],
    });
    const switchVisitor = (identity: 'A' | 'B') => {
        const visitor = document.getElementById('visitor');
        assert.ok(visitor instanceof window.HTMLSelectElement);
        visitor.value = identity;
        visitor.dispatchEvent(new window.Event('change', { bubbles: true }));
    };
    const begin = async () => {
        save.click();
        await waitFor(() => saves.length === 1);
    };
    const idle = () => screen.getAttribute('aria-busy') === 'false';
    const pageTransition = (type: 'pagehide' | 'pageshow') => {
        const event = Object.assign(new window.PageTransitionEvent(type), {
            persisted: true,
        });
        window.dispatchEvent(event);
    };

    const clock = () => {
        test.mock.timers.enable({ apis: ['setTimeout'] });
        window.setTimeout = setTimeout;
        window.clearTimeout = clearTimeout;
        let now = 0;
        Object.defineProperty(window, 'performance', {
            value: Object.create(window.performance, {
                now: { value: () => now },
            }),
        });
        return async (milliseconds: number) => {
            now += milliseconds;
            test.mock.timers.tick(milliseconds);
            await settle();
        };
    };
    const assertNoExtraEffects = () => {
        assert.equal(window.location.href, initialURL);
        assert.deepEqual(messages, []);
        assert.deepEqual(routes, ['fetchExtensionForEndUser', 'saveForm']);
        assert.equal(saves.length, 1);
    };
    return {
        saves,
        begin,
        snapshot,
        receive,
        idle,
        screen,
        switchVisitor,
        pageTransition,
        clock,
        assertNoExtraEffects,
    };
};

describe('actual starter standalone Create Close completion', () => {
    it('makes one self-close attempt and keeps the fallback for ten seconds after a matched Save', async (test) => {
        const fixture = await mount(test, makeForm());
        const advance = fixture.clock();
        await fixture.begin();
        assert.equal(fixture.snapshot().closeAttempts, 0);
        assert.deepEqual(fixture.saves[0]?.formRecord, {
            type: 'create',
            data: {},
        });
        assert.deepEqual(fixture.saves[0]?.context, { type: 'direct-url' });
        await advance(10_000);
        assert.equal(fixture.snapshot().closeAttempts, 0);

        fixture.receive(saveAccepted());
        await waitFor(fixture.idle);
        await advance(0);
        assert.equal(fixture.snapshot().closeAttempts, 1);
        assert.match(fixture.snapshot().text ?? '', /You can close this page/);
        assert.doesNotMatch(
            fixture.snapshot().text ?? '',
            /Choose Reload when ready/
        );
        assert.match(
            fixture.snapshot().status ?? '',
            /Saved record rec_same_completion/
        );

        await advance(10_000);
        assert.equal(fixture.snapshot().closeAttempts, 1);
        assert.match(fixture.snapshot().text ?? '', /You can close this page/);
        fixture.assertNoExtraEffects();
    });

    it('uses the Form language when a close attempt silently leaves the page open', async (test) => {
        const fixture = await mount(test, makeForm({ language: 'fr' }), {
            throwOnClose: false,
        });
        const advance = fixture.clock();
        await fixture.begin();
        fixture.receive(saveAccepted());
        await waitFor(fixture.idle);
        await advance(0);
        assert.equal(fixture.snapshot().closeAttempts, 1);
        assert.match(
            fixture.snapshot().text ?? '',
            /Vous pouvez fermer cette page/
        );
        await advance(10_000);
        assert.equal(fixture.snapshot().closeAttempts, 1);
        fixture.assertNoExtraEffects();
    });

    it('keeps close attempts at zero after failed validation', async (test) => {
        const fixture = await mount(test, makeForm());
        const advance = fixture.clock();
        await fixture.begin();
        fixture.receive(Response.json(invalidForm()));
        await waitFor(fixture.idle);
        await advance(10_000);
        assert.equal(fixture.snapshot().closeAttempts, 0);
        assert.doesNotMatch(
            fixture.snapshot().text ?? '',
            /You can close this page/
        );
        assert.match(fixture.snapshot().status ?? '', /Form was not saved/);
        fixture.assertNoExtraEffects();
    });

    it('ignores an accepted response after another visitor takes ownership', async (test) => {
        const fixture = await mount(test, makeForm());
        const advance = fixture.clock();
        await fixture.begin();
        fixture.switchVisitor('B');
        fixture.receive(saveAccepted());
        await advance(10_000);

        assert.equal(fixture.snapshot().closeAttempts, 0);
        assert.doesNotMatch(
            fixture.snapshot().text ?? '',
            /You can close this page/
        );
        assert.match(fixture.snapshot().status ?? '', /Switched to Visitor B/);
        fixture.assertNoExtraEffects();
    });

    it('honors the combined success and close delay without an early attempt', async (test) => {
        const form = makeForm({ closeDelay: 2, successMessageDelay: 1 });
        const fixture = await mount(test, form);
        const advance = fixture.clock();
        await fixture.begin();
        fixture.receive(saveAccepted());
        await waitFor(fixture.idle);
        await advance(2999);
        assert.equal(fixture.snapshot().closeAttempts, 0);
        assert.match(fixture.snapshot().text ?? '', /Closing the form/);

        await advance(1);
        assert.equal(fixture.snapshot().closeAttempts, 1);
        await advance(10_000);
        assert.equal(fixture.snapshot().closeAttempts, 1);
        assert.match(fixture.snapshot().text ?? '', /You can close this page/);
        fixture.assertNoExtraEffects();
    });

    it('retires an accepted delayed close when the visitor round-trips', async (test) => {
        const fixture = await mount(test, makeForm({ closeDelay: 2 }));
        const advance = fixture.clock();
        await fixture.begin();
        fixture.receive(saveAccepted());
        await waitFor(fixture.idle);
        await advance(1000);
        assert.equal(fixture.snapshot().closeAttempts, 0);
        assert.match(fixture.snapshot().text ?? '', /Closing the form/);

        fixture.switchVisitor('B');
        fixture.switchVisitor('A');
        await advance(10_000);
        assert.equal(fixture.snapshot().closeAttempts, 0);
        assert.doesNotMatch(
            fixture.snapshot().text ?? '',
            /You can close this page/
        );
        assert.match(fixture.snapshot().status ?? '', /Switched to Visitor A/);
        fixture.assertNoExtraEffects();
    });

    it('cannot close a restored page from a Save held across pagehide and pageshow', async (test) => {
        const fixture = await mount(test, makeForm());
        const advance = fixture.clock();
        await fixture.begin();
        fixture.pageTransition('pagehide');
        fixture.pageTransition('pageshow');
        await advance(0);
        assert.equal(fixture.snapshot().closeAttempts, 0);

        fixture.receive(saveAccepted());
        await waitFor(fixture.idle);
        await advance(10_000);
        assert.equal(fixture.snapshot().closeAttempts, 0);
        assert.doesNotMatch(
            fixture.snapshot().text ?? '',
            /Closing the form|You can close this page/
        );
        fixture.assertNoExtraEffects();
    });

    it('shows the sanitized static success body before the independently delayed close', async (test) => {
        const form = makeForm({ closeDelay: 2, successMessageDelay: 1 });
        Object.assign(form.payload.publicFields.state, {
            successAction: true,
            successMessageType: 'static',
            successMessageStatic:
                '<p onclick="untrusted()">Saved <strong>offline</strong></p>' +
                '<script>untrusted()</script>',
        });
        const fixture = await mount(test, form, { retainLoadedForm: true });
        const advance = fixture.clock();
        await fixture.begin();
        Object.assign(form.payload.publicFields.state, {
            successMessageStatic: '<p>Newer configured body</p>',
            successMessageDelay: 9,
            closeDelay: 12,
        });
        form.language = 'fr';
        await advance(3000);
        assert.equal(fixture.snapshot().closeAttempts, 0);
        assert.doesNotMatch(fixture.snapshot().text ?? '', /Saved offline/);

        fixture.receive(saveAccepted());
        await waitFor(fixture.idle);
        assert.ok(
            fixture.screen.querySelector(
                '[role="status"][aria-label="Loading"]'
            )
        );
        assert.doesNotMatch(fixture.snapshot().text ?? '', /Saved offline/);
        await advance(999);
        assert.doesNotMatch(fixture.snapshot().text ?? '', /Saved offline/);
        assert.equal(fixture.snapshot().closeAttempts, 0);

        await advance(1);
        assert.equal(
            fixture.screen.querySelector('strong')?.textContent,
            'offline'
        );
        assert.equal(fixture.screen.querySelector('script, [onclick]'), null);
        assert.equal(fixture.screen.querySelector('[role="status"]'), null);
        assert.match(fixture.snapshot().text ?? '', /Closing the form/);
        await advance(1999);
        assert.match(fixture.snapshot().text ?? '', /Saved offline/);
        assert.equal(fixture.snapshot().closeAttempts, 0);

        await advance(1);
        assert.equal(fixture.snapshot().closeAttempts, 1);
        assert.match(fixture.snapshot().text ?? '', /You can close this page/);
        assert.match(fixture.snapshot().text ?? '', /Saved offline/);
        assert.doesNotMatch(
            fixture.snapshot().text ?? '',
            /Newer configured body/
        );
        await advance(10_000);
        assert.equal(fixture.snapshot().closeAttempts, 1);
        fixture.assertNoExtraEffects();
    });

    it('attempts close while Closing is visible and cannot replace a newer visitor with fallback', async (test) => {
        const during: string[] = [];
        const closingNotices: Pick<Element, 'isConnected' | 'textContent'>[] =
            [];
        let onClose: () => void = () => {};
        const fixture = await mount(test, makeForm(), {
            onClose: () => onClose(),
        });
        onClose = () => {
            const notice = [...fixture.screen.querySelectorAll('p')].find(
                (node) =>
                    node.textContent === 'Closing the form...' ||
                    node.textContent === 'You can close this page'
            );
            during.push(notice?.textContent ?? '');
            if (notice != null) closingNotices.push(notice);
            fixture.switchVisitor('B');
        };
        const advance = fixture.clock();
        await fixture.begin();
        fixture.receive(saveAccepted());
        await advance(10_000);

        assert.equal(fixture.snapshot().closeAttempts, 1);
        assert.deepEqual(during, ['Closing the form...']);
        assert.equal(closingNotices[0]?.isConnected, false);
        assert.equal(closingNotices[0]?.textContent, 'Closing the form...');
        assert.match(fixture.snapshot().status ?? '', /Switched to Visitor B/);
        assert.doesNotMatch(
            fixture.snapshot().text ?? '',
            /You can close this page/
        );
        fixture.assertNoExtraEffects();
    });

    it('leaves a non-Close Create and an existing-record Close on their prior completion path', async (test) => {
        for (const form of [
            makeForm({ action: 'redirect' }),
            makeForm({ edit: true }),
        ]) {
            await test.test(form.payload.formRecord.type, async (subtest) => {
                const fixture = await mount(subtest, form);
                const advance = fixture.clock();
                await fixture.begin();
                fixture.receive(saveAccepted());
                await waitFor(fixture.idle);
                await advance(10_000);

                assert.equal(fixture.snapshot().closeAttempts, 0);
                assert.match(
                    fixture.snapshot().text ?? '',
                    /Choose Reload when ready/
                );
                fixture.assertNoExtraEffects();
            });
        }
    });
});
