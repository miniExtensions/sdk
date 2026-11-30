import Interpreter from './interpreter/interpreter.js';
import type {
    FormulaInterpreterOptions,
    InterpreterContext,
} from './interpreter/interpreter.js';
import Lexer from './lexer/lexer.js';
import Parser from './parser/parser.js';
import type { Expr as _Expr } from './parser/ast.js';

/** Distinguishes evaluated data from a formula fault without sentinel strings. */
export type FormulaRunOutcome =
    | { type: 'value'; value: string | number }
    | { type: 'error'; code: 'runtime-error' | 'non-finite-result' };

export function parseFormula(source: string): _Expr {
    return new Parser(new Lexer(source).tokenize()).parse();
}

export default class FormulaRunner {
    private interpreter: Interpreter;
    private _expr: _Expr;

    constructor(
        source: string,
        doNotThrowForUnknownFields = false,
        options: FormulaInterpreterOptions = {}
    ) {
        this._expr = parseFormula(source);
        this.interpreter = new Interpreter(
            this.expr,
            doNotThrowForUnknownFields,
            options
        );
    }

    run() {
        return this.interpreter.execute();
    }

    /** Evaluate once, retaining formula-fault provenance for the caller. */
    runWithOutcome(): FormulaRunOutcome {
        return this.interpreter.executeWithOutcome();
    }

    static isErrorValue(value: unknown) {
        return (
            typeof value === 'number' &&
            (Number.isNaN(value) || !Number.isFinite(value))
        );
    }

    static isFalsyValue(value: unknown) {
        return (
            FormulaRunner.isErrorValue(value) ||
            value === 0 ||
            value === false ||
            value === '' ||
            (Array.isArray(value) && value.length === 0)
        );
    }
    get expr() {
        return this._expr;
    }

    set context(context: InterpreterContext) {
        this.interpreter.context = context;
    }
}
