import {
    createElement as h,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
    type MouseEvent,
    type PointerEvent,
    type ReactElement,
} from 'react';
import {
    createSidePanelNavigationCore,
    type PortalSidePanelNavigationFrame,
    type PortalSidePanelNavigationHost,
    type PortalSidePanelNavigationRequest,
} from '../ui/portalSidePanelNavigationCore.js';
import { createSidePanelNavigationFocus } from '../ui/portalSidePanelNavigationFocus.js';

export type {
    PortalSidePanelNavigationFrame,
    PortalSidePanelNavigationRequest,
} from '../ui/portalSidePanelNavigationCore.js';

export type PortalSidePanelNavigationProps = {
    /** The accepted linked-record side panel. Use null for a direct URL. */
    frame: PortalSidePanelNavigationFrame | null;
    labels: Readonly<{ previous: string; next: string; group?: string }>;
    /** Decorative button icons. Existing labels remain the accessible names. */
    icons?: Readonly<{ previous: ReactElement; next: ReactElement }>;
} & PortalSidePanelNavigationHost;

type Direction = PortalSidePanelNavigationRequest['type'];
type Press = { placement: object; direction: Direction };
const useCommitEffect =
    typeof document === 'undefined' ? useEffect : useLayoutEffect;

/** Previous/Next intentions for the host-owned linked-record side panel. */
export function PortalSidePanelNavigation({
    frame,
    labels,
    icons,
    isCurrent,
    confirmDismissal,
    openAdjacent,
}: PortalSidePanelNavigationProps): ReactElement | null {
    const token = frame?.ownerToken;
    const sourceExtensionSessionId = frame?.sourceExtensionSessionId;
    const sourceRecordId = frame?.sourceRecordId;
    const previous = frame?.previousRecordId ?? null;
    const next = frame?.nextRecordId ?? null;
    const placement = useMemo(
        () => ({}),
        [token, sourceExtensionSessionId, sourceRecordId, previous, next]
    );
    const pointerPress = useRef<Press | null>(null);
    const keyboardPress = useRef<Press | null>(null);
    const [gate] = useState(createSidePanelNavigationCore);
    const [focus] = useState(createSidePanelNavigationFocus);
    const previousButton = useRef<HTMLButtonElement>(null);
    const nextButton = useRef<HTMLButtonElement>(null);
    const current = useRef<
        | (PortalSidePanelNavigationHost & {
              placement: object;
          })
        | null
    >(null);

    useCommitEffect(() => {
        current.current = {
            placement,
            isCurrent,
            confirmDismissal,
            openAdjacent,
        };
        return () => {
            current.current = null;
        };
    }, [placement, isCurrent, confirmDismissal, openAdjacent]);
    useCommitEffect(() => () => gate.retire(), [gate, placement]);
    useCommitEffect(() => () => focus.clear(), [focus]);
    useCommitEffect(() => {
        focus.placed(
            placement,
            sourceExtensionSessionId,
            sourceRecordId,
            previous,
            next,
            previousButton.current,
            nextButton.current
        );
    }, [
        focus,
        placement,
        sourceExtensionSessionId,
        sourceRecordId,
        previous,
        next,
    ]);

    if (!token || !sourceExtensionSessionId || !sourceRecordId) return null;
    if (previous === null && next === null) return null;

    const activate = (
        type: Direction,
        recordId: string,
        focusSource: HTMLButtonElement | null
    ) => {
        let handoff: ReturnType<typeof focus.watch> | undefined;
        return gate.activate(
            {
                type,
                recordId,
                ownerToken: token,
                sourceRecordId,
                sourceExtensionSessionId,
            },
            () =>
                current.current?.placement === placement
                    ? current.current
                    : null,
            {
                start: focus.clear,
                opening(request) {
                    if (
                        focusSource &&
                        focusSource.ownerDocument.activeElement === focusSource
                    )
                        handoff = focus.watch(placement, request, focusSource);
                },
                opened: () => handoff?.succeed(),
                failed: () => handoff?.clear(),
            }
        );
    };

    const button = (direction: Direction, recordId: string | null) =>
        h(
            'button',
            {
                type: 'button',
                ref: direction === 'previous' ? previousButton : nextButton,
                disabled: recordId === null,
                'aria-label': icons ? labels[direction] : undefined,
                className: 'me-portal-side-panel-navigation__button',
                onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
                    if (event.isPrimary && event.button === 0)
                        pointerPress.current = { placement, direction };
                },
                onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => {
                    if (event.isPrimary) pointerPress.current = null;
                },
                onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
                    if (event.key !== ' ' && event.key !== 'Enter') return;
                    if (event.repeat) event.preventDefault();
                    else keyboardPress.current = { placement, direction };
                },
                onBlur: () => {
                    if (keyboardPress.current?.direction === direction)
                        keyboardPress.current = null;
                },
                onClick: (event: MouseEvent<HTMLButtonElement>) => {
                    const press =
                        event.detail === 0 ? keyboardPress : pointerPress;
                    const origin = press.current;
                    press.current = null;
                    if (
                        recordId === null ||
                        (origin &&
                            (origin.placement !== placement ||
                                origin.direction !== direction))
                    )
                        return;
                    void activate(
                        direction,
                        recordId,
                        event.detail === 0 && origin
                            ? event.currentTarget
                            : null
                    );
                },
            },
            icons
                ? h('span', { 'aria-hidden': true }, icons[direction])
                : labels[direction]
        );

    return h(
        'div',
        {
            'aria-label': labels.group,
            role: labels.group ? 'group' : undefined,
            className: 'me-portal-side-panel-navigation',
        },
        button('previous', previous),
        button('next', next)
    );
}
