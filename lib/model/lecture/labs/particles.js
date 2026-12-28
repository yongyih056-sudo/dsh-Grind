import { lab, pick, ctl, stop, tex } from './lab-kit.js';
import { sinRad, cosRad } from '../physics/angles.js';
import { domain } from '../physics/controls.js';
import { checks } from './particles-checks.js';
export function fieldOscillator(p) {
    const k = p.mode, n = p.quanta, N = 8;
    const grid = Array.from({ length: N }, (_, i) => i + 1);
    const omega = (m) => Math.hypot(p.mass, 2 * Math.sin(m * Math.PI / (2 * (N + 1))));
    const profile = grid.map(j => k * j % (N + 1) === 0 ? 0 : Math.sqrt(2 / (N + 1)) * Math.sin(k * j * Math.PI / (N + 1)));
    const freq = omega(k), excess = profile.map(u => n * u * u / freq);
    const vacuum = grid.map(j => grid.reduce((s, m) => s + Math.sin(m * j * Math.PI / (N + 1)) ** 2 / ((N + 1) * omega(m)), 0));
    return { grid, k, n, profile, freq, excess, vacuum, total: excess.map((v, i) => v + vacuum[i]), energy: n * freq, frequencies: grid.map(omega) };
}
export const me = .51099895, mu = 105.6583755;
// e− e+ → γ* → μ− μ+。可换成故意接错的一条外线，先检验两端再谈角度。
export function vertices(p) {
    const e = p.beam, left = p.incoming, right = p.outgoing, theta = p.theta * Math.PI / 180;
    const incoming = ['e⁺', 'e⁻', 'μ⁺'][left], outgoing = ['μ⁺', 'μ⁻', 'e⁺'][right];
    const ein = [[-1 + 1, 0, 0], [-2, 2, 0], [0, 1, -1]][left];
    const eout = [[0, 0, 0], [-2, 0, 2], [0, -1, 1]][right];
    const L = ein.every(x => !x), R = eout.every(x => !x), enough = e >= mu;
    const virtual = L ? (2 * e) ** 2 : null, allowed = L && R && enough;
    const mom = allowed ? Math.sqrt((e - mu) * (e + mu)) : null;
    return { incoming, outgoing, L, R, ein, eout, enough, virtual, allowed, mom, theta, cm: e * 2,
        px: mom === null ? null : mom * cosRad(theta), py: mom === null ? null : mom * sinRad(theta) };
}
export const mz = 91.1876, alphaZ = .118, beta = 23 / 3;
export const runningAt = (alpha, q) => 1 / (1 / alpha + beta * Math.log(q / mz) / (2 * Math.PI));
export function scaleRun(p, t) {
    const a = p.alpha, q = t <= 0 ? mz : t >= 6 ? p.scale : mz * (p.scale / mz) ** (t / 6);
    const value = runningAt(a, q);
    return { q, value, change: 100 * (value / a - 1), slope: -beta * value ** 2 / (2 * Math.PI) };
}
export const models = {
    ...checks,
    fieldmode: lab({
        cue: /场的?量子化|量子化的?场|量子场论|自由标量场|二次量子化|quantum field theory|field quanti[sz]ation|quanti[sz](?:ing|ation of) (?:a |the )?(?:free |scalar )*field|free scalar field/i,
        title: ['场的量子化与振动模式', 'Field quantization and normal modes'],
        why: ['给一个模式添 1 个量子，能指着某个格点说那一颗就在这里吗？', 'Add a quantum to a mode. Can you point to one grid site and say the particle lives there?'],
        controls: [ctl('mode', '模式编号 k', 'Mode k', 1, 8, 3, 1, '', true), domain(ctl('quanta', '该模式占据数 n', 'Occupation n', 0, 8, 1, 1, '', true), 0, 1e6),
            domain(ctl('mass', '质量参数 m', 'Mass parameter', 0, 3, 1, .1), 0, 1000), ctl('site', '看格点 j', 'Probe site j', 1, 8, 2, 1, '', true)],
        duration: 6, compare: ['quanta', 0, 1],
        fields: [['energy', '高于真空的能量', 'Energy above vacuum', '', 6], ['omega', '角频率', 'Angular frequency', '', 6],
            ['extra', '该点新增方差', 'Added local variance', '', 6], ['vacuum', '该点真空方差', 'Local vacuum variance', '', 6], ['mean', '该点场均值', 'Local field mean', '', 0]],
        data: (p, t) => { const a = fieldOscillator(p), j = p.site - 1; return [t >= 4 ? a.energy : '—', t >= 2 ? a.freq : '—', t >= 6 ? a.excess[j] : '—', a.vacuum[j], 0]; },
        inline: ['energy', 'omega', 'extra'],
        marks: () => [stop('start', '8 个格点', 'Eight sites', 0), stop('mode', '选正弦模式', 'Mode', 2), stop('add', '增加量子', 'Add quanta', 4), stop('end', '各处方差', 'Local variance', 6)],
        hint: ['点频率柱换模式，点格点看方差。比较 n=0 和 n=1，找出新增方差为 0 的节点。', 'Choose a frequency bar and probe sites. Compare n=0 and 1 and locate nodes with zero added variance.'],
        note: (p, t, zh) => t < 4 ? (zh ? '格点彼此耦合。换到这 8 个正弦模式，每个模式才各自像一个独立振子。' : 'The sites are coupled. In the sine basis each of the eight modes behaves as an independent oscillator.') :
            (zh ? '数态中场的平均值仍为 0。加一个量子增加整支模式的能量，各点涨落的增量按模式振幅的平方分布。' : 'The field mean stays zero in a number state. One quantum adds energy to a whole mode. Added local variance follows its squared profile.'),
        assume: ['一维自由实标量场的 8 点格子，两端固定为 0。ℏ、格距和波速取 1。只激发选中模式的数态，能量扣除全部零点能。', 'Eight-site free real scalar field with fixed zero ends. ℏ, spacing and speed set to one. Excite a single mode in a number state. Vacuum energy subtracted.'],
        caption: ['曲线是模式形状，柱是方差。都不表示粒子轨迹。', 'Mode shapes and field variances. No particle trajectories.'],
        math: [tex `\omega_k^2=m^2+4\sin^2(k\pi/18)`, tex `u_{jk}=\sqrt{2/9}\sin(jk\pi/9)`, tex `\Delta E=n\omega_k,\quad\Delta\langle\phi_j^2\rangle=n u_{jk}^2/\omega_k`],
        source: 'Tong, Cambridge Quantum Field Theory 2, free fields · fixed-end lattice discretization',
    }),
    vertex: lab({
        cue: /费曼图|费因曼图|量子电动力学顶点|虚光子|feynman diagram|qed vert(?:ex|ices)|virtual photon/i,
        title: ['费曼图和电磁顶点', 'Feynman diagrams and QED vertices'],
        why: ['两端总电荷一样，能把任意 2 条带电线接到同一个光子顶点吗？', 'With equal total charge on both sides, can any two charged lines meet a photon vertex?'],
        controls: [pick('incoming', '左下外线', 'Incoming lower line', [['e⁺', 'e⁺'], ['e⁻', 'e⁻'], ['μ⁺', 'μ⁺']], 2),
            pick('outgoing', '右下外线', 'Outgoing lower line', [['μ⁺', 'μ⁺'], ['μ⁻', 'μ⁻'], ['e⁺', 'e⁺']]),
            domain(ctl('beam', '每束能量', 'Energy per beam', 1, 300, 125, 1, 'MeV'), me, 1e6, 'beam total energy must include the electron rest mass'),
            ctl('theta', 'μ⁻ 出射角', 'μ⁻ angle', 0, 180, 60, 1, '°')],
        duration: 6, compare: ['incoming', 0, 2],
        fields: [['valid', '顶点和能量都满足', 'Vertices and energy both fit'], ['energy', '质心能量', 'CM energy', 'MeV', 5],
            ['virtual', '内线四动量平方', 'Virtuality', 'MeV²', 4], ['mom', '出射动量大小', 'Outgoing momentum', 'MeV', 6], ['px', 'μ⁻ 纵向动量', 'Longitudinal μ⁻', 'MeV', 6], ['py', 'μ⁻ 横向动量', 'Transverse μ⁻', 'MeV', 6],
            ['left', '左顶点能否接通', 'Left vertex allowed'], ['right', '右顶点能否接通', 'Right vertex allowed']],
        data: (p, t, zh) => {
            const a = vertices(p), test = (start, ok) => t < start ? '—' : ok ? zh ? '是' : 'Yes' : zh ? '否' : 'No';
            return [test(6, a.allowed), a.L ? a.cm : '—', t >= 2 ? a.virtual ?? '—' : '—',
                t >= 6 ? a.mom ?? '—' : '—', t >= 6 ? a.px ?? '—' : '—', t >= 6 ? a.py ?? '—' : '—', test(2, a.L), test(4, a.R)];
        },
        inline: ['valid', 'virtual', 'mom', 'left', 'right'],
        marks: () => [stop('start', '接外线', 'External legs', 0), stop('left', '查左顶点', 'Left vertex', 2), stop('right', '查右顶点', 'Right vertex', 4), stop('end', '算出射动量', 'Momenta', 6)],
        hint: ['点下方两条外线换粒子。两端接对后，拖动动量方向，核对虚光子的四动量平方。', 'Tap the lower legs. Once both vertices fit, drag a momentum direction and check the virtuality.'],
        note: (p, t, zh) => {
            const a = vertices(p), v = !a.L ? a.ein : !a.R ? a.eout : null;
            if (v)
                return v[0] ? (zh ? '同号两条线留下净电荷。光子不带电，接不住。' : 'A like-sign pair leaves net charge. A photon carries none.') :
                    (zh ? '电荷相抵，电子和 μ 子却接不到同一条 QED 费米子线上。换成同种粒子与反粒子。' : 'Charges cancel, but a QED fermion line cannot change from electron to muon. Use a matching antiparticle.');
            if (!a.enough)
                return zh ? '顶点可以接，能量还不到一对 μ 子的静能。' : 'Vertices fit, but there is insufficient energy for a muon pair.';
            return zh ? '图线只记连接。质心系总三动量为 0，内线 q² 大于 0。真正的出射方向要看旁边的动量图。' : 'Lines encode connections. In the CM frame total three-momentum vanishes and q² is positive. Read actual directions from the momentum plot.';
        },
        assume: ['树级 QED 的单虚光子通道，等能正负电子束，c=1。错接线只验顶点。合法时给一组出射动量，不算概率或截面。', 'Tree-level single virtual photon, equal incident e± energies, c=1. Invalid legs used for vertex checks only. Kinematics, no cross sections.'],
        caption: ['左边入射，右边出射。实线箭头记费米子流，虚光子内线不代表可见路径。', 'Incoming left, outgoing right. Arrows show fermion flow. The virtual line is not a track.'],
        math: [tex `q^2=(2E)^2,\quad p_\mu=\sqrt{E^2-m_\mu^2}`],
        source: 'UC Davis QFT I, electron positron annihilation · CODATA 2022 muon mass',
    }),
    running: lab({
        cue: /重整化(?:群)?|跑动耦合|强耦合常数|strong coupling constant|耦合常数的?跑动|渐近自由|running coupling|asymptotic freedom|renormali[sz]ation(?: group)?/i,
        title: ['重整化与跑动耦合', 'Renormalization and running coupling'],
        why: ['同一种强相互作用，换一个能量尺度，计算里还直接用原来的耦合常数吗？', 'If we probe the strong interaction at a different energy scale, can we keep the same coupling?'],
        controls: [domain(ctl('scale', '目标尺度 Q', 'Scale Q', 5, 170, 10, 1, 'GeV'), 5, 170, 'fixed five-flavor example between the bottom and top thresholds (5–170 GeV)'),
            domain(ctl('alpha', 'Z 标度的 αₛ', 'αₛ at Z', .105, .13, alphaZ, .001), .01, .15, 'one-loop comparison in the weak-coupling regime, reference value 0.01–0.15')],
        duration: 6, compare: ['scale', 160, 10],
        fields: [['coupling', '强耦合 αₛ', 'Strong coupling', '', 7], ['q', '当前尺度', 'Current scale', 'GeV', 5], ['change', '相对参考变化', 'Relative change', '%', 4],
            ['slope', '每单位 ln Q 的变化率', 'Slope vs ln Q', '', 6]],
        data: (p, t) => { const a = scaleRun(p, t); return [a.value, a.q, a.change, a.slope]; },
        inline: ['coupling', 'q', 'change'],
        marks: () => [stop('start', '从 Z 出发', 'Z scale', 0), stop('middle', '对数中点', 'Log midpoint', 3), stop('end', '目标尺度', 'Target scale', 6)],
        hint: ['沿对数横轴拖动标记，对照保持常数的虚线。换参考值和换探测尺度分开做。', 'Drag along the log axis. Compare with the fixed-value line. Vary the reference and the probe scale separately.'],
        note: (p, t, zh) => zh ? '固定 5 种活跃夸克时，一圈近似里 1/αₛ 随 ln Q 线性增加。把尺度调高，αₛ 变小。' : 'With five active flavors, one-loop 1/αₛ grows linearly with ln Q. A higher scale means a smaller coupling.',
        assume: ['一圈 QCD，固定 5 味。以 91.1876 GeV 为参考，默认 0.1180。5–170 GeV 内忽略阈值匹配和高圈修正，只看趋势。', 'One-loop QCD, five active flavors, 91.1876 GeV reference, default 0.1180. No threshold matching or higher loops in the 5–170 GeV illustration.'],
        caption: ['横轴为对数能标。播放表示换尺度，不是粒子随时间变弱。', 'Log energy scale. Playback changes the probe scale, not elapsed time.'],
        math: [tex `\alpha_s(Q)^{-1}=\alpha_s(M_Z)^{-1}+\frac{23}{6\pi}\ln(Q/M_Z)`],
        source: 'PDG 2024 Quantum Chromodynamics, 9.1 and 9.25 · PDG Z listing',
    }),
};
//# sourceMappingURL=particles.js.map