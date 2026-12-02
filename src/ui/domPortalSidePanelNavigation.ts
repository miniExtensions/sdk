import {
    createSidePanelNavigationCore,
    type PortalSidePanelNavigationFrame,
    type PortalSidePanelNavigationHost,
    type PortalSidePanelNavigationRequest,
} from './portalSidePanelNavigationCore.js';
import { createSidePanelNavigationFocus } from './portalSidePanelNavigationFocus.js';

export type DOMPortalSidePanelNavigation = {
    mount(
        parent: HTMLElement,
        frame: PortalSidePanelNavigationFrame,
        host: PortalSidePanelNavigationHost
    ): void;
    cancel(request: PortalSidePanelNavigationRequest): void;
    clear(): void;
    dispose(): void;
};

type Direction = PortalSidePanelNavigationRequest['type'];
type Press = { placement: object; direction: Direction };
type Placement = {
    identity: object;
    frame: PortalSidePanelNavigationFrame;
    host: PortalSidePanelNavigationHost;
};

/** Stable native buttons for successive host-owned linked-record panels. */
export function createDOMPortalSidePanelNavigation({
    document,
    labels,
}: {
    document: Document;
    labels: Readonly<{ previous: string; next: string; group?: string }>;
}): DOMPortalSidePanelNavigation {
    const gate = createSidePanelNavigationCore();
    const focus = createSidePanelNavigationFocus();
    const group = document.createElement('div');
    group.dataset.portalSidePanelNavigation = '';
    group.className = 'me-portal-side-panel-navigation';
    if (labels.group) {
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', labels.group);
    }
    let placement: Placement | null = null;
    let pointerPress: Press | null = null;
    let keyboardPress: Press | null = null;
    let disposed = false;
    const button = (direction: Direction) => {
        const node = document.createElement('button');
        node.type = 'button';
        node.dataset.portalNavigationDirection = direction;
        node.className = 'me-portal-side-panel-navigation__button';
        node.textContent = labels[direction];
        node.addEventListener('pointerdown', (event) => {
            if (placement && event.isPrimary && event.button === 0)
                pointerPress = { placement: placement.identity, direction };
        });
        node.addEventListener('pointercancel', (event) => {
            if (event.isPrimary) pointerPress = null;
        });
        node.addEventListener('keydown', (event) => {
            if (event.key !== ' ' && event.key !== 'Enter') return;
            if (event.repeat) event.preventDefault();
            else if (placement)
                keyboardPress = { placement: placement.identity, direction };
        });
        node.addEventListener('blur', () => {
            if (keyboardPress?.direction === direction) keyboardPress = null;
        });
        node.addEventListener('click', (event) => {
            const keyboard = event.detail === 0;
            const origin = keyboard ? keyboardPress : pointerPress;
            if (keyboard) keyboardPress = null;
            else pointerPress = null;
            const accepted = placement;
            if (
                !accepted ||
                (origin &&
                    (origin.placement !== accepted.identity ||
                        origin.direction !== direction))
            )
                return;
            const frame = accepted.frame;
            const recordId =
                direction === 'previous'
                    ? frame.previousRecordId
                    : frame.nextRecordId;
            if (recordId === null) return;
            let handoff: ReturnType<typeof focus.watch> | undefined;
            void gate.activate(
                {
                    type: direction,
                    recordId,
                    ownerToken: frame.ownerToken,
                    sourceRecordId: frame.sourceRecordId,
                    sourceExtensionSessionId: frame.sourceExtensionSessionId,
                },
                () =>
                    placement?.identity === accepted.identity &&
                    group.isConnected
                        ? placement.host
                        : null,
                {
                    start: focus.clear,
                    opening(request) {
                        if (
                            keyboard &&
                            origin &&
                            document.activeElement === node
                        )
                            handoff = focus.watch(
                                accepted.identity,
                                request,
                                node
                            );
                    },
                    opened: () => handoff?.succeed(),
                    failed: () => handoff?.clear(),
                }
            );
        });
        return node;
    };
    const previous = button('previous');
    const next = button('next');
    group.append(previous, next);
    const clear = () => {
        placement = null;
        gate.retire();
        focus.clear();
        group.remove();
    };
    return {
        mount(parent, frame, host) {
            if (disposed) return;
            if (frame.previousRecordId == null && frame.nextRecordId == null) {
                clear();
                return;
            }
            const before = placement;
            const stable =
                before &&
                before.frame.ownerToken === frame.ownerToken &&
                before.frame.sourceExtensionSessionId ===
                    frame.sourceExtensionSessionId &&
                before.frame.sourceRecordId === frame.sourceRecordId &&
                before.frame.previousRecordId === frame.previousRecordId &&
                before.frame.nextRecordId === frame.nextRecordId;
            const identity = stable ? before.identity : {};
            // Activate the successor before aborting an old task's signal.
            placement = { identity, frame: { ...frame }, host };
            if (!stable) gate.retire();
            previous.disabled = frame.previousRecordId == null;
            next.disabled = frame.nextRecordId == null;
            const reparented = group.parentNode !== parent;
            if (reparented) parent.append(group);
            if (!stable || reparented)
                focus.placed(
                    identity,
                    frame.sourceExtensionSessionId,
                    frame.sourceRecordId,
                    frame.previousRecordId,
                    frame.nextRecordId,
                    previous,
                    next,
                    { restoreInterior: true, reparented }
                );
        },
        cancel(request) {
            gate.retire(request.signal, focus.clear);
        },
        clear,
        dispose() {
            disposed = true;
            clear();
        },
    };
}
