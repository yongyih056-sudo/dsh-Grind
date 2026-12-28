import { lab, ctl, stop, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
const square = (l, r) => [{ x: l, y: l }, { x: r, y: l }, { x: r, y: r }, { x: l, y: r }];
function clip(poly, [a, b, c]) {
    const out = [], side = (q) => a * q.x + b * q.y - c;
    poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length], u = side(p), v = side(q);
        if (u <= 0)
            out.push(p);
        if ((u < 0 && v > 0) || (u > 0 && v < 0)) {
            const f = u / (u - v);
            out.push({ x: p.x + f * (q.x - p.x), y: p.y + f * (q.y - p.y) });
        }
    });
    return out;
}
export function area(points) {
    return Math.abs(points.reduce((s, p, i) => {
        const q = points[(i + 1) % points.length];
        return s + p.x * q.y - q.x * p.y;
    }, 0)) / 2;
}
function chain(points) {
    const q = [];
    for (const p of points) {
        while (q.length > 1) {
            const b = q.at(-1), a = q.at(-2);
            if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x))
                break;
            q.pop();
        }
        q.push(p);
    }
    return q.slice(0, -1);
}
function closer(p, q) {
    return [2 * (q.x - p.x), 2 * (q.y - p.y), (q.x - p.x) * (q.x + p.x) + (q.y - p.y) * (q.y + p.y)];
}
// 沿垂直平分线求所有最近点半平面的交集，不能只看裁过的屏幕。单点接触不画对偶边。
function neighbors(a, b, sites) {
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, dx = a.y - b.y, dy = b.x - a.x;
    let lo = -Infinity, hi = Infinity;
    for (const c of sites) {
        if (c === a || c === b)
            continue;
        const [u, v, w] = closer(a, c), m = u * dx + v * dy, k = w - u * x - v * y;
        if (m === 0) {
            if (k < 0)
                return false;
        }
        else if (m > 0)
            hi = Math.min(hi, k / m);
        else
            lo = Math.max(lo, k / m);
    }
    return hi > lo + 1e-11;
}
export function cells(p) {
    const moving = { x: p.x, y: p.y }, points = square(0, 4);
    const repeat = points.some(q => q.x === moving.x && q.y === moving.y);
    if (!repeat)
        points.push(moving);
    const sorted = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    const hull = chain(sorted).concat(chain(sorted.reverse()));
    const lo = Math.min(-1.5, moving.x - 1, moving.y - 1), hi = Math.max(6, moving.x + 1, moving.y + 1);
    const faces = points.map(a => points.reduce((poly, b) => a === b ? poly : clip(poly, closer(a, b)), square(lo, hi)));
    const edges = [];
    points.forEach((a, i) => points.slice(i + 1).forEach(b => { if (neighbors(a, b, points))
        edges.push([a, b]); }));
    return { lo, hi, hull, points, faces, edges, repeat, moving, total: area(hull) };
}
export function searchTree(p) {
    const a = p.a, b = p.b, factor = p.price, score = (z) => factor * z.x + 2 * z.y;
    const cap = Math.max(1, Math.min(a, b)), base = clip(clip(square(0, cap), [2, 1, a]), [1, 2, b]);
    const rows = [];
    let value = null, best = null;
    function step(poly, rule, parent) {
        const at = poly.length ? poly.reduce((s, x) => score(s) >= score(x) ? s : x) : null;
        const bound = at ? score(at) : null, id = rows.length;
        const node = { poly, at, bound, best, value, rule, parent, kind: 'empty' };
        rows.push(node);
        if (!at || bound === null)
            return;
        if (value !== null && bound <= value + 1e-9) {
            node.kind = 'cut';
            return;
        }
        const axis = Math.abs(at.x - Math.round(at.x)) > 1e-9 ? 'x' : Math.abs(at.y - Math.round(at.y)) > 1e-9 ? 'y' : null;
        if (!axis) {
            node.kind = 'integer';
            node.best = best = { x: Math.round(at.x), y: Math.round(at.y) };
            node.value = value = score(best);
            return;
        }
        node.kind = 'split';
        const n = Math.floor(at[axis]), r = Number(axis === 'x'), s = 1 - r;
        step(clip(poly, [-r, -s, -n - 1]), axis + ' ≥ ' + (n + 1), id);
        step(clip(poly, [r, s, n]), axis + ' ≤ ' + n, id);
    }
    step(base, 'LP', -1);
    const root = rows[0].at, x = Math.round(root.x), y = Math.round(root.y);
    return { base, rows, root, x, y, valid: 2 * x + y <= a && x + 2 * y <= b, round: score({ x, y }), cap, last: rows.at(-1) };
}
export function branchStep(p, t) {
    const a = searchTree(p), i = Math.min(a.rows.length - 1, Math.max(0, Math.floor(t) - 1));
    return { ...a, i, now: a.rows[i], done: t >= a.rows.length + 1 };
}
export const branchWord = (k, zh) => ({
    split: zh ? '分成两支' : 'Branch', cut: zh ? '上界不够' : 'Prune by bound', integer: zh ? '更新最优' : 'New best', empty: zh ? '无可行点' : 'Infeasible',
})[k];
export const geometry = {
    voronoi: lab({
        cue: /凸包|凸几何|沃罗诺伊|维诺图|泰森多边形|voronoi|delaunay|德劳内|convex hull|convex geometry/i,
        title: ['凸包与 Voronoi 图的对偶', 'Convex hull and Voronoi duality'],
        why: ['凸包必须是圆滑的外圈吗？拖动中间的点，外圈不变，里面的邻居会换吗？', 'Does a convex hull have to be smooth? Move the middle site. Can its neighbors change while the hull stays put?'],
        controls: ['x', 'y'].map(k => domain(ctl(k, '活动点 ' + k, 'Moving site ' + k, -1, 6, 2, .1), -1000, 1000)),
        duration: 6, compare: ['x', 5, 2],
        fields: [['area', '凸包面积', 'Hull area', '', 6], ['corners', '凸包顶点', 'Hull vertices', '', 0], ['sites', '不同站点', 'Distinct sites', '', 0],
            ['edges', '对偶边', 'Dual edges', '', 0], ['outer', '活动点是凸包顶点', 'Moving site at a corner']],
        data: (p, t, zh) => {
            const a = cells(p);
            return [a.total, a.hull.length, a.points.length, t >= 4 ? a.edges.length : '—', a.hull.some(v => v.x === p.x && v.y === p.y) ? zh ? '是' : 'Yes' : zh ? '否' : 'No'];
        },
        inline: ['area', 'corners', 'edges', 'sites'],
        marks: () => [stop('start', '拉紧外圈', 'Hull', 0), stop('split', '分最近区域', 'Cells', 2), stop('dual', '连接邻居', 'Dual', 4), stop('end', '查外圈', 'Check hull', 6)],
        hint: ['拖蓝点到外面，再放到角点上。观察最近区域共边和只碰一个点的区别。', 'Drag the site outside and onto a corner. Distinguish cells sharing an edge from cells meeting only at a vertex.'],
        note: (p, t, zh) => cells(p).repeat ? (zh ? '重叠站点合并。4 个角共圆，对角两格只碰一个点，图上不任意补对角线。' : 'Coincident sites merge. The four corners are cocircular. Opposite cells meet only at a point, so no arbitrary diagonal is added.') :
            (zh ? '凸只要求任取两点的连线段全在里面。最近区域共享一段边，就把对应的两个站点连起来。' : 'Convex means each segment between two points stays inside. Connect sites whose nearest regions share an edge.'),
        assume: ['平面欧氏距离。单调链求凸包，忽略边上非端点。画面裁剪 Voronoi 区域，邻接用整条平分线求。共圆退化不强行三角剖分。', 'Euclidean plane. Monotone-chain hull without collinear extras. Clip Voronoi cells for display only. Test whole bisectors. No triangulation forced in ties.'],
        caption: ['粗实线是凸包，细线分最近区域，虚线连邻居。边框只裁图。', 'Heavy hull, thin cell boundaries, dashed dual edges. Outer box crops the view.'],
        math: [tex `V_i=\bigcap_{j\ne i}\{x:\|x-p_i\|\le\|x-p_j\|\}`],
        source: 'Drysdale, Geometry in Action, Voronoi diagrams · Cornell Delaunay applet',
    }),
    branchbound: lab({
        cue: /整数(?:线性)?规划|分支(?:定界|限界)|integer (?:linear )?program|branch.and.bound/i,
        title: ['整数规划与分支定界', 'Integer programming and branch and bound'],
        why: ['产量只能是整件。连续解四舍五入以后，还够原料吗？', 'Production is in whole units. Will rounding the continuous solution stay within both budgets?'],
        controls: [domain(ctl('a', '原料 A', 'Budget A', 1, 30, 8, 1, '', true), 0, 10000), domain(ctl('b', '原料 B', 'Budget B', 1, 30, 8, 1, '', true), 0, 10000),
            domain(ctl('price', '每件 x 的收益', 'Revenue per x', 1, 6, 3, 1, '', true), 1, 10000)],
        duration: p => searchTree(p).rows.length + 1, compare: ['a', 10, 8],
        fields: [['best', '已找到的整数收益', 'Best integer revenue', '', 0], ['bound', '当前上界', 'Current upper bound', '', 5],
            ['round', '四舍五入可行', 'Rounding feasible'], ['rule', '当前分支', 'Current branch'], ['visited', '已查节点', 'Nodes visited', '', 0]],
        inline: ['best', 'bound', 'round', 'rule'],
        data: (p, t, zh) => {
            const a = branchStep(p, t);
            return [t >= 1 ? a.now.value ?? '—' : '—', (a.done ? a.rows[0] : a.now).bound ?? '—', a.valid ? zh ? '是' : 'Yes' : zh ? '否' : 'No', a.done ? '—' : a.now.rule, t < 1 ? 0 : a.i + 1];
        },
        marks: p => [stop('start', '连续解', 'Relax', 0), stop('root', '查小数', 'Check fraction', 1),
            ...searchTree(p).rows.slice(1, 6).map((n, i) => stop('node' + i, n.rule, n.rule, i + 2)), stop('end', '核对整数解', 'Optimum', searchTree(p).rows.length + 1)],
        hint: ['改原料总数，查圆整后的红叉。点分支看上界为何能排除整片候选。', 'Change the budgets. Check the rounded cross and select a branch to see its upper bound.'],
        note: (p, t, zh) => {
            const a = branchStep(p, t);
            if (!t)
                return (zh ? '四舍五入要用 ' : 'Rounding uses ') + (2 * a.x + a.y) + ' / ' + p.a + ' A, ' + (a.x + 2 * a.y) + ' / ' + p.b + ' B.';
            if (a.done)
                return zh ? '所有分支查完。留下的点满足两条约束，其他分支都不能给出更高收益。' : 'All branches closed. The surviving point meets both budgets and no branch can beat its revenue.';
            return a.now.kind === 'split' ? (zh ? '有小数就沿那一维分到相邻的两个整数。中间没有合法整数。' : 'Branch on the two integers straddling a fraction. The gap contains no valid integer.') :
                a.now.kind === 'cut' ? (zh ? '这支即使允许小数也赢不了已经找到的整数解，可以整支停下。' : 'Even its relaxed optimum cannot improve the best integer, so prune this branch.') :
                    a.now.kind === 'empty' ? (zh ? '这组条件连一个连续可行点都没有。' : 'No feasible point, even with fractional units.') :
                        (zh ? '这支的连续最优点已经是整数，把它的收益记下来。' : 'The branch optimum is already integral. Keep its revenue.');
        },
        assume: ['两种非负整数产量，整份原料和整数单价。逐个裁半平面，在顶点上求连续最优值。先查上整一侧。网格点太多时只标候选。', 'Two nonnegative integer outputs with whole budgets and unit revenues. Clip half-planes, optimize over vertices and inspect the upward branch first. Dense dots omitted.'],
        caption: ['圆圈标连续解，叉标四舍五入，菱形标已找到的整数解。', 'Circle for relaxation, cross for rounding, diamond for best integer found.'],
        math: [tex `\max\,cx+2y,\quad x,y\in\mathbb{Z}_{\ge0}`, tex `2x+y\le A,\quad x+2y\le B`],
        source: 'Wolsey, Integer Programming, branch and bound · University of Washington notes',
    }),
};
//# sourceMappingURL=approximations-cells.js.map