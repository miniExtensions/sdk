import assert from 'node:assert/strict';
import { it } from 'node:test';
import { JSDOM } from 'jsdom';
import { sanitizeQuillHTML } from '../src/forms/index.js';
import { getHTMLPurifier } from '../src/react/html/htmlPurifier.browser.js';

it('sanitizes Form instructions with the shared HTML and Quill link policies', () => {
    const { window } = new JSDOM();
    try {
        assert.equal(typeof globalThis.window, 'undefined');
        const target = window.document.createElement('div');
        target.innerHTML = sanitizeQuillHTML(
            `<p>Use the <strong>email</strong> on file. <em>One renewal.</em></p>
            <a href="https://example.test/help" target="_self" rel="opener">Help</a>
            <a href="javascript:alert(1)">Unsafe</a>
            <form><input><button>Extra action</button></form>
            <script>alert(1)</script>`
        );
        assert.equal(target.querySelector('p strong')?.textContent, 'email');
        assert.equal(target.querySelector('p em')?.textContent, 'One renewal.');
        const [safe, unsafe] = target.querySelectorAll('a');
        assert.equal(safe.getAttribute('href'), 'https://example.test/help');
        assert.equal(safe.target, '_blank');
        assert.equal(safe.rel, 'noopener noreferrer');
        assert.equal(unsafe.getAttribute('href'), null);
        assert.equal(target.querySelector('form,input,button,script'), null);
    } finally {
        window.close();
    }
});

it('uses the owning defaultView for a browser document-only embedding', () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const first = new JSDOM();
    const second = new JSDOM();
    try {
        assert.equal(typeof globalThis.window, 'undefined');
        Object.defineProperty(globalThis, 'document', {
            configurable: true,
            value: first.window.document,
        });
        const purifier = getHTMLPurifier();
        assert.equal(
            purifier.sanitize('<p>Visible</p><script>alert(1)</script>'),
            '<p>Visible</p>'
        );
        Object.defineProperty(globalThis, 'document', {
            configurable: true,
            value: second.window.document,
        });
        assert.notEqual(getHTMLPurifier(), purifier);
    } finally {
        if (previous) Object.defineProperty(globalThis, 'document', previous);
        else Reflect.deleteProperty(globalThis, 'document');
        first.window.close();
        second.window.close();
    }
});
