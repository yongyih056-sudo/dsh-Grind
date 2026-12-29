import { domain } from '../physics/controls.js';
import { clamp, ctl, fmt, lab, pick, stop, tex } from './lab-kit.js';
// 功率从本区流出去取正。只知道交换量的大小时，不默认它是负荷或电源。
export function flowBalance(p) {
    const local = p.demand + p.loss, net = local - p.first, tie = p.tie;
    const signed = tie === 0 ? 0 : p.direction === 1 ? tie : p.direction === 2 ? -tie : null;
    const required = signed === null ? null : net + signed;
    return { local, net, signed, required, whenIn: net - tie, whenOut: net + tie,
        residual: required === null ? null : p.second - required };
}
const mw = (key, zh, en, initial, upper = 150) => domain(ctl(key, zh, en, 0, upper, initial, 1, 'MW'), 0, 1e6);
const gridbalance = lab({
    cue: /有功.{0,3}平衡|(?:机组|网损|联络线).{0,55}(?:出力|负荷|发电|应发|交换|机组)|负荷.{0,45}(?:机组|网损|应发|联络线)|active power balance|(?:power balance|generation).{0,32}(?:tie.line|grid losses|generators?)/i,
    title: ['区域有功平衡', 'Active power balance'],
    why: ['联络线只给功率大小，能定出区内的发电功率吗？', 'Does unsigned tie power fix the required generation?'],
    controls: [mw('first', '1 号机', 'Unit 1', 55), mw('demand', '用电负荷', 'Demand', 90), mw('loss', '区内损耗', 'Area losses', 3, 15),
        mw('tie', '联络线功率大小', 'Tie magnitude', 8, 30), pick('direction', '联络线方向', 'Interchange', [['未说明', 'Unknown'], ['外送', 'Export'], ['受入', 'Import']]),
        mw('second', '2 号机试调', 'Trial unit 2', 38)],
    fields: [['need', '2 号机需发', 'Required unit 2', 'MW'], ['in', '若受入需发', 'If importing', 'MW'], ['out', '若外送需发', 'If exporting', 'MW'],
        ['exchange', '净外送', 'Net export', 'MW'], ['trial', '按试调值的余量', 'Trial surplus', 'MW']],
    data: (p, _, zh) => {
        const b = flowBalance(p), unknown = zh ? '方向待定' : 'direction unknown';
        return [b.required ?? unknown, b.whenIn, b.whenOut, b.signed ?? unknown, b.residual ?? unknown];
    },
    inline: ['need', 'exchange'], duration: 4, primary: 'direction',
    marks: () => [stop('local', '本地负荷', 'Local load', 0), stop('loss', '加损耗', 'Include losses', 1), stop('tie', '看联络线', 'Interchange', 2), stop('end', '核平衡', 'Check balance', 4)],
    frame: (_, t, zh) => t < 1 ? (zh ? '本地负荷' : 'Local load') : t < 2 ? (zh ? '计入损耗' : 'Include losses') : t < 4 ? (zh ? '分清方向' : 'Sign the flow') : (zh ? '核对两边' : 'Check both sides'),
    compare: p => p.tie ? { ...p, direction: p.direction === 1 ? 2 : 1 } : { ...p, tie: 8 },
    hint: ['先选联络线方向，再拖 2 号机的出力，让两端对齐。', 'Choose the tie direction, then drag unit 2 to align the two ends.'],
    note: (p, _, zh) => {
        const a = flowBalance(p);
        if (a.required === null)
            return zh ? '这笔功率可以补进来，也可能要送出去。只给大小，2 号机出力就有两种可能。' : 'An import supplies the area. An export must be supplied. The unsigned reading allows both.';
        if (a.required < 0)
            return zh ? '算出的出力为负，单靠让 2 号机发电不能平衡。要减少其他输入或允许吸收功率。' : 'Negative required generation. Reduce other input or allow absorption.';
        return zh ? '发电加受入，等于用电、损耗和外送之和。拖动 2 号机检验余量是否为 0。' : 'Generation plus imports must cover demand, losses and exports. A balanced trial has zero surplus.';
    },
    assume: ['稳态，两台机组，无储能，网损按题目给定。联络线在本区边界计量，外送取正。所需出力为负时要吸收功率。',
        'Two units, steady state, no storage. Given losses. Positive tie magnitude, direction at boundary. Unknown direction gives two cases. Negative requirement means absorption. second is a trial only.'],
    math: [tex `P_1+P_2=P_\mathrm{load}+P_\mathrm{loss}+P_\mathrm{export}`],
    source: 'U.S. EIA, Hourly Electric Grid Monitor, demand and interchange · https://www.eia.gov/electricity/930-content/about.html',
});
const deg = Math.PI / 180;
export function anglePower(p, angle) {
    const maxPu = p.emf * p.bus / p.reactance, maxMW = maxPu * p.base;
    const sine = Math.abs(angle) === 180 ? 0 : Math.sin(deg * angle);
    return { maxPu, maxMW, pu: maxPu * sine, mw: maxMW * sine };
}
export function powerRoots(p) {
    const { maxMW } = anglePower(p, 0), ratio = p.target / maxMW;
    if (ratio > 1 + 8 * Number.EPSILON || ratio < 0)
        return [];
    if (Math.abs(1 - ratio) <= 8 * Number.EPSILON)
        return [90];
    const a = Math.asin(ratio) / deg;
    return [a, 180 - a];
}
export const sweptAngle = (p, t) => (p.inverse ? 180 : p.angle) * clamp(t / 5);
export const rootText = (p, zh, through = 180) => {
    const roots = powerRoots(p).filter(n => n <= through + 1e-9);
    if (roots.length)
        return roots.map(n => fmt(n, 4) + '°').join(' / ');
    if (through < 180)
        return zh ? '尚未相交' : 'no crossing yet';
    return zh ? '区间无解' : 'no solution in interval';
};
const base = domain(ctl('base', '共同基准', 'Common base', 10, 2000, 100, 10, 'MVA'), .001, 1e7);
const pu = (key, zh, en, initial) => domain(ctl(key, zh, en, .05, 2, initial, .05, 'pu'), .0001, 100);
const powerangle = lab({
    cue: /功角|无穷大母线|发电机.{0,24}内电势|内电(?:势|动势).{0,20}(?:电抗|有功|母线)|infinite bus|(?:generator )?power[- ]angle/i,
    title: ['功角与有功功率', 'Power-angle curve'],
    why: ['同样的送出功率，在曲线上能找到几个角？', 'How many angles can give the same exported power?'],
    controls: [ctl('angle', '给定功角', 'Given angle', -180, 180, 30, 1, '°'),
        pick('inverse', '已知条件', 'Given', [['功角', 'Angle'], ['有功，求 0°–180° 的角', 'MW, solve on 0–180 deg']]),
        mw('target', '给定送出功率', 'Specified export', 100, 250), pu('emf', '内电势幅值', 'Internal voltage', 1),
        pu('bus', '母线电压幅值', 'Bus voltage', 1), pu('reactance', '串联电抗', 'Series reactance', .5), base],
    fields: [['power', '曲线上有功', 'Curve power', 'MW', 5], ['pu', '有功标幺值', 'Active power', 'pu', 6],
        ['angle', '扫描角', 'Sweep angle', '°'], ['max', '功率上限', 'Peak power', 'MW', 5], ['solutions', '已找到的功角', 'Roots found']],
    data: (p, t, zh) => {
        const x = sweptAngle(p, t), q = anglePower(p, x);
        return [q.mw, q.pu, x, q.maxMW, p.inverse ? rootText(p, zh, x) : (zh ? '已给角度' : 'angle given')];
    },
    duration: 5, marks: (p, end) => [stop('start', '零功角', 'Zero angle', 0),
        stop('half', p.inverse ? '最大送出' : '扫到一半', p.inverse ? 'Peak export' : 'Halfway', end / 2), stop('end', '终点', 'End', end)],
    frame: (p, t, zh) => p.inverse && t >= 5 ? (zh ? '0°–180° 扫描结束' : '0°–180° sweep complete') :
        (p.inverse ? (zh ? '扫到 ' : 'Sweep to ') : 'δ = ') + fmt(sweptAngle(p, t), 3) + '°', inline: ['power', 'angle', 'solutions'],
    primary: 'angle', compare: p => p.inverse ? { ...p, target: p.target ? p.target / 2 : 100 } : { ...p, angle: p.angle ? -p.angle : 30 },
    hint: ['拖曲线上的点改功角。切到反求后，上下拖水平线找全部交点。', 'Drag the point to set the angle. In inverse mode, move the horizontal line to find every crossing.'],
    note: (p, t, zh) => {
        if (p.inverse) {
            if (t < 5)
                return zh ? '水平线是给定功率。沿曲线往右走，记下经过的每个交点。' : 'The horizontal line is the specified power. Record each crossing as the scan moves right.';
            const roots = powerRoots(p);
            return roots.length === 2 ? (zh ? '两个功角互补，正弦值相同。只取反正弦会漏掉另一个角。' : 'The supplementary angles have the same sine. Inverse sine alone misses the second one.')
                : roots.length ? (zh ? '水平线在峰顶相切，两根合成 90° 这一根。' : 'The two roots coalesce where the line touches the peak at 90°.')
                    : (zh ? '水平线在峰值之上，没有功角能送出这么多有功。' : 'The requested export exceeds the peak. No angle can deliver it.');
        }
        const mw = anglePower(p, sweptAngle(p, t)).mw;
        if (!mw)
            return zh ? '这个角度的正弦为 0，线路不传送有功。' : 'Zero sine gives zero real power.';
        return mw > 0 ? (zh ? '正号表示从发电机送往母线。' : 'Positive means export to the bus.') : (zh ? '负号表示从母线受入，方向反过来。' : 'Negative means import from the bus.');
    },
    assume: ['经典单机无穷大母线，只有串联电抗。功角为内电势相角减母线相角，正有功送往母线。全程同一三相基准。',
        'One machine, infinite bus. Pure series reactance. Internal minus bus angle. Common 3-phase base. Positive export. inverse=1 solves a nonnegative MW target over [0°,180°].'],
    math: [tex `P_{\rm pu}=\frac{EV}{X}\sin\delta,\qquad P_{\rm MW}=S_{\rm base}P_{\rm pu}`],
    source: 'Glover, Sarma & Overbye, Power System Analysis and Design, Eq. 11.2.1 · https://web.ecs.baylor.edu/faculty/lee/ELC4340/Lecture%20note/Chapter%2011_GSO%206th%20Edition.pdf#page=28',
});
// 只画起始切线。没有调速与负载响应就不能判断最低点或稳态值。
export function swing(p, t) {
    const slope = -p.step * p.nominal / (2 * p.inertia * p.base);
    const f = p.nominal + slope * t;
    return { slope, f, change: slope * t };
}
const inertiaresponse = lab({
    cue: /电网频率|初始频率斜率|频率初始变化率|(?:机械输入|机械功率|惯性常数|惯量常数).{0,70}(?:负荷|频率)|负荷.{0,28}(?:频率|机械输入|机械功率)|(?:grid|system) frequency.{0,32}(?:step|inertia|load|change)|initial rate of change of frequency|frequency after a load step/i,
    title: ['负荷突变与电网频率', 'Frequency after a load step'],
    why: ['负荷突然增加，频率会跟着跳一下吗？', 'If demand jumps, does frequency jump too?'],
    controls: [domain(ctl('step', '负荷增量', 'Load increase', -50, 50, 20, 1, 'MW'), -1e6, 1e6),
        domain(ctl('inertia', '惯性常数 H', 'Inertia H', .5, 12, 5, .1, 's'), .01, 100),
        { ...base, initial: 1000 }, ctl('nominal', '初始频率', 'Initial frequency', 10, 100, 50, 1, 'Hz')],
    constraints: (p, zh) => swing(p, .1).f <= 0 ? [zh ? '这组条件下起始切线在 0.1 s 内会降到 0 Hz。这里只能算初始斜率，不能据此外推。' :
            'The tangent reaches zero frequency within 0.1 s. Use the initial slope alone on the board.'] : [],
    fields: [['slope', '起始斜率', 'Initial slope', 'Hz/s', 6], ['hz', '线性外推频率', 'Tangent frequency', 'Hz', 7],
        ['change', '频率偏移', 'Frequency offset', 'Hz', 7], ['time', '突变后', 'After step', 's', 5], ['later', '最低点与稳态', 'Nadir and steady state']],
    data: (p, t, zh) => { const s = swing(p, t); return [s.slope, s.f, s.change, t, zh ? '条件不足' : 'not determined']; },
    duration: () => .1, marks: () => [stop('step', '突变时刻', 'Load step', 0), stop('half', '0.05 s', '50 ms', .05), stop('end', '0.1 s', '100 ms', .1)],
    frame: (_, t) => 't = ' + fmt(t, 4) + ' s', inline: ['slope', 'hz', 'time'],
    compare: p => {
        const next = { ...p, step: p.step ? -p.step : -20 };
        return swing(next, .1).f > 0 ? next : { ...p, step: 0 };
    }, primary: 'step',
    hint: ['拖上方的负荷台阶，观察同一时刻频率曲线的斜率。', 'Drag the load step and compare the frequency slopes at the same time.'],
    note: (p, _, zh) => !p.step ? (zh ? '没有功率缺口，初始斜率是 0。' : 'No imbalance. The initial slope vanishes.') :
        p.step > 0 ? (zh ? '负荷增加，转子的动能先补缺口。斜率变负，频率仍连续。' : 'The rotors supply the deficit. Slope turns negative, frequency stays continuous.') :
            (zh ? '负荷减少，多出的输入让转子加速。斜率变正，频率仍连续。' : 'The surplus accelerates the rotors. Slope turns positive, frequency stays continuous.'),
    assume: ['单区域从平衡起步。只按突变时刻的斜率外推 0.1 s，机械输入不变，忽略阻尼、调节和网损变化。以后如何需另给模型。',
        'Initially balanced single area, fixed mechanical input. Positive step adds demand. Initial tangent only, for 0.1 s. No damping or control. Ask for common base and H if missing. Do not infer nadir or steady state.'],
    math: [tex `\left.\frac{df}{dt}\right|_{0^+}=-\frac{f_0\,\Delta P_L}{2HS_\mathrm{base}}`],
    source: 'W. Mack Grady · Procedure for Estimating Grid Inertia H from Frequency Droop Measurements · https://web.ecs.baylor.edu/faculty/grady/_36_EE394J_2_Spring11_Inertia_Calculation.pdf',
});
export const models = { gridbalance, powerangle, inertiaresponse };
//# sourceMappingURL=powersystem.js.map