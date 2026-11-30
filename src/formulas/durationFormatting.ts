import moment from 'moment';
import setupDurationFormat from 'moment-duration-format';
import type { DurationFormat } from './types.js';

// The plugin can resolve a different Moment instance in split installations.
if (typeof moment.duration.fn.format !== 'function') {
    // The documented initializer accepts the callable export. The published
    // NodeNext declaration instead adds a module namespace's default member.
    setupDurationFormat(
        moment as unknown as Parameters<typeof setupDurationFormat>[0]
    );
}

const assertUnreachable = (value: never): never => {
    throw new Error(`Unexpected: ${String(value)}`);
};

/** Existing canonical duration presentation; always pass true for native seconds. */
export const getFormattedDuration = (
    unformattedString: string,
    durationFormat: DurationFormat,
    isSeconds = false
): string => {
    if (unformattedString === '') return '';
    const duration = moment.duration(
        unformattedString,
        !isSeconds && durationFormat === 'h:mm' ? 'minutes' : 'seconds'
    );
    const milliseconds = duration.asMilliseconds();
    const sign = milliseconds < 0 ? '-' : '';
    if (durationFormat === 'h:mm:ss.S') {
        const seconds = Math.abs(Number(unformattedString));
        if (
            seconds > Number.MAX_SAFE_INTEGER / 1000 &&
            seconds <= Number.MAX_SAFE_INTEGER
        ) {
            // Split the native seconds before milliseconds lose precision.
            const wholeSeconds = Math.floor(seconds);
            const tenths = Math.round((seconds - wholeSeconds) * 10);
            const roundedSeconds = wholeSeconds + Math.floor(tenths / 10);
            const hours = Math.floor(roundedSeconds / 3600);
            const minutes = Math.floor((roundedSeconds % 3600) / 60);
            const clockMinutes = String(minutes).padStart(2, '0');
            const clockSeconds = String(roundedSeconds % 60).padStart(2, '0');
            return `${sign}${hours}:${clockMinutes}:${clockSeconds}.${tenths % 10}`;
        }
        const tenths = Math.round(Math.abs(milliseconds) / 100);
        const wholeSeconds = Math.floor(tenths / 10);
        const clock = moment
            .duration(wholeSeconds, 'seconds')
            .format('h:mm:ss', {
                useGrouping: false,
                stopTrim: 'm',
            });
        return `${sign}${clock}.${tenths % 10}`;
    }
    let roundingPrecision: number;
    switch (durationFormat) {
        case 'h:mm':
        case 'h:mm:ss':
        case 'h:mm:ss.SS':
            roundingPrecision = 0;
            break;
        case 'h:mm:ss.SSS':
            roundingPrecision = 1;
            break;
        default:
            return assertUnreachable(durationFormat);
    }
    const roundedMilliseconds =
        Math.abs(Number((milliseconds / 10).toFixed(roundingPrecision))) * 10;
    const formattedDuration = moment
        .duration(roundedMilliseconds)
        .format(durationFormat, {
            useGrouping: false,
            stopTrim: durationFormat === 'h:mm' ? 'h' : 'm',
        });
    return `${sign}${formattedDuration}`;
};
