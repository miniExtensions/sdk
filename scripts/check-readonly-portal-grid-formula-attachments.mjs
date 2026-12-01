// Pass a packed SDK, its SHA-256, a new result directory, and a Chromium executable.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, stop, transformSync } from 'esbuild';
import { chromium } from 'playwright';
import { installAgeQualifiedConsumer } from './age-qualified-consumer-install.mjs';
import {
    assertBrowserInputs,
    createArchiveMemberReader,
} from './package-checks.mjs';

const [archivePath, archiveSha256, outputPath, chromePath] =
    process.argv.slice(2);
assert(
    archivePath &&
        outputPath &&
        chromePath &&
        /^[a-f0-9]{64}$/.test(archiveSha256),
    'Provide the archive, SHA-256, new result directory, and Chromium executable'
);
const archive = realpathSync(archivePath);
const output = resolve(outputPath);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const [checkout, tree] = execFileSync(
    'git',
    ['rev-parse', 'HEAD', 'HEAD^{tree}'],
    { encoding: 'utf8' }
)
    .trim()
    .split('\n');
const fixture = readFileSync(
    new URL(
        './readonly-portal-grid-formula-attachments-fixture.mjs',
        import.meta.url
    ),
    'utf8'
);
assert.equal(hash(readFileSync(archive)), archiveSha256);
const readArchive = createArchiveMemberReader({
    archivePath: archive,
    expectedSha256: archiveSha256,
});
mkdirSync(output);

const stylesheetNames = [
    'readonly-portal-grid.css',
    'field-presentation.css',
    'html-description.css',
    'complete-readonly-text.css',
    'complete-checkbox.css',
    'readonly-url-gallery.css',
    'attachment-preview.css',
];
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Formula gallery fixture</title>
    <link rel="icon" href="data:,"><link rel="stylesheet" href="/readonly-portal-grid.css"><link rel="stylesheet" href="/readonly-url-gallery.css"><link rel="stylesheet" href="/attachment-preview.css">
    <style>body{font:16px system-ui;margin:18px}#root{width:550px;max-width:100%}#before-gallery{margin:0 0 8px}</style>
    <main id="root"></main><script defer src="/fixture.js"></script></html>`;
const images = {
    '/first.png': { width: 120, height: 80, type: 'image/png' },
    '/second.jpg': { width: 96, height: 110, type: 'image/jpeg' },
};
const imageAssets = Object.entries(images).map(([path, { type }]) => [
    path,
    {
        type,
        bytes: readFileSync(
            new URL(`../test/fixtures/formula-grid${path}`, import.meta.url)
        ),
    },
]);

// A 16-second black VP8 clip (16x16 at 1 fps) made with FFmpeg's color source.
const timelineVideo = Buffer.from(
    'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAANFEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHGTbuMU6uEElTDZ1OsggETTbuMU6uEHFO7a1OsggMv7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBNgIRMYXZmV0GETGF2ZkSJiEDPQAAAAAAAFlSua8iuAQAAAAAAAD/XgQFzxYgAAAAAAAAAAZyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhDuaygDgkLCBELqBEJqBAlWwhFW5gQESVMNn0HNzzWPAi2PFiAAAAAAAAAABZ8iYRaOHRU5DT0RFUkSHi0xhdmMgbGlidnB4Z8ihRaOIRFVSQVRJT05Eh5MwMDowMDoxNi4wMDAwMDAwMDAAH0O2dUCq54EAo6OBAACAEAIAnQEqEAAQAABHCIWFiJmEiAICAAwNYAD+/6tQgKOYgQPoALEBAAUQrAAYADA/9AwAAAD+9rkAo5iBB9AAsQEABRCsABgAMD/0DAAAAP72uQCjmIELuACxAQAFEKwAGAAwP/QMAAAA/va5AKOYgQ+gALEBAAUQrAAYADA/9AwAAAD+9rkAo5iBE4gAsQEABRCsABgAMD/0DAAAAP72uQAfQ7Z1QKDnghdwo5iBAAAAsQEABRCsABgAMD/0DAAAAP72uQCjmIED6ACRAQAFEBAUYADA/9AwAAD+/6tQgKOYgQfQALEBAAUQrAAYADA/9AwAAAD+9rkAo5iBC7gAsQEABRCsABgAMD/0DAAAAP72uQCjmIEPoACxAQAFEKwAGAAwP/QMAAAA/va5AKOYgROIALEBAAUQrAAYADA/9AwAAAD+9rkAH0O2dezngi7go5iBAAAAsQEABRCsABgAMD/0DAAAAP72uQCjmIED6ACxAQAFEKwAGAAwP/QMAAAA/va5AKOYgQfQAJEBAAUQEBRgAMD/0DAAAP7/q1CAo5iBC7gAsQEABRCsABgAMD/0DAAAAP72uQAcU7trkbuPs4EAt4r3gQHxggFo8IED',
    'base64'
);
const sampleRate = 8000;
const audioBytes = 16 * sampleRate;
const timelineAudio = Buffer.alloc(44 + audioBytes);
timelineAudio.write('RIFF', 0);
timelineAudio.writeUInt32LE(36 + audioBytes, 4);
timelineAudio.write('WAVEfmt ', 8);
timelineAudio.writeUInt32LE(16, 16);
timelineAudio.writeUInt16LE(1, 20); // PCM
timelineAudio.writeUInt16LE(1, 22); // Mono
timelineAudio.writeUInt32LE(sampleRate, 24);
timelineAudio.writeUInt32LE(sampleRate, 28);
timelineAudio.writeUInt16LE(1, 32);
timelineAudio.writeUInt16LE(8, 34);
timelineAudio.write('data', 36);
timelineAudio.writeUInt32LE(audioBytes, 40);
timelineAudio.fill(128, 44); // 8-bit PCM silence.
const timelineMedia = [
    { filename: 'Timeline video', type: 'video/webm', bytes: timelineVideo },
    { filename: 'Timeline audio', type: 'audio/wav', bytes: timelineAudio },
];

async function buildProfile(directory, format) {
    const file = format === 'esm' ? 'fixture.mjs' : 'fixture.cjs';
    writeFileSync(
        join(directory, file),
        transformSync(fixture, { format, loader: 'js', target: 'es2022' }).code
    );
    const bundle = await build({
        entryPoints: [file],
        absWorkingDir: directory,
        bundle: true,
        platform: 'browser',
        format: 'iife',
        metafile: true,
        write: false,
    });
    await assertBrowserInputs(bundle.metafile, directory);
    const installed = realpathSync(
        join(directory, 'node_modules/@miniextensions/sdk')
    );
    const inputs = Object.keys(bundle.metafile.inputs).map((input) =>
        realpathSync(resolve(directory, input))
    );
    const modules = [
        'react/index.js',
        'react/ReadonlyPortalGrid.js',
        'react/ReadOnlyURLGallery.js',
        'ui/index.js',
    ];
    for (const module of modules) {
        const path = `dist/${format}/${module}`;
        const installedPath = join(installed, path);
        assert(inputs.includes(installedPath), `Missing packed entry ${path}`);
        assert.deepEqual(
            readFileSync(installedPath),
            readArchive(`package/${path}`)
        );
    }
    assert(
        !inputs.some((path) =>
            path.startsWith(
                join(installed, 'dist', format === 'esm' ? 'cjs' : 'esm') + '/'
            )
        ),
        'Mixed installed SDK export conditions'
    );
    const styles = stylesheetNames.map((name) => {
        const member = `dist/esm/react/${name}`;
        const bytes = readFileSync(join(installed, member));
        assert.deepEqual(bytes, readArchive(`package/${member}`));
        return ['/' + name, { type: 'text/css', bytes }];
    });
    return new Map([
        ['/', { type: 'text/html', bytes: html }],
        [
            '/fixture.js',
            { type: 'text/javascript', bytes: bundle.outputFiles[0].contents },
        ],
        ...styles,
        ...imageAssets,
    ]);
}

async function tabTo(page, target) {
    for (let index = 0; index < 12; index++) {
        await page.keyboard.press('Tab');
        if (await target.evaluate((node) => document.activeElement === node))
            return index + 1;
    }
    throw new Error('Tab did not reach the expected gallery control');
}

async function imageView(page, dialog, path, position) {
    await dialog.getByText(position, { exact: true }).waitFor();
    const image = dialog.locator('.mx-sdk-url-gallery__preview img');
    await image.waitFor({ state: 'visible' });
    await image.evaluate((node) => node.decode());
    const view = await dialog.evaluate((node) => {
        const image = node.querySelector('.mx-sdk-url-gallery__preview img');
        const grid = document
            .querySelector('.mx-sdk-readonly-grid__viewport')
            ?.getBoundingClientRect();
        const rect = node.getBoundingClientRect();
        const picture = image.getBoundingClientRect();
        const withinViewport = (box) =>
            box.left >= 0 &&
            box.top >= 0 &&
            box.right <= innerWidth &&
            box.bottom <= innerHeight &&
            box.width > 0 &&
            box.height > 0;
        const points = [
            [rect.left + 14, rect.top + 14],
            [rect.right - 14, rect.top + 14],
            [rect.left + 14, rect.bottom - 14],
            [rect.right - 14, rect.bottom - 14],
            [picture.x + picture.width / 2, picture.y + picture.height / 2],
        ];
        return {
            position: node.querySelector('.mx-sdk-url-gallery__position')
                .textContent,
            imagePath: new URL(image.currentSrc).pathname,
            naturalSize: [image.naturalWidth, image.naturalHeight],
            dialog: {
                x: rect.x,
                y: rect.y,
                width: rect.width,
                height: rect.height,
            },
            imageInsideViewport: withinViewport(picture),
            dialogInsideViewport: withinViewport(rect),
            imageHit: document.elementFromPoint(...points.at(-1)) === image,
            paintedPoints: points.map(([x, y]) => ({
                inDialog:
                    document
                        .elementFromPoint(x, y)
                        ?.closest('[role="dialog"]') === node,
                outsideGrid:
                    grid == null ||
                    x < grid.left ||
                    x > grid.right ||
                    y < grid.top ||
                    y > grid.bottom,
            })),
        };
    });
    const { width, height } = images[path];
    assert.equal(view.imagePath, path);
    assert.equal(view.position, position);
    assert.deepEqual(view.naturalSize, [width, height]);
    assert(
        view.imageInsideViewport && view.dialogInsideViewport && view.imageHit,
        JSON.stringify(view)
    );
    assert(
        view.paintedPoints.every(({ inDialog }) => inDialog),
        JSON.stringify(view)
    );
    assert(
        view.paintedPoints.some(({ outsideGrid }) => outsideGrid),
        JSON.stringify(view)
    );
    assert(
        view.dialog.width > page.viewportSize().width * 0.8,
        'Dialog should span the viewport, not the Formula cell'
    );
    return view;
}

async function exercise(browser, origin, assets, mode, screenshotPath) {
    const grid = mode !== 'standalone';
    const spanish = mode === 'grid-spanish';
    const secondPath = spanish ? '/first.png' : '/second.jpg';
    const expectedNames = spanish
        ? ['Abrir archivo 1', 'Abrir archivo 2']
        : grid
          ? ['Open attachment 1', 'Open attachment 2']
          : [origin + '/first.png', origin + secondPath];
    const context = await browser.newContext({
        viewport: { width: 1000, height: 700 },
        serviceWorkers: 'block',
    });
    const imageRequests = [],
        unexpected = [],
        errors = [],
        navigations = [];
    let interactive = false;
    try {
        await context.route('**/*', (route) => {
            const request = route.request();
            const url = new URL(request.url());
            const asset = assets.get(url.pathname);
            const image = Object.hasOwn(images, url.pathname);
            if (
                url.origin === origin &&
                request.method() === 'GET' &&
                asset &&
                (!interactive || image)
            ) {
                if (image)
                    imageRequests.push({
                        path: url.pathname,
                        type: request.resourceType(),
                    });
                return route.continue();
            }
            unexpected.push({
                path: url.pathname,
                method: request.method(),
                origin: url.origin,
            });
            return route.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(
            origin + (spanish ? '/?spanish' : grid ? '/' : '/?standalone')
        );
        page.on('framenavigated', (frame) => navigations.push(frame.url()));
        const thumbnailButtons = page.locator('.mx-sdk-url-gallery__open');
        await thumbnailButtons.nth(1).waitFor({ state: 'attached' });
        const names = await thumbnailButtons.evaluateAll((nodes) =>
            nodes.map((node) => node.getAttribute('aria-label'))
        );
        assert.deepEqual(names, expectedNames);
        const [trigger, secondTrigger] = expectedNames.map((name) =>
            page.getByRole('button', { name, exact: true })
        );
        assert.equal(await trigger.count(), 1);
        assert.equal(await secondTrigger.count(), 1);
        interactive = true;
        assert.equal(
            await trigger.evaluate((node) =>
                node.closest('.mx-sdk-url-gallery').getAttribute('data-grid')
            ),
            String(grid)
        );
        const exactTrigger = await trigger.elementHandle();
        const neighbor = page.locator('[data-record-id="recNeighbor"]');
        const neighborNode = grid ? await neighbor.elementHandle() : null;
        const viewport = page.locator('.mx-sdk-readonly-grid__viewport');
        if (grid) {
            assert.equal(
                await neighbor.locator('[data-primary="true"]').textContent(),
                'Keep neighbor'
            );
            await viewport.evaluate((node) => {
                node.scrollLeft = 350;
            });
        }
        await page.locator('#before-gallery').focus();
        const tabsToThumbnail = await tabTo(page, trigger);
        const scrollLeft = grid
            ? await viewport.evaluate((node) => node.scrollLeft)
            : null;
        if (grid)
            assert(
                scrollLeft > 0,
                'Thumbnail must be activated in a horizontally scrolled Grid'
            );
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', {
            name: 'Formula attachment preview',
        });
        const close = dialog.getByRole('button', {
            name: 'Close',
            exact: true,
        });
        await close.waitFor({ state: 'visible' });
        assert(
            await close.evaluate((node) => document.activeElement === node),
            'Close receives initial focus'
        );
        const first = await imageView(page, dialog, '/first.png', '1 / 2');
        if (screenshotPath) await page.screenshot({ path: screenshotPath });
        const next = dialog.getByRole('button', { name: 'Next', exact: true });
        const tabsToNext = await tabTo(page, next);
        await page.keyboard.press('Enter');
        const second = await imageView(page, dialog, secondPath, '2 / 2');
        assert(
            await close.evaluate((node) => document.activeElement === node),
            'Next focuses Close at the final attachment'
        );
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
        const exactFocusReturn = await exactTrigger.evaluate(
            (node) => node.isConnected && document.activeElement === node
        );
        assert(
            exactFocusReturn,
            'Escape must return focus to the original thumbnail node'
        );
        let directSecond = null;
        if (grid) {
            const originalSecond = await secondTrigger.elementHandle();
            const tabsToSecond = await tabTo(page, secondTrigger);
            await page.keyboard.press('Enter');
            const view = await imageView(page, dialog, secondPath, '2 / 2');
            await page.keyboard.press('Escape');
            await dialog.waitFor({ state: 'detached' });
            const focusReturned = await originalSecond.evaluate(
                (node) => node.isConnected && document.activeElement === node
            );
            assert(
                focusReturned,
                'Escape must return focus to the second occurrence'
            );
            directSecond = { tabsToSecond, view, focusReturned };
            assert.equal(
                await viewport.evaluate((node) => node.scrollLeft),
                scrollLeft
            );
        }
        let neighborStable = null;
        if (neighborNode) {
            neighborStable = await neighborNode.evaluate(
                (node) =>
                    node.isConnected &&
                    document.querySelector('[data-record-id="recNeighbor"]') ===
                        node &&
                    node.querySelector('[data-primary="true"]').textContent ===
                        'Keep neighbor'
            );
            assert(neighborStable);
        }
        const state = await page.evaluate(() => window.readFormulaGallery());
        assert.deepEqual(state.effects, {
            opens: 0,
            writes: 0,
            submits: 0,
            runtimeRequests: 0,
        });
        assert(state.recordsUnchanged);
        if (grid)
            assert.deepEqual(state.deliveries.fldFormula, {
                context: 'portal-detail',
                physicalKind: 'formula',
                computed: true,
                capability: 'readonly',
                type: 'formula',
            });
        const actionKeys = state.trusted.filter(({ key }) => key !== 'Tab');
        assert.deepEqual(actionKeys.slice(0, 2), [
            { key: 'Enter', trusted: true, action: names[0] },
            { key: 'Enter', trusted: true, action: 'Next' },
        ]);
        assert.equal(actionKeys.length, grid ? 5 : 3);
        assert(
            actionKeys[2].key === 'Escape' && actionKeys[2].trusted === true
        );
        if (grid) {
            assert.deepEqual(actionKeys[3], {
                key: 'Enter',
                trusted: true,
                action: names[1],
            });
            assert.equal(actionKeys[4].key, 'Escape');
            assert.equal(actionKeys[4].trusted, true);
        }
        assert(
            state.trusted
                .filter(({ key }) => key === 'Tab')
                .every(({ trusted }) => trusted)
        );
        assert(imageRequests.every(({ type }) => type === 'image'));
        assert.deepEqual(
            [...new Set(imageRequests.map(({ path }) => path))].sort(),
            spanish ? ['/first.png'] : Object.keys(images)
        );
        assert.deepEqual(unexpected, []);
        assert.deepEqual(errors, []);
        assert.deepEqual(navigations, []);
        return {
            mode,
            names,
            scrollLeft,
            tabsToThumbnail,
            tabsToNext,
            first,
            second,
            exactFocusReturn,
            directSecond,
            neighborStable,
            state,
            imageRequests,
            unexpected,
            errors,
            navigations,
        };
    } finally {
        await context.close();
    }
}

async function exerciseMediaArrows(browser, origin, assets) {
    const context = await browser.newContext({
        viewport: { width: 1000, height: 700 },
        serviceWorkers: 'block',
    });
    const unexpected = [];
    const errors = [];
    const navigations = [];
    let mounted = false;
    try {
        await context.route('**/*', (route) => {
            const request = route.request();
            const url = new URL(request.url());
            if (
                url.origin === origin &&
                request.method() === 'GET' &&
                (url.protocol === 'blob:' ||
                    (!mounted && assets.has(url.pathname)))
            )
                return route.continue();
            unexpected.push(request.url());
            return route.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(8000);
        page.on('pageerror', (error) => errors.push(error.message));
        await page.addInitScript(
            (media) => {
                window.formulaTimelineMedia = media;
            },
            timelineMedia.map(({ bytes, ...entry }) => ({
                ...entry,
                base64: bytes.toString('base64'),
            }))
        );
        await page.goto(origin + '/?media');
        page.on('framenavigated', (frame) => navigations.push(frame.url()));
        page.on('popup', (popup) => navigations.push(popup.url()));
        mounted = true;

        const reference = page.locator('#native-timeline-reference');
        const keys = () =>
            page.evaluate(() => window.readFormulaGalleryMedia.keys());
        const arrow = async (chord, target, defaultPrevented = false) => {
            const count = (await keys()).length;
            await page.keyboard.press(chord);
            const observed = await keys();
            assert.equal(observed.length, count + 1);
            assert.deepEqual(observed.at(-1), {
                key: chord.split('+').at(-1),
                target,
                firstTarget: target,
                label: target === 'button' ? 'Close' : '',
                focused: true,
                trusted: true,
                defaultPrevented,
                altKey: chord.startsWith('Alt+'),
                shiftKey: chord.startsWith('Shift+'),
            });
        };
        const read = (player) =>
            player.evaluate((node) => {
                const dialog = node.closest('[role="dialog"]');
                return {
                    connected: node.isConnected,
                    focused: node.ownerDocument.activeElement === node,
                    kind: node.localName,
                    controls: node.controls,
                    paused: node.paused,
                    source: node.getAttribute('src'),
                    currentSource: node.currentSrc,
                    position:
                        dialog?.querySelector('.mx-sdk-url-gallery__position')
                            .textContent ?? null,
                    selection: dialog
                        ? [
                              ...dialog.querySelectorAll(
                                  '.mx-sdk-url-gallery__select'
                              ),
                          ].findIndex(
                              (control) =>
                                  control.getAttribute('aria-pressed') ===
                                  'true'
                          ) + 1
                        : null,
                    time: node.currentTime,
                    calls: window.readFormulaGalleryMedia.calls(node),
                };
            });
        const ready = (player) =>
            page.waitForFunction(
                (node) =>
                    node.readyState >= node.HAVE_CURRENT_DATA &&
                    node.duration > 12,
                player
            );
        const keepPlayer = async (
            locator,
            kind,
            position = null,
            selection = null
        ) => {
            const player = await locator.elementHandle();
            assert.ok(player);
            await ready(player);
            const deltas = {};
            for (const key of ['ArrowLeft', 'ArrowRight']) {
                await player.evaluate((node) => {
                    node.currentTime = 8;
                });
                await page.waitForFunction(
                    (node) =>
                        !node.seeking && Math.abs(node.currentTime - 8) < 0.05,
                    player
                );
                await locator.focus();
                const { time, ...before } = await read(player);
                assert.deepEqual(
                    [
                        before.connected,
                        before.focused,
                        before.controls,
                        before.paused,
                        before.kind,
                        before.position,
                        before.selection,
                    ],
                    [true, true, true, true, kind, position, selection]
                );
                assert.equal(before.currentSource, before.source);
                await arrow(key, kind);
                const { time: _afterKey, ...after } = await read(player);
                assert.deepEqual(
                    after,
                    before,
                    `${kind} ${key} must keep the exact player and selection`
                );
                await page.waitForFunction(
                    ({ node, start }) =>
                        !node.seeking &&
                        Math.abs(node.currentTime - start) > 0.05,
                    { node: player, start: time }
                );
                const { time: settledTime, ...retained } = await read(player);
                assert.deepEqual(retained, before);
                deltas[key] = settledTime - time;
            }
            return { player, deltas, state: await read(player) };
        };
        const retired = async ({ player, state }) => {
            const after = await read(player);
            assert.equal(after.connected, false);
            const calls = after.calls.slice(state.calls.length);
            if (state.kind === 'video') {
                assert.equal(after.source, null);
                assert.deepEqual(calls, ['pause', 'load']);
            }
            return { detached: true, calls };
        };
        const native = {};
        for (const kind of ['video', 'audio']) {
            const { deltas, state } = await keepPlayer(
                reference.locator(kind),
                kind
            );
            assert.ok(deltas.ArrowLeft < -0.1 && deltas.ArrowRight > 0.1);
            native[kind] = { deltas, source: state.source };
        }
        await reference.evaluate((node) => {
            node.hidden = true;
        });

        const trigger = page.getByRole('button', {
            name: 'Open attachment 1',
            exact: true,
        });
        const opener = await trigger.elementHandle();
        await page.locator('#before-gallery').focus();
        await tabTo(page, trigger);
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', {
            name: 'Formula attachment preview',
        });
        const close = dialog.getByRole('button', {
            name: 'Close',
            exact: true,
        });
        const at = async (kind, position) => {
            await dialog.getByText(position, { exact: true }).waitFor();
            const player = await dialog.locator(kind).elementHandle();
            assert.ok(player);
            await ready(player);
            return { player, state: await read(player) };
        };
        const video = await keepPlayer(
            dialog.locator('video'),
            'video',
            '1 / 2',
            1
        );
        await dialog.getByRole('button', { name: 'Next', exact: true }).click();
        const next = await retired(video);
        const audio = await keepPlayer(
            dialog.locator('audio'),
            'audio',
            '2 / 2',
            2
        );
        await dialog
            .getByRole('button', { name: 'Previous', exact: true })
            .click();
        const previous = await retired(audio);
        for (const { state, deltas } of [video, audio]) {
            const expected = native[state.kind];
            assert.equal(state.source, expected.source);
            for (const key of ['ArrowLeft', 'ArrowRight'])
                assert.ok(
                    Math.abs(deltas[key] - expected.deltas[key]) < 0.05,
                    `${state.kind} ${key} should seek like the standalone AttachmentPreview`
                );
        }

        await close.focus();
        const first = await at('video', '1 / 2');
        await arrow('Alt+ArrowRight', 'button');
        await arrow('Shift+ArrowLeft', 'button');
        assert.deepEqual(await read(first.player), first.state);
        await arrow('ArrowRight', 'button', true);
        const second = await at('audio', '2 / 2');
        const right = await retired(first);
        await arrow('ArrowLeft', 'button', true);
        const last = await at('video', '1 / 2');
        const left = await retired(second);
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
        const escape = await retired(last);
        assert.ok(
            await opener.evaluate((node) => node === document.activeElement)
        );

        const state = await page.evaluate(() => window.readFormulaGallery());
        assert.deepEqual(state.effects, {
            opens: 0,
            writes: 0,
            submits: 0,
            runtimeRequests: 0,
        });
        assert.ok(state.recordsUnchanged);
        assert.deepEqual(state.deliveries.fldFormula, {
            context: 'portal-detail',
            physicalKind: 'formula',
            computed: true,
            capability: 'readonly',
            type: 'formula',
        });
        assert.deepEqual(unexpected, []);
        assert.deepEqual(errors, []);
        assert.deepEqual(navigations, []);
        return {
            nativeSeekDeltas: {
                video: native.video.deltas,
                audio: native.audio.deltas,
            },
            gallerySeekDeltas: { video: video.deltas, audio: audio.deltas },
            resetsDuringArrows: 0,
            explicitNavigation: { next, previous },
            closeNavigation: { right, left, escape },
            keys: await keys(),
            effects: state.effects,
            recordsUnchanged: state.recordsUnchanged,
            errors,
            unexpected,
            navigations,
        };
    } finally {
        await context.close();
    }
}

async function runProfile(browser, assets, react, format) {
    const rejected = [];
    const server = createServer((request, response) => {
        const path = new URL(request.url, 'http://127.0.0.1').pathname;
        const asset = request.method === 'GET' && assets.get(path);
        if (!asset) {
            rejected.push(path);
            response.writeHead(404).end();
            return;
        }
        response
            .writeHead(200, {
                'Content-Type': asset.type,
                'Cache-Control': 'no-store',
            })
            .end(asset.bytes);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    try {
        const results = [];
        for (const mode of ['standalone', 'grid', 'grid-spanish']) {
            try {
                const screenshotPath =
                    react === '19.2.0' && format === 'esm'
                        ? join(output, `${mode}-dialog.png`)
                        : undefined;
                const result = await exercise(
                    browser,
                    origin,
                    assets,
                    mode,
                    screenshotPath
                );
                if (mode === 'grid')
                    result.mediaArrows = await exerciseMediaArrows(
                        browser,
                        origin,
                        assets
                    );
                results.push(result);
            } catch (error) {
                results.push({ mode, error: error.message });
            }
        }
        return { format, results, rejected };
    } finally {
        server.closeAllConnections();
        await new Promise((done, reject) =>
            server.close((error) => (error ? reject(error) : done()))
        );
    }
}

const receipt = {
    checkout,
    tree,
    archiveSha256,
    runnerSha256: hash(readFileSync(new URL(import.meta.url))),
    fixtureSha256: hash(fixture),
    imageSha256: Object.fromEntries(
        imageAssets.map(([path, { bytes }]) => [path, hash(bytes)])
    ),
    mediaSha256: Object.fromEntries(
        timelineMedia.map(({ type, bytes }) => [type, hash(bytes)])
    ),
    profiles: [],
};
let browser;
try {
    browser = await chromium.launch({
        executablePath: chromePath,
        headless: true,
        chromiumSandbox: true,
    });
    receipt.browser = browser.version();
    for (const react of ['18.3.1', '19.2.0']) {
        const directory = realpathSync(
            mkdtempSync(join(tmpdir(), 'sdk-formula-grid-'))
        );
        try {
            writeFileSync(
                join(directory, 'package.json'),
                JSON.stringify({
                    private: true,
                    type: 'module',
                    dependencies: {
                        '@miniextensions/sdk': `file:${archive}`,
                        react,
                        'react-dom': react,
                    },
                })
            );
            const installation = installAgeQualifiedConsumer({
                directory,
                args: ['install'],
            });
            assert.equal(installation.archiveSha256, archiveSha256);
            for (const peer of ['react', 'react-dom']) {
                assert.equal(
                    JSON.parse(
                        readFileSync(
                            join(
                                directory,
                                'node_modules',
                                peer,
                                'package.json'
                            )
                        )
                    ).version,
                    react
                );
            }
            for (const format of ['esm', 'cjs']) {
                const profile = await runProfile(
                    browser,
                    await buildProfile(directory, format),
                    react,
                    format
                );
                receipt.profiles.push({ react, ...profile });
                console.log(
                    JSON.stringify({
                        react,
                        format,
                        results: profile.results.map(({ mode, error }) => ({
                            mode,
                            error,
                        })),
                    })
                );
            }
        } finally {
            rmSync(directory, { recursive: true });
        }
    }
    assert.equal(hash(readFileSync(archive)), archiveSha256);
    for (const { react, format, results, rejected } of receipt.profiles) {
        for (const result of results)
            assert.equal(
                result.error,
                undefined,
                `${react} ${format} ${result.mode}: ${result.error}`
            );
        assert.deepEqual(rejected, []);
        assert.deepEqual(results[1].first.dialog, results[0].first.dialog);
        assert.deepEqual(results[1].second.dialog, results[0].second.dialog);
    }
    receipt.status = 'passed';
} catch (error) {
    receipt.status = 'failed';
    receipt.error = error.message;
    throw error;
} finally {
    try {
        if (browser) await browser.close();
    } finally {
        await stop();
        writeFileSync(
            join(output, 'report.json'),
            JSON.stringify(receipt, null, 2) + '\n'
        );
    }
}
