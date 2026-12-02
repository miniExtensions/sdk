// Run against an offline-installed SDK. This opens an isolated Chromium page.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { portalRecipeFixtures } from './portal-recipe-checks.mjs';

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
const built = await build({
    entryPoints: [join(starter, 'src/main.ts')],
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    write: false,
});
const assets = new Map([
    ['/', ['text/html', readFileSync(join(starter, 'index.html'))]],
    ['/styles.css', ['text/css', readFileSync(join(starter, 'styles.css'))]],
    ['/main.js', ['text/javascript', built.outputFiles[0].contents]],
]);

const { makePortal, makeForm, page: records, record } = portalRecipeFixtures;
const ids = ['rec_previous', 'rec_current', 'rec_next'];
const portal = makePortal();
const field = portal.payload.fieldIdsToSchemas.fld_children.miniExtConfig;
field.disableInlineEdit = false;
field.customViews = [{ id: 'view_example', config: { name: 'Example view' } }];
const children = new Map(
    ids.map((recordId) => {
        const child = makeForm({
            childExtensionInfo: {
                accessType: { type: 'edit', childExtensionRecordId: recordId },
            },
        });
        child.payload.formRecord.data.fld_title = recordId;
        return [recordId, child];
    })
);
const rows = records(ids.map((id, index) => record(id, id, index + 1)));
const origin = 'http://127.0.0.1:4173';
const api = 'https://synthetic-sdk.invalid';
const expectedLabels = {
    es: ['Anterior', 'Siguiente'],
    en: ['Previous record', 'Next record'],
};
const nav = '[data-portal-side-panel-navigation]';
const direction = (name) =>
    `${nav} [data-portal-navigation-direction="${name}"]`;

async function readNavigation(page, cdp, labels, disabled) {
    const {
        root: { nodeId: documentId },
    } = await cdp.send('DOM.getDocument', { depth: 0 });
    const result = [];
    for (const [index, name] of ['previous', 'next'].entries()) {
        const { nodeId } = await cdp.send('DOM.querySelector', {
            nodeId: documentId,
            selector: direction(name),
        });
        assert(nodeId);
        const {
            nodes: [ax],
        } = await cdp.send('Accessibility.getPartialAXTree', {
            nodeId,
            fetchRelatives: false,
        });
        const button = page
            .locator(nav)
            .getByRole('button', { name: labels[index], exact: true });
        assert.equal(await button.count(), 1);
        assert.equal(await button.isVisible(), true);
        assert.equal(await button.textContent(), labels[index]);
        assert.equal(await button.isDisabled(), disabled[index]);
        assert.equal(ax.ignored, false);
        assert.equal(ax.role.value, 'button');
        assert.equal(ax.name.value, labels[index]);
        const axDisabled =
            ax.properties?.find((entry) => entry.name === 'disabled')?.value
                .value === true;
        assert.equal(axDisabled, disabled[index]);
        result.push({
            direction: name,
            text: labels[index],
            accessibleName: ax.name.value,
            disabled: axDisabled,
        });
    }
    return result;
}

const browser = await chromium.launch({
    executablePath:
        process.env.SDK_ADJACENT_LANGUAGE_CHROMIUM ?? '/usr/bin/chromium',
    headless: true,
    args: ['--disable-background-networking'],
});
const receipts = [];
try {
    const context = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        serviceWorkers: 'block',
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    page.setDefaultTimeout(10000);
    const calls = [],
        requests = [],
        blocked = [],
        errors = [],
        popups = [],
        navigations = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('popup', (opened) => popups.push(opened.url()));
    context.on('request', (request) => requests.push(request.url()));
    let rootLanguage, childLanguage;
    await context.route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const asset = url.origin === origin && assets.get(url.pathname);
        if (asset)
            return route.fulfill({
                contentType: asset[0],
                body: Buffer.from(asset[1]),
            });
        if (url.origin === api && request.method() === 'POST') {
            const operation = url.searchParams.get('route');
            const body = request.postDataJSON();
            const id =
                body.childExtensionInfo?.accessType?.childExtensionRecordId ??
                null;
            calls.push([operation, id]);
            if (
                operation === 'fetchExtensionForEndUser' &&
                (id === null || children.has(id))
            ) {
                const result = structuredClone(
                    id === null ? portal : children.get(id)
                );
                result.language = id === null ? rootLanguage : childLanguage;
                return route.fulfill({ json: result });
            }
            if (operation === 'fetchRecordsForLinkedTableOnPortal') {
                return route.fulfill({ json: rows });
            }
        }
        blocked.push(url.href);
        return route.abort();
    });
    await page.goto(origin);
    page.on('framenavigated', (frame) => {
        if (frame === page.mainFrame()) navigations.push(frame.url());
    });
    await page.evaluate(() => {
        const events = { edits: 0, submits: 0, keys: [] };
        window.adjacentLanguageEvents = events;
        for (const type of ['input', 'change', 'submit']) {
            document.addEventListener(
                type,
                () => {
                    if (!window.watchAdjacentLanguage) return;
                    if (type === 'submit') events.submits++;
                    else events.edits++;
                },
                true
            );
        }
        document.addEventListener(
            'keydown',
            (event) => {
                if (
                    window.watchAdjacentLanguage &&
                    (event.key === 'Tab' || event.key === 'Enter')
                ) {
                    events.keys.push({
                        key: event.key,
                        trusted: event.isTrusted,
                        direction:
                            document.activeElement?.dataset
                                .portalNavigationDirection,
                    });
                }
            },
            true
        );
    });
    const current = () => page.locator('input[data-field-id="fld_title"]');
    let earlierPrevious;
    for (const [index, [parent, child]] of [
        ['es', 'en'],
        ['en', 'es'],
        ['es', 'fr'],
    ].entries()) {
        if (index !== 0) {
            await page.locator('#disconnect').click();
            await page.locator(nav).waitFor({ state: 'detached' });
        }
        rootLanguage = parent;
        childLanguage = child;
        const callMark = calls.length;
        const requestMark = requests.length;
        await page.locator('#api-origin').fill(api);
        await page.locator('#share-id').fill(`adjacent_language_${index}`);
        await page.getByRole('button', { name: 'Connect and load' }).click();
        await page
            .getByRole('button', { name: 'Load records', exact: true })
            .click();
        await page
            .locator('tr[data-record-id="rec_current"]')
            .getByRole('button', { name: 'Open Form', exact: true })
            .click();
        await page.locator(direction('next')).waitFor();
        assert.equal(await current().inputValue(), 'rec_current');
        const labels = expectedLabels[mode === 'baseline' ? 'en' : parent];
        const middle = await readNavigation(page, cdp, labels, [false, false]);
        const previous = await page
            .locator(direction('previous'))
            .elementHandle();
        const next = await page.locator(direction('next')).elementHandle();
        const reusedAcrossReconnect =
            earlierPrevious == null
                ? null
                : await earlierPrevious.evaluate(
                      (button, selector) =>
                          document.querySelector(selector) === button,
                      direction('previous')
                  );
        if (index !== 0)
            assert.equal(reusedAcrossReconnect, mode === 'baseline');
        await earlierPrevious?.dispose();
        earlierPrevious = previous;

        await page.evaluate(() => {
            window.watchAdjacentLanguage = true;
            Object.assign(window.adjacentLanguageEvents, {
                edits: 0,
                submits: 0,
                keys: [],
            });
        });
        await previous.focus();
        await page.keyboard.press('Tab');
        assert.equal(
            await next.evaluate((button) => document.activeElement === button),
            true
        );
        await page.keyboard.press('Enter');
        await page.waitForFunction(
            ({ nextSelector, previousSelector }) =>
                document.querySelector(nextSelector)?.disabled === true &&
                document.querySelector('input[data-field-id="fld_title"]')
                    ?.value === 'rec_next' &&
                document.activeElement ===
                    document.querySelector(previousSelector),
            {
                nextSelector: direction('next'),
                previousSelector: direction('previous'),
            }
        );
        const last = await readNavigation(page, cdp, labels, [false, true]);
        assert.equal(
            await previous.evaluate(
                (button) => document.activeElement === button
            ),
            true
        );
        assert.equal(
            await next.evaluate(
                (button, selector) =>
                    document.querySelector(selector) === button,
                direction('next')
            ),
            true
        );

        await page.keyboard.press('Enter');
        await page.waitForFunction(
            ({ nextSelector, previousSelector }) =>
                document.querySelector(nextSelector)?.disabled === false &&
                document.querySelector('input[data-field-id="fld_title"]')
                    ?.value === 'rec_current' &&
                document.activeElement ===
                    document.querySelector(previousSelector),
            {
                nextSelector: direction('next'),
                previousSelector: direction('previous'),
            }
        );
        const restored = await readNavigation(page, cdp, labels, [
            false,
            false,
        ]);
        assert.equal(
            await previous.evaluate(
                (button) => document.activeElement === button
            ),
            true
        );
        assert.equal(
            await next.evaluate(
                (button, selector) =>
                    document.querySelector(selector) === button,
                direction('next')
            ),
            true
        );
        await next.dispose();

        const events = await page.evaluate(() => {
            window.watchAdjacentLanguage = false;
            return window.adjacentLanguageEvents;
        });
        const actual = calls.slice(callMark);
        assert.deepEqual(actual, [
            ['fetchExtensionForEndUser', null],
            ['fetchRecordsForLinkedTableOnPortal', null],
            ['fetchExtensionForEndUser', 'rec_current'],
            ['fetchExtensionForEndUser', 'rec_next'],
            ['fetchExtensionForEndUser', 'rec_current'],
        ]);
        assert.equal(requests.length - requestMark, actual.length);
        assert.deepEqual(events, {
            edits: 0,
            submits: 0,
            keys: [
                { key: 'Tab', trusted: true, direction: 'previous' },
                { key: 'Enter', trusted: true, direction: 'next' },
                { key: 'Enter', trusted: true, direction: 'previous' },
            ],
        });
        receipts.push({
            portalLanguage: parent,
            childLanguage: child,
            middle,
            last,
            restored,
            focusAtBoundary: 'previous',
            focusOnReturn: 'previous',
            reusedAcrossReconnect,
            sameButtonsAcrossSiblings: true,
            calls: actual,
            events,
        });
    }
    await earlierPrevious?.dispose();
    assert.deepEqual([blocked, errors, popups, navigations], [[], [], [], []]);
    assert.equal(context.pages().length, 1);
    const result = {
        chromium: browser.version(),
        mode,
        receipts,
        blocked,
        errors,
        popups,
        navigations,
    };
    writeFileSync(
        join(output, 'browser.json'),
        JSON.stringify(result, null, 2) + '\n'
    );
    await context.close();
    console.log(
        JSON.stringify({
            chromium: result.chromium,
            mode,
            testedPairs: receipts.length,
        })
    );
} finally {
    await browser.close();
}
