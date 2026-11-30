import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Window } from 'happy-dom';
import { act, createElement as h } from 'react';
import type { Root } from 'react-dom/client';
import { SignatureField } from '../src/react/SignatureField.js';

it('measures and draws a typed signature using the live preview direction', async () => {
    const window = new Window();
    const globals = {
        window,
        document: window.document,
        navigator: window.navigator,
        HTMLElement: window.HTMLElement,
        File: window.File,
        IS_REACT_ACT_ENVIRONMENT: true,
    };
    const originals = Object.keys(globals).map(
        (key) =>
            [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
    );
    let root: Root | undefined;
    try {
        for (const [key, value] of Object.entries(globals))
            Object.defineProperty(globalThis, key, {
                configurable: true,
                writable: true,
                value,
            });

        const rasterCalls: [string, string][] = [];
        const context = {
            direction: 'inherit',
            fillRect() {},
            measureText() {
                rasterCalls.push(['measure', this.direction]);
                return {
                    actualBoundingBoxLeft: 40,
                    actualBoundingBoxRight: 40,
                };
            },
            fillText() {
                rasterCalls.push(['draw', this.direction]);
            },
        };
        window.HTMLCanvasElement.prototype.getContext = (() =>
            context) as unknown as typeof window.HTMLCanvasElement.prototype.getContext;
        window.HTMLCanvasElement.prototype.toDataURL = () =>
            'data:image/png;base64,cG5n';

        const host = window.document.createElement('div');
        host.dir = 'ltr';
        window.document.body.append(host);
        const { createRoot } = await import('react-dom/client');
        root = createRoot(host as unknown as HTMLElement);
        const attachment = {
            id: null,
            url: 'data:text/plain,fixture',
            filename: 'signature.png',
            type: 'image/png',
        };
        let stores = 0;
        let appends = 0;
        let recoveries = 0;
        await act(async () =>
            root?.render(
                h(SignatureField, {
                    id: 'signature',
                    ownerIdentity: 'synthetic',
                    value: [],
                    config: {
                        allowDrawnSignature: false,
                        allowTypedSignature: true,
                    },
                    storage: {
                        async store() {
                            stores++;
                            return {
                                attachment,
                                release: async () => 'released',
                            };
                        },
                    },
                    appendCurrent() {
                        appends++;
                        return 'appended';
                    },
                    onRecovery() {
                        recoveries++;
                    },
                })
            )
        );

        const input = host.querySelector('input');
        const sign = [...host.querySelectorAll('button')].find(
            (button) => button.textContent === 'Sign'
        );
        assert.ok(input && sign);
        const type = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            'value'
        )?.set;
        assert.ok(type);
        await act(async () => {
            type.call(input, 'נועה Adler');
            input.dispatchEvent(new window.Event('input', { bubbles: true }));
        });
        const preview = host.querySelector('.mx-sdk-signature-type-preview');
        assert.ok(preview instanceof window.HTMLDivElement);
        preview.style.direction = 'rtl';
        assert.equal(window.getComputedStyle(preview).direction, 'rtl');
        await act(async () => sign.click());

        assert.deepEqual(rasterCalls, [
            ['measure', 'rtl'],
            ['draw', 'rtl'],
        ]);
        assert.deepEqual([stores, appends, recoveries], [1, 1, 0]);
    } finally {
        try {
            await act(async () => root?.unmount());
        } finally {
            try {
                await window.happyDOM.close();
            } finally {
                for (const [key, descriptor] of originals) {
                    if (descriptor)
                        Object.defineProperty(globalThis, key, descriptor);
                    else Reflect.deleteProperty(globalThis, key);
                }
            }
        }
    }
});
