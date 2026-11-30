import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const formulaCompatibilityTypedConsumer = `
import formulaHostMoment from 'host-moment';
import {
    FormulaRunner as HostedFormulaRunner, Interpreter as HostedInterpreter,
    Identifier as HostedIdentifier, type FormulaInterpreterOptions as HostedInterpreterOptions,
    type FormulaDateRuntime as HostedDateRuntime, type FormulaDateValue as HostedDateValue,
    type FormulaFieldReferenceResolution as HostedFieldResolution,
} from '@miniextensions/sdk/formulas';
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
    const previousLocale = hostMoment.locale();
    let formats = 0;
    try {
        for (const [api, ui] of [
            [esm, esmUi],
            [
                consumer('@miniextensions/sdk/formulas'),
                consumer('@miniextensions/sdk/ui'),
            ],
        ]) {
            checkFormulaDatePrecision(api);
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
