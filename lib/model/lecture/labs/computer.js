import { domain } from '../physics/controls.js';
import { lab, pick, ctl, stop, clamp, tex } from './lab-kit.js';
export const keys = ['v1', 'v2', 'v3', 'v4', 'v5'];
export function passes(p) {
    const order = keys.map((_, i) => i), values = keys.map(k => p[k]);
    const frames = [];
    for (let k = 4; k > 0; k--) {
        let swapped = false;
        for (let j = 0; j < k; j++) {
            const i = order[j], u = order[j + 1], swap = values[i] > values[u];
            frames.push({ order: [...order], j, swap, round: 5 - k, settled: 4 - k });
            if (swap) {
                order[j] = u;
                order[j + 1] = i;
                swapped = true;
            }
        }
        if (!swapped)
            break;
    }
    const first = values.indexOf(Math.min(...values));
    return { values, frames, order, first };
}
export function bubble(p, t) {
    const { frames, order, first, values } = passes(p);
    const count = Math.min(frames.length, Math.floor(t / .8 + 1e-9)), next = frames[count];
    const current = next?.order ?? order;
    const phase = clamp((t / .8 - count - .2) / .8);
    const j = next?.j ?? -1;
    return { count, total: frames.length, values, order: current, first, j,
        round: (frames[Math.max(0, count - 1)]).round, slot: current.indexOf(first) + 1,
        swaps: frames.slice(0, count).filter(f => f.swap).length,
        settled: next?.settled ?? 5, phase: next?.swap ? phase : 0,
        move: next?.swap ?? false };
}
export function stack(p, t) {
    const n = p.input, step = Math.min(2 * n + 1, Math.floor(t / .6 + 1e-9));
    const level = step <= n ? step + 1 : 2 * n + 1 - step;
    const frames = Array.from({ length: level }, (_, i) => n - i);
    const base = step === n, up = step > n, resumed = n - level;
    let returned = 1;
    for (let i = 2; i <= resumed; i++)
        returned *= i;
    return { n, step, level, frames, up, base, returned: up ? returned : undefined, resumed };
}
export const nameAt = (n) => 'ABCDEFG'[n];
export const edges = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 5], [4, 6], [5, 6]];
export function walk(p, t) {
    const dfs = p.method === 1, start = p.root - 1;
    const todo = [start], order = [], parent = Array(7).fill(-1), seen = new Set([start]);
    const links = (u) => edges.flatMap(([a, b]) => a === u ? [b] : b === u ? [a] : []).sort((a, b) => a - b);
    const budget = Math.min(7, Math.floor(t + 1e-9));
    if (!dfs) {
        for (let i = 0; i < budget; i++) {
            const u = todo.shift();
            order.push(u);
            for (const v of links(u))
                if (!seen.has(v)) {
                    parent[v] = u;
                    seen.add(v);
                    todo.push(v);
                }
        }
    }
    else if (budget > 0) {
        // 与递归前序一致。栈中只留还没返回的分支，不把所有相邻点先压栈。
        order.push(start);
        while (order.length < budget && todo.length) {
            const u = todo.at(-1), v = links(u).find(x => !seen.has(x));
            if (v === undefined) {
                todo.pop();
                continue;
            }
            seen.add(v);
            parent[v] = u;
            todo.push(v);
            order.push(v);
        }
        if (budget === 7)
            todo.length = 0;
    }
    return { todo, parent, order, dfs, start, seen, tail: order.at(-1) };
}
export const models = {
    bubble: lab({
        cue: /冒泡排序|bubble sort/i,
        title: ['冒泡排序', 'Bubble sort'],
        why: ['从左往右扫 1 趟，最小的数就能跑到最左边吗？', 'Can the smallest number reach the left edge in one left-to-right pass?'],
        controls: keys.map((k, i) => domain(ctl(k, '原第 ' + (i + 1) + ' 格', 'Original slot ' + (i + 1), 0, 12, [5, 2, 4, 3, 1][i], .5), -10000, 10000)),
        duration: p => passes(p).frames.length * .8, compare: ['v5', 8, 1],
        fields: [['slot', '最小数所在格', 'First minimum at slot'], ['checks', '比较次数', 'Comparisons'], ['swaps', '已交换', 'Swaps'], ['sorted', '已确定的末尾格数', 'Fixed suffix']],
        data: (p, t) => { const v = bubble(p, t); return [v.slot, v.count, v.swaps, v.settled]; },
        marks: (p, e) => [stop('firstPair', '比完第 1 对', 'One comparison', .8), stop('first', '扫完 1 趟', 'First pass', 3.2), ...(passes(p).frames.length > 4 ? [stop('end', '排完', 'Sorted', e)] : [stop('end', '已排好', 'Already sorted', e)])],
        frame: (p, t, zh) => { const a = bubble(p, t); return (zh ? '比较 ' : 'Checks ') + a.count + ' / ' + a.total; },
        forecast: { direct: true, at: 'first', label: '最小数所在格', en: 'Position of the first minimum', unit: '', scale: () => ({ min: 1, max: 5, start: 1, step: 1 }), read: (p, t) => bubble(p, t).slot,
            explain: (_, __, zh) => zh ? '从左往右比，最小的数换到左边时，左边那一对已经比过了。' : 'Once the minimum swaps left, the previous pair has already been checked.' },
        given: (_, zh) => zh ? '从左往右，相邻两数左大才换。遇到并列最小，跟着最早出现的那个。' : 'Compare left to right. Swap only if the left number is larger. Track the first minimum.',
        hint: ['上下拖柱顶换一个数，再看最小的数走几格。', 'Drag a bar vertically. Watch how far the first minimum travels.'],
        note: ['每趟把未排序区最大的数送到右端。相等不交换，一整趟没换就结束。', 'Each pass moves the largest remaining item to the right. Equal items stay in order. Stop after a pass with no swaps.'],
        assume: ['固定 5 个数，升序，读数只统计已完成的比较。每趟缩短右边界。', 'Five numbers, ascending. Counters include completed comparisons only. Shrink the suffix each pass.'],
        math: [tex `a_j>a_{j+1}\ \Rightarrow\ (a_j,a_{j+1})\gets(a_{j+1},a_j)`],
        source: 'Runestone · The bubble sort',
    }),
    recursion: lab({
        cue: /递归|阶乘.{0,5}调用栈|\brecursion\b|recursive (?:calls?|functions?|factorial)/i,
        title: ['递归与调用栈', 'Recursion and stack frames'],
        why: ['调用下一层时，上一层的乘法已经做完了吗？', 'Has the multiplication happened when a recursive call begins?'],
        controls: [
            domain(ctl('input', '阶乘的输入', 'Factorial input', 0, 18, 4, 1, '', true), 0, 18, 'a nonnegative factorial that can be represented exactly as a safe integer')
        ], compare: ['input',
            2,
            4,
        ],
        duration: p => (2 * p.input + 1) * .6,
        fields: [['depth', '还在栈里的层数', 'Stack depth'], ['result', '最近返回的值', 'Most recent return'], ['calls', '已调用次数', 'Calls made']],
        data: (p, t) => { const a = stack(p, t); return [a.level, a.returned ?? '—', Math.min(a.n + 1, a.step + 1)]; },
        marks: (p, e) => [stop('base', '到 0 这一层', 'Reach zero', p.input * .6), ...(p.input ? [stop('first', '先返回 1', 'First return', (p.input + 1) * .6)] : []), stop('end', '栈清空', 'Stack empty', e)],
        frame: (p, t, zh) => stack(p, t).up ? zh ? '返回' : 'Return' : zh ? '调用' : 'Call',
        hint: ['拖底下的输入点。到最深处暂停，看还有几次乘法没做。', 'Drag the input marker. At the base case count the pending multiplications.'],
        note: ['每层保存自己的 n。到 0 才返回 1，上一层拿到返回值才做乘法。', 'Each frame keeps its own n. The base returns 1. Callers multiply only after a return.'],
        assume: ['自拟的递归阶乘，整数 0 到 18。栈帧按规则重算，不执行任何输入代码。', 'Factorial for integers 0 to 18. Precomputed stack steps. No input code runs.'],
        math: [tex `0!=1,\qquad n!=n(n-1)!\quad(n\ge 1)`],
        source: 'Runestone · Stack frames',
    }),
    traversal: lab({
        cue: /广度优先|深度优先|图的遍历|图搜索|breadth.first search|depth.first search|graph traversal|\b(?:bfs|dfs)\b/i,
        title: ['图的遍历', 'Graph traversal'],
        why: ['先找到一条路，这条路就一定最短吗？', 'Is the first route you find always shortest?'],
        controls: [pick('method', '走法', 'Search', [['广度优先', 'BFS'], ['深度优先', 'DFS']]), ctl('root', '起点编号', 'Start index', 1, 7, 1, 1, '', true)],
        duration: 7, compare: ['method', 1, 0],
        fields: [['path', '访问顺序', 'Visit order'], ['count', '已访问', 'Visited'], ['length', '起点到 G 的树路径边数', 'Tree distance to G']],
        data: (p, t) => { const a = walk(p, t); let d = 0; for (let i = 6; a.parent[i] !== -1; i = a.parent[i])
            d++; return [a.order.map(nameAt).join(' → ') || '—', a.order.length, a.seen.has(6) ? d : '—']; },
        marks: () => [stop('root', '访问起点', 'Start', 1), stop('third', '第 3 个点', 'Third vertex', 3), stop('end', '遍历完成', 'Complete', 7)],
        frame: (p, t) => walk(p, t).order.length + ' / 7',
        hint: ['在下方拖动起点。用对比，找两种走法第一次分开的地方。', 'Drag the starting letter. Compare the first steps where the orders differ.'],
        note: ['广度优先用队列，按边数逐层走。深度优先沿分支往下，走不通再退回。', 'BFS uses a queue and visits by distance. DFS follows one branch and backtracks.'],
        assume: ['固定无权无向图，A 到 G 对应 1 到 7。按字母序看邻居。每步访问一个新点，省略中间的出栈动作。', 'Fixed undirected unweighted graph. A–G are 1–7. Alphabetical neighbors. One visit per step, backtracking between visits.'],
        math: [tex `d(v)=d(\mathrm{parent}(v))+1,\quad d(s)=0`],
        source: 'Open Data Structures · Graph traversal',
    }),
};
export function links(p, t) {
    const after = p.after, order = p.order, step = Math.min(6, Math.floor(t + 1e-8)), next = [1, 2, -1, -1];
    for (let j = 0; j < Math.min(2, step); j++) {
        if (j === order)
            next[3] = next[after];
        else
            next[after] = 3;
    }
    const path = [];
    let n = 0;
    while (n >= 0 && !path.includes(n)) {
        path.push(n);
        n = next[n];
    }
    return { next, path, cycle: n >= 0, step, visited: path.slice(0, Math.max(0, step - 2)), after, order };
}
export function flight(p, t) {
    const send = p.request * .008 / p.rate, response = p.reply * .008 / p.rate;
    const delay = p.distance / 200, arrival = send + delay, end = response > 0 ? arrival + response + delay : arrival, ms = Math.min(2 * t, end);
    // 每个比特经过同样长的传播时间，先发的比特先到。
    // 距离为 0 时传播无需时间，串行发送仍要时间。按绝对时刻判断终点，免去相减误差。
    const traveled = (s) => delay ? clamp(s / delay) : Number(s >= 0);
    const traveling = (start, spread, last) => ({
        front: traveled(ms - start), back: ms >= last ? 1 : traveled(ms - start - spread),
        received: ms >= last ? 1 : clamp((ms - start - delay) / spread),
    });
    return { send, response, delay, arrival, ms, end, forward: traveling(0, send, arrival),
        back: response > 0 ? traveling(arrival, response, end) : { front: 0, back: 0, received: 0 } };
}
models.linked = lab({
    cue: /链表|\blinked[ -]lists?\b/i,
    title: ['单链表插入', 'Linked list insertion'],
    why: ['插入 X 时先把前一个节点指向 X，还能找回原来的下一个节点吗？', 'If you point the predecessor at X first, what happens to the old next node?'],
    controls: [pick('order', '先改谁', 'First write', [['新节点', 'New node'], ['前一个', 'Predecessor']]), pick('after', '插在谁后面', 'After', [['A', 'A'], ['B', 'B']])],
    duration: 6, compare: ['order', 1, 0],
    fields: [['path', '从 A 能走到', 'Reachable from A'], ['count', '可达节点数', 'Reachable nodes'], ['loop', '有环', 'Cycle']],
    data: (p, t, zh) => { const { path, cycle } = links(p, t); return [path.map(i => 'ABCX'[i]).join(' → '), path.length, cycle ? zh ? '有' : 'Yes' : zh ? '无' : 'No']; },
    marks: (_, e) => [stop('before', '改之前', 'Original', 0), stop('first', '改 1 次', 'First write', 1), stop('second', '改 2 次', 'Second write', 2), stop('end', '从头走一次', 'Follow links', e)],
    frame: (p, t, zh) => links(p, t).step < 3 ? (zh ? '写指针' : 'Write pointer') : (zh ? '沿箭头走' : 'Follow links'),
    hint: ['左右拖 X 选插入位置。点对比看先改哪一根箭头。', 'Drag X horizontally to choose a gap. Compare the two assignment orders.'],
    note: ['把 X 插在 P 后，先让 X.next 指向原来的 P.next，再让 P.next 指向 X。反过来会把 X 连回自己，从 A 走不到原来的尾段。', 'Without saving the successor, writing the predecessor first makes X point to itself. The tail remains allocated but unreachable from A.'],
    assume: ['单向链表 A → B → C，X 原来独立。没有额外变量保存旧后继。只模拟指向关系。', 'A to B to C. X starts unlinked. No temporary reference saves the old successor. Simulated pointers only.'],
    source: 'Open Data Structures · A singly-linked list',
});
models.roundtrip = lab({
    cue: /网络(?:请求)?.{0,6}(?:时延|延迟)|传播时延|传输时延|往返时延|packet round trip|(?:network|propagation|transmission) (?:delay|latency)|round[ -]trip time/i,
    title: ['网络请求的单程与往返时延', 'Packet round trip and one-way delay'],
    why: ['带宽翻倍，从发出请求到收到回复的时间会减半吗？', 'Does doubling bandwidth halve the entire request time?'],
    controls: [
        domain(ctl('request', '请求大小', 'Request', 50, 1500, 1000, 50, 'B', true), 1, 100000000, 'whole, nonempty request in bytes'),
        domain(ctl('reply', '回复大小 · 0 只看单程', 'Reply · 0 for one way', 0, 1500, 500, 50, 'B', true), 0, 100000000, 'integer bytes, 0 for one way'),
        domain(ctl('rate', '传输速率', 'Bit rate', 1, 100, 2, .5, 'Mb/s'), 0.01, 100000, 'positive bit rate in Mb/s'),
        domain(ctl('distance', '单程距离', 'One-way span', 20, 2000, 400, 20, 'km'), 0, 40000, 'nonnegative one-way path length'),
    ],
    duration: p => flight(p, 0).end / 2, primary: 'rate', compare: p => ({ ...p, rate: p.rate <= 50000 ? p.rate * 2 : p.rate / 2 }), art: ['computer/terminal', 'computer/server'],
    fields: [['elapsed', '已经过', 'Elapsed', 'ms'], ['first', '首比特单程传播', 'One-way propagation', 'ms'], ['received', '请求到达比例', 'Request delivered', '%'], ['reply', '回复到达比例', 'Reply delivered', '%']],
    data: (p, t) => { const f = flight(p, t); return [f.ms, f.delay, 100 * f.forward.received, p.reply ? 100 * f.back.received : '—']; },
    marks: (p, e) => {
        const a = flight(p, 0);
        return [stop('sent', '请求刚发完', 'Last bit sent', a.send / 2), stop('bit', '首比特到达', 'First bit arrives', a.delay / 2),
            ...(p.reply ? [stop('reply', '收齐请求，开始回复', 'Request received, reply starts', a.arrival / 2), stop('end', '收完回复', 'Reply complete', e)] :
                [stop('reply', '整包到达', 'Whole packet arrives', e)])].sort((a, b) => a.t - b.t);
    },
    frame: (p, t) => Number(flight(p, t).ms.toPrecision(6)) + ' ms',
    hint: ['沿时间线拖小圆点，比较第一个比特和最后一个比特到达的时间。', 'Drag the time marker. Watch the first and last bits arrive.'],
    note: ['带宽决定把比特全部送上线要多久。首比特跑到另一头所用的时间由距离和传播速度决定。', 'Bit rate controls serialization. Distance and signal speed set propagation delay.'],
    caption: ['读数按毫秒算，播放速度按时长调整 · 线路示意', 'Time in ms · adaptive playback, link not to scale'],
    math: [tex `T_{\to}=\frac{8B_q}{R}+\frac{d}{v}`, tex `T_{\rm RTT}=T_{\to}+\frac{8B_r}{R}+\frac{d}{v}`, tex `v=2\times 10^8\ \mathrm{m/s}`],
    assume: ['单段双向链路，1 Mb/s = 10⁶ bit/s。回复大小为 0 时只走单程。有回复时收齐就发。忽略协议开销、排队、处理和重传。T 用 s，d 用 m。', 'One link, same bit rate both ways. Reply size 0 ends at full request delivery. No setup, overhead, queue, processing or retry. T in s, R in bit/s, d in m.'],
    source: 'An Introduction to Computer Networks · Packets',
});
//# sourceMappingURL=computer.js.map