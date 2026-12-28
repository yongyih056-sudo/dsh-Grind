import { lab, ctl, stop, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
// M26. 圆锥 x²+y²=(κz)²，平面内的正交坐标 (u,v) 从左母线的交点起量。
// v²=2ℓu+(e²−1)u²。选择 κ ≥ 1 使任何演示的离心率都有真实切面，不能把侧投影当正视图。
export function cutConic(p, t) {
    const e = p.ecc, l = p.latus, k = Math.max(1, e), s = e / Math.hypot(1, k), c = Math.sqrt(1 - s * s);
    const radius = l / (c + k * s);
    const cap = l * (e < 1 ? Math.min(4, 2 / (1 - e * e)) : 4), u = cap * ((t - 3) / 3) ** 2;
    const v = (t > 3 ? -1 : 1) * Math.sqrt(Math.max(0, u * (2 * l + (e * e - 1) * u)));
    const focus = l / (1 + e), line = e ? -focus / e : null;
    const x = -radius + c * u, z = radius / k + s * u;
    return { e, l, k, s, c, radius, u, v, x, z, focus, line, cap, dF: Math.hypot(u - focus, v), dLine: line === null ? null : u - line,
        angle: Math.asin(s) * 180 / Math.PI, kind: e === 0 ? 0 : e < 1 ? 1 : e === 1 ? 2 : 3 };
}
export const conicName = (i, zh) => (zh ? ['圆', '椭圆', '抛物线', '双曲线'] : ['Circle', 'Ellipse', 'Parabola', 'Hyperbola'])[i];
export const dot3 = (v, w) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
export const cross3 = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
export const unit3 = (v) => { const n = Math.hypot(...v); return [v[0] / n, v[1] / n, v[2] / n]; };
export const corners = Array.from({ length: 8 }, (_, i) => [1, 2, 4].map(bit => (i & bit) ? .5 : -.5));
export const edges3 = corners.flatMap((_, i) => [1, 2, 4].filter(bit => !(i & bit)).map(bit => [i, i | bit]));
const planes = (p) => {
    const n = [p.a, p.b, 1], span = 1 + Math.abs(n[0]) + Math.abs(n[1]);
    return { n, span };
};
// 分类变更只会发生在截面经过顶点的时候。退化成一条棱或和一个面重合时也要保留端点。
export function cubeEvents(p) {
    const { n, span } = planes(p);
    const times = corners.map(v => 3 + 6 * dot3(n, v) / span).sort((a, b) => a - b);
    return times.filter((t, i) => t > 1e-10 && t < 6 - 1e-10 && (!i || t - times[i - 1] > 1e-10));
}
export function section(p, t) {
    const { n, span } = planes(p), d = span * (t / 6 - .5), points = [];
    const f = (x) => dot3(n, x) - d;
    const put = (x) => { if (!points.some(y => Math.hypot(y[0] - x[0], y[1] - x[1], y[2] - x[2]) < 1e-11))
        points.push(x); };
    for (const [i, j] of edges3) {
        const x = corners[i], y = corners[j], a = f(x), b = f(y);
        if (Math.abs(a) < 1e-13 * span)
            put(x);
        if (Math.abs(b) < 1e-13 * span)
            put(y);
        if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) >= 1e-13 * span) {
            const w = a / (a - b);
            put([x[0] + (y[0] - x[0]) * w, x[1] + (y[1] - x[1]) * w, x[2] + (y[2] - x[2]) * w]);
        }
    }
    const center = points.reduce((q, x) => [q[0] + x[0] / points.length, q[1] + x[1] / points.length, q[2] + x[2] / points.length], [0, 0, 0]);
    const r = unit3([1, 0, -n[0]]), s = unit3(cross3(n, r));
    const out = points.map(p => ({ p, x: dot3(p, r) - dot3(center, r), y: dot3(p, s) - dot3(center, s) }))
        .sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
    const area = Math.abs(out.reduce((sum, a, i) => {
        const b = out[(i + 1) % out.length];
        return sum + a.x * b.y - b.x * a.y;
    }, 0)) * .5 * p.side ** 2;
    return { n, out, center, area, d: d * p.side, edges: out.length < 3 ? 0 : out.length };
}
export const geometry = {
    conic: lab({
        inline: ['name', 'focus', 'direct', 'e', 'angle'],
        title: ['圆锥曲线与离心率', 'Conic sections and eccentricity'],
        cue: /圆锥曲线|离心率|^(?:椭圆|双曲线|抛物线|ellipse|hyperbola|parabola)$|椭圆焦点|双曲线焦点|抛物线焦点|焦点与准线|conic section|eccentricity of (?:a|an|the) (?:parabola|ellips|hyperbola)|focus and directrix/i,
        why: ['把切面转到平行于一条母线，得到的是半个椭圆吗？', 'When the plane becomes parallel to a generator of the cone, do we get half an ellipse?'],
        controls: [domain(ctl('ecc', '离心率 e', 'Eccentricity', 0, 1.5, 1, .05), 0, 20, 'nonnegative focus/directrix ratio for this conic window'),
            domain(ctl('latus', '半通径 ℓ', 'Semilatus rectum', .2, 3, 1, .1), .001, 1e4, 'positive semilatus rectum, excludes a cut through the tip')],
        duration: 6, compare: ['ecc', .5, 1],
        fields: [['name', '截线', 'Section'], ['focus', '到焦点', 'Distance to focus', '', 6], ['direct', '到准线', 'To directrix', '', 6], ['e', '两距离的比', 'Distance ratio'], ['angle', '切面倾角', 'Cut angle', '°']],
        data: (p, t, zh) => { const a = cutConic(p, t); return [conicName(a.kind, zh), a.dF, a.dLine ?? '—', a.dLine === null ? '—' : a.dF / a.dLine, a.angle]; },
        marks: () => [stop('far', '远端或窗口边缘', 'Far point or window', 0), stop('test', '量两段', 'Measure', 1.5), stop('vertex', '顶点', 'Vertex', 3), stop('return', '另一侧', 'Other side', 4.5), stop('end', '窗口末端', 'Window end', 6)],
        hint: ['点一种切法，沿曲线拖点，比较到 F 和虚线的距离。', 'Select a cut, drag along the curve and compare distances to F and the dashed line.'],
        note: (p, t, zh) => p.ecc === 0 ? (zh ? '圆的焦点在圆心，没有有限准线。' : 'The circle has a focus at its center and no finite directrix.') :
            zh ? '比值小于 1 是椭圆，等于 1 是抛物线，大于 1 是双曲线。开口的曲线会延伸到画面外。' : 'Below one gives an ellipse, one a parabola and above one a hyperbola. Open curves continue beyond the window.',
        assume: ['双圆锥，切面不过尖点。半通径 ℓ 固定，锥斜率 κ 取 1 与 e 的较大值。用切面内的正交坐标，右图窗口只追踪一支，取 u≤4ℓ。', 'Double cone, cut avoids apex. Fixed semilatus rectum, cone slope max(1,e). Orthogonal coordinates within the plane. Follow one branch up to u=4ℓ.'],
        caption: ['侧视图和截面图分别缩放。右图实线连焦点，虚线段量到准线。', 'Side and section views independently scaled. Solid to focus, dashed to directrix.'],
        math: [tex `x^2+y^2=\kappa^2z^2,\quad e=\sqrt{1+\kappa^2}\sin\theta`, tex `v^2=2\ell u+(e^2-1)u^2`, tex `PF=e\,d(P,\text{directrix})\quad(e>0)`],
        source: 'OpenStax Calculus 2, 7.5 · Conic Sections · MathWorld Conic Section',
    }),
    cubeplane: lab({
        title: ['立方体截面与正视图', 'Plane sections of a cube'],
        cue: /(?:正方体|立方体|立体几何)的?截面|截面.{0,6}(?:立方体|正方体)|立方体.{0,5}截[面线]|截[面取].{0,5}正方体|平面截立方体|plane sections? of a cube|cube cross.section|slicing a cube/i,
        why: ['用一个平面切正方体，截面最多只有 4 条边吗？', 'Can a plane cut a cube in more than four edges?'],
        controls: [domain(ctl('side', '棱长', 'Side length', .5, 4, 1, .1), .0001, 1e5, 'positive edge length'),
            ...['a', 'b'].map(k => domain(ctl(k, k, k, -3, 3, 1, .1), -100, 100))],
        duration: 6, compare: ['b', 0, 1], inline: ['count', 'area', 'offset'],
        fields: [['count', '多边形边数', 'Sides'], ['area', '真实截面积', 'Section area', '', 7], ['points', '不同交点', 'Distinct vertices'], ['offset', '方程右端 d', 'Plane constant', '', 5]],
        data: (p, t) => { const a = section(p, t); return [a.edges, a.area, a.out.length, a.d]; },
        marks: p => [stop('start', '刚接触', 'First contact', 0), ...cubeEvents(p).filter(t => Math.abs(t - 3) > 1e-10).map((t, i) => stop('corner' + i, '过顶点 ' + (i + 1), 'Corner ' + (i + 1), t)),
            stop('center', '过中心', 'Center', 3), stop('end', '最后接触', 'Last contact', 6)].sort((a, b) => a.t - b.t),
        forecast: { at: 'center', direct: true, label: '截面边数', en: 'Sides of the section', unit: '', digits: 0,
            scale: () => ({ min: 3, max: 6, step: 1, start: 4 }), read: p => section(p, 3).edges,
            explain: (p, t, zh) => {
                const a = section(p, 3);
                return zh ? '平面和棱共有 ' + a.out.length + ' 个不同交点。沿截面边界每相邻两点连出一条边。' :
                    'There are ' + a.out.length + ' distinct edge intersections. Join successive points around the cut.';
            } },
        given: (p, zh) => zh ? '过中心，法向量 (' + p.a + ', ' + p.b + ', 1)。' : 'Through the center, with normal (' + p.a + ', ' + p.b + ', 1).',
        hint: ['上下拖左侧的切面位置。换倾斜方向，再数右图顶点。', 'Scrub the cut vertically. Tilt it, then count the vertices on the right.'],
        note: (p, t, zh) => section(p, t).edges ? (zh ? '每个面至多贡献一条边。换到截面的正视图，投影挤在一起的点就能分开看。' : 'Each face contributes at most one edge in a proper cut. The face-on view separates projected vertices.') :
            (zh ? '只剩一个点或一条棱，面积为 0。' : 'Contact is a vertex or edge with zero area.'),
        caption: ['左图是平行投影，右图正对截面。长度用题目单位，面积用平方单位。', 'Parallel projection on left. Face-on section at right. Area in squared input units.'],
        assume: ['正方体以原点为中心，截面法向量 (a,b,1)，沿法向扫描。逐棱求交并去重，投到面内正交基求面积。', 'Centered cube, plane normal (a,b,1). Sweep across the cube. Deduplicate edge intersections, then measure area in an orthonormal plane basis.'],
        math: [tex `ax+by+z=d`, tex `S=\tfrac12\left|\sum_i (u_i v_{i+1}-v_i u_{i+1})\right|`],
        source: 'MathWorld · Cube · University of Utah 2015 senior contest, plane sections',
    }),
};
//# sourceMappingURL=discrete-geometry.js.map