import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    FormulaRunner,
    extractIdentifiersFromExpr,
    extractIdentifiersFromFormula,
    getReadableStringFromAirtableValue,
    type AirtableField,
    type AirtableValue,
} from '../src/formulas/index.js';
import {
    linkedField,
    makeContext,
    makeLinkedState,
    numberField,
    syntheticLinkedRecordId,
    textField,
} from './fixtures.js';

describe('schema-aware arithmetic on bare formula references', () => {
    const field = (id: string, name: string) => ({ ...numberField, id, name });
    const price = field('price', 'Price');
    const quantity = field('quantity', 'Quantity');
    const net = field('net', 'Net');
    const product = field('product', 'Price*Quantity');
    const netPrice = field('netPrice', 'Net-Price');
    const suffix = field('suffix', 'Quantity*2');
    const byId = field('Price*Quantity', 'Stored result');
    const fields = [price, quantity, net];
    const values = { price: 4, quantity: 3, net: 10 };
    const make = (
        schema: AirtableField[] = fields,
        overrides: Record<string, AirtableValue> = {}
    ) =>
        makeContext(
            {
                ...values,
                product: 73,
                netPrice: 91,
                suffix: 81,
                ...(schema.includes(byId) ? { [byId.id]: 77 } : {}),
                ...overrides,
            },
            schema
        );

    it('preserves legacy extraction as an array callback', () => {
        assert.deepEqual(
            ['Price', 'Net-Price'].map(extractIdentifiersFromFormula),
            [['Price'], ['Net-Price']]
        );
        assert.deepEqual(
            extractIdentifiersFromFormula('Net-Price', undefined),
            ['Net-Price']
        );
        assert.deepEqual(extractIdentifiersFromFormula('Net-Price', fields), [
            'Net',
            'Price',
        ]);
    });

    it('evaluates compact arithmetic and preserves legacy whole-token lookups', () => {
        for (const [source, schema, value, resolved, original] of [
            [
                'Price*Quantity',
                fields,
                12,
                ['Price', 'Quantity'],
                ['Price*Quantity'],
            ],
            [
                'Price*Quantity',
                [...fields, product],
                73,
                ['Price*Quantity'],
                ['Price*Quantity'],
            ],
            [
                'Price*Quantity',
                [byId, ...fields],
                77,
                ['Price*Quantity'],
                ['Price*Quantity'],
            ],
            ['Net-Price', [netPrice], 91, ['Net-Price'], ['Net-Price']],
            ['Net-Price', fields, 6, ['Net', 'Price'], ['Net-Price']],
            [
                'Net-Price',
                [...fields, netPrice],
                91,
                ['Net-Price'],
                ['Net-Price'],
            ],
            [
                'Net-Price * Quantity+1',
                [...fields, netPrice],
                274,
                ['Net-Price', 'Quantity'],
                ['Net-Price', 'Quantity+1'],
            ],
            [
                'Price+Quantity*2',
                [...fields, suffix],
                10,
                ['Price', 'Quantity'],
                ['Price+Quantity*2'],
            ],
            [
                'Price+{Net-Price}',
                [...fields, netPrice],
                95,
                ['Price', 'Net-Price'],
                ['Price+{Net-Price}'],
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
                '{Price}*{Quantity}',
                [...fields, product],
                12,
                ['Price', 'Quantity'],
                ['Price', 'Quantity'],
            ],
            [
                '"Price*Quantity"',
                [...fields, product],
                'Price*Quantity',
                [],
                [],
            ],
        ] as const) {
            for (const options of [{}, { legacyRuntime: true } as const]) {
                const runner = new FormulaRunner(source, false, options);
                const before = runner.expr;
                assert.deepEqual(
                    extractIdentifiersFromExpr(before),
                    original,
                    source
                );
                runner.context = make([...schema]);
                assert.equal(runner.run(), value, source);
                assert.deepEqual(
                    runner.runWithOutcome(),
                    { type: 'value', value },
                    source
                );
                assert.deepEqual(
                    extractIdentifiersFromExpr(runner.expr),
                    resolved,
                    source
                );
                assert.deepEqual(
                    extractIdentifiersFromExpr(before),
                    original,
                    source
                );
                assert.deepEqual(
                    extractIdentifiersFromFormula(source),
                    original,
                    source
                );
                assert.deepEqual(
                    extractIdentifiersFromFormula(source, schema),
                    resolved,
                    source
                );
            }
        }
    });

    it('keeps the literal field even when its value is empty or a native fault', () => {
        for (const value of [0, undefined, null, { error: 'native fault' }]) {
            for (const options of [{}, { legacyRuntime: true } as const]) {
                const context = make([...fields, product], { product: value });
                const bare = new FormulaRunner(
                    'Price*Quantity',
                    false,
                    options
                );
                const braced = new FormulaRunner(
                    '{Price*Quantity}',
                    false,
                    options
                );
                bare.context = braced.context = context;
                assert.deepEqual(extractIdentifiersFromExpr(bare.expr), [
                    'Price*Quantity',
                ]);
                assert.equal(bare.run(), braced.run());
                assert.deepEqual(
                    bare.runWithOutcome(),
                    braced.runWithOutcome()
                );
            }
        }
    });

    it('keeps ASTs isolated between runners while reusing an equivalent binding', () => {
        const runner = new FormulaRunner('Price*Quantity');
        assert.throws(() => runner.run(), /Interpreter context must be set/);
        const unbound = runner.expr;
        runner.context = make();
        const arithmetic = runner.expr;
        assert.notStrictEqual(arithmetic, unbound);
        runner.context = make([...fields], { price: 5 });
        assert.strictEqual(runner.expr, arithmetic);
        assert.equal(runner.run(), 15);

        const literal = new FormulaRunner('Price*Quantity');
        literal.context = make([...fields, product]);
        assert.strictEqual(literal.expr, unbound);
        assert.equal(literal.run(), 73);
        assert.equal(runner.run(), 15);

        const schema = [...fields];
        runner.context = make(schema);
        schema.push(product);
        runner.context = make(schema);
        assert.strictEqual(runner.expr, unbound);
        assert.equal(runner.run(), 73);
        schema.pop();
        runner.context = make(schema);
        assert.equal(runner.run(), 12);
        assert.deepEqual(extractIdentifiersFromExpr(arithmetic), [
            'Price',
            'Quantity',
        ]);
    });

    it('keeps legacy construction and missing-field errors at their original boundaries', () => {
        assert.throws(
            () => new FormulaRunner('Price +'),
            /Expected an expression/
        );
        const incomplete = new FormulaRunner('Price+');
        incomplete.context = make();
        assert.throws(() => incomplete.run(), {
            message: 'Field Price+ does not exist.',
        });
        assert.deepEqual(extractIdentifiersFromFormula('Price+', fields), [
            'Price+',
        ]);
        const permissive = new FormulaRunner('Price+', true, {
            legacyRuntime: true,
        });
        permissive.context = make();
        assert.equal(permissive.run(), '');
        assert.deepEqual(permissive.runWithOutcome(), {
            type: 'value',
            value: '',
        });

        const missing = new FormulaRunner('Price*Missing');
        missing.context = make();
        const error = { message: 'Field Missing does not exist.' };
        assert.throws(() => missing.run(), error);
        assert.throws(() => missing.runWithOutcome(), error);
        assert.deepEqual(
            extractIdentifiersFromFormula('Price*Missing', fields),
            ['Price', 'Missing']
        );
    });

    it('accepts valid compact syntax and retains the old binding if a new schema makes it invalid', () => {
        const quoted = 'Price+" 1"';
        assert.throws(
            () => extractIdentifiersFromFormula(quoted),
            /Unterminated string/
        );
        const runner = new FormulaRunner(quoted);
        assert.deepEqual(extractIdentifiersFromExpr(runner.expr), ['Price']);
        runner.context = make();
        assert.equal(runner.run(), 5);
        assert.deepEqual(extractIdentifiersFromFormula(quoted, fields), [
            'Price',
        ]);

        const signed = new FormulaRunner('Price- 1');
        signed.context = make();
        const expression = signed.expr;
        assert.equal(signed.run(), 3);
        assert.throws(() => {
            signed.context = make([...fields, field('existing', 'Price-')]);
        }, /Invalid expression/);
        assert.strictEqual(signed.expr, expression);
        assert.equal(signed.run(), 3);
    });

    it('does not infer arithmetic for custom host resolvers', () => {
        const seen: string[] = [];
        const runner = new FormulaRunner('Net-Price', false, {
            legacyRuntime: true,
            resolveFieldReference(reference) {
                seen.push(String(reference));
                return { nativeValue: 91, toPrimitive: () => 91 };
            },
        });
        assert.equal(runner.run(), 91);
        runner.context = make([]);
        assert.deepEqual(runner.runWithOutcome(), { type: 'value', value: 91 });
        assert.deepEqual(extractIdentifiersFromExpr(runner.expr), [
            'Net-Price',
        ]);
        assert.deepEqual(seen, ['Net-Price', 'Net-Price']);
    });
});

describe('deep review formula field ownership regressions', () => {
    for (const name of ['constructor', 'toString', '__proto__']) {
        it(`resolves an ID-keyed field named ${name} without reading its prototype`, () => {
            const field = { ...numberField, name };
            for (const reference of [field.name, field.id]) {
                const runner = new FormulaRunner(`{${reference}} + 1`);
                runner.context = makeContext({ [field.id]: 4 }, [field]);
                assert.equal(runner.run(), 5);
            }
        });
    }

    it('uses the linked-record fallback when a primary name is only inherited', () => {
        const primary = {
            ...textField,
            name: 'constructor',
            isPrimaryField: true,
        };
        const source = {
            type: 'airtableMock' as const,
            linkedTableStates: makeLinkedState(primary, {}),
        };
        assert.equal(
            getReadableStringFromAirtableValue({
                value: [syntheticLinkedRecordId],
                airtableFieldConfig: linkedField.config,
                source,
                fieldName: linkedField.name,
            }),
            syntheticLinkedRecordId
        );
    });
});
