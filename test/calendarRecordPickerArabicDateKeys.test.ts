import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { it } from 'node:test';
import moment from 'moment-timezone';
import type { RuntimeAirtableField } from '../src/runtime/types.js';
import { projectCalendarRecordPickerDays } from '../src/ui/calendarDateProjection.js';

const utcDateTimeField = (id: string): RuntimeAirtableField => ({
    id,
    name: id,
    description: null,
    isComputed: false,
    isPrimaryField: false,
    config: {
        type: 'dateTime',
        options: {
            dateFormat: { name: 'iso', format: 'YYYY-MM-DD' },
            timeFormat: { name: '24hour', format: 'HH:mm' },
            timeZone: 'client',
        },
    },
});

it('uses ASCII Form Calendar picker keys for UTC appointments under Arabic Moment digits', (t) => {
    const previousLocale = moment.locale();
    t.after(() => {
        moment.locale(previousLocale);
    });
    const require = createRequire(import.meta.url);
    createRequire(require.resolve('moment-timezone'))('moment/locale/ar.js');
    moment.locale('ar');

    const ranges = [
        { id: 'reversed', start: '16', end: '09' },
        { id: 'valid', start: '09', end: '16' },
        { id: 'equal', start: '12', end: '12' },
    ];
    const utcTime = (hour: string) => `2026-02-15T${hour}:00:00.000Z`;
    const days = projectCalendarRecordPickerDays({
        records: ranges.map(({ id, start, end }) => ({
            id,
            fields: { start: utcTime(start), end: utcTime(end) },
        })),
        startField: utcDateTimeField('start'),
        endField: utcDateTimeField('end'),
        queryMonth: '2026-02',
        clientTimeZone: 'UTC',
    });

    assert.equal(moment.locale(), 'ar');
    assert.equal(moment.utc(utcTime('12')).format('YYYY-MM-DD'), '٢٠٢٦-٠٢-١٥');
    assert.deepEqual(
        days.get('2026-02-15')?.map(({ id }) => id),
        ['valid', 'equal']
    );
    assert.deepEqual(Array.from(days.keys()), ['2026-02-15']);
});
