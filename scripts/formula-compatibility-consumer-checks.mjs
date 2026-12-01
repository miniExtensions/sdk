import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const formulaCompatibilityTypedConsumer = `
import formulaHostMoment from 'host-moment';
import {
    FormulaRunner as HostedFormulaRunner, Interpreter as HostedInterpreter,
    extractIdentifiersFromFormula as extractHostedIdentifiers,
    Identifier as HostedIdentifier, type FormulaInterpreterOptions as HostedInterpreterOptions,
    type FormulaDateRuntime as HostedDateRuntime, type FormulaDateValue as HostedDateValue,
    type FormulaFieldReferenceResolution as HostedFieldResolution,
} from '@miniextensions/sdk/formulas';
const formulaHostSchema=[{id:'fldPrice',name:'Price'}] as const;
const formulaHostIdentifiers:string[]=extractHostedIdentifiers('Price*Quantity', formulaHostSchema);
const formulaHostMapped:string[][]=['Price','Net-Price'].map(extractHostedIdentifiers);
const formulaHostWithoutSchema:string[]=extractHostedIdentifiers('Net-Price', undefined);
const extractWithOptionalSchema=(schema:typeof formulaHostSchema | undefined):string[]=>
    extractHostedIdentifiers('Price*Quantity',schema);
const forwardLegacyExtraction=(...args:Parameters<typeof extractHostedIdentifiers>)=>extractHostedIdentifiers(...args);
const formulaHostForwarded:string[]=forwardLegacyExtraction('Price');
void [formulaHostIdentifiers,formulaHostMapped,formulaHostWithoutSchema,extractWithOptionalSchema,formulaHostForwarded];
// @ts-expect-error the incidental callback index is not a schema argument
extractHostedIdentifiers('Price', 0);
const formulaHostDateRuntime:HostedDateRuntime=formulaHostMoment;
const formulaHostDateValue:HostedDateValue=formulaHostMoment.utc('2026-05-04');
const formulaHostField:HostedFieldResolution={nativeValue:3,toPrimitive:()=>3};
const formulaHostOptions:HostedInterpreterOptions={legacyRuntime:true,dateRuntime:formulaHostDateRuntime,resolveFieldReference:()=>formulaHostField};
const formulaHostRunner=new HostedFormulaRunner('{Native}+1',false,formulaHostOptions);
const formulaHostInterpreter=new HostedInterpreter(new HostedIdentifier('Native'),true,formulaHostOptions);
void [formulaHostRunner.run(),formulaHostRunner.runWithOutcome(),formulaHostInterpreter.executeWithOutcome(),formulaHostDateValue.clone().startOf('day')];
// @ts-expect-error compatibility is explicitly selected; omission keeps defaults
new HostedFormulaRunner('1',false,{legacyRuntime:false});
// @ts-expect-error primitive conversion must return a captured value synchronously
new HostedFormulaRunner('1',false,{resolveFieldReference:()=>({nativeValue:1,toPrimitive:async()=>1})});
`;

export function checkFormulaDatePrecision({ FormulaRunner }, receipt = {}) {
    const second = 'DATEADD("2026-05-04T12:00:00Z", 1, "second")';
    const noon = 'DATEADD("2026-05-04T12:00:00Z", 0, "seconds")';
    const after = `IS_AFTER(${second}, ${noon})`;
    const legacy = new FormulaRunner(after, false, { legacyRuntime: true });
    Object.assign(receipt, {
        forward: new FormulaRunner(after).run(),
        reverse: new FormulaRunner(`IS_AFTER(${noon}, ${second})`).run(),
        equal: new FormulaRunner(`IS_AFTER(${second}, ${second})`).run(),
        before: new FormulaRunner(`IS_BEFORE(${noon}, (${second}))`).run(),
        chained: new FormulaRunner(
            `IS_AFTER(DATEADD((${second}), 1, "second"), ${second})`
        ).run(),
        secondDisplay: new FormulaRunner(second).run(),
        wholeMinuteDisplay: new FormulaRunner(
            'DATEADD("2026-05-04T12:00:00Z", 30, "minutes")'
        ).run(),
        dayDisplay: new FormulaRunner('DATEADD("2026-05-04", 1, "day")').run(),
        legacy: legacy.run(),
        strictOutcome: legacy.runWithOutcome(),
    });
    assert.deepEqual(receipt, {
        forward: 1,
        reverse: 0,
        equal: 0,
        before: 1,
        chained: 1,
        secondDisplay: '2026-05-04 12:00pm',
        wholeMinuteDisplay: '2026-05-04 12:30pm',
        dayDisplay: '2026-05-05',
        legacy: 0,
        strictOutcome: { type: 'value', value: 1 },
    });

    const formatDate = (operand) =>
        `DATETIME_FORMAT(${operand}, "YYYY-MM-DD HH:mm:ss")`;
    for (const seconds of [1, 2]) {
        const dateAdd = `DATEADD("2026-05-04T12:00:00Z", ${seconds}, "second")`;
        const expected = `2026-05-04 12:00:0${seconds}`;
        const expectedOutcome = { type: 'value', value: expected };
        for (const operand of [dateAdd, `"2026-05-04T12:00:0${seconds}Z"`]) {
            const runner = new FormulaRunner(formatDate(operand));
            assert.equal(runner.run(), expected);
            assert.deepEqual(runner.runWithOutcome(), expectedOutcome);
        }

        const legacyOptions = { legacyRuntime: true };
        const legacyFormatter = new FormulaRunner(
            formatDate(dateAdd),
            false,
            legacyOptions
        );
        const legacyDisplay = new FormulaRunner(
            formatDate('"2026-05-04 12:00pm"'),
            false,
            legacyOptions
        );
        assert.equal(legacyFormatter.run(), legacyDisplay.run());
        assert.deepEqual(legacyFormatter.runWithOutcome(), expectedOutcome);
    }
}

/** The public schema and runner must pick the same dependencies. */
export function checkSchemaAwareFormulaArithmetic(formulas, forms, ui) {
    const {
        FormulaRunner,
        extractIdentifiersFromExpr,
        extractIdentifiersFromFormula,
    } = formulas;
    assert.deepEqual(
        ['Price', 'Net-Price'].map(extractIdentifiersFromFormula),
        [['Price'], ['Net-Price']]
    );
    assert.deepEqual(extractIdentifiersFromFormula('Net-Price', undefined), [
        'Net-Price',
    ]);
    const field = (id, name, type = 'number', options = { precision: 0 }) => ({
        id,
        name,
        description: null,
        isPrimaryField: false,
        isComputed: false,
        config: { type, options },
    });
    const price = field('p', 'Price');
    const quantity = field('q', 'Quantity');
    const net = field('n', 'Net');
    const literal = field('product', 'Price*Quantity');
    const byId = field('Price*Quantity', 'Stored product');
    const netPrice = field('np', 'Net-Price');
    const fields = [price, quantity, net];
    const values = Object.freeze({
        p: 4,
        q: 3,
        n: 10,
        product: 73,
        np: 91,
    });
    const makeContext = (schema) => ({
        record: {
            id: 'recOrder',
            fields: schema.includes(byId)
                ? Object.freeze({ ...values, [byId.id]: 77 })
                : values,
        },
        airtableFields: schema,
        linkedTableLoadingStates: {},
    });
    const rows = [
        [
            'Price*Quantity',
            fields,
            12,
            ['Price', 'Quantity'],
            ['Price*Quantity'],
        ],
        [
            'Price*Quantity',
            [...fields, literal],
            73,
            ['Price*Quantity'],
            ['Price*Quantity'],
        ],
        ['Price*Quantity', [byId], 77, ['Price*Quantity'], ['Price*Quantity']],
        ['Net-Price', [netPrice], 91, ['Net-Price'], ['Net-Price']],
        ['Net-Price', [...fields, netPrice], 91, ['Net-Price'], ['Net-Price']],
        ['Net-Price', fields, 6, ['Net', 'Price'], ['Net-Price']],
        [
            '{Net-Price}',
            [...fields, netPrice],
            91,
            ['Net-Price'],
            ['Net-Price'],
        ],
        ['Price', fields, 4, ['Price'], ['Price']],
        ['R&D', [field('p', 'R&D')], 4, ['R&D'], ['R&D']],
        ['Sku.Q1_2', [field('p', 'Sku.Q1_2')], 4, ['Sku.Q1_2'], ['Sku.Q1_2']],
        [
            'Price * Quantity',
            [...fields, literal],
            12,
            ['Price', 'Quantity'],
            ['Price', 'Quantity'],
        ],
        [
            '{Price}*{Quantity}',
            [...fields, literal],
            12,
            ['Price', 'Quantity'],
            ['Price', 'Quantity'],
        ],
        [
            '{Price*Quantity}',
            [...fields, literal],
            73,
            ['Price*Quantity'],
            ['Price*Quantity'],
        ],
        ['Quantity+1', fields, 4, ['Quantity'], ['Quantity+1']],
        [
            'Price-Quantity',
            fields,
            1,
            ['Price', 'Quantity'],
            ['Price-Quantity'],
        ],
        [
            'Price/Quantity',
            fields,
            1,
            ['Price', 'Quantity'],
            ['Price/Quantity'],
        ],
        [
            'Price+Quantity*2',
            fields,
            10,
            ['Price', 'Quantity'],
            ['Price+Quantity*2'],
        ],
        ['Quantity/2*2', fields, 4, ['Quantity'], ['Quantity/2*2']],
        [
            'Price--Quantity',
            fields,
            7,
            ['Price', 'Quantity'],
            ['Price--Quantity'],
        ],
        [
            'Net-Price * Quantity+1',
            [...fields, netPrice],
            274,
            ['Net-Price', 'Quantity'],
            ['Net-Price', 'Quantity+1'],
        ],
        [
            'Price+{Net-Price}',
            [...fields, netPrice],
            95,
            ['Price', 'Net-Price'],
            ['Price+{Net-Price}'],
        ],
        ['"Price*Quantity + /-"', fields, 'Price*Quantity + /-', [], []],
    ];
    const results = [];
    for (const [source, schema, value, references, legacy] of rows) {
        for (const options of [{}, { legacyRuntime: true }]) {
            const runner = new FormulaRunner(source, false, options);
            assert.deepEqual(
                extractIdentifiersFromExpr(runner.expr),
                legacy,
                source
            );
            runner.context = makeContext(schema);
            assert.equal(runner.run(), value, source);
            assert.deepEqual(
                runner.runWithOutcome(),
                { type: 'value', value },
                source
            );
            assert.deepEqual(
                extractIdentifiersFromExpr(runner.expr),
                references,
                source
            );
            assert.deepEqual(
                extractIdentifiersFromFormula(source, schema),
                references,
                source
            );
            assert.deepEqual(
                extractIdentifiersFromFormula(source),
                legacy,
                source
            );
        }
        results.push({ source, value, references, legacy });
    }

    const rebound = new FormulaRunner('Price*Quantity');
    assert.throws(() => rebound.run(), /Interpreter context must be set/);
    for (const [schema, expected] of [
        [fields, 12],
        [[...fields, literal], 73],
        [fields, 12],
    ]) {
        rebound.context = makeContext(schema);
        assert.equal(rebound.run(), expected);
    }
    const missing = new FormulaRunner('Price*Missing');
    missing.context = makeContext(fields);
    const error = { message: 'Field Missing does not exist.' };
    assert.throws(() => missing.run(), error);
    assert.throws(() => missing.runWithOutcome(), error);
    assert.deepEqual(extractIdentifiersFromFormula('Price*Missing', fields), [
        'Price',
        'Missing',
    ]);
    const incomplete = new FormulaRunner('Price+');
    incomplete.context = makeContext(fields);
    assert.throws(() => incomplete.run(), {
        message: 'Field Price+ does not exist.',
    });
    assert.throws(() => new FormulaRunner('Price +'), /Expected an expression/);
    const quoted = new FormulaRunner('Price+" 1"');
    quoted.context = makeContext(fields);
    assert.equal(quoted.run(), 5);
    assert.throws(
        () => extractIdentifiersFromFormula('Price+" 1"'),
        /Unterminated string/
    );

    const target = field('target', 'Target', 'singleLineText', null);
    const conditions = {
        logicalOperator: 'and',
        conditions: [
            {
                id: 'condition',
                type: 'singleCondition',
                setting: {
                    type: 'equals',
                    fieldType: 'number',
                    idOrName: { type: 'name', name: 'Net-Price' },
                    value: 91,
                },
            },
        ],
    };
    const formField = {
        fieldType: 'singleLineText',
        airtableField: target,
        miniExtConfig: { conditionalFields: conditions },
    };
    const common = {
        airtableFields: [...fields, netPrice, target],
        invalidConditionMode: 'strict',
    };
    const compiled = forms.compileRuntimeConditions({ ...common, conditions });
    assert.equal(compiled.type, 'compiled');
    assert.equal(compiled.formula, '{Net-Price} = 91');
    assert.deepEqual(
        extractIdentifiersFromFormula(compiled.formula, common.airtableFields),
        ['Net-Price']
    );
    const form = [];
    for (const stored of [91, 6]) {
        const drivers = { ...values, np: stored };
        const data = Object.freeze({ ...drivers, target: 'present' });
        const visibility = forms.evaluateFormFieldVisibility({
            ...common,
            data,
            field: formField,
            formRecordType: 'edit',
            evaluationMode: 'runtime',
        });
        const projection = forms.createScalarFormRecordProjection({
            ...common,
            data,
            fieldIds: [target.id],
            fieldIdsToSchemas: { target: formField },
            recordId: 'recOrder',
        });
        assert.equal(visibility.type, stored === 91 ? 'visible' : 'hidden');
        assert.equal(projection.type, 'available');
        assert.deepEqual(
            projection.record.fields,
            stored === 91 ? data : drivers
        );
        assert.deepEqual(
            projection.hiddenFieldIds,
            stored === 91 ? [] : ['target']
        );
        form.push({
            stored,
            visibility: visibility.type,
            hidden: projection.hiddenFieldIds,
        });
    }

    const linked = field('p', 'Price', 'multipleRecordLinks', {
        linkedTableId: 'tblPrice',
    });
    const context = makeContext([linked, quantity, literal]);
    context.linkedTableLoadingStates.tblPrice = { type: 'loading' };
    const reads = [];
    const select = ui.createSelectFormulaEvaluation({
        enabled: true,
        context,
        formulaForChoice: (value) => `Price*Quantity = ${value}`,
        interpreterOptions: {
            resolveFieldReference(reference) {
                reads.push(reference);
                const value =
                    values[
                        reference === 'Price'
                            ? 'p'
                            : reference === 'Quantity'
                              ? 'q'
                              : 'product'
                    ];
                return { nativeValue: value, toPrimitive: () => value };
            },
        },
    });
    assert.equal(select.type, 'evaluate');
    assert.equal(select.matches(73), true);
    context.airtableFields = [linked, quantity];
    assert.equal(select.matches(12), false);
    context.airtableFields = fields;
    assert.equal(select.matches(12), true);
    assert.deepEqual(reads, ['Price*Quantity', 'Price', 'Quantity']);
    return { results, compiled: compiled.formula, form, selectReads: reads };
}

export function checkStrictRegexReplacement({ FormulaRunner }) {
    const source = 'Pending / PENDING / paid';
    const record = Object.freeze({
        id: 'recA',
        fields: Object.freeze({ fldStatus: source }),
    });
    const context = {
        record,
        airtableFields: [
            {
                id: 'fldStatus',
                name: 'Status',
                description: null,
                isPrimaryField: true,
                isComputed: false,
                config: { type: 'singleLineText' },
            },
        ],
        linkedTableLoadingStates: {},
    };
    const makeRunner = (formula, options) => {
        const runner = new FormulaRunner(formula, false, options);
        runner.context = context;
        return runner;
    };
    const replaceFormula = (pattern, replacement) =>
        `REGEX_REPLACE({Status}, ${JSON.stringify(pattern)}, ${JSON.stringify(replacement)})`;

    for (const [pattern, replacement, expected] of [
        ['(?i)pending', 'Open', 'Open / Open / paid'],
        ['(?i)archived', 'Open', source],
        ['Pending', 'Open', 'Open / PENDING / paid'],
        ['[Pp][Ee][Nn][Dd][Ii][Nn][Gg]', 'Open', 'Open / Open / paid'],
        ['(?i)(pend)(ing)', '$2:$1', 'ing:Pend / ING:PEND / paid'],
        [
            '(?i)(?<status>pending)',
            '<$<status>>',
            '<Pending> / <PENDING> / paid',
        ],
        ['(?i)pending', '[$&] $$', '[Pending] $ / [PENDING] $ / paid'],
        [
            '(?i) / pending / ',
            "[$`][$&][$']",
            'Pending[Pending][ / PENDING / ][paid]paid',
        ],
    ]) {
        const runner = makeRunner(replaceFormula(pattern, replacement));
        assert.equal(runner.run(), expected, pattern);
        assert.deepEqual(
            runner.runWithOutcome(),
            { type: 'value', value: expected },
            pattern
        );
    }

    const legacy = makeRunner(replaceFormula('(?i)pending', 'Open'), {
        legacyRuntime: true,
    });
    assert.throws(() => legacy.run(), SyntaxError);
    assert.deepEqual(legacy.runWithOutcome(), {
        type: 'value',
        value: 'Open / Open / paid',
    });
    assert.throws(() => legacy.run(), SyntaxError);

    for (const pattern of [
        '[',
        '(?i)[',
        '(?i)(?i)pending',
        'pend(?i)ing',
        '(?im)pending',
        '(?m)pending',
    ]) {
        for (const options of [undefined, { legacyRuntime: true }]) {
            const runner = makeRunner(replaceFormula(pattern, 'Open'), options);
            assert.throws(() => runner.run(), SyntaxError, pattern);
            assert.throws(() => runner.runWithOutcome(), SyntaxError, pattern);
        }
    }

    const match = makeRunner('REGEX_MATCH({Status}, "(?i)pending")');
    const legacyMatch = makeRunner('REGEX_MATCH({Status}, "(?i)pending")', {
        legacyRuntime: true,
    });
    assert.equal(match.run(), 1);
    assert.deepEqual(match.runWithOutcome(), { type: 'value', value: 1 });
    assert.equal(legacyMatch.run(), '#ERROR!');
    assert.deepEqual(legacyMatch.runWithOutcome(), { type: 'value', value: 1 });
    assert.deepEqual(record, { id: 'recA', fields: { fldStatus: source } });
}

/** Public installed exports; separate Moment versions model a real host. */
export async function checkFormulaCompatibilityConsumer({ consumerDirectory }) {
    const consumer = createRequire(join(consumerDirectory, 'package.json'));
    const hostMoment = consumer('host-moment');
    consumer('host-moment/locale/fr.js');
    const sdkMoment = consumer('moment');
    assert.equal(hostMoment.version, '2.30.1');
    assert.equal(sdkMoment.version, '2.31.0');
    assert.notEqual(hostMoment, sdkMoment);
    const esm = await import(
        pathToFileURL(
            join(
                consumerDirectory,
                'node_modules/@miniextensions/sdk/dist/esm/formulas/index.js'
            )
        ).href
    );
    const esmUi = await import(
        pathToFileURL(
            join(
                consumerDirectory,
                'node_modules/@miniextensions/sdk/dist/esm/ui/index.js'
            )
        ).href
    );
    const esmForms = await import(
        pathToFileURL(
            join(
                consumerDirectory,
                'node_modules/@miniextensions/sdk/dist/esm/forms/index.js'
            )
        ).href
    );
    const previousLocale = hostMoment.locale();
    let formats = 0;
    try {
        for (const [api, forms, ui] of [
            [esm, esmForms, esmUi],
            [
                consumer('@miniextensions/sdk/formulas'),
                consumer('@miniextensions/sdk/forms'),
                consumer('@miniextensions/sdk/ui'),
            ],
        ]) {
            checkFormulaDatePrecision(api);
            checkStrictRegexReplacement(api);
            checkSchemaAwareFormulaArithmetic(api, forms, ui);
            const alpha = { id: 'alpha', name: 'Alpha' };
            const beta = { id: 'beta', name: 'Beta' };
            for (const lineEnding of ['\n', '\r\n']) {
                const result = ui.projectSelectChoices({
                    choices: [alpha, beta],
                    selectedValues: [],
                    getValue: (choice) => choice.name,
                    allowedOptionIds: null,
                    retainSelected: true,
                    evaluation: ui.createSelectFormulaEvaluation({
                        enabled: true,
                        context: {
                            record: { id: 'rec_original', fields: {} },
                            airtableFields: [],
                            linkedTableLoadingStates: {},
                        },
                        formulaForChoice: (choice) =>
                            choice === alpha
                                ? `RECORD_ID() =${lineEnding}'rec_original'`
                                : 'FALSE()',
                    }),
                });
                assert.deepEqual(result, { status: 'ready', choices: [alpha] });
                assert.equal(result.choices[0], alpha);
            }
            assert.equal(
                new api.Lexer('1 +\r\n2\r\n').tokenize({
                    cache: false,
                    maxTokens: 3,
                }).length,
                3
            );
            assert.equal(
                new api.FormulaRunner('"first\r\nsecond"').run(),
                'first\r\nsecond'
            );
            const suppliedLabel = 'recording session';
            const missingRecordId = 'rec12345678901234';
            const resolvedRecordId = 'rec00000000000001';
            assert.equal(suppliedLabel.length, missingRecordId.length);
            const recordReads = [];
            const records = new Proxy(
                {
                    [resolvedRecordId]: {
                        id: resolvedRecordId,
                        fields: { fld_label: 'Evening' },
                    },
                },
                {
                    get(target, key, receiver) {
                        recordReads.push(key);
                        return Reflect.get(target, key, receiver);
                    },
                }
            );
            assert.equal(
                api.getReadableStringFromAirtableValue({
                    value: [missingRecordId, suppliedLabel, resolvedRecordId],
                    airtableFieldConfig: {
                        type: 'multipleRecordLinks',
                        options: { linkedTableId: 'tbl_linked' },
                    },
                    fieldName: 'Related',
                    source: {
                        type: 'airtableMock',
                        doNotReturnRecordIdsForLinkedRecords: true,
                        unavailableLinkedRecordPlaceholder: 'Unavailable',
                        linkedTableStates: {
                            tbl_linked: {
                                type: 'loaded',
                                data: {
                                    state: {
                                        airtableFields: [
                                            {
                                                id: 'fld_label',
                                                name: 'Label',
                                                isPrimaryField: true,
                                                config: {
                                                    type: 'singleLineText',
                                                },
                                            },
                                        ],
                                        recordIdsToAirtableRecords: records,
                                    },
                                },
                            },
                        },
                    },
                }),
                'Unavailable, recording session, Evening'
            );
            assert.deepEqual(recordReads, [missingRecordId, resolvedRecordId]);
            const formula = 'DATETIME_FORMAT("2026-05-04", "MMMM")';
            const defaultRunner = new api.FormulaRunner(formula);
            const defaultMonth = defaultRunner.run();
            const dateRuntime = Object.assign(
                () => hostMoment.utc('2026-05-04T12:00:00Z').utcOffset(840),
                {
                    utc: (...args) => hostMoment.utc(...args),
                }
            );
            const compatible = new api.FormulaRunner(formula, false, {
                legacyRuntime: true,
                dateRuntime,
            });
            for (const [locale, month] of [
                ['fr', 'mai'],
                ['en', 'May'],
                ['fr', 'mai'],
            ]) {
                hostMoment.locale(locale);
                assert.equal(compatible.run(), month);
                assert.deepEqual(compatible.runWithOutcome(), {
                    type: 'value',
                    value: month,
                });
                assert.equal(defaultRunner.run(), defaultMonth);
            }
            assert.equal(
                new api.FormulaRunner('TODAY()', false, {
                    legacyRuntime: true,
                    dateRuntime,
                }).run(),
                '2026-05-05'
            );
            assert.equal(
                new api.FormulaRunner('(1/0)+1').run(),
                api.AIRTABLE_FORMULA_ERROR_VALUE
            );
            const permissive = new api.FormulaRunner('(1/0)+1', false, {
                legacyRuntime: true,
            });
            assert.equal(permissive.run(), Infinity);
            assert.deepEqual(permissive.runWithOutcome(), {
                type: 'error',
                code: 'non-finite-result',
            });
            assert.equal(permissive.run(), Infinity);
            let reads = 0;
            let conversions = 0;
            const cells = {
                get Native() {
                    reads++;
                    return reads === 1
                        ? { error: '#ERROR!' }
                        : 'A second read would lose fault provenance';
                },
            };
            const native = new api.FormulaRunner('{Native}', false, {
                legacyRuntime: true,
                resolveFieldReference: () => {
                    const nativeValue = cells.Native;
                    return {
                        nativeValue,
                        toPrimitive: () => {
                            conversions++;
                            return '#ERROR!';
                        },
                    };
                },
            });
            assert.deepEqual(native.runWithOutcome(), {
                type: 'error',
                code: 'runtime-error',
            });
            assert.equal(reads, 1);
            assert.equal(conversions, 0);
            reads = 0;
            assert.equal(native.run(), '#ERROR!');
            assert.equal(reads, 1);
            assert.equal(conversions, 1);
            formats++;
        }
    } finally {
        hostMoment.locale(previousLocale);
    }
    return formats;
}
