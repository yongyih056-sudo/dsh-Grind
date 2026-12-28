import { orderModels } from './algorithms-order.js';
import { lab, ctl, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
import { film, ints, completion } from './step-film.js';
// C09. 循环的方向不是关键，先画出每个子问题从哪两格取数。只累计调用次数，不展开指数大的树。
export function stepsTable(p) {
    const n = p.n, jump = p.jump, ways = [1], calls = [1], visits = Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
        ways.push(ways[i - 1] + (ways[i - jump] ?? 0));
        calls.push(1 + calls[i - 1] + (calls[i - jump] ?? 0));
    }
    visits[n] = 1;
    for (let i = n; i > 0; i--) {
        visits[i - 1] += visits[i];
        if (i >= jump)
            visits[i - jump] += visits[i];
    }
    return { ways, calls, visits };
}
export function stairEvents(p) {
    const { ways, calls, visits } = stepsTable(p), n = p.n, jump = p.jump;
    return ints(n + 1).map((i) => {
        const formula = i >= jump ? `${ways[i - 1]} + ${ways[i - jump]} = ${ways[i]}` : String(ways[i]);
        const line = i === 0 ? ['走 0 级也有 1 种走法，就是原地不动。', 'At step 0 there is one way to stay put.'] :
            [`按最后一步分类，第 ${i} 级有 ${formula} 种走法。`, `Group by last jump. Step ${i} has ${formula} ways.`];
        return { i, value: ways[i], cost: calls[i], visits, line,
            ...(i === n ? { mark: completion('填完', 'Table complete') } : i === 0 ? { mark: ['zero', '起点', 'Base case'] } :
                i === jump ? { mark: ['split', '出现 2 种末步', 'Two last jumps'] } : i === n - 1 ? { mark: ['prior', '倒数第 2 格', 'Penultimate'] } : {}), };
    });
}
export const stairFilm = film(stairEvents);
export const money = (p) => [...new Set([p.a, p.b, p.c])].sort((a, b) => b - a);
export function coinPlan(p) {
    const coins = money(p), amount = p.amount;
    const empty = () => ({ counts: coins.map(() => 0), left: amount, used: 0 });
    const local = empty(), best = empty(), trail = [];
    coins.forEach((v, i) => {
        const k = Math.floor(local.left / v);
        local.left -= k * v;
        local.used += k;
        local.counts[i] = k;
        trail.push({ ...local, counts: [...local.counts] });
    });
    const cost = new Int32Array(amount + 1).fill(amount + 1);
    const from = new Uint8Array(amount + 1);
    cost[0] = 0;
    for (let i = 1; i <= amount; i++) {
        for (let j = 0; j < coins.length; j++) {
            const v = coins[j];
            if (i >= v && cost[i - v] + 1 < cost[i]) {
                cost[i] = cost[i - v] + 1;
                from[i] = j;
            }
        }
    }
    if (cost[amount] <= amount)
        while (best.left) {
            const j = from[best.left];
            best.left -= coins[j];
            best.counts[j]++;
            best.used++;
        }
    return { coins, best, local, trail };
}
const waysToPay = ({ local, best }) => best.left ? ['这套面值无法正好凑出目标。', 'No exact payment exists.'] :
    local.left ? ['先拿大的卡住了，另一排却能正好凑齐。', 'Largest first gets stuck. The other row pays exactly.'] :
        local.used === best.used ? [`两排都只用 ${best.used} 枚。换一套面值再试。`, `Both use ${best.used} coins. Try different denominations.`] :
            [`先拿大的多用 ${local.used - best.used} 枚。换掉大面值才能腾出余地。`, `Largest first takes ${local.used - best.used} extra. Make room by skipping the largest.`];
function payments(p) {
    const result = coinPlan(p);
    const out = [{ greedy: { counts: result.coins.map(() => 0), used: 0, left: p.amount }, best: null, active: -1,
            line: ['目标相同，先试每次拿大的。', 'Same total. First try taking the largest possible coin.'] }];
    result.trail.forEach((a, i) => {
        const v = result.coins[i];
        out.push({ greedy: a, best: null, active: i, line: [`面值 ${v} 取 ${a.counts[i]} 枚，剩 ${a.left}。`, `Take ${a.counts[i]} × ${v}. Remainder ${a.left}.`],
            ...(i === 0 ? { mark: ['first', '先拿大的', 'Largest first'] } : i === result.trail.length - 1 ? { mark: ['greedy', '贪心结果', 'Greedy result'] } : {}) });
    });
    out.push({ greedy: result.local, best: result.best, active: -1, line: waysToPay(result), mark: completion('最少几枚', 'Minimum count') });
    return out;
}
export const coinFilm = film(payments);
export function searchQueens(p) {
    const n = p.n, first = Math.round(p.first * (n - 1)), cols = [], frames = [], tail = [];
    const order = [first, ...ints(n).filter(x => x !== first)];
    let tries = 0, backs = 0, step = 0, blocked = false;
    function record(kind, line, mark) {
        const a = { kind, cols: [...cols], tries, backs, step: step++, line, ...(mark ? { mark } : {}) };
        if (frames.length < 22)
            frames.push(a);
        else {
            tail.push(a);
            if (tail.length > 8)
                tail.shift();
        }
    }
    function go(row) {
        if (row === n)
            return true;
        let possible = false;
        for (const c of row ? ints(n) : order) {
            tries++;
            if (cols.some((x, i) => x === c || Math.abs(x - c) === row - i))
                continue;
            possible = true;
            cols.push(c);
            record('place', [`第 ${row + 1} 行试第 ${c + 1} 列。`, `Try column ${c + 1} of row ${row + 1}.`], step === 1 ? ['first', '先落 1 枚', 'First placement'] : undefined);
            if (go(row + 1))
                return true;
            cols.pop();
            backs++;
            record('back', [`撤回第 ${row + 1} 行的皇后。上面的 ${row} 行照旧。`,
                `Undo row ${row + 1}. Keep the ${row} rows above it.`], backs === 1 ? ['undo', '先撤 1 枚', 'Back up one'] : undefined);
        }
        if (!possible) {
            record('blocked', [`第 ${row + 1} 行整行受攻击，走不通。`, `Every square in row ${row + 1} is attacked.`], !blocked ? ['blocked', '无处可放', 'Blocked'] : undefined);
            blocked = true;
        }
        return false;
    }
    record('start', ['第 1 行先试小圈标出的格。', 'Start with the ring in row 1.']);
    const success = go(0);
    record('finish', success ? ['每行 1 枚，没有同列或共用对角线。', 'One per row. No shared column or diagonal.'] :
        ['所有分支都试过了，这个棋盘没有解。', 'All branches exhausted. This board has no solution.'], completion('搜索结果', 'Result'));
    return frames.concat(tail);
}
export const queensFilm = film(searchQueens);
const denom = (key, v) => domain(ctl(key, '面值 ' + key.toUpperCase(), 'Value ' + key.toUpperCase(), 1, 25, v, 1, '', true), 1, 1000000, 'positive whole denominations');
export const models = {
    ...orderModels,
    stairs: lab({
        title: ['动态规划 · 爬楼梯', 'Dynamic programming on stairs'],
        cue: /动态规划|爬楼梯|重复子问题|记忆化搜索|dynamic programming|climbing stairs|overlapping subproblems/i,
        why: ['走到第 4 级有几种走法，算过一次还要重算吗？', 'Once we have counted ways to step 4, must we count them again?'],
        controls: [domain(ctl('n', '台阶数', 'Stairs', 1, 12, 6, 1, '', true), 1, 72, 'up to 72 steps so all naive call counts are safe integers'),
            ctl('jump', '除 1 级外可跨', 'Other stride', 2, 12, 2, 1, '', true)],
        compare: ['jump', 3, 2], ...stairFilm.clock, inline: ['ways', 'cost', 'fills'],
        fields: [['ways', '这格走法数', 'Ways here'], ['cost', '朴素递归调用', 'Naive calls'], ['fills', '已填格数', 'Cells filled']],
        data: (p, t) => { const a = stairFilm.at(p, t).now; return [a.value, a.cost, a.i + 1]; },
        hint: ['点一格回看它从哪两格取数。同一格被用几次，只填一次。', 'Tap a cell to revisit its parents. Reuse each entry without filling it again.'],
        assume: ['动态规划（DP）。每次走 1 级或跨指定级数，顺序不同算不同走法。朴素递归算到本格，不调用负数级。上排标全题的重复次数。', 'Ordered jumps of one or the chosen longer stride. Naive calls to the current cell exclude negative indices. Visit counts above refer to the full target.'],
        math: [tex `D_0=1,\quad D_i=D_{i-1}+D_{i-k}\ (i\ge k)`],
        source: 'MIT 6.006 · Lecture 19 · Memoization and subproblems',
    }),
    greedy: lab({
        title: ['贪心算法与最少硬币', 'Greedy coin change'],
        cue: /贪心.{0,12}(?:找零|面值)|贪心(?:算法|策略|找零|法)|^贪心$|硬币找零|最少硬币|零钱兑换|找零问题|greedy (?:algorithm|coin)|coin change/i,
        why: ['凑 6，每次拿不超余额的最大面值，一定用得最少吗？', 'For 6, does taking the largest coin that fits always minimize the count?'],
        controls: [domain(ctl('amount', '要凑的金额', 'Target', 0, 30, 6, 1, '', true), 0, 100000, 'up to 100000 integer subproblems in this exact solver'), denom('a', 1), denom('b', 3), denom('c', 4)],
        compare: ['b', 2, 3], ...coinFilm.clock, inline: ['greedy', 'left', 'best'],
        fields: [['greedy', '贪心已取', 'Greedy coins'], ['left', '还差', 'Still needed'], ['best', '最少枚数', 'Optimum']],
        data: (p, t, zh) => { const a = coinFilm.at(p, t).now; return [a.greedy.used, a.greedy.left, a.best ? a.best.left ? (zh ? '无解' : 'Impossible') : a.best.used : '—']; },
        hint: ['上下拖一个面值。把 3 换成 2，差别还在吗？', 'Drag a denomination up or down. What changes when 3 becomes 2?'],
        assume: ['贪心（greedy）和精确动态规划比枚数。正整数面值，无限供应，必须正好凑齐。相同面值合并。', 'Unlimited positive integer denominations. Require exact payment, merge duplicate values. Compare largest first with exact dynamic programming.'],
        math: [tex `C(0)=0,\quad C(s)=1+\min_{0<d\le s}C(s-d)`],
        source: 'Runestone · Dynamic Programming · Making change',
    }),
    queens: lab({
        title: ['N 皇后与回溯', 'N-queens and backtracking'],
        cue: /[nN一二三四五六七八九十\d]\s*皇后|回溯(?:算法|法|搜索)|^回溯$|(?:n|\d+)[ -]?queens|backtracking/i,
        why: ['下一行没地方放了，要把上面所有皇后都拿走吗？', 'When the next row is blocked, must every queen come off the board?'],
        controls: [ctl('n', '棋盘边长', 'Board size', 1, 12, 4, 1, '', true), ctl('first', '首行起点', 'First-row position', 0, 1, 0, .01)],
        compare: ['first', .5, 0], ...queensFilm.clock, inline: ['backs', 'placed'],
        fields: [['backs', '已撤回', 'Undone'], ['placed', '留在棋盘', 'On board'], ['tested', '试过的格', 'Cells tested'], ['column', '优先列', 'First choice']],
        data: (p, t) => { const a = queensFilm.at(p, t).now; return [a.backs, a.cols.length, a.tries, 1 + Math.round(p.first * (p.n - 1))]; },
        hint: ['点第 1 行换起点。每次只撤回最近放下的 1 枚。', 'Tap row 1 to start elsewhere. Each undo removes just one queen.'],
        assume: ['回溯（backtracking），按行搜索到首解。首行用 0 到 1 表示从左到右的相对位置，余格从左到右。最多 12 行。', 'Search by row until the first solution. First is a relative position from 0 to 1. Remaining columns run left to right. Up to 12 rows.'],
        caption: ['超过 30 步时省略中段，计数仍包括全部尝试。', 'For long runs only the first 22 and last 8 moves are shown. Counts include all trials.'],
        math: [tex `c_i\ne c_j,\quad |c_i-c_j|\ne |i-j|\quad(i\ne j)`],
        source: 'Google OR-Tools · The N-queens Problem',
    }),
};
//# sourceMappingURL=algorithms.js.map