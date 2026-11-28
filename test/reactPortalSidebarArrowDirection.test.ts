import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { Window } from 'happy-dom';
import { act, createElement as h, useState } from 'react';
import {
    PortalSidebarResize,
    type PortalShellSidebarWidthCommit,
} from '../src/react/PortalSidebarResize.js';

test('plain arrow keys move the Portal sidebar divider in their physical direction', async () => {
    const window = new Window();
    const globals = {
        window,
        document: window.document,
        navigator: window.navigator,
        HTMLElement: window.HTMLElement,
        IS_REACT_ACT_ENVIRONMENT: true,
    };
    const saved = Object.keys(globals).map(
        (name) =>
            [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const
    );
    for (const [name, value] of Object.entries(globals))
        Object.defineProperty(globalThis, name, { configurable: true, value });
    try {
        const { createRoot } = await import('react-dom/client');
        for (const [direction, nextWidth] of [
            ['ltr', 374],
            ['rtl', 394],
        ] as const) {
            const parent = window.document.createElement('section');
            parent.style.direction = direction;
            window.document.body.append(parent);
            const root = createRoot(parent as unknown as HTMLElement);
            const commits: PortalShellSidebarWidthCommit[] = [];
            function Sidebar() {
                const [{ width, revision }, publish] = useState({
                    width: 384,
                    revision: 1,
                });
                return h(PortalSidebarResize, {
                    scope: 'synthetic:portal',
                    revision,
                    width,
                    label: 'Resize sidebar',
                    onPreview: () => undefined,
                    onCommit: (change) => {
                        commits.push(change);
                        publish({
                            revision: revision + 1,
                            width: change.width,
                        });
                    },
                });
            }
            try {
                await act(async () => root.render(h(Sidebar)));
                const findHandle = () =>
                    parent.querySelector('button[role="separator"]');
                let handle = findHandle();
                // The separator mounts after the vendor module loads.
                for (
                    let attempt = 0;
                    handle === null && attempt < 100;
                    attempt++
                ) {
                    await act(() => delay(10));
                    handle = findHandle();
                }
                assert.ok(
                    handle instanceof window.HTMLButtonElement,
                    'Portal sidebar resize separator did not mount'
                );
                handle.focus();
                assert.equal(window.document.activeElement, handle);
                for (const [key, width] of [
                    ['ArrowLeft', nextWidth],
                    ['ArrowRight', 384],
                ] as const) {
                    await act(async () => {
                        handle.dispatchEvent(
                            new window.KeyboardEvent('keydown', {
                                key,
                                bubbles: true,
                                cancelable: true,
                            })
                        );
                    });
                    assert.equal(
                        handle.getAttribute('aria-valuenow'),
                        String(width)
                    );
                    assert.equal(window.document.activeElement, handle);
                }
                assert.deepEqual(commits, [
                    {
                        scope: 'synthetic:portal',
                        revision: 1,
                        width: nextWidth,
                    },
                    { scope: 'synthetic:portal', revision: 2, width: 384 },
                ]);
            } finally {
                await act(async () => root.unmount());
                parent.remove();
            }
        }
    } finally {
        for (const [name, descriptor] of saved) {
            if (descriptor) Object.defineProperty(globalThis, name, descriptor);
            else Reflect.deleteProperty(globalThis, name);
        }
        await window.happyDOM.close();
    }
});
