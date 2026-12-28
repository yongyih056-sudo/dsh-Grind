import { lab, ctl, stop, pick, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
import { ints } from './step-film.js';
import { polynomial, lloyd, classify } from './learning-fit.js';
// C40. 词界已知，训练时每个名词出现 4 次。只在词内数相邻对，同频按语料顺序。
export function tokenDemo(p, t) {
    const types = ['苹果', '香蕉', '饼干'], sweet = [p.sweet, 4, 0];
    const corpus = types.flatMap((word, k) => ints(4).map(j => ({ word, context: j < sweet[k] ? 0 : 1 })));
    const pieces = types.map(w => [...w]), steps = Math.min(3, Math.floor(t));
    const merged = [];
    for (let step = 0; step < steps; step++) {
        const counts = new Map();
        for (const { word } of corpus) {
            const row = pieces[types.indexOf(word)];
            for (let i = 1; i < row.length; i++) {
                const pair = row[i - 1] + row[i];
                counts.set(pair, (counts.get(pair) ?? 0) + 1);
            }
        }
        const next = [...counts].sort((a, b) => b[1] - a[1])[0][0];
        merged.push(next);
        pieces[types.indexOf(next)] = [next];
    }
    const vectors = types.map(w => [0, 1].map(k => corpus.filter(c => c.word === w && c.context === k).length));
    const target = 1 + p.other, a = vectors[0], b = vectors[target];
    const cosine = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b));
    return { types, parts: pieces.flat(), merged, vectors, corpus, cosine, target };
}
// C107. 一次 IRQ 在 [0, mask) 内保持挂起。信号到达才开始算响应时限。
export function irq(p) {
    const start = Math.max(p.arrival, p.mask), wake = start + p.isr, finish = wake + p.work;
    const due = p.arrival + p.deadline, latency = start - p.arrival, response = finish - p.arrival;
    return { start, wake, finish, due, latency, response, slack: due - finish };
}
export function irqLimit(p) {
    return 4 * Math.max(p.mask, p.arrival, p.deadline, p.isr, p.work, 1);
}
const clusterMessage = (p, t, zh) => {
    const rows = lloyd(p), row = rows[Math.min(Math.floor(t), rows.length - 1)];
    if (!row.owner.length)
        return zh ? '两只十字是起点，都可以横着拖。' : 'Drag the two initial crosses horizontally.';
    if (row.stable)
        return zh ? '这次移动后，所有点都还归原组。换一组起点再看。' : 'Assignments did not change after moving. Try different starting points.';
    if (new Set(row.owner).size < 2)
        return zh ? '有一组没分到点。空组的中心留在原处。' : 'An empty cluster keeps its center.';
    return row.moved ? (zh ? '把中心移到组内各点的平均位置。' : 'Move each center to its group mean.') : (zh ? '每个点找离它最近的中心。' : 'Assign each point to its nearest center.');
};
export const models = {
    fitting: lab({
        cue: /过拟合|欠拟合|训练误差|验证误差|多项式回归|overfitting|underfitting|polynomial regression/i,
        title: ['过拟合与验证误差', 'Overfitting and validation error'],
        why: ['把训练点全部穿过去，没用来拟合的点也一定更准吗？', 'Will fitting every training point help on the points left out?'],
        controls: [domain(ctl('noise', '训练点交替偏移', 'Alternating error', 0, 2, 1, .1), 0, 100)],
        compare: ['noise', 0, 1], duration: 6, inline: ['valid', 'train', 'degree'],
        fields: [['valid', '验证均方误差', 'Validation MSE', '', 4], ['train', '训练均方误差', 'Training MSE', '', 4], ['degree', '多项式次数', 'Degree']],
        data: (p, t) => { const a = polynomial(p, t); return [a.valid, a.train, a.deg]; },
        frame: (_, t, zh) => (zh ? '次数 ' : 'Degree ') + Math.floor(t),
        marks: () => [stop('low', '一次', 'Linear', 1), stop('quad', '二次', 'Quadratic', 2), stop('four', '四次', 'Quartic', 4), stop('end', '六次', 'Degree 6', 6)],
        hint: ['点下面的次数。注意空心菱形到曲线的距离。', 'Pick a degree. Compare the vertical gaps to the open diamonds.'],
        note: ['圆点用来拟合，菱形只用来核对。两边的误差各自取平均。', 'Fit circles only. Check diamonds separately. Average squared errors within each set.'],
        assume: ['7 个整数横坐标用平方值交替加减误差，6 个半整数验证点用原平方值。0 到 6 次最小二乘，正交投影。这是自编反例，不能据此挑通用次数。', 'Seven integer inputs with alternating errors around a square. Six clean half-integer checks. Least squares by orthogonal projection, degrees 0–6. Constructed counterexample.'],
        math: [tex `\mathrm{MSE}=\tfrac1n\sum_i(y_i-\hat y_i)^2`], source: 'scikit-learn · Underfitting vs. Overfitting',
    }),
    kmeans: lab({
        cue: /k[ -]?means|k\s*均值|K均值聚类|均值聚类/i,
        title: ['k-means 聚类的起点', 'k-means initialization'],
        why: ['同样 6 个点分成 2 组，只换起点，会停在不同的位置吗？', 'With the same six points and two groups, can new starts change the final centers?'],
        controls: [ctl('left', '中心 A 横坐标', 'Start A', -1, 12, 0, .1), ctl('right', '中心 B 横坐标', 'Start B', -1, 12, 2, .1)],
        compare: ['right', 12, 2], duration: p => lloyd(p).length - 1, inline: ['cost', 'size', 'a', 'b'],
        fields: [['cost', '组内平方和', 'Inertia'], ['size', 'A 组点数', 'Size A'], ['a', '中心 A 横坐标', 'A x'], ['b', '中心 B 横坐标', 'B x']],
        data: (p, t) => { const r = lloyd(p)[Math.floor(t)]; return [t >= 1 ? r.score : '—', t >= 1 ? r.owner.filter(v => !v).length : '—', r.centers[0][0], r.centers[1][0]]; },
        marks: (_, e) => [stop('assign', '第一次分组', 'Assign', 1), ...(e > 2 ? [stop('move', '第一次移动', 'Move', 2)] : []), stop('end', '分组不再变', 'Stable', e)],
        hint: ['左右拖动起点。每一轮先连到最近的中心，再求各组平均位置。', 'Drag a starting center. Assign by distance, then move to the means.'],
        note: clusterMessage, feedback: clusterMessage,
        assume: ['欧氏距离，固定 6 点，起点纵坐标 2。距离相同选 A，空组中心原地保留。分组稳定即停，可能停在局部最优。', 'Six points, Euclidean distance, initial y of 2. Ties to A and empty centers stay. Stop on stable assignments. Local solutions possible.'],
        math: [tex `J=\sum_i\|x_i-\mu_{c_i}\|^2`], source: 'scikit-learn · Clustering, k-means algorithm',
    }),
    decision: lab({
        cue: /决策边界|逻辑回归|k\s*近邻|k[- ]?nn\b|决策树|decision boundar|decision tree|logistic regression|nearest neighbou?r classification/i,
        title: ['分类与决策边界', 'Classification decision boundaries'],
        why: ['为了圈住每个训练点，把边界拐几个弯，新点就更准吗？', 'If a boundary bends to fit every training label, will new points fare better?'],
        controls: [pick('method', '分类', 'Method', [['逻辑回归', 'Logistic'], ['kNN', 'kNN'], ['决策树', 'Tree']], 1),
            pick('swap', '训练标签', 'Labels', [['原样', 'Clean'], ['交换 2 个', 'Swap two']], 1),
            pick('neighbors', '邻居数 k', 'Neighbors', [['1', '1'], ['3', '3'], ['5', '5']]), ctl('depth', '树的最大深度', 'Max depth', 1, 4, 4, 1, '', true)],
        compare: ['method', 0, 1], duration: 3, inline: ['wrong', 'train', 'check'],
        fields: [['wrong', '验证错分', 'Validation errors'], ['train', '训练错分', 'Training errors'], ['check', '验证点数', 'Validation points']],
        data: (p, t) => { const a = classify(p); return [t >= 3 ? a.miss.length : '—', t >= 2 ? a.bad.length : '—', a.validation.length]; },
        marks: () => [stop('labels', '训练点', 'Labels', 1), stop('boundary', '分区', 'Boundary', 2), stop('end', '看新点', 'Validate', 3)],
        hint: ['点下面的分类法，再还原那两个标签。叉号标出分错的新点。', 'Switch classifiers, then restore two labels. Crosses mark mistakes on new points.'],
        note: ['新点都按横坐标正负定类。圈和三角形是训练标签。', 'New labels use the sign of x. Circles and triangles show training labels.'],
        assume: ['12 个训练点，80 个独立位置作验证。逻辑回归从零按平均损失梯度走 80 步，步长 0.4。kNN 同距按表序。二叉树选最小加权 Gini，平局先 x 后小切点，叶平局归 0。', '12 training points and 80 separate checks. Logistic: 80 mean-gradient steps of 0.4 from zero. kNN ties use data order. Tree minimizes weighted Gini, ties prefer x then lower cuts. Leaf ties to zero.'],
        caption: ['底图用网格采样，边界精确度限于格宽。误差逐点计算。', 'Background sampled on a grid. Errors computed at exact point positions.'],
        source: 'scikit-learn · Classifier comparison',
    }),
    tokenizer: lab({
        cue: /分词器|token(?:ization|izer|切分|数量|分词)|\btoken\b|\bBPE\b|embedding|词嵌入|字节对编码|子词切分/i,
        title: ['token 切分与 embedding', 'Tokenization and embedding'],
        why: ['同样 6 个汉字，能不能只占 3 个 token？切得短的词含义也更近吗？', 'Can six characters become three tokens? Does token length determine similarity?'],
        controls: [ctl('sweet', '苹果搭配甜的次数', 'Apple with sweet', 0, 4, 3, 1, '', true),
            pick('other', '和苹果比较', 'Compare apple with', [['香蕉', 'Banana'], ['饼干', 'Cracker']])],
        duration: 5, compare: ['other', 1, 0], inline: ['tokens', 'a', 'b', 'cos'],
        fields: [['tokens', 'token 数', 'Tokens'], ['a', '苹果的计数向量', 'Apple counts'], ['b', '对照计数向量', 'Other counts'], ['cos', '余弦相似度', 'Cosine similarity']],
        data: (p, t) => { const a = tokenDemo(p, t); return [a.parts.length, t >= 4 ? a.vectors[0].join(', ') : '—', t >= 4 ? a.vectors[a.target].join(', ') : '—', t >= 5 ? a.cosine : '—']; },
        marks: () => [stop('merge', '合并一次', 'One merge', 1), stop('tokens', '三个词', 'Three tokens', 3), stop('counts', '数上下文', 'Counts', 4), stop('end', '比方向', 'Cosine', 5)],
        hint: ['点香蕉或饼干，改变对照词。把苹果的 4 次搭配重新分配。', 'Compare banana or cracker and redistribute four apple contexts.'],
        note: ['只从 12 条自编搭配数「甜、脆」。数值说明这组语料里的用法，不能代指真实模型。', 'Count sweet and crisp in 12 invented pairs. These are local context counts, not a production embedding.'],
        assume: ['已划词界，从汉字起步的 BPE。每词出现 4 次，同频按首次出现。只在词内合并。最后用 2 维共现计数作 embedding，按余弦比方向。', 'Character BPE within known words, four occurrences each. First-seen breaks ties. Then a separate two-dimensional count embedding with cosine comparison.'],
        math: [tex `\cos\theta=\frac{x\cdot y}{\|x\|\,\|y\|}`], source: 'Hugging Face LLM Course 6.5 · BPE. Jurafsky & Martin Ch 6 · Vector semantics',
    }),
    realtime: lab({
        cue: /实时调度|实时系统|中断延迟|中断响应|中断与|硬件中断|中断处理|中断(?:怎么|是|$)|real.time scheduling|interrupt latency|hardware interrupt/i,
        title: ['中断与实时调度', 'Interrupt latency and real-time scheduling'],
        why: ['任务只需 2 ms，要求 6 ms 内做完，前面屏蔽了中断还来得及吗？', 'A task needs 2 ms with a 6 ms deadline. Can masked interrupts make it late?'],
        controls: ['arrival', 'mask', 'isr', 'work', 'deadline'].map((k, i) => domain(ctl(k, ['到达时刻', '屏蔽到', '中断处理', '任务耗时', '相对截止时间'][i], ['Arrival', 'Unmask at', 'ISR cost', 'Task cost', 'Relative deadline'][i], i >= 2 ? 1 : 0, 16, [2, 6, 1, 2, 6][i], 1, 'ms', true), i >= 2 ? 1 : 0, 10000)),
        compare: ['mask', 0, 6], duration: 4, inline: ['finish', 'wait', 'span', 'late'],
        fields: [['finish', '完成时刻', 'Finish', 'ms'], ['wait', '等待响应', 'IRQ latency', 'ms'], ['span', '总响应时长', 'Response time', 'ms'], ['late', '剩余时间', 'Slack', 'ms']],
        data: (p, t) => { const a = irq(p); return [t >= 4 ? a.finish : '—', t >= 2 ? a.latency : '—', t >= 4 ? a.response : '—', t >= 4 ? a.slack : '—']; },
        marks: () => [stop('irq', '信号到达', 'Arrival', 1), stop('start', '进入中断', 'Start ISR', 2), stop('wake', '唤醒任务', 'Release', 3), stop('end', '任务完成', 'Finish', 4)],
        forecast: { direct: true, at: 'end', label: '完成时刻', en: 'Completion time', unit: 'ms', digits: 0,
            scale: p => ({ min: 0, max: irqLimit(p), step: 1, start: p.arrival }), read: p => irq(p).finish,
            explain: (p, _, zh) => zh ? `先等 ${irq(p).latency} ms，再处理中断和任务。` : `Wait ${irq(p).latency} ms before handling the interrupt and task.` },
        given: (p, zh) => zh ? `信号在 ${p.arrival} ms 到，屏蔽到 ${p.mask} ms。中断处理 ${p.isr} ms，任务 ${p.work} ms。` :
            `Arrival ${p.arrival} ms, masked until ${p.mask} ms, ISR ${p.isr} ms, task ${p.work} ms.`,
        hint: ['拖屏蔽区的右边界。让任务恰好赶上截止线。', 'Drag the end of masking. Make the task meet the deadline exactly.'],
        note: ['从信号到达时开始算时限。负的剩余时间表示超期。', 'The deadline is relative to arrival. Negative slack means a miss.'],
        assume: ['单核，只来一次可挂起的中断。屏蔽区从 0 开始。处理完立即唤醒最高优先级任务，其他成本忽略。事件分步播放，横轴为 ms。', 'Single core. One pending IRQ. Masked from zero. The ISR wakes the highest-priority ready task immediately. No other costs. Step playback with millisecond axis.'],
        math: [tex `F=\max(a,m)+C_{\rm ISR}+C_{\rm task}`], source: 'Micrium · Real-time system concepts, interrupt latency',
    }),
};
//# sourceMappingURL=learning.js.map