const RELATIONS = {
    '=': ['等于', 'equals'], '<': ['小于', 'is less than'], '>': ['大于', 'is greater than'], '\\lt': ['小于', 'is less than'], '\\gt': ['大于', 'is greater than'],
    '\\neq': ['不等于', 'is not equal to'], '\\ne': ['不等于', 'is not equal to'], '≠': ['不等于', 'is not equal to'],
    '\\le': ['小于等于', 'is at most'], '\\leq': ['小于等于', 'is at most'], '≤': ['小于等于', 'is at most'], '\\ge': ['大于等于', 'is at least'], '\\geq': ['大于等于', 'is at least'], '≥': ['大于等于', 'is at least'],
    '\\approx': ['约等于', 'is about'], '≈': ['约等于', 'is about'], '\\sim': ['约等于', 'is about'], '\\equiv': ['恒等于', 'is identical to'], '\\propto': ['正比于', 'is proportional to'],
    '\\to': ['到', 'to'], '\\rightarrow': ['到', 'to'], '\\longrightarrow': ['到', 'to'], '→': ['到', 'to'], '\\mapsto': ['变成', 'maps to'], '\\leftarrow': ['变成', 'becomes'], '\\gets': ['变成', 'becomes'],
    '\\Rightarrow': ['所以', 'so'], '\\implies': ['所以', 'so'], '\\iff': ['等价于', 'exactly when'], '\\Leftrightarrow': ['等价于', 'exactly when'],
    '\\in': ['属于', 'in'], '\\notin': ['不属于', 'not in'], '\\subset': ['包含于', 'inside'], '\\subseteq': ['包含于', 'inside'], '\\perp': ['垂直于', 'is perpendicular to'], '\\parallel': ['平行于', 'is parallel to'], ':': ['比', 'to'],
};
const OPERATORS = {
    '\\times': ['乘', 'times'], '\\cdot': ['乘', 'times'], '*': ['乘', 'times'], '×': ['乘', 'times'], '·': ['乘', 'times'], '\\div': ['除以', 'divided by'], '÷': ['除以', 'divided by'], '/': ['除以', 'over'],
    '\\cup': ['并', 'union'], '\\cap': ['交', 'intersect'], '\\circ': ['圈', 'after'],
};
const SIGNS = {
    '+': { one: ['正', 'positive'], two: ['加', 'plus'] }, '-': { one: ['负', 'negative'], two: ['减', 'minus'] },
    '\\pm': { one: ['正负', 'plus or minus'], two: ['加减', 'plus or minus'] }, '\\mp': { one: ['负正', 'minus or plus'], two: ['减加', 'minus or plus'] },
};
const NAMES = {
    '\\pi': ['派', 'pi'], '\\infty': ['无穷大', 'infinity'], '\\Delta': ['delta', 'delta'], '\\varepsilon': ['epsilon', 'epsilon'], '\\varphi': ['phi', 'phi'], '\\ell': ['l', 'l'], '\\hbar': ['h 拔', 'h bar'],
    '\\partial': ['偏', 'partial'], '\\nabla': ['梯度', 'the gradient of'], '\\emptyset': ['空集', 'the empty set'], '\\varnothing': ['空集', 'the empty set'], '\\angle': ['角', 'angle'], '\\triangle': ['三角形', 'triangle'],
    '\\forall': ['对所有', 'for all'], '\\exists': ['存在', 'there is'], '\\therefore': ['所以', 'so'], '\\because': ['因为', 'because'], '\\%': ['%', '%'], '\\$': ['美元', 'dollars'], '\\mid': ['已知', 'given'],
};
const GREEK = /^\\(alpha|beta|[gG]amma|delta|epsilon|zeta|eta|[tT]heta|iota|kappa|[lL]ambda|mu|nu|xi|Xi|Pi|rho|[sS]igma|tau|upsilon|[pP]hi|chi|[pP]si|[oO]mega)$/;
const FUNCTIONS = { '\\sin': 'sine', '\\cos': 'cosine', '\\tan': 'tangent', '\\cot': 'cotangent', '\\sec': 'secant', '\\csc': 'cosecant', '\\arcsin': 'arc sine', '\\arccos': 'arc cosine', '\\arctan': 'arc tangent', '\\ln': 'ln', '\\lg': 'lg', '\\log': 'log', '\\exp': 'exp', '\\det': 'det', '\\max': 'max', '\\min': 'min', '\\dim': 'dim', '\\gcd': 'gcd' };
const BIG = new Set(['\\sum', '\\prod', '\\int', '\\iint', '\\oint', '\\lim']);
/** 中文配音会把 kg 念成「k g」，常见的写成话。 */
export const UNITS = { 'm/s': '米每秒', 'm/s^2': '米每二次方秒', 'km/h': '千米每小时', kg: '千克', km: '千米', cm: '厘米', mm: '毫米', nm: '纳米', mol: '摩尔' };
const DOTS = new Set(['\\cdots', '\\ldots', '\\dots', '\\vdots', '\\ddots', '…']);
/** 只改样子、不改意思的包装，念里面的就行。 */
const WRAPPERS = /^\\(vec|mathbf|boldsymbol|bm|underline|overrightarrow|boxed|cancel|mathbb|mathcal|mathit|mathsf|mathtt|underbrace|overbrace)$/;
/** 头上的记号。不念出来，样本均值 X̄ 就成了 X。 */
const CAPS = {
    '\\bar': ['拔', 'bar'], '\\overline': ['拔', 'bar'], '\\hat': ['帽', 'hat'], '\\widehat': ['帽', 'hat'], '\\tilde': ['波浪', 'tilde'], '\\widetilde': ['波浪', 'tilde'],
    '\\dot': ['一点', 'dot'], '\\ddot': ['两点', 'double dot'],
};
/** 直接打出来的 X̄、ŷ。拼音的 ā 是另外的字，不算。 */
const DRAWN = { '\u0302': '\\hat', '\u0303': '\\tilde', '\u0304': '\\bar', '\u0305': '\\bar', '\u0307': '\\dot', '\u0308': '\\ddot' };
export const CAPPED = /(?<![a-zA-Z])(?:[a-zA-Zα-ωΑ-Ω][\u0302-\u0305\u0307\u0308]|[ŷŶȳȲẑẐẋẊẍẌẏẎ])/g;
const OPENERS = { '(': ')', '[': ']', '\\{': '\\}', '|': '|', '\\|': '\\|', '\\lvert': '\\rvert', '\\lVert': '\\rVert', '\\langle': '\\rangle', '\\lfloor': '\\rfloor', '\\lceil': '\\rceil' };
const TOKEN = /\\(?:text|textbf|textrm|mathrm|operatorname)\*?\s*\{[^{}]*\}|\\[a-zA-Z]+|\\[^a-zA-Z]|\d+(?:\.\d+)?|\S/gu;
const isSkipped = (token) => /^(\\[,;:! ]|~|\\(quad|qquad|left|right|[bB]igg?[lrm]?|displaystyle|textstyle|limits|nolimits|hline|middle)|\{|\}|&|\\\\)$/.test(token);
class Reader {
    tokens;
    lang;
    #at = 0;
    constructor(tokens, lang) { this.tokens = tokens; this.lang = lang; }
    get zh() { return this.lang === 0; }
    say([zh, en]) { return this.zh ? zh : en; }
    peek() { return this.tokens[this.#at]; }
    /** 读到 `stop` 说停为止，停在那个记号前面。 */
    list(stop) {
        const out = [];
        for (let token = this.peek(); token !== undefined && !stop(token); token = this.peek()) {
            const base = this.ratio() ?? this.atom();
            if (base)
                out.push(this.scripts(base));
        }
        return out;
    }
    /** 写成一行的分数：`3/2` →「2 分之 3」。前后还连着别的（`x^3/2`、`1/2x`、`1/2/3`），说不准分母到哪，照旧念「除以」。 */
    ratio() {
        const [before, top, slash, bottom, after] = [-1, 0, 1, 2, 3].map((i) => this.tokens[this.#at + i]);
        if (!this.zh || slash !== '/' || !/^\d+$/.test(top) || !/^\d+$/.test(bottom ?? '') || /^(\/|÷|\\div)$/.test(before ?? ''))
            return undefined;
        const ends = after === undefined || /^([)\]},，;&=]|\\\\)$/.test(after) || after in SIGNS || after in RELATIONS || (after in OPERATORS && !/^(\/|÷|\\div)$/.test(after)) || (isSkipped(after) && after !== '{');
        if (!ends)
            return undefined;
        this.#at += 3;
        return { kind: 'ratio', say: `${bottom} 分之 ${top}`, items: [{ kind: 'num', say: top }, { kind: 'op', say: '除以' }, { kind: 'num', say: bottom }] };
    }
    /** `{…}` 里的，或者单独一个记号。 */
    group() {
        if (this.peek() !== '{') {
            const one = this.atom();
            return one ? [one] : [];
        }
        this.#at += 1;
        const items = this.list((token) => token === '}');
        this.#at += 1;
        return items;
    }
    atom() {
        const token = this.peek();
        if (token === undefined)
            return undefined;
        if (token === '{')
            return { kind: 'text', ...this.wrap(this.group()) };
        this.#at += 1;
        const words = /^\\(?:text|textbf|textrm|mathrm|operatorname)\*?\s*\{([^{}]*)\}$/.exec(token);
        if (words)
            return { kind: 'text', say: (this.zh && UNITS[words[1].trim()]) || words[1].replace(/[_^]/g, ' ').trim() };
        // Δt 是一个东西，不是 Δ 乘 t
        if (token === '\\Delta' || token === '\\partial') {
            const of = /^[a-zA-Z]$/.test(this.peek() ?? '') ? this.tokens[this.#at] : undefined;
            if (of)
                this.#at += 1;
            return { kind: 'var', say: `${this.say(NAMES[token])}${of ? ` ${of}` : ''}` };
        }
        if (/^\d/.test(token))
            return { kind: 'num', say: token };
        if (token === '−')
            return { kind: 'sign', say: '-' };
        if (token in SIGNS)
            return { kind: 'sign', say: token };
        // `\not=`、`\not\subset`：少念一个「不」，意思就反了
        if (token === '\\not' && (this.peek() ?? '') in RELATIONS) {
            const [zh, en] = RELATIONS[this.tokens[this.#at++]];
            return { kind: 'rel', say: this.zh ? `不${zh}` : en === 'equals' ? 'is not equal to' : en.startsWith('is ') ? en.replace('is ', 'is not ') : `not ${en}` };
        }
        if (token in RELATIONS)
            return { kind: 'rel', say: this.say(RELATIONS[token]) };
        if (token in OPERATORS)
            return { kind: 'op', say: this.say(OPERATORS[token]) };
        if (token in NAMES)
            return { kind: 'var', say: this.say(NAMES[token]) };
        if (token in FUNCTIONS)
            return { kind: 'func', say: FUNCTIONS[token] };
        if (token === ',' || token === '，' || token === ';')
            return { kind: 'comma', say: this.zh ? '，' : ',' };
        if (DOTS.has(token))
            return { kind: 'dots', say: this.zh ? '一直到' : 'and so on to' };
        if (BIG.has(token))
            return this.big(token);
        if (GREEK.test(token))
            return { kind: 'var', say: token.slice(1) };
        if (WRAPPERS.test(token))
            return { kind: 'var', ...this.wrap(this.group()) };
        if (token in CAPS)
            return this.capped(this.say(CAPS[token]));
        if (/^\\[dtc]?frac$/.test(token))
            return this.fraction();
        if (token === '\\sqrt')
            return this.root();
        if (token === '\\begin')
            return this.table();
        if ((token === '\\left' || token === '\\right') && this.peek() === '.') {
            this.#at += 1;
            return undefined;
        }
        if (token in OPENERS)
            return this.enclosed(token);
        if (isSkipped(token) || token.startsWith('\\') || token === '$')
            return undefined;
        if (token === '!')
            return { kind: 'text', say: this.zh ? '的阶乘' : 'factorial' };
        return { kind: /[a-zA-Z]/.test(token) ? 'var' : 'text', say: token };
    }
    wrap(items) { return { say: this.compose(items), items }; }
    /** `\\bar X` →「X 拔」。盖着一整个式子的，说一声「整体」；盖着几个字母的多半是线段 AB、三位数 abc，不念。 */
    capped(cap) {
        const items = this.group();
        const { say } = this.wrap(items);
        const whole = mixed(items) || / 的/.test(say);
        if (say === '' || (items.length > 1 && !whole))
            return { kind: 'var', say, items };
        return { kind: 'var', say: !whole ? `${say} ${cap}` : this.zh ? `${say}，整体${cap}，` : `${say}, all under a ${cap},` };
    }
    enclosed(open) {
        const close = OPENERS[open];
        const from = this.#at;
        const items = this.list((token) => token === close);
        // 没有另一半，就当它不在，后面照常念
        if (this.peek() === undefined) {
            this.#at = from;
            return { kind: 'text', say: '' };
        }
        this.#at += 1;
        const inner = this.compose(items);
        if (open === '|' || open === '\\lvert')
            return { kind: 'text', say: this.zh ? `${inner} 的绝对值` : `the absolute value of ${inner}` };
        if (open === '\\|' || open === '\\lVert')
            return { kind: 'text', say: this.zh ? `${inner} 的长度` : `the length of ${inner}` };
        return { kind: open === '[' ? 'square' : 'group', say: inner, items };
    }
    fraction() {
        const [top, bottom] = [this.group(), this.group()];
        const [n, d] = [this.compose(top), this.compose(bottom)];
        if (/^(d|partial|偏) /.test(n) && /^(d|partial|偏) /.test(d))
            return { kind: 'text', say: this.zh ? `${n} 比 ${d}` : `${n} by ${d}` };
        if (this.zh && simple(top) && simple(bottom) && /^\S+$/.test(d))
            return { kind: 'text', say: `${d} 分之 ${n}` };
        if (![top, bottom].some((part) => mixed(part) || part.some((one) => mixed(one.items ?? []))))
            return { kind: 'text', say: this.zh ? `${n} 除以 ${d}` : `${n} over ${d}` };
        return { kind: 'text', say: this.zh ? `分子是 ${n}，分母是 ${d}，` : `${n}, all over ${d},` };
    }
    root() {
        let order = '';
        if (this.peek() === '[') {
            this.#at += 1;
            order = this.compose(this.list((token) => token === ']'));
            this.#at += 1;
        }
        const items = this.group();
        const inner = this.compose(items);
        if (order !== '' && order !== '2')
            return { kind: 'text', say: this.zh ? `${inner} 的 ${order} 次方根` : `the ${order === '3' ? 'cube' : `${order}th`} root of ${inner}` };
        return { kind: 'text', say: this.zh ? `根号${simple(items) ? '' : '下'} ${inner}` : `the square root of ${inner}` };
    }
    big(token) {
        let [from, to] = [[], []];
        while (/^([_^]|\\(no)?limits)$/.test(this.peek() ?? '')) {
            const mark = this.peek();
            this.#at += 1;
            if (mark === '_')
                from = this.group();
            else if (mark === '^')
                to = this.group();
        }
        const [low, high] = [this.compose(from), this.compose(to)];
        if (token === '\\lim') {
            const near = low.replace(this.zh ? / 到 / : / to /, this.zh ? ' 趋近于 ' : ' approaches ');
            return { kind: 'big', say: this.zh ? near ? `当 ${near} 时，` : '' : `the limit${near ? ` as ${near}` : ''} of` };
        }
        if (token === '\\sum' || token === '\\prod') {
            const range = this.zh ? low.replace(' 等于 ', ' 从 ') : low;
            const name = token === '\\sum' ? (this.zh ? '求和' : 'the sum') : (this.zh ? '连乘' : 'the product');
            return { kind: 'big', say: this.zh ? `${name}${low ? `，${range}${high ? ` 到 ${high}` : ''}，` : ''}` : `${name}${low ? ` from ${range}${high ? ` to ${high}` : ''}` : ''} of` };
        }
        return { kind: 'big', say: this.zh ? low ? `从 ${low} 到 ${high} 积分，` : '积分' : `the integral${low ? ` from ${low} to ${high}` : ''} of` };
    }
    /** 矩阵和竖着写的向量。 */
    table() {
        const name = this.environment();
        if (name === 'array' && this.peek() === '{')
            this.group();
        const rows = [[]];
        for (let token = this.peek(); token !== undefined && token !== '\\end'; token = this.peek()) {
            if (token === '&')
                this.#at += 1;
            else if (token === '\\\\') {
                this.#at += 1;
                rows.push([]);
            }
            else {
                const cell = this.compose(this.list((next) => next === '&' || next === '\\\\' || next === '\\end'));
                if (cell)
                    rows.at(-1).push(cell);
            }
        }
        this.#at += 1;
        this.environment();
        const filled = rows.filter((row) => row.length > 0);
        if (/matrix|array/.test(name) && filled.every((row) => row.length === 1))
            return { kind: 'text', say: filled.map(([cell]) => cell).join(this.zh ? '，' : ', ') };
        if (!/matrix|array/.test(name))
            return { kind: 'text', say: filled.map((row) => row.join(' ')).join(this.zh ? '；' : '; ') };
        return { kind: 'text', say: filled.map((row, i) => (this.zh ? `第 ${i + 1} 行 ${row.join('、')}` : `row ${i + 1}: ${row.join(', ')}`)).join(this.zh ? '，' : '; ') };
    }
    environment() {
        if (this.peek() !== '{')
            return '';
        let name = '';
        for (this.#at += 1; this.peek() !== undefined && this.peek() !== '}'; this.#at += 1)
            name += this.peek();
        this.#at += 1;
        return name;
    }
    scripts(base) {
        let [low, high] = ['', undefined];
        let primes = 0;
        for (let mark = this.peek(); mark === '^' || mark === '_' || mark === "'" || mark === '²' || mark === '³' || mark === '°'; mark = this.peek()) {
            this.#at += 1;
            if (mark === "'")
                primes += 1;
            else if (mark === '_')
                low = this.compose(this.group());
            else if (mark === '^' && /^(\\prime|\\circ|\\top|T|\*)$/.test(this.peek() === '{' ? this.tokens[this.#at + 1] ?? '' : this.peek() ?? '')) {
                const sign = this.peek() === '{' ? this.tokens[this.#at + 1] : this.peek();
                this.group();
                high = sign;
            }
            else
                high = mark === '^' ? this.compose(this.group()) : { '²': '2', '³': '3', '°': '\\circ' }[mark];
        }
        if (!low && high === undefined && primes === 0)
            return base;
        let { say } = base;
        if (low)
            say = base.kind === 'func' ? (this.zh ? `${say} 以 ${low} 为底` : `${say} base ${low}`) : `${say}${this.zh || /^\d/.test(low) ? ' ' : ' sub '}${low}`;
        if (primes > 0)
            say += Array(primes).fill(this.zh ? ' 撇' : ' prime').join('');
        if (high !== undefined)
            say = this.power(base, say, high);
        return { ...base, kind: base.kind === 'func' ? 'func' : 'text', say, items: [{ kind: 'text', say }] };
    }
    power(base, say, high) {
        if (high === '\\circ')
            return this.zh ? `${say} 度` : `${say} degrees`;
        if (high === '\\prime')
            return this.zh ? `${say} 撇` : `${say} prime`;
        if (high === 'T' || high === '\\top')
            return this.zh ? `${say} 的转置` : `${say} transpose`;
        if (high === '*')
            return this.zh ? `${say} 星` : `${say} star`;
        if (/^(\d+ )?(正|负|positive|negative)$/.test(high))
            return `${say} ${high}`;
        if (base.kind === 'func')
            return high === '负 1' || high === 'negative 1' ? `arc ${say}` : this.zh ? `${say} 的 ${high} 次方`.replace(' 的 2 次方', ' 平方') : `${say} ${high === '2' ? 'squared' : `to the power of ${high}`}`;
        if (say === '米每秒' && high === '2')
            return '米每二次方秒';
        const whole = base.kind === 'group' && !simple(base.items ?? []);
        if (this.zh)
            return `${say}${whole ? '，整体' : ' '}的${{ 2: '平方', 3: '立方' }[high] ?? ` ${high} 次方`}${whole ? '，' : ''}`;
        return `${say}${whole ? ', all' : ''} ${{ 2: 'squared', 3: 'cubed' }[high] ?? `to the power of ${high}`}${whole ? ',' : ''}`;
    }
    /** 一串连起来念。减号在最前面、或者跟在别的运算后面，念「负」。 */
    compose(items) {
        let out = '';
        let operand = false;
        /** 中文先说条件，后说「的极限」，所以要等到等号前面才补上。 */
        let limit = false;
        const settle = () => { if (limit)
            out += '的极限 '; limit = false; };
        items.forEach((item, i) => {
            const { kind, items: inside = [] } = item;
            const before = items[i - 1];
            if (kind === 'comma') {
                settle();
                out = out.trimEnd() + `${item.say} `;
                operand = false;
                return;
            }
            if (kind === 'rel')
                settle();
            let { say } = item;
            const pair = inside.filter((one) => one.kind === 'comma').length === 1;
            if (kind === 'sign')
                say = this.say(SIGNS[say][operand && i < items.length - 1 ? 'two' : 'one']);
            else if (pair && before?.kind === 'rel' && /^(不?属于|(not )?in)$/.test(before.say))
                say = this.zh ? `${say.replace('，', ' 到 ')} 的区间` : `the interval from ${say.replace(', ', ' to ')}`;
            else if (kind === 'square' && operand)
                say = this.zh ? `${mixed(inside) ? '，' : ''}${say}${mixed(inside) && i < items.length - 1 ? '，' : ''}` : `of ${say}`;
            else if (kind === 'group' && mixed(inside))
                say = this.zh ? `${i > 0 ? '，' : ''}${times(before) ? '乘 ' : ''}${say}${i < items.length - 1 ? '，' : ''}` : `${callable(before) ? 'of ' : 'the quantity '}${say}${i < items.length - 1 ? ',' : ''}`;
            else if (kind === 'group' && !this.zh && callable(before))
                say = `of ${say}`;
            else if (kind === 'num' && this.zh && items[i + 1]?.kind !== 'rel' && /^[a-zA-Z](?![a-zA-Z])/.test(items[i + 1]?.say ?? '') && (items[i + 1].kind === 'var' || items[i + 1].items))
                say = inChinese(say);
            else if (kind === 'dots' && items[i + 1] === undefined)
                say = this.zh ? '等等' : 'and so on';
            if (kind === 'big' && this.zh && say.endsWith('时，'))
                limit = true;
            out += `${say} `;
            operand = kind !== 'sign' && kind !== 'op' && kind !== 'rel' && kind !== 'big' && kind !== 'dots';
        });
        settle();
        return tidy(out);
    }
}
/** 里面有加减、等号这些，单念会和外面混在一起。 */
const mixed = (items) => items.some(({ kind }, i) => kind === 'op' || kind === 'ratio' || kind === 'rel' || kind === 'big' || (kind === 'sign' && i > 0 && items[i - 1].kind !== 'comma'));
/** 单独一个数、一个字母（可以带负号）。 */
const simple = (items) => (items[0]?.kind === 'sign' ? items.length === 2 : items.length <= 1) && !items.some((one) => mixed(one.items ?? []));
/** `f(x)`、`f'(x)`：括号里的是自变量。 */
const callable = (item) => item?.kind === 'var' || / prime$/.test(item?.say ?? '');
/** `2(x + 1)`：中间省掉的是乘号。字母后面的说不准，可能是函数。 */
const times = (item) => item?.kind === 'num' || item?.kind === 'group';
/** 「2t」念「二 t」。写成 2 t，配音会当成两吨。 */
function inChinese(value) {
    const [whole = '', part] = value.split('.');
    if (whole.length > 2)
        return value;
    const one = (ch) => '零一二三四五六七八九'[Number(ch)];
    const [tens, ones] = whole.length === 2 ? [whole[0], whole[1]] : ['', whole];
    const head = tens ? `${tens === '1' ? '' : one(tens)}十${ones === '0' ? '' : one(ones)}` : one(ones);
    return part === undefined ? head : `${head}点${Array.from(part, one).join('')}`;
}
const tidy = (text) => text.replace(/\s+/g, ' ').replace(/\s*([，；、。？！])\s*/g, '$1').replace(/ (?=[,;:])/g, '')
    .replace(/，+(?=[，；。？！])/g, '').replace(/,(?=,)/g, '').replace(/(\d) %/g, '$1%').replace(/([\u3400-\u9fff]) (?=[\u3400-\u9fff])/g, '$1').trim();
/** 一条公式念出来是什么。`tex` 不带 $。 */
export function readTex(tex, zh) {
    const written = tex.replace(CAPPED, (one) => { const [letter, cap] = one.normalize('NFD'); return `${DRAWN[cap]}{${letter}}`; });
    const reader = new Reader(written.match(TOKEN) ?? [], zh ? 0 : 1);
    return reader.compose(reader.list(() => false)).replace(/[，,；;]$/, '');
}
//# sourceMappingURL=aloud.js.map