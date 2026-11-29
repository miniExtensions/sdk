import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    AIRTABLE_FORMULA_ERROR_VALUE,
    FormulaRunner,
} from '../src/formulas/index.js';

describe('formula VALUE dollar amounts', () => {
    it('reads a dollar-prefixed integer and decimal in strict evaluation', () => {
        for (const [formula, expected] of [
            ['VALUE("$1000")', 1000],
            ['VALUE("$42.5")', 42.5],
        ] as const) {
            const runner = new FormulaRunner(formula);
            assert.equal(runner.run(), expected);
            assert.deepEqual(runner.runWithOutcome(), {
                type: 'value',
                value: expected,
            });
        }
    });

    it('uses strict outcomes without changing legacy run results', () => {
        const runner = new FormulaRunner('VALUE("$1000")', false, {
            legacyRuntime: true,
        });
        assert.ok(Number.isNaN(runner.run()));
        assert.deepEqual(runner.runWithOutcome(), {
            type: 'value',
            value: 1000,
        });
    });

    it('keeps plain decimals and empty amounts numeric', () => {
        for (const [formula, expected] of [
            ['VALUE("42.5")', 42.5],
            ['VALUE("")', 0],
        ] as const) {
            const runner = new FormulaRunner(formula);
            assert.equal(runner.run(), expected);
            assert.deepEqual(runner.runWithOutcome(), {
                type: 'value',
                value: expected,
            });
        }
    });

    it('keeps malformed text and non-string operands on their existing error paths', () => {
        for (const amount of [
            'text',
            '$12x',
            '$1,000',
            '$0x10',
            '$12%',
            '$1e3',
        ]) {
            const runner = new FormulaRunner(
                'VALUE(' + JSON.stringify(amount) + ')'
            );
            assert.ok(Number.isNaN(runner.run()), amount);
            assert.deepEqual(runner.runWithOutcome(), {
                type: 'error',
                code: 'non-finite-result',
            });
        }

        const runner = new FormulaRunner('VALUE(1000)');
        assert.equal(runner.run(), AIRTABLE_FORMULA_ERROR_VALUE);
        assert.deepEqual(runner.runWithOutcome(), {
            type: 'error',
            code: 'runtime-error',
        });
    });
});
