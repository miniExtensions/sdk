import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    projectFormHeader,
    resolveFormDisplayText,
    resolveFormHeaderTitle,
    resolveFormLogo,
    type FormDisplaySource,
} from '../src/forms/index.js';
import {
    AirtableFieldType,
    removeMarkdown,
    type AirtableField,
    type AirtableValue,
} from '../src/formulas/index.js';
import {
    linkedField,
    numberField,
    syntheticLinkedRecordId,
    syntheticMissingRecordId,
    textField,
} from './fixtures.js';

const missing: FormDisplaySource = {
    type: 'field',
    field: { status: 'missing' },
};
const fieldSource = (
    value: AirtableValue,
    field: AirtableField = textField,
    linkedRecordLabels?: Readonly<Record<string, string | null>>
): FormDisplaySource => ({
    type: 'field',
    field: { status: 'resolved', field, value, linkedRecordLabels },
});
const formulaField: AirtableField = {
    id: 'fld_formula_header',
    name: 'Formula title',
    config: {
        type: AirtableFieldType.FORMULA,
        options: { isValid: true, result: textField.config },
    },
};
const multipleSelectConfig = {
    type: AirtableFieldType.MULTIPLE_SELECTS,
    options: {
        choices: [
            { id: 'optA', name: 'West' },
            { id: 'optB', name: 'East' },
        ],
    },
} satisfies AirtableField['config'];
const choiceFormula: AirtableField = {
    ...formulaField,
    name: 'Service regions',
    config: {
        type: AirtableFieldType.FORMULA,
        options: { isValid: true, result: multipleSelectConfig },
    },
};
const richTextField: AirtableField = {
    id: 'fld_rich_text_header',
    name: 'Rich Text title',
    config: { type: AirtableFieldType.RICH_TEXT, options: null },
};
const logoField: AirtableField = {
    id: 'fld_logo_header',
    name: 'Logo',
    config: { type: AirtableFieldType.MULTIPLE_ATTACHMENTS, options: null },
};

describe('complete Form display source selection', () => {
    it('has no browser or side-effect dependency', () => {
        assert.equal(typeof window, 'undefined');
        assert.equal(typeof document, 'undefined');
        assert.equal(resolveFormDisplayText({ type: 'none' }), null);
        assert.equal(resolveFormLogo({ type: 'none' }), null);
        assert.equal(resolveFormHeaderTitle({ type: 'none' }, 'Form'), null);
    });

    it('preserves authored nonblank static bytes', () => {
        const source: FormDisplaySource = {
            type: 'static',
            value: '  Authored title\nwith a second line  ',
        };
        assert.equal(
            resolveFormHeaderTitle(source, 'Extension fallback'),
            '  Authored title\nwith a second line  '
        );
        assert.equal(
            resolveFormDisplayText(source),
            '  Authored title\nwith a second line  '
        );
    });

    for (const value of [undefined, null, '', '  \n\t ']) {
        it(`uses the extension name for static empty title ${JSON.stringify(value)}`, () => {
            assert.equal(
                resolveFormHeaderTitle({ type: 'static', value }, 'Extension'),
                'Extension'
            );
        });
    }

    it('distinguishes missing schema from a resolved blank or hidden field', () => {
        assert.equal(resolveFormHeaderTitle(missing, 'Extension'), 'Extension');
        assert.equal(resolveFormDisplayText(missing), null);
        for (const value of [undefined, null, '']) {
            const source = fieldSource(value);
            assert.equal(resolveFormHeaderTitle(source, 'Extension'), '');
            assert.equal(
                resolveFormDisplayText(source),
                value == null ? null : ''
            );
        }
    });

    it('uses only the current physical Single collaborator for the title fallback', () => {
        const emailOnly = {
            id: 'usr_email_only',
            name: '',
            email: 'selected@example.invalid',
        };
        const named = {
            id: 'usr_named',
            name: 'Selected person',
            email: 'named@example.invalid',
        };
        const field: AirtableField = {
            id: 'fld_owner',
            name: 'Case owner',
            config: {
                type: AirtableFieldType.SINGLE_COLLABORATOR,
                options: {
                    choices: [
                        { ...emailOnly, email: 'choice@example.invalid' },
                        named,
                    ],
                },
            },
        };
        for (const [value, expected] of [
            [emailOnly, emailOnly.email],
            [named, named.name],
            [{ ...emailOnly, email: '' }, ''],
            [undefined, ''],
            [null, ''],
        ] as const) {
            assert.equal(
                resolveFormHeaderTitle(fieldSource(value, field), 'Extension'),
                expected
            );
        }

        const source = fieldSource(emailOnly, field);
        assert.equal(resolveFormDisplayText(source), '');
        assert.equal(
            projectFormHeader({
                title: source,
                extensionName: 'Extension',
                isRootPublicForm: true,
                isChildForm: true,
            }).title,
            ''
        );
        for (const excluded of [
            { ...field, isComputed: true },
            { ...field, config: { type: AirtableFieldType.CREATED_BY } },
        ] satisfies AirtableField[]) {
            assert.equal(
                resolveFormHeaderTitle(
                    fieldSource(emailOnly, excluded),
                    'Extension'
                ),
                ''
            );
        }
    });

    it('keeps exact source choice through static, field and static transitions', () => {
        const sources: FormDisplaySource[] = [
            { type: 'static', value: 'Static A' },
            fieldSource('Field B'),
            { type: 'static', value: 'Static A' },
        ];
        assert.deepEqual(sources.map(resolveFormDisplayText), [
            'Static A',
            'Field B',
            'Static A',
        ]);
    });

    it('formats accepted values from structural field metadata', () => {
        assert.equal(
            resolveFormDisplayText(fieldSource(12.5, numberField)),
            '12.50'
        );
    });

    it('removes Formula Markdown without losing later lines', () => {
        assert.equal(
            resolveFormHeaderTitle(
                fieldSource(
                    '**First**\nSecond\nThird\nFourth\nFifth\nLast',
                    formulaField
                ),
                'Extension'
            ),
            'First\n\nSecond\n\nThird\n\nFourth\n\nFifth\n\nLast'
        );
        for (const markup of [
            '<p>Formula title</p>',
            '<p title="5 > 3">Formula title</p>',
        ]) {
            assert.equal(
                resolveFormHeaderTitle(
                    fieldSource(markup, formulaField),
                    'Extension'
                ),
                'Formula title'
            );
        }
        assert.equal(
            resolveFormHeaderTitle(
                fieldSource('#123 **alert**', formulaField),
                'Extension'
            ),
            '#123 alert'
        );
    });

    it('formats a Multiple Select Formula title as a full collection', () => {
        for (const [value, expected] of [
            [['West', 'East', 'West'], 'West, East, West'],
            [['East', 'West'], 'East, West'],
            [[], ''],
            [['#ERROR!', '**Remote**', 'West'], '#ERROR!, Remote, West'],
        ] as const) {
            assert.equal(
                resolveFormHeaderTitle(
                    fieldSource([...value], choiceFormula),
                    'Requests'
                ),
                expected
            );
        }
        assert.equal(
            resolveFormHeaderTitle(
                fieldSource(['West', 'East', 'West'], {
                    ...choiceFormula,
                    config: multipleSelectConfig,
                }),
                'Requests'
            ),
            'West, East, West'
        );
    });

    it('preserves validation and native faults for a Multiple Select Formula title', () => {
        const fault = { error: '#ERROR!' };
        for (const value of [fault, [fault]]) {
            assert.equal(
                resolveFormHeaderTitle(
                    fieldSource(value, choiceFormula),
                    'Requests'
                ),
                '#ERROR!'
            );
        }
        const invalid: AirtableField = {
            ...choiceFormula,
            config: {
                type: AirtableFieldType.FORMULA,
                options: { isValid: false },
            },
        };
        assert.equal(
            resolveFormHeaderTitle(fieldSource(['West'], invalid), 'Requests'),
            ''
        );
        assert.throws(
            () =>
                resolveFormHeaderTitle(
                    fieldSource(
                        [{ name: 'West' }] as unknown as AirtableValue,
                        choiceFormula
                    ),
                    'Requests'
                ),
            {
                message:
                    'Expected Service regions to be a array, but found object.',
            }
        );
    });

    it('keeps escaped asterisks in titles projected from physical Rich Text', () => {
        for (const [value, expected] of [
            ['\\*\\*Pasted strong\\*\\*', '**Pasted strong**'],
            ['**Pasted strong**', 'Pasted strong'],
            ['`**VIP**`', 'VIP'],
            ['`**VIP**` and \\*', 'VIP and *'],
            ['**Keep \\* in bold**', 'Keep * in bold'],
            ['\\\\**Bold**\n\\*Next line\\*', '\\Bold\n\n*Next line*'],
            ['\uE0000\uE000 then \\*', '\uE0000\uE000 then *'],
            ['`\\*` then \\*', '\\* then *'],
        ]) {
            assert.equal(
                resolveFormHeaderTitle(
                    fieldSource(value, richTextField),
                    'Extension'
                ),
                expected
            );
        }
    });

    it('keeps literal stock comparison signs in a Formula title only', () => {
        const title = 'Alert if stock < 5 or stock > 30';
        assert.equal(removeMarkdown(title), 'Alert if stock  30');
        assert.equal(
            resolveFormHeaderTitle(
                fieldSource(title, formulaField),
                'Extension'
            ),
            title
        );
        assert.equal(removeMarkdown(title), 'Alert if stock  30');
    });

    it('preserves inline code punctuation only in Formula titles', () => {
        const title = 'Use `**VIP**` and **Save** `<NONE>`.';
        assert.equal(
            resolveFormHeaderTitle(
                fieldSource(title, formulaField),
                'Extension'
            ),
            'Use **VIP** and Save <NONE>.'
        );
        assert.equal(removeMarkdown(title), 'Use VIP and Save .');
        assert.equal(
            resolveFormHeaderTitle(fieldSource(title), 'Extension'),
            title
        );
    });

    it('keeps ordinary title HTML as plain text rather than interpreting it', () => {
        assert.equal(
            resolveFormHeaderTitle(
                fieldSource('<b>Literal title</b>'),
                'Extension'
            ),
            '<b>Literal title</b>'
        );
    });

    it('uses admitted linked display labels and never unresolved record IDs', () => {
        assert.equal(
            resolveFormDisplayText(
                fieldSource(
                    [syntheticLinkedRecordId, syntheticMissingRecordId],
                    linkedField,
                    { [syntheticLinkedRecordId]: 'Readable related item' }
                )
            ),
            'Readable related item'
        );
        assert.equal(
            resolveFormHeaderTitle(
                fieldSource([syntheticLinkedRecordId], linkedField),
                'Extension'
            ),
            ''
        );
    });

    it('uses linked display metadata through a computed linked result', () => {
        const lookup: AirtableField = {
            id: 'fld_lookup_header',
            name: 'Related lookup',
            config: {
                type: AirtableFieldType.MULTIPLE_LOOKUP_VALUES,
                options: { isValid: true, result: linkedField.config },
            },
        };
        assert.equal(
            resolveFormDisplayText(
                fieldSource([syntheticLinkedRecordId], lookup, {
                    [syntheticLinkedRecordId]: 'Current linked label',
                })
            ),
            'Current linked label'
        );
    });

    it('keeps readable linked Rollup labels in Form title order', () => {
        const rollup: AirtableField = {
            id: 'fld_rollup_header',
            name: 'Projects',
            config: {
                type: AirtableFieldType.ROLLUP,
                options: { isValid: true, result: linkedField.config },
            },
        };
        const labels = {
            [syntheticLinkedRecordId]: 'Acme',
            [syntheticMissingRecordId]: null,
        };
        const sources = [
            fieldSource(
                [
                    syntheticLinkedRecordId,
                    syntheticMissingRecordId,
                    'Supplied label',
                    syntheticLinkedRecordId,
                ],
                rollup,
                labels
            ),
            fieldSource([syntheticMissingRecordId], rollup, labels),
            fieldSource([], rollup, labels),
        ];
        assert.deepEqual(
            sources.map((source) => resolveFormHeaderTitle(source, 'Fallback')),
            ['Acme, Supplied label, Acme', '', '']
        );
    });

    it('selects the first attachment original URL instead of thumbnail or later attachment', () => {
        const source = fieldSource(
            [
                {
                    id: 'att_first',
                    url: 'https://cdn.example.invalid/original.png',
                    filename: 'original.png',
                    thumbnails: {
                        full: {
                            url: 'https://cdn.example.invalid/thumbnail.png',
                            width: 300,
                            height: 200,
                        },
                    },
                },
                {
                    id: 'att_second',
                    url: 'https://cdn.example.invalid/second.png',
                },
            ],
            logoField
        );
        assert.equal(
            resolveFormLogo(source),
            'https://cdn.example.invalid/original.png'
        );
        assert.equal(resolveFormLogo(source, true), null);
    });

    for (const value of [
        undefined,
        null,
        '',
        [],
        'https://cdn.example.invalid/not-an-array.png',
        [{ label: 'Facet only', url: null }],
    ] satisfies AirtableValue[]) {
        it(`does not recover a field logo from invalid attachment shape ${JSON.stringify(value)}`, () => {
            assert.equal(resolveFormLogo(fieldSource(value, logoField)), null);
        });
    }

    it('suppresses static logos for child Forms independently of source selection', () => {
        const source: FormDisplaySource = {
            type: 'static',
            value: 'https://cdn.example.invalid/static.png',
        };
        assert.equal(
            resolveFormLogo(source),
            'https://cdn.example.invalid/static.png'
        );
        assert.equal(resolveFormLogo(source, true), null);
        assert.equal(resolveFormLogo(missing), null);
    });
});
