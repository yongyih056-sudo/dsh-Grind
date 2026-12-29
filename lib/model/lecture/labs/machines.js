import { domain } from '../physics/controls.js';
import { clamp, ctl, fmt, lab, pick, stop, tex } from './lab-kit.js';
const cycle = 2 * Math.PI;
const phaseName = ['A', 'B', 'C'];
const frequency = domain(ctl('hz', '频率', 'Frequency', 20, 100, 50, 1, 'Hz'), .1, 20000);
const phaseOrder = pick('reverse', '相序', 'Phase sequence', [['ABC', 'ABC'], ['ACB', 'ACB']]);
const swap = (p) => ({ ...p, reverse: 1 - p.reverse });
const co = (angle) => {
    const z = Math.cos(angle);
    return Math.abs(z) < 2e-14 ? 0 : z;
};
export const crest = (p, k) => ((p.reverse ? 3 - k : k) % 3) / (3 * p.hz);
/** 只交换 B 和 C 的时序。观测侧、三根绕组的空间正轴和 t=0 的参考轴都不动。 */
export function phaseFrame(p, t) {
    const rev = p.reverse ? -1 : 1, turns = t * p.hz;
    const theta = rev * 360 * turns;
    const values = [0, 1, 2].map(i => co(cycle * (turns - ((i * rev + 3) % 3) / 3)));
    const axes = [0, 1, 2].map(i => [Math.cos(cycle * i / 3), Math.sin(cycle * i / 3)]);
    const components = axes.map(([x, y], i) => [x * values[i], y * values[i]]);
    const [x, y] = components.reduce(([x, y], [a, b]) => [x + a, y + b], [0, 0]);
    const tidy = (v) => Math.abs(v) < 2e-14 ? 0 : v;
    return { theta, values, axes, components, x: tidy(x), y: tidy(y), magnitude: Math.hypot(x, y),
        mechanical: theta / (p.pairs ?? 1), rpm: 60 * p.hz / (p.pairs ?? 1), ms: 1000 * t };
}
const ticks = (p, end) => [
    stop('start', 'A 正峰', 'A peak', 0), stop('quarter', '¼ 周期', '¼ cycle', end / 4),
    ...[1, 2].map(k => stop(k === 1 ? 'peakB' : 'peakC', phaseName[k] + ' 正峰', phaseName[k] + ' peak', crest(p, k))),
    stop('end', '一周期', 'One cycle', end),
].sort((a, b) => a.t - b.t);
const ms = (_, t) => 't = ' + fmt(t * 1000, 5) + ' ms';
export const phaseText = (p) => fmt(p.hz) + ' Hz · ' + (p.reverse ? 'ACB' : 'ABC');
const threephase = lab({
    title: ['三相电压与相序', 'Three-phase voltages'],
    cue: /三相.{0,15}(?:电压|正峰|相位差|相差|相序)|正峰.{0,20}(?:相序|达峰)|(?:three|3)[- ]phase.{0,15}(?:voltage|phase shift|phase sequence)/i,
    why: ['起点 B、C 一样高，怎样看出谁先到峰顶？', 'B and C start at the same height. Which one peaks first?'],
    assume: ['对称正弦相电压，给定峰值。A 相在 t = 0 达正峰。慢放 1 个周期。',
        'Balanced phase voltages, peak not RMS. A peaks at t=0. One slowed cycle. Numeric at is in seconds.'],
    controls: [frequency, phaseOrder, domain(ctl('peak', '相电压峰值', 'Phase peak', 10, 400, 100, 5, 'V'), .001, 1e6)],
    fields: [['peakB', 'B 正峰时刻', 'B peak at', 'ms', 5], ['peakC', 'C 正峰时刻', 'C peak at', 'ms', 5],
        ['a', 'A 相电压', 'Phase A', 'V'], ['b', 'B 相电压', 'Phase B', 'V'], ['c', 'C 相电压', 'Phase C', 'V'], ['period', '周期', 'Period', 'ms', 5]],
    inline: ['peakB', 'peakC', 'a', 'b', 'c'],
    data: (p, t) => [1000 * crest(p, 1), 1000 * crest(p, 2), ...phaseFrame(p, t).values.map(a => a * p.peak), 1000 / p.hz],
    duration: p => 1 / p.hz, marks: ticks, frame: ms, compare: swap, primary: 'reverse',
    given: (p, zh) => phaseText(p) + ' · ' + fmt(p.peak) + ' V · ' + (zh ? 'A 在 0 ms 达正峰' : 'A peaks at 0 ms'),
    hint: ['拖动时间线对照三相，点相序交换 B、C。', 'Slide the cursor through all three phases. Switch the order to exchange B and C.'],
    note: (p, _, zh) => zh ? `相邻正峰隔 120°，在 ${p.hz} Hz 下是 ${fmt(1000 / (3 * p.hz), 5)} ms。起点 B、C 都是负半峰，单看这一刻分不出相序。` :
        `Adjacent peaks are 120° apart, or ${fmt(1000 / (3 * p.hz), 5)} ms here. B and C both start at half the negative peak. That instant cannot tell the order.`,
    math: [tex `T=1/f,\qquad \Delta t=T/3`, tex `u_k(t)=U_m\cos(2\pi ft-\varphi_k)`],
    source: 'MIT 6.061 · Kirtley, Introduction to Electric Power Systems, Ch. 3 · https://ocw.mit.edu/courses/6-061-introduction-to-electric-power-systems-spring-2011/6_061_s11_textbook.pdf',
    forecast: {
        at: 'peakB', direct: true, label: 'B 第一次达正峰的时刻', en: 'First B peak', unit: 'ms',
        read: p => 1000 * crest(p, 1), scale: p => ({ min: 0, max: 1000 / p.hz, step: 1000 / (120 * p.hz), start: 500 / p.hz }),
        explain: (p, _, zh) => zh ? `沿 ${p.reverse ? 'ACB' : 'ABC'} 数，B 比 A 晚 ${p.reverse ? 2 : 1} 个 120°，也就是 ${p.reverse ? 2 : 1}/3 个周期。` :
            `With ${p.reverse ? 'ACB' : 'ABC'} order, B follows A by ${p.reverse ? 2 : 1}/3 of a cycle.`,
    },
});
const rotatingfield = lab({
    cue: /旋转磁场|绕组.{0,24}(?:正轴|合成磁场|合场|相序)|(?:三相|两极|四极|磁极).{0,16}电机|电机.{0,14}(?:合场|相序|电角)|rotating (?:magnetic )?field|(?:three|3)[- ]phase.{0,10}(?:winding|motor)/i,
    title: ['相序与旋转磁场', 'Rotating magnetic field'],
    why: ['只交换两相，合成磁场会怎样转？', 'How does the field rotate if we swap two phases?'],
    assume: ['固定观察侧。绕组正轴按逆时针 0°、120°、240° 电角排列。对称正弦基波，A 在起点达正峰。用单相峰值归一化。慢放 1 个电周期。',
        'Balanced fundamentals. Fixed view, CCW winding axes 0/120/240 electrical degrees, A peaks at zero. Normalized to one phase peak. pairs = poles/2. One slowed electrical cycle. Numeric at in s.'],
    controls: [phaseOrder, ctl('pairs', '极对数', 'Pole pairs', 1, 8, 1, 1, '', true), frequency],
    fields: [['electrical', '累计电角', 'Electrical angle', '°'], ['mechanical', '累计机械角', 'Mechanical angle', '°'],
        ['magnitude', '合场幅值比', 'Field / phase peak'], ['direction', '转向', 'Rotation'], ['speed', '同步转速大小', 'Synchronous speed', 'r/min'],
        ['x', '合场水平分量', 'Electrical x'], ['y', '合场竖直分量', 'Electrical y'], ['a', 'A 相瞬时比值', 'A component'], ['b', 'B 相瞬时比值', 'B component'], ['c', 'C 相瞬时比值', 'C component']],
    inline: ['electrical', 'mechanical', 'direction', 'magnitude', 'speed'],
    data: (p, t, zh) => {
        const a = phaseFrame(p, t);
        return [a.theta, a.mechanical, a.magnitude, p.reverse ? (zh ? '顺时针' : 'clockwise') : (zh ? '逆时针' : 'counterclockwise'), a.rpm, a.x, a.y, ...a.values];
    },
    duration: p => 1 / p.hz, frame: ms, marks: ticks, primary: 'reverse', compare: swap,
    hint: ['拖磁极看两个角。切换相序，绕组正轴留在原来的方向。', 'Drag the pole to compare angles. Change the order without moving the winding axes.'],
    note: (p, t, zh) => {
        const a = phaseFrame(p, t);
        return zh ? `负电流让对应的分量反向。这里有 ${p.pairs} 对磁极，电角 ${fmt(a.theta)}° 除以 ${p.pairs}，得到机械角 ${fmt(a.mechanical)}°。`
            : `A negative current reverses that component. Divide ${fmt(a.theta)}° by ${p.pairs} pole pair(s) to get ${fmt(a.mechanical)}° mechanically.`;
    },
    math: [tex `\mathbf{B}/B_m=\sum_{i=A,B,C}(i_i/I_m)\,\mathbf e_i`, tex `\theta_m=\theta_e/p,\quad |n_s|=60f/p`],
    source: 'Iowa State EE 303 · Electric Machines, rotating magnetic field · https://wzy.ece.iastate.edu/Courses/EE303/7_Electric_Machines.pdf',
});
/** 相电流以流入负载为正。中性线以回源为正。谐波与基波按各自频率相加。 */
export function neutralState(p) {
    const a = p.ia, b = p.ib, c = p.ic, third = 3 * p.third;
    const x = ((a - b) + (a - c)) / 2, y = (c - b) * Math.sqrt(3) / 2;
    const mag = Math.hypot(x, y);
    return { x, y, mag, angle: mag === 0 ? null : Math.atan2(y, x) * 180 / Math.PI,
        third, rms: Math.hypot(mag, third), meters: [a, b, c].map(v => Math.hypot(v, p.third)) };
}
const amp = (k, label, v) => domain(ctl(k, label + (k === 'third' ? '' : ' 基波') + '有效值', k === 'third' ? 'Third harmonic RMS per phase' : label + ' fundamental RMS', 0, 20, v, .5, 'A'), 0, 10000);
export function neutralSteps(p, t) {
    const s = neutralState(p);
    const a = p.ia * clamp(t), b = p.ib * clamp(t - 1), c = p.ic * clamp(t - 2);
    const points = [
        [0, 0], [a, 0], [a - b / 2, -b * Math.sqrt(3) / 2], [a - (b + c) / 2, (c - b) * Math.sqrt(3) / 2]
    ];
    if (t >= 3)
        points[3] = [s.x, s.y];
    return { ...s, points };
}
const neutralwire = lab({
    cue: /中性线.{0,16}(?:电流|回流|为零|相量)|(?:星形|星型|四线制|三相).{0,42}中性线|零线电流|neutral (?:wire|current)|three.phase four.wire/i,
    title: ['三相中性线电流', 'Neutral current'],
    why: ['三只表读数相同，中性线一定没有电流吗？', 'Do equal RMS meter readings guarantee zero neutral current?'],
    assume: ['理想星形四线制。基波相角依次为 0°、−120°、120°，可另有每相相同的同相三次谐波。相电流流向负载，中性线回源为正。',
        'Wye with neutral. Enter fundamental RMS at 0, −120, +120 degrees toward load. Optional equal in-phase third harmonic RMS per phase. Neutral positive toward source. Ask for spectrum and phases if unknown.'],
    controls: [amp('ia', 'A', 10), amp('ib', 'B', 10), amp('ic', 'C', 10), amp('third', '每相三次谐波', 0)],
    fields: [['rms', '中性线总有效值', 'Neutral RMS', 'A', 5], ['fund', '基波有效值', 'Fundamental RMS', 'A', 5], ['angle', '基波相角', 'Fundamental phase'],
        ['third', '三次谐波有效值', 'Third harmonic RMS', 'A'], ['a', 'A 表', 'A meter', 'A', 5], ['b', 'B 表', 'B meter', 'A', 5], ['c', 'C 表', 'C meter', 'A', 5], ['drawn', '当前基波箭头合量', 'Drawn resultant', 'A', 5]],
    inline: ['fund', 'angle', 'third', 'rms'],
    data: (p, t, zh) => {
        const a = neutralSteps(p, t);
        return [a.rms, a.mag, a.angle === null ? (zh ? '无方向' : 'no direction') : fmt(a.angle) + '°', a.third, ...a.meters, Math.hypot(...a.points[3])];
    },
    duration: 4, marks: () => [stop('a', 'A 相', 'A', 1), stop('b', '接上 B', 'Add B', 2), stop('fund', '基波合成', 'Fundamental sum', 3), stop('end', '总有效值', 'Total RMS', 4)],
    primary: 'ia', compare: p => ({ ...p, ia: p.ia === p.ib ? (p.ia ? p.ia * .6 : 6) : p.ib }),
    frame: (_, t, zh) => (zh ? ['先画 A', '接上 B', '接上 C', '看三次谐波', '合成有效值'] : ['Draw A', 'Add B', 'Add C', 'Third harmonic', 'Total RMS'])[Math.floor(clamp(t, 0, 4))],
    hint: ['沿箭头拖 A 相，观察首尾能否闭合。再单独调每相三次谐波。', 'Drag A horizontally. See whether the path closes, then adjust the third harmonic.'],
    note: (p, _, zh) => {
        const s = neutralState(p);
        if (s.third)
            return zh ? `每相三次谐波同相，合成 ${fmt(s.third)} A。不同频率的有效值要平方相加再开方。` :
                `The thirds line up, giving ${fmt(s.third)} A. Add squared RMS values across frequencies and take the square root.`;
        return zh ? s.mag ? '从起点指向终点的箭头，就是中性线基波电流。' : '三支箭头闭合，合成电流为 0 A，零相量没有方向。'
            : s.mag ? 'The vector from start to finish is the neutral fundamental.' : 'The arrows close. Zero current has no phase angle.';
    },
    math: [tex `\underline I_{N,1}=\underline I_A+\underline I_B+\underline I_C`, tex `I_N=\sqrt{|\underline I_{N,1}|^2+(3 I_3)^2}`],
    source: 'W. Mack Grady, Understanding Power System Harmonics · https://web.ecs.baylor.edu/faculty/grady/understanding_power_system_harmonics_grady_april_2012.pdf',
});
export const models = { threephase, rotatingfield, neutralwire };
//# sourceMappingURL=machines.js.map