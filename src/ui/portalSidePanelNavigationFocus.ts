import type { PortalSidePanelNavigationRequest } from './portalSidePanelNavigationCore.js';

type TargetPlacement = {
    sessionId: string;
    previousRecordId: string | null;
    nextRecordId: string | null;
    previousButton: HTMLButtonElement;
    nextButton: HTMLButtonElement;
    group: HTMLElement;
    groupParent: ParentNode | null;
    destination: HTMLButtonElement;
};

type Handoff = {
    placement: object;
    source: HTMLButtonElement;
    request: PortalSidePanelNavigationRequest;
    target: TargetPlacement | null;
    succeed(): void;
    clear(): void;
    apply(): void;
};

/** Track only the keyboard focus still owned by an accepted neighboring open. */
export function createSidePanelNavigationFocus() {
    let active: Handoff | null = null;
    return {
        clear() {
            active?.clear();
        },
        watch(
            placement: object,
            request: PortalSidePanelNavigationRequest,
            source: HTMLButtonElement
        ): Handoff {
            const document = source.ownerDocument;
            const window = document.defaultView;
            let opened = false;
            const handoff: Handoff = {
                placement,
                source,
                request,
                target: null,
                succeed() {
                    opened = true;
                    handoff.apply();
                },
                clear() {
                    if (active !== handoff) return;
                    active = null;
                    document.removeEventListener('focusin', focusMoved, true);
                    document.removeEventListener(
                        'pointerdown',
                        handoff.clear,
                        true
                    );
                    window?.removeEventListener('blur', handoff.clear);
                },
                apply() {
                    const target = handoff.target;
                    if (active !== handoff || !opened || !target) return;
                    handoff.clear();
                    const { destination, group, groupParent } = target;
                    const { previousButton, nextButton } = target;
                    const focused = document.activeElement;
                    if (
                        group.ownerDocument === document &&
                        group.parentNode === groupParent &&
                        previousButton.isConnected &&
                        nextButton.isConnected &&
                        previousButton.parentElement === group &&
                        nextButton.parentElement === group &&
                        !destination.disabled &&
                        (source === destination || source.disabled) &&
                        (focused === source ||
                            focused === document.body ||
                            focused === document.documentElement)
                    )
                        destination.focus({ preventScroll: true });
                },
            };
            function focusMoved(event: FocusEvent) {
                if (
                    event.target !== source &&
                    event.target !== document.body &&
                    event.target !== document.documentElement
                )
                    handoff.clear();
            }
            active = handoff;
            document.addEventListener('focusin', focusMoved, true);
            document.addEventListener('pointerdown', handoff.clear, true);
            window?.addEventListener('blur', handoff.clear);
            return handoff;
        },
        placed(
            placement: object,
            sessionId: string | undefined,
            recordId: string | undefined,
            previousRecordId: string | null,
            nextRecordId: string | null,
            previousButton: HTMLButtonElement | null,
            nextButton: HTMLButtonElement | null,
            {
                restoreInterior = false,
                reparented = false,
            }: { restoreInterior?: boolean; reparented?: boolean } = {}
        ) {
            const handoff = active;
            if (!handoff) return;
            const target = handoff.target;
            if (handoff.placement === placement) {
                if (target || reparented) handoff.clear();
                return;
            }
            const fromNext = handoff.request.type === 'next';
            const reverseRecord = fromNext ? previousRecordId : nextRecordId;
            const reverse = fromNext ? previousButton : nextButton;
            const continued = fromNext ? nextButton : previousButton;
            const destination = handoff.source.disabled
                ? reverse
                : restoreInterior
                  ? continued
                  : null;
            const group = handoff.source.parentElement;
            if (
                !group ||
                !sessionId ||
                recordId !== handoff.request.recordId ||
                reverseRecord !== handoff.request.sourceRecordId ||
                continued !== handoff.source ||
                !previousButton ||
                !nextButton ||
                previousButton.parentElement !== group ||
                nextButton.parentElement !== group ||
                !destination ||
                destination.disabled
            ) {
                handoff.clear();
                return;
            }
            const groupParent = group.parentNode;
            if (target) {
                // A loading publication may change the owner without changing
                // the accepted session, neighbors or physical controls.
                if (
                    reparented ||
                    target.sessionId !== sessionId ||
                    target.previousRecordId !== previousRecordId ||
                    target.nextRecordId !== nextRecordId ||
                    target.previousButton !== previousButton ||
                    target.nextButton !== nextButton ||
                    target.group !== group ||
                    target.groupParent !== groupParent ||
                    target.destination !== destination
                )
                    handoff.clear();
                return;
            }
            handoff.target = {
                sessionId,
                previousRecordId,
                nextRecordId,
                previousButton,
                nextButton,
                group,
                groupParent,
                destination,
            };
            handoff.apply();
        },
    };
}
