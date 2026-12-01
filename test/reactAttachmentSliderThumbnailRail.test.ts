import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement as h, createRef } from 'react';
import {
    AttachmentSliderThumbnailRail,
    type AttachmentSliderThumbnail,
} from '../src/react/index.js';
import { htmlPresentationFixture } from './fixtures/htmlPresentationFixture.js';

test('the thumbnail rail retains duplicate occurrences and emits selection without owning it', async (t) => {
    const fixture = await htmlPresentationFixture(t);
    const ref = createRef<HTMLDivElement>();
    const rows: AttachmentSliderThumbnail[] = [
        {
            key: 'open-a:duplicate:0',
            filename: 'Invoice.pdf',
            thumbnailUrl: '/projected/first.png',
        },
        { key: 'open-a:duplicate:1', filename: '  Invoice.pdf\t' },
        { key: 'open-a:unnamed' },
        { key: 'open-a:receipt', filename: 'Receipt.pdf' },
    ];
    const intents: number[] = [];
    const render = (currentRows: AttachmentSliderThumbnail[], index: number) =>
        fixture.render(
            h(AttachmentSliderThumbnailRail, {
                ref,
                rows: currentRows,
                selectedIndex: index,
                onSelect: (position) => intents.push(position),
            })
        );
    await render(rows, 0);
    const rail = ref.current;
    assert.ok(rail);
    assert.equal(rail.getAttribute('tabindex'), '-1');
    const buttons = Array.from(rail.querySelectorAll('button'));
    assert.equal(buttons.length, 4);
    assert.deepEqual(
        buttons.map((button) => button.textContent),
        ['Invoice.pdf', '  Invoice.pdf\t', '', 'Receipt.pdf']
    );
    assert.deepEqual(
        buttons.map((button) => button.getAttribute('aria-label')),
        [
            'Invoice.pdf, 1 of 4',
            'Invoice.pdf, 2 of 4',
            'Attachment 3 of 4',
            null,
        ]
    );
    assert.deepEqual(
        buttons.map((button) => button.getAttribute('aria-current')),
        ['true', null, null, null]
    );
    assert.ok(buttons.every((button) => button.type === 'button'));
    assert.equal(
        rail.querySelector('img')?.getAttribute('src'),
        '/projected/first.png'
    );
    assert.equal(rail.querySelector('img')?.alt, '');
    assert.equal(
        rail.querySelector('svg')?.getAttribute('aria-hidden'),
        'true'
    );

    await fixture.click(buttons[1]);
    assert.deepEqual(intents, [1]);
    assert.deepEqual(
        buttons.map((button) => button.dataset.selected),
        ['true', 'false', 'false', 'false']
    );
    assert.deepEqual(
        buttons.map((button) => button.getAttribute('aria-current')),
        ['true', null, null, null]
    );

    await render(
        [rows[1], rows[3], { ...rows[2], filename: ' \t ' }, rows[0]],
        3
    );
    assert.equal(ref.current, rail);
    const reordered = Array.from(rail.querySelectorAll('button'));
    assert.ok(
        reordered[0] === buttons[1] &&
            reordered[1] === buttons[3] &&
            reordered[2] === buttons[2] &&
            reordered[3] === buttons[0]
    );
    assert.deepEqual(
        reordered.map((button) => button.getAttribute('aria-label')),
        [
            'Invoice.pdf, 1 of 4',
            null,
            'Attachment 3 of 4',
            'Invoice.pdf, 4 of 4',
        ]
    );
    assert.equal(reordered[2].textContent, ' \t ');
    assert.deepEqual(
        reordered.map((button) => button.getAttribute('aria-current')),
        [null, null, null, 'true']
    );
    assert.deepEqual(
        reordered.map((button) => button.dataset.selected),
        ['false', 'false', 'false', 'true']
    );
    await fixture.click(reordered[0]);
    assert.deepEqual(intents, [1, 0]);

    await render(
        rows.map((row) => ({ ...row, key: `open-b:${row.key}` })),
        -1
    );
    assert.equal(ref.current, rail);
    assert.equal(rail.querySelector('[aria-current]'), null);
    assert.ok(buttons.every((button) => !button.isConnected));
    assert.deepEqual(intents, [1, 0]);
    fixture.unchangedEffects();
});
