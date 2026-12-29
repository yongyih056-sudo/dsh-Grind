import { type Params } from './lab-kit.js';
/** 两块板共享宽度。孔心横坐标都从左边读，驱动尺寸则各从自己的基准量。 */
export declare function offsetAt(p: Params, t: number): {
    width: number;
    leftX: number;
    rightX: number;
    shift: number;
    gap: number;
    crossing: number | undefined;
};
export declare const holeoffset: import("./definitions.js").LessonLab;
//# sourceMappingURL=cad-offset.d.ts.map