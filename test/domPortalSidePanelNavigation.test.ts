import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { Window } from 'happy-dom';
import { createDOMPortalSidePanelNavigation } from '../src/ui/domPortalSidePanelNavigation.js';
import type {
    PortalSidePanelNavigationFrame,
    PortalSidePanelNavigationHost,
    PortalSidePanelNavigationRequest,
} from '../src/ui/portalSidePanelNavigationCore.js';

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const frame = (
    sourceRecordId: string,
    previousRecordId: string | null,
    nextRecordId: string | null
): PortalSidePanelNavigationFrame => ({
    ownerToken: {},
    sourceExtensionSessionId: `Local session ${sourceRecordId}`,
    sourceRecordId,
    previousRecordId,
    nextRecordId,
});
const defer = <T>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((settle) => {
        resolve = settle;
    });
    return { resolve, promise };
};

function fixture(test: TestContext) {
    const window = new Window();
    const { document } = window;
    const adapter = createDOMPortalSidePanelNavigation({
        document: document as unknown as Document,
        labels: {
            previous: 'Previous record',
            next: 'Next record',
            group: 'Adjacent records',
        },
    });
    const shell = document.createElement('main');
    document.body.append(shell);
    let parent = document.createElement('form');
    shell.append(parent);
    let submits = 0;
    shell.addEventListener('submit', () => submits++);
    test.after(async () => {
        adapter.dispose();
        await window.happyDOM.close();
    });
    const mount = (
        offered: PortalSidePanelNavigationFrame,
        host: PortalSidePanelNavigationHost,
        replaceCard = false
    ) => {
        if (replaceCard) {
            parent = document.createElement('form');
            shell.replaceChildren(parent);
        }
        adapter.mount(parent as unknown as HTMLElement, offered, host);
    };
    const group = () =>
        shell.querySelector('[data-portal-side-panel-navigation]');
    const arrows = () => {
        const [previous, next] = shell.querySelectorAll('button');
        assert(previous instanceof window.HTMLButtonElement);
        assert(next instanceof window.HTMLButtonElement);
        return [previous, next] as const;
    };
    const activate = (
        button: ReturnType<typeof arrows>[number],
        keyboard = true
    ) => {
        if (keyboard)
            button.dispatchEvent(
                new window.KeyboardEvent('keydown', {
                    key: 'Enter',
                    bubbles: true,
                })
            );
        button.dispatchEvent(
            new window.MouseEvent('click', {
                bubbles: true,
                detail: keyboard ? 0 : 1,
            })
        );
    };
    return {
        adapter,
        document,
        window,
        shell,
        mount,
        group,
        arrows,
        activate,
        submits: () => submits,
    };
}

const refuse: PortalSidePanelNavigationHost = {
    isCurrent: () => true,
    confirmDismissal: () => false,
    openAdjacent: () => assert.fail('Unexpected adjacent open.'),
};

it('omits singleton controls and mounts localized, non-submitting boundary buttons', (test) => {
    const f = fixture(test);
    f.mount(frame('A', null, null), refuse);
    assert(f.group() === null);
    f.mount(frame('A', null, 'B'), refuse);
    assert.equal(f.group()?.getAttribute('role'), 'group');
    assert.equal(f.group()?.getAttribute('aria-label'), 'Adjacent records');
    const [previous, next] = f.arrows();
    assert.deepEqual(
        [previous.textContent, next.textContent],
        ['Previous record', 'Next record']
    );
    assert(previous.disabled);
    assert(!next.disabled);
    assert.equal(previous.type, 'button');
    assert.equal(next.type, 'button');
    assert.equal(previous.dataset.portalNavigationDirection, 'previous');
    assert.equal(next.dataset.portalNavigationDirection, 'next');
    f.mount(frame('A', null, null), refuse, true);
    assert(f.group() === null);
    assert(!previous.isConnected);
    assert.equal(f.submits(), 0);
});

for (const boundary of [false, true])
    it(`keeps keyboard focus across accepted replacement, boundary=${boundary}`, async (test) => {
        const f = fixture(test);
        const confirmation = defer<boolean>();
        const reading = defer<void>();
        const requests: PortalSidePanelNavigationRequest[] = [];
        const middle = frame('B', 'A', 'C');
        const host: PortalSidePanelNavigationHost = {
            isCurrent: (request) => request.ownerToken === middle.ownerToken,
            confirmDismissal: () => confirmation.promise,
            async openAdjacent(request) {
                requests.push(request);
                await reading.promise;
                assert.equal(request.signal.aborted, false);
                const target = frame('C', 'B', boundary ? null : 'D');
                f.mount(target, refuse, true);
                f.mount({ ...target, ownerToken: {} }, { ...refuse });
            },
        };
        f.mount(middle, host);
        const [previous, next] = f.arrows();
        next.focus();
        f.activate(next);
        f.activate(next);
        confirmation.resolve(true);
        await flush();
        assert.deepEqual(
            requests.map(({ type, recordId, sourceRecordId }) => ({
                type,
                recordId,
                sourceRecordId,
            })),
            [{ type: 'next', recordId: 'C', sourceRecordId: 'B' }]
        );
        reading.resolve();
        await flush();
        assert(f.arrows()[0] === previous && f.arrows()[1] === next);
        assert.equal(requests[0]?.signal.aborted, true);
        assert(f.document.activeElement === (boundary ? previous : next));
        assert.equal(f.submits(), 0);
    });

for (const attachBeforeAcknowledgement of [true, false])
    it(`uses the original detached target only if connected at acknowledgement, attach=${attachBeforeAcknowledgement}`, async (test) => {
        const f = fixture(test);
        const ready = defer<void>();
        const acknowledge = defer<void>();
        const card = f.document.createElement('section');
        f.mount(frame('A', null, 'B'), {
            ...refuse,
            confirmDismissal: () => true,
            async openAdjacent(request) {
                assert.equal(request.recordId, 'B');
                f.adapter.mount(
                    card as unknown as HTMLElement,
                    frame('B', 'A', null),
                    refuse
                );
                ready.resolve();
                await acknowledge.promise;
            },
        });
        const [previous, next] = f.arrows();
        next.focus();
        f.activate(next);
        await ready.promise;
        assert.equal(card.querySelector('button'), previous);
        assert(next.disabled && !previous.disabled);
        assert(!previous.isConnected);
        if (attachBeforeAcknowledgement) f.shell.append(card);
        assert.notEqual(f.document.activeElement, previous);
        acknowledge.resolve();
        await flush();
        assert.equal(
            f.document.activeElement === previous,
            attachBeforeAcknowledgement
        );
        if (!attachBeforeAcknowledgement) {
            f.shell.append(card);
            await flush();
            assert.notEqual(f.document.activeElement, previous);
        }
        assert.equal(f.submits(), 0);
    });

for (const outcome of [
    'same parent',
    'move and return',
    'detach and restore',
    'focus elsewhere',
])
    it(`keeps a pending destination only in its first target parent: ${outcome}`, async (test) => {
        const f = fixture(test);
        const ready = defer<void>();
        const acknowledge = defer<void>();
        const parent = f.document.createElement('form');
        const other = f.document.createElement('form');
        const outside = f.document.createElement('button');
        const target = frame('B', 'A', null);
        f.mount(frame('A', null, 'B'), {
            ...refuse,
            confirmDismissal: () => true,
            async openAdjacent(request) {
                assert.equal(request.recordId, 'B');
                f.adapter.mount(
                    parent as unknown as HTMLElement,
                    target,
                    refuse
                );
                ready.resolve();
                await acknowledge.promise;
            },
        });
        const [previous, next] = f.arrows();
        f.shell.append(parent, other);
        f.document.body.append(outside);
        next.focus();
        f.activate(next);
        await ready.promise;
        const group = f.group();
        assert(group && group.parentNode === parent);
        if (outcome === 'move and return') {
            f.adapter.mount(other as unknown as HTMLElement, target, refuse);
            assert.equal(group.parentNode, other);
        } else if (outcome === 'detach and restore') {
            group.remove();
            assert(!group.isConnected);
        } else if (outcome === 'focus elsewhere') {
            outside.focus();
        }
        f.adapter.mount(parent as unknown as HTMLElement, target, refuse);
        f.adapter.mount(
            parent as unknown as HTMLElement,
            { ...target, ownerToken: {} },
            refuse
        );
        assert.equal(group.parentNode, parent);
        assert.notEqual(f.document.activeElement, previous);
        acknowledge.resolve();
        await flush();
        assert.equal(
            f.document.activeElement === previous,
            outcome === 'same parent'
        );
        if (outcome === 'focus elsewhere')
            assert.equal(f.document.activeElement, outside);
        assert.equal(f.submits(), 0);
    });

it('preserves a native Cancel focus and never redirects a pointer activation', async (test) => {
    const f = fixture(test);
    const reading = defer<void>();
    let requests = 0;
    const host: PortalSidePanelNavigationHost = {
        isCurrent: () => true,
        confirmDismissal: () => ++requests > 1,
        async openAdjacent() {
            await reading.promise;
            f.mount(frame('C', 'B', null), refuse, true);
        },
    };
    f.mount(frame('B', 'A', 'C'), host);
    const [, next] = f.arrows();
    next.focus();
    f.activate(next);
    await flush();
    assert(f.document.activeElement === next);
    f.activate(next, false);
    await flush();
    const outside = f.document.createElement('button');
    f.document.body.append(outside);
    outside.focus();
    reading.resolve();
    await flush();
    assert(f.document.activeElement === outside);
    assert.equal(requests, 2);
});

it('cancels the exact read without releasing a successor on the same frame', async (test) => {
    const f = fixture(test);
    const first = defer<void>();
    const second = defer<void>();
    const requests: PortalSidePanelNavigationRequest[] = [];
    const host: PortalSidePanelNavigationHost = {
        isCurrent: () => true,
        confirmDismissal: () => true,
        async openAdjacent(request) {
            requests.push(request);
            if (request.type === 'next') {
                await first.promise;
            } else {
                await second.promise;
                assert(!request.signal.aborted);
                f.mount(frame('A', null, 'B'), refuse, true);
            }
        },
    };
    f.mount(frame('B', 'A', 'C'), host);
    const [previous, next] = f.arrows();
    next.focus();
    f.activate(next);
    await flush();
    const cancelled = requests[0];
    assert(cancelled);
    f.adapter.cancel(cancelled);
    assert(cancelled.signal.aborted);
    assert.deepEqual(f.arrows(), [previous, next]);

    previous.focus();
    f.activate(previous);
    await flush();
    const successor = requests[1];
    assert(successor);
    assert.deepEqual(
        requests.map(({ recordId }) => recordId),
        ['C', 'A']
    );
    f.adapter.cancel(cancelled);
    first.resolve();
    await flush();
    assert(!successor.signal.aborted);
    assert(f.document.activeElement === previous);
    f.activate(previous);
    await flush();
    assert.equal(requests.length, 2);

    second.resolve();
    await flush();
    assert(previous.disabled);
    assert(f.document.activeElement === next);
    assert.equal(f.submits(), 0);
});

it('rejects a stale press at a replacement frame and retires a held confirmation on clear', async (test) => {
    const f = fixture(test);
    const confirmation = defer<boolean>();
    const requests: PortalSidePanelNavigationRequest[] = [];
    const host: PortalSidePanelNavigationHost = {
        ...refuse,
        confirmDismissal(request) {
            requests.push(request);
            return confirmation.promise;
        },
    };
    f.mount(frame('B', 'A', 'C'), host);
    const [, next] = f.arrows();
    next.focus();
    next.dispatchEvent(
        new f.window.KeyboardEvent('keydown', { key: ' ', bubbles: true })
    );
    f.mount(frame('B', 'A', 'D'), host);
    next.dispatchEvent(
        new f.window.MouseEvent('click', { detail: 0, bubbles: true })
    );
    assert.equal(requests.length, 0);
    f.activate(next);
    assert.equal(requests[0]?.recordId, 'D');
    assert.equal(requests[0]?.signal.aborted, false);
    f.adapter.clear();
    assert.equal(requests[0]?.signal.aborted, true);
    confirmation.resolve(true);
    await flush();
    assert(f.group() === null);
});
