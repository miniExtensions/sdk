import {
    createElement as h,
    Fragment,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import type * as React from 'react';
import { renderAsync } from 'docx-preview/dist/docx-preview.mjs';
import { AttachmentPaperClip } from './AttachmentPaperClip.js';
import {
    classifyAttachmentPreview,
    type AttachmentPreviewSource,
} from '../ui/attachmentPreview.js';
import {
    resourceOwnerCurrent,
    resourceOwnerGeneration,
    watchResourceOwner,
    type ReadonlyResourceOwner,
} from './readonlyResourceOwner.js';

export type AttachmentPreviewLabels = {
    attachments: string;
    previewNotAvailable: string;
};

export type AttachmentPreviewProps = {
    /** An explicitly supplied media URL. No label-only facet URL recovery. */
    attachment: AttachmentPreviewSource;
    labels?: Partial<AttachmentPreviewLabels>;
    owner?: ReadonlyResourceOwner;
    identity?: unknown;
};

function pdfPreviewUrl(url: string): string {
    const hash = url.indexOf('#');
    if (hash === -1) return `${url}#toolbar=0`;
    const fragment = url.slice(hash + 1);
    if (new URLSearchParams(fragment).has('toolbar')) return url;
    const separator = fragment === '' || fragment.endsWith('&') ? '' : '&';
    return `${url}${separator}toolbar=0`;
}

/** Complete media presentation; the caller retains navigation and attachments. */
export function AttachmentPreview(
    props: AttachmentPreviewProps
): React.ReactElement {
    return h(AttachmentPreviewContent, props);
}

export function AttachmentSliderPreview(
    props: Pick<AttachmentPreviewProps, 'attachment' | 'labels'> & {
        imageIdentity: string;
        imageOwner?: ReadonlyResourceOwner;
    }
): React.ReactElement {
    return h(AttachmentPreviewContent, {
        ...props,
        cancelRetiredWordResponse: true,
    });
}

function AttachmentPreviewContent({
    attachment,
    labels,
    owner,
    identity,
    imageIdentity = identity,
    imageOwner = owner,
    cancelRetiredWordResponse = false,
}: AttachmentPreviewProps & {
    imageIdentity?: unknown;
    imageOwner?: ReadonlyResourceOwner;
    cancelRetiredWordResponse?: boolean;
}): React.ReactElement {
    const docContainerRef = useRef<HTMLDivElement>(null);
    const { isImage, isHEIC, isVideo, isAudio, isWordDocument, isPdf } =
        classifyAttachmentPreview(attachment);
    const generation = resourceOwnerGeneration(owner);
    const wordLifetime = useMemo(
        () => ({}),
        [
            attachment.url,
            isWordDocument,
            generation,
            identity,
            cancelRetiredWordResponse,
        ]
    );
    const [failedWord, setFailedWord] = useState<object | null>(null);
    const unavailable = labels?.previewNotAvailable ?? 'Preview Not Available';

    useEffect(() => {
        const host = docContainerRef.current;
        if (!isWordDocument || host == null || !resourceOwnerCurrent(owner))
            return;
        // An effect can reconnect while React retains the last request's state.
        setFailedWord(null);
        // The vendor may still write after retirement. Only this detachable
        // lifetime target is handed to it, never the retained React host.
        const container = document.createElement('div');
        // Owned documents publish only after their captured renderer settles.
        // Legacy callers retain their existing incremental presentation.
        if (owner === undefined) host.appendChild(container);
        let retired = false;
        let failed = false;
        const controller = new AbortController();
        const current = () =>
            !retired &&
            !controller.signal.aborted &&
            resourceOwnerCurrent(owner);
        const unsubscribe = watchResourceOwner(owner, () => {
            retired = true;
            controller.abort();
            container.remove();
            if (failed) setFailedWord(null);
        });
        const loadDocument = async () => {
            try {
                if (!current()) return;
                const response =
                    owner === undefined
                        ? await fetch(attachment.url)
                        : await fetch(attachment.url, {
                              signal: controller.signal,
                          });
                if (
                    (owner !== undefined || cancelRetiredWordResponse) &&
                    !current()
                ) {
                    await response.body?.cancel();
                    return;
                }
                const blob = await response.blob();
                if (!current()) return;
                await renderAsync(blob, container);
                if (current() && owner !== undefined)
                    host.appendChild(container);
                else if (!current()) container.remove();
            } catch (error) {
                if (!current()) return;
                failed = true;
                container.remove();
                setFailedWord(wordLifetime);
                console.error('Error rendering document:', error);
            }
        };
        void loadDocument();
        return () => {
            retired = true;
            unsubscribe?.();
            controller.abort();
            container.remove();
        };
    }, [wordLifetime]);

    if (!resourceOwnerCurrent(owner))
        return h('p', { role: 'status' }, unavailable);

    if (isHEIC && attachment.thumbnails?.full != null) {
        return h('img', {
            src: attachment.thumbnails.full.url,
            alt: '',
            className: 'mx-sdk-attachment-preview__image',
        });
    }
    if (isImage && !isHEIC) {
        return h(OrdinaryImagePreview, {
            url: attachment.url,
            identity: imageIdentity,
            owner: imageOwner,
            unavailable,
        });
    }
    if (isImage) {
        return h('img', {
            src: attachment.url,
            alt: '',
            className: 'mx-sdk-attachment-preview__image',
        });
    }
    if (isVideo) return h(PreviewVideo, { src: attachment.url });
    if (isAudio) return h('audio', { src: attachment.url, controls: true });
    if (isPdf) {
        return h('iframe', {
            src: pdfPreviewUrl(attachment.url),
            title: attachment.filename?.trim()
                ? attachment.filename
                : (labels?.attachments ?? 'Attachments'),
            frameBorder: '0',
            scrolling: 'auto',
            height: '100%',
            width: '100%',
        });
    }
    if (isWordDocument) {
        const failed = failedWord === wordLifetime;
        return h(
            Fragment,
            null,
            h('div', {
                ref: docContainerRef,
                className: 'mx-sdk-attachment-preview__word',
                hidden: failed,
            }),
            failed
                ? h(
                      'p',
                      {
                          role: 'status',
                          className:
                              'mx-sdk-attachment-preview__unsupported-message',
                      },
                      unavailable
                  )
                : null
        );
    }
    return h(
        Fragment,
        null,
        h(AttachmentPaperClip, {
            className: 'mx-sdk-attachment-preview__unsupported-icon',
        }),
        h(
            'p',
            { className: 'mx-sdk-attachment-preview__unsupported-message' },
            unavailable
        )
    );
}

function OrdinaryImagePreview({
    url,
    identity,
    owner,
    unavailable,
}: {
    url: string;
    identity: unknown;
    owner?: ReadonlyResourceOwner;
    unavailable: string;
}) {
    const image = useRef<HTMLImageElement>(null);
    const generation = resourceOwnerGeneration(owner);
    const [selection, setSelection] = useState(() => ({
        url,
        identity,
        generation,
        revision: 0,
        failed: false,
    }));
    if (
        selection.url !== url ||
        !Object.is(selection.identity, identity) ||
        !Object.is(selection.generation, generation)
    ) {
        // Retire the actual image node so an old load cannot fail its successor.
        setSelection({
            url,
            identity,
            generation,
            revision: selection.revision + 1,
            failed: false,
        });
    }
    if (selection.failed)
        return h(
            'p',
            {
                role: 'status',
                className: 'mx-sdk-attachment-preview__unsupported-message',
            },
            unavailable
        );
    return h('img', {
        key: selection.revision,
        ref: image,
        src: url,
        alt: '',
        className: 'mx-sdk-attachment-preview__image',
        onError(event: React.SyntheticEvent<HTMLImageElement>) {
            if (event.currentTarget !== image.current) return;
            setSelection((current) =>
                current === selection &&
                resourceOwnerCurrent(owner) &&
                Object.is(resourceOwnerGeneration(owner), generation)
                    ? { ...current, failed: true }
                    : current
            );
        },
    });
}

function PreviewVideo({ src }: { src: string }) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    useEffect(() => {
        const video = videoRef.current;
        // StrictMode replays teardown on the retained node. Restore its source
        // without resetting ordinary rerenders or declarative source changes.
        if (video && video.getAttribute('src') !== src)
            video.setAttribute('src', src);
    }, [src]);
    useEffect(() => {
        const video = videoRef.current;
        return () => {
            if (video == null) return;
            video.pause();
            video.removeAttribute('src');
            video.load();
        };
    }, []);
    return h('video', {
        src,
        controls: true,
        className: 'mx-sdk-attachment-preview__video',
        ref: videoRef,
    });
}
