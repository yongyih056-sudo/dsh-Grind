import { domain } from '../physics/controls.js';
import { lab, ctl, pick, stop, tex, fmt } from './lab-kit.js';
import { matrix } from './spectrum-matrix.js';
// M07. 只计非零的奇次谐波。导数在 sin(2nx)=0 处变号，直接取第一个极大值，不能从屏幕像素读峰。
export function partial(n, x) {
    let sum = 0;
    for (let m = 1; m < 2 * n; m += 2)
        sum += Math.sin(m * x) / m;
    return sum * 4 / Math.PI;
}
export function squareSum(p, t) {
    const n = Math.min(p.terms, 1 + Math.floor((p.terms - 1) * t / 5 + 1e-10));
    const x = Math.PI / (2 * n), high = partial(n, x);
    return { n, x, high, percent: 50 * (high - 1) };
}
const harmonicAt = (p, n) => p.terms === 1 ? 0 : 5 * (Math.min(n, p.terms) - 1) / (p.terms - 1);
// M08. 对称矩形脉冲的连续变换。相位用周数，绝不能把 Hz 当角频率。
export function pulseAt(width, amplitude, f) {
    const x = f * width;
    if (x === 0)
        return amplitude * width;
    if (Number.isInteger(x))
        return 0;
    return amplitude * width * Math.sin(Math.PI * x) / (Math.PI * x);
}
export function pulse(p, t) {
    const w = p.width, a = p.height, f = (t / 2) / w;
    return { w, a, f, value: pulseAt(w, a, f), zero: a ? 1 / w : null, dc: w * a };
}
export const models = {
    gibbs: lab({
        inline: ['x', 'high', 'over', 'n'],
        title: ['傅里叶级数与吉布斯现象', 'Fourier series and the Gibbs phenomenon'],
        cue: /傅里叶级数|方波(?:展开|叠加|合成|过冲)|吉布斯现象|fourier series|gibbs (?:phenomenon|overshoot)|square wave synthesis/i,
        why: ['方波从 −1 跳到 1。加到很多项，跳变旁边的峰会降到 1 吗？', 'A square wave jumps from −1 to 1. Will enough terms bring the nearby peak down to 1?'],
        controls: [domain(ctl('terms', '奇次项数', 'Odd terms', 1, 32, 16, 1, '', true), 1, 128, 'number of odd harmonics resolved in the plot'),
            pick('zoom', '放大跳变处', 'View', [['整段', 'Overview'], ['看近处', 'Local']])],
        duration: 5, compare: ['terms', 4, 16],
        fields: [['high', '右侧首峰高度', 'First positive peak', '', 5], ['n', '已加项数', 'Terms'], ['x', '峰的位置', 'First peak x', 'rad', 5], ['over', '过冲占跳幅', 'Fraction of jump', '%', 3]],
        data: (p, t) => { const a = squareSum(p, t); return [a.high, a.n, a.x, a.percent]; },
        frame: (p, t) => squareSum(p, t).n + ' / ' + p.terms,
        marks: p => [stop('one', '第 1 项', 'One term', 0), ...(p.terms > 4 ? [stop('four', '前 4 项', 'Four terms', harmonicAt(p, 4))] : []), stop('end', '最后一项', 'Last term', 5)],
        forecast: { at: 'end', label: '首峰高度', en: 'First peak height', unit: '', direct: true,
            scale: () => ({ min: 0, max: 1.6, step: .01, start: 1 }), read: p => squareSum(p, 5).high,
            explain: (p, _, zh) => {
                const a = squareSum(p, 5);
                return zh ? `首峰在 ${fmt(a.x, 4)} rad。比平台高出的部分约占跳幅的 ${fmt(a.percent, 2)}%。加项让峰靠近跳变。` :
                    `The first peak is at ${fmt(a.x, 4)} rad. Its excess is ${fmt(a.percent, 2)}% of the jump. More terms move the peak inward.`;
            } },
        given: (p, zh) => zh ? `从 −1 跳到 1，取前 ${p.terms} 个奇次项。` : `The wave jumps from −1 to 1. Use ${p.terms} odd terms.`,
        hint: ['拖峰改变已加的项数。切到近处，横轴随首峰一起缩放。', 'Drag the peak to change the number of terms. Local view rescales x with the peak.'],
        note: ['每项在跳变点都取 0。过冲约占跳幅的 9% 是多项时的极限，峰所在的区域一直变窄。', 'At the jump every term is zero. The excess tends to about 9% of the jump in an ever narrower region.'],
        assume: ['周期 2π 的对称方波，峰值为 1，谷值为 −1。只画原点附近。横坐标为弧度，画面按非零项数推进。', 'Symmetric ±1 square wave of period 2π. Local detail around zero in radians. Clock counts nonzero terms.'],
        math: [tex `S_n(x)=\tfrac4\pi\sum_{j=1}^n\frac{\sin((2j-1)x)}{2j-1}`, tex `x_{\rm peak}=\pi/(2n)`],
        source: 'MIT 18.03SC · Gibbs’ Phenomenon',
    }),
    pulsewidth: lab({
        inline: ['value', 'first', 'freq'],
        title: ['傅里叶变换与矩形脉冲', 'Fourier transform of a rectangular pulse'],
        cue: /傅里叶变换|矩形脉冲|时域[与和]频域|脉冲宽度与带宽|fourier transform|rectangular pulse|time and frequency domains/i,
        why: ['把一段恒定电压的持续时间减半，频谱中间那一瓣也会变窄吗？', 'Does a shorter pulse give a narrower main lobe?'],
        controls: [domain(ctl('width', '脉冲宽度 T', 'Pulse width T', .2, 4, 1, .05, 's'), 1e-6, 1e5, 'positive finite duration in seconds'),
            domain(ctl('height', '脉冲电压', 'Amplitude', -3, 3, 1, .1, 'V'), -1e6, 1e6),
            pick('sides', '频率范围', 'Frequency range', [['只看非负频率', 'Nonnegative'], ['看左右两侧', 'Both signs']])],
        duration: 4, primary: 'width', compare: p => ({ ...p, width: p.width >= 2e-6 && p.width !== .5 ? p.width / 2 : p.width * 2 }),
        fields: [['value', '实频谱', 'Real spectrum', 'V·s', 5], ['freq', '当前频率', 'Frequency', 'Hz', 6],
            ['first', '首个正零点', 'First positive zero', 'Hz', 6], ['dc', '频率为 0 时', 'At zero frequency', 'V·s', 6]],
        data: (p, t) => { const a = pulse(p, t); return [a.value, a.f, a.zero ?? '—', a.dc]; },
        marks: () => [stop('dc', '零频率', 'DC', 0), stop('half', '半个周期', 'Half cycle', 1), stop('first', '整整 1 周', 'One cycle', 2), stop('second', '整整 2 周', 'Two cycles', 4)],
        frame: (p, t) => fmt(pulse(p, t).f, 5) + ' Hz',
        hint: ['拖脉冲右边缘改宽度，或拖频谱上的点。看第 1 个零点。', 'Drag the right edge of the pulse or scrub the spectrum. Watch its first zero.'],
        note: (p, t, zh) => !p.height ? (zh ? '电压是 0，所有频率分量都为 0。' : 'Zero amplitude gives zero at all frequencies.') :
            p.sides ? (zh ? '左右第 1 个零点分别在 −1/T 和 1/T，主瓣全宽为 ' + fmt(2 / p.width, 6) + ' Hz。' : 'The first nulls at −1/T and 1/T enclose a main lobe ' + fmt(2 / p.width, 6) + ' Hz wide.') :
                zh ? '同样宽的时间窗内，频率乘持续时间正好是非零整数时，余弦的正负面积抵消。' : 'At a nonzero whole number of cycles across the pulse, positive and negative cosine areas cancel.',
        caption: ['下图画实部，负瓣保留。可切换到双边频谱，横轴单位 Hz。', 'Signed real spectrum in Hz. Switch to both signs to see the full main lobe.'],
        assume: ['脉冲以 0 为中心，区间外电压为 0。连续傅里叶变换，频谱为实偶函数。首零点标记主瓣半宽，不代表频谱到此截止。', 'Centered pulse, zero outside. Continuous transform, real and even. Width in seconds. Use sides=1 to see both nulls. First null 1/T, full main lobe 2/T for a nonzero pulse.'],
        math: [tex `X(f)=\int_{-T/2}^{T/2}Ae^{-2\pi ift}\,dt`, tex `X(f)=AT\frac{\sin(\pi fT)}{\pi fT},\quad X(0)=AT`],
        source: 'Ohio University · Fourier Transform of a Rectangular Pulse',
    }),
    ...matrix,
};
//# sourceMappingURL=spectrum.js.map