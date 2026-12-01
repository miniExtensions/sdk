import {
    createElement as h,
    forwardRef,
    type ForwardRefExoticComponent,
    type RefAttributes,
} from 'react';
import { ActionButton } from './ActionButton.js';
import { AttachmentPaperClip } from './AttachmentPaperClip.js';

export type AttachmentSliderThumbnail = {
    /** Identity of this host-admitted occurrence, including its owner. */
    key: string;
    filename?: string | null;
    /** Display URL projected by the host. */
    thumbnailUrl?: string | null;
};

export type AttachmentSliderThumbnailRailProps = {
    rows: readonly AttachmentSliderThumbnail[];
    selectedIndex: number;
    /** Selection intent only. The host decides whether it can be applied. */
    onSelect(index: number): void;
    /**
     * Localizes the name for duplicate and unnamed rows. Include the one-based
     * position and total, and the normalized caption when it is supplied.
     */
    formatThumbnailLabel?(
        filename: string | null,
        position: number,
        total: number
    ): string;
};

const normalizeName = (name?: string | null) =>
    name?.replace(/\s+/g, ' ').trim() ?? '';

function countNames(names: readonly string[]) {
    const counts = new Map<string, number>();
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
    return counts;
}

function resolveThumbnailLabels(
    rows: readonly AttachmentSliderThumbnail[],
    formatThumbnailLabel: AttachmentSliderThumbnailRailProps['formatThumbnailLabel']
) {
    const names = rows.map(({ filename }) => normalizeName(filename));
    const nameCounts = countNames(names);
    const total = rows.length;
    const labels = names.map((name, index) => {
        if (name && nameCounts.get(name) === 1) return undefined;
        const position = index + 1;
        const prefix = name ? `${name},` : 'Attachment';
        return (
            formatThumbnailLabel?.(name || null, position, total).trim() ||
            `${prefix} ${position} of ${total}`
        );
    });

    // Reserve literal captions and preferred labels before resolving collisions.
    const preferred = names.map((name, index) =>
        normalizeName(labels[index] ?? name)
    );
    const preferredCounts = countNames(preferred);
    const used = new Set(preferred);
    return labels.map((label, index) => {
        const name = preferred[index]!;
        if (label === undefined || preferredCounts.get(name) === 1)
            return label;
        const caption = names[index]!;
        const description =
            caption && !name.includes(caption) ? `${caption}, ${label}` : label;
        const position = `${index + 1}/${total}`;
        let candidate = `${description} (${position})`;
        // The candidates are distinct, so one more than the reserved count is enough.
        for (
            let serial = 2;
            serial <= used.size + 1 && used.has(normalizeName(candidate));
            serial++
        ) {
            candidate = `${description} (${position}, ${serial})`;
        }
        used.add(normalizeName(candidate));
        return candidate;
    });
}

const rail = 'mx-sdk-attachment-thumbnail-rail';

/** The ref attaches to the rail's native dialog focus target. */
export const AttachmentSliderThumbnailRail: ForwardRefExoticComponent<
    AttachmentSliderThumbnailRailProps & RefAttributes<HTMLDivElement>
> = forwardRef(function AttachmentSliderThumbnailRail(
    { rows, selectedIndex, onSelect, formatThumbnailLabel },
    ref
) {
    const labels = resolveThumbnailLabels(rows, formatThumbnailLabel);
    return h(
        'div',
        { className: rail, ref, tabIndex: -1 },
        h(
            'div',
            { className: `${rail}__scroll` },
            h(
                'div',
                { className: `${rail}__row` },
                rows.map(({ key, filename, thumbnailUrl }, index) => {
                    const selected = index === selectedIndex;
                    const selection = {
                        className: `${rail}__select`,
                        'aria-current': selected ? true : undefined,
                        'aria-label': labels[index],
                        'data-selected': selected,
                        onClick: () => onSelect(index),
                    };
                    return h(
                        'div',
                        { key, className: `${rail}__tile` },
                        thumbnailUrl != null
                            ? h('img', {
                                  src: thumbnailUrl,
                                  alt: '',
                                  className: `${rail}__image`,
                              })
                            : h(AttachmentPaperClip, {
                                  className: `${rail}__fallback`,
                              }),
                        h(
                            ActionButton,
                            selection,
                            h('span', { className: `${rail}__label` }, filename)
                        )
                    );
                })
            )
        )
    );
});
