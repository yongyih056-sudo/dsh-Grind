import { ctl, lab, stop, tex } from './lab-kit.js';
import { digits } from '../physics/controls.js';
// 一个计数值占一整拍，包含 0 与上限。t 用 μs，时钟用 MHz。对比时短周期会继续循环。
export function pwm(p, t) {
    const clock = p.clock, top = p.top, compare = p.compare, ticks = top + 1;
    const high = Math.min(compare, ticks), period = ticks / clock, when = Math.max(0, t);
    // 除完再乘可能落到整数的前一格。与对应的原始时刻比较，边沿之前仍是旧电平。
    const i = Math.floor(when * clock), elapsed = when < (i / clock) ? i - 1 : when >= (i + 1) / clock ? i + 1 : i;
    const count = elapsed % ticks;
    return { clock, top, compare, ticks, elapsed, count, high, period, duty: 100 * high / ticks,
        hz: 1e6 * clock / ticks, level: Number(count < compare), width: high / clock };
}
function pwmStops(p) {
    const { clock, top, compare: c, period } = pwm(p, 0);
    const edge = c > 0 && c <= top;
    return [stop('start', '起点 0', 'Start 0', 0),
        ...(edge && c > 1 ? [stop('before', '比较前 ' + (c - 1), 'Before ' + (c - 1), (c - 1) / clock)] : []),
        ...(edge ? [stop('edge', '相等 ' + c, 'Equal ' + c, c / clock)] : []),
        ...(top > 0 && c !== top ? [stop('last', '末格 ' + top, 'Last ' + top, top / clock)] : []),
        stop('end', '回到 0', 'Wrap to 0', period)];
}
function pwmNote(p, t, zh) {
    const a = pwm(p, t), { count, compare, top } = a;
    if (!compare)
        return zh ? '计数从 0 开始，没有一拍小于 0。输出始终为低。' : 'Counting starts at 0. No count is below 0, so the output stays low.';
    if (compare > top)
        return zh ? `连上限 ${top} 都小于 ${compare}。每一拍都高，计数器仍回零。` :
            `Even ${top} is below ${compare}. The output stays high as the counter wraps.`;
    if (count === compare)
        return zh ? `等于 ${compare} 的这一拍已经是低电平。最后一拍高电平在 ${count - 1}。` :
            `The output is already low at ${compare}. Its last high count was ${count - 1}.`;
    if (count === top)
        return zh ? '上限也占一整拍。再走一拍才回到 0。' : 'The top count lasts a full tick. The next tick starts at 0.';
    if (!count && a.elapsed)
        return zh ? `从 0 到 ${top} 共 ${a.ticks} 拍。现在是下一轮的第 1 拍。` :
            `Counting 0 through ${top} takes ${a.ticks} ticks. A new cycle starts now.`;
    return zh ? `高电平从 0 数到 ${compare - 1}，共 ${compare} 拍。回零时刻由上限决定。` :
        `Counts 0 through ${compare - 1} give ${compare} high ticks. The top sets the wrap time.`;
}
export const countScale = (p) => ({ min: Math.max(0, p.top - 2), max: p.top + 3, step: 1, start: p.top });
export const timer = lab({
    cue: /\bPWM\b|脉宽调制|定时器.{0,42}(?:上限|比较值|向上数|占空比)|计数时钟.{0,45}(?:循环|回零|回 0)|pulse.width modulation|(?:timer|counter).{0,48}(?:compare value|duty cycle|wraps? to zero)/i,
    title: ['定时器与 PWM', 'Timer and PWM'],
    why: ['计数上限就是一轮的拍数吗？', 'Is the top count the number of ticks in one cycle?'],
    controls: [
        { ...ctl('compare', '比较值 C', 'Compare C', 0, 65536, 250, 1, '', true), crossing: p => p.top + 1 },
        { ...ctl('top', '计数上限', 'Top count', 0, 65535, 999, 1, '', true), notch: 1999 },
        ctl('clock', '计数时钟', 'Count clock', .1, 10, 1, .1, 'MHz'),
    ],
    compare: ['compare', 750, 250], duration: p => pwm(p, 0).period, sharedEnd: true, pairHeight: 320,
    fields: [['ticks', '每周期拍数', 'Ticks per cycle', '', 0], ['count', '当前计数', 'Counter', '', 0], ['level', '输出电平', 'Output level', '', 0],
        ['high', '高电平拍数', 'High ticks', '', 0], ['width', '高电平时间', 'High time', 'μs', 6], ['period', '计数周期', 'Period', 'μs', 6],
        ['frequency', '循环频率', 'Cycles per second', 'Hz', 6], ['duty', '高电平占空比', 'High duty cycle', '%', 6]],
    inline: ['ticks', 'count', 'level', 'high', 'width', 'period', 'frequency', 'duty'],
    data: (p, t) => { const a = pwm(p, t); return [a.ticks, a.count, a.level, a.high, a.width, a.period, a.hz, a.duty]; },
    marks: pwmStops,
    frame: (p, t) => `CNT ${pwm(p, t).count} · ${digits(t, 8)} μs`,
    forecast: { direct: true, at: 'end', label: '每周期拍数', en: 'Ticks per cycle', unit: '', digits: 0, scale: countScale, read: p => p.top + 1,
        explain: (p, _, zh) => zh ? `0 和 ${p.top} 各占一拍，两头都算。` : `Both endpoints count. Zero and ${p.top} each last one tick.` },
    given: (p, zh) => zh ? `计数时钟 ${p.clock} MHz。向上数 0 到 ${p.top}，再回 0。计数小于 ${p.compare} 时输出高。` :
        `At ${p.clock} MHz, count up from 0 through ${p.top}, then wrap to 0. High only below ${p.compare}.`,
    hint: ['点放大图逐拍走。拖橙色标记改比较值，拖下方圆点回看。', 'Tap a tick for a close-up. Drag the orange marker to set C or the lower dot to scrub.'],
    feedback: pwmNote, note: pwmNote,
    assume: ['理想向上计数，时钟已分频，比较输出高有效。每次改值都重算稳态。恒高、恒低时只报计数周期和每秒轮数。横轴单位 μs。', 'Ideal up-counter after prescaling. Active high, steady cycles after each edit. For a constant output, frequency refers to the counter. Time in μs.'],
    caption: ['CNT 是当前计数，C 是比较值。下方放大图每格一拍。', 'CNT is the count and C is the compare value. Each enlarged cell spans one tick.'],
    math: [tex `N=\mathrm{TOP}+1,\quad H=\min(C,N)`, tex `T=N/f_{\rm clk},\quad f=1/T,\quad D=H/N`],
    source: 'Grind EMB-2 · STMicroelectronics RM0091, TIMx_CCMR1 PWM mode 1 · RM0365, edge-aligned PWM',
});
//# sourceMappingURL=embedded-pwm.js.map