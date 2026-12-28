import { lab, ctl, stop, tex, pick } from './lab-kit.js';
import { digits, domain } from '../physics/controls.js';
import { interior } from './crossover-earth.js';
import { errors } from './crossover-errors.js';
const e0 = 8.8541878188e-12, e = 1.602176634e-19, mProton = 1.67262192595e-27;
export const minDebyeCount = 10;
export function screening(p, t) {
    const n = p.density, lambda = Math.sqrt(e0 * p.temperature / (n * e)) * 1000;
    const count = 4 * Math.PI * n * (lambda / 1000) ** 3 / 3;
    const r = p.probe * (t / 6), s = r / lambda;
    const ratio = Math.exp(-s), charge = (1 + s) * ratio;
    return { n, lambda, count, r, s, ratio, charge };
}
export function helix(p, t) {
    const omega = e * p.field * .001 / mProton, period = 2 * Math.PI / omega;
    const radius = 1e6 * p.across / omega, pitch = 1e6 * period * p.along;
    const at = (turns) => ({ x: radius * Math.cos(2 * Math.PI * turns), y: -radius * Math.sin(2 * Math.PI * turns), z: pitch * turns });
    return { at, omega, radius, pitch, now: at(t / 2), period: period * 1e6, time: t / 2 * period * 1e6 };
}
export function opening(p, t) {
    const ga = p.sodium, gb = p.potassium, cap = p.capacity, ea = p.ena, eb = p.ek, width = p.width;
    const sum = ga + gb, avg = sum ? (ga * ea + gb * eb) / sum : eb;
    const tau = sum ? cap / sum : null;
    const volts = (ms) => ms <= width ? eb + (avg - eb) * -Math.expm1(-ms * sum / cap) :
        eb + (avg - eb) * -Math.expm1(-width * sum / cap) * Math.exp(-(ms - width) * gb / cap);
    const ms = t / 3 * width, v = volts(ms), open = t <= 3;
    const na = open ? ga * (v - ea) : 0, k = gb * (v - eb), slope = -(na + k) / cap;
    return { ga, gb, ea, eb, cap, width, avg, tau, ms, volts, v, open, na, k, slope };
}
export function voltageAxis(p) {
    const low = Math.min(p.ena, p.ek), high = Math.max(p.ena, p.ek), pad = Math.max(10, .1 * (high - low));
    return { min: Math.floor((low - pad) / 10) * 10, max: Math.ceil((high + pad) / 10) * 10, start: p.ek, step: .1 };
}
export const models = {
    ...interior, ...errors,
    plasma: lab({
        cue: /等离子体|德拜屏蔽|德拜长度|磁约束|拉莫尔半径|\bplasma\b|debye (?:length|shielding|screening)|magnetic confinement|larmor radius/i,
        title: ['等离子体的德拜屏蔽与磁约束', 'Plasma, Debye shielding and magnetic confinement'],
        why: ['放入一个很小的正电荷，周围的电子会怎样重排？再加一片均匀磁场，粒子各个方向都跑不远了吗？', 'How do electrons rearrange around a small positive charge? Does a uniform magnetic field confine a particle in every direction?'],
        controls: [
            pick('kind', '实验', 'View', [['德拜屏蔽', 'Debye shielding'], ['磁场中的质子', 'Proton in B']]),
            domain(ctl('density', '电子数密度', 'Electron density', 1e15, 1e17, 1e16, 1e15, 'm⁻³'), 1, 1e25, 'positive classical electron number density in m⁻³'),
            domain(ctl('temperature', '电子热能 kT', 'Electron kT', .2, 10, 1, .1, 'eV'), 1e-3, 1e4, 'classical electron thermal energy in eV'),
            domain(ctl('probe', '探测距离', 'Probe radius', .01, 1, .1, .01, 'mm'), 1e-9, 1e10, 'positive radial distance in mm'),
            domain(ctl('field', '均匀磁场 B', 'Uniform B', .1, 25, 10, .1, 'mT'), 1e-6, 1e5, 'positive axial field so the cyclotron clock is defined'),
            domain(ctl('across', '垂直初速', 'Transverse speed', 0, 200, 10, 1, 'km/s'), 0, 10000, 'nonrelativistic transverse speed'),
            domain(ctl('along', '沿场初速', 'Parallel velocity', -100, 100, 5, 1, 'km/s'), -10000, 10000, 'signed nonrelativistic axial velocity')
        ],
        constraints: (p, zh) => !p.kind && screening(p, 0).count < minDebyeCount ? [zh ? '德拜球里平均不到 10 个电子。这里的弱耦合近似要求球内有足够多的粒子。升高电子热能或降低密度。' : 'Weak-coupling screening needs many particles per Debye sphere. The illustration requires at least 10.'] : [],
        duration: 6, primary: 'probe',
        compare: p => p.kind ? { ...p, along: p.along ? 0 : 5 } : { ...p, temperature: p.temperature < 2500 ? p.temperature * 4 : p.temperature / 4 },
        fields: [['charge', '球内净电荷 / 试探电荷', 'Enclosed / test charge', '%', 8], ['ratio', '电势 / 裸电势', 'Screened / bare potential', '%', 8],
            ['lambda', '德拜长度', 'Debye length', 'mm', 8], ['n', '德拜球平均电子数（无扰动）', 'Undisturbed count in Debye sphere', '', 6],
            ['radius', '回旋半径', 'Gyroradius', 'mm', 8], ['pitch', '一圈轴向位移', 'Axial shift per turn', 'mm', 8],
            ['z', '轴向位置', 'Axial position', 'mm', 8], ['time', '经过时间', 'Elapsed', 'µs', 7]],
        data: (p, t) => {
            if (p.kind) {
                const a = helix(p, t);
                return ['—', '—', '—', '—', a.radius, a.pitch, a.now.z, a.time];
            }
            const a = screening(p, t);
            return [100 * a.charge, 100 * a.ratio, a.lambda, a.count, '—', '—', '—', '—'];
        },
        inline: ['charge', 'ratio', 'lambda', 'radius', 'pitch', 'z'],
        marks: p => {
            if (p.kind)
                return [stop('start', '释放', 'Release', 0), stop('turn', '1 圈', 'One turn', 2), stop('end', '3 个周期', 'Three periods', 6)];
            const u = screening(p, 6).s;
            return [stop('start', '近处极限', 'Near limit', 0), ...(u > 1 ? [stop('debye', '1 个德拜长度', 'One Debye length', 6 / u)] : []), stop('end', '探测处', 'Probe', 6)];
        },
        frame: (p, t) => p.kind ? digits(helix(p, t).time, 5) + ' µs' : 'r = ' + digits(screening(p, t).r, 5) + ' mm',
        hint: ['横拖探针，比较球内净电荷和电势各剩多少。切到磁场，调沿场初速，分开看端面和侧面。', 'Drag the probe and compare residual charge with potential. In the magnetic view adjust axial speed and inspect end and side projections.'],
        note: (p, t, zh) => p.kind ? (zh ? '洛伦兹力垂直速度。磁场能让横向轨道弯回来，却没有沿场分量去刹住平行运动。' : 'The magnetic force turns the transverse motion but has no component to stop travel along the field.') :
            (zh ? '整体近似电中性。试探电荷周围出现电子过量。球包得越大，正负越接近抵消。电势比和球内净电荷比不同。' : 'A nearly neutral background develops a local electron excess. Larger spheres include more compensating charge. Potential and enclosed charge fall differently.'),
        assume: ['静态、均匀、固定离子背景，微弱试探电荷的线性屏蔽，球内电子数远大于 1。磁场图单独跟踪非相对论质子，忽略碰撞和电场。', 'Static linear response to a weak test charge, fixed uniform ion background and many electrons per Debye sphere. Separate nonrelativistic proton orbit without collisions or electric fields.'],
        caption: ['近场端点取极限。轨道画两个投影，径向与轴向各用一把尺。', 'Near endpoint is a limit. Orbit shown in two projections with separate axial and radial scales.'],
        math: [tex `\lambda_D^2=\varepsilon_0 kT_e/(n_e e^2),\quad s=r/\lambda_D`,
            tex `V/V_0=e^{-s},\quad Q(<r)/Q_0=(1+s)e^{-s}`, tex `\omega_c=eB/m_p,\quad r_L=v_\perp/\omega_c,\quad z=v_\parallel t`],
        source: 'Colorado PHYS 5150 Debye shielding · Yale Astrophysical Flows, plasma orbits',
    }),
    channelvoltage: lab({
        cue: /离子通道|膜电位|跨膜电流|钠通道|钾通道|反转电位|ion channels?|membrane (?:voltage|potential)|reversal potential/i,
        title: ['离子通道与膜电位', 'Ion channels and membrane potential'],
        why: ['钠通道一开，膜电位会立刻跳到钠的反转电位吗？电压不变时，两种离子就都不流了吗？', 'Does opening sodium channels instantly set voltage to the sodium reversal potential? Does constant voltage mean that both ion currents stop?'],
        controls: [
            domain(ctl('sodium', '开启时钠电导', 'Open Na conductance', 0, 1, .3, .01, 'mS/cm²'), 0, 1e3, 'nonnegative areal conductance'),
            domain(ctl('potassium', '钾电导', 'K conductance', 0, 1, .1, .01, 'mS/cm²'), 0, 1e3, 'nonnegative areal conductance'),
            domain(ctl('capacity', '比膜电容', 'Specific capacitance', .2, 3, 1, .1, 'µF/cm²'), .001, 1e3, 'positive capacitance per area'),
            domain(ctl('ena', '钠反转电位', 'Na reversal', 0, 100, 50, 5, 'mV'), -500, 500),
            domain(ctl('ek', '钾反转电位', 'K reversal', -125, 0, -90, 5, 'mV'), -500, 500),
            domain(ctl('width', '钠通道开启时长', 'Open interval', .5, 20, 5, .5, 'ms'), .001, 1e4, 'positive duration of the conductance step')
        ],
        duration: 6, compare: ['sodium', .1, .3],
        fields: [['voltage', '膜电位', 'Membrane voltage', 'mV', 5], ['na', '向外钠电流密度', 'Outward Na current', 'µA/cm²', 7],
            ['k', '向外钾电流密度', 'Outward K current', 'µA/cm²', 7], ['rate', '膜电位变化率', 'Voltage rate', 'mV/ms', 7],
            ['asymptote', '持续开启的稳态', 'Steady if held open', 'mV', 7], ['tau', '开启时常数', 'Open time constant', 'ms', 7]],
        data: (p, t) => { const a = opening(p, t); return [a.v, a.na, a.k, a.slope, a.tau ? a.avg : '—', a.tau ?? '—']; },
        inline: ['voltage', 'na', 'k'],
        marks: p => {
            const a = opening(p, 0);
            return [stop('start', '刚开', 'Just opened', 0), ...(a.tau && a.tau < a.width ? [stop('tau', '1 个时间常数', 'One time constant', 3 * a.tau / a.width)] : []),
                stop('close', '关闭前一刻', 'Before closure', 3), stop('end', '关闭之后', 'After closure', 6)];
        },
        frame: (p, t) => digits(opening(p, t).ms, 6) + ' ms',
        forecast: { at: 'close', label: '关闭前膜电位', en: 'Voltage before closure', unit: 'mV', direct: true, scale: voltageAxis,
            read: (p, t) => opening(p, t).v,
            explain: (p, t, zh) => zh ? '两路离子电流给膜电容充放电。电导决定趋向哪里，电容决定接近得多快。' : 'Both ion currents charge the membrane. Conductances set the target, and capacitance sets the timescale together with them.' },
        given: (p) => 'V₀ = Eₖ = ' + p.ek + ' mV, Eₙₐ = ' + p.ena + ' mV, gₖ = ' + p.potassium + ', gₙₐ = ' + p.sodium + ' mS/cm², C = ' + p.capacity + ' µF/cm², Δt = ' + p.width + ' ms',
        hint: ['拖电压曲线上的点，停在钠通道关闭前后。比较两股离子流的方向和大小。', 'Scrub the voltage dot across sodium channel closure. Compare the two currents in sign and magnitude.'],
        note: (p, t, zh) => zh ? '正号表示正电荷往外。两路电流可以反向抵消。通道关闭时电流能突变，膜电容的电压连续。' : 'Positive means outward. Ion currents can cancel. Current can jump on closure but voltage remains continuous.',
        assume: ['一小块等电位膜。初值 Eₖ，钾电导恒定，钠电导按时开关。反转电位固定，忽略其他通道、泵与空间传播。只算被动响应。', 'One isopotential patch starting at Eₖ. Constant K and switched Na conductance with fixed reversal potentials. No pumps, other channels or spatial propagation. Passive response only.'],
        caption: ['正离子方向按向外为正。箭长图内同尺，时间条覆盖 1 段开启和等长的关闭期。', 'Positive current points out. Arrows share one scale. Equal open and closed intervals.'],
        math: [tex `I_i=g_i(V-E_i),\quad C\dot V=-I_{\rm Na}-I_{\rm K}`,
            tex `V(t)=V_\infty+(V_0-V_\infty)e^{-t/\tau},\quad \tau=C/\sum g_i`],
        source: 'Neuronal Dynamics, EPFL, ch. 13.6 · Chicago, The Nerve Impulse, membrane capacitance',
    }),
};
//# sourceMappingURL=crossover.js.map