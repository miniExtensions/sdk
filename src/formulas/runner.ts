import Interpreter from './interpreter/interpreter.js';
import type {
    FormulaInterpreterOptions,
    InterpreterContext,
} from './interpreter/interpreter.js';
import { prepareFormula } from './parseFormula.js';
import type { Expr as _Expr } from './parser/ast.js';

/** Distinguishes evaluated data from a formula fault without sentinel strings. */
export type FormulaRunOutcome =
    | { type: 'value'; value: string | number }
    | { type: 'error'; code: 'runtime-error' | 'non-finite-result' };

export default class FormulaRunner {
    private interpreter: Interpreter;
    private readonly formula: ReturnType<typeof prepareFormula>;
    private _expr: _Expr;

    constructor(
        source: string,
        private doNotThrowForUnknownFields = false,
        private options: FormulaInterpreterOptions = {}
    ) {
        this.formula = prepareFormula(source, !options.resolveFieldReference);
        this._expr = this.formula.expression;
        this.interpreter = new Interpreter(
            this._expr,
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
        const expression =
            context == null
                ? this.formula.expression
                : (this.formula.resolve?.(context.airtableFields) ??
                  this.formula.expression);
        if (expression !== this._expr) {
            this.interpreter = new Interpreter(
                expression,
                this.doNotThrowForUnknownFields,
                this.options
            );
            this._expr = expression;
        }
        this.interpreter.context = context;
    }
}
