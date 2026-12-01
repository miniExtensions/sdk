import { assertUnreachable } from '../valueConversion.js';
import { parseFormula, type FormulaFieldSchema } from '../parseFormula.js';
import {
    Binary,
    Literal,
    Unary,
    FunctionCall,
    Grouping,
    Identifier,
    type Expr,
} from '../parser/ast.js';

/**
 * Recursively traverses a formula expression tree and returns a list of identifiers (field references) used.
 */
export const extractIdentifiersFromExpr: (expr: Expr) => string[] = (expr) => {
    if (expr instanceof Literal) return [];
    if (expr instanceof Binary)
        return extractIdentifiersFromExpr(expr.left).concat(
            extractIdentifiersFromExpr(expr.right)
        );
    if (expr instanceof FunctionCall)
        return expr.arguments.reduce((acc, curr) => {
            return acc.concat(extractIdentifiersFromExpr(curr));
        }, [] as string[]);
    if (expr instanceof Grouping) return extractIdentifiersFromExpr(expr.expr);
    if (expr instanceof Unary) return extractIdentifiersFromExpr(expr.left);
    if (expr instanceof Identifier) return [String(expr.value)];
    assertUnreachable(expr);
};

/**
 * With field schema, extract the references selected by contextual arithmetic
 * parsing. A schema-less call retains the original bare-identifier grammar.
 */
export function extractIdentifiersFromFormula(
    formula: string,
    schema: FormulaFieldSchema | undefined
): string[];
export function extractIdentifiersFromFormula(formula: string): string[];
export function extractIdentifiersFromFormula(
    formula: string,
    schema: FormulaFieldSchema | undefined = undefined
): string[] {
    // Array callbacks pass their index as the second argument.
    return extractIdentifiersFromExpr(
        parseFormula(formula, Array.isArray(schema) ? schema : undefined)
    );
}
