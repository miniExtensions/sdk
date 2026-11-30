import type { PortalSidePanelNavigationRequest } from './portalSidePanelNavigationCore.js';

type Handoff = {
    placement: object;
    source: HTMLButtonElement;
    request: PortalSidePanelNavigationRequest;
    destination: HTMLButtonElement | null;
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
                destination: null,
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
                    const destination = handoff.destination;
                    if (active !== handoff || !opened || !destination) return;
                    handoff.clear();
                    const focused = document.activeElement;
                    if (
                        source.isConnected &&
                        destination.isConnected &&
                        !destination.disabled &&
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
            recordId: string | undefined,
            previousRecordId: string | null,
            nextRecordId: string | null,
            previousButton: HTMLButtonElement | null,
            nextButton: HTMLButtonElement | null,
            restoreInterior = false
        ) {
            const handoff = active;
            if (!handoff || handoff.placement === placement) return;
            const fromNext = handoff.request.type === 'next';
            const reverseRecord = fromNext ? previousRecordId : nextRecordId;
            const reverse = fromNext ? previousButton : nextButton;
            const continued = fromNext ? nextButton : previousButton;
            const destination = handoff.source.disabled
                ? reverse
                : restoreInterior
                  ? continued
                  : null;
            if (
                handoff.destination !== null ||
                recordId !== handoff.request.recordId ||
                reverseRecord !== handoff.request.sourceRecordId ||
                !destination ||
                destination.disabled
            ) {
                handoff.clear();
                return;
            }
            handoff.destination = destination;
            handoff.apply();
        },
    };
}
