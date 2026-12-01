import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    AIRTABLE_FORMULA_ERROR_VALUE,
    FormulaRunner,
} from '../src/formulas/index.js';

describe('formula REGEX_MATCH inline case insensitivity', () => {
    const rows = [
        ['REGEX_MATCH("INV-42","(?i)^inv-[0-9]+$")', 1, '#ERROR!'],
        ['REGEX_MATCH("inv-42","(?i)^inv-[0-9]+$")', 1, '#ERROR!'],
        ['REGEX_MATCH("PO-42","(?i)^inv-[0-9]+$")', 0, '#ERROR!'],
        ['REGEX_MATCH("INV-42","^inv-[0-9]+$")', 0, 0],
        ['REGEX_MATCH("inv-42","^inv-[0-9]+$")', 1, 1],
        ['REGEX_MATCH("inv-42","[")', '#ERROR!', '#ERROR!'],
    ] as const;

    for (const [formula, expected, legacyExpected] of rows) {
        it(`evaluates ${formula} in strict and legacy modes`, () => {
            const runner = new FormulaRunner(formula);
            const legacy = new FormulaRunner(formula, false, {
                legacyRuntime: true,
            });
            const expectedOutcome =
                expected === '#ERROR!'
                    ? { type: 'error', code: 'runtime-error' }
                    : { type: 'value', value: expected };

            assert.equal(runner.run(), expected);
            assert.deepEqual(runner.runWithOutcome(), expectedOutcome);
            assert.equal(legacy.run(), legacyExpected);
            assert.deepEqual(legacy.runWithOutcome(), expectedOutcome);
        });
    }

    it('preserves regex escaping when removing the prefix', () => {
        const escapedDotMatch = String.raw`REGEX_MATCH("INV.42", "(?i)^inv\.[0-9]+$")`;
        const escapedDotMiss = String.raw`REGEX_MATCH("INV-42", "(?i)^inv\.[0-9]+$")`;
        const escapedPrefix = String.raw`REGEX_MATCH("(?i)", "^\(\?i\)$")`;
        assert.equal(new FormulaRunner(escapedDotMatch).run(), 1);
        assert.equal(new FormulaRunner(escapedDotMiss).run(), 0);
        assert.equal(new FormulaRunner(escapedPrefix).run(), 1);
    });

    it('reports malformed patterns and unsupported flag spellings', () => {
        for (const pattern of ['(?i)[', '(?i)(?i)inv', 'inv(?i)', '(?im)inv']) {
            const runner = new FormulaRunner(
                `REGEX_MATCH("INV", "${pattern}")`
            );
            assert.equal(runner.run(), AIRTABLE_FORMULA_ERROR_VALUE, pattern);
            assert.deepEqual(
                runner.runWithOutcome(),
                { type: 'error', code: 'runtime-error' },
                pattern
            );
        }
    });

    it('uses the leading case flag for strict global REGEX_REPLACE', () => {
        const formula = 'REGEX_REPLACE("INV / inv", "(?i)inv", "PO")';
        const runner = new FormulaRunner(formula);
        const legacy = new FormulaRunner(formula, false, {
            legacyRuntime: true,
        });

        assert.equal(runner.run(), 'PO / PO');
        const outcome = { type: 'value', value: 'PO / PO' };
        assert.deepEqual(runner.runWithOutcome(), outcome);

        assert.throws(() => legacy.run(), SyntaxError);
        assert.deepEqual(legacy.runWithOutcome(), outcome);
        assert.throws(() => legacy.run(), SyntaxError);
    });
});
