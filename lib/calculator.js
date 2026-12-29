// SPDX-License-Identifier: GPL-3.0-or-later

const FUNCTIONS = {
    sqrt: Math.sqrt,
    abs: Math.abs,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    ln: Math.log,
    log: Math.log10,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
};
const CONSTANTS = {pi: Math.PI, e: Math.E};

const TOKEN = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[a-z]+|\*\*|[-+*/^%()])/iy;

function tokenize(text) {
    const tokens = [];
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < text.length) {
        const match = TOKEN.exec(text);
        if (!match)
            return null;
        tokens.push(match[1] === '**' ? '^' : match[1].toLowerCase());
    }
    return tokens;
}

// Recursive descent, one method per precedence level.
class Parser {
    constructor(tokens) {
        this._tokens = tokens;
        this._pos = 0;
    }

    parse() {
        const value = this._sum();
        if (this._pos < this._tokens.length)
            throw new SyntaxError('Unexpected input');
        return value;
    }

    _accept(...options) {
        if (!options.includes(this._tokens[this._pos]))
            return null;
        return this._tokens[this._pos++];
    }

    _sum() {
        let value = this._product();
        let op;
        while ((op = this._accept('+', '-'))) {
            const right = this._product();
            value = op === '+' ? value + right : value - right;
        }
        return value;
    }

    _product() {
        let value = this._unary();
        let op;
        while ((op = this._accept('*', '/', '%'))) {
            // "20%" at the end of a term is a percentage, "20 % 3" a remainder.
            if (op === '%' && !this._startsValue()) {
                value /= 100;
                continue;
            }
            const right = this._unary();
            if (op === '*')
                value *= right;
            else if (op === '/')
                value /= right;
            else
                value %= right;
        }
        return value;
    }

    _startsValue() {
        const next = this._tokens[this._pos];
        return next !== undefined && /^[\d.a-z(]/.test(next);
    }

    _unary() {
        if (this._accept('-'))
            return -this._unary();
        if (this._accept('+'))
            return this._unary();
        return this._power();
    }

    _power() {
        const base = this._atom();
        // Right associative, and 2^-1 is allowed.
        return this._accept('^') ? base ** this._unary() : base;
    }

    _atom() {
        const token = this._tokens[this._pos++];
        if (token === '(')
            return this._closeParen(this._sum());
        if (token !== undefined && /^[\d.]/.test(token))
            return Number(token);
        if (Object.hasOwn(CONSTANTS, token))
            return CONSTANTS[token];
        if (Object.hasOwn(FUNCTIONS, token) && this._accept('('))
            return FUNCTIONS[token](this._closeParen(this._sum()));
        throw new SyntaxError('Expected a number');
    }

    _closeParen(value) {
        if (!this._accept(')'))
            throw new SyntaxError('Missing )');
        return value;
    }
}

/**
 * Evaluates an arithmetic expression.
 *
 * @param {string} text - what the user typed
 * @returns {string|null} the answer, or null when the text is not a calculation
 */
export function calculate(text) {
    const tokens = tokenize(text.trim().replaceAll('×', '*').replaceAll('÷', '/'));
    // A lone number or word is a search, not a calculation.
    if (!tokens || tokens.length < 2 || !tokens.some(t => /\d/.test(t) || t === 'pi'))
        return null;

    let value;
    try {
        value = new Parser(tokens).parse();
    } catch {
        return null;
    }
    if (!Number.isFinite(value))
        return null;
    // Twelve digits hides floating point noise such as 0.1+0.2.
    return String(Number(value.toPrecision(12)));
}
