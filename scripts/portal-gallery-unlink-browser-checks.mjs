import assert from 'node:assert/strict';
import { join } from 'node:path';

const name = 'Eliminar registro vinculado';
const description = 'Desvincular registro';
const minus =
    'M4.25 12a.75.75 0 0 1 .75-.75h14a.75.75 0 0 1 0 1.5H5a.75.75 0 0 1-.75-.75Z';
const spinner =
    'M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z';

export const portalGalleryUnlinkTooltipEntry = String.raw`
function mountGalleryUnlinkTooltip(root) {
    const calls = { opens: [], unlinks: [], submits: 0, pages: 0 };
    let mounted = true;
    const rows = ['A', 'B'].map((title) => ({
        key: title,
        recordId: title,
        accessibleLabel: title,
        projection: {
            status: 'present', layout: 'gallery', primary: title, primaryIsEmpty: false,
            fields: [], language: 'en', images: [], shouldRenderThumbnail: false,
            imageHeight: 112, imageFit: 'cover', thumbnailLocation: 'left', fieldsPerCardRow: 1,
            labels: { previousImage: 'Previous', nextImage: 'Next', viewImage: 'View image {index}', noImage: 'No image' },
        },
        open: { label: 'Open ' + title, activate() { calls.opens.push(title); } },
        requestUnlink: {
            label: 'Unlink ' + title,
            description: 'Unlink this record',
            activate() { calls.unlinks.push(title); },
        },
    }));
    const render = (pending) => root.render(h(StrictMode, null, h('form', {
        onSubmit(event) { event.preventDefault(); calls.submits++; },
    }, h(PortalGallery, {
        label: 'Unlink Gallery',
        content: { status: 'rows', rows, emptyLabel: null },
        columns: 3,
        width: 'full',
        unlinkingRecordId: pending,
        paging: {
            canRequestMore: true, showSpinner: false,
            requestLabel: 'Load more', loadingLabel: 'Loading records',
            requestMore() { calls.pages++; },
        },
    }))));
    window.galleryUnlinkTooltip = {
        snapshot: () => ({ ...calls }),
        setPending: render,
        unmount() {
            if (!mounted) return;
            mounted = false;
            root.unmount();
        },
    };
    render(null);
}
`;

export async function checkGalleryUnlinkTooltipRoots(page) {
    const results = [];
    const tooltipText = 'Unlink this record';
    const tooltip = page.getByRole('tooltip');
    const popup = page.locator('[role="tooltip"]');
    // Prove the tooltip survives longer than the pointer-leave grace period.
    const waitThroughPointerLeave = () => page.waitForTimeout(200);
    const snapshot = () =>
        page.evaluate(() => window.galleryUnlinkTooltip.snapshot());
    const label = (name) => page.getByRole('button', { name, exact: true });
    const expectFocus = async (button) => {
        const focus = await button.evaluate((node) => {
            const root = node.getRootNode();
            return {
                local: root.activeElement === node,
                document:
                    node.ownerDocument.activeElement === (root.host ?? node),
            };
        });
        assert.deepEqual(focus, { local: true, document: true });
    };
    const expectDismissed = async (button) => {
        await popup.waitFor({ state: 'detached' });
        assert.equal(await button.getAttribute('aria-describedby'), null);
    };
    const expectTooltip = async (button, embedded) => {
        await tooltip.waitFor();
        await button.and(page.locator('[aria-describedby]')).waitFor();
        assert.equal(await tooltip.count(), 1);
        assert.equal(await tooltip.textContent(), tooltipText);
        const relationship = await button.evaluate((node) => {
            const root = node.getRootNode();
            const ids = node
                .getAttribute('aria-describedby')
                .trim()
                .split(/\s+/);
            const targets = ids.flatMap((id) =>
                [...root.querySelectorAll('#' + CSS.escape(id))].map(
                    (target) => ({
                        role: target.getAttribute('role'),
                        text: target.textContent,
                    })
                )
            );
            return { shadow: root instanceof ShadowRoot, ids, targets };
        });
        assert.equal(relationship.shadow, embedded);
        assert.equal(relationship.ids.length, 1);
        assert.deepEqual(relationship.targets, [
            { role: 'tooltip', text: tooltipText },
        ]);
        const anchor = await button.elementHandle();
        assert.ok(anchor);
        try {
            await page.waitForFunction(
                ({ anchor, id }) => {
                    const target = anchor.getRootNode().getElementById(id);
                    return (
                        target &&
                        target.getBoundingClientRect().top >=
                            anchor.getBoundingClientRect().bottom
                    );
                },
                { anchor, id: relationship.ids[0] },
                { timeout: 2000 }
            );
        } finally {
            await anchor.dispose();
        }
        const paint = await tooltip.evaluate((node) => {
            const style = getComputedStyle(node);
            return {
                color: style.color,
                background: style.backgroundColor,
                padding: style.padding,
            };
        });
        assert.deepEqual(paint, {
            color: 'rgb(255, 255, 255)',
            background: 'rgb(17, 24, 39)',
            padding: '4px 8px',
        });
        const [buttonBox, tooltipBox] = await Promise.all([
            button.boundingBox(),
            tooltip.boundingBox(),
        ]);
        assert.ok(buttonBox && tooltipBox);
        const gap = tooltipBox.y - (buttonBox.y + buttonBox.height);
        const centerOffset =
            tooltipBox.x +
            tooltipBox.width / 2 -
            (buttonBox.x + buttonBox.width / 2);
        assert.ok(Math.abs(gap - 8) <= 1, `Tooltip gap: ${gap}`);
        assert.ok(
            Math.abs(centerOffset) <= 1,
            `Tooltip center offset: ${centerOffset}`
        );
        return {
            id: relationship.ids[0],
            description: tooltipText,
            gap,
            centerOffset,
        };
    };

    await page.setViewportSize({ width: 980, height: 640 });
    for (const embedded of [false, true]) {
        const url = new URL(
            '/portal-gallery-layout.html?unlinkTooltip',
            page.url()
        );
        if (embedded) url.searchParams.set('embedded', '1');
        await page.mouse.move(0, 0);
        await page.goto(url.href);
        if (embedded)
            await page.waitForFunction(
                () =>
                    !!document
                        .querySelector('#root')
                        .shadowRoot?.querySelector('link').sheet
            );
        const grid = page.getByRole('list', {
            name: 'Unlink Gallery',
            exact: true,
        });
        await grid.waitFor();
        assert.equal(await grid.locator('li[data-record-id]').count(), 2);
        const openA = label('Open A');
        const openB = label('Open B');
        const unlinkA = label('Unlink A');
        const unlinkB = label('Unlink B');
        const requests = [];
        const onRequest = (request) => requests.push(request.url());
        page.on('request', onRequest);
        const untouched = { opens: [], unlinks: [], submits: 0, pages: 0 };
        try {
            await openA.focus();
            await page.keyboard.press('Tab');
            await expectFocus(unlinkA);
            const first = await expectTooltip(unlinkA, embedded);

            await unlinkA.hover();
            await tooltip.hover();
            await page.mouse.move(0, 0);
            await waitThroughPointerLeave();
            await expectFocus(unlinkA);
            assert.deepEqual(await expectTooltip(unlinkA, embedded), first);
            await page.keyboard.press('Escape');
            await expectDismissed(unlinkA);
            await expectFocus(unlinkA);

            await page.keyboard.press('Tab');
            await expectFocus(openB);
            await page.keyboard.press('Tab');
            await expectFocus(unlinkB);
            const second = await expectTooltip(unlinkB, embedded);
            assert.notEqual(second.id, first.id);
            assert.equal(await unlinkA.getAttribute('aria-describedby'), null);
            await page.keyboard.press('Shift+Tab');
            await expectFocus(openB);
            await expectDismissed(unlinkB);

            await unlinkB.hover();
            assert.equal(
                (await expectTooltip(unlinkB, embedded)).id,
                second.id
            );
            await tooltip.hover();
            await waitThroughPointerLeave();
            await expectFocus(openB);
            assert.equal(
                (await expectTooltip(unlinkB, embedded)).id,
                second.id
            );
            await page.mouse.move(0, 0);
            await expectDismissed(unlinkB);
            assert.deepEqual(await snapshot(), untouched);

            await openA.focus();
            await page.keyboard.press('Tab');
            await expectFocus(unlinkA);
            await expectTooltip(unlinkA, embedded);
            await page.keyboard.press('Space');
            await expectDismissed(unlinkA);
            const afterActivation = { ...untouched, unlinks: ['A'] };
            assert.deepEqual(await snapshot(), afterActivation);

            await unlinkB.hover();
            await expectTooltip(unlinkB, embedded);
            await page.evaluate(() =>
                window.galleryUnlinkTooltip.setPending('B')
            );
            await expectDismissed(unlinkB);
            assert.equal(await unlinkB.isDisabled(), true);
            assert.equal(await unlinkB.getAttribute('aria-busy'), 'true');
            assert.equal(
                await unlinkB
                    .locator('.mx-sdk-portal-gallery-unlink-spinner')
                    .isVisible(),
                true
            );
            assert.deepEqual(await snapshot(), afterActivation);
            await page.mouse.move(0, 0);
            await page.evaluate(() =>
                window.galleryUnlinkTooltip.setPending(null)
            );
            await unlinkB.and(page.locator(':enabled')).waitFor();

            await unlinkB.hover();
            await expectTooltip(unlinkB, embedded);
            await page.mouse.move(0, 0);
            await page.evaluate(() => window.galleryUnlinkTooltip.unmount());
            await waitThroughPointerLeave();
            assert.equal(await grid.count(), 0);
            assert.equal(await unlinkB.count(), 0);
            assert.equal(await popup.count(), 0);
            assert.deepEqual(await snapshot(), afterActivation);
            assert.deepEqual(requests, []);
            results.push({
                root: embedded ? 'shadow' : 'document',
                first,
                second,
                exploration: untouched,
                activation: afterActivation,
                pendingTooltipClosed: true,
                requests,
                unmounted: true,
            });
        } finally {
            page.off('request', onRequest);
            await page.evaluate(() => window.galleryUnlinkTooltip.unmount());
        }
    }
    return results;
}

// e6bdbec0 Native Gallery controls on the same synthetic card and document.
async function mountNativeReference(page) {
    await page.evaluate(
        ({ name, description, minus, spinner }) => {
            const source = document.querySelector(
                '.mx-sdk-portal-gallery-grid'
            );
            const bounds = source.getBoundingClientRect();
            const reference = document.createElement('section');
            reference.id = 'gallery-native-unlink-reference';
            reference.style.cssText = `position:fixed;z-index:40;left:${bounds.x}px;top:${bounds.y}px;width:${bounds.width}px;background:white`;
            const grid = source.cloneNode(true);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'native-gallery-unlink';
            button.setAttribute('aria-label', name);
            button.setAttribute('aria-busy', 'false');
            const icon = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${minus}"/></svg>`;
            button.innerHTML = icon;
            grid.querySelector('.mx-sdk-portal-gallery-unlink').replaceWith(
                button
            );
            const tooltip = document.createElement('div');
            tooltip.id = 'gallery-native-unlink-tooltip';
            tooltip.setAttribute('role', 'tooltip');
            tooltip.textContent = description;
            tooltip.hidden = true;
            const hide = () => {
                tooltip.hidden = true;
                button.removeAttribute('aria-describedby');
            };
            const show = () => {
                if (button.disabled) return;
                const bounds = button.getBoundingClientRect();
                tooltip.style.top = bounds.bottom + 8 + 'px';
                tooltip.style.left = bounds.left + bounds.width / 2 + 'px';
                tooltip.hidden = false;
                button.setAttribute('aria-describedby', tooltip.id);
            };
            button.onmouseenter = show;
            button.onfocus = show;
            button.onmouseleave = hide;
            button.onblur = hide;
            const style = document.createElement('style');
            style.textContent = `
            .native-gallery-unlink { position:absolute; top:-8px; right:-8px; z-index:3; padding:2px; border:0; border-radius:50%; background:#6b7280; color:white; cursor:pointer; opacity:0 }
            .native-gallery-unlink > svg { display:block;width:16px;height:16px }
            .mx-sdk-portal-gallery-row:hover > .native-gallery-unlink, .native-gallery-unlink:focus, .native-gallery-unlink[aria-busy="true"] { opacity:1 }
            .native-gallery-unlink:hover:not(:disabled) { background:#4b5563 }
            #gallery-native-unlink-tooltip { position:fixed; z-index:50; transform:translateX(-50%); width:max-content; max-width:240px; padding:4px 8px; border-radius:6px; background:#111827; color:white; font:14px/20px system-ui; box-shadow:0 1px 3px #0000001a,0 1px 2px -1px #0000001a }
        `;
            reference.append(style, grid, tooltip);
            document.body.append(reference);
            document.querySelector('#root').style.visibility = 'hidden';
            window.galleryNativePending = () => {
                hide();
                button.disabled = true;
                button.setAttribute('aria-busy', 'true');
                button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" opacity="0.25"/><path fill="currentColor" opacity="0.75" d="${spinner}"/></svg>`;
            };
        },
        { name, description, minus, spinner }
    );
}

const buttonPaint = (button) =>
    button.evaluate((node) => {
        const svg = node.querySelector('svg');
        const bounds = node.getBoundingClientRect();
        const card = node.closest('li').getBoundingClientRect();
        const region = svg?.getBoundingClientRect();
        const styles = getComputedStyle(node);
        return {
            color: styles.color,
            background: styles.backgroundColor,
            opacity: styles.opacity,
            button: [
                bounds.left - card.right,
                bounds.top - card.top,
                bounds.width,
                bounds.height,
            ],
            icon: region
                ? [
                      region.left - bounds.left,
                      region.top - bounds.top,
                      region.width,
                      region.height,
                  ]
                : null,
            path: svg?.querySelector('path')?.getAttribute('d') ?? null,
            ring: svg?.querySelector('circle')?.getAttribute('opacity') ?? null,
            stroke:
                svg?.querySelector('circle')?.getAttribute('stroke-width') ??
                null,
            accent: svg?.querySelector('path')?.getAttribute('opacity') ?? null,
        };
    });
const tooltipPaint = (tooltip) =>
    tooltip.evaluate((node) => {
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        return {
            description: node.textContent,
            background: style.backgroundColor,
            color: style.color,
            padding: style.padding,
            width: box.width,
            height: box.height,
        };
    });

export async function checkGalleryUnlinkPresentation({
    page,
    patch,
    snapshot,
    output,
    react,
}) {
    await page.setViewportSize({ width: 980, height: 640 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await patch({
        status: 'rows',
        empty: false,
        pending: null,
        unlinkParity: true,
        columns: 2,
    });
    await page.mouse.move(0, 0);
    const grid = page.getByRole('list', {
        name: 'Synthetic Gallery',
        exact: true,
    });
    const first = grid.locator('li[data-record-id="row-0"]');
    const neighbor = grid.locator('li[data-record-id="row-1"]');
    assert.equal(await grid.locator('li[data-record-id]').count(), 2);
    assert.equal(
        await neighbor.getByRole('button', { name, exact: true }).count(),
        0
    );
    const button = first.getByRole('button', { name, exact: true });
    const tooltip = page.getByRole('tooltip').filter({ hasText: description });
    const before = await snapshot();
    const requests = [];
    const onRequest = (request) => requests.push(request.url());
    page.on('request', onRequest);
    const save = (mode, state) =>
        page.screenshot({
            path: join(output, `gallery-unlink-${react}-${mode}-${state}.png`),
            animations: 'disabled',
        });
    try {
        const candidate = { resting: await buttonPaint(button) };
        await save('sdk', 'resting');
        assert.equal(await tooltip.count(), 0);
        await first.hover({ position: { x: 20, y: 20 } });
        candidate.cardHover = await buttonPaint(button);
        await save('sdk', 'card-hover');
        assert.equal(await tooltip.count(), 0);
        await button.hover();
        candidate.buttonHover = await buttonPaint(button);
        await save('sdk', 'button-hover');
        assert.equal(candidate.buttonHover.background, 'rgb(75, 85, 99)');
        assert.deepEqual(candidate.buttonHover.icon, [2, 2, 16, 16]);
        await tooltip.waitFor();
        candidate.tooltip = await tooltipPaint(tooltip);
        await save('sdk', 'button-hover');
        assert.equal(
            await button.getAttribute('aria-describedby'),
            await tooltip.getAttribute('id')
        );
        const tooltipBox = await tooltip.boundingBox();
        const buttonBox = await button.boundingBox();
        assert(
            Math.abs(tooltipBox.y - (buttonBox.y + buttonBox.height) - 8) <= 1
        );
        await page.mouse.move(0, 0);
        await tooltip.waitFor({ state: 'hidden' });
        await first
            .getByRole('button', { name: 'Open 0', exact: true })
            .focus();
        await page.keyboard.press('Tab');
        assert.equal(
            await button.evaluate((n) => n === document.activeElement),
            true
        );
        await tooltip.waitFor();
        candidate.focus = await buttonPaint(button);
        await save('sdk', 'focus');
        await page.keyboard.press('Escape');
        await tooltip.waitFor({ state: 'hidden' });
        assert.equal(
            await button.evaluate((n) => n === document.activeElement),
            true
        );
        const afterHover = await snapshot();
        assert.equal(afterHover.opens, before.opens);
        assert.equal(afterHover.unlinks, before.unlinks);
        await button.evaluate((node) => {
            window.galleryUnlinkClicks = [];
            node.addEventListener('click', (event) =>
                window.galleryUnlinkClicks.push({
                    trusted: event.isTrusted,
                    detail: event.detail,
                })
            );
        });
        await page.keyboard.press('Space');
        await patch({ pending: 'row-0' });
        assert.equal(await button.isDisabled(), true);
        assert.equal(await button.getAttribute('aria-busy'), 'true');
        candidate.pending = await buttonPaint(button);
        await save('sdk', 'pending');
        const after = await snapshot();
        assert.equal(after.opens, before.opens);
        assert.equal(after.submits, before.submits);
        assert.equal(after.pages, before.pages);
        assert.equal(after.unlinks, before.unlinks + 1);
        assert.deepEqual(after.errors, []);
        assert.deepEqual(
            await page.evaluate(() => window.galleryUnlinkClicks),
            [{ trusted: true, detail: 0 }]
        );

        await patch({ pending: null });
        await mountNativeReference(page);
        const reference = page.locator('#gallery-native-unlink-reference');
        const referenceRow = reference.locator('li[data-record-id="row-0"]');
        const nativeButton = referenceRow.getByRole('button', {
            name,
            exact: true,
        });
        assert.equal(
            await reference
                .locator('li[data-record-id="row-1"]')
                .getByRole('button', { name, exact: true })
                .count(),
            0
        );
        const native = { resting: await buttonPaint(nativeButton) };
        await save('native-reference', 'resting');
        await referenceRow.hover({ position: { x: 20, y: 20 } });
        native.cardHover = await buttonPaint(nativeButton);
        await save('native-reference', 'card-hover');
        await nativeButton.hover();
        native.buttonHover = await buttonPaint(nativeButton);
        native.tooltip = await tooltipPaint(tooltip);
        await save('native-reference', 'button-hover');
        await page.mouse.move(0, 0);
        await nativeButton.focus();
        native.focus = await buttonPaint(nativeButton);
        await save('native-reference', 'focus');
        await page.evaluate(() => window.galleryNativePending());
        native.pending = await buttonPaint(nativeButton);
        await save('native-reference', 'pending');
        assert.deepEqual(candidate, native);
        assert.deepEqual(requests, []);
        return {
            candidate,
            native,
            netUnlinks: 1,
            netOpens: 0,
            netSubmits: 0,
            requests,
        };
    } finally {
        page.off('request', onRequest);
        await page.evaluate(() => {
            document
                .querySelector('#gallery-native-unlink-reference')
                ?.remove();
            document.querySelector('#root').style.visibility = '';
            delete window.galleryNativePending;
        });
    }
}
