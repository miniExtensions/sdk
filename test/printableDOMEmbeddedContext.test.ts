import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Window, type Element } from 'happy-dom';
import { preparePrintableDOM } from '../src/ui/printableDOM.js';

function context(element: Element) {
    return [
        element.closest('[lang]')?.getAttribute('lang'),
        element.closest('[dir]')?.getAttribute('dir'),
    ];
}

test('preserves the read-only Form context inherited from an omitted ancestor', async (t) => {
    const window = new Window({ url: 'http://localhost:4200/print' });
    t.after(() => window.happyDOM.close());
    const { document } = window;
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    document.body.dir = 'ltr';
    const wrapper = document.createElement('section');
    document.body.append(wrapper);
    const source = document.createElement('article');
    wrapper.append(source);
    source.innerHTML =
        '<p>פרויקט Atlas — מזהה <span lang="en" dir="ltr">AB-123</span></p>';
    const afterPrint = t.mock.fn();
    const frameSelector = 'iframe[data-mx-sdk-print-frame]';
    for (const { wrapperLang, sourceContext, expected } of [
        { wrapperLang: 'he', sourceContext: null, expected: ['he', 'rtl'] },
        {
            wrapperLang: 'he',
            sourceContext: ['fr', 'ltr'],
            expected: ['fr', 'ltr'],
        },
        { wrapperLang: '', sourceContext: null, expected: ['', 'rtl'] },
        { wrapperLang: null, sourceContext: null, expected: ['en', 'ltr'] },
    ]) {
        if (wrapperLang === null) {
            wrapper.removeAttribute('lang');
            wrapper.removeAttribute('dir');
        } else {
            wrapper.lang = wrapperLang;
            wrapper.dir = 'rtl';
        }
        if (sourceContext) [source.lang, source.dir] = sourceContext;
        else {
            source.removeAttribute('lang');
            source.removeAttribute('dir');
        }
        const sourceBeforePrint = source.outerHTML;
        const prepared = await preparePrintableDOM(
            source as unknown as HTMLElement,
            { isCurrent: () => true, afterPrint }
        );
        try {
            const frame = document.querySelector(frameSelector);
            assert.ok(frame instanceof window.HTMLIFrameElement);
            const printed = frame.contentDocument!;
            const paragraph = printed.querySelector('p')!;
            assert.deepEqual(context(paragraph), expected);
            assert.deepEqual(context(paragraph.querySelector('span')!), [
                'en',
                'ltr',
            ]);
            assert.equal(paragraph.textContent, 'פרויקט Atlas — מזהה AB-123');
            assert.equal(printed.documentElement.dir, 'ltr');
            assert.equal(printed.body.dir, 'ltr');
            assert.equal(source.parentElement, wrapper);
            assert.equal(source.outerHTML, sourceBeforePrint);
        } finally {
            await prepared.dispose();
        }
        assert.equal(document.querySelector(frameSelector), null);
    }
    assert.equal(afterPrint.mock.callCount(), 0);
});
