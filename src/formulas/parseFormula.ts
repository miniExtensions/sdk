import Lexer, {
    hasIdentifierDelimiter,
    hasBareAmbiguity,
    splitsBareAmbiguity,
} from './lexer/lexer.js';
import type { Expr } from './parser/ast.js';
import Parser from './parser/parser.js';
import type { AirtableField } from './types.js';

export type FormulaFieldSchema = readonly Pick<AirtableField, 'id' | 'name'>[];

type PreparedFormula = {
    expression: Expr;
    resolve?: (schema: FormulaFieldSchema) => Expr;
};

function parseWithFieldNames(
    source: string,
    names: ReadonlySet<string>,
    legacy?: Expr
): Expr {
    const tokens = new Lexer(source, [], names).tokenize();
    if (legacy && !splitsBareAmbiguity(tokens)) return legacy;
    return new Parser(tokens).parse({ cache: false });
}

function syntaxError(error: unknown): error is Error {
    return error instanceof Error && error.constructor === Error;
}

export function prepareFormula(
    source: string,
    useSchema: boolean
): PreparedFormula {
    let legacy: Expr | undefined;
    let expression: Expr;
    let lastNames: Set<string> | undefined;
    let lastExpression: Expr;
    try {
        const tokens = new Lexer(source).tokenize();
        legacy = new Parser(tokens).parse();
        if (!useSchema || !hasBareAmbiguity(tokens))
            return { expression: legacy };
        expression = legacy;
        lastExpression = legacy;
    } catch (error) {
        if (
            !useSchema ||
            !syntaxError(error) ||
            !hasIdentifierDelimiter(source)
        )
            throw error;
        // Accept syntax only made valid by compact separators, and keep the
        // original construction error when neither grammar can parse it.
        lastNames = new Set();
        try {
            expression = parseWithFieldNames(source, lastNames);
            lastExpression = expression;
        } catch {
            throw error;
        }
    }

    return {
        expression,
        resolve(schema) {
            const names = new Set<string>();
            for (const { id, name } of schema) {
                if (hasIdentifierDelimiter(id)) names.add(id);
                if (hasIdentifierDelimiter(name)) names.add(name);
            }
            const previousNames = lastNames;
            if (
                previousNames &&
                names.size === previousNames.size &&
                [...names].every((name) => previousNames.has(name))
            )
                return lastExpression;

            let next: Expr;
            try {
                next = parseWithFieldNames(source, names, legacy);
            } catch (error) {
                // A formerly valid identifier such as Price+ must retain its
                // legacy lookup and evaluation-time missing-field behavior.
                if (!legacy || !syntaxError(error)) throw error;
                next = legacy;
            }
            lastNames = names;
            lastExpression = next;
            return next;
        },
    };
}

export function parseFormula(
    source: string,
    schema?: FormulaFieldSchema
): Expr {
    const formula = prepareFormula(source, schema !== undefined);
    return schema === undefined
        ? formula.expression
        : (formula.resolve?.(schema) ?? formula.expression);
}
