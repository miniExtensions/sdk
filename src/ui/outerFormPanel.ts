export type OuterFormPanelDraft = {
    readonly revision: number;
    /** Version of local control input, including values the draft cannot read. */
    readonly rawRevision: number;
    readonly dirty: boolean;
};

export type OuterFormPanelOptions = {
    readonly card: HTMLFormElement;
    readonly title: string;
    readonly isCurrent: () => boolean;
    readonly readDraft: () => OuterFormPanelDraft | null;
    readonly canDismiss: () => boolean;
    readonly confirmClose: (signal: AbortSignal) => Promise<boolean>;
    readonly onClose: () => void;
    readonly onConfirmationError?: () => void;
};

export type OuterFormPanel = {
    mount(parent: HTMLElement): void;
    focusClose(): boolean;
    requestDismissal(
        trigger: HTMLButtonElement,
        accept: (isDraftCurrent: () => boolean) => void,
        signal?: AbortSignal
    ): Promise<void>;
    dispose(): void;
};

/** Present a host-owned Form without replacing its card, fields or draft. */
export function createOuterFormPanel(
    options: OuterFormPanelOptions
): OuterFormPanel {
    const { card } = options;
    const document = card.ownerDocument;
    const panel = document.createElement('section');
    panel.dataset.outerFormPanel = '';
    panel.className = 'mx-sdk-outer-form-panel';
    panel.setAttribute('aria-label', options.title);
    const close = document.createElement('button');
    close.dataset.outerFormPanelClose = '';
    close.textContent = 'Close';
    close.className = 'secondary';
    close.type = 'button';
    panel.append(close, card);
    let disposed = false;
    let pending: AbortController | null = null;

    const current = () =>
        !disposed &&
        panel.isConnected &&
        close.parentNode === panel &&
        card.parentNode === panel &&
        options.isCurrent();
    const focusTrigger = (trigger: HTMLButtonElement) => {
        if (
            !current() ||
            !panel.contains(trigger) ||
            trigger.disabled ||
            trigger.closest('[hidden],[inert]')
        )
            return false;
        trigger.focus({ preventScroll: true });
        return document.activeElement === trigger;
    };
    const sameDraft = (revision: number, rawRevision: number) => {
        if (!current()) return false;
        const live = options.readDraft();
        return live?.revision === revision && live.rawRevision === rawRevision;
    };
    const requestDismissal: OuterFormPanel['requestDismissal'] = async (
        trigger,
        accept,
        signal
    ) => {
        if (
            pending != null ||
            signal?.aborted ||
            !current() ||
            !panel.contains(trigger)
        )
            return;
        const attempt = new AbortController();
        pending = attempt;
        const abort = () => attempt.abort(signal?.reason);
        signal?.addEventListener('abort', abort, { once: true });
        try {
            if (!options.canDismiss()) return;
            // Escape starts inside the card. Moving focus can commit an
            // input's native change, so snapshot only after that blur.
            focusTrigger(trigger);
            if (attempt.signal.aborted || !current() || !options.canDismiss())
                return;
            const draft = options.readDraft();
            if (draft == null || !current()) return;
            const { dirty, revision, rawRevision } = draft;
            if (dirty) {
                let accepted: boolean;
                try {
                    accepted = await options.confirmClose(attempt.signal);
                } catch {
                    if (current()) options.onConfirmationError?.();
                    return;
                }
                if (attempt.signal.aborted) return;
                if (!accepted) {
                    focusTrigger(trigger);
                    return;
                }
                // A new invalid control value may trip the host's guard and
                // focus correction even when its raw revision changed.
                if (!current() || !options.canDismiss()) return;
            }
            const isDraftCurrent = () =>
                !attempt.signal.aborted &&
                !signal?.aborted &&
                sameDraft(revision, rawRevision);
            if (isDraftCurrent()) accept(isDraftCurrent);
        } finally {
            signal?.removeEventListener('abort', abort);
            pending = null;
        }
    };
    const dismiss = () => requestDismissal(close, options.onClose);
    close.addEventListener('click', () => void dismiss());
    panel.addEventListener('keydown', (event) => {
        if (
            event.key !== 'Escape' ||
            event.isComposing ||
            event.defaultPrevented
        )
            return;
        const Element = document.defaultView?.Element;
        if (
            Element &&
            event.target instanceof Element &&
            event.target.closest('dialog[open]')
        )
            return;
        event.preventDefault();
        void dismiss();
    });
    return {
        mount(parent) {
            if (!disposed && panel.parentNode !== parent) parent.append(panel);
        },
        focusClose: () => focusTrigger(close),
        requestDismissal,
        dispose() {
            if (disposed) return;
            disposed = true;
            // Detach first so the retired prompt cannot focus its old Close.
            panel.remove();
            pending?.abort();
        },
    };
}
