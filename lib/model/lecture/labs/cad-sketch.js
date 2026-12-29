import { clamp, ctl, fmt, lab, pick, stop, tex } from './lab-kit.js';
const locks = [['仅定尺寸', 'Size only'], ['左下角在 x 轴', 'Corner on x-axis'], ['左下角锁原点', 'Corner at origin']];
/** The independent coordinates are those of the lower-left corner. The replay
 * probes each translation in turn. Direct dragging sets the two targets together. */
export function sketchAt(p, t) {
    const dx = p.dx * clamp(t / 2), dy = p.dy * clamp((t - 2) / 2);
    const x = p.lock === 2 ? 0 : dx, y = p.lock === 0 ? dy : 0;
    return { dx, dy, x, y, dof: 2 - p.lock, stopX: dx !== x, stopY: dy !== y };
}
function explain(p, _t, zh) {
    if (p.lock === 2)
        return zh ? '左下角与原点重合，x 和 y 都固定为 0。' : 'The corner coincides with the origin. Both x and y are fixed at zero.';
    if (p.lock === 1)
        return zh ? '左下角在 x 轴上，只限制 y = 0，横坐标仍能改变。' : 'On the x-axis, only y is fixed at zero. The corner can still slide horizontally.';
    return zh ? '尺寸固定两条边的长度，左下角的 x 和 y 仍能独立改变。' : 'The dimensions fix side lengths. The corner can still move independently in x and y.';
}
export const sketchlock = lab({
    cue: /矩形草图|草图(?:欠|全)?约束|草图.{0,20}(?:平移|自由度|位置约束|尺寸约束|全约束)|尺寸(?:约束|锁定|固定).{0,10}位置(?:约束|锁定|固定)|(?:平移自由度|位置约束).{0,10}(?:矩形|草图)|constrained sketch|sketch (?:constraints|degrees of freedom|rectangle)|rectangle.{0,20}(?:sketch|translation|degrees of freedom)/i,
    title: ['矩形草图的平移自由度', 'Translation of a constrained sketch'],
    why: ['长和宽都标好了，为什么整个框还拖得动？', 'Both dimensions are set. Can the whole rectangle still move?'],
    controls: [pick('lock', '位置约束', 'Position constraint', locks),
        ctl('dx', '尝试横移', 'Requested x', -30, 30, 20, 1, 'mm'), ctl('dy', '尝试竖移', 'Requested y', -20, 20, 15, 1, 'mm'),
        ctl('width', '锁定宽度', 'Fixed width', 50, 100, 80, 1, 'mm'), ctl('height', '锁定高度', 'Fixed height', 20, 48, 40, 1, 'mm')],
    primary: 'lock', duration: 4, compare: p => ({ ...p, lock: (p.lock + 1) % 3 }),
    fields: [['dof', '平移自由度', 'Translational DOF', '', 0], ['x', '实际 x', 'Actual x', 'mm'], ['y', '实际 y', 'Actual y', 'mm'],
        ['requestX', '目标 x', 'Target x', 'mm'], ['requestY', '目标 y', 'Target y', 'mm'], ['blocked', '本次受阻方向', 'Blocked in this drag']],
    inline: ['dof', 'x', 'y', 'requestX', 'requestY', 'blocked'],
    data: (p, t, zh) => {
        const { dof, x, y, dx, dy, stopX, stopY } = sketchAt(p, t);
        return [dof, x, y, dx, dy, stopX && stopY ? 'x, y' : stopX ? 'x' : stopY ? 'y' : zh ? '无' : 'None'];
    },
    marks: () => [stop('start', '原位置', 'Start', 0), stop('across', '试横移', 'Try x', 2), stop('end', '再试竖移', 'Then try y', 4)],
    frame: (p, t, zh) => {
        const { dx, dy } = sketchAt(p, t);
        return (zh ? '目标 ' : 'Target ') + `(${fmt(dx)}, ${fmt(dy)}) mm`;
    },
    forecast: { at: 'end', direct: true, label: '平移自由度', en: 'Translational DOF', unit: '', digits: 0,
        scale: () => ({ min: 0, max: 2, step: 1, start: 0 }), read: (p, t) => sketchAt(p, t).dof, explain },
    given: (p, zh) => zh ? `封闭矩形 ${p.width} × ${p.height} mm，边始终水平或竖直。左下角从原点出发。${locks[p.lock][0]}。`
        : `Closed ${p.width} × ${p.height} mm rectangle with horizontal and vertical sides. Lower-left corner starts at the origin. ${locks[p.lock][1]}.`,
    feedback: explain,
    hint: ['拖动实线框，切换上方约束再试。虚线框是没能到达的位置。也可用方向键横移、竖移。', 'Drag the solid frame. Switch constraints and repeat. Dashes show an unreachable target. Arrow keys move the target in x and y.'],
    note: ['看左下角能独立改变几个坐标。一次只往右拖，并不证明竖向已经锁住。', 'Count independent coordinates of the lower-left corner. A horizontal drag alone does not establish that y is locked.'],
    assume: ['只研究长宽已定、边与坐标轴平行的闭合矩形，不能旋转或变形。左下角起点为原点，起点本身不构成约束。改尺寸是编辑参数，拖动期间尺寸不变。', 'A closed axis-aligned rectangle of fixed size, without rotation or deformation. Starting at the origin imposes no constraint by itself. Changing a dimension is a separate edit.'],
    math: [tex `T_2=\mathbb{R}^2`, tex `T_1=\{(x,0)\mid x\in\mathbb{R}\}`, tex `T_0=\{(0,0)\}`],
    source: 'Onshape Help · Dimension, Working with Constraints, Coincident · planar translation',
});
//# sourceMappingURL=cad-sketch.js.map