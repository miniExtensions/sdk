import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { createElement as h, createRef } from 'react';
import {
    AttachmentSliderThumbnailRail,
    type AttachmentSliderThumbnail,
    type AttachmentSliderThumbnailRailProps,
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

async function mountThumbnailNames(t: TestContext) {
    const fixture = await htmlPresentationFixture(t);
    return async (
        rows: readonly AttachmentSliderThumbnail[],
        selectedIndex: number,
        formatThumbnailLabel?: AttachmentSliderThumbnailRailProps['formatThumbnailLabel']
    ) => {
        await fixture.render(
            h(AttachmentSliderThumbnailRail, {
                rows,
                selectedIndex,
                formatThumbnailLabel,
                onSelect: () => assert.fail('Rendering must not select a row'),
            }),
            false
        );
        const buttons = [...fixture.container.querySelectorAll('button')];
        return {
            buttons,
            names: buttons.map((button) =>
                (button.getAttribute('aria-label') ?? button.textContent ?? '')
                    .replace(/\s+/g, ' ')
                    .trim()
            ),
            captions: buttons.map((button) => button.textContent),
            current: buttons.map((button) =>
                button.getAttribute('aria-current')
            ),
        };
    };
}

test('default thumbnail names reserve literal captions across collisions and reorder', async (t) => {
    const render = await mountThumbnailNames(t);
    const unnamed = { key: 'unnamed' };
    const literal = { key: 'literal', filename: 'Attachment 1 of 2' };
    const first = await render([unnamed, literal], 0);
    assert.deepEqual(first.names, [
        'Attachment 1 of 2 (1/2)',
        'Attachment 1 of 2',
    ]);
    assert.deepEqual(first.captions, ['', literal.filename]);
    const reordered = await render([literal, unnamed], 1);
    assert.ok(
        reordered.buttons[0] === first.buttons[1] &&
            reordered.buttons[1] === first.buttons[0]
    );
    assert.deepEqual(reordered.names, [
        'Attachment 1 of 2',
        'Attachment 2 of 2',
    ]);
    assert.deepEqual(reordered.current, [null, 'true']);

    const invoices = [
        { key: 'first-invoice', filename: 'Invoice.pdf' },
        { key: 'second-invoice', filename: 'Invoice.pdf' },
        { key: 'literal-invoice', filename: 'Invoice.pdf, 1 of 3' },
    ];
    const named = await render(invoices, 2);
    assert.deepEqual(named.names, [
        'Invoice.pdf, 1 of 3 (1/3)',
        'Invoice.pdf, 2 of 3',
        'Invoice.pdf, 1 of 3',
    ]);
    assert.deepEqual(
        named.captions,
        invoices.map(({ filename }) => filename)
    );

    const suffix = await render(
        [
            unnamed,
            { key: 'literal', filename: 'Attachment 1 of 3' },
            { key: 'literal-suffix', filename: 'Attachment 1 of 3 (1/3)' },
        ],
        0
    );
    assert.deepEqual(suffix.names, [
        'Attachment 1 of 3 (1/3, 2)',
        'Attachment 1 of 3',
        'Attachment 1 of 3 (1/3)',
    ]);
});

test('localized thumbnail names avoid normalized collisions and keep the localized name', async (t) => {
    const render = await mountThumbnailNames(t);
    const blank = { key: 'blank', filename: '   ' };
    const literal = { key: 'literal', filename: 'Pièce jointe — 1 sur 2' };
    const french = (filename: string | null, position: number, total: number) =>
        `${filename ?? 'Pièce jointe'}  — ${position} sur ${total}`;
    const first = await render([blank, literal], 0, french);
    assert.deepEqual(first.names, [
        'Pièce jointe — 1 sur 2 (1/2)',
        literal.filename,
    ]);
    assert.deepEqual(first.captions, [blank.filename, literal.filename]);
    const reordered = await render([literal, blank], 0, french);
    assert.deepEqual(reordered.names, [
        literal.filename,
        'Pièce jointe — 2 sur 2',
    ]);
    assert.deepEqual(reordered.current, ['true', null]);
    assert.ok(
        reordered.buttons[0] === first.buttons[1] &&
            reordered.buttons[1] === first.buttons[0]
    );
});

test('a repeating thumbnail formatter is called once per row and cannot reuse a final name', async (t) => {
    const render = await mountThumbnailNames(t);
    const calls: [string | null, number, number][] = [];
    const rows = [
        { key: 'one', filename: 'Repeat.pdf' },
        { key: 'two', filename: 'Repeat.pdf' },
        { key: 'blank' },
        { key: 'reserved', filename: 'Répétée (3/4)' },
    ];
    const result = await render(rows, 1, (filename, position, total) => {
        calls.push([filename, position, total]);
        return 'Répétée';
    });
    assert.deepEqual(calls, [
        ['Repeat.pdf', 1, 4],
        ['Repeat.pdf', 2, 4],
        [null, 3, 4],
    ]);
    assert.deepEqual(result.names, [
        'Repeat.pdf, Répétée (1/4)',
        'Repeat.pdf, Répétée (2/4)',
        'Répétée (3/4, 2)',
        'Répétée (3/4)',
    ]);
    assert.deepEqual(result.current, [null, 'true', null, null]);
});
