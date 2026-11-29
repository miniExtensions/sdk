import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FormulaRunner } from '../src/formulas/index.js';

describe('WEEKDAY week origin', () => {
    const cases = [
        ['WEEKDAY("2040-06-17", "Monday")', 6],
        ['WEEKDAY("2040-06-18", "Monday")', 0],
        ['WEEKDAY("2040-06-17", "Sunday")', 0],
        ['WEEKDAY("2040-06-18", "Sunday")', 1],
        ['WEEKDAY("2040-06-17")', 0],
        ['WEEKDAY("2040-06-18")', 1],
    ] as const;

    for (const [formula, value] of cases) {
        it(`evaluates ${formula}`, () => {
            const runner = new FormulaRunner(formula);
            assert.equal(runner.run(), value);
            assert.deepEqual(runner.runWithOutcome(), { type: 'value', value });
        });
    }

    it('preserves legacy numbering and uses strict numbering for outcomes', () => {
        const runner = new FormulaRunner(
            'WEEKDAY("2040-06-18", "Monday")',
            false,
            { legacyRuntime: true }
        );
        assert.equal(runner.run(), 1);
        assert.deepEqual(runner.runWithOutcome(), { type: 'value', value: 0 });
    });

    it('preserves the fallback for an unsupported week origin', () => {
        const runner = new FormulaRunner('WEEKDAY("2040-06-18", "Tuesday")');
        assert.deepEqual(runner.runWithOutcome(), { type: 'value', value: 1 });
    });

    it('preserves invalid date outcomes with a Monday origin', () => {
        assert.deepEqual(
            new FormulaRunner('WEEKDAY(42, "Monday")').runWithOutcome(),
            { type: 'error', code: 'runtime-error' }
        );
        assert.deepEqual(
            new FormulaRunner(
                'WEEKDAY("2040-02-30", "Monday")'
            ).runWithOutcome(),
            { type: 'error', code: 'non-finite-result' }
        );
    });
});
