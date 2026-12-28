import { lab, ctl, pick, stop, tex } from './lab-kit.js';
import { domain } from '../physics/controls.js';
export const rad = Math.PI / 180;
export const sphere = (a, b) => [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
export function routes(p, t) {
    const lat = p.lat * rad, arc = p.span * rad / 2, f = t / 6;
    const c = Math.abs(p.lat) === 90 ? 0 : Math.cos(lat), x = c * (p.span === 180 ? 0 : Math.cos(arc)), z = Math.sin(lat);
    const mid = Math.hypot(x, z), angle = 2 * Math.atan2(c * Math.sin(arc), mid);
    const great = (q) => {
        if (!mid)
            return sphere((2 * q - 1) * arc, 0); // 赤道对跖点，选赤道这条最短弧
        const d = angle * (q - .5), s = Math.cos(d);
        return [x / mid * s, Math.sin(d), z / mid * s];
    };
    const k = p.bend, u = 2 * f - 1, graph = (x, y) => [x, y, k * (x * x - y * y) / 2];
    const length = (x) => k ? .5 * (x * Math.hypot(1, k * x) + Math.asinh(k * x) / k) : x;
    return { great, angle, parallel: 2 * arc * c, lat, arc, f, graph, u,
        curvature: -((k / (1 + (k * u) ** 2)) ** 2), distance: length(u) + length(1) };
}
// 从北极沿子午线到 A，沿赤道向东到 B，再沿子午线返回。每一段沿大圆匀速走。
// 切向量在大圆所在平面中的分量同步旋转，垂直于该平面的分量保持不动。
export function carry(angle, t) {
    const a = angle * rad, c = Math.cos(a), s = Math.sin(a), h = Math.PI / 2;
    const d = t * (2 * h + a) / 6;
    let point, arrow;
    if (d < h) {
        point = [Math.sin(d), 0, Math.cos(d)];
        arrow = [Math.cos(d), 0, -Math.sin(d)];
    }
    else if (d < h + a) {
        point = sphere(d - h, 0);
        arrow = [0, 0, -1];
    }
    else {
        const f = t === 6 ? h : d - h - a;
        point = [c * Math.cos(f), s * Math.cos(f), Math.sin(f)];
        arrow = [c * Math.sin(f), s * Math.sin(f), -Math.cos(f)];
    }
    return { a, point, arrow, reach: 6 * h / (2 * h + a), returning: 6 * (h + a) / (2 * h + a), distance: d };
}
export const surfaces = {
    geodesic: lab({
        cue: /测地线|大圆航线|球面最短|鞍面曲率|鞍面与球面|geodesic|great.circle (?:distance|route)|saddle curvature/i,
        title: ['测地线与曲率', 'Geodesics and curvature'],
        why: ['两地纬度一样，沿地图上的水平直线走，路程就最短吗？', 'Two points have the same latitude. Is the horizontal line on the map the shortest route?'],
        controls: [pick('saddle', '曲面', 'Surface', [['球面', 'Sphere'], ['鞍面', 'Saddle']]),
            ctl('lat', '纬度', 'Latitude', -90, 90, 45, 1, '°'), ctl('span', '经度差', 'Longitude gap', 0, 180, 90, 1, '°'),
            domain(ctl('bend', '鞍面系数 k', 'Saddle k', 0, 2, 1, .1), 0, 100)],
        duration: 6, compare: p => p.saddle ? { ...p, bend: p.bend === 0 ? 1 : 0 } : { ...p, lat: p.lat === 0 ? 45 : 0 },
        fields: [['travel', '已走弧长', 'Arc traveled', '', 6], ['other', '沿纬线已走', 'Along parallel', '', 6], ['curvature', '高斯曲率', 'Gaussian curvature', '', 6], ['height', '当前位置高度', 'Height', '', 6]],
        data: (p, t) => { const a = routes(p, t); return p.saddle ? [a.distance, '—', a.curvature, a.graph(a.u, 0)[2]] : [a.angle * a.f, a.parallel * a.f, 1, a.great(a.f)[2]]; },
        marks: () => [stop('start', '出发', 'Start', 0), stop('middle', '中点', 'Midpoint', 3), stop('end', '抵达', 'Arrive', 6)],
        hint: ['拖起点改变纬度。再切到鞍面，比较穿过原点的测地线与沿途曲率。', 'Drag a start to change latitude. Switch to the saddle and inspect curvature along its symmetry geodesic.'],
        note: (p, t, zh) => p.saddle ? (zh ? '沿对称截面 y=0 走，切向转弯为 0。弧长由截面曲线积分。' : 'On the symmetry section y=0 the geodesic curvature vanishes. Integrate along the section for distance.') :
            zh ? '蓝线在过球心的平面里。等距经纬图上的水平线是纬线，在赤道以外通常更长。' : 'The blue arc lies in a plane through the center. A horizontal path on a latitude-longitude map usually takes longer off the equator.',
        assume: ['单位球，短弧与纬线同步走各自路程的相同比例。鞍面沿 x 从 −1 到 1，y=0，k=0 是平面。曲面用正投影。', 'Unit sphere with equal fractions along the short arc and the parallel. Saddle section y=0 from −1 to 1. k=0 is flat. Orthographic views.'],
        math: [tex `d=2\arcsin(\cos\varphi\sin(\Delta\lambda/2))`, tex `s=\Delta\lambda\cos\varphi`, tex `z=\tfrac k2(x^2-y^2),\quad K(x,0)=\frac{-k^2}{(1+k^2x^2)^2}`],
        source: 'MathWorld · Spherical Distance, Great Circle, Hyperbolic Paraboloid, Gaussian Curvature', inline: ['travel', 'other', 'curvature'],
    }),
    transport: lab({
        cue: /平行移动|平行输运|平行运输|球面三角形.{0,6}曲率|高斯曲率与平行|parallel transport|spherical holonomy/i,
        title: ['平行移动与高斯曲率', 'Parallel transport on a sphere'],
        why: ['沿球面走一个三角形，沿途都不在切平面里转箭头。回到北极，它还指向原来的方向吗？', 'Go around a spherical triangle without turning the arrow in its tangent plane. At the north pole does it point as before?'],
        controls: [ctl('angle', '赤道上向东走', 'Equator arc', 0, 180, 90, 1, '°'),
            domain(ctl('radius', '半径', 'Radius', .1, 5, 1, .1, 'm'), 1e-4, 1e8, 'positive sphere radius')],
        duration: 6, compare: ['angle', 45, 90],
        fields: [['turn', '回到北极转过', 'Turn at return', '°', 4], ['area', '围住的面积', 'Enclosed area', 'm²', 6], ['curvature', '高斯曲率', 'Gaussian curvature', 'm⁻²', 6], ['length', '已走路程', 'Distance', 'm', 5]],
        data: (p, t) => { const a = carry(p.angle, t), r = p.radius; return [t === 6 ? Math.atan2(a.arrow[1], a.arrow[0]) / rad : '—', a.a * r * r, 1 / (r * r), a.distance * r]; },
        marks: p => {
            const a = carry(p.angle, 0);
            return [stop('start', '北极', 'North pole', 0), stop('first', '赤道 A', 'Equator A', a.reach),
                ...(p.angle ? [stop('second', '赤道 B', 'Equator B', a.returning)] : []), stop('end', '回到北极', 'Back north', 6)];
        },
        given: (p, zh) => zh ? `从北极到赤道，向东走 ${p.angle}°，再沿经线返回。` : `Walk from the north pole to the equator, go east ${p.angle}°, then head north.`,
        forecast: { at: 'end', direct: true, label: '返回时转角', en: 'Return angle', unit: '°', scale: () => ({ min: 0, max: 180, step: 1, start: 0 }),
            read: p => p.angle, explain: (p, t, zh) => zh ? `沿赤道时箭头始终朝南。最后沿另一条经线回北极，方向就转了 ${p.angle}°。` :
                `The arrow keeps pointing south along the equator. The return meridian turns the final direction by ${p.angle}°.` },
        hint: ['下方选赤道弧。看箭头在赤道上朝哪儿，再从北极正上方对照前后方向。', 'Pick an equatorial arc. Follow the arrow, then compare the start and finish from above the pole.'],
        note: ['角度取弧度时，转角等于高斯曲率乘球面三角形面积。半径扩大后两个因子正好抵消。', 'In radians the turn equals curvature times spherical area. Changing the radius cancels between those factors.'],
        assume: ['圆球上三段大圆弧，起始箭头指向 A。箭长为示意，曲面正投影。旋转取从北极上方看的逆时针角。', 'Three great-circle segments. Start pointing toward A. Arrow length is illustrative. Orthographic projection. Measure counterclockwise from above the pole.'],
        math: [tex `K=R^{-2},\quad A=R^2\theta`, tex `\Delta\alpha=\int_T K\,dA=\theta`],
        source: 'ANU · Andrews, Differential Geometry 8, Connections · SLAC-PUB-3909, parallel transport on a sphere', inline: ['turn', 'area', 'curvature'],
    }),
};
//# sourceMappingURL=analytic-surfaces.js.map