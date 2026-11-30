import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import type { Window } from 'happy-dom';
import {
    act,
    createElement as h,
    createRef,
    useState,
    type FormEvent,
} from 'react';
import { flushSync } from 'react-dom';
import {
    CompleteRichTextEditor,
    type CompleteRichTextEditorProps,
} from '../src/react/CompleteRichTextEditor.js';
import type { NativeRichTextEditorHandle } from '../src/react/NativeRichTextEditor.js';
import {
    completeRichTextFixture,
    ControlledCompleteEditor,
} from './completeRichTextTestHarness.js';
import prosemirrorState = require('prosemirror-state');

const { AllSelection, NodeSelection } = prosemirrorState;

function deferNativeSelectionChanges(t: TestContext, document: Document) {
    const descriptor = Object.getOwnPropertyDescriptor(
        document,
        'dispatchEvent'
    );
    const dispatch = document.dispatchEvent;
    const events: Event[] = [];
    let holding = true;
    const restore = () => {
        holding = false;
        events.length = 0;
        if (descriptor)
            Object.defineProperty(document, 'dispatchEvent', descriptor);
        else Reflect.deleteProperty(document, 'dispatchEvent');
    };
    Object.defineProperty(document, 'dispatchEvent', {
        configurable: true,
        writable: true,
        value: (event: Event) => {
            if (holding && event.type === 'selectionchange') {
                events.push(event);
                return true;
            }
            return dispatch.call(document, event);
        },
    });
    t.after(restore);
    return {
        pending: () => events.length,
        release() {
            holding = false;
            for (const event of events.splice(0))
                dispatch.call(document, event);
        },
        restore,
    };
}

const richTextShortcut = (
    window: Window,
    key = 'b',
    keyCode = 66,
    isComposing = false
) => {
    const mac = /Mac|iP(hone|[oa]d)/.test(window.navigator.platform);
    return new window.KeyboardEvent('keydown', {
        key,
        code: key === 'b' ? 'KeyB' : 'F8',
        keyCode,
        bubbles: true,
        cancelable: true,
        ctrlKey: !mac,
        metaKey: mac,
        isComposing,
    });
};

for (const readOnly of [false, true]) {
    it(`renders real formatted Markdown and stored checkboxes in ${readOnly ? 'read-only' : 'editable'} mode`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                readOnly,
                initial: '**Bold** and _emphasis_\n\n[x] Complete\n[ ] Pending',
            })
        );
        const { view } = await f.editor(ref);
        assert.equal(view.editable, !readOnly);
        assert.equal(
            view.dom.getAttribute('contenteditable'),
            String(!readOnly)
        );
        assert.equal(view.dom.querySelector('strong')?.textContent, 'Bold');
        assert.equal(view.dom.querySelector('em')?.textContent, 'emphasis');
        const checkboxes = view.dom.querySelectorAll<HTMLInputElement>(
            'input[type="checkbox"]'
        );
        assert.equal(checkboxes.length, 2);
        assert.equal(checkboxes[0]?.checked, true);
        assert.equal(checkboxes[1]?.checked, false);
        assert.deepEqual(writes, []);
        if (readOnly) {
            const before = view.state.doc.toJSON();
            await f.paste(view, { 'text/plain': '# A refused edit' });
            assert.deepEqual(view.state.doc.toJSON(), before);
            assert.deepEqual(writes, []);
        }
    });
}

it('keeps the actual empty editor and native caret through canonical controlled edits', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            placeholder: 'Write details',
        })
    );
    const editor = await f.editor(ref);
    const { view } = editor;
    const input = view.dom;
    assert.equal(
        input
            .querySelector('[data-empty-text]')
            ?.getAttribute('data-empty-text'),
        'Write details'
    );
    await act(async () => {
        view.dispatch(view.state.tr.insertText('Alpha Beta', 1));
    });
    assert.deepEqual(writes, ['Alpha Beta']);
    await f.select(view, 3);
    await act(async () => {
        view.dispatch(view.state.tr.insertText('Z'));
    });
    assert.deepEqual(writes, ['Alpha Beta', 'AlZpha Beta']);
    assert.equal(view.state.doc.textContent, 'AlZpha Beta');
    assert.equal(view.state.selection.head, 4);
    assert.equal(ref.current, editor);
    assert.equal(f.container.querySelector('[role="textbox"]'), input);
});

it('routes real DOM Mod-b and Mod-B through the replacement owner to formatting and canonical writes', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    let replaceOwner: (() => void) | undefined;
    function OwnedEditor() {
        const [state, setState] = useState({
            value: 'Previous owner',
            identity: 'record-one',
        });
        replaceOwner = () =>
            setState({ value: 'Alpha word', identity: 'record-two' });
        return h(CompleteRichTextEditor, {
            ref,
            value: state.value,
            identity: state.identity,
            id: 'rich-editor-renamed',
            ariaInvalid: true,
            onValueChange: (value) => {
                writes.push(value);
                setState((previous) => ({ ...previous, value }));
            },
        });
    }
    await f.render(h(OwnedEditor));
    const previous = (await f.editor(ref)).view;
    const replace = replaceOwner;
    assert(replace);
    await act(async () => replace());
    const editor = await f.editor(ref);
    const { view } = editor;
    assert.notEqual(view, previous);
    assert.equal(previous.isDestroyed, true);
    assert.equal(view.dom.getAttribute('id'), 'rich-editor-renamed');
    assert.deepEqual(writes, []);

    // Match prosemirror-keymap's actual Mod normalization; the fixture does not
    // choose a platform or invoke the editor's formatting command directly.
    const mac = /Mac|iP(hone|[oa]d)/.test(f.window.navigator.platform);
    const press = async (key: 'b' | 'B') => {
        const keyboard = {
            key,
            code: 'KeyB',
            keyCode: 66,
            bubbles: true,
            cancelable: true,
            ctrlKey: !mac,
            metaKey: mac,
            altKey: false,
            shiftKey: false,
        };
        const down = new f.window.KeyboardEvent('keydown', keyboard);
        await act(async () => {
            view.dom.dispatchEvent(down as unknown as Event);
            view.dom.dispatchEvent(
                new f.window.KeyboardEvent(
                    'keyup',
                    keyboard
                ) as unknown as Event
            );
        });
        assert.equal(
            down.defaultPrevented,
            true,
            `${key}: Mod-b was not handled`
        );
    };
    const expectedWrites: string[] = [];
    for (const key of ['b', 'B'] as const) {
        await f.select(view, 1, 6);
        assert.equal(f.window.getSelection()?.toString(), 'Alpha');
        assert.equal(view.state.selection.from, 1);
        assert.equal(view.state.selection.to, 6);
        assert.equal(view.state.doc.textBetween(1, 6), 'Alpha');
        assert.equal(view.hasFocus(), true);
        assert.equal(view.composing, false);
        await press(key);
        expectedWrites.push('**Alpha** word');
        assert.equal(view.dom.querySelector('strong')?.textContent, 'Alpha');
        assert.deepEqual(writes, expectedWrites);
        assert.equal(ref.current, editor);
        assert.equal(editor.view, view);
        assert.equal(view.state.selection.from, 1);
        assert.equal(view.state.selection.to, 6);

        await press(key);
        expectedWrites.push('Alpha word');
        assert.equal(view.dom.querySelector('strong'), null);
        assert.deepEqual(writes, expectedWrites);
        assert.equal(ref.current, editor);
        assert.equal(editor.view, view);
    }
});

it('models native end movement before and after the real delayed focus reconciliation', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '**Bold** and _italic_\n\n[ ] task',
        })
    );
    const editor = await f.editor(ref);
    const { view } = editor;
    const selection = f.document.getSelection();
    assert(selection);
    assert.equal(view.state.doc.lastChild?.isTextblock, true);
    const docEnd = view.state.doc.content.size - 1;
    const start = view.domAtPos(1);
    const end = view.domAtPos(docEnd);
    const initialDocument = view.state.doc.toJSON();
    const dispatchDescriptor = Object.getOwnPropertyDescriptor(
        f.document,
        'dispatchEvent'
    );
    const dispatchEvent = f.document.dispatchEvent;
    const deferredSelectionChanges: Event[] = [];
    let holdSelectionChanges = false;
    let intercepted = false;
    let timersEnabled = false;
    let focusListenerInstalled = false;
    let nativeFocusEvents = 0;
    const observeFocus = (event: Event) => {
        if (event.target === view.dom) nativeFocusEvents++;
    };
    const cleanup = () => {
        holdSelectionChanges = false;
        deferredSelectionChanges.length = 0;
        try {
            if (intercepted) {
                if (dispatchDescriptor)
                    Object.defineProperty(
                        f.document,
                        'dispatchEvent',
                        dispatchDescriptor
                    );
                else Reflect.deleteProperty(f.document, 'dispatchEvent');
                intercepted = false;
            }
        } finally {
            try {
                if (focusListenerInstalled) {
                    view.dom.removeEventListener('focus', observeFocus);
                    focusListenerInstalled = false;
                }
            } finally {
                if (timersEnabled) {
                    t.mock.timers.reset();
                    timersEnabled = false;
                }
            }
        }
    };
    // Register before intercepting anything. The fixture already owns restoration
    // of its window/global descriptors; finally below releases our changes first.
    t.after(cleanup);
    const nativePosition = () => {
        assert(selection.anchorNode);
        return view.posAtDOM(selection.anchorNode, selection.anchorOffset);
    };
    const releaseSelectionChanges = () => {
        holdSelectionChanges = false;
        for (const event of deferredSelectionChanges.splice(0))
            dispatchEvent.call(f.document, event);
    };
    try {
        // Seed the observed browser baseline without an editor transaction.
        selection.collapse(start.node, start.offset);
        assert.equal(nativePosition(), 1);
        assert.equal(view.state.selection.from, 1);
        assert.equal(view.hasFocus(), false);
        t.mock.timers.enable({ apis: ['setTimeout'] });
        timersEnabled = true;
        view.dom.addEventListener('focus', observeFocus);
        focusListenerInstalled = true;
        await act(async () => {
            // HTMLElement.focus is the actual DOM entry used by locator.focus;
            // EditorView.focus would reconcile the DOM selection itself.
            view.dom.focus();
        });
        assert.equal(nativeFocusEvents, 1);
        assert.equal(f.document.activeElement, view.dom);
        assert.equal(view.hasFocus(), true);

        // HappyDOM emits selectionchange synchronously. Delay that notification
        // only, modeling the browser event ordering under investigation. The PM
        // observer, focus handler, selectionToDOM and editor remain unmodified.
        Object.defineProperty(f.document, 'dispatchEvent', {
            configurable: true,
            writable: true,
            value: (event: Event) => {
                if (holdSelectionChanges && event.type === 'selectionchange') {
                    deferredSelectionChanges.push(event);
                    return true;
                }
                return dispatchEvent.call(f.document, event);
            },
        });
        intercepted = true;
        holdSelectionChanges = true;
        await act(async () => selection.collapse(end.node, end.offset));
        assert(deferredSelectionChanges.length > 0);
        assert.equal(nativePosition(), docEnd);
        assert.equal(view.state.selection.from, 1);
        // prosemirror-view 1.33.1 handlers.focus schedules this exact 20ms
        // reconciliation; neither the callback nor its selection policy is mocked.
        await act(async () => t.mock.timers.tick(19));
        assert.equal(nativePosition(), docEnd);
        assert.equal(view.state.selection.from, 1);
        await act(async () => t.mock.timers.tick(1));
        assert.equal(
            nativePosition(),
            1,
            'The actual PM 20ms focus callback must reproduce the early native move being restored'
        );
        assert.equal(view.state.selection.from, 1);
        assert.deepEqual(writes, []);
        await act(async () => releaseSelectionChanges());

        // One end move after the actual reconciliation may now be admitted by
        // the real selectionchange listener, with no synthetic PM command.
        holdSelectionChanges = true;
        await act(async () => selection.collapse(end.node, end.offset));
        assert.equal(nativePosition(), docEnd);
        assert.equal(view.state.selection.from, 1);
        await act(async () => releaseSelectionChanges());
        assert.equal(nativePosition(), docEnd);
        assert.equal(view.state.selection.from, docEnd);
        assert.equal(view.state.selection.to, docEnd);
        await act(async () => t.mock.timers.tick(20));
        assert.equal(nativePosition(), docEnd);
        assert.equal(view.state.selection.from, docEnd);
        assert.equal(view.state.selection.to, docEnd);
        assert.equal(ref.current, editor);
        assert.equal(editor.view, view);
        assert.deepEqual(view.state.doc.toJSON(), initialDocument);
        assert.deepEqual(writes, []);
    } finally {
        cleanup();
    }
});

for (const reverse of [false, true]) {
    it(`formats the current native ${reverse ? 'reverse' : 'forward'} range before a coalesced selectionchange arrives`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const adjacentRef = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        const adjacentWrites: string[] = [];
        await f.render(
            h(
                'section',
                null,
                h(ControlledCompleteEditor, {
                    editorRef: ref,
                    writes,
                    initial: 'Original details\n\n[x] Complete\n[ ] Pending',
                }),
                h(ControlledCompleteEditor, {
                    editorRef: adjacentRef,
                    writes: adjacentWrites,
                    initial: 'Adjacent native document',
                })
            )
        );
        const editor = await f.editor(ref);
        const { view } = editor;
        const adjacent = await f.editor(adjacentRef);
        const adjacentDocument = adjacent.view.state.doc.toJSON();
        t.mock.timers.enable({ apis: ['setTimeout'] });
        try {
            await f.select(view, reverse ? 4 : 1, reverse ? 1 : 4);
            await act(async () => t.mock.timers.tick(20));
        } finally {
            t.mock.timers.reset();
        }
        assert.equal(f.document.getSelection()?.toString(), 'Ori');
        assert.equal(view.state.selection.from, 1);
        assert.equal(view.state.selection.to, 4);
        const initialDocument = view.state.doc.toJSON();
        const pending = deferNativeSelectionChanges(t, f.document);
        try {
            const selection = f.document.getSelection();
            assert(selection);
            const anchor = view.domAtPos(reverse ? 9 : 1);
            const head = view.domAtPos(reverse ? 1 : 9);
            await act(async () =>
                selection.setBaseAndExtent(
                    anchor.node,
                    anchor.offset,
                    head.node,
                    head.offset
                )
            );
            assert(pending.pending() > 0);
            assert.equal(selection.toString(), 'Original');
            assert.equal(view.state.selection.to, 4);
            assert.deepEqual(view.state.doc.toJSON(), initialDocument);
            assert.deepEqual(writes, []);
            const down = richTextShortcut(f.window);
            await act(async () =>
                view.dom.dispatchEvent(down as unknown as Event)
            );
            assert.equal(down.defaultPrevented, true);
            assert.equal(
                view.dom.querySelector('strong')?.textContent,
                'Original'
            );
            assert.equal(view.state.selection.anchor, reverse ? 9 : 1);
            assert.equal(view.state.selection.head, reverse ? 1 : 9);
            assert.deepEqual(writes, [
                '**Original** details\n\n[x] Complete\n[ ] Pending\n\n\n',
            ]);
            const checkboxes = view.dom.querySelectorAll<HTMLInputElement>(
                'input[type="checkbox"]'
            );
            assert.equal(checkboxes[0]?.checked, true);
            assert.equal(checkboxes[1]?.checked, false);
            assert.equal(
                view.state.doc.firstChild?.textContent,
                'Original details'
            );
            assert.deepEqual(
                adjacent.view.state.doc.toJSON(),
                adjacentDocument
            );
            assert.deepEqual(adjacentWrites, []);
            assert.equal(ref.current, editor);
            assert.equal(editor.view, view);
            await act(async () => pending.release());
            assert.equal(writes.length, 1);
        } finally {
            pending.restore();
        }
    });
}

it('retains stored marks when the native cursor already matches the model', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    // Own mount-time Prism metadata before taking a state-identity baseline.
    t.mock.timers.enable({ apis: ['setTimeout'] });
    t.after(() => t.mock.timers.reset());
    try {
        await f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                initial: 'Original',
            })
        );
        const { view } = await f.editor(ref);
        await f.select(view, 4);
        await act(async () => t.mock.timers.tick(20));
        const strong = view.state.schema.marks.strong;
        assert(strong);
        await act(async () =>
            view.dispatch(view.state.tr.addStoredMark(strong.create()))
        );
        const state = view.state;
        await act(async () => {
            view.dom.dispatchEvent(
                richTextShortcut(f.window, 'F8', 119) as unknown as Event
            );
        });
        assert.equal(view.state, state);
        assert.equal(view.state.storedMarks, state.storedMarks);
        assert.deepEqual(writes, []);
    } finally {
        t.mock.timers.reset();
    }
});

for (const collapsed of [false, true]) {
    it(`imports only the pending native ${collapsed ? 'cursor' : 'text range'} without a document write`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                initial: 'Original details',
            })
        );
        const editor = await f.editor(ref);
        const { view } = editor;
        t.mock.timers.enable({ apis: ['setTimeout'] });
        try {
            await f.select(view, 1, 4);
            await act(async () => t.mock.timers.tick(20));
        } finally {
            t.mock.timers.reset();
        }
        const document = view.state.doc;
        const held = deferNativeSelectionChanges(t, f.document);
        try {
            const selection = f.document.getSelection();
            assert(selection);
            const anchor = view.domAtPos(collapsed ? 9 : 1);
            const head = view.domAtPos(9);
            await act(async () =>
                selection.setBaseAndExtent(
                    anchor.node,
                    anchor.offset,
                    head.node,
                    head.offset
                )
            );
            assert(held.pending() > 0);
            assert.equal(view.state.selection.to, 4);
            await act(async () =>
                view.dom.dispatchEvent(
                    richTextShortcut(f.window, 'F8', 119) as unknown as Event
                )
            );
            assert.equal(view.state.selection.from, collapsed ? 9 : 1);
            assert.equal(view.state.selection.to, 9);
            assert.equal(view.state.doc, document);
            assert.deepEqual(writes, []);
            assert.equal(ref.current, editor);
            assert.equal(editor.view, view);
        } finally {
            held.restore();
        }
    });
}

for (const transition of ['readonly', 'owner'] as const) {
    it(`does not continue the shortcut when selection publication replaces its ${transition}`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        let replaceOwner: (() => void) | undefined;
        function OwnedEditor() {
            const [owner, setOwner] = useState(1);
            replaceOwner = () => setOwner(2);
            return h(CompleteRichTextEditor, {
                ref,
                identity: String(owner),
                value: owner === 1 ? 'Original details' : 'Successor document',
                onValueChange: (value) => writes.push(value),
            });
        }
        await f.render(h(OwnedEditor));
        const editor = await f.editor(ref);
        const { view } = editor;
        t.mock.timers.enable({ apis: ['setTimeout'] });
        try {
            await f.select(view, 1, 4);
            await act(async () => t.mock.timers.tick(20));
        } finally {
            t.mock.timers.reset();
        }
        const publish = view.props.dispatchTransaction;
        const replace = replaceOwner;
        assert(publish);
        assert(replace);
        // Install a real public view callback that changes policy/owner only
        // after the original dispatcher has published the selection transaction.
        view.setProps({
            dispatchTransaction(transaction) {
                publish.call(view, transaction);
                if (transaction.selectionSet && !transaction.docChanged) {
                    if (transition === 'owner') flushSync(replace);
                    else view.setProps({ editable: () => false });
                }
            },
        });
        const held = deferNativeSelectionChanges(t, f.document);
        try {
            const selection = f.document.getSelection();
            assert(selection);
            const anchor = view.domAtPos(1);
            const head = view.domAtPos(9);
            await act(async () =>
                selection.setBaseAndExtent(
                    anchor.node,
                    anchor.offset,
                    head.node,
                    head.offset
                )
            );
            const down = richTextShortcut(f.window);
            await act(async () =>
                view.dom.dispatchEvent(down as unknown as Event)
            );
            assert.equal(down.defaultPrevented, true);
            assert.deepEqual(writes, []);
            if (transition === 'owner') {
                const successor = await f.editor(ref);
                assert.notEqual(successor, editor);
                assert.equal(view.isDestroyed, true);
                assert.equal(
                    successor.view.state.doc.textContent,
                    'Successor document'
                );
                assert.equal(successor.view.dom.querySelector('strong'), null);
            } else {
                assert.equal(ref.current, editor);
                assert.equal(view.editable, false);
                assert.equal(view.state.doc.textContent, 'Original details');
                assert.equal(view.dom.querySelector('strong'), null);
            }
        } finally {
            held.restore();
        }
    });
}

for (const blocked of [
    '229',
    'composing-event',
    'composition',
    'readonly',
    'unfocused',
    'all',
    'node',
    'outside',
    'retired',
] as const) {
    it(`does not replace an unsupported native selection during ${blocked}`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                initial: 'Original details',
            })
        );
        const { view } = await f.editor(ref);
        t.mock.timers.enable({ apis: ['setTimeout'] });
        try {
            await f.select(view, 1, 4);
            await act(async () => t.mock.timers.tick(20));
        } finally {
            t.mock.timers.reset();
        }
        if (blocked === 'readonly') {
            await f.render(
                h(ControlledCompleteEditor, {
                    editorRef: ref,
                    writes,
                    initial: 'Original details',
                    readOnly: true,
                })
            );
        }
        if (blocked === 'all' || blocked === 'node') {
            await act(async () =>
                view.dispatch(
                    view.state.tr.setSelection(
                        blocked === 'all'
                            ? new AllSelection(view.state.doc)
                            : NodeSelection.create(view.state.doc, 0)
                    )
                )
            );
        }
        if (blocked === 'composition') {
            await act(async () =>
                view.dom.dispatchEvent(
                    new f.window.CompositionEvent('compositionstart', {
                        bubbles: true,
                    }) as unknown as Event
                )
            );
        }
        const held = deferNativeSelectionChanges(t, f.document);
        try {
            const selection = f.document.getSelection();
            assert(selection);
            const anchor = view.domAtPos(1);
            const head = view.domAtPos(9);
            const outside = f.document.createTextNode('Outside text');
            f.document.body.append(outside);
            await act(async () =>
                selection.setBaseAndExtent(
                    blocked === 'outside' ? outside : anchor.node,
                    0,
                    blocked === 'outside' ? outside : head.node,
                    blocked === 'outside' ? 8 : head.offset
                )
            );
            if (blocked === 'unfocused') {
                const button = f.document.createElement('button');
                f.document.body.append(button);
                button.focus();
            }
            if (blocked === 'retired') {
                await f.render(
                    h(ControlledCompleteEditor, {
                        editorRef: ref,
                        writes,
                        initial: 'Original details',
                        identity: 'successor',
                    })
                );
                assert.equal(view.isDestroyed, true);
                assert.notEqual(ref.current?.view, view);
            }
            const state = view.state;
            const dispatch = view.props.dispatchTransaction;
            const transactions: {
                documentChanged: boolean;
                selectionSet: boolean;
                anchor: number;
                head: number;
            }[] = [];
            assert(dispatch);
            if (!view.isDestroyed) {
                view.setProps({
                    dispatchTransaction(transaction) {
                        transactions.push({
                            documentChanged: transaction.docChanged,
                            selectionSet: transaction.selectionSet,
                            anchor: transaction.selection.anchor,
                            head: transaction.selection.head,
                        });
                        dispatch.call(view, transaction);
                    },
                });
            }
            await act(async () => {
                view.dom.dispatchEvent(
                    richTextShortcut(
                        f.window,
                        'F8',
                        blocked === '229' ? 229 : 119,
                        blocked === 'composing-event'
                    ) as unknown as Event
                );
            });
            // The engine may publish decoration/focus metadata. Refusing an
            // unsupported native range must retain its actual selection,
            // document and stored marks, without a canonical write.
            assert.equal(view.state.doc, state.doc);
            assert.equal(view.state.selection.eq(state.selection), true);
            assert.deepEqual(view.state.storedMarks, state.storedMarks);
            if (view.state !== state)
                t.diagnostic(
                    `${blocked}: engine state replacement ${JSON.stringify(transactions)}`
                );
            assert.equal(
                transactions.some(
                    (transaction) =>
                        transaction.documentChanged ||
                        (transaction.selectionSet &&
                            (transaction.anchor !== state.selection.anchor ||
                                transaction.head !== state.selection.head))
                ),
                false,
                JSON.stringify(transactions)
            );
            assert.deepEqual(writes, []);
        } finally {
            held.restore();
            if (view.composing && !view.isDestroyed) {
                await act(async () =>
                    view.dom.dispatchEvent(
                        new f.window.CompositionEvent('compositionend', {
                            bubbles: true,
                        }) as unknown as Event
                    )
                );
            }
        }
    });
}

it('serializes a real checkbox transaction to the canonical stored checkbox syntax', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '[ ] Todo',
        })
    );
    const { view } = await f.editor(ref);
    let itemPosition: number | undefined;
    view.state.doc.descendants((node, position) => {
        if (node.type.name === 'checkbox_item') itemPosition = position;
    });
    assert(itemPosition !== undefined);
    const checkboxPosition = itemPosition;
    await act(async () => {
        view.dispatch(
            view.state.tr.setNodeMarkup(checkboxPosition, undefined, {
                checked: true,
            })
        );
    });
    // The native trailing paragraph is part of the stored snapshot.
    assert.deepEqual(writes, ['[x] Todo\n\n\n']);
    assert.equal(
        view.dom.querySelector<HTMLInputElement>('input[type="checkbox"]')
            ?.checked,
        true
    );
    assert.equal(f.container.querySelectorAll('[role="textbox"]').length, 1);
});

it('updates and removes accessible metadata repeatedly without resetting the document or caret', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const onValueChange = (value: string) => writes.push(value);
    const render = (metadata: Partial<CompleteRichTextEditorProps> = {}) =>
        f.render(
            h(
                'section',
                null,
                h('label', { id: 'notes-label', htmlFor: 'notes' }, 'Notes'),
                h('p', { id: 'notes-help' }, 'Describe the request.'),
                h('p', { id: 'notes-error' }, 'Add more detail.'),
                h(CompleteRichTextEditor, {
                    ref,
                    value: 'Alpha Beta',
                    onValueChange,
                    ...metadata,
                })
            )
        );
    await render({
        id: 'notes',
        ariaLabelledBy: 'notes-label',
        ariaDescribedBy: 'notes-help',
        ariaInvalid: false,
    });
    const editor = await f.editor(ref);
    const { view } = editor;
    const input = view.dom;
    await f.select(view, 3, 6);
    for (const metadata of [
        {
            id: 'revised-notes',
            ariaLabelledBy: 'notes-label',
            ariaDescribedBy: 'notes-error notes-help',
            ariaInvalid: true,
        },
        {},
        {
            id: 'notes',
            ariaLabelledBy: 'notes-label',
            ariaDescribedBy: 'notes-help',
            ariaInvalid: false,
            value: 'Alpha Beta\n\n',
        },
    ]) {
        await render(metadata);
        assert.equal(ref.current, editor);
        assert.equal(editor.view, view);
        assert.equal(view.dom, input);
        assert.equal(view.state.doc.textContent, 'Alpha Beta');
        assert.equal(view.state.selection.from, 3);
        assert.equal(view.state.selection.to, 6);
        assert.equal(input.getAttribute('id'), metadata.id ?? null);
        assert.equal(
            input.getAttribute('aria-labelledby'),
            metadata.ariaLabelledBy ?? null
        );
        assert.equal(
            input.getAttribute('aria-describedby'),
            metadata.ariaDescribedBy ?? null
        );
        assert.equal(
            input.getAttribute('aria-invalid'),
            metadata.ariaInvalid == null ? null : String(metadata.ariaInvalid)
        );
        assert.deepEqual(writes, []);
    }
    await act(async () => view.dispatch(view.state.tr.insertText('Z')));
    assert.deepEqual(writes, ['AlZ Beta']);
    assert.equal(view.state.selection.head, 4);
    assert.equal(ref.current, editor);
});

it('retires actual views on semantic value and identity changes without admitting late writes', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const render = (value: string, identity = 'record-A') =>
        f.render(
            h(CompleteRichTextEditor, {
                ref,
                identity,
                value,
                onValueChange: (stored) => writes.push(stored),
                id: 'record-notes',
            })
        );
    await render('Original');
    const first = (await f.editor(ref)).view;
    const lateFirstEdit = first.state.tr.insertText('Late original', 1);
    await render('Replacement');
    const second = (await f.editor(ref)).view;
    assert.notEqual(second, first);
    assert.equal(first.isDestroyed, true);
    assert.equal(first.dom.isConnected, false);
    assert.equal(second.dom.getAttribute('id'), 'record-notes');
    const lateSecondEdit = second.state.tr.insertText('Late replacement', 1);
    await render('Original');
    const third = (await f.editor(ref)).view;
    assert.notEqual(third, first);
    assert.notEqual(third, second);
    assert.equal(second.isDestroyed, true);
    await act(async () => {
        first.dispatch(lateFirstEdit);
        second.dispatch(lateSecondEdit);
    });
    assert.equal(third.state.doc.textContent, 'Original');
    assert.deepEqual(writes, []);
    const lateThirdEdit = third.state.tr.insertText('Wrong record', 1);
    await render('Original', 'record-B');
    const current = (await f.editor(ref)).view;
    assert.notEqual(current, third);
    assert.equal(third.isDestroyed, true);
    await act(async () => third.dispatch(lateThirdEdit));
    assert.equal(current.state.doc.textContent, 'Original');
    assert.deepEqual(writes, []);
    await act(async () =>
        current.dispatch(current.state.tr.insertText('New ', 1))
    );
    assert.deepEqual(writes, ['New Original']);
});

it('uses caller-localized empty content only for read-only null and retires it on an empty editable document', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const render = (value: string | null, readOnly: boolean) =>
        f.render(
            h(CompleteRichTextEditor, {
                ref,
                value,
                readOnly,
                onValueChange: (stored) => writes.push(stored),
                emptyContent: h('p', { lang: 'es' }, 'Sin valor'),
            })
        );
    await render(null, true);
    assert.equal(ref.current, null);
    assert.equal(
        f.container.querySelector('[lang="es"]')?.textContent,
        'Sin valor'
    );
    assert.equal(f.container.querySelector('[role="textbox"]'), null);
    await render('', true);
    const readOnlyView = (await f.editor(ref)).view;
    assert.equal(readOnlyView.editable, false);
    assert.equal(f.container.querySelector('[lang="es"]'), null);
    await render(null, true);
    assert.equal(readOnlyView.isDestroyed, true);
    await render(null, false);
    assert.equal((await f.editor(ref)).view.editable, true);
    assert.equal(f.container.querySelector('[lang="es"]'), null);
    assert.deepEqual(writes, []);
});

it('cleans real NodeView portals and editor roots across StrictMode mount, unmount and remount', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const imageUrl = 'data:image/png;base64,AA==';
    const render = () =>
        f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                initial: `![Draft diagram](${imageUrl})`,
            })
        );
    for (let cycle = 0; cycle < 2; cycle++) {
        await render();
        const { view } = await f.editor(ref);
        const image = view.dom.querySelector('img[alt="Draft diagram"]');
        assert(image, 'The actual image NodeView must render its React portal');
        assert.equal(image.getAttribute('src'), imageUrl);
        assert.equal(
            f.document.querySelectorAll('img[alt="Draft diagram"]').length,
            1
        );
        assert.equal(
            f.document.querySelectorAll('.ProseMirror[role="textbox"]').length,
            1
        );
        assert.equal(
            view.dom.querySelectorAll('.caption[role="textbox"]').length,
            1
        );
        assert.equal(
            view.dom.parentElement?.querySelectorAll('.ProseMirror').length,
            1
        );
        const lateEdit = view.state.tr.delete(0, view.state.doc.content.size);
        await f.render(null);
        assert.equal(ref.current, null);
        assert.equal(view.isDestroyed, true);
        assert.equal(image.isConnected, false);
        assert.equal(
            f.document.querySelector('img[alt="Draft diagram"]'),
            null
        );
        assert.equal(f.document.querySelector('[role="textbox"]'), null);
        assert.equal(f.document.querySelector('.me-rich-text'), null);
        await act(async () => view.dispatch(lateEdit));
        assert.deepEqual(writes, []);
    }
});

it('keeps selected code and its draft when pasting only an image', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '```\nAlpha Beta\n```',
        })
    );
    const { view } = await f.editor(ref);
    await f.select(view, 7, 11);
    const before = view.state;
    const image = new f.window.File(['owned test bytes'], 'owned.png', {
        type: 'image/png',
    });
    const paste = await f.paste(view, {}, ['Files'], [image]);
    assert.equal(paste.defaultPrevented, true);
    assert.equal(view.state.doc, before.doc);
    assert(view.state.selection.eq(before.selection));
    assert.deepEqual(writes, []);
    assert.equal(view.dom.querySelector('img'), null);

    await f.paste(view, { 'text/plain': '*literal*' });
    assert.equal(view.state.doc.textContent, 'Alpha *literal*');
    assert.deepEqual(writes, ['```\nAlpha *literal*\n```\n\n\n']);
});

for (const code of [
    { name: 'indented code', initial: '    Alpha Beta', fence: false },
    { name: 'fenced code', initial: '```\nAlpha Beta\n```', fence: false },
    { name: 'code_fence', initial: 'Alpha Beta', fence: true },
]) {
    it(`pastes a selected URL literally in real ${code.name} before link handling`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                initial: code.initial,
            })
        );
        const editor = await f.editor(ref);
        const { view } = editor;
        if (code.fence) {
            await act(async () => {
                view.dispatch(
                    view.state.tr.setBlockType(
                        0,
                        view.state.doc.content.size,
                        view.state.schema.nodes.code_fence,
                        { language: null }
                    )
                );
            });
        }
        const nodeType = code.fence ? 'code_fence' : 'code_block';
        assert.equal(view.state.doc.firstChild?.type.name, nodeType);
        await f.select(view, 7, 11);
        writes.length = 0;
        const url = 'https://example.com/path';
        const event = await f.paste(view, { 'text/plain': url });
        assert.equal(event.defaultPrevented, true);
        assert.equal(view.state.doc.textContent, 'Alpha ' + url);
        assert.equal(view.state.doc.firstChild?.type.name, nodeType);
        assert.equal(view.dom.querySelector('a'), null);
        assert.equal(view.state.selection.head, 7 + url.length);
        assert.deepEqual(writes, [
            '```\nAlpha https://example.com/path\n```\n\n\n',
        ]);
        assert.equal(ref.current, editor);
    });
}

for (const reverse of [false, true]) {
    it(`pastes a URL over code ending at the following paragraph start (${reverse ? 'reverse' : 'forward'})`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        const requests = t.mock.method(f.window, 'fetch', () =>
            assert.fail('Pasting a URL into code must not fetch it')
        );
        let submits = 0;
        await f.render(
            h(
                'form',
                {
                    onSubmit(event: FormEvent<HTMLFormElement>) {
                        event.preventDefault();
                        submits++;
                    },
                },
                h(ControlledCompleteEditor, {
                    editorRef: ref,
                    writes,
                    initial: '```\nAlpha Beta\n```\n\nAfter',
                })
            )
        );
        const editor = await f.editor(ref);
        const { view } = editor;
        const { dom, state } = view;
        const code = state.doc.firstChild;
        assert.ok(code);
        assert.equal(code.type.name, 'code_block');
        assert.equal(state.doc.child(1).textContent, 'After');
        const start = 1 + 'Alpha '.length;
        const afterStart = code.nodeSize + 1;
        const [anchor, head] = reverse
            ? [afterStart, start]
            : [start, afterStart];
        await f.select(view, anchor, head);
        assert.equal(view.state.selection.anchor, anchor);
        assert.equal(view.state.selection.head, head);
        const { from, to } = view.state.selection;
        assert.equal(view.state.doc.textBetween(from, to), 'Beta');
        assert.equal(f.document.activeElement, dom);

        const url = 'https://example.test/path';
        const event = await f.paste(view, { 'text/plain': url });
        assert.equal(event.defaultPrevented, true);
        assert.deepEqual(writes, ['```\nAlpha ' + url + '\n```\n\nAfter']);
        assert.equal(view.state.doc.childCount, 2);
        assert.equal(view.state.doc.child(0).type.name, 'code_block');
        assert.equal(view.state.doc.child(0).textContent, 'Alpha ' + url);
        assert.equal(view.state.doc.child(1).textContent, 'After');
        assert.equal(dom.querySelector('a'), null);
        assert.equal(view.state.selection.empty, true);
        assert.equal(view.state.selection.head, start + url.length);
        assert.equal(view.state.selection.$head.parent.type.name, 'code_block');
        assert.equal(ref.current, editor);
        assert.equal(editor.view, view);
        assert.equal(view.dom, dom);
        assert.equal(f.document.activeElement, dom);
        assert.equal(submits, 0);
        assert.equal(requests.mock.callCount(), 0);
    });
}

for (const selected of [true, false]) {
    it(`keeps native paragraph URL behavior at a ${selected ? 'text selection' : 'caret'}`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                initial: 'Alpha Beta',
            })
        );
        const { view } = await f.editor(ref);
        await f.select(view, 7, selected ? 11 : 7);
        const url = 'https://example.com/path';
        await f.paste(view, { 'text/plain': url });
        assert.equal(view.dom.querySelector('a')?.getAttribute('href'), url);
        assert.equal(
            view.dom.querySelector('a')?.textContent,
            selected ? 'Beta' : url
        );
        assert.equal(
            view.state.doc.textContent,
            selected ? 'Alpha Beta' : 'Alpha ' + url + 'Beta'
        );
        assert.deepEqual(writes, [
            selected
                ? 'Alpha [Beta](https://example.com/path)'
                : 'Alpha <https://example.com/path>Beta',
        ]);
    });
}

it('replaces a selected Rich Text link URL while retaining its label', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const requests = t.mock.method(f.window, 'fetch', () =>
        assert.fail('Pasting a link must not fetch it')
    );
    let submits = 0;
    const mount = (initial: string, updates: string[], key: string) =>
        f.render(
            h(
                'form',
                {
                    onSubmit(event: FormEvent<HTMLFormElement>) {
                        event.preventDefault();
                        submits++;
                    },
                },
                h(ControlledCompleteEditor, {
                    key,
                    editorRef: ref,
                    writes: updates,
                    initial,
                })
            )
        );
    const oldUrl = 'https://example.test/old';
    const newUrl = 'https://example.test/new';
    await mount(`Alpha [Beta](${oldUrl})`, writes, 'original');
    const { view } = await f.editor(ref);
    assert.equal(view.dom.querySelector('a')?.getAttribute('href'), oldUrl);
    await f.select(view, 7, 11);
    await f.paste(view, { 'text/plain': newUrl });
    assert.equal(view.state.doc.textContent, 'Alpha Beta');
    assert.deepEqual(writes, [`Alpha [Beta](${newUrl})`]);
    assert.equal(view.dom.querySelector('a')?.textContent, 'Beta');
    assert.equal(view.dom.querySelector('a')?.getAttribute('href'), newUrl);

    const reloadedWrites: string[] = [];
    await mount(writes[0]!, reloadedWrites, 'reloaded');
    const reloaded = (await f.editor(ref)).view;
    assert.equal(reloaded.state.doc.textContent, 'Alpha Beta');
    assert.equal(reloaded.dom.querySelector('a')?.getAttribute('href'), newUrl);
    assert.deepEqual(reloadedWrites, []);
    assert.equal(requests.mock.callCount(), 0);
    assert.equal(submits, 0);
});

for (const sample of [
    {
        name: 'bold starts',
        selection: (url: string) => `[Invoice](${url})**&#32;overdue**`,
        invoiceMarks: [],
        overdueMarks: ['strong'],
    },
    {
        name: 'italic ends within bold',
        selection: (url: string) => `**_[Invoice](${url})_&#32;overdue**`,
        invoiceMarks: ['em', 'strong'],
        overdueMarks: ['strong'],
    },
    {
        name: 'link wraps strikethrough',
        selection: (url: string) => `[Invoice](${url})~~&#32;overdue~~`,
        invoiceMarks: [],
        overdueMarks: ['strikethrough'],
    },
]) {
    for (const direction of ['forward', 'backward']) {
        it(`links the whole mixed Form Rich Text selection and preserves its marks on remount (${sample.name}, ${direction})`, async (t) => {
            const f = await completeRichTextFixture(t);
            const ref = createRef<NativeRichTextEditorHandle>();
            const writes: string[] = [];
            const requests = t.mock.method(f.window, 'fetch', () =>
                assert.fail('Pasting a link must not fetch it')
            );
            const location = f.window.location.href;
            let submits = 0;
            const mount = (initial: string, updates: string[], key: string) =>
                f.render(
                    h(
                        'form',
                        {
                            onSubmit(event: FormEvent<HTMLFormElement>) {
                                event.preventDefault();
                                submits++;
                            },
                        },
                        h(ControlledCompleteEditor, {
                            key,
                            editorRef: ref,
                            writes: updates,
                            initial,
                        })
                    )
                );
            const oldUrl = 'https://example.test/old';
            const newUrl = 'https://example.test/new';
            const helpUrl = 'https://example.test/help';
            await mount(
                `See ${sample.selection(oldUrl)} / [Help](${helpUrl})`,
                writes,
                'original'
            );
            const { view } = await f.editor(ref);
            const marks = (current: typeof view) => {
                const runs: [string, string | null, string[]][] = [];
                current.state.doc.descendants((node) => {
                    if (node.text != null) {
                        runs.push([
                            node.text,
                            node.marks.find((mark) => mark.type.name === 'link')
                                ?.attrs.href ?? null,
                            node.marks
                                .map((mark) => mark.type.name)
                                .filter((name) => name !== 'link')
                                .sort(),
                        ]);
                    }
                });
                return runs;
            };
            const expected = (invoice: string, overdue: string | null) => [
                ['See ', null, []],
                ['Invoice', invoice, sample.invoiceMarks],
                [' overdue', overdue, sample.overdueMarks],
                [' / ', null, []],
                ['Help', helpUrl, []],
            ];
            assert.deepEqual(marks(view), expected(oldUrl, null));
            assert.deepEqual(writes, []);
            const [anchor, head] = direction === 'forward' ? [5, 20] : [20, 5];
            await f.select(view, anchor, head);
            assert.equal(view.state.selection.anchor, anchor);
            assert.equal(view.state.selection.head, head);
            assert.equal(view.state.doc.textBetween(5, 20), 'Invoice overdue');
            const event = await f.paste(view, { 'text/plain': newUrl });
            assert.equal(event.defaultPrevented, true);

            const verifyWordingAndLinks = (current: typeof view) => {
                assert.equal(
                    current.dom.textContent,
                    'See Invoice overdue / Help'
                );
                assert.deepEqual(marks(current), expected(newUrl, newUrl));
                const anchors = Array.from(current.dom.querySelectorAll('a'));
                assert.deepEqual(
                    anchors
                        .filter((link) => link.getAttribute('href') !== newUrl)
                        .map((link) => [
                            link.textContent,
                            link.getAttribute('href'),
                        ]),
                    [['Help', helpUrl]]
                );
                assert.equal(
                    anchors
                        .filter((link) => link.getAttribute('href') === newUrl)
                        .map((link) => link.textContent)
                        .join(''),
                    'Invoice overdue'
                );
            };
            verifyWordingAndLinks(view);
            assert.equal(writes.length, 1);

            const reloadedWrites: string[] = [];
            await mount(writes[0]!, reloadedWrites, 'reloaded');
            verifyWordingAndLinks((await f.editor(ref)).view);
            assert.deepEqual(reloadedWrites, []);
            assert.equal(requests.mock.callCount(), 0);
            assert.equal(f.window.location.href, location);
            assert.equal(submits, 0);
        });
    }
}

it('declines bold-only plain clipboard text and preserves the real native literal fallback', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '',
        })
    );
    const editor = await f.editor(ref);
    const { view } = editor;
    await f.select(view, 1);
    // Import only after the real lazy runtime has mounted under this fixture's
    // browser globals, preserving the engine's platform and SSR initialization.
    const { generalPastePluginKey } = await import(
        '../src/react/completeRichTextPaste.js'
    );
    const plugin = generalPastePluginKey.get(view.state);
    assert(plugin, 'The actual General paste plugin must be installed');
    const handlePaste = plugin.props.handlePaste;
    assert(handlePaste);
    const text = '**Pasted strong**';
    const browserWindow: Window = f.window;
    const event = new browserWindow.Event('paste', { cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
        value: {
            types: ['text/plain'],
            files: [],
            items: [],
            getData: (type: string) => (type === 'text/plain' ? text : ''),
        },
    });
    await act(async () => {
        assert.equal(
            handlePaste.call(
                plugin,
                view,
                event as unknown as ClipboardEvent,
                view.state.doc.slice(0)
            ),
            false
        );
    });
    assert.equal(event.defaultPrevented, false);
    assert.equal(view.state.doc.textContent, '');
    assert.deepEqual(writes, []);

    // Run ProseMirror's public native paste path, including the same installed
    // handlers and its real plain-text parser, without a replacement engine.
    await act(async () => {
        assert.equal(
            view.pasteText(text, event as unknown as ClipboardEvent),
            true
        );
    });
    assert.equal(view.state.doc.textContent, text);
    assert.equal(view.dom.textContent, text);
    assert.equal(view.dom.querySelector('strong'), null);
    assert.equal(view.dom.querySelector('h1'), null);
    assert.deepEqual(writes, ['\\*\\*Pasted strong\\*\\*']);
    assert.equal(ref.current, editor);
});

it('parses recognized plain Markdown into actual heading and strong nodes with exact canonical output', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '',
        })
    );
    const editor = await f.editor(ref);
    const { view } = editor;
    await f.select(view, 1);
    const markdown = '# Pasted heading\n\n**Pasted strong**';
    const event = await f.paste(view, { 'text/plain': markdown });
    assert.equal(event.defaultPrevented, true);
    assert.equal(view.state.doc.firstChild?.type.name, 'heading');
    assert.equal(
        view.dom.querySelector('h1 .heading-content')?.textContent,
        'Pasted heading'
    );
    assert.equal(
        view.dom.querySelector('strong')?.textContent,
        'Pasted strong'
    );
    assert.deepEqual(writes, [markdown]);
    assert.equal(ref.current, editor);
});

for (const start of [8, 10]) {
    it(`preserves a plain-text ordered list starting at ${start} through draft reload`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        const text = `${start}. Inspect\n${start + 1}. Publish`;
        await f.render(h(ControlledCompleteEditor, { editorRef: ref, writes }));
        const { view } = await f.editor(ref);
        await f.select(view, 1);
        const browserWindow: Window = f.window;
        const event = new browserWindow.Event('paste', { cancelable: true });
        Object.defineProperty(event, 'clipboardData', {
            value: {
                types: ['text/plain'],
                files: [],
                items: [],
                getData: (type: string) => (type === 'text/plain' ? text : ''),
            },
        });
        await act(async () => {
            assert.equal(
                view.pasteText(text, event as unknown as ClipboardEvent),
                true
            );
        });
        const assertList = (element: HTMLElement) => {
            const list = element.querySelector('ol');
            assert.ok(list, 'Pasted text should render an ordered list');
            assert.equal(list.getAttribute('start'), String(start));
            assert.deepEqual(
                Array.from(list.children, (item) => item.textContent),
                ['Inspect', 'Publish']
            );
        };
        assertList(view.dom);
        assert.equal(writes.length, 1);
        const stored = writes[0];
        assert.equal(stored?.trim(), text);
        await f.render(
            h(ControlledCompleteEditor, {
                key: 'reload',
                editorRef: ref,
                writes,
                initial: stored,
            })
        );
        const reloaded = (await f.editor(ref)).view;
        assert.notEqual(reloaded, view);
        assertList(reloaded.dom);
        assert.equal(writes.length, 1);
    });
}

it('preserves number-bearing prose and one numbered line as plain clipboard text', async (t) => {
    const f = await completeRichTextFixture(t);
    for (const text of [
        'Release version 10. Publish when ready.',
        '10. Inspect',
    ]) {
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(ControlledCompleteEditor, { key: text, editorRef: ref, writes })
        );
        const { view } = await f.editor(ref);
        await f.select(view, 1);
        await f.paste(view, { 'text/plain': text });
        assert.equal(view.dom.textContent, text);
        assert.equal(view.dom.querySelector('ol'), null);
        assert.equal(writes.length, 1);
    }
});

it('leaves native HTML clipboard parsing intact while explicit VSCode Markdown overrides ordinary HTML', async (t) => {
    const f = await completeRichTextFixture(t);
    const refs = [
        createRef<NativeRichTextEditorHandle>(),
        createRef<NativeRichTextEditorHandle>(),
    ];
    const writes = [[], []] as [string[], string[]];
    await f.render(
        h(
            'section',
            null,
            ...refs.map((editorRef, index) =>
                h(ControlledCompleteEditor, {
                    key: index,
                    editorRef,
                    writes: writes[index]!,
                    initial: '',
                })
            )
        )
    );
    const htmlView = (await f.editor(refs[0]!)).view;
    const markdownView = (await f.editor(refs[1]!)).view;
    await f.select(htmlView, 1);
    await f.paste(htmlView, {
        'text/plain': '# Markdown alternative',
        'text/html': '<p><strong>Rich clipboard</strong></p>',
        'vscode-editor-data': '{invalid JSON',
    });
    assert.equal(
        htmlView.dom.querySelector('strong')?.textContent,
        'Rich clipboard'
    );
    assert.equal(htmlView.dom.querySelector('h1'), null);
    assert.deepEqual(writes[0], ['**Rich clipboard**']);
    await f.select(markdownView, 1);
    await f.paste(markdownView, {
        'text/plain': '# Markdown alternative',
        'text/html': '<p>Rich clipboard</p>',
        'vscode-editor-data': JSON.stringify({ mode: 'markdown' }),
    });
    assert.equal(
        markdownView.dom.querySelector('h1 .heading-content')?.textContent,
        'Markdown alternative'
    );
    assert.deepEqual(writes[1], ['# Markdown alternative']);
});

it('keeps independently mounted editors and their paste extensions isolated through metadata changes', async (t) => {
    const f = await completeRichTextFixture(t);
    const firstRef = createRef<NativeRichTextEditorHandle>();
    const secondRef = createRef<NativeRichTextEditorHandle>();
    const firstWrites: string[] = [];
    const secondWrites: string[] = [];
    const render = (description?: string) =>
        f.render(
            h(
                'section',
                null,
                h('p', { id: 'first-help' }, 'First editor help'),
                h(ControlledCompleteEditor, {
                    editorRef: firstRef,
                    writes: firstWrites,
                    initial: 'Alpha Beta',
                    id: 'first-editor',
                    ariaDescribedBy: description,
                }),
                h(ControlledCompleteEditor, {
                    editorRef: secondRef,
                    writes: secondWrites,
                    initial: 'Gamma Delta',
                    id: 'second-editor',
                })
            )
        );
    await render();
    const first = await f.editor(firstRef);
    const second = await f.editor(secondRef);
    assert.notEqual(first, second);
    assert.notEqual(first.view, second.view);
    await f.select(first.view, 7, 11);
    await render('first-help');
    await render();
    await render('first-help');
    assert.equal(firstRef.current, first);
    assert.equal(secondRef.current, second);
    assert.equal(first.view.state.selection.from, 7);
    assert.equal(first.view.state.selection.to, 11);
    await f.paste(first.view, {
        'text/plain': 'https://first.synthetic.invalid/',
    });
    assert.equal(
        first.view.state.doc.rangeHasMark(
            0,
            first.view.state.doc.content.size,
            first.view.state.schema.marks.link
        ),
        true
    );
    assert.equal(first.view.dom.querySelector('a')?.textContent, 'Beta');
    assert.deepEqual(firstWrites, [
        'Alpha [Beta](https://first.synthetic.invalid/)',
    ]);
    assert.deepEqual(secondWrites, []);
    assert.equal(second.view.state.doc.textContent, 'Gamma Delta');
    assert.equal(second.view.dom.querySelector('a'), null);
    await f.select(second.view, 7, 12);
    await f.paste(second.view, {
        'text/plain': 'https://second.synthetic.invalid/',
    });
    assert.equal(
        second.view.state.doc.rangeHasMark(
            0,
            second.view.state.doc.content.size,
            second.view.state.schema.marks.link
        ),
        true
    );
    assert.deepEqual(secondWrites, [
        'Gamma [Delta](https://second.synthetic.invalid/)',
    ]);
    assert.equal(
        first.view.dom.querySelector('a')?.getAttribute('href'),
        'https://first.synthetic.invalid/'
    );
});

it('applies current read-only policy to the same selected code editor after metadata changes', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const render = (readOnly: boolean) =>
        f.render(
            h(CompleteRichTextEditor, {
                ref,
                value: '```\nAlpha Beta\n```',
                onValueChange: (stored) => writes.push(stored),
                readOnly,
                id: readOnly ? 'locked-notes' : 'editable-notes',
                ariaInvalid: readOnly,
            })
        );
    await render(false);
    const editor = await f.editor(ref);
    const { view } = editor;
    await f.select(view, 7, 11);
    await render(true);
    assert.equal(ref.current, editor);
    assert.equal(editor.view, view);
    assert.equal(view.editable, false);
    assert.equal(view.dom.getAttribute('id'), 'locked-notes');
    assert.equal(view.dom.getAttribute('aria-invalid'), 'true');
    const before = view.state.doc.toJSON();
    await f.paste(view, { 'text/plain': 'https://example.com/path' });
    assert.deepEqual(view.state.doc.toJSON(), before);
    assert.deepEqual(writes, []);
});

for (const sliceMarker of ['html', 'mime']) {
    it(`preserves native ProseMirror ${sliceMarker} slices even with explicit VSCode Markdown metadata`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                initial: '',
            })
        );
        const { view } = await f.editor(ref);
        await f.select(view, 1);
        await f.paste(
            view,
            {
                'text/plain': '# Competing Markdown',
                'text/html':
                    sliceMarker === 'html'
                        ? '<p data-pm-slice="0 0 []"><strong>Native slice</strong></p>'
                        : '<p><strong>Native slice</strong></p>',
                'vscode-editor-data': JSON.stringify({ mode: 'markdown' }),
            },
            sliceMarker === 'mime' ? ['application/x-prosemirror-slice'] : []
        );
        assert.equal(
            view.dom.querySelector('strong')?.textContent,
            'Native slice'
        );
        assert.equal(view.dom.querySelector('h1'), null);
        assert.equal(view.state.doc.textContent, 'Native slice');
        assert.deepEqual(writes, ['**Native slice**']);
    });
}

for (const language of ['javascript', '__proto__']) {
    it(`pastes VSCode ${language} as an actual code fence without interpreting Markdown`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(ControlledCompleteEditor, {
                editorRef: ref,
                writes,
                initial: '',
            })
        );
        const { view } = await f.editor(ref);
        await f.select(view, 1);
        const text = '**literal code**';
        await f.paste(view, {
            'text/plain': text,
            'vscode-editor-data': JSON.stringify({ mode: language }),
        });
        assert.equal(view.state.doc.firstChild?.type.name, 'code_fence');
        assert.equal(
            view.state.doc.firstChild?.attrs.language,
            language === 'javascript' ? language : null
        );
        assert.equal(view.state.doc.textContent, text);
        assert.equal(view.dom.querySelector('strong'), null);
        assert.equal(writes.length, 1);
        assert.equal(
            writes[0],
            '```' +
                (language === 'javascript' ? language : '') +
                '\n**literal code**\n```\n\n\n'
        );
    });
}

for (const readOnly of [false, true]) {
    it(
        'loads mixed stored checklists and bullets in ' +
            (readOnly ? 'readonly' : 'editable') +
            ' mode without writes',
        async (t) => {
            const f = await completeRichTextFixture(t);
            const ref = createRef<NativeRichTextEditorHandle>();
            const writes: string[] = [];
            await f.render(
                h(ControlledCompleteEditor, {
                    editorRef: ref,
                    writes,
                    readOnly,
                    initial:
                        '[x] Complete\n[ ] Pending\n\n- Item one\n- Item two',
                })
            );
            const { view } = await f.editor(ref);
            view.state.doc.check();
            assert.equal(
                view.state.doc.textContent,
                'CompletePendingItem oneItem two'
            );
            assert.equal(view.editable, !readOnly);
            assert.deepEqual(
                [
                    ...view.dom.querySelectorAll<HTMLInputElement>(
                        'input[type="checkbox"]'
                    ),
                ].map((input) => input.checked),
                [true, false]
            );
            assert.equal(
                view.dom.querySelectorAll('ul:not(.checkbox_list) > li').length,
                2
            );
            assert.deepEqual(writes, []);
        }
    );
}

type MixedListScenario = {
    name: string;
    markdown: string;
    lists: string[];
    labels: string[];
    checked: boolean[];
    stored?: string;
    orderedStart?: number;
    marked?: boolean;
    storedLabels?: string[];
};

const mixedListScenarios: MixedListScenario[] = [
    {
        name: 'the exact native checklist followed by plain bullets',
        markdown: '[x] Complete\n[ ] Pending\n\n- Item one\n- Item two',
        lists: ['checkbox_list', 'bullet_list'],
        labels: ['Complete', 'Pending', 'Item one', 'Item two'],
        checked: [true, false],
        stored: '[x] Complete\n[ ] Pending\n\n* Item one\n* Item two\n\n\n',
    },
    {
        name: 'plain bullets followed by standard Markdown tasks',
        markdown: '- Item one\n- Item two\n\n- [x] Complete\n- [ ] Pending',
        lists: ['bullet_list', 'checkbox_list'],
        labels: ['Item one', 'Item two', 'Complete', 'Pending'],
        checked: [true, false],
        stored: '* Item one\n* Item two\n\n[x] Complete\n[ ] Pending\n\n\n',
    },
    {
        name: 'alternating tasks and plain bullets',
        markdown: '- [ ] First\n- Plain\n- [x] Last\n- Ending',
        lists: ['checkbox_list', 'bullet_list', 'checkbox_list', 'bullet_list'],
        labels: ['First', 'Plain', 'Last', 'Ending'],
        checked: [false, true],
        stored: '[ ] First\n\n* Plain\n\n[x] Last\n\n* Ending\n\n\n',
    },
    {
        name: 'nested mixed lists without closing the parent item early',
        markdown:
            '- [x] Parent\n  - Nested plain\n  - [ ] Nested task\n- Sibling',
        lists: ['checkbox_list', 'bullet_list'],
        labels: ['Parent', 'Nested plain', 'Nested task', 'Sibling'],
        checked: [true, false],
    },
    {
        name: 'numbered items with literal markers and nested mixed lists',
        markdown:
            '3. [x] literal\n4. Second\n   - [x] Nested done\n   - Nested plain',
        lists: ['ordered_list'],
        labels: ['[x] literal', 'Second', 'Nested done', 'Nested plain'],
        checked: [true],
        orderedStart: 3,
        storedLabels: [
            '\\[x\\] literal',
            'Second',
            'Nested done',
            'Nested plain',
        ],
        stored: '\n3. \\[x\\] literal\n4. Second\n   - [x] Nested done\n   * Nested plain\n\n\n',
    },
    {
        name: 'legacy extra-whitespace labels',
        markdown: '- [x]  Done\n- Plain',
        lists: ['checkbox_list', 'bullet_list'],
        labels: [' Done', 'Plain'],
        checked: [true],
    },
    {
        name: 'legacy checkbox admission before a softbreak label',
        markdown: '- [x]\n  Continue\n- Plain',
        lists: ['checkbox_list', 'bullet_list'],
        labels: ['[x] Continue', 'Plain'],
        checked: [true],
        storedLabels: ['Continue', 'Plain'],
    },
    {
        name: 'the existing nonbreaking-whitespace checkbox syntax',
        markdown: '- [x]\u00a0Done\n- [\u00a0] Pending\n- Plain',
        lists: ['checkbox_list', 'bullet_list'],
        labels: ['Done', 'Pending', 'Plain'],
        checked: [true, false],
        stored: '[x] Done\n[ ] Pending\n\n* Plain\n\n\n',
    },
    {
        name: 'literal and escaped markers alongside marked task labels',
        markdown:
            '- Refer to [x] marker\n- \\[x] escaped marker\n- [X] **Bold** and [link](https://example.com/)\n- Plain _emphasis_',
        lists: ['bullet_list', 'checkbox_list', 'bullet_list'],
        labels: [
            'Refer to [x] marker',
            '[x] escaped marker',
            'Bold and link',
            'Plain emphasis',
        ],
        checked: [true],
        marked: true,
    },
    {
        name: 'loose mixed items with multiple paragraphs',
        markdown:
            '- [x] Task\n\n  More paragraph\n\n- Plain\n\n  Plain second paragraph',
        lists: ['checkbox_list', 'bullet_list'],
        labels: ['Task', 'More paragraph', 'Plain', 'Plain second paragraph'],
        checked: [true],
    },
];

for (const scenario of mixedListScenarios) {
    it(
        'pastes ' +
            scenario.name +
            ' over a selected document without dropping content',
        async (t) => {
            const f = await completeRichTextFixture(t);
            const ref = createRef<NativeRichTextEditorHandle>();
            const writes: string[] = [];
            await f.render(
                h(ControlledCompleteEditor, {
                    editorRef: ref,
                    writes,
                    initial: 'Sentinel before mixed list',
                })
            );
            const { view } = await f.editor(ref);
            await f.select(view, 1, view.state.doc.content.size - 1);
            const event = await f.paste(view, {
                'text/plain': scenario.markdown,
            });
            assert.equal(event.defaultPrevented, true);
            view.state.doc.check();
            const lists: string[] = [];
            view.state.doc.forEach((node) => {
                if (node.type.name.endsWith('_list'))
                    lists.push(node.type.name);
            });
            assert.deepEqual(lists, scenario.lists);
            assert.equal(view.state.doc.textContent, scenario.labels.join(''));
            assert.deepEqual(
                [
                    ...view.dom.querySelectorAll<HTMLInputElement>(
                        'input[type="checkbox"]'
                    ),
                ].map((input) => input.checked),
                scenario.checked
            );
            if (scenario.orderedStart !== undefined)
                assert.equal(
                    view.state.doc.firstChild?.attrs.order,
                    scenario.orderedStart
                );
            if (scenario.marked) {
                assert.equal(
                    view.dom.querySelector('strong')?.textContent,
                    'Bold'
                );
                assert.equal(
                    view.dom.querySelector('em')?.textContent,
                    'emphasis'
                );
                assert.equal(
                    view.dom.querySelector('a')?.getAttribute('href'),
                    'https://example.com/'
                );
            }
            assert.equal(writes.length, 1);
            const stored = writes[0]!;
            assert(!stored.includes('Sentinel'));
            for (const label of scenario.storedLabels ?? scenario.labels) {
                // Formatting separates label characters in stored Markdown.
                if (!scenario.marked) assert(stored.includes(label));
            }
            if (scenario.stored !== undefined)
                assert.equal(stored, scenario.stored);
            const pasted = view.state.doc.toJSON();
            const reloadedWrites: string[] = [];
            await f.render(
                h(ControlledCompleteEditor, {
                    key: 'reloaded',
                    editorRef: ref,
                    writes: reloadedWrites,
                    initial: stored,
                })
            );
            const reloaded = (await f.editor(ref)).view;
            reloaded.state.doc.check();
            assert.deepEqual(reloaded.state.doc.toJSON(), pasted);
            assert.deepEqual(reloadedWrites, []);
        }
    );
}

it('preserves surrounding text and marks when mixed lists replace a partial selection', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '**Before** SELECT _after_',
        })
    );
    const { view } = await f.editor(ref);
    await f.select(view, 8, 14);
    await f.paste(view, { 'text/plain': '- [x] Task\n- Plain' });
    view.state.doc.check();
    assert.equal(view.state.doc.textContent, 'Before TaskPlain after');
    assert.equal(view.dom.querySelector('strong')?.textContent, 'Before');
    assert.equal(view.dom.querySelector('em')?.textContent, 'after');
    assert.equal(
        view.dom.querySelector<HTMLInputElement>('input[type="checkbox"]')
            ?.checked,
        true
    );
    assert.equal(
        view.dom.querySelectorAll('ul:not(.checkbox_list) > li').length,
        1
    );
    assert.equal(writes.length, 1);
    assert(!writes[0]!.includes('SELECT'));
});

it('normalizes bare stored checkbox syntax only through the real Markdown paste path', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '',
        })
    );
    const { view } = await f.editor(ref);
    await f.select(view, 1);
    const event = await f.paste(view, {
        'text/plain': '[x] Complete\n[ ] Pending',
        'vscode-editor-data': JSON.stringify({ mode: 'markdown' }),
    });
    assert.equal(event.defaultPrevented, true);
    const checkboxes = view.dom.querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]'
    );
    assert.equal(checkboxes.length, 2);
    assert.equal(checkboxes[0]?.checked, true);
    assert.equal(checkboxes[1]?.checked, false);
    assert.deepEqual(writes, ['[x] Complete\n[ ] Pending\n\n\n']);
});

for (const { name, text, code } of [
    {
        name: 'backticks',
        text: '[X] Complete\n\n```js\n[_] = items;\n```',
        code: '[_] = items;',
    },
    {
        name: 'tilde fences with CRLF and a shorter marker inside',
        text: '~~~~js\r\n~~~\r\n[_] = items;\r\n~~~~~\r\n\r\n[X] Complete',
        code: '~~~\n[_] = items;',
    },
]) {
    it(`keeps pasted code literal through the Markdown value echo with ${name}`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        const render = (value: string) =>
            f.render(
                h(CompleteRichTextEditor, {
                    ref,
                    value,
                    onValueChange: (stored) => writes.push(stored),
                })
            );
        const assertContent = async () => {
            const { view } = await f.editor(ref);
            const checkboxes = view.dom.querySelectorAll<HTMLInputElement>(
                'input[type="checkbox"]'
            );
            assert.equal(checkboxes.length, 1);
            assert.equal(checkboxes[0]?.checked, true);
            assert.match(view.dom.textContent ?? '', /Complete/);
            const codeBlocks: string[] = [];
            view.state.doc.descendants((node) => {
                if (node.type.name === 'code_block')
                    codeBlocks.push(node.textContent);
            });
            assert.deepEqual(codeBlocks, [code]);
        };

        await render('');
        const { view } = await f.editor(ref);
        await f.select(view, 1);
        const event = await f.paste(view, {
            'text/plain': text,
            'vscode-editor-data': JSON.stringify({ mode: 'markdown' }),
        });
        assert.equal(event.defaultPrevented, true);
        assert.equal(writes.length, 1);
        assert(writes[0]?.includes('[x] Complete'));
        assert(writes[0]?.includes(code));
        await assertContent();

        await render(writes[0]!);
        await assertContent();
        assert.equal(writes.length, 1);
    });
}

it('keeps literal code backslashes distinct from an empty line or paragraph sentinel', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const withBackslash = '```\nalpha\n\\\nomega\n```\n\nSample prose';
    const withoutBackslash = withBackslash.replace('\n\\\n', '\n\n');
    const render = (value: string) =>
        f.render(
            h(CompleteRichTextEditor, {
                ref,
                value,
                onValueChange: (stored) => writes.push(stored),
            })
        );
    await render(withBackslash);
    const { view } = await f.editor(ref);
    assert.equal(view.state.doc.firstChild?.textContent, 'alpha\n\\\nomega');
    assert.deepEqual(writes, []);
    await act(async () => {
        view.dispatch(
            view.state.tr.insertText('!', view.state.doc.content.size - 1)
        );
    });
    assert.deepEqual(writes, [`${withBackslash}!`]);
    await render(writes[0]!);
    assert.equal((await f.editor(ref)).view, view);

    await render(`${withoutBackslash}!`);
    const replacement = (await f.editor(ref)).view;
    assert.notEqual(replacement, view);
    assert.equal(
        replacement.state.doc.firstChild?.textContent,
        'alpha\n\nomega'
    );
    await act(async () => {
        replacement.dispatch(
            replacement.state.tr.insertText('\\', 1 + 'alpha\n'.length)
        );
    });
    assert.deepEqual(writes, [`${withBackslash}!`, `${withBackslash}!`]);
    await render(writes[1]!);
    assert.equal((await f.editor(ref)).view, replacement);

    await act(async () => {
        const { doc, schema, tr } = replacement.state;
        replacement.dispatch(
            tr.insert(doc.firstChild!.nodeSize, schema.nodes.paragraph.create())
        );
    });
    assert.equal(
        (await f.editor(ref))
            .value()
            .split('\n')
            .filter((line) => line === '\\').length,
        2
    );
    assert.deepEqual(writes.slice(2), [
        `${withBackslash.replace('\n\nSample prose', '\n\n\nSample prose')}!`,
    ]);
});

it('refuses a captured paste handler after its document owner retires', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const render = (identity: string) =>
        f.render(
            h(CompleteRichTextEditor, {
                ref,
                value: 'Original',
                identity,
                onValueChange: (value) => writes.push(value),
            })
        );
    await render('first');
    const old = (await f.editor(ref)).view;
    const browserWindow: Window = f.window;
    const event = new browserWindow.Event('paste', { cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
        value: {
            types: ['text/plain'],
            getData: () => 'https://stale.synthetic.invalid/',
        },
    });
    let paste: (() => boolean | void) | undefined;
    old.someProp('handlePaste', (handler) => {
        paste = () =>
            handler(
                old,
                event as unknown as ClipboardEvent,
                old.state.doc.slice(0)
            );
        return true;
    });
    assert(paste, 'Capture the actual installed paste handler');
    await render('second');
    const current = (await f.editor(ref)).view;
    assert.equal(old.isDestroyed, true);
    await act(async () => {
        assert.equal(paste!(), false);
    });
    assert.equal(current.state.doc.textContent, 'Original');
    assert.deepEqual(writes, []);
});

it('keeps a selected inline-code URL literal through the vendor code-mark query', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: 'Alpha `Beta`',
        })
    );
    const editor = await f.editor(ref);
    const { view } = editor;
    await f.select(view, 7, 11);
    const event = await f.paste(view, {
        'text/plain': 'https://example.com/path',
    });
    assert.equal(event.defaultPrevented, true);
    assert.equal(view.state.doc.textContent, 'Alpha https://example.com/path');
    assert.equal(
        view.dom.querySelector('code')?.textContent,
        'https://example.com/path'
    );
    assert.equal(view.dom.querySelector('a'), null);
    assert.deepEqual(writes, ['Alpha `https://example.com/path`']);
    assert.equal(ref.current, editor);
});

for (const reverse of [false, true]) {
    for (const code of [
        { name: 'indented code', initial: '    Alpha Beta', fence: false },
        {
            name: 'fenced Markdown',
            initial: '```\nAlpha Beta\n```',
            fence: false,
        },
        { name: 'menu code node', initial: 'Alpha Beta', fence: true },
    ]) {
        it(`reconciles pending native ${reverse ? 'reverse' : 'forward'} selection before ${code.name} URL paste`, async (t) => {
            const f = await completeRichTextFixture(t);
            const ref = createRef<NativeRichTextEditorHandle>();
            const adjacentRef = createRef<NativeRichTextEditorHandle>();
            const writes: string[] = [];
            const adjacentWrites: string[] = [];
            await f.render(
                h(
                    'section',
                    null,
                    h(ControlledCompleteEditor, {
                        editorRef: ref,
                        writes,
                        initial: code.initial,
                    }),
                    h(ControlledCompleteEditor, {
                        editorRef: adjacentRef,
                        writes: adjacentWrites,
                        initial: 'Adjacent document',
                    })
                )
            );
            const editor = await f.editor(ref);
            const { view } = editor;
            const adjacent = await f.editor(adjacentRef);
            const adjacentDocument = adjacent.view.state.doc.toJSON();
            if (code.fence) {
                await act(async () =>
                    view.dispatch(
                        view.state.tr.setBlockType(
                            0,
                            view.state.doc.content.size,
                            view.state.schema.nodes.code_fence,
                            { language: null }
                        )
                    )
                );
            }
            t.mock.timers.enable({ apis: ['setTimeout'] });
            try {
                await f.select(view, 8, 11);
                await act(async () => t.mock.timers.tick(20));
            } finally {
                t.mock.timers.reset();
            }
            const pending = deferNativeSelectionChanges(t, f.document);
            try {
                const selection = f.document.getSelection();
                assert(selection);
                const anchor = view.domAtPos(reverse ? 11 : 7);
                const head = view.domAtPos(reverse ? 7 : 11);
                await act(async () =>
                    selection.setBaseAndExtent(
                        anchor.node,
                        anchor.offset,
                        head.node,
                        head.offset
                    )
                );
                assert(pending.pending() > 0);
                assert.equal(selection.toString(), 'Beta');
                assert.equal(
                    view.state.doc.textBetween(
                        view.state.selection.from,
                        view.state.selection.to
                    ),
                    'eta'
                );
                writes.length = 0;
                const url = 'https://example.invalid/selected-code';
                const event = await f.paste(view, { 'text/plain': url });
                assert.equal(event.defaultPrevented, true);
                assert.equal(view.state.doc.textContent, 'Alpha ' + url);
                assert.equal(
                    view.state.doc.firstChild?.type.name,
                    code.fence ? 'code_fence' : 'code_block'
                );
                assert.equal(view.dom.querySelector('a'), null);
                assert.deepEqual(writes, ['```\nAlpha ' + url + '\n```\n\n\n']);
                assert.equal(ref.current, editor);
                assert.deepEqual(
                    adjacent.view.state.doc.toJSON(),
                    adjacentDocument
                );
                assert.deepEqual(adjacentWrites, []);
                await act(async () => pending.release());
                assert.equal(writes.length, 1);
            } finally {
                pending.restore();
            }
        });
    }
}

it('replaces a whole code node selection before native paste without retaining its first character', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '```\nreplace_me\n```',
        })
    );
    const { view } = await f.editor(ref);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
        await f.select(view, 2, 11);
        await act(async () => t.mock.timers.tick(20));
    } finally {
        t.mock.timers.reset();
    }
    const pending = deferNativeSelectionChanges(t, f.document);
    try {
        const selection = f.document.getSelection();
        assert(selection);
        const anchor = view.domAtPos(11),
            head = view.domAtPos(1);
        await act(async () =>
            selection.setBaseAndExtent(
                anchor.node,
                anchor.offset,
                head.node,
                head.offset
            )
        );
        assert.equal(selection.toString(), 'replace_me');
        assert.equal(
            view.state.doc.textBetween(
                view.state.selection.from,
                view.state.selection.to
            ),
            'eplace_me'
        );
        writes.length = 0;
        const event = await f.paste(view, {
            'text/plain': 'https://example.invalid/whole-code',
        });
        assert.equal(event.defaultPrevented, true);
        assert.equal(
            view.state.doc.textContent,
            'https://example.invalid/whole-code'
        );
        assert.equal(view.dom.querySelector('a'), null);
        assert.equal(writes.length, 1);
    } finally {
        pending.restore();
    }
});

it('reconciles native selection before clipboard parsing chooses its code or HTML context', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(ControlledCompleteEditor, {
            editorRef: ref,
            writes,
            initial: '    Code\n\nAlpha Beta',
        })
    );
    const { view } = await f.editor(ref);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
        await f.select(view, 1);
        await act(async () => t.mock.timers.tick(20));
    } finally {
        t.mock.timers.reset();
    }
    assert.equal(view.state.selection.$head.parent.type.spec.code, true);
    let start = -1;
    view.state.doc.descendants((node, pos) => {
        if (node.isText && node.text === 'Alpha Beta') start = pos + 6;
    });
    assert(start > 0);
    const pending = deferNativeSelectionChanges(t, f.document);
    try {
        const selection = f.document.getSelection();
        assert(selection);
        const anchor = view.domAtPos(start),
            head = view.domAtPos(start + 4);
        await act(async () =>
            selection.setBaseAndExtent(
                anchor.node,
                anchor.offset,
                head.node,
                head.offset
            )
        );
        assert.equal(selection.toString(), 'Beta');
        assert.equal(view.state.selection.$head.parent.type.spec.code, true);
        writes.length = 0;
        await f.paste(view, {
            'text/plain': 'Replacement',
            'text/html': '<strong>Replacement</strong>',
        });
        assert.equal(view.state.doc.firstChild?.textContent, 'Code');
        assert.equal(
            view.state.doc.lastChild?.textContent,
            'Alpha Replacement'
        );
        assert.equal(
            view.dom.querySelector('strong')?.textContent,
            'Replacement'
        );
        assert.equal(writes.length, 1);
    } finally {
        pending.restore();
    }
});

for (const transition of ['owner', 'policy'] as const) {
    it(`cancels native paste when selection publication replaces its ${transition}`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        let replaceOwner: (() => void) | undefined;
        function OwnedEditor() {
            const [owner, setOwner] = useState(1);
            replaceOwner = () => setOwner(2);
            return h(CompleteRichTextEditor, {
                ref,
                identity: String(owner),
                value: owner === 1 ? 'Original details' : 'Successor document',
                onValueChange: (value) => writes.push(value),
            });
        }
        await f.render(h(OwnedEditor));
        const editor = await f.editor(ref);
        const { view } = editor;
        t.mock.timers.enable({ apis: ['setTimeout'] });
        try {
            await f.select(view, 1, 4);
            await act(async () => t.mock.timers.tick(20));
        } finally {
            t.mock.timers.reset();
        }
        const publish = view.props.dispatchTransaction,
            replace = replaceOwner;
        assert(publish);
        assert(replace);
        view.setProps({
            dispatchTransaction(transaction) {
                publish.call(view, transaction);
                if (transaction.selectionSet && !transaction.docChanged) {
                    if (transition === 'owner') flushSync(replace);
                    else view.setProps({ editable: () => false });
                }
            },
        });
        const held = deferNativeSelectionChanges(t, f.document);
        try {
            const selection = f.document.getSelection();
            assert(selection);
            const anchor = view.domAtPos(1),
                head = view.domAtPos(9);
            await act(async () =>
                selection.setBaseAndExtent(
                    anchor.node,
                    anchor.offset,
                    head.node,
                    head.offset
                )
            );
            const event = await f.paste(view, {
                'text/plain': 'https://example.invalid/retired-paste',
            });
            assert.equal(event.defaultPrevented, true);
            assert.deepEqual(writes, []);
            if (transition === 'owner') {
                const successor = await f.editor(ref);
                assert.notEqual(successor, editor);
                assert.equal(view.isDestroyed, true);
                assert.equal(
                    successor.view.state.doc.textContent,
                    'Successor document'
                );
            } else {
                assert.equal(ref.current, editor);
                assert.equal(view.editable, false);
                assert.equal(view.state.doc.textContent, 'Original details');
            }
        } finally {
            held.restore();
        }
    });
}

for (const released of [false, true]) {
    it(`keeps a native caret through changed accessibility attributes with selectionchange ${released ? 'released' : 'pending'}`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        let markInvalid: (() => void) | undefined;
        function EditorFixture() {
            const [invalid, setInvalid] = useState(false);
            markInvalid = () => setInvalid(true);
            return h(CompleteRichTextEditor, {
                ref,
                value: 'Alpha Beta',
                id: 'notes',
                ariaInvalid: invalid,
                onValueChange: (value) => writes.push(value),
            });
        }
        await f.render(h(EditorFixture));
        const invalidate = markInvalid;
        assert(invalidate);
        const editor = await f.editor(ref);
        const { view } = editor;
        const input = view.dom;
        const doc = view.state.doc.toJSON();
        t.mock.timers.enable({ apis: ['setTimeout'] });
        let pending: ReturnType<typeof deferNativeSelectionChanges> | undefined;
        try {
            await f.select(view, 4);
            await act(async () => t.mock.timers.tick(20));
            const heldSelection = deferNativeSelectionChanges(t, f.document);
            pending = heldSelection;
            const selection = f.document.getSelection();
            assert(selection);
            const caret = view.domAtPos(3);
            await act(() => {
                // Keep the native move and React commit in the same turn.
                // The DOM observer can flush independently of selectionchange.
                selection.collapse(caret.node, caret.offset);
                assert(heldSelection.pending() > 0);
                assert.equal(view.state.selection.head, 4);
                assert.equal(
                    view.posAtDOM(
                        selection.anchorNode!,
                        selection.anchorOffset
                    ),
                    3
                );
                if (released) heldSelection.release();
                flushSync(invalidate);
                assert.equal(view.state.selection.head, 3);
                assert.equal(input.getAttribute('aria-invalid'), 'true');
            });
            assert.equal(ref.current, editor);
            assert.equal(editor.view, view);
            assert.equal(view.dom, input);
            assert.deepEqual(view.state.doc.toJSON(), doc);
            assert.equal(
                view.posAtDOM(selection.anchorNode!, selection.anchorOffset),
                3
            );
            assert.deepEqual(writes, []);
            await act(async () => heldSelection.release());
            await act(async () => view.dispatch(view.state.tr.insertText('Z')));
            assert.equal(view.state.doc.textContent, 'AlZpha Beta');
            assert.deepEqual(writes, ['AlZpha Beta']);
        } finally {
            pending?.restore();
            t.mock.timers.reset();
        }
    });
}

for (const key of ['ArrowLeft', 'Home', 'End', 'PageUp']) {
    it(`publishes the post-default native ${key} caret before metadata blur and refocus`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        const render = (title: string) =>
            f.render(
                h(
                    'section',
                    null,
                    h('label', { id: 'notes-label' }, title),
                    h(CompleteRichTextEditor, {
                        ref,
                        value: 'Alpha Beta',
                        ariaLabelledBy: 'notes-label',
                        onValueChange: (value) => writes.push(value),
                    })
                )
            );
        await render('Custom Rich title');
        const editor = await f.editor(ref);
        const { view } = editor;
        const input = view.dom;
        t.mock.timers.enable({ apis: ['setTimeout'] });
        let pending: ReturnType<typeof deferNativeSelectionChanges> | undefined;
        try {
            await f.select(view, 4);
            await act(async () => t.mock.timers.tick(20));
            pending = deferNativeSelectionChanges(t, f.document);
            // DOM range movement models the browser default after keydown.
            // It is intentionally not trusted keyboard acceptance.
            const selection = f.document.getSelection();
            assert(selection);
            const caret = view.domAtPos(3);
            const up = new f.window.KeyboardEvent('keyup', {
                key,
                bubbles: true,
                cancelable: true,
            });
            await act(() => {
                // Keep the browser-default movement and keyup in one turn.
                // Holding selectionchange does not hold the DOM observer's
                // window timers; yielding here can publish the caret early.
                selection.collapse(caret.node, caret.offset);
                assert.equal(view.state.selection.head, 4);
                input.dispatchEvent(up as unknown as Event);
                assert.equal(view.state.selection.head, 3);
                assert.equal(up.defaultPrevented, false);
            });
            await act(async () => input.blur());
            await render('Metadata Rich');
            await act(async () => input.focus());
            await act(async () => t.mock.timers.tick(20));
            assert.equal(ref.current, editor);
            assert.equal(editor.view, view);
            assert.equal(view.dom, input);
            assert.equal(
                view.posAtDOM(selection.anchorNode!, selection.anchorOffset),
                3
            );
            assert.equal(view.state.selection.head, 3);
            assert.deepEqual(writes, []);
            await act(async () => pending!.release());
            await act(async () => view.dispatch(view.state.tr.insertText('Z')));
            assert.equal(view.state.doc.textContent, 'AlZpha Beta');
            assert.deepEqual(writes, ['AlZpha Beta']);
        } finally {
            pending?.restore();
            t.mock.timers.reset();
        }
    });
}

for (const blocked of ['composition', 'foreign-range', 'readonly'] as const) {
    it(`does not admit a navigation keyup selection during ${blocked}`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(CompleteRichTextEditor, {
                ref,
                value: 'Alpha Beta',
                readOnly: blocked === 'readonly',
                onValueChange: (value) => writes.push(value),
            })
        );
        const { view } = await f.editor(ref);
        t.mock.timers.enable({ apis: ['setTimeout'] });
        let pending: ReturnType<typeof deferNativeSelectionChanges> | undefined;
        try {
            await f.select(view, 4);
            await act(async () => t.mock.timers.tick(20));
            pending = deferNativeSelectionChanges(t, f.document);
            const selection = f.document.getSelection();
            assert(selection);
            const outside = f.document.createTextNode('Other control');
            f.document.body.append(outside);
            const caret =
                blocked === 'foreign-range'
                    ? { node: outside, offset: 2 }
                    : view.domAtPos(3);
            await act(async () => selection.collapse(caret.node, caret.offset));
            const previous = view.state.selection;
            const up = new f.window.KeyboardEvent('keyup', {
                key: 'ArrowLeft',
                bubbles: true,
                cancelable: true,
                isComposing: blocked === 'composition',
            });
            await act(async () =>
                view.dom.dispatchEvent(up as unknown as Event)
            );
            assert(view.state.selection.eq(previous));
            assert.deepEqual(writes, []);
            assert.equal(up.defaultPrevented, false);
            outside.remove();
        } finally {
            pending?.restore();
            t.mock.timers.reset();
        }
    });
}

it('keeps actual platform select-all through the first typed key on a formatted replacement owner', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    await f.render(
        h(CompleteRichTextEditor, {
            ref,
            identity: 'record-B',
            value: '**Stored B**\n\n[x] B task',
            onValueChange: (value) => writes.push(value),
        })
    );
    const { view } = await f.editor(ref);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
        await f.select(view, 1);
        await act(async () => t.mock.timers.tick(20));
        const mac = /Mac|iP(hone|[oa]d)/.test(f.window.navigator.platform);
        const selectAll = new f.window.KeyboardEvent('keydown', {
            key: 'a',
            code: 'KeyA',
            keyCode: 65,
            ctrlKey: !mac,
            metaKey: mac,
            bubbles: true,
            cancelable: true,
        });
        await act(async () =>
            view.dom.dispatchEvent(selectAll as unknown as Event)
        );
        assert.equal(selectAll.defaultPrevented, true);
        assert(view.state.selection instanceof AllSelection);
        const down = new f.window.KeyboardEvent('keydown', {
            key: 'X',
            code: 'KeyX',
            keyCode: 88,
            bubbles: true,
            cancelable: true,
        });
        const press = new f.window.KeyboardEvent('keypress', {
            key: 'X',
            code: 'KeyX',
            keyCode: 88,
            bubbles: true,
            cancelable: true,
        });
        // HappyDOM omits legacy charCode from the constructor. Supply only
        // that missing browser event property; the editor's input stays real.
        Object.defineProperty(press, 'charCode', { value: 88 });
        assert.equal(
            Object.getOwnPropertyDescriptor(press, 'charCode')?.value,
            88
        );
        await act(async () => {
            view.dom.dispatchEvent(down as unknown as Event);
            view.dom.dispatchEvent(press as unknown as Event);
        });
        assert.equal(press.defaultPrevented, true);
        assert.equal(view.state.doc.textContent, 'X');
        assert.deepEqual(writes, ['X']);
    } finally {
        t.mock.timers.reset();
    }
});

it('updates readonly accessibility metadata without importing a pending native caret', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const render = (readOnly = false) =>
        f.render(
            h(CompleteRichTextEditor, {
                ref,
                value: 'Alpha Beta',
                readOnly,
                ariaInvalid: readOnly,
                onValueChange: (value) => writes.push(value),
            })
        );
    await render();
    const { view } = await f.editor(ref);
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let pending: ReturnType<typeof deferNativeSelectionChanges> | undefined;
    try {
        await f.select(view, 4);
        await act(async () => t.mock.timers.tick(20));
        pending = deferNativeSelectionChanges(t, f.document);
        const selection = f.document.getSelection();
        assert(selection);
        const caret = view.domAtPos(3);
        await act(async () => selection.collapse(caret.node, caret.offset));
        await render(true);
        assert.equal(view.editable, false);
        assert.equal(view.dom.getAttribute('aria-invalid'), 'true');
        assert.equal(view.state.selection.head, 4);
        assert.equal(view.state.doc.textContent, 'Alpha Beta');
        assert.deepEqual(writes, []);
    } finally {
        pending?.restore();
        t.mock.timers.reset();
    }
});

for (const transition of ['owner', 'policy'] as const) {
    it(`aborts captured-view attributes when native selection publication replaces its ${transition}`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        let replaceOwner: (() => void) | undefined;
        function OwnedEditor() {
            const [owner, setOwner] = useState(1);
            replaceOwner = () => setOwner(2);
            return h(CompleteRichTextEditor, {
                ref,
                identity: String(owner),
                ariaInvalid: false,
                value: owner === 1 ? 'Original details' : 'Successor document',
                onValueChange: (value) => writes.push(value),
            });
        }
        await f.render(h(OwnedEditor));
        const editor = await f.editor(ref);
        const { view } = editor;
        t.mock.timers.enable({ apis: ['setTimeout'] });
        try {
            await f.select(view, 4);
            await act(async () => t.mock.timers.tick(20));
        } finally {
            t.mock.timers.reset();
        }
        const publish = view.props.dispatchTransaction,
            replace = replaceOwner;
        assert(publish);
        assert(replace);
        view.setProps({
            dispatchTransaction(transaction) {
                publish.call(view, transaction);
                if (transaction.selectionSet && !transaction.docChanged) {
                    if (transition === 'owner') flushSync(replace);
                    else view.setProps({ editable: () => false });
                }
            },
        });
        const pending = deferNativeSelectionChanges(t, f.document);
        try {
            const selection = f.document.getSelection();
            assert(selection);
            const caret = view.domAtPos(3);
            await act(async () => selection.collapse(caret.node, caret.offset));
            const { setEditorAttributes } = await import(
                '../src/react/completeRichTextRuntime.js'
            );
            await act(async () =>
                setEditorAttributes(editor, { 'aria-invalid': 'true' })
            );
            assert.deepEqual(writes, []);
            if (transition === 'owner') {
                const successor = await f.editor(ref);
                assert.notEqual(successor, editor);
                assert.equal(view.isDestroyed, true);
                assert.equal(
                    successor.view.state.doc.textContent,
                    'Successor document'
                );
                assert.equal(
                    successor.view.dom.getAttribute('aria-invalid'),
                    'false'
                );
            } else {
                assert.equal(ref.current, editor);
                assert.equal(view.editable, false);
                assert.equal(view.dom.getAttribute('aria-invalid'), 'false');
            }
        } finally {
            pending.restore();
        }
    });
}

it('retains reverse navigation ranges and equal-caret stored marks', async (t) => {
    const f = await completeRichTextFixture(t);
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    // Capture the real editor's mount timers before its Prism plugin schedules
    // metadata initialization; drain them before asserting state identity.
    t.mock.timers.enable({ apis: ['setTimeout'] });
    t.after(() => t.mock.timers.reset());
    await f.render(
        h(CompleteRichTextEditor, {
            ref,
            value: 'Alpha Beta',
            onValueChange: (value) => writes.push(value),
        })
    );
    const { view } = await f.editor(ref);
    let pending: ReturnType<typeof deferNativeSelectionChanges> | undefined;
    try {
        await f.select(view, 1);
        await act(async () => t.mock.timers.tick(20));
        pending = deferNativeSelectionChanges(t, f.document);
        const selection = f.document.getSelection();
        assert(selection);
        const anchor = view.domAtPos(9),
            head = view.domAtPos(3);
        await act(async () =>
            selection.setBaseAndExtent(
                anchor.node,
                anchor.offset,
                head.node,
                head.offset
            )
        );
        const up = new f.window.KeyboardEvent('keyup', {
            key: 'ArrowLeft',
            shiftKey: true,
            bubbles: true,
            cancelable: true,
        });
        await act(async () => view.dom.dispatchEvent(up as unknown as Event));
        assert.equal(view.state.selection.anchor, 9);
        assert.equal(view.state.selection.head, 3);
        assert.equal(up.defaultPrevented, false);
        await act(async () => pending!.release());
        await f.select(view, 3);
        await act(async () =>
            view.dispatch(
                view.state.tr.setStoredMarks([
                    view.state.schema.marks.strong!.create(),
                ])
            )
        );
        const previous = view.state;
        await act(async () =>
            view.dom.dispatchEvent(
                new f.window.KeyboardEvent('keyup', {
                    key: 'ArrowLeft',
                    bubbles: true,
                    cancelable: true,
                }) as unknown as Event
            )
        );
        assert.equal(view.state, previous);
        assert.equal(view.state.storedMarks?.[0]?.type.name, 'strong');
        assert.deepEqual(writes, []);
    } finally {
        pending?.restore();
        t.mock.timers.reset();
    }
});

for (const blocked of ['unfocused', 'non-navigation'] as const) {
    it(`declines native caret import for ${blocked} keyup`, async (t) => {
        const f = await completeRichTextFixture(t);
        const ref = createRef<NativeRichTextEditorHandle>();
        const writes: string[] = [];
        await f.render(
            h(CompleteRichTextEditor, {
                ref,
                value: 'Alpha Beta',
                onValueChange: (value) => writes.push(value),
            })
        );
        const { view } = await f.editor(ref);
        t.mock.timers.enable({ apis: ['setTimeout'] });
        let pending: ReturnType<typeof deferNativeSelectionChanges> | undefined;
        try {
            await f.select(view, 4);
            await act(async () => t.mock.timers.tick(20));
            pending = deferNativeSelectionChanges(t, f.document);
            if (blocked === 'unfocused') await act(async () => view.dom.blur());
            const selection = f.document.getSelection();
            assert(selection);
            const caret = view.domAtPos(3);
            await act(async () => selection.collapse(caret.node, caret.offset));
            const previous = view.state.selection;
            const up = new f.window.KeyboardEvent('keyup', {
                key: blocked === 'non-navigation' ? 'z' : 'ArrowLeft',
                bubbles: true,
                cancelable: true,
            });
            await act(async () =>
                view.dom.dispatchEvent(up as unknown as Event)
            );
            assert(view.state.selection.eq(previous));
            assert.equal(up.defaultPrevented, false);
            assert.deepEqual(writes, []);
        } finally {
            pending?.restore();
            t.mock.timers.reset();
        }
    });
}

// UNAPPLIED conditional-focus proposal. DOM range changes below model browser
// ordering in the real editor; they are not trusted keyboard/pointer acceptance.
async function focusWitnessProposalFixture(
    t: TestContext,
    initial = 'Alpha Beta'
) {
    const f = await completeRichTextFixture(t);
    // Timers enabled after mounting cannot control already-scheduled native
    // Prism metadata updates, which would invalidate a later state baseline.
    // Own mount-time Prism/focus timers; cleanup is registered before mounting.
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const ref = createRef<NativeRichTextEditorHandle>();
    const writes: string[] = [];
    const onValueChange = (value: string) => writes.push(value);
    const render = (overrides: Partial<CompleteRichTextEditorProps> = {}) =>
        f.render(
            h(
                'section',
                null,
                h(
                    'button',
                    { type: 'button', id: 'witness-neighbor' },
                    'Neighbor'
                ),
                h(CompleteRichTextEditor, {
                    ref,
                    identity: 'witness:A',
                    value: initial,
                    onValueChange,
                    ...overrides,
                })
            )
        );
    let pending: ReturnType<typeof deferNativeSelectionChanges> | undefined;
    let cleaned = false;
    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        pending?.restore();
        t.mock.timers.reset();
    };
    t.after(cleanup);
    await render();
    const editor = await f.editor(ref);
    const { view } = editor;
    const neighbor =
        f.container.querySelector<HTMLButtonElement>('#witness-neighbor');
    assert(neighbor);
    await f.select(view, 3);
    await act(async () => t.mock.timers.tick(20));
    pending = deferNativeSelectionChanges(t, f.document);
    const nativeAt = async (position: number) => {
        const native = f.document.getSelection();
        assert(native);
        const point = view.domAtPos(position);
        await act(async () => native.collapse(point.node, point.offset));
    };
    return {
        f,
        ref,
        editor,
        view,
        writes,
        render,
        neighbor,
        pending,
        nativeAt,
        cleanup,
        blur: () => act(async () => neighbor.focus()),
        focus: () => act(async () => view.dom.focus()),
    };
}

function assertWitnessNativePosition(
    view: Awaited<ReturnType<typeof focusWitnessProposalFixture>>['view'],
    document: Document,
    expected: number
) {
    const native = document.getSelection();
    assert(native?.anchorNode);
    assert(native.focusNode);
    assert.equal(native.rangeCount, 1);
    assert.equal(native.isCollapsed, true);
    assert.equal(
        view.posAtDOM(native.anchorNode, native.anchorOffset),
        expected
    );
    assert.equal(view.posAtDOM(native.focusNode, native.focusOffset), expected);
}

function proposalPointer(window: Window, type: string, pointerId: number) {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'pointerId', { value: pointerId });
    return event as unknown as Event;
}

for (const route of ['programmatic', 'Tab'] as const) {
    it(`focus witness: conditionally restores a witnessed retained caret for ${route} focus without a transaction`, async (t) => {
        const x = await focusWitnessProposalFixture(t);
        try {
            const doc = x.view.state.doc;
            const model = x.view.state.selection;
            await x.blur();
            assert.equal(x.f.document.activeElement, x.neighbor);
            if (route === 'Tab')
                await act(async () =>
                    x.neighbor.dispatchEvent(
                        new x.f.window.KeyboardEvent('keydown', {
                            key: 'Tab',
                            keyCode: 9,
                            bubbles: true,
                            cancelable: true,
                        }) as unknown as Event
                    )
                );
            // Model a native focus-created collapse, without a model command.
            await x.nativeAt(1);
            assert.equal(x.view.state.selection, model);
            await x.focus();
            assertWitnessNativePosition(x.view, x.f.document, 3);
            assert.equal(x.view.state.selection, model);
            assert.equal(x.view.state.doc, doc);
            assert.equal(x.ref.current, x.editor);
            assert.equal(
                x.view.dom.classList.contains('ProseMirror-focused'),
                true
            );
            assert.deepEqual(x.writes, []);
            await act(async () =>
                x.view.dispatch(x.view.state.tr.insertText('Z'))
            );
            assert.equal(x.view.state.doc.textContent, 'AlZpha Beta');
            assert.deepEqual(x.writes, ['AlZpha Beta']);
        } finally {
            x.cleanup();
        }
    });
}

it('focus witness: allows ordinary outside-pointer blur without treating Neighbor as an editor gesture', async (t) => {
    const x = await focusWitnessProposalFixture(t);
    try {
        await act(async () =>
            x.neighbor.dispatchEvent(
                new x.f.window.MouseEvent('mousedown', {
                    bubbles: true,
                }) as unknown as Event
            )
        );
        await x.blur();
        await act(async () =>
            x.neighbor.dispatchEvent(
                new x.f.window.MouseEvent('mouseup', {
                    bubbles: true,
                }) as unknown as Event
            )
        );
        await x.nativeAt(1);
        await x.focus();
        assertWitnessNativePosition(x.view, x.f.document, 3);
        assert.deepEqual(x.writes, []);
    } finally {
        x.cleanup();
    }
});

for (const route of ['pointer-to-start', 'Home-before-blur'] as const) {
    it(`focus witness: refuses a witness for pending ${route} native intent before blur`, async (t) => {
        const x = await focusWitnessProposalFixture(t);
        try {
            if (route === 'pointer-to-start') {
                await act(async () =>
                    x.view.dom.dispatchEvent(
                        new x.f.window.MouseEvent('mousedown', {
                            bubbles: true,
                        }) as unknown as Event
                    )
                );
                await act(async () =>
                    x.view.dom.dispatchEvent(
                        new x.f.window.MouseEvent('mouseup', {
                            bubbles: true,
                        }) as unknown as Event
                    )
                );
            } else
                await act(async () =>
                    x.view.dom.dispatchEvent(
                        new x.f.window.KeyboardEvent('keydown', {
                            key: 'Home',
                            keyCode: 36,
                            bubbles: true,
                            cancelable: true,
                        }) as unknown as Event
                    )
                );
            await x.nativeAt(1);
            assert.equal(x.view.state.selection.head, 3);
            await x.blur();
            await x.focus();
            assertWitnessNativePosition(x.view, x.f.document, 1);
            assert.equal(x.view.state.selection.head, 3);
            assert.deepEqual(x.writes, []);
        } finally {
            x.cleanup();
        }
    });
}

it('focus witness: cancels a witness on an observed contained native selection change while blurred', async (t) => {
    const x = await focusWitnessProposalFixture(t);
    try {
        await x.blur();
        await x.nativeAt(1);
        // Deliver the real external selectionchange listener while still blurred.
        await act(async () => x.pending.release());
        assert.equal(x.f.document.activeElement, x.neighbor);
        await x.focus();
        assertWitnessNativePosition(x.view, x.f.document, 1);
        assert.equal(x.view.state.selection.head, 3);
        assert.deepEqual(x.writes, []);
    } finally {
        x.cleanup();
    }
});

it('focus witness: captures descendant pointer intent before an early focus and NodeView stopEvent', async (t) => {
    const x = await focusWitnessProposalFixture(t, 'Alpha Beta\n\n[x] Task');
    try {
        const child = x.view.dom.querySelector<HTMLInputElement>(
            'input[type=checkbox]'
        );
        assert(child);
        await x.blur();
        await x.nativeAt(1);
        child.addEventListener(
            'mousedown',
            (event) => {
                event.preventDefault();
                event.stopPropagation();
                x.view.dom.focus();
            },
            { once: true }
        );
        await act(async () =>
            child.dispatchEvent(
                new x.f.window.MouseEvent('mousedown', {
                    bubbles: true,
                    cancelable: true,
                }) as unknown as Event
            )
        );
        assertWitnessNativePosition(x.view, x.f.document, 1);
        assert.equal(x.view.state.selection.head, 3);
        assert.deepEqual(x.writes, []);
    } finally {
        x.cleanup();
    }
});

for (const route of [
    'active-before-blur',
    'canceled-after-blur',
    'multiple-active',
] as const) {
    it(`focus witness: conservatively refuses ${route} editor pointer provenance`, async (t) => {
        const x = await focusWitnessProposalFixture(t);
        try {
            if (route === 'canceled-after-blur') await x.blur();
            await act(async () =>
                x.view.dom.dispatchEvent(
                    proposalPointer(x.f.window, 'pointerdown', 7)
                )
            );
            if (route === 'multiple-active') {
                await act(async () =>
                    x.view.dom.dispatchEvent(
                        proposalPointer(x.f.window, 'pointerdown', 8)
                    )
                );
                await act(async () =>
                    x.neighbor.dispatchEvent(
                        proposalPointer(x.f.window, 'pointerup', 7)
                    )
                );
            }
            if (route !== 'canceled-after-blur') await x.blur();
            await act(async () =>
                x.neighbor.dispatchEvent(
                    proposalPointer(x.f.window, 'pointercancel', 7)
                )
            );
            await act(async () =>
                x.neighbor.dispatchEvent(
                    proposalPointer(x.f.window, 'pointerup', 8)
                )
            );
            await x.nativeAt(1);
            await x.focus();
            assertWitnessNativePosition(x.view, x.f.document, 1);
            assert.equal(x.view.state.selection.head, 3);
            assert.deepEqual(x.writes, []);
        } finally {
            x.cleanup();
        }
    });
}

it('focus witness: keeps multi-touch refusal after only one touch ends', async (t) => {
    const x = await focusWitnessProposalFixture(t);
    const touch = (type: string, changed: number[], remaining: number[]) => {
        const event = new x.f.window.Event(type, {
            bubbles: true,
            cancelable: true,
        });
        Object.defineProperties(event, {
            changedTouches: {
                value: changed.map((identifier) => ({ identifier })),
            },
            touches: { value: remaining.map((identifier) => ({ identifier })) },
        });
        return event as unknown as Event;
    };
    try {
        await act(async () =>
            x.view.dom.dispatchEvent(touch('touchstart', [1, 2], [1, 2]))
        );
        await act(async () =>
            x.neighbor.dispatchEvent(touch('touchend', [1], [2]))
        );
        await x.blur();
        await act(async () =>
            x.neighbor.dispatchEvent(touch('touchcancel', [2], []))
        );
        await x.nativeAt(1);
        await x.focus();
        assertWitnessNativePosition(x.view, x.f.document, 1);
        assert.equal(x.view.state.selection.head, 3);
        assert.deepEqual(x.writes, []);
    } finally {
        x.cleanup();
    }
});

it('focus witness: refuses nested-control focus without consuming it as root editor focus', async (t) => {
    const x = await focusWitnessProposalFixture(t, 'Alpha Beta\n\n[x] Task');
    try {
        const child = x.view.dom.querySelector<HTMLInputElement>(
            'input[type=checkbox]'
        );
        assert(child);
        await x.blur();
        await act(async () => child.focus());
        await x.nativeAt(1);
        await x.focus();
        assertWitnessNativePosition(x.view, x.f.document, 1);
        assert.equal(x.view.state.selection.head, 3);
        assert.deepEqual(x.writes, []);
    } finally {
        x.cleanup();
    }
});

for (const policy of [
    'readonly',
    'composition',
    'AllSelection',
    'NodeSelection',
    'range',
] as const) {
    it(`focus witness: keeps ${policy} outside conditional focus restoration`, async (t) => {
        const x = await focusWitnessProposalFixture(t);
        try {
            if (policy === 'readonly') await x.render({ readOnly: true });
            else if (policy === 'composition')
                await act(async () =>
                    x.view.dom.dispatchEvent(
                        new x.f.window.CompositionEvent('compositionstart', {
                            bubbles: true,
                        }) as unknown as Event
                    )
                );
            else if (policy === 'AllSelection' || policy === 'NodeSelection')
                await act(async () =>
                    x.view.dispatch(
                        x.view.state.tr.setSelection(
                            policy === 'AllSelection'
                                ? new AllSelection(x.view.state.doc)
                                : NodeSelection.create(x.view.state.doc, 0)
                        )
                    )
                );
            else await x.f.select(x.view, 3, 5);
            const previous = x.view.state.selection;
            await x.blur();
            await x.nativeAt(1);
            await x.focus();
            assert(x.view.state.selection.eq(previous));
            assertWitnessNativePosition(x.view, x.f.document, 1);
            assert.deepEqual(x.writes, []);
        } finally {
            x.cleanup();
        }
    });
}

for (const replacement of [
    'selection',
    'document',
    'readonly-roundtrip',
] as const) {
    it(`focus witness: invalidates a blur witness on ${replacement} replacement`, async (t) => {
        const x = await focusWitnessProposalFixture(t);
        try {
            await x.blur();
            if (replacement === 'selection')
                await act(async () =>
                    x.view.dispatch(
                        x.view.state.tr.setSelection(
                            prosemirrorState.TextSelection.create(
                                x.view.state.doc,
                                4
                            )
                        )
                    )
                );
            else if (replacement === 'document')
                await act(async () =>
                    x.view.dispatch(x.view.state.tr.insertText('X', 3))
                );
            else {
                await x.render({ readOnly: true });
                await x.render({ readOnly: false });
            }
            const before = x.view.state;
            const writes = [...x.writes];
            await x.nativeAt(1);
            await x.focus();
            assertWitnessNativePosition(x.view, x.f.document, 1);
            assert.equal(x.view.state.doc, before.doc);
            assert(x.view.state.selection.eq(before.selection));
            assert.deepEqual(x.writes, writes);
        } finally {
            x.cleanup();
        }
    });
}

it('focus witness: retires the witness with its exact owner without leaking to a successor', async (t) => {
    const x = await focusWitnessProposalFixture(t);
    try {
        await x.blur();
        const old = x.view;
        await x.render({ identity: 'witness:B', value: 'Successor document' });
        const successor = await x.f.editor(x.ref);
        assert.notEqual(successor, x.editor);
        assert.equal(old.isDestroyed, true);
        assert.equal(old.dom.isConnected, false);
        const view = successor.view;
        await act(async () =>
            view.dispatch(
                view.state.tr.setSelection(
                    prosemirrorState.TextSelection.create(view.state.doc, 3)
                )
            )
        );
        const point = view.domAtPos(1);
        const native = x.f.document.getSelection();
        assert(native);
        await act(async () => native.collapse(point.node, point.offset));
        await act(async () =>
            old.dom.dispatchEvent(
                proposalPointer(x.f.window, 'pointerdown', 99)
            )
        );
        await act(async () => view.dom.focus());
        assertWitnessNativePosition(view, x.f.document, 1);
        assert.equal(view.state.selection.head, 3);
        assert.equal(view.state.doc.textContent, 'Successor document');
        assert.deepEqual(x.writes, []);
    } finally {
        x.cleanup();
    }
});

// Known indistinguishable history, intentionally NOT claimed as a negative pass:
// a native range-set to start while blurred followed by focus in the same task
// before selectionchange is delivered has the same observations as browser focus
// collapse. This proposal implements retained-caret focus policy only.

it('focus witness: keeps active legacy mouse buttons separate until each matching release', async (t) => {
    const x = await focusWitnessProposalFixture(t);
    try {
        for (const button of [0, 2])
            await act(async () =>
                x.view.dom.dispatchEvent(
                    new x.f.window.MouseEvent('mousedown', {
                        button,
                        bubbles: true,
                    }) as unknown as Event
                )
            );
        await act(async () =>
            x.neighbor.dispatchEvent(
                new x.f.window.MouseEvent('mouseup', {
                    button: 2,
                    bubbles: true,
                }) as unknown as Event
            )
        );
        await x.blur();
        await act(async () =>
            x.neighbor.dispatchEvent(
                new x.f.window.MouseEvent('mouseup', {
                    button: 0,
                    bubbles: true,
                }) as unknown as Event
            )
        );
        await x.nativeAt(1);
        await x.focus();
        assertWitnessNativePosition(x.view, x.f.document, 1);
        assert.equal(x.view.state.selection.head, 3);
        assert.deepEqual(x.writes, []);
    } finally {
        x.cleanup();
    }
});

it('focus witness: retains current stored marks through witnessed model-to-DOM focus restoration', async (t) => {
    const x = await focusWitnessProposalFixture(t);
    try {
        await act(async () =>
            x.view.dispatch(
                x.view.state.tr.addStoredMark(
                    x.view.state.schema.marks.strong!.create()
                )
            )
        );
        const previous = x.view.state;
        await x.blur();
        await x.nativeAt(1);
        await x.focus();
        assertWitnessNativePosition(x.view, x.f.document, 3);
        assert.equal(x.view.state, previous);
        assert.equal(x.view.state.storedMarks, previous.storedMarks);
        assert.equal(x.view.state.storedMarks?.[0]?.type.name, 'strong');
        assert.deepEqual(x.writes, []);
    } finally {
        x.cleanup();
    }
});
