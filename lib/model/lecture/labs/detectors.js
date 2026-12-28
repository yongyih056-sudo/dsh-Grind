import { sinRad } from '../physics/angles.js';
import { lab, pick, ctl, stop, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
import { draws } from './statistics.js';
import { photonPairs } from './detectors-cms.js';
import { materials } from './detectors-materials.js';
// 高能物理常用单位。动量 GeV/c，弯曲半径 m，磁感应强度 T。一次螺旋的横截面。
export function trajectory(p, t) {
    const B = p.magnet, pt = p.pt, radius = B ? pt / (.299792458 * B) : null;
    const hit = radius === null || 2 * radius >= 2;
    const arc = radius === null ? 2 : hit ? 2 * radius * Math.asin(1 / radius) : 2 * Math.PI * radius;
    const length = arc * t / 6;
    const xy = (s, q = 1) => {
        if (radius === null)
            return { x: s, y: 0 };
        return { x: radius * Math.sin(s / radius), y: -q * 2 * radius * Math.sin(.5 * s / radius) ** 2 };
    };
    return { radius, hit, length, xy, here: xy(length) };
}
export function diphoton(i) {
    const [p1, e1, a1, p2, e2, a2] = photonPairs[i];
    const mass = Math.sqrt(2 * p1 * p2 * (Math.cosh(e1 - e2) - Math.cos(a1 - a2)));
    return { p1, e1, a1, p2, e2, a2, mass };
}
export function spectrum(p, t) {
    const real = p.view === 1, signal = !!p.signal, u = draws(p.seed), n = real ? 10 : 1500;
    const events = Array.from({ length: n }, (_, i) => real ? diphoton(i).mass : 100 + 50 * u());
    const background = events.slice();
    if (!real && signal)
        for (let i = 0; i < 180; i++) {
            const m = 125 + 1.5 * Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
            events.push(m);
        }
    const bins = (data, limit) => {
        const out = Array(50).fill(0);
        data.slice(0, limit).forEach(x => { const j = Math.floor(x - 100); if (j >= 0 && j < 50)
            out[j] = out[j] + 1; });
        return out;
    };
    const now = Math.floor(n * t / 6 + 1e-10), extra = real || !signal ? 0 : Math.floor(180 * t / 6 + 1e-10);
    const counts = bins([...background.slice(0, now), ...events.slice(n, n + extra)], now + extra);
    const full = bins(events, events.length), base = bins(background, now);
    const window = counts.slice(22, 28).reduce((s, v) => s + v, 0);
    return { counts, base, window, max: Math.max(...full), total: now + extra, event: diphoton(p.event - 1) };
}
export function oscillation(p, t) {
    const L = p.distance, rate = 1.267 * Math.abs(p.splitting) / p.energy;
    const amp = sinRad(Math.PI * p.angle / 90) ** 2, km = L * t / 6;
    const probability = (s) => amp * sinRad(s * rate) ** 2;
    const other = probability(km), first = rate && amp ? Math.PI / (2 * rate) : null;
    return { L, km, rate, amp, first, other, same: 1 - other, probability };
}
export const models = {
    ...materials,
    chamber: lab({
        cue: /探测器.{0,4}径迹|粒子(?:径迹|探测器|加速器)|加速器与探测器|不变质量|双光子|希格斯.{0,5}探测|particle detector|invariant mass|diphoton|particle tracks?|particle accelerator/i,
        title: ['粒子探测器、径迹与不变质量', 'Particle tracks and invariant mass'],
        why: ['在探测器里看到两个光子，能直接看见希格斯的轨迹吗？峰集中在 125 GeV 就够了吗？', 'Two photons in a detector. Can you see a Higgs track? Is clustering near 125 GeV enough?'],
        controls: [pick('view', '观察', 'View', [['带电径迹', 'Tracks'], ['CMS 候选', 'CMS pairs'], ['模拟质量谱', 'Simulation']], 1),
            domain(ctl('pt', '带电粒子横动量', 'Track pT', .2, 8, 1.2, .1, 'GeV/c'), .001, 1e6, 'positive transverse momentum'),
            domain(ctl('magnet', '垂直磁场', 'Field out of plane', 0, 6, 2, .1, 'T'), 0, 1e3),
            ctl('event', 'CMS 记录序号', 'CMS record', 1, 10, 1, 1, '', true),
            pick('signal', '模拟信号', 'Simulated signal', [['只看背景', 'Background'], ['加信号', 'Add peak']], 1),
            domain(ctl('seed', '模拟种子', 'Simulation seed', 1, 256, 19, 1, '', true), 0, 4294967295)],
        duration: 6, compare: p => p.view === 0 ? { ...p, pt: p.pt === 2.4 ? 1.2 : 2.4 } : p.view === 1 ? { ...p, event: p.event % 10 + 1 } : { ...p, signal: 1 - p.signal },
        fields: [['mass', '选中双光子质量', 'Selected pair mass', 'GeV', 6], ['radius', '径迹半径', 'Track radius', 'm', 6],
            ['events', '已填事件', 'Binned events', '', 0], ['window', '122 至 128 GeV 内', 'In [122,128) GeV', '', 0],
            ['pt1', '光子 1 横动量', 'Photon 1 pT', 'GeV', 4], ['pt2', '光子 2 横动量', 'Photon 2 pT', 'GeV', 4]],
        data: (p, t, zh) => {
            if (!p.view)
                return ['—', trajectory(p, t).radius ?? (zh ? '直线' : 'Straight'), '—', '—', '—', '—'];
            const a = spectrum(p, t), real = p.view === 1;
            return [real && t >= 3 ? a.event.mass : '—', '—', a.total, a.window, real ? a.event.p1 : '—', real ? a.event.p2 : '—'];
        },
        inline: ['mass', 'radius', 'events', 'window', 'pt1', 'pt2'],
        marks: () => [stop('start', '看输入', 'Inputs', 0), stop('middle', '算一半', 'Halfway', 3), stop('end', '核对结果', 'Check', 6)],
        hint: ['先看反号电荷如何弯曲。再点选 CMS 的一对光子，最后在同一批模拟背景里开关信号。', 'Compare opposite tracks, select a CMS photon pair, then switch a signal on and off against the same simulated background.'],
        note: (p, t, zh) => !p.view ? (trajectory(p, t).hit ? (zh ? '同向出发，电荷相反，曲率方向相反。横动量越大，弯曲半径越大。' : 'Opposite charges curve oppositely. Larger transverse momentum means a larger radius.') :
            (zh ? '回转直径小于 2 m，理想轨道碰不到外圈。' : 'The orbit diameter is below 2 m. It never reaches the outer ring.')) :
            p.view === 1 ? (zh ? '这 10 个候选事先按质量筛过。虚线从两处能量沉积反推光子方向。不能靠选过的样本证明有峰。' : 'These ten candidates were preselected by mass. Dashed rays infer photon directions from deposits. This selection cannot establish a peak.') :
                (zh ? '模拟里始终是同一批平坦背景。开关额外的 180 个事例，看哪些格子多出来。这不是 CMS 的统计结论。' : 'The toy background stays fixed. Switch 180 extra events on and off. Only the simulation changes.'),
        assume: ['带电示例为均匀垂直磁场、单位电荷、无能损，半径 2 m 窗口。CMS 仅有预选 10 对，光子无质量。模拟另取均匀背景 1500 条，峰为 125±1.5 GeV 的高斯抽样。', 'Uniform field, unit charges, no energy loss, 2 m detector. CMS has ten preselected massless pairs. Separate toy sample of 1500 flat events with optional Gaussian signal, μ 125, σ 1.5 GeV.'],
        caption: ['径迹画横截面。CMS 候选与模拟分开。每格 1 GeV，含左端。', 'Transverse view. CMS candidates and simulation kept separate. Bins 1 GeV, left inclusive.'],
        math: [tex `p_T=0.299792458\,B R`, tex `m^2=2p_{T1}p_{T2}(\cosh\Delta\eta-\cos\Delta\phi)`],
        source: 'CMS, T. McCauley, CERN Open Data 5209, CC0 1.0 · CERN How a detector works',
    }),
    neutrino: lab({
        cue: /^中微子$|中微子(?:振荡|振动|混合|变味)|neutrino (?:flavo[u]?r )?(?:oscillation|mixing|disappearance)/i,
        title: ['中微子振荡', 'Neutrino oscillations'],
        why: ['只数原来那一种中微子，远处几乎看不见了。再走一段，原来的比例能回来吗？', 'Very few neutrinos of the initial flavor remain. Can their fraction return farther along?'],
        controls: [domain(ctl('distance', '基线长度 L', 'Baseline L', 0, 2000, 500, 10, 'km'), 0, 1e7),
            domain(ctl('energy', '中微子能量 E', 'Energy E', .1, 10, 1, .1, 'GeV'), 1e-6, 1e6, 'ultrarelativistic neutrino energy in GeV'),
            domain(ctl('splitting', '质量平方差 Δm²', 'Mass squared difference', 0, .005, .0025, .0001, 'eV²'), -100, 100),
            ctl('angle', '混合角 θ', 'Mixing angle', 0, 90, 45, 1, '°')],
        duration: 6, compare: ['energy', 2, 1],
        fields: [['survive', '原味概率', 'Initial flavor', '%', 5], ['change', '另一味概率', 'Other flavor', '%', 5],
            ['km', '已走距离', 'Distance', 'km', 6], ['first', '首次转化极大', 'First maximum', 'km', 6]],
        data: (p, t) => { const a = oscillation(p, t); return [100 * a.same, 100 * a.other, a.km, a.first ?? '—']; },
        inline: ['survive', 'change', 'km'],
        marks: p => {
            const k = oscillation(p, 6), x = k.first;
            return [stop('start', '源头', 'Source', 0), ...(x && x < k.L ? [stop('first', '首次最低', 'First minimum', 6 * x / k.L)] : []),
                ...(x && 2 * x < k.L ? [stop('back', '首次恢复', 'First return', 12 * x / k.L)] : []), stop('end', '探测器', 'Detector', 6)];
        },
        forecast: { at: 'end', label: '探测器处原味概率', en: 'Initial flavor at detector', unit: '%', direct: true,
            read: (p, t) => 100 * oscillation(p, t).same, scale: () => ({ min: 0, max: 100, step: .1, start: 50 }),
            explain: (_, __, zh) => zh ? '两种味的概率相加仍为 100%。再走一段，原来的那一种可以重新增多。' : 'The two probabilities still add to 100%. The initial fraction can rise again with distance.' },
        given: (p, zh) => (zh ? '真空双味近似，距离 ' : 'Two flavors in vacuum. L = ') + p.distance + ' km, E = ' + p.energy + ' GeV, Δm² = ' + p.splitting + ' eV², θ = ' + p.angle + '°.',
        hint: ['标出原来那种的比例。拖距离，或把能量加倍，追踪两个概率的和与第一次低谷。', 'Mark the survival fraction. Drag distance or double energy. Follow the sum and the first minimum.'],
        note: (p, t, zh) => oscillation(p, t).first ? (zh ? '相位由距离除以能量决定。原味概率变小，另一种就按相同的量增大。' : 'Phase depends on distance divided by energy. One probability rises by precisely what the other loses.') :
            (zh ? '没有质量平方差或没有混合时，不会发生转化。' : 'Zero splitting or no mixing leaves the initial flavor unchanged.'),
        assume: ['真空、双味、单能、超相对论性且相干。不含物质效应、吸收和探测效率。1.267 为单位换算近似。', 'Two flavors, coherent monoenergetic relativistic beam in vacuum. No matter effect, absorption or detector inefficiency. Rounded conversion factor 1.267.'],
        caption: ['曲线画概率，距离代替时间。区间太长时只画当前附近的 2 个周期。', 'Probability versus distance. Long intervals show two nearby periods.'],
        math: [tex `P_{a\to b}=\sin^2(2\theta)\sin^2(1.267\Delta m^2L/E)`, tex `P_{a\to a}=1-P_{a\to b}`],
        source: 'PDG, two-neutrino mixing approximation and vacuum oscillations',
    }),
};
//# sourceMappingURL=detectors.js.map