import {
    createElement as h,
    useCallback,
    useEffect,
    type KeyboardEvent,
    type ReactElement,
    type ReactNode,
    type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import {
    DatePopover,
    DatePopoverAnchor,
    DatePopoverContent,
} from './datePopoverRuntime.js';
import { fieldHelpTabStops } from './fieldPresentation.js';

/** Optional portal/collision primitive, loaded only for an opened tooltip. */
export default function FieldTooltipPopup(props: {
    id: string;
    onReadyChange: (ready: boolean) => void;
    anchorRef: RefObject<HTMLButtonElement>;
    portalContainer?: ShadowRoot;
    onOpenChange: (open: boolean) => void;
    onMouseEnter: () => void;
    onMouseLeave: () => void;
    admitDescription?: () => boolean;
    keepOpenOnAnchorInteraction?: boolean;
    gridHeaderKeyboard?: boolean;
    formHelpKeyboard?: (anchor: HTMLButtonElement) => boolean;
    className?: string;
    children?: ReactNode;
}): ReactElement | null {
    const markReady = useCallback(
        (node: HTMLDivElement | null) => {
            props.onReadyChange(node != null);
        },
        [props.onReadyChange]
    );
    let admitted = false;
    try {
        admitted =
            props.admitDescription == null || props.admitDescription() === true;
    } catch {
        // A retired or unavailable host cannot mount delayed description media.
    }
    useEffect(() => {
        if (!admitted) props.onOpenChange(false);
    }, [admitted, props.onOpenChange]);
    if (!admitted) return null;
    const restoreGridHelpFocus = (popup: HTMLElement | null | undefined) => {
        const anchor = props.anchorRef.current;
        if (
            !props.gridHeaderKeyboard ||
            !anchor?.isConnected ||
            !popup?.contains(
                props.portalContainer?.activeElement ??
                    anchor.ownerDocument.activeElement
            )
        )
            return false;
        anchor.focus({ preventScroll: true });
        return true;
    };
    const handleTooltipKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Escape') {
            // The focused Grid help owns Escape even while the popover's
            // document dismissal handler is not ready.
            if (
                event.defaultPrevented ||
                !restoreGridHelpFocus(event.currentTarget)
            )
                return;
            event.preventDefault();
            event.stopPropagation();
            props.onOpenChange(false);
            return;
        }
        if (
            event.key !== 'Tab' ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.defaultPrevented
        )
            return;
        const anchor = props.anchorRef.current;
        if (
            !anchor ||
            (!props.gridHeaderKeyboard && !props.formHelpKeyboard?.(anchor))
        )
            return;
        const controls = fieldHelpTabStops(event.currentTarget);
        const boundary = event.shiftKey ? controls[0] : controls.at(-1);
        if (event.target !== boundary) return;
        anchor.focus({ preventScroll: true });
        if (
            !props.gridHeaderKeyboard &&
            anchor.ownerDocument.activeElement !== anchor
        )
            return;
        event.stopPropagation();
        if (event.shiftKey) {
            event.preventDefault();
        } else {
            // Remove the portal before native Tab advances from the anchor.
            flushSync(() => props.onOpenChange(false));
        }
    };
    return h(
        DatePopover,
        { open: true, onOpenChange: props.onOpenChange, modal: false },
        h(DatePopoverAnchor, { virtualRef: props.anchorRef }),
        h(
            DatePopoverContent,
            {
                id: props.id,
                container: props.portalContainer,
                role: 'tooltip',
                side: 'bottom',
                className: props.className ?? 'mx-sdk-field-tooltip-popup',
                onOpenAutoFocus: (event: Event) => event.preventDefault(),
                onCloseAutoFocus: (event: Event) => event.preventDefault(),
                onMouseEnter: props.onMouseEnter,
                onMouseLeave: props.onMouseLeave,
                onKeyDownCapture:
                    props.gridHeaderKeyboard || props.formHelpKeyboard
                        ? handleTooltipKeyDown
                        : undefined,
                onEscapeKeyDown: () => {
                    const root =
                        props.portalContainer ??
                        props.anchorRef.current?.ownerDocument;
                    restoreGridHelpFocus(root?.getElementById(props.id));
                    props.onOpenChange(false);
                },
                onInteractOutside: props.keepOpenOnAnchorInteraction
                    ? (event) => {
                          const anchor = props.anchorRef.current;
                          const Node = anchor?.ownerDocument.defaultView?.Node;
                          if (
                              Node &&
                              event.target instanceof Node &&
                              anchor?.contains(event.target)
                          ) {
                              event.preventDefault();
                          }
                      }
                    : undefined,
            },
            h('div', { ref: markReady }, props.children)
        )
    );
}
