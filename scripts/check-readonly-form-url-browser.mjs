// Run against an offline installed SDK package, using its shipped starter sources.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { createReviewFixture } from './build-privacy-browser-proof.mjs';

const [installedPackage, evidenceDirectory, mode = 'candidate'] =
    process.argv.slice(2);
assert(
    installedPackage &&
        evidenceDirectory &&
        ['baseline', 'candidate'].includes(mode)
);
const output = resolve(evidenceDirectory);
mkdirSync(output, { recursive: true });
const starter = resolve(installedPackage, 'examples/browser');
const html = readFileSync(join(starter, 'index.html'));
const css = readFileSync(join(starter, 'styles.css'));
const compiled = await build({
    entryPoints: [join(starter, 'src/main.ts')],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    write: false,
});

const longUrl =
    'https://example.test/research/project-notes-and-release-evidence/2026/visitor-form-application-with-long-resource-identifier?campaign=native-layout-comparison-and-keyboard-focus#source';
const shortUrl = 'https://example.test/brief';
const editableUrl = 'https://example.test/editable';
const nameValue = 'Parker Sample';
const loaded = createReviewFixture('review-answers').page();
const payload = loaded.payload;
const schemas = payload.fieldIdsToSchemas;
const remake = (id, template, name, miniExtConfig) => {
    const next = structuredClone(schemas[template]);
    next.airtableField.id = id;
    next.airtableField.name = name;
    next.miniExtConfig = miniExtConfig;
    return next;
};
const plain = {
    title: 'Website',
    readOnly: true,
    displayAsButton: false,
    displayAsAttachments: false,
};
const entries = [
    remake('fld_long', 'fld_review_url', 'Long website storage', plain),
    remake('fld_name', 'fld_review_title', 'Name', {}),
    remake('fld_short', 'fld_review_url', 'Short website storage', plain),
    remake('fld_editable', 'fld_review_url', 'Editable Website', {}),
];
payload.fieldIdsInForm = entries.map(({ airtableField }) => airtableField.id);
payload.fieldIdsToSchemas = Object.fromEntries(
    entries.map((schema) => [schema.airtableField.id, schema])
);
payload.fieldNamesToSchemas = Object.fromEntries(
    entries.map((schema) => [schema.airtableField.name, schema])
);
const originalValues = {
    fld_long: longUrl,
    fld_name: nameValue,
    fld_short: shortUrl,
    fld_editable: editableUrl,
};
payload.formRecord.data = structuredClone(originalValues);

const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const assets = new Map([
    ['/', ['text/html', html]],
    ['/styles.css', ['text/css', css]],
    ['/main.js', ['text/javascript', compiled.outputFiles[0].contents]],
]);

async function measureLink(link, expected) {
    const box = await link.evaluate((node) => {
        const text = node.firstChild;
        const range = document.createRange();
        const lines = new Map();
        for (let index = 0; index < text.length; index++) {
            range.setStart(text, index);
            range.setEnd(text, index + 1);
            const { y } = range.getBoundingClientRect();
            lines.set(y, (lines.get(y) ?? '') + text.data[index]);
        }
        range.selectNodeContents(node);
        const { left, right } = node.getBoundingClientRect();
        return {
            href: node.getAttribute('href'),
            url: node.href,
            text: node.textContent,
            lines: [...lines.values()],
            horizontalBounds: [left, right],
            fragments: Array.from(range.getClientRects(), (fragment) => ({
                left: fragment.left,
                right: fragment.right,
                width: fragment.width,
                height: fragment.height,
            })),
            fontFamily: getComputedStyle(node).fontFamily,
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: innerWidth,
        };
    });
    assert.equal(box.href, expected);
    assert.equal(box.url, expected);
    assert.equal(box.text, expected);
    assert.equal(box.lines.join(''), expected);
    assert.equal(box.documentWidth, box.viewportWidth);
    for (const { left, right, width, height } of box.fragments) {
        assert(width > 0 && height > 0);
        assert(left >= box.horizontalBounds[0] - 1);
        assert(right <= box.horizontalBounds[1] + 1);
    }
    return box;
}

const browser = await chromium.launch({
    executablePath:
        process.env.SDK_READONLY_URL_CHROMIUM ?? '/usr/bin/chromium',
    headless: true,
    args: ['--disable-background-networking'],
});
const receipts = [];
try {
    for (const [width, height] of [
        [375, 780],
        [1280, 720],
    ]) {
        const context = await browser.newContext({
            viewport: { width, height },
            deviceScaleFactor: 1,
            serviceWorkers: 'block',
        });
        try {
            const page = await context.newPage();
            page.setDefaultTimeout(10000);
            const requests = [],
                operations = [],
                blocked = [],
                errors = [],
                popups = [],
                navigation = [];
            context.on('request', (request) => requests.push(request.url()));
            page.on('pageerror', (error) => errors.push(error.message));
            page.on('popup', (next) => popups.push(next.url()));
            await context.route('**/*', (route) => {
                const url = new URL(route.request().url());
                const asset = url.origin === origin && assets.get(url.pathname);
                if (asset)
                    return route.fulfill({
                        contentType: asset[0],
                        body: Buffer.from(asset[1]),
                    });
                if (
                    url.origin === api &&
                    url.searchParams.get('route') === 'fetchExtensionForEndUser'
                ) {
                    operations.push('fetchExtensionForEndUser');
                    return route.fulfill({ json: loaded });
                }
                blocked.push(url.href);
                return route.abort();
            });
            await page.goto(origin);
            await page.locator('#api-origin').fill(api);
            await page.locator('#share-id').fill('direct_url_synthetic');
            await page.locator('#record-id').fill(payload.formRecord.recordId);
            await page
                .getByRole('button', { name: 'Connect and load' })
                .click();
            const name = page.locator('input[data-field-id=fld_name]');
            await name.waitFor();
            await page.waitForFunction(
                () =>
                    document
                        .querySelector('#screen')
                        .getAttribute('aria-busy') === 'false'
            );
            await page.evaluate(() => document.fonts.ready);
            assert.equal(await name.inputValue(), nameValue);
            const editable = page.locator(
                'input[type=url][data-field-id=fld_editable]'
            );
            assert.equal(await editable.inputValue(), editableUrl);
            assert.equal(await editable.isEditable(), true);
            assert.equal(
                await editable.evaluate((node) => node.closest('[inert]')),
                null
            );

            const links = [];
            if (mode === 'baseline') {
                for (const [id, expected] of [
                    ['fld_long', longUrl],
                    ['fld_short', shortUrl],
                ]) {
                    const input = page.locator(
                        `input[type=url][data-field-id=${id}]`
                    );
                    assert.equal(await input.inputValue(), expected);
                    assert.equal(await input.isDisabled(), true);
                    assert.equal(
                        await input.evaluate(
                            (node) => !!node.closest('[inert]')
                        ),
                        true
                    );
                    assert.equal(
                        await page
                            .getByRole('link', { name: expected, exact: true })
                            .count(),
                        0
                    );
                    links.push({ id, text: expected, disabled: true });
                }
            } else {
                for (const [id, expected] of [
                    ['fld_long', longUrl],
                    ['fld_short', shortUrl],
                ]) {
                    const link = page.getByRole('link', {
                        name: expected,
                        exact: true,
                    });
                    assert.equal(await link.count(), 1);
                    assert.equal(await link.getAttribute('data-field-id'), id);
                    assert.equal(await link.getAttribute('target'), '_blank');
                    assert.equal(
                        await link.evaluate((node) => node.tabIndex),
                        0
                    );
                    assert.equal(
                        await link.evaluate(
                            (node) => !!node.closest('[inert]')
                        ),
                        false
                    );
                    links.push({ id, ...(await measureLink(link, expected)) });
                }
                assert(links[0].lines.length > 1);
                assert.equal(links[1].lines.length, 1);
            }

            await name.focus();
            await page.evaluate(() => {
                const observed = {
                    edits: 0,
                    submits: 0,
                    linkActivations: 0,
                    tabs: [],
                };
                window.readonlyUrlTraversal = observed;
                for (const type of ['input', 'change']) {
                    document.addEventListener(
                        type,
                        () => observed.edits++,
                        true
                    );
                }
                document.addEventListener(
                    'submit',
                    () => observed.submits++,
                    true
                );
                document.addEventListener(
                    'click',
                    (event) => {
                        if (event.target.closest('a[href]'))
                            observed.linkActivations++;
                    },
                    true
                );
                document.addEventListener(
                    'keydown',
                    (event) => {
                        if (event.key === 'Tab')
                            observed.tabs.push({
                                trusted: event.isTrusted,
                                backward: event.shiftKey,
                            });
                    },
                    true
                );
            });
            page.on('framenavigated', (frame) => {
                if (frame === page.mainFrame()) navigation.push(frame.url());
            });
            const requestMark = requests.length;
            const steps =
                mode === 'baseline'
                    ? [
                          ['Shift+Tab', 'logout'],
                          ['Tab', 'fld_name'],
                          ['Tab', 'fld_editable'],
                          ['Shift+Tab', 'fld_name'],
                      ]
                    : [
                          ['Shift+Tab', 'fld_long'],
                          ['Tab', 'fld_name'],
                          ['Tab', 'fld_short'],
                          ['Shift+Tab', 'fld_name'],
                          ['Shift+Tab', 'fld_long'],
                      ];
            const focus = [];
            for (const [key, wanted] of steps) {
                await page.keyboard.press(key);
                const active = await page.evaluate(() => {
                    const node = document.activeElement;
                    const style = getComputedStyle(node);
                    return {
                        field:
                            node.dataset.fieldId ||
                            node.id ||
                            node.textContent.trim(),
                        tag: node.tagName,
                        visible: node.matches(':focus-visible'),
                        outline: style.outlineStyle,
                        outlineWidth: style.outlineWidth,
                    };
                });
                assert.equal(active.field, wanted, key);
                if (mode === 'candidate') {
                    assert.equal(active.visible, true, wanted);
                    assert.notEqual(active.outline, 'none', wanted);
                    assert(Number.parseFloat(active.outlineWidth) > 0);
                }
                focus.push({ key, ...active });
            }
            const events = await page.evaluate(
                () => window.readonlyUrlTraversal
            );
            assert.deepEqual(events, {
                edits: 0,
                submits: 0,
                linkActivations: 0,
                tabs: steps.map(([key]) => ({
                    trusted: true,
                    backward: key === 'Shift+Tab',
                })),
            });
            const afterTraversal = requests.slice(requestMark);
            assert.deepEqual(afterTraversal, []);
            assert.deepEqual(operations, ['fetchExtensionForEndUser']);
            assert.deepEqual(
                [blocked, errors, popups, navigation],
                [[], [], [], []]
            );
            assert.equal(context.pages().length, 1);
            assert.deepEqual(payload.formRecord.data, originalValues);
            assert.equal(await name.inputValue(), nameValue);
            assert.equal(await editable.inputValue(), editableUrl);
            if (mode === 'candidate')
                await page.screenshot({
                    path: join(output, `focused-${width}.png`),
                });
            receipts.push({
                width,
                height,
                links,
                focus,
                events,
                afterTraversal,
                operations,
                blocked,
                errors,
                popups,
                navigation,
            });
        } finally {
            await context.close();
        }
    }
    const result = { chromium: browser.version(), mode, receipts };
    writeFileSync(
        join(output, 'browser.json'),
        JSON.stringify(result, null, 2) + '\n'
    );
    console.log(
        JSON.stringify({
            chromium: result.chromium,
            mode,
            widths: receipts.map(({ width, links }) => ({
                width,
                lines: links.map((link) => link.lines?.length ?? 0),
            })),
        })
    );
} finally {
    await browser.close();
}
