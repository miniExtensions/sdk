import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement as h } from 'react';
import { htmlPresentationFixture } from './fixtures/htmlPresentationFixture.js';

test('an exhausted Form thumbnail follows visitor labels without restarting until Retry', async (t) => {
    const fixture = await htmlPresentationFixture(t);
    const { AttachmentGallery } = await import(
        '../src/react/attachment-slider.js'
    );
    const sources = [
        'data:image/png;base64,AA==',
        'data:image/png;base64,AQ==',
    ] as const;
    const image = () => fixture.container.querySelector('img');
    const status = () => fixture.container.querySelector('[role=status]');
    let outerClicks = 0;
    const view = (
        previewNotAvailable: string,
        retry: string,
        filename?: string
    ) =>
        fixture.render(
            h(
                'section',
                { onClick: () => outerClicks++ },
                h(AttachmentGallery, {
                    rows: [
                        {
                            id: 'receipt',
                            resourceUrl: 'local-receipt',
                            url: sources[0],
                            type: 'image/png',
                            filename,
                            imageSources: [...sources],
                            icon: 'document',
                            canDownloadInSlider: false,
                            canOpenInSlider: false,
                        },
                    ],
                    layout: 'icon',
                    columns: 2,
                    fit: 'contain',
                    showNames: true,
                    showOpen: false,
                    labels: {
                        attachments: 'Attachments',
                        previewNotAvailable,
                        previous: 'Previous',
                        next: 'Next',
                        close: 'Close',
                        delete: 'Delete',
                        download: 'Download',
                        open: 'Open',
                        remove: 'Remove',
                        annotate: 'Annotate',
                        retry,
                    },
                    readDownload: async () =>
                        assert.fail('Unexpected download'),
                })
            )
        );

    const spanish = 'Vista previa no disponible';
    const english = 'Preview unavailable';
    await view(spanish, 'Reintentar', 'recibo.png');
    const tile = fixture.container.querySelector('li');
    const first = image();
    assert.equal(first?.getAttribute('src'), sources[0]);
    assert(first);
    await fixture.imageEvent(first, 'error');
    const second = image();
    assert.equal(second?.getAttribute('src'), sources[1]);
    assert(second);
    await fixture.imageEvent(second, 'error');
    assert.equal(image(), null);

    const failure = status();
    assert(failure);
    for (const [message, retry, filename] of [
        [spanish, 'Reintentar', 'recibo.png'],
        [spanish, 'Reintentar', undefined],
        [english, 'Retry', undefined],
        [english, 'Retry', 'recibo.png'],
    ] as const) {
        await view(message, retry, filename);
        assert.equal(status(), failure);
        assert.equal(fixture.container.querySelector('li'), tile);
        assert.equal(image(), null);
        assert.equal(
            failure.getAttribute('aria-label'),
            filename ? message + ': ' + filename : message
        );
        assert.equal(failure.querySelector('button')?.textContent, retry);
    }

    const retry = failure.querySelector('button');
    assert(retry);
    await fixture.click(retry);
    assert.equal(image()?.getAttribute('src'), sources[0]);
    assert.equal(fixture.container.querySelector('li'), tile);
    assert.equal(status(), null);
    assert.equal(fixture.container.querySelector('[role=dialog]'), null);
    assert.equal(outerClicks, 0);
    fixture.unchangedEffects();
});
