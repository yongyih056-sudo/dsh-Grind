import { sinRad, cosRad } from '../physics/angles.js';
import { lab, ctl, pick, tex, fmt } from './lab-kit.js';
import { domain } from '../physics/controls.js';
import { film, completion } from './step-film.js';
import { draws } from './statistics.js';
import { caching } from './policy-context.js';
export function gridValues(p) {
    const a = p.alpha, q = [0, 0, 0], rows = [];
    rows.push({ edge: -1, round: 0, values: q.slice(), old: 0, target: 0, line: ['从 S 出发。向右马上结束，向下还要走 1 步。', 'From S, right ends immediately. Going down requires one more step.'] });
    for (let round = 1; round <= p.epochs; round++)
        for (const edge of (p.backward ? [0, 2, 1] : [0, 1, 2])) {
            const old = q[edge], target = edge === 0 ? p.near : edge === 2 ? p.far : p.gamma * q[2];
            q[edge] = old + a * (target - old);
            const line = edge === 1 ?
                ['向下这一步奖励为 0，用折扣乘下一格当前的估计。', 'Moving down pays zero. Discount the current estimate at the next cell.'] :
                ['终点之后没有下一步，目标就是这次得到的奖励。', 'A terminal step has no future reward. Its target is the immediate reward.'];
            rows.push({ edge, round, values: q.slice(), old, target, line });
        }
    rows[3].mark = ['once', '首轮结束', 'First pass'];
    rows[2].mark = ['second', '第 2 次更新', 'Second update'];
    const last = rows.at(-1);
    if (rows.length > 4)
        last.mark = completion('最后一轮', 'Last pass');
    return rows;
}
export const gridFilm = film(gridValues);
const ratio = (n, d) => d ? n / d : 0;
export function explore(p) {
    // Arm-specific streams indexed by pull count. Strategy changes never redraw earlier rewards.
    const streams = [draws(p.seed), draws((p.seed + 7919) >>> 0)], decide = draws((p.seed + 3253) >>> 0);
    const hits = [0, 0], tries = [0, 0], rows = [];
    let logit = 0, total = 0;
    const choose = () => {
        if (p.mode === 2)
            return 1 / (1 + Math.exp(-logit));
        const a = ratio(hits[0], tries[0]), b = ratio(hits[1], tries[1]);
        const epsilon = p.mode === 1 ? p.epsilon : 0;
        return a >= b ? epsilon / 2 : 1 - epsilon / 2;
    };
    rows.push({ played: -1, win: 0, hits: [0, 0], tries: [0, 0], preference: 0, after: p.mode === 2 ? .5 : 0, total,
        line: ['A、B 各有自己的抽样序列，换策略仍从同一序列取。', 'Each arm has a fixed reward stream. Policies draw from the same streams.'] });
    for (let i = 0; i < p.turns; i++) {
        const start = i < 2 && p.mode !== 2, preference = start ? i : choose();
        const played = Number(decide() < preference);
        const win = Number(streams[played]() < (played ? p.b : p.a));
        const baseline = ratio(total, i);
        if (p.mode === 2)
            logit += p.rate * (win - baseline) * (played - preference);
        total += win;
        hits[played] = hits[played] + win;
        tries[played] = tries[played] + 1;
        const after = i === 0 && p.mode !== 2 ? 1 : choose();
        const line = start ? ['先各试一次。一次没拿到奖励，不能据此把概率记成永远为 0。', 'Try each once. A single miss cannot establish a zero success probability.'] :
            p.mode === 2 ? ['用奖励减去前面各次的均值，更新选 B 的对数胜算。', 'Subtract the preceding mean reward and update the log odds of choosing B.'] :
                p.mode === 1 ? ['多数时候按经验均值选，另留一部分概率等可能地试两边。', 'Usually favor the higher sample mean. Reserve a fraction for uniform exploration.'] :
                    ['只看已有平均数，没再试的那边保持上次估计。', 'Use only sample means. An untried arm keeps its last estimate.'];
        rows.push({ played, win, hits: hits.slice(), tries: tries.slice(), preference, after, total, line });
    }
    rows[2].mark = ['initial', '前 2 次', 'First two'];
    rows[rows.length - 1].mark = completion('本轮合计', 'Total');
    return rows;
}
export const banditFilm = film(explore);
export function transformed(p, t) {
    const first = Math.min(1, t / 2), second = Math.max(0, Math.min(1, (t - 2) / 2));
    const angle = (p.movefirst ? second : first) * p.turn * Math.PI / 180, d = p.move * (p.movefirst ? first : second);
    const c = cosRad(angle), s = sinRad(angle), ratio = p.focal / p.depth;
    function project({ x, y }) {
        const u = x + (p.movefirst ? d : 0);
        return { x: ratio * (c * u - s * y + (p.movefirst ? 0 : d)), y: ratio * (s * u + c * y) };
    }
    const points = [{ x: 1, y: 0 }, { x: -.5, y: .6 }, { x: -.5, y: -.6 }].map(project);
    return { points, ratio, origin: project({ x: 0, y: 0 }), tip: points[0] };
}
const reward = (key, zh, en, n) => domain(ctl(key, zh, en, -5, 10, n, .5), -1e5, 1e5, 'finite terminal rewards, same unit');
export const models = {
    ...caching,
    qgrid: lab({
        inline: ['right', 'down', 'future'],
        title: ['格子世界与 Q-learning', 'Gridworld MDP and Q-learning'],
        cue: /格子世界|网格世界|马尔可夫决策过程|\bMDP\b|Q[- ]?learning|Q 学习|gridworld|Markov decision process/i,
        why: ['第一步直接拿 2 分，或者先走一格拿 0 分。哪条路的总回报高？', 'Take two points now or zero on the first step of a longer route. Which return is higher?'],
        controls: [reward('near', '近端奖励', 'Near reward', 2), reward('far', '远端奖励', 'Far reward', 5),
            ctl('gamma', '折扣 γ', 'Discount γ', 0, 1, .8, .05), ctl('alpha', '更新比例 α', 'Step size α', 0, 1, 1, .05),
            ctl('epochs', '回放轮数', 'Replay rounds', 1, 20, 2, 1, '', true), pick('backward', '远路次序', 'Long route', [['正序', 'Forward'], ['倒序', 'Reverse']])],
        compare: ['gamma', .8, .2], ...gridFilm.clock, speed: 1.6,
        fields: [['right', '向右的估计', 'Q right'], ['down', '向下的估计', 'Q down'], ['future', '下一格的估计', 'Q at D']],
        data: (p, t) => gridFilm.at(p, t).now.values,
        hint: ['先正序，再倒序回放。改折扣，看看 S 处哪条路的估计更高。', 'Reverse the long-path replay. Change the discount and compare the values at S.'],
        assume: ['确定性马尔可夫决策过程（MDP），3 条有向边。Q 从 0 起，每轮各更新 1 次，终点无后续奖励。', 'Deterministic three-edge MDP. Q starts at zero. Replay each transition once per round. No future reward at terminals.'],
        math: [tex `Q\gets Q+\alpha(r+\gamma\max Q'-Q)`], source: 'UC Berkeley CS188 5.3, Model-Free Learning.',
    }),
    bandit: lab({
        inline: ['total', 'used', 'next'],
        title: ['多臂老虎机与策略梯度', 'Multi-armed bandits and policy gradients'],
        cue: /多臂老虎机|多臂赌博机|多臂机问题|策略梯度|探索与利用|ε[- ]?(?:贪心|greedy)|multi.armed bandit|epsilon.greedy|policy gradient/i,
        why: ['第 1 次 A 拿到 1，B 拿到 0。从此只选 A，能知道 B 到底怎样吗？', 'A scores once and B misses. Can choosing only A tell you how good B is?'],
        controls: [pick('mode', '选法', 'Policy', [['看均值', 'Greedy'], ['留探索', 'ε-greedy'], ['策略梯度', 'Policy gradient']]),
            ctl('a', 'A 成功率', 'A probability', 0, 1, .45, .05), ctl('b', 'B 成功率', 'B probability', 0, 1, .8, .05),
            ctl('epsilon', '探索率 ε', 'Exploration ε', 0, 1, .3, .05), domain(ctl('rate', '梯度步长', 'Logit step', 0, 2, .8, .1), 0, 100, 'nonnegative step size'),
            domain(ctl('seed', '种子', 'Seed', 1, 100, 22, 1, '', true), 0, 4294967295, 'a 32-bit seed'), ctl('turns', '次数', 'Pulls', 3, 80, 20, 1, '', true)],
        ...banditFilm.clock, speed: 3, compare: ['mode', 0, 1],
        fields: [['total', '累计得分', 'Reward'], ['used', 'B 次数', 'B pulls'], ['next', '下次选 B', 'Next P(B)', '%']],
        data: (p, t) => { const s = banditFilm.at(p, t).now; return [s.total, s.tries[1], 100 * s.after]; },
        hint: ['比较同一组抽样下 3 种选法，再换种子。留探索也会付出代价。', 'Compare three policies against the same streams, then change the seed. Exploration can cost reward.'],
        assume: ['固定伯努利双臂。均值法开头各试 1 次，同分选 A。策略梯度直接更新 B 的对数胜算，基线为本次前均值。一次结果不代表期望。', 'Stationary Bernoulli arms. Mean policies try both once, ties favor A. The gradient updates one B logit using the preceding mean baseline. One run is not the expectation.'],
        math: [tex `\Delta z=\eta(r-\bar r)(\mathbf1_B-P(B))`], source: 'Sutton & Barto, Reinforcement Learning 2e, chapter 2. Spinning Up, Intro to Policy Optimization.',
    }),
    perspective: lab({
        title: ['矩阵变换顺序与透视投影', 'Matrix order and perspective projection'],
        cue: /变换顺序.{0,6}透视|矩阵变换顺序|变换矩阵顺序|先旋转再平移|先平移再旋转|透视投影|图形学变换|perspective projection|matrix (?:order|transformation order)|transform order/i,
        why: ['围绕原点转 90°，再向右移动。把顺序倒过来，尖端会到同一个地方吗？', 'Rotate about the origin then shift right. If we reverse the order, will the tip reach the same place?'],
        controls: [pick('movefirst', '次序', 'Order', [['先转', 'Rotate first'], ['先移', 'Translate first']]),
            ctl('turn', '转角', 'Turn', -180, 180, 90, 1, '°'),
            domain(ctl('move', '横移', 'Shift', -3, 3, 2, .1, 'm'), -1e4, 1e4, 'translation on the world x axis'),
            domain(ctl('depth', '物体深度', 'Depth', 1, 10, 4, .1, 'm'), .001, 1e4, 'positive view depth'),
            domain(ctl('focal', '成像面距离', 'Focal length', .5, 5, 2, .1, 'm'), .001, 1e4, 'positive virtual image distance')],
        duration: 4, compare: ['movefirst', 0, 1],
        marks: p => [{ key: 'first', zh: p.movefirst ? '移完' : '转完', en: p.movefirst ? 'Translated' : 'Rotated', t: 2 }, { key: 'end', zh: '投影终点', en: 'End', t: 4 }],
        fields: [['x', '尖端投影 x', 'Tip x', 'm'], ['y', '尖端投影 y', 'Tip y', 'm'], ['scale', '投影倍率', 'Projection scale']],
        data: (p, t) => { const a = transformed(p, t); return [a.tip.x, a.tip.y, a.ratio]; },
        note: (p, t, z) => { const a = transformed(p, t); return z ? '成像面倍率 ' + fmt(a.ratio) + '。先移再转，横移的方向也随物体转了。' : 'Image scale ' + fmt(a.ratio) + '. Translating first rotates the translation vector too.'; },
        hint: ['点调换顺序。再把深度加倍，比较尖端到投影原点的距离。', 'Switch the order. Double depth and compare projected distances to the origin.'],
        assume: ['相机朝正 z，虚成像面在前，3 个顶点同深度，绕世界 z 轴转动。尖端初始 (1,0,z) m。', 'Camera faces +z with a virtual image plane in front. All vertices have the same depth. Rotate about world z. Tip starts at (1,0,z) m.'],
        math: [tex `(x',y')=\frac fz(x,y),\qquad RT\ne TR\ \text{in general}`], source: 'WebGL Fundamentals, Matrices and 3D Perspective.', inline: ['x', 'y', 'scale'],
    }),
};
//# sourceMappingURL=policy.js.map