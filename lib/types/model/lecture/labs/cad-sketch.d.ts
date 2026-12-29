import { type Params } from './lab-kit.js';
/** The independent coordinates are those of the lower-left corner. The replay
 * probes each translation in turn. Direct dragging sets the two targets together. */
export declare function sketchAt(p: Params, t: number): {
    dx: number;
    dy: number;
    x: number;
    y: number;
    dof: number;
    stopX: boolean;
    stopY: boolean;
};
export declare const sketchlock: import("./definitions.js").LessonLab;
//# sourceMappingURL=cad-sketch.d.ts.map