import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Window } from 'happy-dom';
import { act, createElement as h } from 'react';
import {
    publishDeferredSelectChoice,
    type PendingSelectChoice,
} from '../src/ui/index.js';

const seoul = '\uC11C\uC6B8';
const decomposedSeoul = seoul.normalize('NFD');
const busan = '\uBD80\uC0B0';
const spellings = [
    [decomposedSeoul, seoul],
    [seoul, decomposedSeoul],
] as const;

it('reuses the configured Single Select name in either canonical spelling', () => {
    for (const [stored, input] of spellings) {
        const names: string[] = [];
        const metadata: PendingSelectChoice[] = [];
        const result = publishDeferredSelectChoice({
            input,
            choices: [{ name: stored }],
            selectedNames: [],
            multiple: false,
            isCurrent: () => true,
            publishMetadata: (choice) => {
                metadata.push(choice);
            },
            selectName: (name) => {
                names.push(name);
            },
        });
        assert.deepEqual(names, [stored]);
        assert.deepEqual(metadata, []);
        assert.deepEqual(result, {
            status: 'selected',
            name: stored,
            metadataPublished: false,
        });
    }
});

it('keeps one existing Form option for an equivalent name with Add enabled', async () => {
    const window = new Window();
    const globals = [
        'window',
        'document',
        'navigator',
        'HTMLElement',
        'HTMLInputElement',
        'Node',
        'Event',
        'MouseEvent',
        'KeyboardEvent',
        'IS_REACT_ACT_ENVIRONMENT',
    ] as const;
    const originals = globals.map((key) =>
        Object.getOwnPropertyDescriptor(globalThis, key)
    );
    for (const key of globals) {
        Object.defineProperty(globalThis, key, {
            configurable: true,
            writable: true,
            value:
                key === 'IS_REACT_ACT_ENVIRONMENT'
                    ? true
                    : window[key as keyof Window],
        });
    }

    try {
        const { SingleSelectField } = await import('../src/react/index.js');
        const { createRoot } = await import('react-dom/client');

        const searches: Array<{
            stored: string;
            search: string;
            related?: string;
        }> = [
            ...spellings.map(([stored, search]) => ({ stored, search })),
            { stored: seoul, search: busan },
            {
                stored: seoul,
                search: decomposedSeoul,
                related: (seoul + '\uC2DC').normalize('NFD'),
            },
        ];
        for (const { stored, search, related } of searches) {
            const form = window.document.createElement('form');
            window.document.body.append(form);
            let submits = 0;
            form.addEventListener('submit', (event) => {
                submits++;
                event.preventDefault();
            });
            const root = createRoot(form as unknown as HTMLElement);
            const choices = [{ id: 'seoul', name: stored }];
            if (related != null)
                choices.push({ id: 'seoul-city', name: related });
            const calls: Array<[string, string | null]> = [];
            try {
                await act(async () =>
                    root.render(
                        h(SingleSelectField, {
                            choices,
                            availableChoices: choices,
                            value: null,
                            owner: { token: 'form', isCurrent: () => true },
                            presentation: 'dropdown',
                            editableDropdownLayout: 'native-form',
                            allowAddingNewOptions: true,
                            onValueChange: (name) => {
                                calls.push(['select', name]);
                            },
                            publishMetadata: (choice) => {
                                calls.push(['metadata', choice.name]);
                            },
                        })
                    )
                );
                const input = form.querySelector('input');
                assert.ok(input);
                await act(async () => {
                    input.focus();
                    Object.getOwnPropertyDescriptor(
                        window.HTMLInputElement.prototype,
                        'value'
                    )?.set?.call(input, search);
                    input.dispatchEvent(
                        new window.Event('input', { bubbles: true })
                    );
                });
                assert.equal(input.value, search);
                const creating = search === busan;
                const options = [...form.querySelectorAll('[role="option"]')];
                const expectedOptions = creating
                    ? ['Add new option "' + busan + '"']
                    : [stored];
                if (related != null) expectedOptions.push(related);
                assert.deepEqual(
                    options.map((option) => option.textContent),
                    expectedOptions
                );
                assert.deepEqual(calls, []);
                await act(async () => {
                    input.dispatchEvent(
                        new window.KeyboardEvent('keydown', {
                            key: 'Enter',
                            code: 'Enter',
                            bubbles: true,
                            cancelable: true,
                        })
                    );
                });
                assert.deepEqual(
                    calls,
                    creating
                        ? [
                              ['metadata', busan],
                              ['select', busan],
                          ]
                        : [['select', stored]]
                );
                assert.equal(submits, 0);
            } finally {
                await act(async () => root.unmount());
                form.remove();
            }
        }
    } finally {
        for (const [index, key] of globals.entries()) {
            const original = originals[index];
            if (original) Object.defineProperty(globalThis, key, original);
            else Reflect.deleteProperty(globalThis, key);
        }
        await window.happyDOM.close();
    }
});
