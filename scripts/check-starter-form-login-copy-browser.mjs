// Exercise the copied or archived starter in Chromium without a provider.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4173';
const loadRoute = 'fetchExtensionForEndUser';
const loginRoute = 'loginIntoExtensionUsingLoginPageExtension';
const title = 'Renew your membership';
const instruction = 'Use the email we have on file.';
const subtitle = '<p>' + instruction + '</p>';
const submit = 'Open renewal';
const defaultTitle = 'Visitor login';
const defaultSubmit = 'Log in and use session';
const emailAddress = 'renewal@example.test';
const safeHref = 'https://example.invalid/renewals';
const richSubtitle =
    '<p onclick="void(0)">Use the <strong>email</strong> we have on <em>file</em>. ' +
    '<a href="' +
    safeHref +
    '">Renewal policy</a> ' +
    '<a href="javascript:void(0)">Blocked link</a></p>' +
    '<script>void(0)</script><form><input><button>Instruction action</button></form>' +
    '<iframe src="http://example.invalid/disallowed"></iframe>';

const scenes = [
    { name: 'all', title, subtitle, submit },
    { name: 'title-only', title },
    { name: 'subtitle-only', subtitle },
    { name: 'submit-only', submit },
    { name: 'unset' },
    { name: 'disabled', title, subtitle, submit, disabled: true },
    { name: 'portal', title, subtitle, submit, portal: true },
    { name: 'sanitized-subtitle', subtitle: richSubtitle, rich: true },
    {
        name: 'literal-labels',
        title: '<em>Membership renewal</em>',
        submit: '<strong>Continue</strong>',
    },
    { name: 'submit-control', title, subtitle, submit, click: true },
];

function readStarter(starterDirectory) {
    const directory = existsSync(join(starterDirectory, 'starter', 'main.js'))
        ? join(starterDirectory, 'starter')
        : starterDirectory;
    const bytes = (name) => readFileSync(join(directory, name));
    const main = bytes('main.js');
    let html = bytes('index.html').toString('utf8');
    const css = bytes('styles.css');
    const assets = new Map();
    const asset = (path, contentType, body) =>
        assets.set(path, { contentType, body });
    // The official proof uses a different synthetic bootstrap. Keep the
    // archived CSP and serve the exact compiled starter entry in its place.
    const bootstrap = 'src="./bootstrap.js"';
    if (html.includes(bootstrap)) {
        assert.equal(html.split(bootstrap).length, 2);
        html = html.replace(bootstrap, 'src="./main.js"');
        asset(
            '/proof.css',
            'text/css',
            readFileSync(join(directory, '..', 'proof.css'))
        );
    }
    asset('/', 'text/html', html);
    asset('/main.js', 'text/javascript', main);
    asset('/styles.css', 'text/css', css);
    asset('/favicon.ico', 'image/x-icon', Buffer.alloc(0));
    return {
        assets,
        starterSha256: createHash('sha256').update(main).digest('hex'),
    };
}

async function loadFixtures() {
    // Reuse the wire-complete auth fixture used by the starter reproduction.
    const { outputFiles } = await build({
        stdin: {
            contents:
                "export {loginPage} from './test/authFixtures.ts';" +
                "export {publicPortalFields} from './test/runtimeFixtures.ts';",
            resolveDir: root,
        },
        bundle: true,
        write: false,
        platform: 'node',
        format: 'esm',
        target: 'node24',
    });
    return import(
        'data:text/javascript;base64,' +
            Buffer.from(outputFiles[0].contents).toString('base64')
    );
}

function authPage(fixtures, scene) {
    const page = fixtures.loginPage();
    page.language = 'en';
    const id = 'field_email';
    const email = {
        fieldType: 'email',
        miniExtConfig: {},
        airtableField: {
            id,
            name: 'Email',
            isComputed: false,
            config: { type: 'email', options: null },
        },
    };
    Object.assign(page.payload, {
        loginFieldNames: ['Email'],
        loginFieldIds: [id],
        fieldNamesToSchemas: { Email: email },
        fieldIdsToSchemas: { [id]: email },
        prefillFieldNamesToValues: {},
        prefillLoginRecordId: null,
        ...(scene.portal
            ? { publicFields: fixtures.publicPortalFields() }
            : {}),
    });
    const state = page.payload.publicFields.state;
    state.ifRecordDoesNotExist = null;
    for (const [key, flag, name] of [
        ['title', 'enableLoginPageTitle', 'loginPageTitle'],
        ['subtitle', 'enableLoginPageSubtitle', 'loginPageSubtitle'],
        [
            'submit',
            'enableLoginPageCustomSubmitButtonLabel',
            'loginPageSubmitButtonLabel',
        ],
    ]) {
        if (scene[key] !== undefined) {
            state[flag] = !scene.disabled;
            state[name] = scene[key];
        }
    }
    return page;
}

async function inspectRichInstructions(block) {
    const paragraph = block.locator('p');
    assert.equal(await paragraph.count(), 1);
    assert.match(
        await paragraph.innerText(),
        /Use the email we have on file\./
    );
    assert.equal(await paragraph.locator('strong').innerText(), 'email');
    assert.equal(await paragraph.locator('em').innerText(), 'file');
    const safeLink = paragraph.getByRole('link', {
        name: 'Renewal policy',
        exact: true,
    });
    assert.equal(await safeLink.getAttribute('href'), safeHref);
    assert.equal(await safeLink.getAttribute('target'), '_blank');
    assert.deepEqual((await safeLink.getAttribute('rel')).split(/\s+/).sort(), [
        'noopener',
        'noreferrer',
    ]);
    assert.equal(
        await paragraph
            .getByText('Blocked link', { exact: true })
            .getAttribute('href'),
        null
    );
    assert.equal(
        await block
            .locator('script,form,input,button,iframe,[onclick]')
            .count(),
        0
    );
}

async function runCase(browser, fixture, scene, assets, baseline) {
    const context = await browser.newContext({
        viewport: { width: 375, height: 900 },
        serviceWorkers: 'block',
    });
    const refused = [];
    try {
        await context.route('**/*', (route) => {
            const request = route.request();
            const url = new URL(request.url());
            const asset =
                url.origin === origin &&
                request.method() === 'GET' &&
                assets.get(url.pathname);
            if (asset) return route.fulfill(asset);
            refused.push({ origin: url.origin, path: url.pathname });
            return route.abort();
        });
        await context.addInitScript(
            ({ fixture, origin, loadRoute, loginRoute, click }) => {
                const calls = [];
                const submits = [];
                window.__starterLoginReceipt = () => ({ calls, submits });
                document.addEventListener(
                    'submit',
                    (event) => {
                        if (!event.target.matches('#screen form')) return;
                        submits.push({
                            trusted: event.isTrusted,
                            ownButton: event.submitter?.form === event.target,
                            submitText: event.submitter?.textContent,
                        });
                    },
                    true
                );
                window.fetch = async (input, init) => {
                    const url = new URL(
                        typeof input === 'string' || input instanceof URL
                            ? input
                            : input.url
                    );
                    const route = url.searchParams.get('route');
                    const method = init?.method ?? 'GET';
                    const body =
                        init?.body == null ? null : JSON.parse(init.body);
                    calls.push({ route, method, body });
                    if (
                        url.origin === origin &&
                        url.pathname === '/api/v1' &&
                        method === 'POST'
                    ) {
                        if (route === loadRoute && calls.length === 1)
                            return Response.json(fixture);
                        if (click && route === loginRoute && calls.length === 2)
                            return Response.json({ type: 'no-record' });
                    }
                    throw new Error(
                        'Unexpected manual Login fixture route ' + route
                    );
                };
            },
            {
                fixture,
                origin,
                loadRoute,
                loginRoute,
                click: scene.click === true,
            }
        );

        const page = await context.newPage();
        page.setDefaultTimeout(5_000);
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        await page.goto(origin);
        await page.locator('#api-origin').fill(origin);
        await page.locator('#share-id').fill('share_example');
        await page
            .getByRole('button', { name: 'Connect and load', exact: true })
            .click();
        await page.waitForFunction(
            () =>
                document.querySelector('#screen')?.getAttribute('aria-busy') ===
                    'false' &&
                document.querySelector('#screen form input[type="email"]') !==
                    null
        );

        const custom = !baseline && !scene.portal && !scene.disabled;
        const headingText = (custom && scene.title) || defaultTitle;
        const submitText = (custom && scene.submit) || defaultSubmit;
        const form = page.locator('#screen form');
        const heading = form.getByRole('heading', {
            name: headingText,
            level: 2,
            exact: true,
        });
        const primary = form.getByRole('button', {
            name: submitText,
            exact: true,
        });
        const email = form.getByRole('textbox', { name: 'Email', exact: true });
        const instructions = form.locator('.starter-form-login-instructions');
        assert.equal(await form.count(), 1);
        assert.equal(await form.locator('button[type="submit"]').count(), 1);
        assert.equal(
            await heading.count(),
            1,
            'Expected the accessible Login heading: ' + headingText
        );
        assert.equal(await heading.innerText(), headingText);
        assert.equal(await heading.locator('em,strong').count(), 0);
        assert.equal(await primary.locator('em,strong').count(), 0);
        assert.equal(await primary.getAttribute('type'), 'submit');
        assert.equal(
            await primary.evaluate(
                (button) =>
                    button.form === button.closest('form') &&
                    button.form === document.querySelector('#screen form') &&
                    button.form.querySelector('input[type="email"]').form ===
                        button.form
            ),
            true
        );
        const initialEmail = await email.inputValue();
        const editable = await email.isEditable();
        assert.equal(initialEmail, '');
        assert.equal(editable, true);

        if (custom && scene.subtitle) {
            assert.equal(await instructions.isVisible(), true);
            assert.equal(
                await heading.evaluate(
                    (node) =>
                        node.nextElementSibling.classList.contains(
                            'starter-form-login-instructions'
                        ) &&
                        node.nextElementSibling.nextElementSibling.classList.contains(
                            'fields'
                        )
                ),
                true
            );
            if (scene.rich) await inspectRichInstructions(instructions);
            else
                assert.equal(
                    await instructions.locator('p').innerText(),
                    instruction
                );
        } else {
            assert.equal(await instructions.count(), 0);
            assert.equal((await form.innerText()).includes(instruction), false);
        }

        const receipt = () =>
            page.evaluate(() => window.__starterLoginReceipt());
        let observed = await receipt();
        assert.deepEqual(
            observed.calls.map(({ route }) => route),
            [loadRoute]
        );
        assert.deepEqual(observed.submits, []);
        if (scene.click) {
            await email.fill(emailAddress);
            await primary.click();
            await page
                .getByText('No matching login record was found.', {
                    exact: true,
                })
                .waitFor();
            observed = await receipt();
            assert.deepEqual(
                observed.calls.map(({ route }) => route),
                [loadRoute, loginRoute]
            );
            assert.deepEqual(observed.calls[1].body, {
                extensionId: fixture.extensionId,
                loginCredentials: { Email: emailAddress },
                miniExtStorageV4: {},
            });
            assert.deepEqual(observed.submits, [
                { trusted: true, ownButton: true, submitText },
            ]);
        }
        assert.deepEqual(refused, []);
        assert.deepEqual(pageErrors, []);
        return {
            name: scene.name,
            heading: headingText,
            submit: submitText,
            instruction:
                (await instructions.count()) === 0
                    ? null
                    : await instructions.locator('p').innerText(),
            initialEmail,
            editable,
            routes: observed.calls.map(({ route }) => route),
            submits: observed.submits,
            ...(scene.click ? { loginInput: observed.calls[1].body } : {}),
        };
    } finally {
        await context.close();
    }
}

export async function checkStarterFormLoginCopyBrowser({
    starterDirectory,
    browser,
    baseline = false,
}) {
    const { assets, starterSha256 } = readStarter(starterDirectory);
    const fixtures = await loadFixtures();
    const selected = baseline
        ? scenes.filter(({ name, click }) => name === 'all' || click)
        : scenes;
    const cases = [];
    for (const scene of selected)
        cases.push(
            await runCase(
                browser,
                authPage(fixtures, scene),
                scene,
                assets,
                baseline
            )
        );
    return { browser: browser.version(), starterSha256, baseline, cases };
}

if (
    process.argv[1] &&
    pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
    const [directory, output, mode = 'candidate'] = process.argv.slice(2);
    assert.ok(
        directory && output && ['baseline', 'candidate'].includes(mode),
        'Provide the built starter directory, report path, and optional baseline mode.'
    );
    const { chromium } = require('playwright');
    const executablePath = process.env.SDK_NATIVE_CHROMIUM;
    const browser = await chromium.launch({
        ...(executablePath ? { executablePath } : { channel: 'chrome' }),
        headless: true,
        chromiumSandbox: true,
        args: ['--disable-background-networking'],
    });
    try {
        const report = await checkStarterFormLoginCopyBrowser({
            starterDirectory: resolve(directory),
            browser,
            baseline: mode === 'baseline',
        });
        mkdirSync(dirname(resolve(output)), { recursive: true });
        const json = JSON.stringify(report, null, 2) + '\n';
        writeFileSync(output, json);
        process.stdout.write(json);
    } finally {
        await browser.close();
    }
}
