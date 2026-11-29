import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';
import { Window } from 'happy-dom';
import { createOuterFormPanel } from '../src/ui/outerFormPanel.js';

const flush = () => new Promise<void>((done) => setImmediate(done));

function fixture(test: TestContext) {
    const window = new Window();
    const { document } = window;
    const parent = document.createElement('main');
    const card = document.createElement('form');
    const title = document.createElement('input');
    title.setAttribute('aria-label', 'Title');
    card.append(title);
    document.body.append(parent);
    const state = {
        dirty: false,
        revision: 0,
        rawRevision: 0,
        current: true,
        allowed: true,
        focusCorrection: false,
    };
    const confirmations: Array<{
        signal: AbortSignal;
        settle(value: boolean): void;
    }> = [];
    let closes = 0;
    let submits = 0;
    card.addEventListener('submit', (event) => {
        event.preventDefault();
        submits++;
    });
    const panel = createOuterFormPanel({
        card: card as unknown as HTMLFormElement,
        title: 'Create Form',
        isCurrent: () => state.current,
        readDraft: () => state,
        canDismiss: () => {
            if (state.focusCorrection) title.focus();
            return state.allowed;
        },
        confirmClose: (signal) =>
            new Promise((settle) => confirmations.push({ signal, settle })),
        onClose: () => {
            closes++;
            panel.dispose();
        },
    });
    panel.mount(parent as unknown as HTMLElement);
    const region = parent.querySelector('section[data-outer-form-panel]');
    assert.ok(region);
    const close = region.querySelector('button[data-outer-form-panel-close]');
    assert.ok(close instanceof window.HTMLButtonElement);
    test.after(async () => {
        panel.dispose();
        await window.happyDOM.close();
    });
    const edit = (value: string) => {
        title.value = value;
        state.dirty = true;
        state.revision++;
    };
    const escape = () => {
        const event = new window.KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        });
        title.dispatchEvent(event);
        assert.equal(event.defaultPrevented, true);
    };
    return {
        document,
        parent,
        panel,
        region,
        card,
        title,
        close,
        confirmations,
        state,
        edit,
        escape,
        closes: () => closes,
        submits: () => submits,
    };
}

it('mounts the same host card at both attachment calls and closes cleanly without a prompt or submit', (test) => {
    const f = fixture(test);
    assert.equal(f.region.getAttribute('aria-label'), 'Create Form');
    assert.equal(f.card.parentNode, f.region);
    f.title.focus();
    f.panel.mount(f.parent as unknown as HTMLElement);
    assert.equal(f.document.activeElement, f.title);
    assert.equal(f.region.querySelector('form > input'), f.title);
    assert.equal(f.close.type, 'button');
    f.close.click();
    assert.equal(f.closes(), 1);
    assert.equal(f.region.isConnected, false);
    assert.equal(f.confirmations.length, 0);
    assert.equal(f.submits(), 0);
});

it('uses one close attempt for Escape and repeated Close, preserves dirty input on Cancel, then closes on confirmation', async (test) => {
    const f = fixture(test);
    f.edit('Retained Title');
    f.title.focus();
    f.escape();
    f.close.click();
    f.escape();
    assert.equal(f.confirmations.length, 1);
    assert.equal(f.document.activeElement, f.close);
    f.confirmations[0].settle(false);
    await flush();
    assert.equal(f.document.activeElement, f.close);
    assert.equal(f.closes(), 0);
    assert.equal(f.parent.querySelector('section'), f.region);
    assert.equal(f.region.querySelector('form'), f.card);
    assert.equal(f.card.querySelector('input'), f.title);
    assert.equal(f.title.value, 'Retained Title');
    f.close.click();
    assert.equal(f.confirmations.length, 2);
    f.confirmations[1].settle(true);
    await flush();
    assert.equal(f.closes(), 1);
    assert.equal(f.submits(), 0);
});

it('captures the committed revision when Escape moves focus off an edited field', async (test) => {
    const f = fixture(test);
    f.edit('Typed Title');
    f.title.addEventListener('blur', () => {
        f.edit('Title committed on blur');
        f.close.click();
    });
    f.title.focus();
    f.escape();
    assert.equal(f.confirmations.length, 1);
    assert.equal(f.title.value, 'Title committed on blur');
    f.confirmations[0].settle(true);
    await flush();
    assert.equal(f.closes(), 1);
    assert.equal(f.submits(), 0);
});

for (const change of [
    'stale opening',
    'draft revision',
    'raw input revision',
    'pending files',
]) {
    it(`refuses confirmation after a change to ${change}`, async (test) => {
        const f = fixture(test);
        f.edit('Original Title');
        f.close.click();
        assert.equal(f.confirmations.length, 1);
        if (change === 'stale opening') f.state.current = false;
        else if (change === 'draft revision') f.edit('Later Title');
        else if (change === 'raw input revision') f.state.rawRevision++;
        else f.state.allowed = false;
        f.confirmations[0].settle(true);
        await flush();
        assert.equal(f.closes(), 0);
        assert.equal(f.card.isConnected, true);
        assert.equal(f.submits(), 0);
    });
}

it('lets the current host focus a newly invalid value before rejecting stale confirmation', async (test) => {
    const f = fixture(test);
    f.edit('Accepted draft value');
    f.close.click();
    assert.equal(f.confirmations.length, 1);
    assert.equal(f.document.activeElement, f.close);
    f.title.value = 'Later invalid value';
    f.state.rawRevision++;
    f.state.allowed = false;
    f.state.focusCorrection = true;
    f.title.addEventListener('focus', () => f.close.click(), { once: true });
    f.confirmations[0].settle(true);
    await flush();
    assert.equal(f.document.activeElement, f.title);
    assert.equal(f.title.value, 'Later invalid value');
    assert.equal(f.card.parentNode, f.region);
    assert.equal(f.confirmations.length, 1);
    assert.equal(f.closes(), 0);
});

it('honors the host dismissal guard before confirming and aborts a retired prompt', async (test) => {
    const f = fixture(test);
    f.edit('Retained Title');
    f.state.allowed = false;
    f.close.click();
    assert.equal(f.confirmations.length, 0);
    assert.equal(f.closes(), 0);
    f.state.allowed = true;
    f.close.click();
    assert.equal(f.confirmations.length, 1);
    f.panel.dispose();
    assert.equal(f.confirmations[0].signal.aborted, true);
    f.confirmations[0].settle(true);
    await flush();
    assert.equal(f.panel.focusClose(), false);
    assert.equal(f.closes(), 0);
});
