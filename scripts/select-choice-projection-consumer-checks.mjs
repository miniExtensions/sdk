import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const selectProjectionTypedConsumer = `
import {projectSelectChoices as projectNativeChoices,type SelectChoiceProjectionInput as NativeChoicesInput,type SelectChoiceEvaluation as NativeChoiceEvaluation} from '@miniextensions/sdk/ui';
const nativeChoices=[{id:'opt_one',name:'One'},{id:'',name:'Pending Beta'},{id:'',name:'Pending Gamma'}] as const;
type NativeChoice=typeof nativeChoices[number];
const nativeChoiceInput:NativeChoicesInput<NativeChoice>={choices:nativeChoices,selectedValues:['Pending Beta'],getValue:choice=>choice.name,allowedOptionIds:['opt_one'],retainSelected:true,evaluation:{type:'evaluate',matches:choice=>choice.id==='opt_one'}};
const nativeProjection=projectNativeChoices(nativeChoiceInput);const projectedChoices:readonly NativeChoice[]=nativeProjection.choices;void projectedChoices;
// @ts-expect-error native IDs remain strings, including pending empty strings
const numericChoice:NativeChoicesInput<{id:number}>={...nativeChoiceInput,choices:[{id:42}]};
// @ts-expect-error eligibility is synchronous and does not launch requests
const asynchronousChoice:NativeChoiceEvaluation<NativeChoice>={type:'evaluate',matches:async()=>true};
// @ts-expect-error canonical native values are supplied as strings
const numericChoiceValue:NativeChoicesInput<NativeChoice>={...nativeChoiceInput,getValue:()=>42};
void numericChoice;void asynchronousChoice;void numericChoiceValue;
`;

export async function checkSelectChoiceProjectionConsumer({
    consumerDirectory,
}) {
    const consumer = createRequire(join(consumerDirectory, 'package.json'));
    const importESM = (subpath) =>
        import(
            pathToFileURL(
                join(
                    consumerDirectory,
                    'node_modules/@miniextensions/sdk/dist/esm',
                    subpath,
                    'index.js'
                )
            )
        );
    let checks = 0;
    for (const [api, formulas] of [
        [await importESM('ui'), await importESM('formulas')],
        [
            consumer('@miniextensions/sdk/ui'),
            consumer('@miniextensions/sdk/formulas'),
        ],
    ]) {
        const choices = [
            { id: 'opt_one', name: 'One' },
            { id: '', name: 'Pending Beta', newOption: true },
            { id: '', name: 'Pending Gamma', newOption: true },
        ];
        const selected = ['Pending Beta'];
        const visited = [];
        const args = {
            choices,
            selectedValues: selected,
            getValue: (choice) => choice.name,
            allowedOptionIds: ['opt_one'],
            retainSelected: true,
            evaluation: {
                type: 'evaluate',
                matches: (choice) => {
                    visited.push(choice.name);
                    return true;
                },
            },
        };
        const list = api.projectSelectChoices(args);
        assert.deepEqual(list.choices, [choices[0], choices[1]]);
        assert.deepEqual(visited, ['One']);
        assert.equal(list.choices[1], choices[1]);
        assert.equal(list.choices[1].id, '');
        assert.deepEqual(selected, ['Pending Beta']);
        const dropdown = api.projectSelectChoices({
            ...args,
            retainSelected: false,
        });
        assert.deepEqual(dropdown.choices, [choices[0]]);
        assert.deepEqual(selected, ['Pending Beta']);
        const unavailable = api.projectSelectChoices({
            ...args,
            evaluation: { type: 'unavailable' },
        });
        assert.equal(unavailable.status, 'retained-selected');
        assert.deepEqual(unavailable.choices, [choices[1]]);
        const failed = api.projectSelectChoices({
            ...args,
            evaluation: {
                type: 'evaluate',
                matches() {
                    throw Error('private synthetic context');
                },
            },
        });
        assert.equal(failed.status, 'retained-selected');
        assert.equal(failed.reason, 'evaluation-error');
        assert(!JSON.stringify(failed).includes('private synthetic context'));
        const policyField = {
            fieldType: 'singleSelect',
            airtableField: {
                id: 'fld_choices',
                name: 'Choices',
                isComputed: false,
                isPrimaryField: false,
                description: null,
                config: { type: 'singleSelect', options: { choices } },
            },
            miniExtConfig: {},
        };
        assert.throws(
            () => api.getSelectFieldPolicy(policyField),
            /unique IDs and names/
        );
        const evaluator = {
            type: 'evaluate',
            allowed: 'Pending Gamma',
            matches(choice) {
                return choice.name === this.allowed;
            },
        };
        assert.deepEqual(
            api.projectSelectChoices({
                ...args,
                allowedOptionIds: null,
                retainSelected: false,
                evaluation: evaluator,
            }).choices,
            [choices[2]]
        );

        const formulaChoices = [
            { id: 'alpha', name: 'Alpha' },
            { id: 'beta', name: 'Beta' },
        ];
        const omittedFalse = 'IF(RECORD_ID()="rec_other","offer")';
        const formulaContext = {
            record: { id: 'rec_original', fields: {} },
            airtableFields: [],
            linkedTableLoadingStates: {},
        };
        for (const [formula, selection, expected, expectedVisits] of [
            [omittedFalse, [], ['Beta'], ['alpha', 'beta']],
            [
                'IF(RECORD_ID()="rec_original","offer")',
                [],
                ['Alpha', 'Beta'],
                ['alpha', 'beta'],
            ],
            [
                'IF(RECORD_ID()="rec_other","offer","")',
                [],
                ['Beta'],
                ['alpha', 'beta'],
            ],
            ['FALSE()', [], ['Beta'], ['alpha', 'beta']],
            [omittedFalse, ['Alpha'], ['Alpha', 'Beta'], ['beta']],
            [
                'IF(TRUE(), IF(TRUE()))',
                [],
                ['Alpha', 'Beta'],
                ['alpha', 'beta'],
            ],
        ]) {
            const selectedValues = Object.freeze([...selection]);
            const visits = [];
            const evaluation = api.createSelectFormulaEvaluation({
                enabled: true,
                context: formulaContext,
                formulaForChoice(choice) {
                    visits.push(choice.id);
                    return choice.id === 'alpha' ? formula : 'TRUE()';
                },
            });
            assert.deepEqual(visits, []);
            const projected = api.projectSelectChoices({
                choices: formulaChoices,
                selectedValues,
                getValue: (choice) => choice.name,
                allowedOptionIds: null,
                retainSelected: true,
                evaluation,
            });
            assert.equal(projected.status, 'ready', formula);
            assert.deepEqual(
                projected.choices.map(({ name }) => name),
                expected,
                formula
            );
            assert.deepEqual(visits, expectedVisits, formula);
            assert.deepEqual(selectedValues, selection);
        }
        checkBareFormulaArguments(api, formulas);
        checkCompactFieldEquality(api, formulas);
        checks++;
    }
    return checks;
}

function checkBareFormulaArguments(api, formulas) {
    const field = (id, name) => ({
        id,
        name,
        isPrimaryField: false,
        config: { type: 'number', options: { precision: 0 } },
    });
    const fields = [
        field('stock', 'Stock'),
        field('level', 'Level'),
        field('price', 'Price'),
        field('qty', 'Qty'),
    ];
    const comma = field('literal', 'Stock,Level');
    const suffix = field('Qty,0', 'Reserved quantity');
    const context = (stock, airtableFields = fields) => ({
        airtableFields,
        record: {
            id: 'order',
            fields: {
                stock,
                level: 2,
                price: 3,
                qty: 4,
                literal: 7,
                extra: 2,
                product: 0,
                'Price*Qty': 0,
                'Qty,0': 9,
            },
        },
        linkedTableLoadingStates: {},
    });
    const choices = [
        { id: 's', name: 'Standard' },
        { id: 'e', name: 'Express' },
    ];
    const project = (formula, stock, selectedValues = [], schema = fields) =>
        api.projectSelectChoices({
            choices,
            selectedValues,
            getValue: (choice) => choice.name,
            allowedOptionIds: null,
            retainSelected: true,
            evaluation: api.createSelectFormulaEvaluation({
                enabled: true,
                context: context(stock, schema),
                formulaForChoice: (choice) =>
                    choice.id === 'e' ? formula : '1',
            }),
        });
    for (const source of [
        'IF(Stock, 1, 0)',
        'IF(Stock , 1, 0)',
        'IF({Stock}, 1, 0)',
        'IF(Stock,1,0)',
    ]) {
        const runner = new formulas.FormulaRunner(source);
        for (const stock of [4, 0]) {
            runner.context = context(stock);
            assert.equal(runner.run(), Number(stock !== 0), source);
            const result = project(source, stock);
            assert.equal(result.status, 'ready', source);
            assert.deepEqual(
                result.choices,
                stock ? choices : [choices[0]],
                source
            );
        }
        assert.deepEqual(
            formulas.extractIdentifiersFromFormula(source, fields),
            ['Stock'],
            source
        );
    }
    assert.deepEqual(
        ['Stock,Level', 'IF(Stock,1,0)'].map(
            formulas.extractIdentifiersFromFormula
        ),
        [['Stock,Level'], ['Stock,1,0']]
    );
    for (const [source, value] of [
        ['Stock,Level', 7],
        ['IF(Stock,Level , 1, 0)', 1],
        ['IF({Stock,Level},1,0)', 1],
        ['NOT(Stock,Level)', 0],
        ['IF(Stock,"A,B",{Stock,Level})', 'A,B'],
    ]) {
        const runner = new formulas.FormulaRunner(source);
        runner.context = context(4, [...fields, comma]);
        assert.equal(runner.run(), value, source);
    }
    const arithmetic = 'IF(1,Price*Qty,0)';
    const runner = new formulas.FormulaRunner(arithmetic);
    for (const [schema, value, deps] of [
        [[...fields, suffix], 27, ['Price', 'Qty,0']],
        [fields, 12, ['Price', 'Qty']],
        [[...fields, suffix], 27, ['Price', 'Qty,0']],
    ]) {
        runner.context = context(4, schema);
        assert.equal(runner.run(), value, arithmetic);
        assert.deepEqual(
            formulas.extractIdentifiersFromExpr(runner.expr),
            deps
        );
        assert.deepEqual(
            formulas.extractIdentifiersFromFormula(arithmetic, schema),
            deps
        );
    }
    const legacyFields = [...fields, suffix, field('extra', 'Extra')];
    for (const [source, value, deps] of [
        ['IF(1,Price*Qty,0+{Extra}, 0)', 29, ['Price', 'Qty,0', 'Extra']],
        ['IF(1,Price*{Extra}*Qty,0)', 54, ['Price', 'Extra', 'Qty,0']],
        ['IF(1,Price*Qty,0+"2", 0)', 29, ['Price', 'Qty,0']],
        ['IF(Stock,"A*Qty,0*B",0)', 'A*Qty,0*B', ['Stock']],
    ]) {
        const legacy = new formulas.FormulaRunner(source);
        legacy.context = context(4, legacyFields);
        assert.equal(legacy.run(), value, source);
        assert.deepEqual(
            formulas.extractIdentifiersFromFormula(source, legacyFields),
            deps,
            source
        );
    }
    for (const product of [
        field('product', 'Price*Qty'),
        field('Price*Qty', 'Saved product'),
    ]) {
        const schema = [...fields, product];
        for (const [source, value, deps] of [
            [
                'IF(Stock+{Level},Price*Qty , 0)',
                12,
                ['Stock', 'Level', 'Price', 'Qty'],
            ],
            [
                'AND(Stock+{Level},Price*Qty)',
                1,
                ['Stock', 'Level', 'Price', 'Qty'],
            ],
            [
                'IF(Stock+{Level},Price*Qty,0)',
                12,
                ['Stock', 'Level', 'Price', 'Qty'],
            ],
            ['IF(1, Price*Qty, 0)', 0, ['Price*Qty']],
            ['IF(1,Price*Qty,0)', 0, ['Price*Qty']],
        ]) {
            const runner = new formulas.FormulaRunner(source);
            runner.context = context(4, schema);
            assert.equal(runner.run(), value, source);
            assert.deepEqual(
                formulas.extractIdentifiersFromExpr(runner.expr),
                deps,
                source
            );
            assert.deepEqual(
                formulas.extractIdentifiersFromFormula(source, schema),
                deps,
                source
            );
            const result = project(source, 4, [], schema);
            assert.equal(result.status, 'ready', source);
            assert.deepEqual(
                result.choices,
                value ? choices : [choices[0]],
                source
            );
        }
    }
    const trailing = 'IF(Stock+2, 1, 0)';
    const trailingFields = [...fields, field('product', 'Stock+2')];
    const trailingRunner = new formulas.FormulaRunner(trailing);
    trailingRunner.context = context(4, trailingFields);
    assert.equal(trailingRunner.run(), 1);
    assert.deepEqual(formulas.extractIdentifiersFromExpr(trailingRunner.expr), [
        'Stock',
    ]);
    assert.deepEqual(
        formulas.extractIdentifiersFromFormula(trailing, trailingFields),
        ['Stock']
    );
    const trailingChoices = project(trailing, 4, [], trailingFields);
    assert.equal(trailingChoices.status, 'ready');
    assert.deepEqual(trailingChoices.choices, choices);
    const braced = project(
        'IF({Stock},{Price}*{Qty},0)',
        4,
        [],
        [...fields, suffix]
    );
    assert.equal(braced.status, 'ready');
    assert.deepEqual(braced.choices, choices);

    const malformed = project('IF(Stock, 1, )', 4, ['Standard']);
    assert.equal(malformed.status, 'retained-selected');
    assert.equal(malformed.reason, 'evaluation-error');
    assert.deepEqual(malformed.choices, [choices[0]]);
}

function checkCompactFieldEquality(api, formulas) {
    const field = (id, name) => ({
        id,
        name,
        isPrimaryField: false,
        config: { type: 'number', options: { precision: 0 } },
    });
    const fields = [field('p', 'Packed'), field('o', 'Ordered')];
    const choices = [
        { id: 'stay', name: 'Keep packing' },
        { id: 'ship', name: 'Ready to ship' },
    ];
    const rule = 'Packed=Ordered';
    const context = (airtableFields, p, o, extra = {}) => ({
        record: { id: 'order', fields: { p, o, ...extra } },
        airtableFields,
        linkedTableLoadingStates: {},
    });
    const project = (source, current, selectedValues = []) =>
        api.projectSelectChoices({
            choices,
            selectedValues,
            getValue: (choice) => choice.name,
            allowedOptionIds: null,
            retainSelected: true,
            evaluation: api.createSelectFormulaEvaluation({
                enabled: true,
                context: current,
                formulaForChoice: (choice) =>
                    choice.id === 'ship' ? source : '1',
            }),
        });

    for (const spelling of [rule, 'Packed = Ordered', '{Packed}={Ordered}']) {
        const runner = new formulas.FormulaRunner(spelling);
        for (const [p, o] of [
            [4, 4],
            [3, 4],
            [3, 3],
            [4, 3],
        ]) {
            const current = context(fields, p, o);
            runner.context = current;
            const value = Number(p === o);
            assert.equal(runner.run(), value, spelling);
            assert.deepEqual(
                runner.runWithOutcome(),
                { type: 'value', value },
                spelling
            );
            assert.deepEqual(
                formulas.extractIdentifiersFromExpr(runner.expr),
                ['Packed', 'Ordered'],
                spelling
            );
            assert.deepEqual(
                formulas.extractIdentifiersFromFormula(spelling, fields),
                ['Packed', 'Ordered'],
                spelling
            );
            assert.deepEqual(
                project(spelling, current),
                {
                    status: 'ready',
                    choices: value ? choices : [choices[0]],
                },
                spelling
            );
        }
    }

    const runner = new formulas.FormulaRunner(rule);
    for (const [current, value, dependencies] of [
        [context(fields, 4, 4), 1, ['Packed', 'Ordered']],
        [
            context([...fields, field('saved', rule)], 3, 4, { saved: 73 }),
            73,
            [rule],
        ],
        [
            context([...fields, field(rule, 'Saved equality')], 3, 4, {
                [rule]: 17,
            }),
            17,
            [rule],
        ],
        [context(fields, 3, 4), 0, ['Packed', 'Ordered']],
    ]) {
        runner.context = current;
        assert.equal(runner.run(), value);
        assert.deepEqual(
            formulas.extractIdentifiersFromExpr(runner.expr),
            dependencies
        );
        assert.deepEqual(
            formulas.extractIdentifiersFromFormula(
                rule,
                current.airtableFields
            ),
            dependencies
        );
        assert.deepEqual(project(rule, current), {
            status: 'ready',
            choices: value ? choices : [choices[0]],
        });
    }
    assert.deepEqual([rule].map(formulas.extractIdentifiersFromFormula), [
        [rule],
    ]);
    const literal = new formulas.FormulaRunner('Packed*Ordered=Rate');
    literal.context = context(
        [...fields, field('saved', 'Ordered=Rate')],
        4,
        4,
        { saved: 9 }
    );
    assert.equal(literal.run(), 36);
    assert.deepEqual(formulas.extractIdentifiersFromExpr(literal.expr), [
        'Packed',
        'Ordered=Rate',
    ]);

    const invalid = 'Packed=Missing';
    const current = context(fields, 4, 4);
    const missing = new formulas.FormulaRunner(invalid);
    missing.context = current;
    assert.throws(() => missing.run(), {
        message: 'Field Missing does not exist.',
    });
    for (const selected of [[], ['Keep packing']]) {
        const result = project(invalid, current, selected);
        assert.equal(result.status, 'retained-selected');
        assert.equal(result.reason, 'evaluation-error');
        assert.deepEqual(result.choices, selected.length ? [choices[0]] : []);
    }

    for (const gap of ['', ' ', '\n', '\r\n']) {
        const legacyCall = new formulas.FormulaRunner(`Packed=TRUE${gap}()`);
        legacyCall.context = current;
        assert.throws(() => legacyCall.run(), /Unexpected: Packed=TRUE/);
    }
}
