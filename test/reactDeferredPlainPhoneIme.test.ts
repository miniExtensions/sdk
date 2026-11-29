import assert from 'node:assert/strict';
import { it } from 'node:test';
import { act, createElement } from 'react';
import { CompletePhoneNumberField } from '../src/react/CompletePhoneNumberField.js';
import { htmlPresentationFixture } from './fixtures/htmlPresentationFixture.js';

it('keeps the deferred plain Phone draft on legacy IME Enter', async (test) => {
    const fixture = await htmlPresentationFixture(test);
    const writes: Array<[string | undefined, string]> = [];
    await fixture.render(
        createElement(CompletePhoneNumberField, {
            value: '+14155552671',
            showCountryCodes: false,
            commit: 'deferred',
            owner: { token: 'plain-phone', isCurrent: () => true },
            onValueChange: (value, meta) => writes.push([value, meta.reason]),
        })
    );
    const field = fixture.container.querySelector('input[type="tel"]');
    assert.ok(field instanceof fixture.window.HTMLInputElement);
    const setValue = Object.getOwnPropertyDescriptor(
        fixture.window.HTMLInputElement.prototype,
        'value'
    )?.set;
    assert.ok(setValue);
    const edit = async (value: string): Promise<void> => {
        await act(async () => {
            setValue.call(field, value);
            field.dispatchEvent(
                new fixture.window.InputEvent('input', {
                    bubbles: true,
                    data: value,
                    inputType: 'insertText',
                })
            );
        });
    };
    const enter = async (keyCode: number): Promise<void> => {
        const event = new fixture.window.KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode,
            isComposing: false,
            bubbles: true,
            cancelable: true,
        });
        assert.equal(event.keyCode, keyCode);
        assert.equal(event.isComposing, false);
        await act(async () => {
            field.dispatchEvent(event);
        });
        assert.equal(event.defaultPrevented, true);
    };

    await act(async () => field.focus());
    await edit('555 ext. 4');
    await enter(229);
    assert.deepEqual(writes, []);
    assert.equal(fixture.window.document.activeElement, field);
    assert.equal(field.value, '555 ext. 4');

    await edit('555 ext. 42');
    await enter(13);
    assert.deepEqual(writes, [['555 ext. 42', 'enter']]);
    assert.notEqual(fixture.window.document.activeElement, field);
});
