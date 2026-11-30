import {
    createElement as h,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type CSSProperties,
    type MouseEvent,
    type ReactNode,
    type ReactElement,
    type SyntheticEvent,
} from 'react';
import moment from 'moment';
import {
    presentRecordComment,
    type RecordCommentsController,
} from '../ui/recordComments.js';
import { TextareaInput } from './TextareaInput.js';

export type RecordCommentsLabels = {
    title: string;
    refresh: string;
    empty: string;
    commented: string;
    addComment: string;
    send: string;
    older: string;
    loading: string;
    close: string;
};

/** Literal strings only; a host may supply its selected language unchanged. */
export const recordCommentsLabels: RecordCommentsLabels = {
    title: 'Comments',
    refresh: 'Refresh',
    empty: 'No comments on this record',
    commented: 'Commented',
    addComment: 'Add a comment',
    send: 'Send',
    older: 'Load older comments',
    loading: 'Loading',
    close: 'Close',
};

export type CompleteRecordCommentsProps = {
    controller: RecordCommentsController;
    labels: RecordCommentsLabels;
    className?: string;
    style?: CSSProperties;
    /** Uses the native Form layout and controls. */
    appearance?: 'native';
};

const useCommitEffect =
    typeof document === 'undefined' ? useEffect : useLayoutEffect;

function useCommentsView(controller: RecordCommentsController) {
    const state = useSyncExternalStore(
        controller.subscribe,
        controller.getSnapshot,
        controller.getSnapshot
    );
    const lease = useMemo(() => ({}), [controller]);
    const committed = useRef<object | null>(null);
    useCommitEffect(() => {
        committed.current = lease;
        void controller.start();
        return () => {
            if (committed.current === lease) committed.current = null;
        };
    }, [controller, lease]);
    return {
        state,
        act(action: () => unknown) {
            if (committed.current === lease) action();
        },
    };
}

function commentText(text: string, mentions: Record<string, string>) {
    return text.split(/@\[([^\]]+)\]/g).map((part, index) => {
        const known =
            index % 2 === 1 &&
            Object.prototype.hasOwnProperty.call(mentions, part);
        return h(
            'span',
            {
                key: index,
                className: known ? 'mx-sdk-comments-mention' : undefined,
            },
            known ? mentions[part] : index % 2 === 1 ? `@[${part}]` : part
        );
    });
}

function commentsIcon(path: string) {
    return h(
        'svg',
        { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true },
        h('path', { fillRule: 'evenodd', clipRule: 'evenodd', d: path })
    );
}

const refreshIconPath =
    'M4.755 10.059a7.5 7.5 0 0 1 12.548-3.364l1.903 1.903h-3.183a.75.75 0 1 0 0 1.5h4.992a.75.75 0 0 0 .75-.75V4.356a.75.75 0 0 0-1.5 0v3.18l-1.9-1.9A9 9 0 0 0 3.306 9.67a.75.75 0 1 0 1.45.388Zm15.408 3.352a.75.75 0 0 0-.919.53 7.5 7.5 0 0 1-12.548 3.364l-1.902-1.903h3.183a.75.75 0 0 0 0-1.5H2.984a.75.75 0 0 0-.75.75v4.992a.75.75 0 0 0 1.5 0v-3.18l1.9 1.9a9 9 0 0 0 15.059-4.035.75.75 0 0 0-.53-.918Z';
const closeIconPath =
    'M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25Zm-1.72 6.97a.75.75 0 1 0-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 1 0 1.06 1.06L12 13.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L13.06 12l1.72-1.72a.75.75 0 1 0-1.06-1.06L12 10.94l-1.72-1.72Z';

/** Full rows/composer/loading/error/paging UI; no host renderer injection. */
export function CompleteRecordComments(
    props: CompleteRecordCommentsProps
): ReactElement | null {
    const { appearance, controller, labels } = props;
    const { state, act } = useCommentsView(controller);
    const titleId = useId();
    const [composerOwner, setComposerOwner] = useState({
        controller,
        key: 0,
    });
    // Keep browser Undo scoped to the controller that owns the draft.
    if (composerOwner.controller !== controller)
        setComposerOwner({ controller, key: composerOwner.key + 1 });
    const retryFocus = useRef<HTMLButtonElement | null>(null);
    useCommitEffect(
        () => () => {
            retryFocus.current = null;
        },
        [controller]
    );
    useCommitEffect(() => {
        if (state.sending) return;
        const button = retryFocus.current;
        retryFocus.current = null;
        if (!state.sendError || !button?.isConnected || button.disabled) return;

        // Disabling a focused Send can move focus to the document body.
        // Leave focus alone when the user has already moved to another control.
        const document = button.ownerDocument;
        if (document.activeElement === document.body)
            button.focus({ preventScroll: true });
    }, [state.sending, state.sendError]);
    if (state.retired) return null;
    const loading =
        state.readStatus === 'idle' || state.readStatus === 'loading';
    let body: ReactNode;
    if (loading)
        body = h(
            'div',
            { role: 'status', 'data-testid': 'loading-component' },
            labels.loading
        );
    else if (state.readStatus === 'error')
        body = h('div', { role: 'alert' }, state.readError?.message);
    else
        body = h(
            'div',
            { className: 'mx-sdk-comments-history' },
            state.nextCursor != null
                ? h(
                      'button',
                      {
                          type: 'button',
                          disabled: state.loadingOlder,
                          onClick: () => act(() => controller.loadOlder()),
                      },
                      state.loadingOlder ? labels.loading : labels.older
                  )
                : null,
            state.olderError
                ? h('div', { role: 'alert' }, state.olderError.message)
                : null,
            state.history.length === 0
                ? h('p', { className: 'mx-sdk-comments-empty' }, labels.empty)
                : null,
            ...state.history.map((comment, index) => {
                const presentation = presentRecordComment(comment);
                // Older pages prepend rows. Count from the newest end to keep
                // the existing DOM, including repeated comment IDs, in place.
                const newestOffset = state.history.length - 1 - index;
                return h(
                    'article',
                    {
                        key: `${comment.id}-${newestOffset}`,
                        className: 'mx-sdk-comments-row',
                    },
                    h(
                        'div',
                        { className: 'mx-sdk-comments-author' },
                        presentation.author
                    ),
                    h(
                        'p',
                        { className: 'mx-sdk-comments-time' },
                        `${labels.commented} ${moment(comment.createdTime).locale('en').fromNow()}`
                    ),
                    h(
                        'div',
                        { className: 'mx-sdk-comments-text' },
                        commentText(presentation.text, presentation.mentions)
                    )
                );
            })
        );
    return h(
        'section',
        {
            className: ['mx-sdk-comments', props.className]
                .filter(Boolean)
                .join(' '),
            style: props.style,
            'aria-labelledby': titleId,
            'data-appearance': appearance,
        },
        h(
            'header',
            { className: 'mx-sdk-comments-header' },
            h('h2', { id: titleId }, labels.title),
            h(
                'button',
                {
                    type: 'button',
                    'aria-label': labels.refresh,
                    className: 'mx-sdk-comments-refresh',
                    disabled: loading,
                    onClick: () => act(() => controller.refresh()),
                },
                appearance === 'native'
                    ? commentsIcon(refreshIconPath)
                    : labels.refresh
            )
        ),
        h('div', { className: 'mx-sdk-comments-body' }, body),
        state.readStatus === 'ready' && !state.disableSending
            ? h(
                  'footer',
                  {
                      key: composerOwner.key,
                      className: 'mx-sdk-comments-footer',
                      // Keep the native textarea and its Undo history across paging.
                      hidden: state.loadingOlder,
                      style: state.loadingOlder
                          ? { display: 'none' }
                          : undefined,
                  },
                  h(TextareaInput, {
                      value: state.draft,
                      onChange: (event) =>
                          act(() => controller.setDraft(event.target.value)),
                      autoSize: { minRows: 2, maxRows: 5 },
                      disabled: state.sending || state.loadingOlder,
                      placeholder: labels.addComment,
                      'aria-label': labels.addComment,
                      autoComplete: 'off',
                  }),
                  h(
                      'button',
                      {
                          type: 'button',
                          className: 'mx-sdk-comments-send',
                          disabled:
                              state.sending ||
                              state.loadingOlder ||
                              state.draft.length === 0,
                          onClick: (event: MouseEvent<HTMLButtonElement>) => {
                              const button = event.currentTarget;
                              const keyboardActivation = event.detail === 0;
                              act(() => {
                                  const before = controller.getSnapshot();
                                  if (
                                      keyboardActivation &&
                                      !before.sending &&
                                      button.ownerDocument.activeElement ===
                                          button
                                  )
                                      retryFocus.current = button;
                                  void controller.send();
                                  if (
                                      !before.sending &&
                                      controller.getSnapshot() === before
                                  )
                                      retryFocus.current = null;
                              });
                          },
                      },
                      labels.send
                  ),
                  state.sendError
                      ? h('div', { role: 'alert' }, state.sendError.message)
                      : null
              )
            : null
    );
}

export type CompleteRecordCommentsDialogProps = CompleteRecordCommentsProps & {
    dismiss(): void;
    /** Stable invoker when the activation control is temporary, such as a menu. */
    returnFocusTo?: { readonly current: HTMLElement | null };
    reservedInlineEndWidth?: string;
    zIndex?: number;
};

type DialogEntry = { node: HTMLDialogElement; opener: Element | null };
const dialogStacks = new WeakMap<Document, DialogEntry[]>();

/** Native modal mechanics keep the SDK portable, SSR-safe and React 18/19-safe. */
export function CompleteRecordCommentsDialog(
    props: CompleteRecordCommentsDialogProps
): ReactElement | null {
    const retired = useSyncExternalStore(
        props.controller.subscribe,
        props.controller.getSnapshot,
        props.controller.getSnapshot
    ).retired;
    const node = useRef<HTMLDialogElement>(null);
    const dismiss = useRef(props.dismiss);
    useCommitEffect(() => {
        dismiss.current = props.dismiss;
    });
    useCommitEffect(() => {
        if (retired) return;
        const dialog = node.current;
        if (!dialog) return;
        const document = dialog.ownerDocument;
        const window = document.defaultView;
        const entry = {
            node: dialog,
            opener: props.returnFocusTo?.current ?? document.activeElement,
        };
        const stack = dialogStacks.get(document) ?? [];
        dialogStacks.set(document, stack);
        stack.push(entry);
        dialog.showModal();
        const controls = () =>
            Array.from(
                dialog.querySelectorAll<HTMLElement>(
                    'button:not(:disabled),textarea:not(:disabled),[tabindex="0"]'
                )
            );
        const top = () => stack[stack.length - 1] === entry;
        const keydown = (event: KeyboardEvent) => {
            if (!top() || event.isComposing) return;
            const target = document.activeElement?.closest(
                'dialog,[role="dialog"]'
            );
            if (target && target !== dialog) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (!event.repeat) dismiss.current();
            } else if (event.key === 'Tab') {
                const items = controls();
                const first = items[0];
                const last = items[items.length - 1];
                if (
                    first &&
                    last &&
                    (event.shiftKey
                        ? document.activeElement === first
                        : document.activeElement === last)
                ) {
                    event.preventDefault();
                    (event.shiftKey ? last : first).focus();
                }
            }
        };
        const focus = (event: FocusEvent) => {
            if (
                top() &&
                event.target instanceof (window?.Node ?? Node) &&
                !dialog.contains(event.target)
            )
                controls()[0]?.focus();
        };
        window?.addEventListener('keydown', keydown, true);
        document.addEventListener('focusin', focus);
        return () => {
            window?.removeEventListener('keydown', keydown, true);
            document.removeEventListener('focusin', focus);
            const wasTop = top();
            const index = stack.indexOf(entry);
            // A lower dialog can unmount before its successor. Preserve the
            // opener chain instead of later focusing that removed subtree.
            for (const successor of stack)
                if (successor.opener && dialog.contains(successor.opener))
                    successor.opener = entry.opener;
            if (index !== -1) stack.splice(index, 1);
            dialog.close();
            if (
                wasTop &&
                entry.opener instanceof (window?.HTMLElement ?? HTMLElement) &&
                entry.opener.isConnected
            )
                entry.opener.focus({ preventScroll: true });
        };
    }, [retired]);
    const style: CSSProperties & {
        '--mx-sdk-comments-reserved-inline-end'?: string;
    } = {
        ...props.style,
        zIndex: props.zIndex,
        '--mx-sdk-comments-reserved-inline-end': props.reservedInlineEndWidth,
    };
    if (retired) return null;
    return h(
        'dialog',
        {
            ref: node,
            'aria-label': props.labels.title,
            className: 'mx-sdk-comments-dialog',
            'data-appearance': props.appearance,
            style,
            onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
                event.preventDefault();
                event.stopPropagation();
                props.dismiss();
            },
        },
        h('div', {
            className: 'mx-sdk-comments-overlay',
            'aria-hidden': true,
            'data-testid': 'dialog-overlay-test-id',
            onClick: props.dismiss,
        }),
        h(
            'div',
            {
                className: 'mx-sdk-comments-panel',
                'data-testid': 'dialog-test-id',
            },
            h(CompleteRecordComments, props),
            h(
                'button',
                {
                    type: 'button',
                    className: 'mx-sdk-comments-close',
                    'aria-label': props.labels.close,
                    'data-testid': 'close-dialog',
                    onClick: props.dismiss,
                },
                props.appearance === 'native'
                    ? commentsIcon(closeIconPath)
                    : '×'
            )
        )
    );
}
