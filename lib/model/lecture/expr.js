const FUNCTIONS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs,
    ln: Math.log, log: Math.log10, tanh: Math.tanh, sigmoid: (v) => 1 / (1 + Math.exp(-v)), relu: (v) => Math.max(0, v),
};
const CONSTANTS = { pi: Math.PI, e: Math.E };
export function compileExpr(source) {
    const text = source.replace(/\s+/g, '').replace(/\*\*/g, '^').toLowerCase();
    let at = 0;
    let depth = 0;
    const fail = (message) => { throw new Error(`cannot read "${source}": ${message}`); };
    const eat = (ch) => (text[at] === ch ? ((at += 1), true) : false);
    function sum() {
        if ((depth += 1) > 40)
            fail('too deeply nested');
        let left = product();
        for (;;) {
            const plus = eat('+');
            if (!plus && !eat('-'))
                break;
            const [a, b] = [left, product()];
            left = plus ? (x) => a(x) + b(x) : (x) => a(x) - b(x);
        }
        depth -= 1;
        return left;
    }
    function product() {
        let left = unary();
        for (;;) {
            const times = eat('*');
            if (!times && !eat('/'))
                return left;
            const [a, b] = [left, unary()];
            left = times ? (x) => a(x) * b(x) : (x) => a(x) / b(x);
        }
    }
    // 负号比乘方松：-x^2 是 -(x^2)
    function unary() {
        let negative = false;
        while (text[at] === '-' || text[at] === '+') {
            if (text[at] === '-')
                negative = !negative;
            at += 1;
        }
        const value = power();
        return negative ? (x) => -value(x) : value;
    }
    function power() {
        const base = atom();
        if (!eat('^'))
            return base;
        const exponent = unary();
        return (x) => base(x) ** exponent(x);
    }
    function atom() {
        if (eat('(')) {
            const inner = sum();
            if (!eat(')'))
                fail('missing ")"');
            return inner;
        }
        // 科学计数法：1e3、2.5e-4。e 后面没跟数字的（2e、2e-x）不算，留给后面的名字检查去报错
        const number = /^(\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/.exec(text.slice(at));
        if (number) {
            at += number[0].length;
            if (/[a-z(]/.test(text[at] ?? ''))
                fail(`write "*" between ${number[0]} and "${text[at]}"`);
            const value = Number(number[0]);
            return () => value;
        }
        const word = /^[a-z]+/.exec(text.slice(at))?.[0];
        if (word === undefined)
            return fail(at >= text.length ? 'it ends too early' : `unexpected "${text[at]}"`);
        at += word.length;
        if (word === 'x')
            return (x) => x;
        if (Object.hasOwn(CONSTANTS, word)) {
            const value = CONSTANTS[word] ?? 0;
            return () => value;
        }
        const fn = Object.hasOwn(FUNCTIONS, word) ? FUNCTIONS[word] : undefined;
        if (fn === undefined)
            return fail(`unknown name "${word}"; use x, pi, e or ${Object.keys(FUNCTIONS).join(', ')}`);
        if (!eat('('))
            return fail(`write ${word}(…)`);
        const inner = sum();
        if (!eat(')'))
            fail('missing ")"');
        return (x) => fn(inner(x));
    }
    const result = sum();
    if (at < text.length)
        fail(`unexpected "${text[at]}"`);
    return result;
}
//# sourceMappingURL=expr.js.map