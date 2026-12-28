import { lab, pick, ctl, stop, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
import { draws } from './statistics.js';
// 12×12 的周期方格，每次从同一个种子回放。同一温度对比也消耗相同数目的随机数。
export const side = 12;
const sites = side ** 2;
const site = (x, y) => (x + side) % side + side * ((y + side) % side);
const adjacent = (i) => {
    const x = i % side, y = Math.floor(i / side);
    return [site(x + 1, y), site(x, y + 1), site(x - 1, y), site(x, y - 1)];
};
const neighbors = Array.from({ length: sites }, (_, i) => adjacent(i));
export function energy(s, h) {
    let total = 0;
    for (let i = 0; i < sites; i++) {
        const [a, b] = neighbors[i];
        total -= s[i] * (s[a] + s[b] + h);
    }
    return total;
}
export function cost(s, i, h) {
    return 2 * s[i] * (neighbors[i].reduce((v, j) => v + s[j], 0) + h);
}
export const criticalSpin = 2 / Math.log(1 + Math.SQRT2);
const chance = (delta, T) => delta <= 0 ? 1 : T === 0 ? 0 : Math.exp(-delta / T);
function simulate(p) {
    const rng = draws(p.seed), n = p.rounds, h = p.bias, T = p.temp;
    const s = Int8Array.from({ length: sites }, () => { const r = rng(); return p.start === 0 ? r < .5 ? 1 : -1 : p.start === 1 ? 1 : -1; });
    let mag = s.reduce((v, j) => v + j, 0), accept = 0;
    const snapshot = () => ({ spins: s.slice(), mag: mag / sites, accept, energy: energy(s, h) / sites });
    const rows = [snapshot()];
    for (let k = 0; k < n; k++) {
        for (let j = 0; j < sites; j++) {
            const i = Math.floor(rng() * sites), delta = cost(s, i, h), r = rng();
            if (r < chance(delta, T)) {
                mag -= 2 * s[i];
                s[i] = -s[i];
                accept++;
            }
        }
        rows.push(snapshot());
    }
    return rows;
}
const saved = new WeakMap();
export function lattice(p, t) {
    const key = [p.seed, p.rounds, p.bias, p.temp, p.start].join('/'), entry = saved.get(p);
    const rows = entry?.key === key ? entry.rows : simulate(p);
    if (entry?.key !== key)
        saved.set(p, { key, rows });
    const n = Math.min(p.rounds, Math.round(p.rounds * t / 8)), row = rows[n], i = p.probe, d = cost(row.spins, i, p.bias);
    return { rows, n, row, d, prob: chance(d, p.temp), near: neighbors[i] };
}
export const magnets = {
    ising: lab({
        inline: ['mag', 'change', 'prob'],
        cue: /伊辛|易辛模型|Ising (?:model|lattice|spin)|\bIsing\b|自旋相变|铁磁相变|自发磁化/i,
        title: ['伊辛模型与临界温度', 'Ising model and critical temperature'],
        why: ['外场为 0，单个自旋往上往下看似一样。邻居都朝上时，它还会随便翻吗？', 'No external field. Is a spin surrounded by upward neighbors as likely to flip as an isolated one?'],
        controls: [domain(ctl('temp', '温度 kBT/J₀', 'Temperature kBT/J₀', 0, 6, 1.6, .1), 0, 1e6),
            domain(ctl('bias', '外场 h/J₀', 'Field h/J₀', -2, 2, 0, .05), -1e4, 1e4),
            pick('start', '初态', 'Initial', [['随机', 'Random'], ['全向上', 'All up'], ['全向下', 'All down']]),
            domain(ctl('rounds', '扫描轮数', 'Sweeps', 1, 200, 60, 1, '', true), 1, 2000, 'up to 2000 sweeps stored for replay'),
            domain(ctl('seed', '种子', 'Seed', 1, 300, 17, 1, '', true), 0, 4294967295), ctl('probe', '观察格编号', 'Site', 0, 143, 65, 1, '', true)],
        duration: 8, compare: ['temp', 4, 1.6],
        fields: [['mag', '平均自旋', 'Mean spin', '', 5], ['e', '每格能量', 'Energy per site', 'J₀', 5],
            ['change', '所选格翻转代价', 'Flip cost', 'J₀', 5], ['prob', '若抽中则翻转', 'Accept if proposed', '%', 6], ['accepted', '已接受翻转', 'Accepted flips', '', 0]],
        data: (p, t) => {
            const a = lattice(p, t);
            return [a.row.mag, a.row.energy, a.d, 100 * a.prob, a.row.accept];
        },
        marks: p => [stop('start', '初态', 'Initial', 0), ...(p.rounds > 1 ? [stop('one', '1 轮', 'One sweep', 8 / p.rounds)] : []),
            ...(p.rounds > 3 ? [stop('half', '中途', 'Halfway', 8 * Math.floor(p.rounds / 2) / p.rounds)] : []), stop('end', '末轮', 'Last sweep', 8)],
        frame: (p, t, zh) => lattice(p, t).n + (zh ? ' 轮' : ' sweeps'),
        hint: ['点方格，比较它和 4 个邻居。切换低温与高温，重放同一串提议。', 'Pick a site. Compare its four neighbors, then replay identical proposals at low and high temperature.'],
        note: (p, t, zh) => p.bias ? (zh ? '外场偏向一边。零场下的临界温度不能直接用在这里。' : 'A field biases one orientation. The zero-field critical point does not apply.') :
            (zh ? '无限大零场方格的临界温度约 2.269。小方格只有起伏和逐渐变化，单次末帧不能定临界点。' : 'The infinite zero-field square lattice has a critical point near 2.269. One small finite run cannot locate it.'),
        assume: ['12 × 12 周期边界，铁磁最近邻耦合 J₀，能量按 J₀ 计。每轮有放回提议 144 次，按 Metropolis 接受。', '12 × 12 periodic lattice with ferromagnetic nearest-neighbor coupling J₀. Each sweep proposes 144 sites with replacement, using Metropolis acceptance.'],
        caption: ['横轴按扫描轮数，不能换算成真实秒数。', 'Time in sweeps, not physical seconds.'],
        math: [tex `H/J_0=-\sum_{\langle i,j\rangle}s_i s_j-h\sum_i s_i`, tex `p_{\rm flip}=\min(1,e^{-\Delta E/(k_BT)})`, tex `k_BT_c/J_0=2/\ln(1+\sqrt2)`],
        source: 'Clark University STP · Two-dimensional Ising model · University of Mississippi Physics 727',
    }),
};
//# sourceMappingURL=ensemble-spin.js.map