import { alignedWidth, resize, subtraction } from './cad-resize.js';
import { ctl, fmt, lab, stop, tex } from './lab-kit.js';
const alignment = (p) => alignedWidth(p.left, p.right);
/** 两块板共享宽度。孔心横坐标都从左边读，驱动尺寸则各从自己的基准量。 */
export function offsetAt(p, t) {
    const start = p.initial, aligned = alignment(p);
    const { value: width, crossing } = resize(start, p.width, aligned, t);
    const leftX = p.left, rightX = width === aligned ? leftX : width - p.right;
    return { width, leftX, rightX, shift: width - start, gap: Math.abs(rightX - leftX), crossing };
}
function explain(p, t, zh) {
    const { width, rightX } = offsetAt(p, t);
    return zh ? `从左到右，甲的孔心坐标加上右距就是板宽。${subtraction(width, p.right, rightX)} mm。`
        : `The upper centre and its right offset span the width. ${subtraction(width, p.right, rightX)} mm.`;
}
export const holeoffset = lab({
    cue: /(?:尺寸驱动|板宽与|板宽控制|基准边与)孔位|孔位随(?:尺寸|板宽)(?:变化|改变)|孔心.{0,18}(?:基准|右边|左边|右距|左距|右侧|左侧|板宽)|(?:板宽|基准边|改宽).{0,32}孔心|孔位与基准|hole (?:offset|position)|hole cent(?:er|re).{0,32}(?:left|right|edge)/i,
    title: ['孔位与基准边', 'Hole offset from a reference edge'],
    why: ['两个孔起初对齐。把板拉宽，它们还对得上吗？', 'Will aligned holes stay together as the plates widen?'],
    controls: [
        { ...ctl('width', '改后板宽', 'Final width', 75, 150, 120, 1, 'mm'), crossing: alignment },
        ctl('initial', '原板宽', 'Original width', 75, 150, 80, 1, 'mm'),
        ctl('right', '甲锁定右距', 'Upper · right offset', 5, 70, 10, 1, 'mm'),
        ctl('left', '乙锁定左距', 'Lower · left offset', 5, 70, 70, 1, 'mm')
    ],
    duration: 4, compare: ['width', 80, 120],
    fields: [['rightX', '甲孔心 x', 'Upper x', 'mm'], ['leftX', '乙孔心 x', 'Lower x', 'mm'],
        ['gap', '横向间距', 'Horizontal gap', 'mm'], ['shift', '甲的位移', 'Upper shift', 'mm'], ['span', '当前板宽', 'Width now', 'mm']],
    inline: ['rightX', 'leftX', 'gap', 'shift', 'span'],
    data: (p, t) => { const a = offsetAt(p, t); return [a.rightX, a.leftX, a.gap, a.shift, a.width]; },
    marks: (p, end) => {
        const { crossing } = offsetAt(p, 0);
        return [stop('start', '原板宽', 'Original', 0), crossing !== undefined ? stop('align', '两孔对齐', 'Aligned', crossing)
                : stop('half', '改宽一半', 'Halfway', end / 2), stop('end', '改后板宽', 'Resized', end)];
    },
    frame: (p, t, zh) => (zh ? '板宽 ' : 'Width ') + fmt(offsetAt(p, t).width) + ' mm',
    forecast: { at: 'end', direct: true, label: '甲孔心的横坐标', en: 'Upper hole x', unit: 'mm',
        scale: () => ({ min: 0, max: 150, step: 1, start: 0 }), read: (p, t) => offsetAt(p, t).rightX, explain },
    given: (p, zh) => zh ? `左边固定在 x = 0，向右为正。板宽 ${p.initial} → ${p.width} mm。甲锁右距 ${p.right} mm，乙锁左距 ${p.left} mm。`
        : `Left edges fixed at x = 0. Positive to the right. Width ${p.initial} → ${p.width} mm. Upper offset ${p.right} mm from right, lower ${p.left} mm from left.`,
    feedback: (p, t, zh) => {
        const { gap } = offsetAt(p, t);
        return zh ? `${gap ? '两孔横向相差 ' + fmt(gap) + ' mm' : '两孔对齐'}。甲跟着右边，乙跟着固定的左边。`
            : `${gap ? 'Horizontal gap ' + fmt(gap) + ' mm' : 'The holes line up'}. The upper hole follows the right edge. The lower tracks the fixed left edge.`;
    },
    hint: ['左边定在零点。拖右边同时改两板的宽度，辨认每个孔锁定哪一边的距离。', 'Fix both left edges at zero. Drag the right edge of both plates and check which distance each hole holds.'],
    note: ['看孔心到彩色边的那一段。改板宽时，只有锁定右距的孔心才随右边等量移动。', 'Follow each coloured span. Only the hole tied to the moving right edge shifts by the change in width.'],
    assume: ['两板左边固定在 x = 0，向右为正。孔心到基准边量水平距离，孔径仅示意。只改宽度时两个锁定尺寸保持不变。', 'Both left edges stay at x = 0. Positive x points right. Horizontal centre offsets stay constant during resizing. Hole diameter is illustrative.'],
    math: [tex `x_R=W-d_R`, tex `x_L=d_L`, tex `s=|x_R-x_L|`],
    source: 'Onshape Help · Dimension (horizontal distances) · Cartesian coordinates',
});
//# sourceMappingURL=cad-offset.js.map