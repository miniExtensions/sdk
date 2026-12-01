import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const expected = 'No records found matching your search. Please try a different value.';

export async function captureSettled(page, dialog, file, stateFile) {
    const textbox = dialog.getByRole('textbox', { name: 'Other', exact: true });
    const error = dialog.locator('.mx-sdk-search-gate-error');
    await error.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await textbox.count(), 1);
    assert.equal(await error.count(), 1);
    const field = await textbox.elementHandle(), message = await error.elementHandle();
    const surface = await dialog.elementHandle();
    const pair = { field, message, surface };
    const state = {};
    const sample = () => page.evaluate(({ field, message, surface }) => {
        const rect = node => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return { x, y, width, height };
        };
        const visible = node => node.isConnected && node.checkVisibility({checkOpacity: true, checkVisibilityCSS: true});
        return {
            viewport: [innerWidth, innerHeight, devicePixelRatio],
            text: message.innerText, errorId: message.id, describedBy: field.getAttribute('aria-describedby'),
            uniqueError: !!message.id && document.querySelectorAll('#' + CSS.escape(message.id)).length === 1 &&
                document.getElementById(message.id) === message,
            sameDialog: surface.isConnected && field.closest('dialog,[role="dialog"]') === surface &&
                message.closest('dialog,[role="dialog"]') === surface,
            errorVisible: visible(message), inputVisible: visible(field), focus: document.activeElement === field,
            documentFocus: document.hasFocus(), invalid: field.getAttribute('aria-invalid'),
            value: field.value, label: field.labels[0]?.textContent.trim(), fontStatus: document.fonts.status,
            errorRect: rect(message), textboxRect: rect(field),
        };
    }, pair);
    const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    function assertState(s) {
        assert.deepEqual(s.viewport, [375, 844, 1]);
        assert.equal(s.text, expected);
        assert.equal(s.invalid, 'true');
        assert.equal(s.value, '');
        assert.equal(s.label, 'Other');
        assert.equal(s.fontStatus, 'loaded');
        for (const key of ['focus','documentFocus','inputVisible','errorVisible','sameDialog','uniqueError']) assert.equal(s[key], true, key);
        assert(s.describedBy.split(/\s+/).includes(s.errorId));
        for (const r of [s.textboxRect,s.errorRect]) {
            assert(r.width > 0 && r.height > 0 && r.x >= 0 && r.y >= 0);
            assert(r.x+r.width <= 375 && r.y+r.height <= 844);
        }
    }
    try {
        await page.waitForFunction(({field,message,expected}) =>
            field.isConnected && message.isConnected && message.innerText === expected &&
            field.value === '' && document.activeElement === field && field.getAttribute('aria-invalid') === 'true' &&
            !!message.id && (field.getAttribute('aria-describedby') || '').split(/\s+/).includes(message.id),
            {...pair, expected}, {timeout:5000});
        state.first = await sample();
        assertState(state.first);
        await frames();
        state.before = await sample();
        assertState(state.before);
        assert.deepEqual(state.first, state.before);
        // Preserve native rendering. No masks, style overrides, animation suppression or post-capture waiting.
        await page.screenshot({path:file, caret:'initial', timeout:5000});
        state.after = await sample();
        assertState(state.after);
        assert.deepEqual(state.after, state.before);
        await frames();
        state.last = await sample();
        assertState(state.last);
        assert.deepEqual(state.last, state.after);
        state.outcome = 'passed';
    } finally {
        writeFileSync(stateFile, JSON.stringify(state,null,2)+'\n',{flag:'wx'});
        await surface.dispose();
        await field.dispose();
        await message.dispose();
    }
}