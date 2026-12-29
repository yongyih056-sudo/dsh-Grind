import { type Params } from './lab-kit.js';
/** Distances measured into the stock from its stationary top face. */
export declare function depthAt(p: Params, t: number): {
    thickness: number;
    cut: number;
    floor: number;
    open: boolean;
    through: number;
    crossing: number | undefined;
};
export declare const boredepth: import("./definitions.js").LessonLab;
//# sourceMappingURL=cad-depth.d.ts.map