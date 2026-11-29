import assert from 'node:assert/strict';
import { it } from 'node:test';
import { act, createElement as h, useState } from 'react';
import { CompleteDurationField } from '../src/react/CompleteDurationField.js';
import { htmlPresentationFixture } from './fixtures/htmlPresentationFixture.js';

it('restores the same Duration input after keyboard Clear and lets the host keep focus it takes', async (test) => {
    const fixture = await htmlPresentationFixture(test);
    const { container, window } = fixture;
    const writes: (number | null)[] = [];
    const owner = { token: {}, isCurrent: () => true };
    let admit = true;
    let redirect = false;
    function Scene() {
        const [value, setValue] = useState<number | null>(61.25);
        return h(
            'div',
            null,
            h(CompleteDurationField, {
                title: 'Elapsed time',
                inputId: 'elapsed',
                formId: container.id,
                fieldId: 'elapsed',
                sessionId: 'local',
                format: 'h:mm:ss.SSS',
                value,
                owner,
                clearLabel: 'Clear elapsed time',
                onChange(next) {
                    writes.push(next);
                    if (!admit) return false;
                    if (redirect) readInput('note').focus();
                    setValue(next);
                    return true;
                },
            }),
            h('input', { id: 'note', defaultValue: 'Adjacent answer' })
        );
    }
    const readInput = (id: string) => {
        const field = container.querySelector(`input#${id}`);
        assert.ok(field instanceof window.HTMLInputElement);
        return field;
    };
    const clear = async () => {
        const button = container.querySelector(
            'button[aria-label="Clear elapsed time"]'
        );
        assert.ok(button instanceof window.HTMLButtonElement);
        await act(async () => {
            button.focus();
            button.dispatchEvent(
                new window.MouseEvent('click', {
                    bubbles: true,
                    cancelable: true,
                    detail: 0,
                })
            );
        });
        return button;
    };

    await fixture.render(h(Scene, { key: 'accept' }));
    const original = readInput('elapsed');
    await act(async () => original.focus());
    const button = await clear();
    assert.equal(window.document.activeElement?.id, original.id);
    assert.ok(window.document.activeElement === original);
    assert.equal(original.value, '');
    assert.equal(original.isConnected, true);
    assert.equal(button.isConnected, false);
    assert.deepEqual([...writes], [null]);

    const setValue = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
    )?.set;
    assert.ok(setValue);
    await act(async () => {
        setValue.call(original, '7');
        original.dispatchEvent(
            new window.InputEvent('input', { bubbles: true, data: '7' })
        );
    });
    assert.deepEqual([...writes], [null, 7]);
    assert.equal(original.value, '7');
    assert.equal(readInput('note').value, 'Adjacent answer');

    admit = false;
    await fixture.render(h(Scene, { key: 'refuse' }));
    const clearOnRefusal = await clear();
    assert.ok(window.document.activeElement === clearOnRefusal);
    assert.notEqual(readInput('elapsed').value, '');

    admit = true;
    redirect = true;
    await fixture.render(h(Scene, { key: 'host-focus' }));
    await clear();
    assert.equal(window.document.activeElement?.id, 'note');
    assert.equal(readInput('elapsed').value, '');
    assert.deepEqual(writes, [null, 7, null, null]);
});
