// The same installed public preview in an independent app, with local media.
import assert from 'node:assert/strict';
import { execPackageFileSync } from './package-manager-launch.mjs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import {
    mkdtempSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    writeFileSync,
    rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { assertBrowserInputs } from './package-checks.mjs';

const directory = resolve(process.argv[2] ?? 'dist/attachment-preview-browser');
mkdirSync(directory, { recursive: true });
const temporary = mkdtempSync(
    join(tmpdir(), 'sdk-attachment-preview-browser-')
);
const run = (args, cwd = temporary) =>
    execPackageFileSync('npm', args, {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 120000,
    });
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const damagedPNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
const healthyPNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGOUq9jCwMAAAAXqAUyvJfauAAAAAElFTkSuQmCC';

async function checkOrdinaryImageFailure(page, surface) {
    const network = [];
    const recordRequest = (request) => network.push(request.url());
    page.on('request', recordRequest);
    const show = (index, localized = true) =>
        page.evaluate(
            (args) => window.preview.images(...args),
            [surface, index, localized]
        );
    const scope = page.locator('#ordinary-media');
    const preview = scope.locator('.mx-sdk-attachment-preview__image');
    const status = scope.getByRole('status');
    const unavailable = 'Vista previa no disponible';
    const selected = () => scope.getAttribute('data-selected');
    const note = scope.getByRole('textbox', { name: 'Form draft' });
    const draft = 'Retained synthetic Form draft';
    const decode = async () => {
        await page.waitForFunction((url) => {
            const node = document.querySelector(
                '#ordinary-media .mx-sdk-attachment-preview__image'
            );
            return (
                node?.getAttribute('src') === url &&
                node.complete &&
                node.naturalWidth === 2 &&
                node.naturalHeight === 1
            );
        }, healthyPNG);
        assert.equal(await preview.getAttribute('src'), healthyPNG);
        assert.equal(await status.count(), 0);
    };
    const retireAndReport = (handle) =>
        handle.evaluate((node) => {
            const detached = !node.isConnected;
            node.dispatchEvent(new Event('error'));
            return detached;
        });
    try {
        await show(0);
        await status.waitFor({ state: 'visible', timeout: 5000 });
        assert.equal(await status.count(), 1);
        assert.equal(await status.textContent(), unavailable);
        assert.equal(await preview.count(), 0);
        assert.equal(await selected(), '0');
        const errors = await page.evaluate(
            () => window.preview.state.imageErrors
        );
        assert.deepEqual(errors, [
            { src: damagedPNG, trusted: true, complete: true, width: 0 },
        ]);

        const advance = (index) =>
            surface === 'slider'
                ? scope
                      .getByRole('button', { name: 'Next', exact: true })
                      .click()
                : show(index);
        if (surface === 'preview') {
            await show(0, false);
            assert.equal(await status.count(), 1);
            assert.equal(await status.textContent(), 'Preview Not Available');
            assert.equal(await preview.count(), 0);
        }
        await note.fill(draft);
        await advance(1);
        await decode();
        assert.equal(await selected(), '1');
        assert.equal(await note.inputValue(), draft);

        const first = await preview.elementHandle();
        assert(first);
        await advance(2);
        await decode();
        assert.equal(await selected(), '2');
        assert.equal(await retireAndReport(first), true);
        await first.dispose();
        await decode();
        assert.equal(await note.inputValue(), draft);

        const last = await preview.elementHandle();
        assert(last);
        await page.evaluate(() => window.preview.close());
        assert.equal(await retireAndReport(last), true);
        await last.dispose();
        assert.equal(await page.locator('#app > *').count(), 0);
        const end = await page.evaluate(() => {
            const { imageErrors, imageFetches, submits } = window.preview.state;
            return { imageErrors, imageFetches, submits };
        });
        assert.deepEqual(end, {
            imageErrors: errors,
            imageFetches: 0,
            submits: 0,
        });
        assert.deepEqual(network, []);
        return {
            surface,
            statuses: [unavailable],
            decodeError: errors[0],
            defaultStatus:
                surface === 'preview' ? 'Preview Not Available' : null,
            healthySource: healthyPNG,
            decodedSize: [2, 1],
            sameURLSuccessor: true,
            lateErrorsInert: true,
            formDraftPreserved: true,
            submits: 0,
            fetches: 0,
            networkRequests: 0,
            retainedNodes: 0,
        };
    } finally {
        page.off('request', recordRequest);
    }
}

const profiles = [];
let browser, server;
try {
    let archive;
    if (process.env.SDK_NATIVE_PACKAGE_DIR) {
        const root = resolve(process.env.SDK_NATIVE_PACKAGE_DIR);
        const archives = readdirSync(root).filter((name) =>
            name.endsWith('.tgz')
        );
        assert.equal(archives.length, 1);
        archive = join(root, archives[0]);
        const receipt = JSON.parse(
            readFileSync(join(root, 'artifact-receipt.json'))
        );
        assert.equal(sha256(readFileSync(archive)), receipt.package.sha256);
    } else {
        const packed = JSON.parse(
            run(
                [
                    'pack',
                    '--ignore-scripts',
                    '--json',
                    '--pack-destination',
                    temporary,
                ],
                process.cwd()
            )
        )[0];
        archive = join(temporary, packed.filename);
    }
    const assets = new Map();
    for (const name of ['A', 'B'])
        assets.set(
            `/${name}.docx`,
            readFileSync(`test/fixtures/attachment-preview/${name}.docx`)
        );
    assets.set('/invalid.docx', Buffer.from('invalid zip'));
    assets.set(
        '/pixel.svg',
        Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="8"><rect width="12" height="8" fill="red"/></svg>'
        )
    );
    server = createServer((request, response) => {
        const path = new URL(request.url, 'http://localhost').pathname;
        if (path === '/') {
            response.setHeader('content-type', 'text/html');
            response.end(
                '<!doctype html><link rel="stylesheet" href="/main.css"><form id="app"></form><div id="sibling">Sibling</div><script type="module" src="/main.js"></script>'
            );
        } else if (assets.has(path)) {
            response.setHeader(
                'content-type',
                path.endsWith('.js')
                    ? 'text/javascript'
                    : path.endsWith('.css')
                      ? 'text/css'
                      : path.endsWith('.svg')
                        ? 'image/svg+xml'
                        : 'application/octet-stream'
            );
            response.end(assets.get(path));
        } else {
            response.statusCode = 404;
            response.end();
        }
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({
        ...(process.env.SDK_NATIVE_CHROMIUM
            ? { executablePath: process.env.SDK_NATIVE_CHROMIUM }
            : { channel: 'chrome' }),
        headless: true,
        chromiumSandbox: true,
    });
    for (const react of ['18.3.1', '19.2.0']) {
        const root = join(temporary, react);
        mkdirSync(root);
        writeFileSync(
            join(root, 'package.json'),
            JSON.stringify({ private: true, type: 'module' })
        );
        run(
            [
                'install',
                '--ignore-scripts',
                '--strict-peer-deps',
                '--no-audit',
                '--no-fund',
                archive,
                `react@${react}`,
                `react-dom@${react}`,
            ],
            root
        );
        for (const format of ['esm', 'cjs']) {
            const imports =
                format === 'esm'
                    ? `import React from 'react';import {createRoot} from 'react-dom/client';import {flushSync} from 'react-dom';import {AttachmentPreview,AttachmentSliderBody} from '@miniextensions/sdk/react';`
                    : `const React=require('react');const {createRoot}=require('react-dom/client');const {flushSync}=require('react-dom');const {AttachmentPreview,AttachmentSliderBody}=require('@miniextensions/sdk/react');`;
            writeFileSync(
                join(root, 'main.js'),
                imports +
                    `import '@miniextensions/sdk/react/attachment-preview.css';
const root=createRoot(document.querySelector('#app'));const state={submits:0,errors:[],held:null,target:null,hold:false,imageErrors:[],imageFetches:0,imagesActive:false};
document.querySelector('form').addEventListener('submit',e=>{e.preventDefault();state.submits++});
document.querySelector('form').addEventListener('error',e=>{
    const image=e.target;
    if(state.imagesActive && image.matches?.('.mx-sdk-attachment-preview__image'))
        state.imageErrors.push({src:image.getAttribute('src'),trusted:e.isTrusted,complete:image.complete,width:image.naturalWidth});
},true);
const fetch=window.fetch;
window.fetch=function(...args){if(state.imagesActive)state.imageFetches++;return fetch.apply(this,args)};
window.addEventListener('unhandledrejection',e=>state.errors.push(String(e.reason)));
const read=FileReader.prototype.readAsArrayBuffer;
FileReader.prototype.readAsArrayBuffer=function(blob){if(state.hold){state.hold=false;state.held=()=>read.call(this,blob);}else return read.call(this,blob)};
const word=name=>({url:'/'+name+'.docx',type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
function render(attachment,labels){flushSync(()=>root.render(React.createElement(AttachmentPreview,{attachment,labels})))}
const imageRows=[${JSON.stringify(damagedPNG)},${JSON.stringify(healthyPNG)},${JSON.stringify(healthyPNG)}].map((url,id)=>({id:'attachment-'+id,url,type:'image/png',filename:'Attachment '+id+'.png'}));
function ImageScene({surface,selected,localized}) {
    const h=React.createElement;
    const [index,setIndex]=React.useState(0);
    const rail=React.useRef(null);
    const labels=localized?{previewNotAvailable:'Vista previa no disponible'}:undefined;
    const current=surface==='slider'?index:selected;
    return h('section',{id:'ordinary-media','data-selected':current},
        h('label',null,'Form draft',h('input')),
        surface==='slider'
            ? h(AttachmentSliderBody,{rows:imageRows,currentIndex:index,setCurrentIndex:setIndex,
                navigationOwner:'ordinary-gallery',thumbnailRailRef:rail,
                labels:{...labels,attachments:'Attachments',previous:'Previous',next:'Next'}})
            : h(AttachmentPreview,{attachment:imageRows[current],identity:imageRows[current].id,labels})
    );
}
window.preview={state,render,word,retire(){state.target=document.querySelector('.mx-sdk-attachment-preview__word>div');},release(){state.held();state.held=null;},
    images(surface,selected,localized) {
        if(!state.imagesActive){state.imageErrors=[];state.imageFetches=0;state.imagesActive=true;}
        flushSync(()=>root.render(React.createElement(ImageScene,{key:surface,surface,selected,localized})));
    },
    close(){flushSync(()=>root.render(null));state.imagesActive=false}
};
render({url:'/pixel.svg',type:'image/svg+xml'});`
            );
            const bundled = await build({
                absWorkingDir: root,
                entryPoints: ['main.js'],
                bundle: true,
                platform: 'browser',
                format: 'esm',
                target: 'es2022',
                outdir: join(root, 'bundle'),
                write: false,
                metafile: true,
                minify: true,
                define: { 'process.env.NODE_ENV': '"production"' },
            });
            await assertBrowserInputs(bundled.metafile, root);
            for (const file of bundled.outputFiles)
                assets.set('/' + file.path.split('/').at(-1), file.contents);
            const context = await browser.newContext();
            const external = [],
                errors = [];
            await context.route('**/*', (route) => {
                const url = new URL(route.request().url());
                if (url.origin === origin || url.protocol === 'blob:')
                    return route.continue();
                external.push(url.href);
                return route.abort();
            });
            const page = await context.newPage();
            page.on('pageerror', (e) => errors.push(e.message));
            try {
                await page.goto(origin);
                await page.waitForFunction(
                    () => document.querySelector('img')?.naturalWidth === 12
                );
                assert.equal(
                    await page
                        .locator('img')
                        .evaluate((node) => getComputedStyle(node).objectFit),
                    'contain'
                );
                await page.evaluate(() => {
                    window.preview.state.hold = true;
                    window.preview.render(window.preview.word('A'));
                });
                await page.waitForFunction(() => !!window.preview.state.held);
                await page.evaluate(() => {
                    window.preview.retire();
                    window.preview.render(window.preview.word('B'));
                });
                await page.waitForFunction(() =>
                    document
                        .querySelector('#app')
                        .textContent.includes('Controlled attachment B')
                );
                await page.waitForFunction(
                    () =>
                        document.querySelector('#app .docx img')
                            ?.naturalWidth === 1
                );
                const font = await page.evaluate(async () => {
                    await document.fonts.load('16px AttachmentSmoke');
                    return (
                        document.fonts.check('16px AttachmentSmoke') &&
                        [...document.fonts].some(
                            (f) =>
                                f.family === 'AttachmentSmoke' &&
                                f.status === 'loaded'
                        )
                    );
                });
                assert.equal(font, true);
                await page.evaluate(() => window.preview.release());
                await page.waitForFunction(() =>
                    window.preview.state.target.textContent.includes(
                        'Controlled attachment A'
                    )
                );
                assert.equal(
                    await page.evaluate(
                        () => window.preview.state.target.isConnected
                    ),
                    false
                );
                assert.ok(
                    (await page.locator('#app').textContent()).includes(
                        'Controlled attachment B'
                    )
                );
                const stable = await page
                    .locator('#app .docx-wrapper')
                    .evaluate((node) => {
                        node.dataset.stable = 'yes';
                        return true;
                    });
                assert.equal(stable, true);
                await page.evaluate(() =>
                    window.preview.render(
                        { ...window.preview.word('B'), filename: 'Renamed' },
                        { attachments: '添付ファイル' }
                    )
                );
                assert.equal(
                    await page
                        .locator('#app .docx-wrapper')
                        .getAttribute('data-stable'),
                    'yes'
                );
                await page.screenshot({
                    path: join(directory, `${react}-${format}-word.png`),
                    fullPage: true,
                });
                const wordStatus = page.locator('#app').getByRole('status');
                await page.evaluate(() =>
                    window.preview.render(window.preview.word('invalid'), {
                        previewNotAvailable: 'Aperçu Word indisponible',
                    })
                );
                await wordStatus.waitFor({ state: 'visible', timeout: 7000 });
                assert.equal(await wordStatus.count(), 1);
                assert.equal(
                    await wordStatus.textContent(),
                    'Aperçu Word indisponible'
                );
                assert.equal(
                    await page.locator('#app .docx-wrapper').count(),
                    0
                );
                await page.evaluate(() =>
                    window.preview.render(window.preview.word('B'))
                );
                await wordStatus.waitFor({ state: 'detached' });
                await page
                    .locator('#app .docx-wrapper')
                    .getByText('Controlled attachment B')
                    .waitFor();
                await page.evaluate(() =>
                    window.preview.render(
                        {
                            url: '/unsupported',
                            type: 'application/octet-stream',
                        },
                        { previewNotAvailable: 'Vista previa no disponible' }
                    )
                );
                assert.equal(
                    await page.locator('#app p').textContent(),
                    'Vista previa no disponible'
                );
                assert.equal(
                    await page
                        .locator('#app svg')
                        .evaluate((node) => getComputedStyle(node).width),
                    '96px'
                );
                await page.evaluate(() => window.preview.close());
                const ordinaryImageCases = [];
                for (const surface of ['preview', 'slider']) {
                    ordinaryImageCases.push(
                        await checkOrdinaryImageFailure(page, surface)
                    );
                }
                assert.equal(
                    await page.evaluate(() => window.preview.state.submits),
                    0
                );
                assert.deepEqual(
                    await page.evaluate(() => window.preview.state.errors),
                    []
                );
                assert.deepEqual(errors, []);
                assert.deepEqual(external, []);
                profiles.push({
                    react,
                    format,
                    productionBuild: true,
                    text: true,
                    decodedEmbeddedImage: true,
                    loadedEmbeddedFont: true,
                    retiredTargetIsolation: true,
                    stableRerender: true,
                    localizedWordFailureAndRecovery: true,
                    ordinaryImageCases,
                    submits: 0,
                    externalRequests: 0,
                });
                await page.screenshot({
                    path: join(directory, `${react}-${format}.png`),
                });
                // Production React does not replay effects. Exercise the same
                // installed public component with development React as well.
                writeFileSync(
                    join(root, 'media.js'),
                    imports +
                        `
const root=createRoot(document.querySelector('#app'));
const state={setups:0,cleanups:0,submits:0,events:[],nodes:[]};
const id=node=>{let i=state.nodes.indexOf(node);if(i<0){i=state.nodes.length;state.nodes.push(node)}return i};
for(const name of ['pause','load']){const original=HTMLMediaElement.prototype[name];HTMLMediaElement.prototype[name]=function(...args){state.events.push({id:id(this),name});return original.apply(this,args)}}
document.querySelector('form').addEventListener('submit',e=>{e.preventDefault();state.submits++});
function Probe({attachment}){React.useEffect(()=>{state.setups++;return()=>{state.cleanups++}},[]);return React.createElement(AttachmentPreview,{attachment})}
window.media={state,render(kind,url,strict,key='first'){const preview=React.createElement(Probe,{key,attachment:{url,type:kind==='video'?'video/mp4':'audio/mpeg'}});flushSync(()=>root.render(strict?React.createElement(React.StrictMode,null,preview):preview))},close(){flushSync(()=>root.render(null))},read(){const node=document.querySelector('#app video,#app audio');return node?{id:id(node),src:node.getAttribute('src'),controls:node.controls,kind:node.localName}:null},retired(i){const node=state.nodes[i];return {connected:node.isConnected,src:node.getAttribute('src'),events:state.events.filter(e=>e.id===i).map(e=>e.name)}}};`
                );
                const development = await build({
                    absWorkingDir: root,
                    entryPoints: ['media.js'],
                    bundle: true,
                    platform: 'browser',
                    format: 'esm',
                    target: 'es2022',
                    outfile: join(root, 'bundle', 'main.js'),
                    write: false,
                    metafile: true,
                    define: { 'process.env.NODE_ENV': '"development"' },
                });
                await assertBrowserInputs(development.metafile, root);
                assets.set('/main.js', development.outputFiles[0].contents);
                await page.goto(origin);
                const mediaCases = [];
                for (const strict of [false, true]) {
                    for (const kind of ['video', 'audio']) {
                        await page.evaluate(() => window.media.close());
                        const before = await page.evaluate(() => ({
                            setups: window.media.state.setups,
                            cleanups: window.media.state.cleanups,
                        }));
                        const render = (url, key = 'first') =>
                            page.evaluate(
                                ({ kind, url, strict, key }) =>
                                    window.media.render(kind, url, strict, key),
                                { kind, url, strict, key }
                            );
                        await render('/a.mp4');
                        const first = await page.evaluate(() =>
                            window.media.read()
                        );
                        assert.equal(first.src, '/a.mp4');
                        assert.equal(first.kind, kind);
                        assert.equal(first.controls, true);
                        const replay = await page.evaluate(() => ({
                            setups: window.media.state.setups,
                            cleanups: window.media.state.cleanups,
                            events: window.media.state.events.length,
                        }));
                        assert.equal(
                            replay.setups - before.setups,
                            strict ? 2 : 1
                        );
                        assert.equal(
                            replay.cleanups - before.cleanups,
                            strict ? 1 : 0
                        );
                        await render('/a.mp4');
                        assert.deepEqual(
                            await page.evaluate(() => window.media.read()),
                            first
                        );
                        await render('/b.mp4');
                        assert.deepEqual(
                            await page.evaluate(() => window.media.read()),
                            { ...first, src: '/b.mp4' }
                        );
                        assert.equal(
                            await page.evaluate(
                                () => window.media.state.events.length
                            ),
                            replay.events
                        );
                        const beforeRetirement = await page.evaluate(
                            (id) => window.media.retired(id),
                            first.id
                        );
                        await render('/c.mp4', 'successor');
                        const successor = await page.evaluate(() =>
                            window.media.read()
                        );
                        assert.notEqual(successor.id, first.id);
                        assert.equal(successor.src, '/c.mp4');
                        const retired = await page.evaluate(
                            (id) => window.media.retired(id),
                            first.id
                        );
                        assert.equal(retired.connected, false);
                        if (kind === 'video') {
                            assert.equal(retired.src, null);
                            assert.deepEqual(
                                retired.events.slice(
                                    beforeRetirement.events.length
                                ),
                                ['pause', 'load']
                            );
                        }
                        // Switch media kinds without changing the owning host.
                        const other = kind === 'video' ? 'audio' : 'video';
                        await page.evaluate(
                            ({ other, strict }) =>
                                window.media.render(
                                    other,
                                    '/other.mp4',
                                    strict,
                                    'successor'
                                ),
                            { other, strict }
                        );
                        const replacement = await page.evaluate(() =>
                            window.media.read()
                        );
                        assert.notEqual(replacement.id, successor.id);
                        assert.equal(replacement.kind, other);
                        assert.equal(replacement.src, '/other.mp4');
                        const replaced = await page.evaluate(
                            (id) => window.media.retired(id),
                            successor.id
                        );
                        assert.equal(replaced.connected, false);
                        if (kind === 'video') assert.equal(replaced.src, null);
                        await page.evaluate(() => window.media.close());
                        assert.equal(
                            await page.evaluate(() => window.media.read()),
                            null
                        );
                        const final = await page.evaluate(
                            (id) => window.media.retired(id),
                            replacement.id
                        );
                        assert.equal(final.connected, false);
                        if (other === 'video') {
                            assert.equal(final.src, null);
                            assert.deepEqual(final.events.slice(-2), [
                                'pause',
                                'load',
                            ]);
                        }
                        mediaCases.push({
                            kind,
                            strict,
                            retainedSource: true,
                            replacement: true,
                            remount: true,
                            domRetirement: true,
                            explicitVideoCleanup: kind === 'video',
                        });
                    }
                }
                assert.equal(
                    await page.evaluate(() => window.media.state.submits),
                    0
                );
                assert.deepEqual(errors, []);
                assert.deepEqual(external, []);
                profiles.at(-1).developmentMedia = {
                    strictModeReplay: true,
                    scope: 'Media source/controls and video cleanup, not decoder/playback or audio resource-release proof',
                    cases: mediaCases,
                    submits: 0,
                    externalRequests: 0,
                };
            } finally {
                await context.close();
            }
        }
    }
    writeFileSync(
        join(directory, 'receipt.json'),
        JSON.stringify(
            {
                packageSha256: sha256(readFileSync(archive)),
                profiles,
                cleanup: 'completed',
            },
            null,
            2
        ) + '\n'
    );
    console.log(JSON.stringify({ profiles, cleanup: 'completed' }));
} finally {
    if (browser) await browser.close();
    if (server) await new Promise((done) => server.close(done));
    rmSync(temporary, { recursive: true, force: true });
}
