import assert from 'node:assert/strict';
import { it } from 'node:test';
import Papa from 'papaparse';
import {
    projectCSVExport,
    createCSVExportController,
    type CSVExportInput,
    type CSVExportRow,
    type CSVExportFieldValue,
    type CSVExportRequest,
    type CSVExportPlatform,
} from '../src/portals/csvExport.js';
import { serializeCSVExportDocument } from '../src/portals/csvSerialization.js';
import {
    removeMarkdown,
    removePortalCSVRichTextMarkdown,
} from '../src/formulas/removeMarkdown.js';
import {
    AirtableFieldType,
    type AirtableValue,
} from '../src/formulas/types.js';

function field(
    name: string,
    value: AirtableValue,
    id = `field_${name}`
): CSVExportFieldValue {
    return {
        field: {
            id,
            name,
            config: { type: AirtableFieldType.SINGLE_LINE_TEXT },
        },
        value,
    };
}
function row(fields: readonly CSVExportFieldValue[]): CSVExportRow {
    return { status: 'loaded', viewType: 'list', fields };
}
function input(count = 1): CSVExportInput {
    return {
        admission: {
            allowed: true,
            borrowedRecords: false,
            cohort: 'portal-grid',
        },
        columns: [{ key: 'Name', title: 'Name' }],
        rows: Array.from({ length: count }, () =>
            row([field('Name', 'Original')])
        ),
    };
}
function ready(value: CSVExportInput) {
    const result = projectCSVExport(value);
    assert.equal(result.status, 'ready');
    if (result.status !== 'ready')
        throw new Error('Expected projected document');
    return result.document;
}
function platform(clickFails = false) {
    const texts: string[] = [],
        revoked: string[] = [],
        clicks: Record<string, string>[] = [];
    let urls = 0;
    const boundary: CSVExportPlatform = {
        createBlob(text) {
            texts.push(text);
            return {};
        },
        createObjectURL() {
            return `blob:synthetic-${++urls}`;
        },
        revokeObjectURL(url) {
            revoked.push(url);
        },
        createAnchor() {
            const attrs: Record<string, string> = Object.create(null);
            return {
                setAttribute(name, value) {
                    attrs[name] = value;
                },
                click() {
                    clicks.push(attrs);
                    if (clickFails)
                        throw new TypeError('Private row/header/token');
                },
            };
        },
    };
    return {
        boundary,
        texts,
        revoked,
        clicks,
        get urls() {
            return urls;
        },
    };
}

it('denies borrowed or unadmitted export without formatting or browser resources', async () => {
    for (const admission of [
        {
            allowed: false,
            borrowedRecords: false,
            cohort: 'portal-grid' as const,
        },
        {
            allowed: true,
            borrowedRecords: true,
            cohort: 'form-linked-grid' as const,
        },
    ]) {
        let formatted = 0;
        const f = platform();
        const current = {
            input: {
                ...input(100),
                admission,
                formatField() {
                    formatted++;
                    return 'Never';
                },
            },
            filename: 'Never',
            platform: f.boundary,
        };
        const controller = createCSVExportController({
            readCurrent: () => current,
        });
        const outcome = await controller.request();
        assert.equal(outcome.status, 'blocked');
        assert.equal(
            outcome.status === 'blocked' && outcome.failure.reason,
            'denied'
        );
        assert.equal(controller.getSnapshot().confirmationOpen, false);
        assert.equal(formatted, 0);
        assert.equal(f.urls, 0);
    }
});

it('preserves native failed/loading/schema precedence before formatting', () => {
    const valid = row([field('Name', 'Value')]);
    const vectors: readonly [readonly CSVExportRow[], string][] = [
        [[{ status: 'loading' }, { status: 'failed' }], 'failed'],
        [
            [
                {
                    status: 'loaded',
                    viewType: 'list',
                    fields: [],
                    hasError: true,
                },
            ],
            'failed',
        ],
        [[{ status: 'loading' }], 'loading'],
        [
            [
                {
                    ...valid,
                    status: 'loaded',
                    viewType: 'list',
                    fields: [],
                    isPaginating: true,
                },
            ],
            'loading',
        ],
        [
            [
                {
                    status: 'loaded',
                    viewType: 'list',
                    fields: [],
                    isReloading: true,
                },
            ],
            'loading',
        ],
        [[{ status: 'loaded', viewType: 'grid', fields: [] }], 'schema'],
        [[row([])], 'schema'],
    ];
    for (const [rows, reason] of vectors) {
        const result = projectCSVExport({ ...input(), rows });
        assert.equal(
            result.status === 'blocked' && result.failure.reason,
            reason
        );
    }
});

it('validates the full schema union including hidden conflicts while allowing missing per-row cells', async () => {
    const base = {
        ...input(),
        rows: [row([field('Name', 'First')]), row([field('Other', 'Second')])],
    };
    assert.equal(
        await serializeCSVExportDocument(ready(base)),
        'Name\nFirst\n\n'
    );
    const result = projectCSVExport({
        ...base,
        rows: [
            row([field('Name', 'First'), field('Hidden', 'A', 'one')]),
            row([field('Hidden', 'B', 'two')]),
        ],
    });
    assert.equal(
        result.status === 'blocked' && result.failure.reason,
        'schema'
    );
    const delivery = platform();
    const conflictingName = createCSVExportController({
        readCurrent: () => ({
            input: {
                ...base,
                rows: [
                    row([field('Name', 'First')]),
                    row([field('Name', 'Second', 'other')]),
                ],
                formatField: () =>
                    assert.fail(
                        'Conflicting schema must refuse before formatting'
                    ),
            },
            filename: 'Synthetic CSV',
            platform: delivery.boundary,
        }),
    });
    const refusal = await conflictingName.request();
    assert.equal(
        refusal.status === 'blocked' && refusal.failure.reason,
        'schema'
    );
    assert.deepEqual(delivery.texts, []);
    assert.deepEqual(delivery.clicks, []);
    assert.equal(delivery.urls, 0);
});

it('falls back only to a unique nonhidden alias of the visible field identity', async () => {
    const current = field('Name', 'Current', 'fldName');
    const legacy = field('Former name', 'Renamed', 'fldName');
    const unread = (name: string, id: string) => ({
        field: field(name, null, id).field,
        get value(): AirtableValue {
            return assert.fail(`Ineligible descriptor was read: ${name}`);
        },
    });
    const source: CSVExportInput = {
        ...input(),
        columns: [
            { key: 'Name', title: 'Visible name' },
            { key: 'Hidden alias', title: 'Hidden', isHidden: true },
        ],
        rows: [
            row([legacy]),
            row([current, unread('Later alias', 'fldName')]),
            row([unread('Hidden alias', 'fldName')]),
            row([unread('Other field', 'fldOther')]),
            row([
                unread('Another alias', 'fldName'),
                unread('Ambiguous alias', 'fldName'),
            ]),
            row([]),
        ],
        formatField({ field: metadata, value }) {
            assert.equal(metadata, current.field);
            return String(value);
        },
    };
    assert.equal(
        await serializeCSVExportDocument(ready(source)),
        'Visible name\nRenamed\nCurrent\n\n\n\n\n'
    );
    assert.equal(
        await serializeCSVExportDocument(
            ready({
                ...input(),
                rows: [
                    row([field('Name', 'Exact', '')]),
                    row([unread('No identity', '')]),
                ],
            })
        ),
        'Name\nExact\n\n'
    );
});

it('uses the last compatible union metadata for every row and permits zero visible columns', async () => {
    const first = field('Name', 'First');
    const last = field('Name', 'Last');
    const metadata = {
        ...last.field,
        config: { type: AirtableFieldType.MULTILINE_TEXT as const },
    };
    const seen: CSVExportFieldValue[] = [];
    const source: CSVExportInput = {
        ...input(),
        rows: [row([first]), row([{ field: metadata, value: last.value }])],
        formatField(descriptor) {
            seen.push(descriptor);
            return String(descriptor.value);
        },
    };
    assert.equal(
        await serializeCSVExportDocument(ready(source)),
        'Name\nFirst\nLast\n'
    );
    assert.deepEqual(
        seen.map((descriptor) => descriptor.value),
        ['First', 'Last']
    );
    assert(seen.every((descriptor) => descriptor.field === metadata));
    const hidden = ready({
        ...source,
        columns: [{ key: 'Name', title: 'Hidden', isHidden: true }],
    });
    assert.equal(hidden.columns.length, 0);
    assert.deepEqual(hidden.rows, [[], []]);
    assert.equal(seen.length, 2);
});

it('preserves prototype keys, duplicate column labels/order and repeated rows', async () => {
    const record = row([
        field('__proto__', 'Proto'),
        field('constructor', 'Constructor'),
    ]);
    const document = ready({
        ...input(),
        columns: [
            { key: 'constructor', title: 'Same' },
            { key: '__proto__', title: 'Same' },
            { key: 'constructor', title: 'Same' },
        ],
        rows: [record, record],
    });
    assert.deepEqual(
        document.columns.map((c) => c.key),
        ['constructor', '__proto__', 'constructor']
    );
    assert.equal(
        await serializeCSVExportDocument(document),
        'Same,Same,Same\nConstructor,Proto,Constructor\nConstructor,Proto,Constructor\n'
    );
});

it('uses raw numeric classification and the exact accepted header/cell neutralization oracle', async () => {
    const numeric = {
        field: {
            id: 'number',
            name: 'Number',
            config: {
                type: AirtableFieldType.NUMBER as const,
                options: { precision: 0 },
            },
        },
        value: -42,
    };
    const document = ready({
        ...input(),
        columns: [
            { key: 'Number', title: '=Header' },
            { key: 'String', title: '+Header' },
            { key: 'Array', title: '@Header' },
        ],
        rows: [
            row([
                numeric,
                field('String', '-42'),
                {
                    field: {
                        id: 'array',
                        name: 'Array',
                        config: { type: AirtableFieldType.MULTIPLE_SELECTS },
                    },
                    value: ['-42'],
                },
            ]),
        ],
    });
    assert.equal(document.rows[0][0].rawWasNumber, true);
    assert.equal(
        await serializeCSVExportDocument(document),
        "'=Header,'+Header,'@Header\n-42,'-42,'-42\n"
    );
    for (const [text, expected] of [
        ['=A', "'=A"],
        ['+A', "'+A"],
        ['-A', "'-A"],
        ['@A', "'@A"],
        ['\tA', "'\tA"],
        [' safe', ' safe'],
    ]) {
        assert.equal(
            await serializeCSVExportDocument({
                columns: [{ key: 'x', title: 'Text' }],
                rows: [[{ readableValue: text, rawWasNumber: false }]],
            }),
            `Text\n${expected}\n`
        );
    }
});

it('keeps literal comparisons in default physical Portal Grid Rich Text CSV cells', async () => {
    const notes = {
        id: 'fldNotes',
        name: 'Notes',
        config: { type: AirtableFieldType.RICH_TEXT as const },
    };
    const comparison = 'Alert if stock < 10 or orders > 20';
    const compact = 'qty<limit && orders>target';
    const compactOr = 'qty<limit or orders>target';
    const elapsed = 'elapsed<time or errors>limit';
    const markup = '<strong>Restock</strong> **today**';
    const malformed = 'Keep <limit=10> and <strong title="unfinished>';
    const cases = [
        [comparison, comparison],
        [markup, 'Restock today'],
        [
            'Stock < 10 <strong title="5 > 3">Restock</strong> **today**',
            'Stock < 10 Restock today',
        ],
        [compact, compact],
        [compactOr, compactOr],
        [elapsed, elapsed],
        ['`' + elapsed + '`', elapsed],
        [
            '<span title="`">Open</span> and <span title="`">Close</span>',
            'Open and Close',
        ],
        ["<time datetime='2026-11-30'>" + elapsed + '</time>', elapsed],
        ["<time datetime='2026-11-30'>Release</time>", 'Release'],
        ['<ul><li>One<li hidden>Two</li></ul>', 'OneTwo'],
        ['<p>First<p hidden>Second</p>', 'FirstSecond'],
        ['A<input disabled>B', 'AB'],
        ['Alpha <https://example.com/path>Beta', 'Alpha Beta'],
        ['Mail <alerts@example.com>.', 'Mail .'],
        ['Mail <mailto:alerts+ops@example.com>.', 'Mail .'],
        ["<SPAN data-id=stock hidden title='5 > 3'>Restock</SPAN>", 'Restock'],
        ['<x-note data-id="stock">Restock</x-note>', 'Restock'],
        ['<svg><title>Stock</title></svg>', 'Stock'],
        ['<svg><title>Stock</title><path d="M0 0L1 1"/></svg>', 'Stock'],
        ['Memo <x-note> pending', 'Memo <x-note> pending'],
        ['North<br>South', 'NorthSouth'],
        [malformed, malformed],
        ['Stock < 10', 'Stock < 10'],
        ['Orders > 20', 'Orders > 20'],
        [null, ''],
        ['Say "restock", please', 'Say "restock", please'],
    ] as const;
    const request: CSVExportInput = {
        ...input(),
        columns: [{ key: 'Notes', title: 'Notes' }],
        rows: cases.map(([value]) => row([{ field: notes, value }])),
    };
    const legacy = 'Alert if stock  20';
    assert.equal(removeMarkdown(comparison), legacy);
    const document = ready(request);
    assert.deepEqual(
        document.rows.map(([cell]) => cell.readableValue),
        cases.map(([, expected]) => expected)
    );
    assert.equal(
        await serializeCSVExportDocument(document),
        [
            'Notes',
            comparison,
            'Restock today',
            'Stock < 10 Restock today',
            compact,
            compactOr,
            elapsed,
            elapsed,
            'Open and Close',
            elapsed,
            'Release',
            'OneTwo',
            'FirstSecond',
            'AB',
            'Alpha Beta',
            'Mail .',
            'Mail .',
            'Restock',
            'Restock',
            'Stock',
            'Stock',
            'Memo <x-note> pending',
            'NorthSouth',
            '"' + malformed.replaceAll('"', '""') + '"',
            'Stock < 10',
            'Orders > 20',
            '',
            '"Say ""restock"", please"',
            '',
        ].join('\n')
    );
    assert.equal(removeMarkdown(comparison), legacy);
    assert.equal(removeMarkdown(compact), 'qtytarget');
    assert.equal(removeMarkdown(compactOr), 'qtytarget');
    assert.equal(removeMarkdown(elapsed), 'elapsedlimit');
    assert.equal(removeMarkdown('`' + elapsed + '`'), 'elapsedlimit');

    const firstRow = {
        ...request,
        rows: [row([{ field: notes, value: comparison }])],
    };
    const formLinked = ready({
        ...firstRow,
        admission: { ...request.admission, cohort: 'form-linked-grid' },
    });
    assert.equal(formLinked.rows[0][0].readableValue, legacy);
    const formula = {
        ...notes,
        config: {
            type: AirtableFieldType.FORMULA as const,
            options: { isValid: true as const, result: notes.config },
        },
    };
    const computed = ready({
        ...request,
        rows: [row([{ field: formula, value: comparison }])],
    });
    assert.equal(computed.rows[0][0].readableValue, legacy);

    const custom = ready({
        ...firstRow,
        formatField: ({ field, value }) => {
            assert.equal(field, notes);
            assert.equal(value, comparison);
            return 'Custom: ' + value;
        },
    });
    assert.equal(custom.rows[0][0].readableValue, 'Custom: ' + comparison);
    const denied = projectCSVExport({
        ...firstRow,
        admission: { ...request.admission, borrowedRecords: true },
        formatField: () => assert.fail('Borrowed CSV must not format cells'),
    });
    assert.equal(
        denied.status === 'blocked' && denied.failure.reason,
        'denied'
    );
    assert.deepEqual(
        request.rows.map(
            (record) => record.status === 'loaded' && record.fields[0].value
        ),
        cases.map(([value]) => value)
    );
});

it('strips matched Portal CSV markup across prose without consuming literal unknown tags', () => {
    for (const [stored, expected] of [
        [
            '<x-note>qty<limit or orders>target</x-note>',
            'qty<limit or orders>target',
        ],
        ['<x-note>\n**Restock**\n</x-note>', 'Restock'],
        ['<x-note data-id="stock"/>Restock', 'Restock'],
        ['qty<limit && orders/>target', 'qty<limit && orders/>target'],
        ['<x-note data-id="unfinished/>', '<x-note data-id="unfinished/>'],
        ['<x-one>Text</x-two>', '<x-one>Text</x-two>'],
        [
            '<x-one><x-two>Text</x-one></x-two>',
            '<x-one><x-two>Text</x-one></x-two>',
        ],
        ['Memo <x-note>\n~~~\n</x-note>\n~~~', 'Memo <x-note>\n\n</x-note>'],
        ['<x-note><span title="</x-note>">Text</span>', '<x-note>Text'],
    ]) {
        assert.equal(removePortalCSVRichTextMarkdown(stored), expected);
    }
});

it('keeps only tight unpaired bare-attribute non-void openers as literal comparison text', () => {
    for (const [stored, expected] of [
        ['elapsed<time or errors>limit', 'elapsed<time or errors>limit'],
        ['π<time or errors>界', 'π<time or errors>界'],
        ['A<time>B', 'AB'],
        ['A <time or errors>B', 'A B'],
        ['A<time or errors> B', 'A B'],
        ["A<time datetime='2026-11-30'>B", 'AB'],
        ['A<time disabled />B', 'AB'],
        ['A<input disabled>B', 'AB'],
        ['elapsed<p or errors>limit', 'elapsedlimit'],
        ['A<time or errors>B</time>', 'AB'],
        [
            "<time datetime='2026-11-30'>elapsed<time or errors>limit</time>",
            'elapsed<time or errors>limit',
        ],
        ['<time>Start<time hidden>Middle</time>End</time>', 'StartMiddleEnd'],
        ['A<time>beforeB<time hidden>C</time>D</time>', 'AbeforeBCD'],
        [
            "elapsed<time or errors>limit then <time datetime='2026-11-30'>Release</time>",
            'elapsed<time or errors>limit then Release',
        ],
    ]) {
        assert.equal(removePortalCSVRichTextMarkdown(stored), expected);
    }
});

it('keeps inline code angles literal while preserving CSV Markdown handling around them', () => {
    for (const [stored, expected] of [
        ['Use `<strong>Keep</strong>` now', 'Use <strong>Keep</strong> now'],
        ['`elapsed<p or errors>limit`', 'elapsed<p or errors>limit'],
        [
            '<span title="`">Open</span> and <span title="`">Close</span>',
            'Open and Close',
        ],
        [
            'Use ``<span title="`">Keep</span>`` now',
            'Use <span title="`">Keep</span> now',
        ],
        [
            '[Use `<strong>`](https://example.com/a(b(c)) "`") and `<em>`',
            '[Use <strong>](https://example.com/a(b(c)) "`") and <em>',
        ],
        [
            '[Open](https://example.com "`") and `<strong>`',
            '[Open](https://example.com "`") and <strong>',
        ],
        [
            'Use ``<strong>a`b</strong>`` and **ready**',
            'Use <strong>a`b</strong> and ready',
        ],
        ['Use `**<strong>**` now', 'Use <strong> now'],
        ['Use `unfinished <strong>Ready</strong>', 'Use `unfinished Ready'],
        ['Keep \\`<strong>Hi</strong>`', 'Keep \\`Hi`'],
        ['Use \\``<br>` here', 'Use \\`<br> here'],
        ['Use `<br>\\` here', 'Use <br>\\ here'],
        ['Use \\\\`<br>` here', 'Use \\\\<br> here'],
        [
            '\uE000\uE001 Use `<br>` \uE000\uE002',
            '\uE000\uE001 Use <br> \uE000\uE002',
        ],
    ]) {
        assert.equal(removePortalCSVRichTextMarkdown(stored), expected);
    }
});

it('rounds physical Portal Grid percentages from the original fraction', async () => {
    const rate = {
        id: 'rate',
        name: 'Rate',
        config: {
            type: AirtableFieldType.PERCENT as const,
            options: { precision: 2 },
        },
    };
    const request = {
        ...input(),
        columns: [{ key: 'Rate', title: 'Rate' }],
        rows: [
            0.080049,
            0.08005,
            0.080051,
            -0.08005,
            0,
            12.34565,
            1e19,
            null,
        ].map((value) => row([{ field: rate, value }])),
    };
    const document = ready(request);
    assert.deepEqual(
        document.rows.map(([cell]) => cell.rawWasNumber),
        [true, true, true, true, true, true, true, false]
    );
    assert.equal(
        await serializeCSVExportDocument(document),
        'Rate\n8.00%\n8.01%\n8.01%\n-8.01%\n0.00%\n1234.57%\n1e+21%\n\n'
    );

    const custom = ready({
        ...request,
        formatField: ({ value }) => (value === null ? '' : String(value)),
    });
    assert.equal(
        await serializeCSVExportDocument(custom),
        'Rate\n0.080049\n0.08005\n0.080051\n-0.08005\n0\n12.34565\n10000000000000000000\n\n'
    );
});

it('exports blank Barcode objects without dropping Portal Grid rows or changing legacy formatting', async () => {
    const barcode = (value: unknown): CSVExportFieldValue => ({
        field: {
            id: 'fldBarcode',
            name: 'Barcode',
            config: { type: AirtableFieldType.BARCODE, options: null },
        },
        value: value as AirtableValue,
    });
    const withBarcode = (value: unknown): CSVExportInput => ({
        ...input(),
        columns: [
            { key: 'Name', title: 'Name' },
            { key: 'Barcode', title: 'Barcode' },
        ],
        rows: [
            row([field('Name', 'First project'), barcode(value)]),
            row([
                field('Name', 'Second project'),
                barcode({ text: '00001234', type: 'ean13' }),
            ]),
        ],
    });
    for (const value of [{}, { type: 'pdf417' }, null, { text: '' }]) {
        assert.equal(
            await serializeCSVExportDocument(ready(withBarcode(value))),
            'Name,Barcode\nFirst project,\nSecond project,00001234\n'
        );
    }
    assert.equal(
        await serializeCSVExportDocument(
            ready(withBarcode({ text: 'Legacy', type: 7, extra: true }))
        ),
        'Name,Barcode\nFirst project,Legacy\nSecond project,00001234\n'
    );
    for (const value of [
        1234,
        [{ text: 'other' }],
        { type: 7 },
        { text: 1234 },
        { extra: true },
        { type: 'pdf417', extra: true },
    ]) {
        const result = projectCSVExport(withBarcode(value));
        assert.equal(result.status, 'blocked');
        assert.equal(result.failure.reason, 'unexpected');
    }
});

it('preserves header-only Unicode, quotes and newlines without mutating lookup keys', async () => {
    const document = Object.freeze({
        columns: Object.freeze([
            Object.freeze({ key: '__proto__', title: '=世界,"Q"\nNext' }),
        ]),
        rows: Object.freeze([]),
    });
    assert.equal(
        await serializeCSVExportDocument(document),
        '"\'=世界,""Q""\nNext"\n'
    );
    assert.equal(document.columns[0].key, '__proto__');
});

it('detaches raw metadata/values synchronously and refuses asynchronous formatter output', () => {
    const descriptor = field('Name', 'Before');
    const columns = [{ key: 'Name', title: 'Before header' }];
    const source = { ...input(), columns, rows: [row([descriptor])] };
    const document = ready(source);
    descriptor.field.name = 'After';
    columns[0].title = 'After header';
    assert.equal(document.columns[0].title, 'Before header');
    assert.equal(document.rows[0][0].readableValue, 'Before');
    const result = projectCSVExport({
        ...input(),
        // @ts-expect-error JavaScript consumers must not return an async formatter
        formatField: () => Promise.resolve('Wrong'),
    });
    assert.equal(
        result.status === 'blocked' && result.failure.reason,
        'unexpected'
    );
});

it('keeps unresolved linked labels private with the standalone formatter', () => {
    const descriptor: CSVExportFieldValue = {
        field: {
            id: 'linked',
            name: 'Name',
            config: {
                type: AirtableFieldType.MULTIPLE_RECORD_LINKS,
                options: {
                    linkedTableId: 'table',
                },
            },
        },
        value: ['recSecret12345678'],
    };
    const document = ready({
        ...input(),
        rows: [row([descriptor])],
        unavailableLinkedRecordPlaceholder: 'Unavailable',
    });
    assert.equal(document.rows[0][0].readableValue, 'Unavailable');
    assert(!JSON.stringify(document).includes('recSecret'));
});

it('keeps linked Formula values together for the default Portal Grid formatter', () => {
    const descriptor: CSVExportFieldValue = {
        field: {
            id: 'formula-links',
            name: 'Name',
            config: {
                type: AirtableFieldType.FORMULA,
                options: {
                    isValid: true,
                    result: {
                        type: AirtableFieldType.MULTIPLE_RECORD_LINKS,
                        options: { linkedTableId: 'table' },
                    },
                },
            },
        },
        value: ['rec12345678901234', 'Supplied label'],
    };
    const data = {
        ...input(),
        unavailableLinkedRecordPlaceholder: 'Unavailable',
        rows: [
            row([descriptor]),
            row([{ ...descriptor, value: [] }]),
            row([{ ...descriptor, value: null }]),
            row([{ ...descriptor, value: 'Supplied label' }]),
            row([{ ...descriptor, value: 'rec12345678901234' }]),
        ],
    };
    assert.deepEqual(
        ready(data).rows.map(([cell]) => cell.readableValue),
        ['Unavailable, Supplied label', '', '', 'Supplied label', 'Unavailable']
    );
    assert.deepEqual(
        projectCSVExport({
            ...data,
            admission: { ...data.admission, cohort: 'form-linked-grid' },
        }).status,
        'blocked'
    );
});

it('exports linked Rollup labels without exposing opaque record IDs in Portal Grid', async () => {
    const descriptor: CSVExportFieldValue = {
        field: {
            id: 'rollup-links',
            name: 'Related',
            config: {
                type: AirtableFieldType.ROLLUP,
                options: {
                    isValid: true,
                    result: {
                        type: AirtableFieldType.MULTIPLE_RECORD_LINKS,
                        options: { linkedTableId: 'tblLinked' },
                    },
                },
            },
        },
        value: ['rec12345678901234', 'Supplied label'],
    };
    const document = ready({
        ...input(),
        columns: [
            { key: 'Company', title: 'Company' },
            { key: 'Related', title: 'Related' },
        ],
        rows: [row([field('Company', 'Acme'), descriptor])],
        unavailableLinkedRecordPlaceholder: 'Unavailable',
    });
    const csv = await serializeCSVExportDocument(document);
    const parsed = Papa.parse(csv.trimEnd(), {
        delimiter: ',',
        dynamicTyping: false,
        worker: false,
        download: false,
    });
    assert.deepEqual(parsed.errors, []);
    assert.deepEqual(parsed.data, [
        ['Company', 'Related'],
        ['Acme', 'Unavailable, Supplied label'],
    ]);
});

it('downloads admitted collaborator labels in order without recovering unavailable email', async () => {
    const zeta = {
        id: 'usrZeta',
        name: 'Zeta Person',
        email: 'z@example.invalid',
    };
    const fallback = {
        id: 'usrEmail',
        name: '',
        email: 'fallback@example.invalid',
    };
    const alpha = {
        id: 'usrAlpha',
        name: 'Alpha Person',
        email: 'a@example.invalid',
    };
    const unavailable = { id: 'usrUnavailable', name: '', email: '' };
    const hiddenEmail = 'unavailable@example.invalid';
    const choices = [{ ...unavailable, email: hiddenEmail }];
    const team = {
        id: 'fldTeam',
        name: 'Collaborators',
        config: {
            type: AirtableFieldType.MULTIPLE_COLLABORATORS,
            options: { choices },
        },
    } as const;
    const owner = {
        id: 'fldOwner',
        name: 'Owner',
        config: {
            type: AirtableFieldType.SINGLE_COLLABORATOR,
            options: { choices },
        },
    } as const;
    let hiddenReads = 0;
    const hidden = {
        field: { ...owner, id: 'fldHidden', name: 'Redacted column' },
        get value() {
            hiddenReads++;
            return choices[0]!;
        },
    };
    const recEmail = row([
        { field: team, value: [fallback] },
        { field: owner, value: fallback },
        hidden,
    ]);
    const recTeam = row([
        { field: team, value: [zeta, fallback, alpha, zeta] },
        { field: owner, value: zeta },
    ]);
    const recEmpty = row([{ field: team, value: [] }]);
    const recUnavailable = row([
        { field: team, value: [unavailable] },
        { field: owner, value: unavailable },
    ]);
    const f = platform();
    const controller = createCSVExportController({
        readCurrent: () => ({
            input: {
                ...input(),
                columns: [
                    { key: team.name, title: team.name },
                    { key: owner.name, title: owner.name },
                    {
                        key: hidden.field.name,
                        title: hidden.field.name,
                        isHidden: true,
                    },
                ],
                rows: [recEmail, recTeam, recEmpty, recUnavailable],
            },
            filename: 'Synthetic collaborators.csv',
            platform: f.boundary,
        }),
    });

    assert.equal((await controller.request()).status, 'delivered');
    assert.equal(f.clicks.length, 1);
    assert.equal(f.clicks[0]?.download, 'Synthetic collaborators.csv');
    assert.equal(f.texts.length, 1);
    assert.equal(hiddenReads, 0);
    assert(!f.texts[0]!.includes(hiddenEmail));
    const parsed = Papa.parse(f.texts[0]!.trimEnd(), {
        delimiter: ',',
        dynamicTyping: false,
        worker: false,
        download: false,
    });
    assert.deepEqual(parsed.errors, []);
    assert.deepEqual(parsed.data, [
        ['Collaborators', 'Owner'],
        ['fallback@example.invalid', 'fallback@example.invalid'],
        [
            'Zeta Person, fallback@example.invalid, Alpha Person, Zeta Person',
            'Zeta Person',
        ],
        ['', ''],
        ['', ''],
    ]);
});

it('uses current confirmation data/policy and zero/99/100 row boundaries', async () => {
    const f = platform();
    let current: CSVExportRequest = {
        input: input(100),
        filename: 'Original filename',
        platform: f.boundary,
    };
    const controller = createCSVExportController({
        readCurrent: () => current,
    });
    assert.equal((await controller.request()).status, 'confirmation');
    assert.equal(f.urls, 0);
    current = { ...current, input: input(0) };
    assert.equal((await controller.confirm()).status, 'empty');
    assert.equal(f.urls, 0);
    current = { ...current, input: input(100) };
    await controller.request();
    controller.dismiss();
    assert.equal(f.urls, 0);
    await controller.request();
    current = {
        ...current,
        input: {
            ...input(),
            admission: { ...input().admission, borrowedRecords: true },
        },
    };
    assert.equal((await controller.confirm()).status, 'blocked');
    assert.equal(f.urls, 0);
    current = { ...current, input: input(99), filename: 'Current filename' };
    assert.equal((await controller.request()).status, 'delivered');
    assert.equal(f.texts[0].split('\n').length, 101);
    assert.equal(f.clicks[0].download, 'Current filename');
    assert.deepEqual(f.revoked, ['blob:synthetic-1']);
});

it('completes each detached allocated attempt after input replacement and permits explicit repeats', async () => {
    const f = platform();
    let current: CSVExportRequest = {
        input: input(),
        filename: 'Captured filename',
        platform: f.boundary,
    };
    const controller = createCSVExportController({
        readCurrent: () => current,
    });
    const first = controller.request();
    current = {
        ...current,
        input: { ...input(), rows: [row([field('Name', 'Replacement')])] },
        filename: 'Replacement filename',
    };
    const second = controller.request();
    assert.equal((await first).status, 'delivered');
    assert.equal((await second).status, 'delivered');
    assert.equal(f.texts[0], 'Name\nOriginal\n');
    assert.equal(f.texts[1], 'Name\nReplacement\n');
    assert.deepEqual(
        f.clicks.map((x) => x.download),
        ['Captured filename', 'Replacement filename']
    );
    assert.deepEqual(f.revoked, ['blob:synthetic-1', 'blob:synthetic-2']);
    assert.equal(controller.getSnapshot().pendingCount, 0);
});

it('classifies formatter failure without resource allocation or data-bearing diagnostics', async () => {
    const f = platform();
    const controller = createCSVExportController({
        readCurrent: () => ({
            input: {
                ...input(),
                formatField() {
                    throw new TypeError('Private headers/tokens/rows');
                },
            },
            filename: 'Private filename',
            platform: f.boundary,
        }),
    });
    const result = await controller.request();
    assert.equal(result.status, 'blocked');
    if (result.status !== 'blocked') throw new Error('Expected failure');
    assert.equal(result.failure.errorType, 'TypeError');
    assert.equal(result.failure.message, 'CSV export failed: unexpected');
    assert(!JSON.stringify(result.failure).includes('Private'));
    assert.equal(f.urls, 0);
    assert.equal(f.texts.length, 0);
});

it('revokes the exact allocated URL when anchor creation or click throws without automatic retry', async () => {
    for (const failurePoint of ['anchor', 'click']) {
        const f = platform(true);
        const boundary =
            failurePoint === 'click'
                ? f.boundary
                : {
                      ...f.boundary,
                      createAnchor() {
                          throw new TypeError('Private anchor failure');
                      },
                  };
        const controller = createCSVExportController({
            readCurrent: () => ({
                input: input(),
                filename: 'Exact name',
                platform: boundary,
            }),
        });
        const result = await controller.request();
        assert.equal(result.status, 'blocked');
        assert.equal(f.clicks.length, failurePoint === 'click' ? 1 : 0);
        assert.equal(f.urls, 1);
        assert.deepEqual(f.revoked, ['blob:synthetic-1']);
        assert.equal(controller.getSnapshot().pendingCount, 0);
    }
});
