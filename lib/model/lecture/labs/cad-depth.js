import { ctl, fmt, lab, stop, tex } from './lab-kit.js';
import { resize, subtraction } from './cad-resize.js';
/** Distances measured into the stock from its stationary top face. */
export function depthAt(p, t) {
    const depth = p.depth;
    const { value: thickness, crossing } = resize(p.initial, p.thickness, depth, t);
    const cut = Math.min(depth, thickness), floor = thickness - cut;
    return { thickness, cut, floor, open: depth >= thickness, through: thickness, crossing };
}
function reason(p, t, zh) {
    const { thickness, cut, floor, open } = depthAt(p, t);
    if (open) {
        if (p.depth === thickness)
            return zh ? '切深恰好等于板厚，切到下表面就开口。' : 'Depth equals thickness. Reaching the underside opens the hole.';
        return zh ? '设定切深超过板厚，材料已切穿，底厚按 0 计。' : 'The cut extends beyond the plate. No material remains under the opening.';
    }
    return zh ? `甲从顶面切入 ${fmt(cut)} mm，剩下 ${subtraction(thickness, cut, floor)} mm。`
        : `The left cut removes ${fmt(cut)} mm. The floor is ${subtraction(thickness, cut, floor)} mm thick.`;
}
export const boredepth = lab({
    cue: /平底圆?孔|孔底.{0,15}(?:材料|底厚|板厚|在哪)|(?:圆孔|切除|钻孔|定深|板厚).{0,28}贯穿全部|贯穿全部.{0,12}(?:圆孔|板厚|切深|切除|剖面)|固定切深|(?:板厚|圆孔).{0,22}(?:剖面|剖开|切深|贯穿)|盲孔.{0,6}(?:通孔|贯穿孔)|孔深.{0,8}(?:板厚|底厚|剖面)|blind (?:hole|bore|cut)|through[- ]all (?:cuts?|holes?|bores?)|bore depth|flat[- ]bottom(?:ed)? hole/i,
    title: ['固定切深与贯穿全部', 'Fixed bore depth and through-all cuts'],
    why: ['从上面看都是圆。加厚后，哪一个孔会长出底？', 'Which bore gains a floor as the plate thickens?'],
    controls: [
        { ...ctl('thickness', '改后板厚', 'Final thickness', 4, 24, 16, .5, 'mm'), crossing: p => p.depth },
        ctl('initial', '原板厚', 'Original thickness', 4, 24, 12, .5, 'mm'),
        { ...ctl('depth', '甲固定切深', 'Fixed cut depth', 1, 24, 12, .5, 'mm'), crossing: p => p.thickness }
    ],
    primary: 'thickness', duration: 4, compare: p => ({ ...p, depth: p.depth === p.thickness ? p.thickness / 2 : p.thickness }),
    fields: [['floor', '甲底厚', 'Left floor', 'mm'], ['cut', '甲实切深度', 'Left cut in stock', 'mm'],
        ['through', '乙实切深度', 'Right cut in stock', 'mm'], ['thick', '当前板厚', 'Thickness', 'mm'],
        ['state', '甲孔底', 'Left floor state'], ['exit', '乙孔底', 'Right floor state']],
    inline: ['floor', 'cut', 'through', 'thick', 'state', 'exit'],
    data: (p, t, zh) => {
        const { floor, cut, through, thickness, open } = depthAt(p, t), none = zh ? '无底' : 'Open';
        return [floor, cut, through, thickness, open ? none : zh ? '有底' : 'Closed', none];
    },
    marks: (p, end) => {
        const { crossing } = depthAt(p, 0);
        return [stop('start', '原板厚', 'Original', 0), crossing !== undefined ? stop('flush', '恰好切穿', 'Just through', crossing)
                : stop('half', '厚度改到一半', 'Halfway', end / 2), stop('end', '改后板厚', 'Resized', end)];
    },
    frame: (p, t, zh) => (zh ? '板厚 ' : 'Thickness ') + fmt(depthAt(p, t).thickness) + ' mm',
    forecast: { at: 'end', direct: true, label: '甲的剩余底厚', en: 'Left floor thickness', unit: 'mm',
        scale: p => ({ min: 0, max: p.thickness, step: .5, start: 0 }), read: (p, t) => depthAt(p, t).floor, explain: reason },
    given: (p, zh) => zh ? `板厚 ${p.initial} → ${p.thickness} mm，顶面固定。两孔垂直切入，甲定深 ${p.depth} mm、平底，乙贯穿全部。`
        : `Thickness ${p.initial} → ${p.thickness} mm, top faces fixed. Both cuts are normal to the top. Left flat cut ${p.depth} mm, right through all.`,
    feedback: (p, t, zh) => reason(p, t, zh) + (zh ? '乙始终贯穿。' : ' The right hole always passes through.'),
    hint: ['拖底边改板厚，再拖左侧标记改甲的切深。看剖面里孔口下方的斜线何时消失。', 'Drag the underside to resize both plates. Drag the left marker to change cut depth. Watch the hatching beneath the hole.'],
    note: ['剖面里的斜线是材料。定深孔的实际切入量最多等于板厚，贯穿全部则一直切到下表面。', 'Hatching marks solid stock. A fixed cut removes at most the thickness. Through all always reaches the underside.'],
    assume: ['均匀平板，单个直圆孔从固定顶面沿法向切入，无锥尖。底厚取沿孔轴剩余的材料厚度，开口计 0。孔径与板面轮廓示意。', 'Uniform plates, straight cylindrical cuts normal to fixed top faces, no drill tip. Floor thickness is stock left on the axis, zero at an opening. Footprints and diameters are illustrative.'],
    math: [tex `c=\min(d,T)`, tex `b=T-c`, tex `c_{\rm through}=T`],
    source: 'Onshape Help · Extrude · Remove, Blind and Through all',
});
//# sourceMappingURL=cad-depth.js.map