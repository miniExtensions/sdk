import type { AdjacentChildNavigationInput } from './childNavigationCompatibility.js';

export type PortalSidePanelNavigationFrame = Readonly<{
    /** Replace on every accepted frame replacement, even when the record stays the same. */
    ownerToken: object;
    sourceExtensionSessionId: string;
    sourceRecordId: string;
    previousRecordId: string | null;
    nextRecordId: string | null;
}>;

export type PortalSidePanelNavigationRequest = AdjacentChildNavigationInput &
    Readonly<{
        ownerToken: object;
        sourceRecordId: string;
        signal: AbortSignal;
    }>;

export type PortalSidePanelNavigationHost = {
    /** Read the live admission for the source frame and exact neighbor. */
    isCurrent(request: PortalSidePanelNavigationRequest): boolean;
    /** Let the host's dismissal flow retain or discard its draft. */
    confirmDismissal(
        request: PortalSidePanelNavigationRequest
    ): boolean | Promise<boolean>;
    /** Resolve and open the exact neighbor. Recheck admission before applying a read. */
    openAdjacent(
        request: PortalSidePanelNavigationRequest
    ): void | Promise<void>;
};

type AttemptPresentation = {
    start(): void;
    opening(request: PortalSidePanelNavigationRequest): void;
    opened(): void;
    failed(): void;
};

/** One revocable attempt shared by the hosts' framework-specific controls. */
export function createSidePanelNavigationCore() {
    let pending: AbortController | null = null;
    return {
        retire(expected?: AbortSignal, beforeAbort?: () => void) {
            const retired = pending;
            if (!retired || (expected && retired.signal !== expected)) return;
            pending = null;
            beforeAbort?.();
            retired.abort();
        },
        async activate(
            input: Omit<PortalSidePanelNavigationRequest, 'signal'>,
            current: () => PortalSidePanelNavigationHost | null,
            presentation: AttemptPresentation
        ) {
            if (pending || !current()) return;
            const attempt = new AbortController();
            pending = attempt;
            const request = { ...input, signal: attempt.signal };
            const admitted = () => {
                const host = current();
                const held = () =>
                    !attempt.signal.aborted &&
                    pending === attempt &&
                    current() === host;
                return host && held() && host.isCurrent(request) && held()
                    ? host
                    : null;
            };
            try {
                presentation.start();
                const host = admitted();
                if (!host || (await host.confirmDismissal(request)) !== true)
                    return;
                const accepted = admitted();
                if (!accepted) return;
                presentation.opening(request);
                await accepted.openAdjacent(request);
                presentation.opened();
            } catch {
                presentation.failed();
            } finally {
                if (pending === attempt) pending = null;
                attempt.abort();
            }
        },
    };
}
