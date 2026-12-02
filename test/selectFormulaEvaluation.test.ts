import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    createSelectFormulaEvaluation,
    createSelectConditionEvaluation,
} from '../src/ui/selectFormulaEvaluation.js';
import { projectSelectChoices } from '../src/ui/selectChoiceProjection.js';
import FormulaRunner from '../src/formulas/runner.js';
import type { InterpreterContext } from '../src/formulas/interpreter/interpreter.js';

const context: InterpreterContext = {
    record: { id: 'rec_original', fields: {} },
    airtableFields: [],
    linkedTableLoadingStates: {},
};
describe('portable Select formula evaluation', () => {
    it('keeps skip and unavailable distinct without compiling', () => {
        const formulaForChoice = () => {
            throw new Error('must stay lazy');
        };
        assert.equal(
            createSelectFormulaEvaluation({
                enabled: false,
                context,
                formulaForChoice,
            }).type,
            'skip'
        );
        assert.equal(
            createSelectFormulaEvaluation({
                enabled: true,
                readOnly: true,
                context,
                formulaForChoice,
            }).type,
            'skip'
        );
        assert.equal(
            createSelectFormulaEvaluation({
                enabled: true,
                context: null,
                formulaForChoice,
            }).type,
            'unavailable'
        );
    });
    it('executes lazily against the original record identity and propagates compiler errors', () => {
        const visited: string[] = [];
        const result = createSelectFormulaEvaluation({
            enabled: true,
            context,
            formulaForChoice(choice: string) {
                visited.push(choice);
                if (choice === 'bad') throw new Error('compile failed');
                return "RECORD_ID() = 'rec_original'";
            },
        });
        assert.deepEqual(visited, []);
        assert.equal(result.type, 'evaluate');
        if (result.type !== 'evaluate') throw new Error('missing evaluator');
        assert.equal(result.matches('good'), true);
        assert.throws(() => result.matches('bad'), /compile failed/);
        assert.deepEqual(visited, ['good', 'bad']);
    });
    it('retains the same unselected choices for LF and CRLF formula line endings', () => {
        const alpha = { id: 'alpha', name: 'Alpha' };
        const beta = { id: 'beta', name: 'Beta' };
        const project = (formula: string) =>
            projectSelectChoices({
                choices: [alpha, beta],
                selectedValues: [],
                getValue: (choice) => choice.name,
                allowedOptionIds: null,
                retainSelected: true,
                evaluation: createSelectFormulaEvaluation({
                    enabled: true,
                    context,
                    formulaForChoice: (choice: typeof alpha) =>
                        choice === alpha ? formula : 'FALSE()',
                }),
            });
        for (const lineEnding of ['\n', '\r\n']) {
            const result = project(`RECORD_ID() =${lineEnding}'rec_original'`);
            assert.deepEqual(result, { status: 'ready', choices: [alpha] });
            assert.equal(result.choices[0], alpha);
        }
        assert.deepEqual(project('RECORD_ID() =\r\n'), {
            status: 'retained-selected',
            reason: 'evaluation-error',
            choices: [],
        });
    });
    it('treats only a Select rule’s omitted false branch like an empty fallback', () => {
        const alpha = { id: 'alpha', name: 'Alpha' };
        const beta = { id: 'beta', name: 'Beta' };
        const omittedFalse = 'IF(RECORD_ID()="rec_other","offer")';
        const legacyRunner = new FormulaRunner(omittedFalse, false, {
            legacyRuntime: true,
        });
        legacyRunner.context = context;
        const project = (
            formula: string,
            selectedValues: readonly string[] = []
        ) =>
            projectSelectChoices({
                choices: [alpha, beta],
                selectedValues,
                getValue: (choice) => choice.name,
                allowedOptionIds: null,
                retainSelected: true,
                evaluation: createSelectFormulaEvaluation({
                    enabled: true,
                    context,
                    formulaForChoice: (choice: typeof alpha) =>
                        choice === alpha ? formula : 'TRUE()',
                }),
            });
        for (const formula of [
            omittedFalse,
            `((${omittedFalse}))`,
            'IF(RECORD_ID()="rec_other","offer","")',
            'FALSE()',
            `${omittedFalse}=""`,
        ]) {
            assert.deepEqual(
                project(formula),
                { status: 'ready', choices: [beta] },
                formula
            );
        }
        for (const formula of [
            'IF(RECORD_ID()="rec_original","offer")',
            'IF(TRUE())',
            'IF(TRUE(), IF(TRUE()))',
            'IF(FALSE(), "offer", IF(TRUE()))',
        ]) {
            assert.deepEqual(
                project(formula),
                { status: 'ready', choices: [alpha, beta] },
                formula
            );
        }
        const selected = Object.freeze(['Alpha']);
        assert.deepEqual(project(omittedFalse, selected), {
            status: 'ready',
            choices: [alpha, beta],
        });
        assert.deepEqual(selected, ['Alpha']);
        assert.equal(legacyRunner.run(), undefined);
        assert.deepEqual(project('IF(FALSE(),)', ['Beta']), {
            status: 'retained-selected',
            reason: 'evaluation-error',
            choices: [beta],
        });
    });
    it('distinguishes empty linked state from all-loading without eager conversion', () => {
        const linkedContext: InterpreterContext = {
            record: context.record,
            airtableFields: [
                {
                    id: 'fld_link',
                    name: 'Links',
                    config: {
                        type: 'multipleRecordLinks',
                        options: { linkedTableId: 'tbl_link' },
                    },
                },
            ],
            linkedTableLoadingStates: {},
        };
        let converted = 0;
        const result = createSelectFormulaEvaluation({
            enabled: true,
            context: linkedContext,
            formulaForChoice: () => "{fld_link} = 'linked'",
            interpreterOptions: {
                resolveFieldReference: () => ({
                    nativeValue: 'linked',
                    toPrimitive: () => {
                        converted += 1;
                        return 'linked';
                    },
                }),
            },
        });
        if (result.type !== 'evaluate') throw new Error('missing evaluator');
        assert.equal(result.matches(null), true);
        assert.equal(converted, 1);
        linkedContext.linkedTableLoadingStates = {
            tbl_link: { type: 'loading' },
        };
        assert.equal(result.matches(null), false);
        assert.equal(converted, 1);
        linkedContext.linkedTableLoadingStates = {
            tbl_link: { type: 'notLoaded' },
        };
        assert.equal(result.matches(null), true);
        assert.equal(converted, 2);
    });
    it('loads and reads only the schema-selected references in a compact rule', () => {
        const literal = {
            id: 'literal',
            name: 'Price*Quantity',
            config: { type: 'number', options: { precision: 0 } },
        } as const;
        const linked = {
            id: 'price',
            name: 'Price',
            config: {
                type: 'multipleRecordLinks',
                options: { linkedTableId: 'tbl_price' },
            },
        } as const;
        const quantity = {
            id: 'quantity',
            name: 'Quantity',
            config: literal.config,
        };
        const price = { ...linked, config: literal.config };
        const schema: InterpreterContext['airtableFields'] = [
            linked,
            quantity,
            literal,
        ];
        const recordContext: InterpreterContext = {
            ...context,
            airtableFields: schema,
            linkedTableLoadingStates: { tbl_price: { type: 'loading' } },
        };
        const resolved: string[] = [];
        const result = createSelectFormulaEvaluation({
            enabled: true,
            context: recordContext,
            formulaForChoice: (expected: number) =>
                `Price*Quantity = ${expected}`,
            interpreterOptions: {
                resolveFieldReference(reference) {
                    resolved.push(String(reference));
                    const value =
                        reference === literal.name
                            ? 73
                            : reference === price.name
                              ? 4
                              : 3;
                    return { nativeValue: value, toPrimitive: () => value };
                },
            },
        });
        if (result.type !== 'evaluate') throw new Error('missing evaluator');
        assert.equal(result.matches(73), true);
        assert.deepEqual(resolved, ['Price*Quantity']);

        schema.pop();
        assert.equal(result.matches(12), false);
        assert.deepEqual(resolved, ['Price*Quantity']);

        schema[0] = price;
        assert.equal(result.matches(12), true);
        assert.deepEqual(resolved, ['Price*Quantity', 'Price', 'Quantity']);
        schema.pop();
        assert.throws(() => result.matches(12), /Unknown field Quantity/);
        assert.deepEqual(resolved, ['Price*Quantity', 'Price', 'Quantity']);
    });

    it('throws an unknown field only when its option is visited', () => {
        const result = createSelectFormulaEvaluation({
            enabled: true,
            context,
            formulaForChoice: () => '{missing}',
        });
        if (result.type !== 'evaluate') throw new Error('missing evaluator');
        assert.throws(() => result.matches(null), /Unknown field missing/);
    });

    it('does not match an absent rule target to a pending blank choice ID', () => {
        const result = createSelectConditionEvaluation({
            enabled: true,
            context,
            conditionFields: [],
            rules: [
                {
                    optionId: undefined,
                    conditions: {
                        logicalOperator: 'and',
                        conditions: [
                            {
                                id: 'rule',
                                type: 'singleCondition',
                                setting: {
                                    type: 'is',
                                    fieldType: 'singleLineText',
                                    idOrName: { type: 'id', id: 'missing' },
                                    value: 'x',
                                },
                            },
                        ],
                    },
                },
            ],
        });
        if (result.type !== 'evaluate') throw new Error('missing evaluator');
        assert.equal(result.matches({ id: '' }), true);
    });
});
