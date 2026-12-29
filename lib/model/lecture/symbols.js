/**
 * 把话里用汉字说的式子换成记号：「u 等于二逗号一」→「$u = (2, 1)$」。只管字幕怎么写，配音照念原来的话。
 *
 * 以前的课，导师说的式子都是汉字；现在的导师偶尔也会忘。这里宁可漏掉，不可换错：
 * 「t 加 delta t 的平方」听起来有两种写法，就原样留着。
 */
const DIGITS = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const TENS = { 十: 10, 百: 100, 千: 1000 };
const CN = '零〇一二两三四五六七八九十百千';
/** 「二十五」「三点四四」→ 25、3.44。不成数的（「二三十」）不认。 */
export function numberOf(words) {
    const [whole = '', part] = words.split('点');
    if (part !== undefined && !/^[零〇一二三四五六七八九]+$/.test(part))
        return undefined;
    let [sum, now, last] = [0, 0, Infinity];
    let fresh = true;
    for (const ch of whole) {
        const [digit, ten] = [DIGITS[ch], TENS[ch]];
        if (digit !== undefined) {
            if (!fresh && now !== 0)
                return undefined;
            now = digit;
            fresh = false;
        }
        else if (ten !== undefined && ten < last) {
            if (now === 0 && !(ten === 10 && sum === 0 && fresh))
                return undefined;
            sum += (now || 1) * ten;
            last = ten;
            now = 0;
            fresh = true;
        }
        else
            return undefined;
    }
    if (whole === '')
        return undefined;
    return `${sum + now}${part === undefined ? '' : `.${[...part].map((ch) => DIGITS[ch]).join('')}`}`;
}
const NUMBER = new RegExp(`\\d+(?:\\.\\d+)?|[${CN}]+(?:点[零〇一二三四五六七八九]+)?`, 'y');
const VARIABLE = /[dD]elta\s+([a-z])(?![a-zA-Z])|(alpha|beta|gamma|theta|lambda|omega|sigma|phi|mu)(?![a-zA-Z])|([a-zA-Z]'{0,2})(?:_?(\d))?(?:\s*\(([a-z0-9])\)|(?:\s*方括号\s*|\[)(\d+|[a-z](?![a-zA-Z]))\]?)?(?![a-zA-Z\d_])/y;
/** 字母不是式子里的字母：`60 km/h`、`I have a cat`、`x-ray`、`v2.0`、`for i in`。 */
const IN_WORDS = /(?:[a-zA-Z\d_'’/.Δ]|[a-zA-Z\d]-|[a-zA-Z]{2,}\s+|['’][a-zA-Z]\s+|\d\s+|\bI\s+)$/;
const WORDS_AFTER = /^(?:\s*\/|[-'’.]\s?[a-zA-Z]|\.\d|\s+[a-zA-Z]{2,}(?<!\s(?:delta|Delta|alpha|beta|gamma|theta|lambda|omega|sigma|phi|mu)))/;
/** 直接写在数字后面，还像系数的字母。`5s`、`3D`、`4K` 不算。 */
const AFTER_DIGIT = /^(?:[abcnrtuvwxyz]|delta|alpha|beta|theta|lambda|mu|phi|sigma|omega|gamma)/i;
/** 「beta 版」「alpha 通道」说的不是那个字母。 */
const NAMED = /^\s*(?:版|测试|通道|阶段|用户)/;
const POWER = new RegExp(`\\s*(的\\s*)?(?:(平方|立方)(?!根|差|和(?!\\s*[a-zA-Z0-9]))|((?:负\\s*)?(?:\\d+|[a-z]|[${CN}]+))\\s*次方(?!根))|\\^(-?\\d+|[a-z])|([²³])`, 'y');
const AREA = /^\s*(千|厘|分|毫|微)?米|^\s*(公里|英尺|英里|码)/;
const OPERATORS = [
    [/不等于|≠/y, '\\neq', 'rel'], [/约等于|≈/y, '\\approx', 'rel'], [/大于(?:或)?等于|≥|>=/y, '\\ge', 'rel'], [/小于(?:或)?等于|≤|<=/y, '\\le', 'rel'],
    [/等于|=/y, '=', 'rel'], [/大于|>/y, '>', 'rel'], [/小于|</y, '<', 'rel'],
    [/加上?|\+/y, '+', 'add'], [/减去?|−|-(?=\s*[\d(a-z])/y, '-', 'add'], [/乘以?|×/y, '\\times', 'times'], [/除以|÷/y, '\\div', 'over'],
];
/** 汉字数字后面跟着这些，才是在说一个数；「一段」「三角形」不是。 */
const AFTER_NUMBER = /^(\s*$|\s*[，。！？；、：,.!?;:)）」”~]|\s*(等于|约等于|不等于|大于|小于|加|减|乘|除以|逗号|分之|的|时|处|到|就|这|出发|再|也|都|米|秒|度|厘米|千克|安|伏|欧))/;
const AFTER_SIGNED = /^\s*(份|倍|格|个单位|呢|吗|吧|啊|了)/;
/** 「第二」「每一」不是在说一个数；「二十五」也不能从中间认起。 */
const NOT_BEFORE = new RegExp(`[第每几同唯统数点${CN}]$`);
/** 前面是这些，后面的汉字数字就是一个数。 */
const BEFORE_NUMBER = /(等于|乘以?|除以|加上?|减去?|再加|再减)\s*$/;
const BEFORE_DECIMAL = /(是|为|约|大约|大概|接近|比如|变成|到|等于|乘以?|除以|加上?|减去?)\s*$/;
/** 「四十二」「一百个」：两个字以上的数，后面跟着量词或者停顿，换成数字。「二十世纪」「九十年代」不换。 */
const LONG_NUMBER = new RegExp(`^[${CN}]*[一二三四五六七八九十][十百千][${CN}]*$|^十[一二三四五六七八九]$`);
const AFTER_LONG = /^\s*([，。！？；：、）」]|$|了|个|度|米|秒|块|元|次|倍|天|只|条|张|名|人|页|题|分(?!之|别|明|外)|年(?!代|级)|岁|克|千克|公里|厘米|是|的|和|就|也|都|比|到|走|送|放|存)/;
/** 「从负二走到四」：两头一起换，不留半条。 */
const RANGE = new RegExp(`从\\s*((?:负\\s*)?)([${CN}]+(?:点[零〇一二三四五六七八九]+)?|\\d+(?:\\.\\d+)?)(\\s*(?:一直)?(?:走|变|降|升|加|减|增加|减少|数)?到\\s*)((?:负\\s*)?)([${CN}]+(?:点[零〇一二三四五六七八九]+)?|\\d+(?:\\.\\d+)?)(?=\\s*(?:[，。！？；：、]|$|的|时|这|之间|，))`, 'g');
/** 「给 u 乘二」是在说一个动作，不写成式子。 */
const DOING = /[给把让将用对拿]\s*$/;
const match = (re, text, at) => { re.lastIndex = at; return re.exec(text); };
function numberAt(text, at) {
    const found = match(NUMBER, text, at);
    if (!found)
        return undefined;
    const cn = !/^\d/.test(found[0]);
    const value = cn ? numberOf(found[0]) : found[0];
    return value === undefined ? undefined : { value, end: at + found[0].length, cn };
}
const signAt = (text, at) => {
    const found = /^(负|正|[-−])\s*/.exec(text.slice(at, at + 3));
    return found ? { sign: found[1] === '正' ? '+' : '-', at: at + found[0].length } : { sign: '', at };
};
/** 从 `at` 开始的一项：数、字母、坐标、分数、根号，带不带系数和乘方。`unsure`：是一项，但写法不止一种。 */
function termAt(text, at) {
    const before = text.slice(0, at);
    if (/[a-zA-Z\d]$/.test(before))
        return undefined;
    // (1, 0)
    const written = /^\(\s*-?\d+(?:\.\d+)?(?:\s*[,，]\s*-?\d+(?:\.\d+)?)+\s*\)/.exec(text.slice(at));
    if (written)
        return { tex: written[0].replace(/\s*[,，]\s*/g, ', '), end: at + written[0].length, bare: false, alone: true, minus: false, power: false };
    const first = signAt(text, at);
    const { sign } = first;
    let end = first.at;
    // 「真正一步步」「反正一样」「正负」
    if (sign === '+' && /[真反改公端修纠校立方]$/.test(before))
        return undefined;
    if (sign === '-' && before.endsWith('正'))
        return undefined;
    const root = /^根号\s*/.exec(text.slice(end));
    if (root) {
        // 「根号下 x 加 1」：根号盖到哪，听不出来
        const inner = termAt(text, end + root[0].length);
        if (inner === undefined || inner === 'unsure' || inner.minus || inner.power)
            return 'unsure';
        return { tex: `${sign === '-' ? '-' : ''}\\sqrt{${inner.tex}}`, end: inner.end, bare: false, alone: true, minus: sign === '-', power: false };
    }
    const percent = /^百分之\s*/.exec(text.slice(end));
    const share = percent ? numberAt(text, end + percent[0].length) : undefined;
    if (share)
        return { tex: `${sign === '-' ? '-' : ''}${share.value}\\%`, end: share.end, bare: false, alone: true, minus: sign === '-', power: false };
    const number = numberAt(text, end);
    if (number?.cn && NOT_BEFORE.test(text.slice(0, end)))
        return undefined;
    if (number) {
        end = number.end;
        const over = /^\s*分之\s*/.exec(text.slice(end));
        const top = over ? numberAt(text, end + over[0].length) : undefined;
        if (over) {
            if (!top)
                return undefined;
            return { tex: `${sign === '-' ? '-' : ''}${top.value}/${number.value}`, end: top.end, bare: false, alone: true, minus: sign === '-', power: false };
        }
        const spots = [`${sign === '-' ? '-' : ''}${number.value}`];
        for (let comma = /^\s*逗号\s*/.exec(text.slice(end)); comma; comma = /^\s*逗号\s*/.exec(text.slice(end))) {
            const next = signAt(text, end + comma[0].length);
            const value = numberAt(text, next.at);
            if (!value)
                break;
            spots.push(`${next.sign === '-' ? '-' : ''}${value.value}`);
            end = value.end;
        }
        if (spots.length > 1)
            return { tex: `(${spots.join(', ')})`, end, bare: false, alone: true, minus: false, power: false };
    }
    const over = number && !number.cn ? /^\s*\/\s*(\d+)(?![\d/]|\.\d|\s*\/)/.exec(text.slice(end)) : null;
    if (number && over && /^\d+$/.test(number.value)) {
        end += over[0].length;
        // 「3/2 x」「3/2 的平方」：分母到哪、平方管到哪，看不出来
        if (/^\s*[a-zA-Z(]/.test(text.slice(end)) || powerAt(text, end))
            return 'unsure';
        return { tex: `${sign}${number.value}/${over[1]}`, end, bare: false, alone: /[负正]/.test(text.slice(at, first.at)), minus: sign === '-', power: false };
    }
    if (sign === '+' && (!number || /^\s*[角边面棱方多]/.test(text.slice(end))))
        return undefined;
    // 系数和字母：「二 u」「负二倍的 u」「3x」
    const gap = number ? /^(\s*倍\s*的?)?\s*/.exec(text.slice(end))[0] : '';
    const letter = match(VARIABLE, text, end + gap.length);
    const unit = number && !number.cn && gap !== '' && !gap.includes('倍');
    const typed = number && !number.cn && gap === '';
    const worded = letter && (WORDS_AFTER.test(text.slice(end + gap.length + letter[0].length)) || (!number && IN_WORDS.test(text.slice(0, end)))
        || (typed && !AFTER_DIGIT.test(letter[0])) || (typed && /^[A-Z]/.test(letter[0])));
    // 「任一 x」：一不是系数
    if (letter && !worded && number?.cn && number.value === '1' && gap !== '倍' && !/倍/.test(gap))
        return undefined;
    if (letter && !unit && !worded) {
        end += gap.length + letter[0].length;
        const [, delta, greek, plain, index, call, place] = letter;
        if (greek && !number && !sign && NAMED.test(text.slice(end)))
            return undefined;
        const base = delta ? `\\Delta ${delta}` : greek ? `\\${greek}` : `${plain}${index ? `_${index}` : ''}${call ? `(${call})` : ''}${place ? `[${place}]` : ''}`;
        const times = number && number.value !== '1' ? number.value : '';
        const power = powerAt(text, end);
        // 「3x 的平方」「负 x 的平方」「a 和 b 的平方」：平方管到哪，听不出来
        if (power && (times || sign === '-' || /[a-zA-Z\d]\s*[和与跟、]\s*$/.test(text.slice(0, at))))
            return 'unsure';
        return { tex: `${sign === '-' ? '-' : ''}${times}${base}${power?.tex ?? ''}`, end: power?.end ?? end, bare: false, alone: Boolean(delta || greek || call || place || power || number || sign) || /[a-z]/.test(plain ?? ''), minus: sign === '-', power: Boolean(power) };
    }
    if (!number)
        return undefined;
    // 「300 cm」是带单位的量
    if (!number.cn && /^\s*[a-zA-Z]/.test(text.slice(end)) && !/^\s*[a-z](?![a-zA-Z])/.test(text.slice(end)))
        return undefined;
    const power = powerAt(text, end);
    if (power)
        return sign ? 'unsure' : { tex: `${number.value}${power.tex}`, end: power.end, bare: false, alone: true, minus: false, power: true };
    // 「负一定」「正一步」不是在说一个数
    if (sign && number.cn && !AFTER_NUMBER.test(text.slice(end)) && !AFTER_SIGNED.test(text.slice(end)))
        return undefined;
    const bare = number.cn && sign === '';
    if (bare && !AFTER_NUMBER.test(text.slice(end)) && !long(text.slice(at, end), text.slice(end)))
        return undefined;
    return { tex: `${sign}${number.value}`, end, bare, alone: /[负正]/.test(text.slice(at, first.at)), minus: sign === '-', power: false };
}
function powerAt(text, at) {
    const found = match(POWER, text, at);
    if (!found)
        return undefined;
    const [all, of, square, count, caret, small] = found;
    const end = at + all.length;
    // 「3 平方米」是面积；「t 的平方米」是 t² 米
    if (square && !of && AREA.test(text.slice(end)))
        return undefined;
    const times = count?.replace(/^负\s*/, '');
    const plain = times && (/^[\da-z]+$/.test(times) ? times : numberOf(times));
    const value = square ? { 平方: '2', 立方: '3' }[square] : count ? plain && (count === times ? plain : `-${plain}`) : caret ?? { '²': '2', '³': '3' }[small ?? ''];
    return value === undefined ? undefined : { tex: `^{${value}}`, end };
}
function operatorAt(text, at) {
    for (const [re, tex, kind] of OPERATORS) {
        const found = match(re, text, at);
        if (found)
            return { tex, kind, end: at + found[0].length };
    }
    return undefined;
}
const skipSpace = (text, at) => at + /^\s*/.exec(text.slice(at))[0].length;
/** 等号的一边，写成记号以后还是不是原来那个意思。先加减后乘除、平方跟在加号后面的，都听不准。 */
function sure(terms, ops) {
    if (ops.some(({ kind }) => kind === 'over') && (ops.length > 1 || terms.some(({ tex }) => /\d\/\d/.test(tex))))
        return false;
    const adds = ops.findIndex(({ kind }) => kind === 'add');
    if (adds >= 0 && ops.slice(adds).some(({ kind }) => kind === 'times'))
        return false;
    // 「二分之一乘 x 的平方」：前面都是数，平方只能是 x 的
    const numbers = (count) => terms.slice(0, count).every(({ tex }) => !/[a-zA-Z]/.test(tex)) && ops.slice(0, count).every(({ kind }) => kind === 'times');
    return terms.every(({ power }, i) => !power || i === 0 || terms[0].power || numbers(i));
}
/** 换一段不带 $ 的中文。 */
function swap(text) {
    let out = '';
    const put = (tex, end) => {
        if (/[\u3400-\u9fff]$/.test(out))
            out += ' ';
        out += `$${tex}$`;
        if (/[\u3400-\u9fff]/.test(text[end] ?? ''))
            out += ' ';
    };
    for (let at = 0; at < text.length;) {
        const term = termAt(text, at);
        if (term === undefined) {
            out += text[at];
            at += 1;
            continue;
        }
        const [terms, ops] = [[], []];
        let [end, clear] = [at, term !== 'unsure'];
        if (term !== 'unsure') {
            terms.push(term);
            ({ end } = term);
        }
        const doing = DOING.test(text.slice(0, at));
        while (clear) {
            const op = operatorAt(text, skipSpace(text, end));
            const next = op && termAt(text, skipSpace(text, op.end));
            if (!op || next === undefined)
                break;
            if (next === 'unsure') {
                clear = false;
                break;
            }
            ops.push(op);
            terms.push(next);
            end = next.end;
        }
        if (!clear) {
            // 整句跳过：到下一个标点为止都不动，免得换了半条
            const stop = /[，。！？；：]|$/.exec(text.slice(at)).index;
            out += text.slice(at, at + stop) || text[at];
            at += Math.max(1, stop);
            continue;
        }
        const equation = ops.some(({ kind }) => kind === 'rel');
        if (ops.length > 0 && (equation || !doing) && sides(terms, ops)) {
            put(terms.map(({ tex, minus }, i) => {
                const op = ops[i - 1];
                const letters = /[a-zA-Z]/.test(tex) || /[a-zA-Z]/.test(terms[i - 1]?.tex ?? '');
                return op ? ` ${op.kind === 'over' && letters ? '/' : op.tex} ${minus && op.kind !== 'rel' ? `(${tex})` : tex}` : tex;
            }).join(''), end);
            at = end;
            continue;
        }
        if (ops.length > 0 && !doing) {
            out += text.slice(at, end);
            at = end;
            continue;
        }
        // 单独一项
        if (term === 'unsure') {
            at = end;
            continue;
        }
        const before = text.slice(0, at);
        if (term.alone)
            put(term.tex, term.end);
        else if (term.bare && (BEFORE_NUMBER.test(before) || long(text.slice(at, term.end), text.slice(term.end)) || (term.tex.includes('.') && BEFORE_DECIMAL.test(before) && !/^\s*[分刻半钟多点]/.test(text.slice(term.end)))))
            out += `${/[\u3400-\u9fff]$/.test(out) ? ' ' : ''}${term.tex}${/[\u3400-\u9fff]/.test(text[term.end] ?? '') ? ' ' : ''}`;
        else
            out += text.slice(at, term.end);
        at = term.end;
    }
    return out;
}
const long = (words, after) => LONG_NUMBER.test(words) && AFTER_LONG.test(after);
function sides(terms, ops) {
    let from = 0;
    for (let i = 0; i <= ops.length; i += 1) {
        if (i < ops.length && ops[i].kind !== 'rel')
            continue;
        if (!sure(terms.slice(from, i + 1), ops.slice(from, i)))
            return false;
        from = i + 1;
    }
    return true;
}
/** 已经写成 $…$ 的不动。 */
export function withSymbols(text) {
    return text.replace(RANGE, (all, minusA, a, to, minusB, b, at) => {
        const [low, high] = [[minusA, a], [minusB, b]].map(([minus, one]) => { const value = /^\d/.test(one) ? one : numberOf(one); return minus && value ? `$-${value}$` : value; });
        return low === undefined || high === undefined ? all : `从 ${low} ${to.trim()} ${high}${/[\u3400-\u9fff]/.test(text[at + all.length] ?? '') ? ' ' : ''}`;
    }).split(/(\$[^$]+\$)/).map((piece, i) => (i % 2 === 1 ? piece : swap(piece))).join('');
}
//# sourceMappingURL=symbols.js.map