import { portalGalleryPagingAppearanceEntry } from './portal-gallery-paging-appearance-checks.mjs';
import assert from 'node:assert/strict';
import { realpathSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    checkGalleryUnlinkPresentation,
    checkGalleryUnlinkTooltipRoots,
    portalGalleryUnlinkTooltipEntry,
} from './portal-gallery-unlink-browser-checks.mjs';

export const portalGalleryBrowserEntry = String.raw`
import React,{createElement as h,StrictMode,useLayoutEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {PortalGallery} from '@miniextensions/sdk/react';
import {mountPagingAppearance} from './portal-gallery-paging-appearance.mjs';
import '@miniextensions/sdk/react/portal-gallery.css';
let set,committed=0,opens=0,unlinks=0,pages=0,submits=0;const errors=[];
window.addEventListener('error',e=>errors.push(String(e.error||e.message)));
window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
const image=id=>({id,url:new URL('/gallery-'+id+'.svg',location.href).href,filename:'Image '+id});
const baseImages=Array.from({length:7},(_,i)=>image(String(i+1)));
const triggers=new Map();const registrations=Array.from({length:12},(_,id)=>element=>{const lease={element};triggers.set(id,lease);return()=>{if(triggers.get(id)===lease)triggers.delete(id);};});
function App(){
 const [state,change]=useState({columns:undefined,width:'full',height:112,fit:'cover',phase:'initial',titles:true,fields:1,status:'rows',empty:false,reload:false,pending:null,detail:'broken',filename:'Broken document.pdf',unlinkParity:false});set=patch=>change(old=>({...old,...patch}));
 useLayoutEffect(()=>{committed++;});
 const images=state.phase==='shrink'?[baseImages[1]]:state.phase==='reorder'?[baseImages[1],baseImages[0]]:state.phase==='pair'?baseImages.slice(0,2):state.phase==='all-broken'?baseImages.map((item,index)=>index<6?{...item,url:new URL('/gallery-broken.svg#'+index,location.href).href}:item):baseImages;
 const rows=state.empty?[]:Array.from({length:12},(_,i)=>({key:'row-'+i,recordId:'row-'+i,accessibleLabel:'Record '+i,testId:'synthetic-gallery-row',projection:{status:'present',layout:'gallery',primary:i===1?'Unnamed':'Project '+i,primaryIsEmpty:i===1,fields:[{key:'detail',title:state.titles?'Detail':null,leaf:{kind:'literal',text:i===2?'Long detail '.repeat(100):'Short detail'}},{key:'files',title:state.titles?'Files':null,leaf:{kind:'attachmentImages',images:[],entries:[{id:'missing',thumbnailUrl:null,filename:'Missing document.pdf'},{id:'broken',thumbnailUrl:state.detail==='missing'?null:new URL(state.detail==='valid'?'/gallery-3.svg':'/gallery-broken.svg',location.href).href,filename:state.filename}],empty:'none',emptyLabel:'No files'}}],language:'en',images:i===0?images:[],shouldRenderThumbnail:true,imageHeight:state.height,imageFit:state.fit,thumbnailLocation:'left',fieldsPerCardRow:state.fields,labels:{previousImage:'Previous image',nextImage:'Next image',viewImage:'View image {index}',noImage:'No image'}},open:{label:'Open '+i,registerTrigger:registrations[i],activate:()=>{opens++;document.getElementById('before').focus();}},requestUnlink:i===0?{label:'Unlink first',description:'Unlink membership',activate:()=>{unlinks++;}}:null,needsReviewLabel:null}));
 const displayedRows = state.unlinkParity ? rows.slice(0, 2).map(row => ({
    ...row,
    projection: { ...row.projection, language: 'es', images: [], shouldRenderThumbnail: false, fields: [] },
    requestUnlink: row.requestUnlink && { ...row.requestUnlink, label: 'Eliminar registro vinculado', description: 'Desvincular registro' },
 })) : rows;
 return h('form',{onSubmit:e=>{e.preventDefault();submits++;}},h('button',{type:'button',id:'before'},'Before Gallery'),h(PortalGallery,{label:'Synthetic Gallery',content:state.status==='rows'?{status:'rows',rows:displayedRows,emptyLabel:state.empty?'No records':null}:{status:state.status,label:state.status==='loading'?'Loading records':'Unavailable records'},columns:state.columns,width:state.width,unlinkingRecordId:state.pending,reloading:state.reload?{label:'Refreshing'}:null,paging:{canRequestMore:true,showSpinner:false,requestLabel:'Load more',loadingLabel:'Loading more',requestMore:()=>{pages++;}}}));
}
window.__nativeProbe={change:patch=>set(patch),returnFocus:()=>triggers.get(0)?.element.focus(),snapshot:()=>({react:React.version,registered:triggers.size,committed,opens,unlinks,pages,submits,errors})};
function GalleryTextDetails() {
    const notes = 'This long Gallery note wraps across several lines while the short status stays aligned in the same row.';
    const rows = ['default', 'linked-list'].map(layout => ({
        key: layout,
        recordId: layout,
        accessibleLabel: 'Gallery text ' + layout,
        projection: {
            status: 'present',
            layout: 'gallery',
            primary: 'Gallery detail parity',
            fields: [['Status', 'Open'], ['Notes', notes]].map(([title, value]) => ({
                key: title,
                title,
                leaf: {
                    kind: 'singleLine',
                    display: {
                        mode: 'readOnly',
                        language: 'en',
                        value,
                        layout,
                    },
                },
            })),
            language: 'en',
            images: [],
            shouldRenderThumbnail: false,
            imageHeight: 160,
            imageFit: 'cover',
            thumbnailLocation: 'right',
            fieldsPerCardRow: 2,
            labels: { previousImage: 'Previous image', nextImage: 'Next image', noImage: 'No image' },
        },
    }));
    return h(PortalGallery, { label: 'Gallery text', columns: 2, content: { status: 'rows', rows, emptyLabel: null } });
}
${portalGalleryUnlinkTooltipEntry}
const parameters = new URLSearchParams(location.search);
const pagingLanguage = parameters.get('paging');
const unlinkTooltip = parameters.has('unlinkTooltip');
let mount = document.querySelector('#root');
if ((pagingLanguage || unlinkTooltip) && parameters.has('embedded')) {
    const shadow = mount.attachShadow({ mode: 'open' });
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = '/portal-gallery-layout.css';
    mount = document.createElement('div');
    shadow.append(styles, mount);
}
const root = createRoot(mount);
if (pagingLanguage) mountPagingAppearance(root, pagingLanguage, mount);
else if (unlinkTooltip) mountGalleryUnlinkTooltip(root);
else if (parameters.has('textDetails')) root.render(h(GalleryTextDetails));
else root.render(h(StrictMode,null,h(App)));
`;

export async function preparePortalGalleryBrowserFixtures({
    temporary,
    readArchiveMember,
    installed,
    allowed,
    report,
    build,
    assertBrowserInputs,
    regular,
    hash,
}) {
    const entry = join(temporary, 'portal-gallery-layout.mjs');
    writeFileSync(entry, portalGalleryBrowserEntry);
    writeFileSync(
        join(temporary, 'portal-gallery-paging-appearance.mjs'),
        portalGalleryPagingAppearanceEntry
    );
    const bundled = await build({
        absWorkingDir: temporary,
        entryPoints: [entry],
        bundle: true,
        platform: 'browser',
        format: 'esm',
        target: 'es2022',
        outfile: join(temporary, 'portal-gallery-layout.js'),
        write: false,
        metafile: true,
        legalComments: 'none',
        define: { 'process.env.NODE_ENV': '"production"' },
    });
    await assertBrowserInputs(bundled.metafile, temporary);
    const inputs = Object.keys(bundled.metafile.inputs);
    for (const name of [
        '/react/PortalGallery.js',
        '/react/LinkedFinderCard.js',
        '/react/RecoverableImage.js',
        '/react/portal-gallery.css',
        '/react/complete-linked-finder.css',
        '/react/html-description.css',
    ])
        assert(
            inputs.some((p) => p.endsWith(name)),
            'Actual installed Gallery input ' + name
        );
    const proofInputs = inputs.map((name) => {
        const path = realpathSync(resolve(temporary, name)),
            bytes = regular(path),
            item = {
                path: relative(temporary, path),
                sha256: hash(bytes),
                bytes: bytes.length,
            };
        if (path.startsWith(installed + '/')) {
            item.archiveMember =
                'package/' + relative(installed, path).replaceAll('\\', '/');
            assert.deepEqual(bytes, readArchiveMember(item.archiveMember));
        }
        return item;
    });
    for (const file of bundled.outputFiles) {
        if (file.path.endsWith('.js'))
            allowed.set('/portal-gallery-layout.js', file.contents);
        else if (file.path.endsWith('.css'))
            allowed.set('/portal-gallery-layout.css', file.contents);
        else assert.fail('Unexpected Gallery fixture output');
    }
    assert(
        allowed.has('/portal-gallery-layout.js') &&
            allowed.has('/portal-gallery-layout.css')
    );
    for (let i = 1; i <= 7; i++)
        allowed.set(
            '/gallery-' + i + '.svg',
            Buffer.from(
                '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24"><rect width="48" height="24" fill="#2563eb"/></svg>'
            )
        );
    allowed.set(
        '/gallery-broken.svg',
        Buffer.from('synthetic invalid image bytes')
    );
    allowed.set(
        '/portal-gallery-layout.html',
        Buffer.from(
            '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>One synthetic Portal Gallery</title><link rel="stylesheet" href="/portal-gallery-layout.css"><style>body{margin:16px;font:16px system-ui}</style></head><body><div id="root"></div><script type="module" src="/portal-gallery-layout.js"></script></body></html>'
        )
    );
    report.portalGallery = {
        sourceSha256: hash(portalGalleryBrowserEntry),
        checkerSha256: hash(regular(fileURLToPath(import.meta.url))),
        pagingAppearanceSha256: hash(
            regular(
                fileURLToPath(
                    new URL(
                        './portal-gallery-paging-appearance-checks.mjs',
                        import.meta.url
                    )
                )
            )
        ),
        react: JSON.parse(
            regular(join(temporary, 'node_modules/react/package.json'))
        ).version,
        bundleInputs: proofInputs,
        scriptSha256: hash(allowed.get('/portal-gallery-layout.js')),
        cssSha256: hash(allowed.get('/portal-gallery-layout.css')),
    };
}

export async function checkPortalGalleryBrowser({ page, evidence, output }) {
    const patch = async (value) => {
        const previous = await page.evaluate(
            () => window.__nativeProbe.snapshot().committed
        );
        await page.evaluate((p) => window.__nativeProbe.change(p), value);
        await page.waitForFunction(
            (old) => window.__nativeProbe.snapshot().committed > old,
            previous
        );
    };
    const snapshot = () => page.evaluate(() => window.__nativeProbe.snapshot());
    const geometry = () =>
        page.evaluate(() => {
            const grid = document.querySelector('.mx-sdk-portal-gallery-grid'),
                frame = document.querySelector('.mx-sdk-portal-gallery'),
                rows = [
                    ...document.querySelectorAll('.mx-sdk-portal-gallery-row'),
                ];
            return {
                actualColumns:
                    getComputedStyle(grid).gridTemplateColumns.split(' ')
                        .length,
                gap: getComputedStyle(grid).gap,
                width: frame.getBoundingClientRect().width,
                overflow:
                    document.documentElement.scrollWidth >
                    document.documentElement.clientWidth,
                gridClientWidth: grid.clientWidth,
                gridScrollWidth: grid.scrollWidth,
                left: frame.getBoundingClientRect().left,
                right: frame.getBoundingClientRect().right,
                rows: rows.map((n) => ({
                    width: n.getBoundingClientRect().width,
                    left: n.getBoundingClientRect().left,
                    right: n.getBoundingClientRect().right,
                    height: n.getBoundingClientRect().height,
                })),
            };
        });
    await page.waitForFunction(
        () => window.__nativeProbe?.snapshot().committed > 0
    );
    assert.deepEqual(
        { ...(await snapshot()), committed: 0 },
        {
            react: evidence.react,
            registered: 12,
            committed: 0,
            opens: 0,
            unlinks: 0,
            pages: 0,
            submits: 0,
            errors: [],
        }
    );
    const groups = [];
    await page.setViewportSize({ width: 1600, height: 1000 });
    assert.equal(
        (await geometry()).actualColumns,
        5,
        'Current default cap is five'
    );
    for (const width of [1600, 1024, 768, 375]) {
        await page.setViewportSize({ width, height: 1000 });
        for (let columns = 1; columns <= 6; columns++) {
            await patch({ columns });
            const current = await geometry();
            assert.equal(
                current.actualColumns,
                Math.min(columns, Math.floor((width - 32 + 16) / 216))
            );
            assert.equal(current.overflow, false);
            assert(
                current.rows.every(
                    (r) =>
                        r.left >= current.left - 1 &&
                        r.right <= current.right + 1
                )
            );
            assert.equal(current.gap, '16px');
            assert(current.rows.every((r) => r.width >= 199 && r.height > 0));
            groups.push({
                viewport: width,
                configuredColumns: columns,
                ...current,
            });
        }
    }
    await page.setViewportSize({ width: 1600, height: 1000 });
    await patch({ width: 'fixed', columns: 1 });
    assert(Math.abs((await geometry()).width - 896) < 1);
    const heights = (await geometry()).rows.map((r) => r.height);
    assert(heights[2] > heights[1], 'Content-dependent card height');
    await patch({ width: 'full', columns: 5 });
    assert((await geometry()).width > 896);
    const first = page.locator('.mx-sdk-portal-gallery-row').first();
    const media = first.locator('.mx-sdk-finder-carousel');
    const readBacking = (carousel) =>
        carousel.evaluate((node) => {
            const card = node.closest('.mx-sdk-portal-gallery-card-content');
            const placeholder = node.querySelector(
                '.mx-sdk-finder-gallery-placeholder'
            );
            return {
                media: getComputedStyle(node).backgroundColor,
                card: getComputedStyle(card).backgroundColor,
                placeholder: placeholder
                    ? getComputedStyle(placeholder).backgroundColor
                    : null,
            };
        });
    const populated = {
        media: 'rgba(0, 0, 0, 0)',
        card: 'rgb(255, 255, 255)',
        placeholder: null,
    };
    const fallback = {
        media: 'rgb(243, 244, 246)',
        card: 'rgb(255, 255, 255)',
        placeholder: 'rgb(249, 250, 251)',
    };
    const initiallyEmpty = page
        .locator('.mx-sdk-portal-gallery-row')
        .nth(1)
        .locator('.mx-sdk-finder-carousel');
    const emptyBacking = await readBacking(initiallyEmpty);
    assert.deepEqual(emptyBacking, fallback);
    await page.waitForFunction(() => {
        const n = document.querySelector(
            '.mx-sdk-finder-carousel img[data-visible="true"]'
        );
        return n?.complete && n.naturalWidth === 48;
    });
    assert.equal(
        await first.locator('.mx-sdk-finder-carousel-dots button').count(),
        6,
        'First six Gallery images'
    );
    await first
        .getByRole('button', { name: 'View image 2', exact: true })
        .click();
    assert.equal((await snapshot()).opens, 0, 'Carousel dots do not Open');
    let singleBacking;
    for (const phase of ['shrink', 'reorder']) {
        await patch({ phase });
        assert.equal(
            await first
                .locator('.mx-sdk-finder-carousel img[data-visible="true"]')
                .getAttribute('alt'),
            'Image 2'
        );
        if (phase === 'shrink') {
            assert.equal(await media.locator('img').count(), 1);
            assert.equal(
                await media.locator('.mx-sdk-finder-carousel-dots').count(),
                0
            );
            singleBacking = await readBacking(media);
            assert.deepEqual(singleBacking, populated);
        }
    }
    await first
        .locator('.mx-sdk-finder-carousel img[data-visible="true"]')
        .evaluate((n) => (window.__galleryRetainedImage = n));
    await patch({ reload: true });
    assert.equal(
        await page.evaluate(
            () =>
                window.__galleryRetainedImage ===
                document.querySelector(
                    '.mx-sdk-finder-carousel img[data-visible="true"]'
                )
        ),
        true
    );
    assert.equal((await snapshot()).registered, 12);
    await patch({ reload: false, phase: 'all-broken' });
    await first
        .locator('.mx-sdk-finder-image-placeholder')
        .waitFor({ state: 'visible' });
    assert.equal(
        await first.locator('.mx-sdk-finder-carousel img').count(),
        0,
        'Seventh image is never promoted after first-six failures'
    );
    const failedBacking = await readBacking(media);
    assert.deepEqual(failedBacking, fallback);
    await patch({ phase: 'reorder' });
    for (const height of [112, 160, 240]) {
        await patch({ height, fit: 'contain' });
        const box = await first
            .locator('.mx-sdk-finder-carousel')
            .boundingBox();
        assert(box && Math.abs(box.height - height) < 1);
        assert.equal(
            await first
                .locator('.mx-sdk-finder-carousel img')
                .first()
                .evaluate((n) => getComputedStyle(n).objectFit),
            'contain'
        );
    }
    const previousViewport = page.viewportSize();
    assert(previousViewport);
    const indicatorStrip = [];
    const populatedBacking = [];
    const selectedPhotoAccessibility = [];
    evidence.selectedPhotoAccessibility = selectedPhotoAccessibility;
    await patch({ phase: 'pair' });
    const carousel = first.locator('.mx-sdk-finder-carousel');
    const track = carousel.locator('.mx-sdk-finder-carousel-track');
    const images = track.locator('img');
    const photoState = async () => {
        const { opens, unlinks, pages, submits } = await snapshot();
        const roleNames = [];
        for (const name of ['Image 1', 'Image 2']) {
            if (await track.getByRole('img', { name, exact: true }).count())
                roleNames.push(name);
        }
        return {
            roleNames,
            roleCount: await track.getByRole('img').count(),
            domNames: await images.evaluateAll((nodes) =>
                nodes.map((node) => node.getAttribute('alt'))
            ),
            selectedName: await track
                .locator('img[data-visible="true"]')
                .getAttribute('alt'),
            geometry: await carousel.evaluate((node) => {
                const { width, height } = node.getBoundingClientRect();
                return { width, height };
            }),
            operations: { opens, unlinks, pages, submits },
        };
    };
    for (const width of [375, 1280]) {
        await page.setViewportSize({ ...previousViewport, width });
        const strip = first.locator('.mx-sdk-finder-carousel-dots');
        assert.equal(await strip.locator('button').count(), 2);
        const firstIndicator = strip.getByRole('button', {
            name: 'View image 1',
            exact: true,
        });
        const secondIndicator = strip.getByRole('button', {
            name: 'View image 2',
            exact: true,
        });
        const stripColor = () =>
            strip.evaluate(
                (element) => getComputedStyle(element).backgroundColor
            );
        await firstIndicator.click();
        const before = await stripColor();
        assert.equal(before, 'rgba(0, 0, 0, 0.25)');
        const restBacking = await readBacking(media);
        assert.deepEqual(restBacking, populated);
        await secondIndicator.click();
        assert.equal(
            await secondIndicator.getAttribute('aria-current'),
            'true'
        );
        const selected = await stripColor();
        assert.equal(selected, before);
        const pointerBacking = await readBacking(media);
        assert.deepEqual(pointerBacking, populated);
        await firstIndicator.click();
        await firstIndicator.focus();
        const initialPhotos = await photoState();
        const initialNodes = await images.elementHandles();
        await page.keyboard.press('Tab');
        const keyboardFocus = await secondIndicator.evaluate(
            (button) =>
                button === document.activeElement &&
                button.matches(':focus-visible')
        );
        assert(keyboardFocus);
        await page.keyboard.press('Enter');
        const keyboardPhotos = await photoState();
        const focusRetained = await secondIndicator.evaluate(
            (button) =>
                button === document.activeElement &&
                button.matches(':focus-visible') &&
                button.getAttribute('aria-current') === 'true'
        );
        const sameNodes = await images.evaluateAll(
            (nodes, initial) =>
                nodes.length === initial.length &&
                nodes.every((node, index) => node === initial[index]),
            initialNodes
        );
        await Promise.all(initialNodes.map((node) => node.dispose()));
        selectedPhotoAccessibility.push({
            width,
            initial: initialPhotos,
            keyboard: keyboardPhotos,
            focusRetained,
            sameNodes,
        });
        assert.equal(
            await secondIndicator.getAttribute('aria-current'),
            'true'
        );
        assert.equal(
            await media.locator('img[data-visible="true"]').getAttribute('alt'),
            'Image 2'
        );
        const keyboardBacking = await readBacking(media);
        assert.deepEqual(keyboardBacking, populated);
        assert.equal(await stripColor(), before);
        await media.screenshot({
            path: join(output, 'gallery-media-keyboard-' + width + '.png'),
            animations: 'disabled',
        });
        await firstIndicator.click();
        indicatorStrip.push({ width, before, selected });
        populatedBacking.push({
            width,
            rest: restBacking,
            pointer: pointerBacking,
            keyboard: keyboardBacking,
            keyboardFocus,
        });
    }
    const selectedPhotoGeometry = [];
    evidence.selectedPhotoGeometry = selectedPhotoGeometry;
    const readSelectedPhotoGeometry = () =>
        carousel.evaluate(async (frame) => {
            const track = frame.querySelector('.mx-sdk-finder-carousel-track');
            const photos = Array.from(track.querySelectorAll('img'));
            await Promise.all(photos.map((photo) => photo.decode()));
            await Promise.all(
                track.getAnimations().map(({ finished }) => finished)
            );
            const { left, right } = frame.getBoundingClientRect();
            const midpoint = (left + right) / 2;
            return {
                direction: getComputedStyle(track).direction,
                frameWidth: right - left,
                photos: photos.map((photo) => {
                    const bounds = photo.getBoundingClientRect();
                    return {
                        url: new URL(photo.currentSrc).pathname,
                        selected: photo.dataset.visible === 'true',
                        coversMidpoint:
                            bounds.left <= midpoint && bounds.right > midpoint,
                        overlap: Math.max(
                            0,
                            Math.min(right, bounds.right) -
                                Math.max(left, bounds.left)
                        ),
                    };
                }),
            };
        });
    const firstPhoto = carousel.getByRole('button', {
        name: 'View image 1',
        exact: true,
    });
    const secondPhoto = carousel.getByRole('button', {
        name: 'View image 2',
        exact: true,
    });
    try {
        for (const width of [375, 1280]) {
            await page.setViewportSize({ ...previousViewport, width });
            for (const direction of ['rtl', 'ltr']) {
                await page.evaluate(
                    (value) =>
                        document
                            .querySelector('form')
                            .setAttribute('dir', value),
                    direction
                );
                await firstPhoto.focus();
                await page.keyboard.press('Tab');
                assert.equal(
                    await secondPhoto.evaluate(
                        (node) => node === document.activeElement
                    ),
                    true
                );
                await page.keyboard.press('Enter');
                const forward = await readSelectedPhotoGeometry();
                await page.keyboard.press('Shift+Tab');
                assert.equal(
                    await firstPhoto.evaluate(
                        (node) => node === document.activeElement
                    ),
                    true
                );
                await page.keyboard.press('Enter');
                const reverse = await readSelectedPhotoGeometry();
                const { opens, unlinks, pages, submits } = await snapshot();
                selectedPhotoGeometry.push({
                    width,
                    direction,
                    forward,
                    reverse,
                    operations: { opens, unlinks, pages, submits },
                });
            }
        }
    } finally {
        await page.evaluate(() =>
            document.querySelector('form').removeAttribute('dir')
        );
        await page.setViewportSize(previousViewport);
    }
    for (const {
        width,
        direction,
        forward,
        reverse,
        operations,
    } of selectedPhotoGeometry) {
        for (const [slide, selectedIndex] of [
            [forward, 1],
            [reverse, 0],
        ]) {
            const selected = slide.photos[selectedIndex];
            const hidden = slide.photos[1 - selectedIndex];
            assert.equal(slide.direction, direction);
            assert.equal(selected.url, `/gallery-${selectedIndex + 1}.svg`);
            assert.equal(selected.selected, true);
            assert.equal(
                selected.coversMidpoint,
                true,
                `${selected.url} stays visible at ${width}px in ${direction}`
            );
            assert.ok(Math.abs(selected.overlap - slide.frameWidth) <= 0.5);
            assert.equal(hidden.selected, false);
            assert.ok(
                hidden.overlap <= 0.5,
                `Only ${selected.url} is visible at ${width}px in ${direction}`
            );
        }
        assert.deepEqual(operations, {
            opens: 0,
            unlinks: 0,
            pages: 0,
            submits: 0,
        });
    }
    await patch({ phase: 'reorder' });
    for (const {
        width,
        initial,
        keyboard,
        focusRetained,
        sameNodes,
    } of selectedPhotoAccessibility) {
        assert.deepEqual(initial.domNames, ['Image 1', 'Image 2']);
        assert.deepEqual(keyboard.domNames, initial.domNames);
        assert.equal(sameNodes, true);
        assert.equal(initial.selectedName, 'Image 1');
        assert.equal(keyboard.selectedName, 'Image 2');
        assert.equal(focusRetained, true);
        assert.deepEqual(keyboard.geometry, initial.geometry);
        assert.deepEqual(initial.operations, {
            opens: 0,
            unlinks: 0,
            pages: 0,
            submits: 0,
        });
        assert.deepEqual(keyboard.operations, initial.operations);
        assert.deepEqual(
            initial.roleNames,
            ['Image 1'],
            `Initially exposed photo at ${width}px`
        );
        assert.deepEqual(
            keyboard.roleNames,
            ['Image 2'],
            `Keyboard-selected exposed photo at ${width}px`
        );
        assert.equal(initial.roleCount, 1);
        assert.equal(keyboard.roleCount, 1);
    }
    await page.waitForFunction(() =>
        [...document.querySelectorAll('.mx-sdk-portal-gallery-row')].every(
            (n) =>
                n.textContent.includes('Missing document.pdf') &&
                n.textContent.includes('Broken document.pdf')
        )
    );
    assert(
        (await page
            .getByRole('img', { name: 'No image', exact: true })
            .count()) > 0
    );
    await first
        .getByText('Missing document.pdf', { exact: true })
        .waitFor({ state: 'visible' });
    await first
        .getByText('Broken document.pdf', { exact: true })
        .waitFor({ state: 'visible' });
    await patch({ detail: 'valid', filename: 'Recovered document.svg' });
    await page.waitForFunction(() => {
        const image = document.querySelector(
            '.mx-sdk-finder-attachment-thumbnail img[alt="Recovered document.svg"]'
        );
        return image?.complete && image.naturalWidth === 48;
    });
    await patch({ detail: 'broken', filename: 'Replacement document.pdf' });
    await first
        .getByText('Replacement document.pdf', { exact: true })
        .waitFor({ state: 'visible' });
    await patch({ detail: 'missing' });
    await first
        .getByText('Replacement document.pdf', { exact: true })
        .waitFor({ state: 'visible' });
    await patch({ detail: 'valid' });
    await first
        .locator(
            '.mx-sdk-finder-attachment-thumbnail img[alt="Replacement document.pdf"]'
        )
        .waitFor({ state: 'visible' });

    assert.equal(
        await first
            .locator('.mx-sdk-finder-card-primary')
            .evaluate((n) => getComputedStyle(n).fontSize),
        '16px'
    );
    const cardFrame = await first
        .locator('.mx-sdk-portal-gallery-card-content')
        .evaluate((card) => {
            const readFrame = () => {
                const style = getComputedStyle(card);
                return {
                    borderColor: style.borderTopColor,
                    borderWidth: style.borderTopWidth,
                    radius: style.borderTopLeftRadius,
                    shadow: style.boxShadow,
                };
            };
            const standalone = readFrame();
            const gallery = card.closest('.mx-sdk-portal-gallery');
            gallery.style.setProperty(
                '--mx-sdk-portal-gallery-card-border',
                'rgb(80, 100, 120)'
            );
            const hosted = readFrame();
            gallery.style.removeProperty('--mx-sdk-portal-gallery-card-border');
            return { standalone, hosted };
        });
    assert.deepEqual(cardFrame.standalone, {
        borderColor: 'rgb(226, 232, 240)',
        borderWidth: '3px',
        radius: '6px',
        shadow: 'rgba(0, 0, 0, 0.1) 0px 1px 3px 0px, rgba(0, 0, 0, 0.1) 0px 1px 2px -1px',
    });
    assert.deepEqual(cardFrame.hosted, {
        ...cardFrame.standalone,
        borderColor: 'rgb(80, 100, 120)',
    });
    await patch({ titles: false, fields: 2 });
    assert.equal(await page.getByRole('term').count(), 0);
    assert.equal(
        await first
            .locator('.mx-sdk-finder-card-fields')
            .evaluate(
                (n) => getComputedStyle(n).gridTemplateColumns.split(' ').length
            ),
        2
    );
    await patch({ titles: true });
    assert.equal(await page.getByRole('term').count(), 24);
    assert.equal(await page.getByRole('definition').count(), 24);
    await page
        .getByRole('button', { name: 'Before Gallery', exact: true })
        .focus();
    const keyboardOrder = [];
    for (let index = 0; index < 10; index++) {
        await page.keyboard.press('Tab');
        const label = await page.evaluate(() =>
            document.activeElement?.getAttribute('aria-label')
        );
        keyboardOrder.push(label);
        if (label === 'Open 0') break;
    }
    assert.equal(
        keyboardOrder.at(-1),
        'Open 0',
        'Open is reachable through sequential browser Tab navigation'
    );
    await page.keyboard.press('Enter');
    assert.equal((await snapshot()).opens, 1);
    assert.equal(
        await page.evaluate(() => document.activeElement?.id),
        'before'
    );
    await page.evaluate(() => window.__nativeProbe.returnFocus());
    assert.equal(
        await page.evaluate(() =>
            document.activeElement?.getAttribute('aria-label')
        ),
        'Open 0',
        'Host registration receives the actual source trigger'
    );
    await page.keyboard.press('Tab');
    assert.equal(
        await page.evaluate(() =>
            document.activeElement?.getAttribute('aria-label')
        ),
        'Unlink first'
    );

    await page.keyboard.press('Space');
    assert.equal((await snapshot()).unlinks, 1);
    await patch({ pending: 'row-0' });
    assert.equal(
        await first
            .getByRole('button', { name: 'Unlink first', exact: true })
            .isDisabled(),
        true
    );
    await patch({ pending: null, empty: true });
    assert.equal(
        (await snapshot()).registered,
        0,
        'Removing rows retires trigger registrations'
    );
    await page.getByRole('button', { name: 'Load more', exact: true }).click();
    assert.equal((await snapshot()).pages, 1);
    assert.equal(
        await page.getByText('No records', { exact: true }).count(),
        1
    );
    for (const status of ['loading', 'unavailable']) {
        await patch({ status });
        assert.equal(
            await page
                .getByText(
                    status === 'loading'
                        ? 'Loading records'
                        : 'Unavailable records',
                    { exact: true }
                )
                .count(),
            1
        );
    }
    const end = await snapshot();
    assert.deepEqual(end.errors, []);
    assert.equal(end.submits, 0);
    assert.equal(end.opens, 1);
    assert.equal(end.unlinks, 1);
    assert.equal(end.pages, 1);
    const unlinkPresentation = await checkGalleryUnlinkPresentation({
        page,
        patch,
        snapshot,
        output,
        react: end.react,
    });
    unlinkPresentation.tooltipRoots =
        await checkGalleryUnlinkTooltipRoots(page);
    const textUrl = new URL('/portal-gallery-layout.html', page.url());
    textUrl.searchParams.set('textDetails', '1');
    await page.goto(textUrl.href);
    const textDetails = [];
    for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const layout of ['default', 'linked-list']) {
            const card = page.locator(`[data-record-id="${layout}"]`);
            const textValues = card
                .getByRole('definition')
                .locator('.read-only-text');
            await textValues.first().waitFor({ state: 'visible' });
            const values = await textValues.evaluateAll((elements) =>
                elements.map((element) => {
                    const style = getComputedStyle(element);
                    const range = document.createRange();
                    range.selectNodeContents(element);
                    return {
                        fontSize: style.fontSize,
                        lineHeight: style.lineHeight,
                        whiteSpace: style.whiteSpace,
                        lines: new Set(
                            Array.from(
                                range.getClientRects(),
                                (rect) => rect.top
                            )
                        ).size,
                    };
                })
            );
            assert.equal(values.length, 2);
            for (const value of values) {
                assert.equal(
                    value.fontSize,
                    layout === 'default' ? '13px' : '14px'
                );
                assert.equal(
                    value.lineHeight,
                    layout === 'default' ? '19.5px' : '20px'
                );
                assert.equal(
                    value.whiteSpace,
                    layout === 'default' ? 'pre-wrap' : 'nowrap'
                );
            }
            assert.equal(values[0].lines, 1);
            if (layout === 'default') assert.ok(values[1].lines > 1);
            else assert.equal(values[1].lines, 1);
            textDetails.push({ width, layout, values });
        }
    }
    Object.assign(evidence, {
        groups,
        keyboardOrder,
        actualReact: end.react,
        commands: {
            opens: end.opens,
            unlinks: end.unlinks,
            pages: end.pages,
            submits: end.submits,
        },
        errors: end.errors,
        indicatorStrip,
        mediaBacking: {
            populated: populatedBacking,
            single: singleBacking,
            empty: emptyBacking,
            failed: failedBacking,
        },
        unlinkPresentation,
        textDetails,
        limits: [
            'Portable installed SDK only; native ownership, child modal and transport acceptance are separately required.',
        ],
    });
}
