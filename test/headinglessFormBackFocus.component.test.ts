import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Window } from 'happy-dom';
import { act, createElement as h, useSyncExternalStore } from 'react';
import { CompleteFormComposition } from '../src/react/CompleteFormComposition.js';
import { CompleteFormPageNavigation } from '../src/react/CompleteFormPageNavigation.js';
import { createNativeFormPages } from '../src/ui/nativeFormPages.js';

it('returns keyboard Back to the first eligible answer on a headingless leading page', async (test) => {
    const window = new Window({ url: 'https://form-pages.example.test/' });
    const { document } = window;
    const globals = {
        window,
        document,
        navigator: window.navigator,
        IS_REACT_ACT_ENVIRONMENT: true,
        fetch: () =>
            assert.fail('Form page presentation must not make requests.'),
    };
    const previous = Object.keys(globals).map(
        (key) =>
            [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const
    );
    for (const [key, value] of Object.entries(globals)) {
        Object.defineProperty(globalThis, key, {
            configurable: true,
            writable: true,
            value,
        });
    }
    const before = document.createElement('button');
    const host = document.createElement('div');
    document.body.append(before, host);
    before.focus();
    const { createRoot } = await import('react-dom/client');
    const root = createRoot(host as unknown as HTMLElement);
    let nextCalls = 0;
    let backCalls = 0;
    let terminalCalls = 0;
    let hostTakesFocus = false;
    const navigation = createNativeFormPages({
        owner: 'local-visitor',
        configuration: 'local-form',
        multiple: true,
        reviewItems: [],
        isCurrent: () => true,
        pages: [
            {
                title: null,
                description: null,
                fieldIds: ['leading'],
                hidden: false,
            },
            {
                title: 'Contact',
                description: null,
                fieldIds: ['contact'],
                hidden: false,
            },
        ],
        onNext({ advance }) {
            nextCalls++;
            advance();
        },
        onBack() {
            backCalls++;
            if (hostTakesFocus) before.focus();
        },
    });
    test.after(async () => {
        try {
            await act(async () => root.unmount());
        } finally {
            navigation.dispose();
            for (const [key, descriptor] of previous) {
                if (descriptor)
                    Object.defineProperty(globalThis, key, descriptor);
                else Reflect.deleteProperty(globalThis, key);
            }
            await window.happyDOM.close();
        }
    });
    const form = 'local-pages';
    function App() {
        const page = useSyncExternalStore(
            navigation.subscribe,
            navigation.getSnapshot
        );
        const id = page.pages[page.activePageIndex]!.fieldIds[0]!;
        const firstAnswer = h('input', {
            id,
            form,
            defaultValue: 'Saved answer',
        });
        return h(CompleteFormComposition, {
            formId: form,
            onSubmit: () => {
                if (page.isLastPage) terminalCalls++;
                else page.actions.next();
            },
            items: [
                {
                    kind: 'field',
                    key: id,
                    node: page.isFirstPage
                        ? h(
                              'div',
                              null,
                              h('input', { type: 'hidden', form }),
                              h('input', { type: 'button', form }),
                              h('input', { disabled: true, form }),
                              h('input', { readOnly: true, form }),
                              h('input', { tabIndex: -1, form }),
                              h('div', { hidden: true }, h('input', { form })),
                              firstAnswer,
                              h('textarea', { id: 'another-answer', form })
                          )
                        : firstAnswer,
                },
            ],
            slots: {
                pageNavigation: h(
                    'div',
                    null,
                    h(CompleteFormPageNavigation, page)
                ),
            },
            back: page.isFirstPage
                ? undefined
                : { label: 'Back', onClick: () => page.actions.back() },
            primary: page.isLastPage
                ? {
                      kind: 'terminal',
                      mode: 'save',
                      label: 'Save',
                      canSubmit: true,
                      saving: false,
                  }
                : { kind: 'next', label: 'Next' },
        });
    }
    const activate = async (label: string, detail = 0) => {
        const button = host.querySelector(`button[aria-label="${label}"]`);
        assert.ok(button instanceof window.HTMLButtonElement);
        button.focus();
        await act(async () =>
            button.dispatchEvent(
                new window.MouseEvent('click', {
                    bubbles: true,
                    cancelable: true,
                    detail,
                })
            )
        );
    };
    await act(async () => root.render(h(App)));
    assert.equal(document.activeElement, before);
    assert.equal(host.querySelector('h2'), null);

    await activate('Next');
    assert.equal(document.activeElement, host.querySelector('h2'));
    assert.equal(document.activeElement?.textContent, 'Contact');
    await activate('Back');
    const answer = host.querySelector('#leading');
    assert.ok(answer instanceof window.HTMLInputElement);
    assert.equal(document.activeElement?.id, answer.id);
    assert.equal(answer.value, 'Saved answer');
    assert.equal(answer.hasAttribute('tabindex'), false);
    assert.equal(host.querySelector('h2'), null);
    assert.deepEqual([nextCalls, backCalls, terminalCalls], [1, 1, 0]);

    await activate('Next');
    await activate('Back', 1);
    assert.equal(document.activeElement, document.body);
    await activate('Next');
    hostTakesFocus = true;
    await activate('Back');
    assert.equal(document.activeElement, before);
    assert.deepEqual([nextCalls, backCalls, terminalCalls], [3, 3, 0]);
});
