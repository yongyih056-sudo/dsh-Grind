import { domain } from '../physics/controls.js';
import { clamp, ctl, fmt, lab, pick, stop, tex } from './lab-kit.js';
const hz = (key, label, en, initial, limit, step = 10) => domain(ctl(key, label, en, step, limit, initial, step, 'Hz'), .001, 1e7, 'positive frequency in Hz');
const amplitude = (key, label, en, initial) => domain(ctl(key, label, en, .1, 5, initial, .1, 'V'), .001, 1e4, 'positive peak voltage');
const tau = 2 * Math.PI;
// 先按周期化简再求值，sin(πn) 等格点有精确值，不把浮点残差画成小信号。
export function tone(turns, sine = false) {
    const a = turns - Math.floor(turns);
    if (a === 0 || a === .25 || a === .5 || a === .75)
        return (sine ? [0, 1, 0, -1] : [1, 0, -1, 0])[a * 4];
    return sine ? Math.sin(tau * a) : Math.cos(tau * a);
}
export function aliasAt(p, n) {
    const y = (f, sine) => {
        const cycles = multiple(f * n, p.rate / 4) ? Math.round(4 * f * n / p.rate) / 4 : (f % p.rate) * n / p.rate;
        return p.peak * tone(cycles, sine);
    };
    return [y(p.fa, !!p.wave), y(p.fb, p.wave === 2)];
}
function multiple(x, y) {
    return Math.abs(x - Math.round(x / y) * y) <= 4 * Number.EPSILON * Math.abs(x);
}
/** 同相同幅余弦在 f → ±f + k fs 下不变。正弦取负频会翻号，除非两列都为零。 */
export function aliasMatch(p) {
    const { fa: a, fb: b, rate: r } = p;
    if (p.wave === 1)
        return false;
    if (multiple(a - b, r))
        return true;
    if (p.wave === 2)
        return multiple(2 * a, r) && multiple(2 * b, r);
    return multiple(a + b, r);
}
export const samplePoint = (t) => Math.round(clamp(t, 0, 8));
const sampleMs = (p, t) => 1000 * samplePoint(t) / p.rate;
const sampleFrame = (p, t) => `n = ${samplePoint(t)} · ${fmt(sampleMs(p, t), 5)} ms`;
function aliasReason(p, zh) {
    if (p.wave === 1)
        return zh ? '第 0 点已经不同。正弦从 0 出发，余弦从峰值出发。' : 'They differ at n = 0. Sine starts at zero, cosine at its peak.';
    if (p.wave === 2 && multiple(2 * p.fa, p.rate) && multiple(2 * p.fb, p.rate))
        return zh ? '两条正弦每次都采在过零处。样值为 0，连续信号仍在变。' : 'Every sample lands on a zero crossing of both sines. Their continuous waves still vary.';
    if (!aliasMatch(p))
        return zh ? '两列采样值不完全相同。沿同一根竖线比较两个点，别把交点之间当成采样值。' : 'The sequences differ. Compare the two marks on one vertical line, not the curves between samples.';
    if (p.fa === p.fb)
        return zh ? '频率、幅值和起始相位都相同，两条波本来就重合。' : 'Same frequency, amplitude and starting phase. The continuous waves coincide too.';
    const full = multiple(p.fa - p.fb, p.rate);
    const count = Math.round((full ? Math.abs(p.fa - p.fb) : p.fa + p.fb) / p.rate);
    if (full)
        return zh ? `每隔一个采样间隔，快的那条多走 ${count} 整圈。每次取到的值仍相同。`
            : `The faster wave turns ${count} extra full cycle(s) per interval. Samples still agree.`;
    return zh ? `每到第 n 点，两角之和正好是 ${count} × n 圈。方向相反，余弦值相同。`
        : `At sample n, the angles add to ${count} × n turns. Opposite angles have equal cosines.`;
}
const aliaspair = lab({
    cue: /采样与混叠|sampling and aliasing|采样混叠|欠采样|奈奎斯特.{0,8}采样|(?:均匀采样|采样率|同步按.{0,15}采样).{0,60}(?:样点|混叠|同频|全零|样值)|(?:正弦|余弦).{0,80}(?:按.{0,12}采样|均匀采样)|sampling aliasing|aliasing (?:of|in|when) (?:sine|cosine|sampling|sinusoid)|undersampling|nyquist sampl/i,
    title: ['采样与混叠', 'Sampling and aliasing'],
    why: ['两个波形差这么多，采下来的点能完全一样吗？', 'Can different waves give identical samples?'],
    assume: ['等峰值。从 t = 0 开始理想均匀采样，初相为 0。按样点播放，横向每格相隔 1 个采样周期。',
        'Equal positive peaks, zero phase. Uniform samples from t=0. Each playback step advances one sample, at times n/rate seconds.'],
    controls: [hz('rate', '采样率', 'Sample rate', 1000, 2000, 10),
        hz('fa', 'A 频率', 'A frequency', 100, 1500), hz('fb', 'B 频率', 'B frequency', 900, 1500),
        pick('wave', '波形 A / B', 'Waves A / B', [['余弦 / 余弦', 'cos / cos'], ['正弦 / 余弦', 'sin / cos'], ['正弦 / 正弦', 'sin / sin']]),
        amplitude('peak', '共同峰值', 'Common peak', 1)],
    fields: [['b', 'B 样值', 'B sample', 'V', 6], ['a', 'A 样值', 'A sample', 'V', 6], ['index', '采样序号', 'Sample n', '', 0],
        ['time', '采样时刻', 'Sample time', 'ms', 6], ['match', '两列样值', 'Entire sequences']],
    inline: ['a', 'b', 'index', 'time'],
    data: (p, t, zh) => {
        const n = samplePoint(t), [a, b] = aliasAt(p, n);
        return [b, a, n, sampleMs(p, t), aliasMatch(p) ? (zh ? '完全相同' : 'identical') : (zh ? '不完全相同' : 'not identical')];
    },
    duration: 8, marks: () => [stop('zero', '第 0 点', 'n = 0', 0), stop('one', '第 1 点', 'n = 1', 1),
        stop('two', '第 2 点', 'n = 2', 2), stop('four', '第 4 点', 'n = 4', 4), stop('end', '第 8 点', 'n = 8', 8)],
    compare: p => ({ ...p, rate: p.rate > 8e6 ? p.rate / 2 : p.rate * 1.2 }), primary: 'rate',
    given: (p, zh) => `A ${p.wave ? 'sin' : 'cos'} ${fmt(p.fa)} Hz  ·  B ${p.wave === 2 ? 'sin' : 'cos'} ${fmt(p.fb)} Hz  ·  ${fmt(p.peak)} V  ·  ${zh ? '采样率' : 'Sampling'} ${fmt(p.rate)} Hz`,
    hint: ['拖竖线换一对样点，拖上方的刻度改变采样率。', 'Drag the line to another pair of samples. Drag the top scale for the sample rate.'],
    frame: sampleFrame, note: (p, _, zh) => aliasReason(p, zh),
    math: [tex `t_n=n/f_s,\quad x[n]=x(t_n)`, tex `\cos(2\pi kn-\theta)=\cos\theta,\quad k,n\in\mathbb Z`],
    source: 'MIT RES.6-007, Signals and Systems, Lecture 16 · https://ocw.mit.edu/courses/res-6-007-signals-and-systems-spring-2011/8708ec068ebdea2c4ee2f38fad39fb83_MITRES_6_007S11_lec16.pdf',
    forecast: {
        at: 'one', direct: true, label: 'B 在第 1 点的样值', en: 'B at sample 1', unit: 'V',
        scale: p => ({ min: -p.peak, max: p.peak, step: p.peak / 100, start: 0 }),
        read: p => aliasAt(p, 1)[1], explain: (p, _, zh) => aliasReason(p, zh),
    },
});
export function filterAt(p) {
    const gain = (f) => f < p.cut ? 1 : f > p.cut ? 0 : p.known ? p.edge : null;
    const apply = (f, a) => { const g = gain(f); return g === null ? null : g * a; };
    const a = apply(p.fa, p.a), b = apply(p.fb, p.b);
    const atEdge = p.fa === p.cut || p.fb === p.cut;
    // 横轴包含至少一个低频周期。频相差很远时只展示高频的 12 个周期。
    const seconds = Math.min(1 / Math.min(p.fa, p.fb), 12 / Math.max(p.fa, p.fb));
    const input = (s) => p.a * tone(p.fa * s) + p.b * tone(p.fb * s);
    const output = (s) => a === null || b === null ? null : a * tone(p.fa * s) + b * tone(p.fb * s);
    return { a, b, atEdge, seconds, input, output, ga: gain(p.fa), gb: gain(p.fb) };
}
const filterTime = (p, t) => filterAt(p).seconds * clamp(t / 5);
function filterNote(p, zh) {
    const s = filterAt(p);
    if (s.a === null || s.b === null)
        return zh ? `${fmt(p.cut)} Hz 正好在截止点。题目只给了两侧的增益，这一点还缺 H 的值。`
            : `The ${fmt(p.cut)} Hz tone is right on the cutoff. The rules on either side leave H there unspecified.`;
    if (s.atEdge)
        return zh ? `截止点按题给增益 ${fmt(p.edge)} 计算。只给两侧的规则时，不能自己补这个值。`
            : `The gain at cutoff is specified as ${fmt(p.edge)}. Neither adjacent interval determines it.`;
    if (s.ga === s.gb)
        return s.ga ? (zh ? '两个分量都在通带，输出与输入重合。' : 'Both components pass. The output coincides with the input.')
            : (zh ? '两个分量都在阻带，稳态输出为 0。' : 'Both components are blocked. The steady output is zero.');
    return zh ? '每个分量乘自己频率处的增益。看输出里还剩哪一个周期。' : 'Multiply each component by the gain at its own frequency. Which period remains?';
}
const tonefilter = lab({
    cue: /理想.{0,14}低通|低通滤波.{0,14}(?:分量|截止|增益)|理想滤波器.{0,10}低通|ideal (?:lti )?low[- ]?pass|low[- ]?pass (?:gain|filter).{0,25}tones?/i,
    title: ['理想低通滤波', 'Ideal low-pass filter'],
    why: ['频率刚好压在截止线上，这一项能通过多少？', 'What gets through exactly at cutoff?'],
    assume: ['稳态。两条不同频率的零初相余弦，用单边峰值表示。截止点内增益 1，外侧 0。截止点另给实增益。',
        'Two distinct zero-phase cosines in steady state. Single-sided peak amplitudes. Real gain 1 below cutoff, 0 above. Set known=1 and edge only if specified.'],
    controls: [{ ...hz('cut', '截止频率', 'Cutoff', 150, 600, 5), crossing: (p) => p.fb },
        hz('fa', 'A 频率', 'A frequency', 100, 500), amplitude('a', 'A 峰值', 'A peak', 2),
        hz('fb', 'B 频率', 'B frequency', 300, 500), amplitude('b', 'B 峰值', 'B peak', 1),
        pick('known', '截止点增益', 'Gain at cutoff', [['未给出', 'Unknown'], ['已给出', 'Specified']]), ctl('edge', '若已给出，取值', 'If specified, gain', 0, 1, .5, .05)],
    constraints: (p, zh) => p.fa === p.fb ? [zh ? 'A 和 B 同频。先把两个同相振幅相加，再按一个分量计算。' : 'Equal frequencies. Add the in-phase amplitudes first and treat them as one tone.'] : [],
    fields: [['outA', 'A 输出峰值', 'A output peak', 'V'], ['outB', 'B 输出峰值', 'B output peak', 'V'],
        ['atA', 'A 增益', 'Gain A'], ['atB', 'B 增益', 'Gain B'], ['input', '输入', 'Input', 'V', 5], ['output', '稳态输出', 'Steady output', 'V', 5], ['time', '信号时刻', 'Signal time', 'ms', 6]],
    inline: ['outA', 'outB', 'atA', 'atB'],
    data: (p, t, zh) => {
        const s = filterAt(p), dt = filterTime(p, t), unknown = zh ? '待给定' : 'unspecified';
        return [s.a ?? unknown, s.b ?? unknown, s.ga ?? unknown, s.gb ?? unknown, s.input(dt), s.output(dt) ?? unknown, dt * 1000];
    },
    frame: (p, t) => 't = ' + fmt(filterTime(p, t) * 1000, 5) + ' ms',
    marks: () => [stop('start', '起点', 'Start', 0), stop('quarter', '¼ 窗口', '¼ window', 1.25), stop('middle', '½ 窗口', '½ window', 2.5), stop('end', '窗口末', 'End', 5)],
    duration: 5, compare: p => p.fa === p.fb ? { ...p, fb: p.fb > 5e6 ? p.fb / 2 : p.fb * 2 }
        : { ...p, cut: p.cut >= Math.max(p.fa, p.fb) ? (p.fa + p.fb) / 2 : Math.min(1e7, Math.max(p.fa, p.fb) * 1.2) },
    primary: 'cut', hint: ['左右拖动截止线，停在任一条谱线上，检查题目有没有给边界值。', 'Move the cutoff onto either tone. Check whether the gain there was specified.'],
    note: (p, _, zh) => filterNote(p, zh),
    math: [tex `A_{\rm out}(f)=A_{\rm in}(f)\,H(f)`, tex `H(f)=1\ (|f|<f_c),\qquad H(f)=0\ (|f|>f_c)`],
    source: 'MIT 6.02, Ch. 12, Frequency Response of LTI Systems · https://ocw.mit.edu/courses/6-02-introduction-to-eecs-ii-digital-communication-systems-fall-2012/43ab3e7240ebab8bbdcde3a8601abdac_MIT6_02F12_chap12.pdf',
});
export const models = { aliaspair, tonefilter };
//# sourceMappingURL=signals.js.map