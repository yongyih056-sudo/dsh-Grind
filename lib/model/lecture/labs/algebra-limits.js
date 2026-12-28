import { lab, ctl, pick, stop, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
export function powerText(x, n) {
    if (!x || x === 1)
        return String(x);
    const log = n * Math.log10(x), k = Math.floor(log);
    return k < -4 ? (10 ** (log - k)).toPrecision(4) + 'e' + k : String(Number((x ** n).toPrecision(5)));
}
// 只在幂与容差接近舍入误差时按输入小数复核。不能把相邻的真小数一起当成相等。
function powerOrder(b, n, eps, bound) {
    const diff = bound - eps;
    if (n === 1 || Math.abs(diff) > 4 * n * Number.EPSILON)
        return diff;
    function decimal(x) {
        const [v, e = '0'] = String(x).split('e');
        return { value: BigInt(v.replace('.', '')), places: (v.split('.')[1]?.length ?? 0) - Number(e) };
    }
    const base = decimal(b), target = decimal(eps);
    // n 可到一百万。按需增加小数位，避免直接展开 b 的百万次幂。
    for (let places = Math.max(32, base.places, target.places);; places *= 2) {
        const unit = 10n ** BigInt(places), goal = target.value * 10n ** BigInt(places - target.places);
        let x = base.value * 10n ** BigInt(places - base.places), y = unit;
        for (let k = n; k > 0; k >>= 1) {
            if (k & 1)
                y = y * x / unit;
            x = x * x / unit;
        }
        // 所有因子均在 [0,1]，向下取整的总误差不超过 n−1 个末位单位。
        if (places >= n * base.places || y > goal || y + BigInt(n - 1) < goal)
            return Number(y - goal);
    }
}
export function limitTest(p, t) {
    const n = 1 + Math.floor((p.n - 1) * t / 6 + 1e-10), x = p.x, b = p.upper, target = p.eps;
    const witness = b === 1 ? Math.exp(Math.log((1 + target) / 2) / n) : b;
    const power = b ** n, order = powerOrder(b, n, target, power);
    const bound = order === 0 ? target : power;
    const error = x === 1 ? 0 : x === b ? bound : x ** n;
    return { n, x, b, witness, error, bound, value: b === 1 ? (1 + target) / 2 : bound, pass: order < 0, equal: order === 0 };
}
// 闭区间上的 Darboux 上和。第 k 轮删掉的缝含 3^(n-k) 个格子。
// 缝两端仍属于康托集，故首尾两格上确界仍为 1。缝只有一格时只计一次。
export function cantor(n) {
    let intervals = [0], touch = 2 ** n;
    for (let j = 1; j <= n; j++) {
        intervals = intervals.flatMap(i => [i * 3, i * 3 + 2]);
        touch += 2 ** (j - 1) * Math.min(2, 3 ** (n - j));
    }
    const cells = 3 ** n;
    return { intervals, touch, cells, length: intervals.length / cells, upper: touch / cells };
}
export const level = (p, t) => Math.floor(p.n * t / 6 + 1e-10);
export const analysis = {
    uniform: lab({
        cue: /逐点(?:收敛|极限)|点态收敛|一致收敛|函数列收敛|pointwise (?:limit|convergence)|uniform convergence/i,
        title: ['逐点收敛与一致收敛', 'Pointwise and uniform convergence'],
        why: ['把位置固定，再把次数加大。能找一个次数，让所有位置的误差都小于 ε 吗？', 'Fix one point and raise the exponent. Can one exponent put every point below ε in error?'],
        controls: [domain(ctl('n', '最高次数', 'Final exponent', 2, 80, 20, 1, '', true), 1, 1e6), ctl('x', '固定位置', 'Fixed probe', 0, 1, .8, .01),
            ctl('upper', '区间右端 b', 'Right end b', 0, 1, 1, .01), domain(ctl('eps', '容许误差 ε', 'Tolerance ε', .01, .9, .1, .01), 1e-7, .999999, 'tolerance strictly between 0 and 1')],
        duration: 6, compare: ['upper', .8, 1], inline: ['power', 'point', 'sup', 'uniform'],
        fields: [['power', '次数', 'Exponent'], ['point', '固定点的误差', 'Fixed error'], ['sup', '区间误差上确界', 'Supremum'], ['uniform', '整段过线', 'All below ε']],
        data: (p, t, zh) => {
            const a = limitTest(p, t);
            return [a.n, a.x > a.b ? (zh ? '区间外' : 'Outside') : a.x === 1 ? '0' : powerText(a.x, a.n), powerText(a.b, a.n), a.pass ? (zh ? '是' : 'Yes') : (zh ? '否' : 'No')];
        },
        marks: p => [stop('start', '一次', 'First power', 0), ...(p.n > 2 ? [stop('mid', '提高次数', 'Raise power', 3)] : []), stop('end', '所选次数', 'Final power', 6)],
        frame: (p, t) => 'n = ' + limitTest(p, t).n,
        hint: ['拖蓝点盯住一个 x。点下面的区间，观察黄色标记能否一直留在误差带外。', 'Drag the blue point to fix x. Switch intervals to see whether the orange point can stay outside the band.'],
        note: (p, t, zh) => p.upper === 1 ? (zh ? '在 1 点极限为 1，误差为 0。紧挨它的左侧，总能选到误差大于 ε 的点。' : 'At 1 the limit is 1 and the error vanishes. Just to its left, some point still misses ε for every n.') :
            zh ? '最坏误差出现在右端 b，等于 b 的 n 次方。b 小于 1 时可以一起压低。' : 'The largest error is at b. For b below 1 its nth power tends to zero.',
        assume: ['只在闭区间 [0,b] 比较 xⁿ。图画误差，x=1 处用实心点标真实值，空心点标左极限。', 'Absolute error of xⁿ on [0,b]. At 1, filled marks the actual error and open marks the left limit.'],
        math: [tex `f_n(x)=x^n,\quad f(x)=\mathbf1_{\{1\}}(x)`, tex `\sup_{[0,b]}|f_n-f|=b^n`, tex `b=1:\ x_n=\left(\tfrac{1+\varepsilon}{2}\right)^{1/n}`],
        source: 'Penn · Advanced Analysis, Uniform Convergence · Gonzaga MATH 413, Sequences of functions',
    }),
    measure: lab({
        cue: /康托(?:尔)?集|勒贝格积分|黎曼与勒贝格|测度论|(?:^|讲讲)测度(?:$|怎么回事)|狄利克雷函数|Cantor set|Lebesgue (?:measure|integral)|Dirichlet function/i,
        title: ['康托集、测度与勒贝格积分', 'Cantor set, measure and Lebesgue integral'],
        why: ['不可数的点能只占 0 长度吗？同样长度为 0，为什么黎曼上和有时一直是 1？', 'Can uncountably many points have zero length? For two null sets why can one upper sum stay at one?'],
        controls: [pick('rational', '取值为 1 的集合', 'Set with value 1', [['康托集', 'Cantor set'], ['有理数', 'Rationals']]),
            ctl('n', '三等分轮数', 'Triadic depth', 1, 10, 4, 1, '', true)],
        duration: 6, compare: ['rational', 1, 0], inline: ['depth', 'cover', 'up', 'low', 'lebesgue'],
        fields: [['depth', '三分次数', 'Partition depth'], ['cover', '覆盖长度', 'Cover length', '', 6], ['up', '黎曼上和', 'Upper sum', '', 6], ['low', '黎曼下和', 'Lower sum'], ['lebesgue', '勒贝格积分', 'Lebesgue integral']],
        data: (p, t) => { const n = level(p, t), a = cantor(n); return [n, p.rational ? '—' : a.length, p.rational ? 1 : a.upper, 0, 0]; },
        marks: () => [stop('start', '整段', 'Interval', 0), stop('middle', '再细分', 'Refine', 3), stop('end', '当前上限', 'Final grid', 6)],
        frame: (p, t) => 'n = ' + level(p, t),
        hint: ['点选最下一排的轮数，再换到有理数。逐格数哪些闭格子能碰到集合。', 'Pick a depth, then switch to rationals. Count the closed cells that touch each set.'],
        note: (p, t, zh) => p.rational ? (zh ? '每个区间都有有理数和无理数。上和一直是 1，下和一直是 0。可数集的测度为 0。' : 'Every interval meets rationals and irrationals. The sums stay at 1 and 0. A countable set has measure zero.') :
            zh ? '每条无限的左右选择给一个点，覆盖总长却趋于 0。缝端点仍在集合里，所以有些缝边的格子也要算。' : 'Each infinite left/right choice gives a point, yet cover length tends to zero. Closed cells touching a gap endpoint count too.',
        assume: ['[0,1] 上两种指示函数。均分成 3ⁿ 个闭区间。覆盖长度是第 n 轮近似，积分针对极限集合。', 'Two indicators on [0,1], using 3ⁿ equal closed cells. Cover length uses stage n. Integrals refer to the limiting sets.'],
        math: [tex `m(C)\le(2/3)^n`, tex `\int_0^1\mathbf1_E\,dm=m(E)`],
        source: 'University of Florida · Cantor Set · MIT, Calculus for Beginners 16.4 Lebesgue Integrals',
    }),
};
//# sourceMappingURL=algebra-limits.js.map