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

const rail = 'mx-sdk-attachment-thumbnail-rail';

/** The ref attaches to the rail's native dialog focus target. */
export const AttachmentSliderThumbnailRail: ForwardRefExoticComponent<
    AttachmentSliderThumbnailRailProps & RefAttributes<HTMLDivElement>
> = forwardRef(function AttachmentSliderThumbnailRail(
    { rows, selectedIndex, onSelect, formatThumbnailLabel },
    ref
) {
    const names = rows.map(
        ({ filename }) => filename?.replace(/\s+/g, ' ').trim() ?? ''
    );
    const nameCounts = new Map<string, number>();
    for (const name of names)
        nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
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
                    const name = names[index]!;
                    const selected = index === selectedIndex;
                    let label: string | undefined;
                    if (!name || (nameCounts.get(name) ?? 0) > 1) {
                        const position = index + 1;
                        const prefix = name ? `${name},` : 'Attachment';
                        label =
                            formatThumbnailLabel?.(
                                name || null,
                                position,
                                rows.length
                            ).trim() ||
                            `${prefix} ${position} of ${rows.length}`;
                    }
                    const selection = {
                        className: `${rail}__select`,
                        'aria-current': selected ? true : undefined,
                        'aria-label': label,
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
