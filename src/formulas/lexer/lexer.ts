import type { TokenArray } from './token.js';
import TokenTypes from './tokenTypes.js';

export interface TokenizeOptions {
    /** Use the shared token cache. False skips both reads and writes; defaults to true. */
    cache?: boolean;
    /** Maximum token count; a non-negative safe integer. Omitted means unlimited. */
    maxTokens?: number;
}

const LexerCache = new Map<string, TokenArray>();
const bareAmbiguities = new WeakSet<TokenArray>();
const splitAmbiguities = new WeakSet<TokenArray>();
const arithmeticOperator = /[+*/-]/;

const hasArithmeticOperator = (text: string) => arithmeticOperator.test(text);
export const hasIdentifierDelimiter = (text: string) =>
    hasArithmeticOperator(text) || text.includes(',');
export const hasBareAmbiguity = (tokens: TokenArray) =>
    bareAmbiguities.has(tokens);
export const splitsBareAmbiguity = (tokens: TokenArray) =>
    splitAmbiguities.has(tokens);

export default class Lexer {
    private currentCharIndex = 0;
    private splitReferenceEnd = 0;
    private callReferenceEnd = 0;
    private readonly functionFrames: boolean[] = [];

    constructor(
        private source: string,
        private currentTokenStream: TokenArray = [],
        private literalFieldNames?: ReadonlySet<string>
    ) {}

    /**
     *
     * @returns An array of {@link Token}s, each one representing a token in the {@link source}
     */
    tokenize({ cache = true, maxTokens }: TokenizeOptions = {}) {
        if (
            maxTokens !== undefined &&
            (!Number.isSafeInteger(maxTokens) || maxTokens < 0)
        ) {
            throw new RangeError(
                'maxTokens must be a non-negative safe integer'
            );
        }
        const useCache = cache && this.literalFieldNames === undefined;
        const tokens = useCache ? LexerCache.get(this.source) : undefined;
        if (tokens) {
            if (maxTokens !== undefined && tokens.length > maxTokens) {
                throw new RangeError('Formula token limit exceeded');
            }
            return tokens;
        }
        if (
            maxTokens !== undefined &&
            this.currentTokenStream.length > maxTokens
        ) {
            throw new RangeError('Formula token limit exceeded');
        }
        while (!this.atEnd()) {
            // Skip separators between tokens without modifying quoted or reference text.
            if (this.isTokenWhitespace(this.currentCharIndex)) {
                this.advance();
                continue;
            }
            // Check before scanning the next token, including long strings/references.
            if (
                maxTokens !== undefined &&
                this.currentTokenStream.length >= maxTokens
            ) {
                throw new RangeError('Formula token limit exceeded');
            }
            this._tokenize();
        }
        if (useCache) LexerCache.set(this.source, this.currentTokenStream);
        return this.currentTokenStream;
    }

    private _tokenize() {
        const currentChar = this.advance();

        if (!currentChar) {
            throw new Error('End of source!');
        }

        switch (currentChar) {
            case '(':
                this.functionFrames.push(
                    this.currentTokenStream.at(-1)?.type ===
                        TokenTypes.IDENTIFIER
                );
                this.currentTokenStream.push({
                    type: TokenTypes.LEFT_PAREN,
                });
                break;
            case ')':
                this.functionFrames.pop();
                this.currentTokenStream.push({
                    type: TokenTypes.RIGHT_PAREN,
                });
                break;
            case '&':
                this.currentTokenStream.push({
                    type: TokenTypes.AMPERSAND,
                });
                break;
            case '+':
                this.currentTokenStream.push({
                    type: TokenTypes.PLUS,
                });
                break;
            case '-':
                this.currentTokenStream.push({
                    type: TokenTypes.MINUS,
                });
                break;
            case '*':
                this.currentTokenStream.push({
                    type: TokenTypes.STAR,
                });
                break;
            case '=':
                this.currentTokenStream.push({
                    type: TokenTypes.EQUAL_TO,
                });
                break;
            case '/':
                this.currentTokenStream.push({
                    type: TokenTypes.FSLASH,
                });
                break;
            case '{':
                this.currentTokenStream.push({
                    type: TokenTypes.IDENTIFIER,
                    value: this.tokenizeFieldReference('}'),
                });
                if (!this.match('}'))
                    throw new Error('Unterminated field reference');
                break;
            case '!':
                if (!this.match('=')) {
                    this.unexpectedCharacter(this.currentCharIndex, '=');
                }

                this.currentTokenStream.push({
                    type: TokenTypes.NOT_EQ,
                });
                break;

            case '>':
                if (this.match('=')) {
                    this.currentTokenStream.push({
                        type: TokenTypes.GREATER_THAN_EQ,
                    });
                    break;
                }

                this.currentTokenStream.push({
                    type: TokenTypes.GREATER_THAN,
                });
                break;
            case ',':
                this.currentTokenStream.push({
                    type: TokenTypes.COMMA,
                });
                break;
            case '<':
                if (this.match('=')) {
                    this.currentTokenStream.push({
                        type: TokenTypes.LESS_THAN_EQ,
                    });
                    break;
                }

                this.currentTokenStream.push({
                    type: TokenTypes.LESS_THAN,
                });
                break;
            case "'":
            case '"':
                this.currentTokenStream.push({
                    type: TokenTypes.STRING,
                    value: this.tokenizeString(currentChar),
                });
                break;
            default:
                if (Lexer.isNumber(currentChar)) {
                    this.currentTokenStream.push({
                        type: TokenTypes.NUMBER,
                        value: this.tokenizeNumber(currentChar),
                    });
                } else if (Lexer.isAlpha(currentChar)) {
                    this.currentTokenStream.push({
                        type: TokenTypes.IDENTIFIER,
                        value: this.tokenizeIdentifier(),
                    });
                } else {
                    throw new Error('Unknown token ' + currentChar);
                }
        }
    }

    private unexpectedCharacter(col: number, expected: string) {
        throw new Error(
            `Unexpected character at col ${col} expected ${expected}`
        );
    }

    private tokenizeNumber(start: string) {
        let numStr = start;

        let nextChar = this.peek();

        while (nextChar && (Lexer.isNumber(nextChar) || nextChar === '.')) {
            numStr += nextChar;
            this.advance();
            nextChar = this.peek();
        }

        const number = Number(numStr);

        if (Number.isNaN(number)) throw new Error('Invalid Number');

        return number;
    }

    private isCharAhead(char: string) {
        return this.source.includes(char, this.currentCharIndex + 1);
    }

    private tokenizeString(terminator: "'" | '"') {
        let str = '';

        let nextChar = this.peek();

        while (nextChar && nextChar !== terminator) {
            if (nextChar === '\\') {
                this.advance();
                const newNext = this.peek();
                switch (newNext) {
                    case 'n':
                        this.advance();
                        str += '\n';
                        break;
                    case '\\':
                        this.advance();
                        str += '\\';
                        break;
                    case terminator:
                        if (this.isCharAhead(terminator)) {
                            str += terminator;
                            this.advance();
                        } else {
                            str += '\\';
                        }
                        break;
                    default:
                        // Escape escape
                        // if token isn't regonized
                        // or
                        // The character that wants to be escaped is not
                        // equal to the terminator used for the string.
                        // e.g "hello\'world". \' is a an uneeded escape
                        str += '\\';
                }
            } else {
                this.advance();
                str += nextChar;
            }

            nextChar = this.peek();
        }

        if (nextChar === terminator) {
            this.advance();
            return str;
        } else {
            throw new Error('Unterminated string');
        }
    }

    private tokenizeFieldReference(terminator: string) {
        let str = '';
        let nextChar = this.peek();

        while (nextChar && /[\S\s]/.test(nextChar) && nextChar !== terminator) {
            if (nextChar === '\\') {
                this.advance();
                const newNext = this.peek();

                switch (newNext) {
                    case terminator:
                    case '\\':
                        str += newNext;
                        this.advance();
                        break;

                    default:
                        str += '\\';
                }
            } else {
                this.advance();
                str += nextChar;
            }

            nextChar = this.peek();
        }

        return str;
    }

    private tokenizeIdentifier() {
        const start = this.currentCharIndex - 1;
        if (start < this.splitReferenceEnd)
            return this.scanArithmeticIdentifier(start);

        const inFunction = this.functionFrames.at(-1) === true;
        const names = this.literalFieldNames;
        const reference =
            inFunction && names
                ? this.scanCallIdentifier(start, names)
                : this.scanLegacyIdentifier(start, inFunction);

        if (names === undefined) {
            if (
                hasArithmeticOperator(reference) ||
                (inFunction && reference.includes(','))
            )
                bareAmbiguities.add(this.currentTokenStream);
            return reference;
        }
        if (!hasArithmeticOperator(reference) || names.has(reference))
            return reference;

        // This whole identifier missed. Its arithmetic suffixes cannot bind
        // arbitrary literals halfway through the new expression.
        this.splitReferenceEnd = this.currentCharIndex;
        this.currentCharIndex = start + 1;
        splitAmbiguities.add(this.currentTokenStream);
        return this.scanArithmeticIdentifier(start);
    }

    private scanCallIdentifier(start: number, names: ReadonlySet<string>) {
        if (start >= this.callReferenceEnd) {
            const reference = this.scanLegacyIdentifier(start, true);
            this.callReferenceEnd = this.currentCharIndex;
            if (
                !reference.includes(',') ||
                names.has(reference) ||
                this.hasLegacyCommaOperand(reference, names)
            )
                return reference;
            this.currentCharIndex = start + 1;
        }

        // Each compact run is checked against the schema once. Following
        // arguments stop at the next comma without rescanning that run.
        splitAmbiguities.add(this.currentTokenStream);
        return this.scanIdentifier(start, /[^(),\s]/);
    }

    private hasLegacyCommaOperand(
        reference: string,
        names: ReadonlySet<string>
    ) {
        if (names.size === 0 || !hasArithmeticOperator(reference)) return false;
        // The raw reference has no parentheses, so this scan uses the legacy
        // arithmetic boundaries. Inspect one token at a time without caching
        // or retaining a second token stream.
        const legacy = new Lexer(reference, [], names);
        try {
            while (!legacy.atEnd()) {
                const start = legacy.currentCharIndex;
                legacy._tokenize();
                const token = legacy.currentTokenStream.pop();
                if (
                    token?.type !== TokenTypes.IDENTIFIER ||
                    !Lexer.isAlpha(reference[start]!) ||
                    !token.value?.includes(',')
                )
                    continue;
                if (names.has(token.value)) return true;
                // An explicit argument can be glued to this legacy token.
                // Leave its contents to the regular quote or brace scanner.
                if (/,[{"']/.test(token.value)) return false;
            }
        } catch (error) {
            if (!(error instanceof Error) || error.constructor !== Error)
                throw error;
            // The compact grammar can still parse a malformed legacy token.
        }
        return false;
    }

    private scanLegacyIdentifier(start: number, inFunction: boolean) {
        const reference = this.scanIdentifier(start, /[^()\s]/);
        if (inFunction && reference.endsWith(',')) {
            let next = this.currentCharIndex;
            while (this.isTokenWhitespace(next)) next++;
            // A stranded primary could not follow an identifier in a valid
            // legacy call. Keep internal commas in the schema-less grammar.
            if (
                next > this.currentCharIndex &&
                /[A-Za-z0-9{'"]/.test(this.source[next] ?? '')
            ) {
                this.currentCharIndex--;
                return reference.slice(0, -1);
            }
        }
        return reference;
    }

    private scanArithmeticIdentifier(start: number) {
        return this.scanIdentifier(
            start,
            /[^()\s+*/-]/,
            this.splitReferenceEnd
        );
    }

    private scanIdentifier(
        start: number,
        character: RegExp,
        end = this.source.length
    ) {
        while (
            this.currentCharIndex < end &&
            character.test(this.source[this.currentCharIndex]!)
        )
            this.advance();
        return this.source.slice(start, this.currentCharIndex);
    }

    private isTokenWhitespace(index: number) {
        const char = this.source[index];
        return (
            char === ' ' ||
            char === '\n' ||
            (char === '\r' && this.source[index + 1] === '\n')
        );
    }

    static isAlpha(char: string) {
        return /[a-zA-Z]/.test(char);
    }

    static isNumber(char: string) {
        return /[0-9]/.test(char);
    }

    private peek() {
        if (this.atEnd()) {
            return null;
        }

        return this.source[this.currentCharIndex];
    }
    private atEnd() {
        return this.currentCharIndex >= this.source.length;
    }

    private advance() {
        return this.source[this.currentCharIndex++];
    }
    private match(expectedChar: string) {
        if (this.atEnd()) return false;

        if (this.source[this.currentCharIndex] !== expectedChar) return false;

        ++this.currentCharIndex;
        return true;
    }
}
