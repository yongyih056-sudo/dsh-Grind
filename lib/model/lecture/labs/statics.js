import { domain } from '../physics/controls.js';
import { clamp, ctl, fmt, lab, pick, stop, tex } from './lab-kit.js';
// t 仅用于把截面从 A 扫到 B。梁处于静力平衡，不给反力或弯矩另编一段运动。
export const scanTime = 6;
export function beamLoads(p) {
    const loads = [{ x: p.a, f: p.load }];
    if (p.second)
        loads.push({ x: p.b, f: p.second });
    return loads;
}
export function beamError(p, zh) {
    return beamLoads(p).flatMap(({ x }, i) => x <= p.span ? [] : [
        zh ? `载荷 ${i + 1} 离 A 有 ${fmt(x)} m，超过跨度 ${fmt(p.span)} m。把作用点移回梁上或增加跨度。`
            : `Load ${i + 1} is ${fmt(x)} m from A, beyond the ${fmt(p.span)} m span. Move it onto the beam or increase the span.`,
    ]);
}
const sum = (terms) => terms.reduce((a, b) => a + b, 0);
export function beamState(p, t) {
    const L = p.span, loads = beamLoads(p), total = p.load + p.second;
    // 绕对面端点取矩。分开求解，载荷很靠近支座时也不做两个大数相减。
    const A = sum(loads.map(q => q.f * (L - q.x))) / L, B = sum(loads.map(q => q.f * q.x)) / L;
    const positions = [...new Set([0, ...loads.map(q => q.x), L])].sort((a, b) => a - b);
    // 按力的影响线叠加。端点严格为零，荷载重合、压在支座上都保留同一处净跳跃。
    const moment = (x) => sum(loads.map(q => q.f * Math.min(x, q.x) * (L - Math.max(x, q.x)) / L));
    const shear = (x, after) => {
        if (after ? x === L : x === 0)
            return 0;
        const n = sum(loads.map(q => (after ? q.x <= x : q.x < x) ? -q.x * q.f : (L - q.x) * q.f));
        return Math.abs(n) <= 4 * Number.EPSILON * L * total ? 0 : n / L;
    };
    const corners = positions.map(x => ({ x, m: moment(x), left: shear(x, false), right: shear(x, true) }));
    const first = corners.find(q => q.right <= 0);
    const last = corners.findLast(q => q.left >= 0);
    const raw = L * clamp(t / scanTime);
    const x = positions.find(v => Math.abs(v - raw) <= 8 * Number.EPSILON * L) ?? raw;
    return { L, loads, total, A, B, corners, x, before: shear(x, false), after: shear(x, true),
        M: moment(x), peak: first.m, from: first.x, to: last.x };
}
export const peakLabel = (a) => a.to === a.from ? fmt(a.from) : fmt(a.from) + '–' + fmt(a.to);
const arm = (key, zh, en, x) => ({
    ...domain(ctl(key, zh, en, 0, 6, x, .05, 'm'), 0, 1000),
    crossing: (p) => p.span,
});
export const models = {
    simplebeam: lab({
        cue: /简支梁|简支.{0,5}支反力|铰支.{0,16}滚支|梁.{0,10}(?:支座反力|支反力|剪力图|弯矩图)|simply[- ]supported beam|pinned.{0,20}roller/i,
        title: ['简支梁 · 反力、剪力和弯矩', 'Simply supported beam'],
        why: ['同一只重物向右挪，哪边分到的力会变大？', 'Slide the same load to the right. Which reaction grows?'],
        assume: ['水平静止，A 铰支、B 滚支。忽略自重，最多 2 个向下的集中力。取左侧外力向上为正，下挠弯矩为正。',
            'Static pin A and roller B. One or two downward point loads only. No self-weight. Positions a,b from A. Left-side upward shear and sagging moment positive.'],
        source: 'Engineering Statics, Ch. 8 · https://engineeringstatics.org/VM_diagrams.html',
        controls: [
            arm('a', '载荷 1 距 A', 'Load 1 from A', 2),
            domain(ctl('load', '载荷 1', 'Load 1', 1, 24, 12, .5, 'kN'), .001, 10000, 'positive downward point load'),
            domain(ctl('second', '载荷 2 · 0 表示移走', 'Load 2 · 0 removes it', 0, 24, 0, .5, 'kN'), 0, 10000),
            arm('b', '载荷 2 距 A', 'Load 2 from A', 4),
            domain(ctl('span', '跨度', 'Span', 1, 12, 6, .1, 'm'), .01, 1000),
            pick('diagram', '看什么', 'Diagram', [['支反力', 'Reactions'], ['剪力', 'Shear'], ['弯矩', 'Moment']]),
        ],
        constraints: beamError,
        fields: [['left', 'A 支反力', 'Reaction A', 'kN'], ['right', 'B 支反力', 'Reaction B', 'kN'],
            ['cut', '截面距 A', 'Section x', 'm'], ['before', '截面左侧剪力', 'Shear at x−', 'kN'], ['after', '截面右侧剪力', 'Shear at x+', 'kN'],
            ['moment', '截面弯矩', 'Section moment', 'kN·m'], ['peak', '最大弯矩', 'Maximum moment', 'kN·m'], ['where', '取最大值处', 'Maximum at', 'm']],
        inline: ['left', 'right', 'before', 'after', 'moment', 'peak', 'where'],
        data(p, t) {
            const s = beamState(p, t);
            return [s.A, s.B, s.x, s.before, s.after, s.M, s.peak, peakLabel(s)];
        },
        marks(p, end) {
            const at = (x) => end * clamp(x / p.span);
            return [stop('left', 'A 支座', 'Support A', 0), stop('load', '载荷 1', 'Load 1', at(p.a)),
                stop('middle', '跨中', 'Midspan', end / 2), ...(p.second ? [stop('second', '载荷 2', 'Load 2', at(p.b))] : []),
                stop('right', 'B 支座', 'Support B', end)].sort((a, b) => a.t - b.t);
        },
        duration: scanTime,
        frame: (p, t, zh) => (zh ? '截面距 A ' : 'Cut from A ') + fmt(p.span * t / scanTime) + ' m',
        compare: p => ({ ...p, a: p.a === p.span / 2 ? p.span / 3 : p.span / 2 }),
        primary: 'a',
        given: (p, zh) => (zh ? '跨度 ' : 'Span ') + fmt(p.span) + ' m · ' + beamLoads(p).map(({ x, f }) => fmt(f) + ' kN ' + (zh ? '↓ 距 A ' : '↓ at ') + fmt(x) + ' m').join(' · '),
        hint: ['左右拖载荷；在剪力或弯矩图上拖截面。', 'Drag a load sideways or move the cut on the shear or moment diagram.'],
        math: [tex `R_B L=\sum_i F_i x_i,\quad R_A+R_B=\sum_i F_i`, tex `V(x^+)=R_A-\sum_{x_i\le x} F_i\quad (0\le x<L)`, tex `M(x)=R_Ax-\sum_i F_i\max(0,x-x_i)`],
        note: (p, t, zh) => {
            const s = beamState(p, t);
            if (!s.peak)
                return zh ? '载荷都压在支座上。整个跨度内没有剪力和弯矩。' : 'All loads act at supports. Shear and moment vanish throughout the span.';
            if (s.from !== s.to)
                return zh ? `从 ${fmt(s.from)} 到 ${fmt(s.to)} m，剪力为 0，弯矩在这一整段保持最大。`
                    : `From ${fmt(s.from)} to ${fmt(s.to)} m, shear is zero and the bending moment stays at its maximum.`;
            return zh ? `在 ${fmt(s.from)} m 处，剪力从正跳到负。弯矩在这里由升转降，线没有断。`
                : `At ${fmt(s.from)} m shear jumps from positive to negative. Moment changes slope without a jump.`;
        },
        forecast: {
            at: 'load', direct: true, label: 'A 支反力', en: 'Reaction at A', unit: 'kN',
            scale: p => ({ min: 0, max: p.load + p.second, step: (p.load + p.second) / 120, start: (p.load + p.second) / 2 }),
            read: (p, t) => beamState(p, t).A,
            explain: (p, t, zh) => {
                const s = beamState(p, t);
                return zh ? `绕 B 取矩，A 的力臂是整跨 ${fmt(s.L)} m。各载荷对 B 的力矩之和除以跨度，就是 A 的反力。`
                    : `Take moments about B. A has the full ${fmt(s.L)} m lever arm. Divide the sum of load moments about B by this span.`;
            },
        },
    }),
};
//# sourceMappingURL=statics.js.map