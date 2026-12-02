import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    FormulaRunner,
    FunctionCall,
    Lexer,
    Parser,
    TokenTypes,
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

describe('function argument separators after bare references', () => {
    const field = (id: string, name: string) => ({ ...numberField, id, name });
    const stock = field('stock', 'Stock');
    const level = field('level', 'Level');
    const price = field('price', 'Price');
    const qty = field('qty', 'Qty');
    const comma = field('comma', 'Stock,Level');
    const ordinary = [stock, level, price, qty];
    const context = (airtableFields = ordinary, units = 4) =>
        makeContext(
            {
                stock: units,
                level: 2,
                price: 3,
                qty: 4,
                extra: 2,
                comma: 7,
                whole: 8,
                product: 73,
                savedCondition: 0,
                savedGlue: 4,
                ...(airtableFields.some(({ id }) => id === 'Price*Qty')
                    ? { 'Price*Qty': 0 }
                    : {}),
                'Stock,1,0': 9,
                'Qty,0': 9,
            },
            airtableFields
        );

    it('evaluates long and compact IF rules with the same schema dependencies', () => {
        for (const source of [
            'IF(Stock, 1, 0)',
            'IF(Stock , 1, 0)',
            'IF({Stock},1,0)',
            'IF(Stock,1,0)',
        ]) {
            for (const options of [{}, { legacyRuntime: true } as const]) {
                const runner = new FormulaRunner(source, false, options);
                assert.deepEqual([source].map(extractIdentifiersFromFormula), [
                    [source === 'IF(Stock,1,0)' ? 'Stock,1,0' : 'Stock'],
                ]);
                for (const units of [4, 0]) {
                    runner.context = context(ordinary, units);
                    const value = Number(units !== 0);
                    assert.equal(runner.run(), value, source);
                    assert.deepEqual(runner.runWithOutcome(), {
                        type: 'value',
                        value,
                    });
                    assert.deepEqual(extractIdentifiersFromExpr(runner.expr), [
                        'Stock',
                    ]);
                    assert.deepEqual(
                        extractIdentifiersFromFormula(source, ordinary),
                        ['Stock']
                    );
                }
            }
        }
    });

    it('preserves exact names, grouping, braced references, nested calls and strings', () => {
        const fields = [
            ...ordinary,
            comma,
            field('Qty,0', 'Reserved quantity'),
        ];
        for (const [source, value, expected] of [
            ['Stock,Level', 7, ['Stock,Level']],
            ['(Stock,Level)', 7, ['Stock,Level']],
            ['IF(Stock,Level , 1, 0)', 1, ['Stock,Level']],
            ['IF(Stock,Level, 1, 0)', 1, ['Stock,Level']],
            ['IF({Stock,Level},1,0)', 1, ['Stock,Level']],
            ['NOT(Stock,Level)', 0, ['Stock,Level']],
            ['IF(Stock,IF(Level,7,8),0)', 7, ['Stock', 'Level']],
            ['IF(Stock,"A,B",{Stock,Level})', 'A,B', ['Stock', 'Stock,Level']],
            ["IF(Stock,'A*Qty,0*B',0)", 'A*Qty,0*B', ['Stock']],
        ] as const) {
            const runner = new FormulaRunner(source);
            runner.context = context(fields);
            assert.equal(runner.run(), value, source);
            assert.deepEqual(
                extractIdentifiersFromFormula(source, fields),
                expected,
                source
            );
        }
        const sum = new FormulaRunner('SUM(Stock,Level)');
        sum.context = context(fields);
        assert.ok(sum.expr instanceof FunctionCall);
        assert.equal(sum.expr.arguments.length, 1);
        assert.deepEqual(extractIdentifiersFromExpr(sum.expr), ['Stock,Level']);
        assert.deepEqual(extractIdentifiersFromFormula('SUM(Stock,Level)'), [
            'Stock,Level',
        ]);
    });

    it('rebinds exact comma names and IDs without sharing contextual parses', () => {
        const source = 'IF(Stock,1,0)';
        const runner = new FormulaRunner(source);
        const legacy = runner.expr;
        for (const [fields, deps, arity] of [
            [ordinary, ['Stock'], 3],
            [[...ordinary, field('whole', 'Stock,1,0')], ['Stock,1,0'], 1],
            [ordinary, ['Stock'], 3],
            [
                [...ordinary, field('Stock,1,0', 'Saved stock')],
                ['Stock,1,0'],
                1,
            ],
            [ordinary, ['Stock'], 3],
        ] as const) {
            runner.context = context([...fields]);
            assert.ok(runner.expr instanceof FunctionCall);
            assert.equal(runner.expr.arguments.length, arity);
            assert.deepEqual(extractIdentifiersFromExpr(runner.expr), deps);
            assert.deepEqual(
                extractIdentifiersFromFormula(source, fields),
                deps
            );
            assert.deepEqual(extractIdentifiersFromExpr(legacy), ['Stock,1,0']);
            assert.strictEqual(new FormulaRunner(source).expr, legacy);
        }
    });

    it('preserves a legacy comma operand before resolving a new arithmetic argument', () => {
        const product = field('product', 'Price*Qty');
        const suffix = field('Qty,0', 'Reserved quantity');
        const compact = 'IF(1,Price*Qty,0)';
        const runner = new FormulaRunner(compact);
        for (const [fields, value, deps] of [
            [[...ordinary, suffix], 27, ['Price', 'Qty,0']],
            [ordinary, 12, ['Price', 'Qty']],
            [[...ordinary, product], 73, ['Price*Qty']],
            [[...ordinary, product, suffix], 27, ['Price', 'Qty,0']],
            [[...ordinary, suffix], 27, ['Price', 'Qty,0']],
        ] as const) {
            runner.context = context([...fields]);
            assert.equal(runner.run(), value);
            assert.deepEqual(extractIdentifiersFromExpr(runner.expr), deps);
            assert.deepEqual(
                extractIdentifiersFromFormula(compact, fields),
                deps
            );
        }
        const spaced = new FormulaRunner('IF(1, Price*Qty, 0)');
        spaced.context = context([...ordinary, product]);
        assert.equal(spaced.run(), 73);
        spaced.context = context();
        assert.equal(spaced.run(), 12);
    });

    it('keeps existing arithmetic scope over already exposed call separators', () => {
        const product = field('Price*Qty', 'Saved product');
        const commaLevel = field('level', 'Level,Backup');
        const fields = [...ordinary, product];
        for (const [source, schema, value, expected] of [
            [
                'IF(Stock+{Level},Price*Qty , 0)',
                fields,
                12,
                ['Stock', 'Level', 'Price', 'Qty'],
            ],
            [
                'AND(Stock+{Level},Price*Qty)',
                fields,
                1,
                ['Stock', 'Level', 'Price', 'Qty'],
            ],
            [
                'IF(Stock+{Level},Price*Qty,0)',
                fields,
                12,
                ['Stock', 'Level', 'Price', 'Qty'],
            ],
            [
                'IF(Stock+"2",Price*Qty , 0)',
                fields,
                12,
                ['Stock', 'Price', 'Qty'],
            ],
            [
                'IF(Stock+2,Price*Qty , 0)',
                fields,
                12,
                ['Stock', 'Price', 'Qty'],
            ],
            [
                'IF(Stock+{Level,Backup},Price*Qty , 0)',
                [...fields, commaLevel],
                12,
                ['Stock', 'Level,Backup', 'Price', 'Qty'],
            ],
            [
                'IF(1,Stock+{Level},Price*Qty)',
                fields,
                6,
                ['Stock', 'Level', 'Price', 'Qty'],
            ],
            [
                'IF({Stock}+{Level},Price*Qty , 0)',
                fields,
                0,
                ['Stock', 'Level', 'Price*Qty'],
            ],
            ['IF(1, Price*Qty, 0)', fields, 0, ['Price*Qty']],
            ['IF(1,Price*Qty,0)', fields, 0, ['Price*Qty']],
        ] as const) {
            const runner = new FormulaRunner(source);
            runner.context = context([...schema]);
            assert.equal(runner.run(), value, source);
            assert.deepEqual(
                runner.runWithOutcome(),
                { type: 'value', value },
                source
            );
            assert.deepEqual(
                extractIdentifiersFromExpr(runner.expr),
                expected,
                source
            );
            assert.deepEqual(
                extractIdentifiersFromFormula(source, schema),
                expected,
                source
            );
        }
        for (const [condition, deps] of [
            ['Stock+2', ['Stock']],
            ['Stock+"2"', ['Stock']],
            ['Stock+{Level}', ['Stock', 'Level']],
        ] as const) {
            const schema = [...fields, field('savedCondition', condition)];
            const source = `IF(${condition}, 1, 0)`;
            const runner = new FormulaRunner(source);
            runner.context = context(schema);
            assert.equal(runner.run(), 1, source);
            assert.deepEqual(
                extractIdentifiersFromExpr(runner.expr),
                deps,
                source
            );
            assert.deepEqual(
                extractIdentifiersFromFormula(source, schema),
                deps,
                source
            );
        }
        const glued = 'IF(Price*Stock,{X}+{Level}, 1, 0)';
        const schema = [
            ...fields,
            field('savedGlue', 'Stock,{X}'),
            field('savedCondition', 'Price*Stock,{X}+{Level}'),
        ];
        const gluedRunner = new FormulaRunner(glued);
        gluedRunner.context = context(schema);
        assert.equal(gluedRunner.run(), 1);
        assert.deepEqual(extractIdentifiersFromExpr(gluedRunner.expr), [
            'Price',
            'Stock,{X}',
            'Level',
        ]);
        assert.deepEqual(extractIdentifiersFromFormula(glued, schema), [
            'Price',
            'Stock,{X}',
            'Level',
        ]);

        const quoted = 'IF(Stock+"2,0",Price*Qty , 0)';
        const runner = new FormulaRunner(quoted);
        runner.context = context(fields);
        assert.deepEqual(runner.runWithOutcome(), {
            type: 'error',
            code: 'non-finite-result',
        });
        assert.deepEqual(extractIdentifiersFromExpr(runner.expr), [
            'Stock',
            'Price',
            'Qty',
        ]);
        assert.deepEqual(extractIdentifiersFromFormula(quoted, fields), [
            'Stock',
            'Price',
            'Qty',
        ]);
    });

    it('preserves legacy comma operands on either side of explicit operands', () => {
        const fields = [
            ...ordinary,
            field('Qty,0', 'Reserved quantity'),
            field('extra', 'Extra'),
        ];
        for (const [source, value, deps] of [
            ['IF(1,Price*Qty,0+{Extra}, 0)', 29, ['Price', 'Qty,0', 'Extra']],
            ['IF(1,Price*Qty,0+"2", 0)', 29, ['Price', 'Qty,0']],
            ['IF(1,Price*{Extra}*Qty,0)', 54, ['Price', 'Extra', 'Qty,0']],
            ['IF(1,Price+"2"+Qty,0)', 14, ['Price', 'Qty,0']],
        ] as const) {
            const runner = new FormulaRunner(source);
            runner.context = context(fields);
            assert.equal(runner.run(), value, source);
            assert.deepEqual(extractIdentifiersFromExpr(runner.expr), deps);
            assert.deepEqual(
                extractIdentifiersFromFormula(source, fields),
                deps
            );
        }
    });

    it('keeps the token bound and cache isolation for compact argument lists', () => {
        const source = 'IF(Stock,1,0)';
        const legacy = new Lexer(source).tokenize({ maxTokens: 4 });
        const names = new Set<string>();
        assert.equal(
            new Lexer(source, [], names).tokenize({ maxTokens: 8 }).length,
            8
        );
        assert.throws(
            () => new Lexer(source, [], names).tokenize({ maxTokens: 7 }),
            { name: 'RangeError', message: 'Formula token limit exceeded' }
        );
        assert.strictEqual(
            new Lexer(source).tokenize({ maxTokens: 4 }),
            legacy
        );

        const count = 4000;
        const longCall =
            'SUM(' +
            Array.from({ length: count }, () => 'Stock').join(',') +
            ')';
        const tokens = new Lexer(longCall, [], names).tokenize({
            maxTokens: count * 2 + 2,
        });
        const expr = new Parser(tokens).parse({ cache: false });
        assert.ok(expr instanceof FunctionCall);
        assert.equal(expr.arguments.length, count);
    });
});

describe('schema-aware equality between compact bare field references', () => {
    const field = (id: string, name: string) => ({ ...numberField, id, name });
    const packed = field('p', 'Packed');
    const ordered = field('o', 'Ordered');
    const rate = field('r', 'Rate');
    const fields = [packed, ordered, rate];
    const literalName = field('saved', 'Packed=Ordered');
    const literalId = field('Packed=Ordered', 'Saved equality');
    const source = 'Packed=Ordered';
    const context = (schema = fields, counts = { p: 4, o: 4 }) =>
        makeContext(
            {
                ...counts,
                r: 16,
                saved: 73,
                orderedRate: 9,
                ...(schema.includes(literalId) ? { [literalId.id]: 17 } : {}),
            },
            schema
        );

    it('updates values and dependencies as the same runner binds exact names or IDs', () => {
        const runner = new FormulaRunner(source);
        const initial = runner.expr;
        assert.deepEqual(extractIdentifiersFromExpr(initial), [source]);
        assert.deepEqual([source].map(extractIdentifiersFromFormula), [
            [source],
        ]);
        for (const [schema, counts, value, expected] of [
            [fields, { p: 4, o: 4 }, 1, ['Packed', 'Ordered']],
            [fields, { p: 3, o: 4 }, 0, ['Packed', 'Ordered']],
            [fields, { p: 3, o: 3 }, 1, ['Packed', 'Ordered']],
            [[...fields, literalName], { p: 3, o: 4 }, 73, [source]],
            [[...fields, literalId], { p: 3, o: 4 }, 17, [source]],
            [fields, { p: 3, o: 4 }, 0, ['Packed', 'Ordered']],
        ] as const) {
            const ownedSchema = [...schema];
            runner.context = context(ownedSchema, counts);
            assert.equal(runner.run(), value);
            assert.deepEqual(runner.runWithOutcome(), { type: 'value', value });
            assert.deepEqual(extractIdentifiersFromExpr(runner.expr), expected);
            assert.deepEqual(
                extractIdentifiersFromFormula(source, schema),
                expected
            );
            assert.deepEqual(extractIdentifiersFromExpr(initial), [source]);
        }
        const braced = new FormulaRunner('{Packed=Ordered}');
        braced.context = context([...fields, literalName]);
        assert.equal(braced.run(), 73);
    });

    it('uses the existing parser precedence and keeps exact arithmetic operands', () => {
        const right = field('orderedRate', 'Ordered=Rate');
        for (const [formula, schema, value, expected] of [
            ['Packed*Ordered', fields, 16, ['Packed', 'Ordered']],
            ['IF(Packed,1,0)', fields, 1, ['Packed']],
            ['IF(Packed=Ordered,1,0)', fields, 1, ['Packed', 'Ordered']],
            ['Packed*Ordered=Rate', fields, 1, ['Packed', 'Ordered', 'Rate']],
            [
                'Packed*Ordered=Rate',
                [...fields, right],
                36,
                ['Packed', 'Ordered=Rate'],
            ],
            [
                'Packed=Ordered*Rate',
                [...fields, literalName],
                1168,
                [source, 'Rate'],
            ],
            [
                'IF(1,Packed*Ordered=Rate,0)',
                [...fields, right],
                36,
                ['Packed', 'Ordered=Rate'],
            ],
        ] as const) {
            const runner = new FormulaRunner(formula);
            runner.context = context([...schema]);
            assert.equal(runner.run(), value, formula);
            assert.deepEqual(
                extractIdentifiersFromExpr(runner.expr),
                expected,
                formula
            );
            assert.deepEqual(
                extractIdentifiersFromFormula(formula, schema),
                expected,
                formula
            );
        }
    });

    it('preserves unknown fields, other compact operators and call syntax', () => {
        const missing = new FormulaRunner('Packed=Missing');
        missing.context = context();
        assert.throws(() => missing.run(), {
            message: 'Field Missing does not exist.',
        });
        assert.deepEqual(
            extractIdentifiersFromFormula('Packed=Missing', fields),
            ['Packed', 'Missing']
        );

        for (const formula of [
            'Packed=4',
            'Packed!=Ordered',
            'Packed<=Ordered',
            'Packed>=Ordered',
            'Packed==Ordered',
        ]) {
            const runner = new FormulaRunner(formula);
            runner.context = context();
            assert.throws(() => runner.run(), {
                message: `Field ${formula} does not exist.`,
            });
            assert.deepEqual(extractIdentifiersFromFormula(formula, fields), [
                formula,
            ]);
        }
        for (const gap of ['', ' ', '\n', '\r\n']) {
            const runner = new FormulaRunner(`Packed=TRUE${gap}()`);
            runner.context = context();
            assert.throws(() => runner.run(), /Unexpected: Packed=TRUE/);
        }

        const quoted = new FormulaRunner('"Packed=Ordered"');
        assert.equal(quoted.run(), source);
        assert.deepEqual(
            extractIdentifiersFromFormula('"Packed=Ordered"', fields),
            []
        );
        const seen: string[] = [];
        const host = new FormulaRunner(source, false, {
            resolveFieldReference(reference) {
                seen.push(String(reference));
                return { nativeValue: 53, toPrimitive: () => 53 };
            },
        });
        host.context = context();
        assert.equal(host.run(), 53);
        assert.deepEqual(seen, [source]);
    });

    it('uses the existing token budget and leaves default lexer caching isolated', () => {
        const original = new Lexer(source).tokenize({ maxTokens: 1 });
        const names = new Set<string>();
        const tokens = new Lexer(source, [], names).tokenize({ maxTokens: 3 });
        assert.deepEqual(tokens, [
            { type: TokenTypes.IDENTIFIER, value: 'Packed' },
            { type: TokenTypes.EQUAL_TO },
            { type: TokenTypes.IDENTIFIER, value: 'Ordered' },
        ]);
        assert.throws(
            () => new Lexer(source, [], names).tokenize({ maxTokens: 2 }),
            {
                name: 'RangeError',
                message: 'Formula token limit exceeded',
            }
        );
        assert.deepEqual(
            new Lexer(source, [], new Set([source])).tokenize({ maxTokens: 1 }),
            original
        );
        assert.strictEqual(
            new Lexer(source).tokenize({ maxTokens: 1 }),
            original
        );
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
