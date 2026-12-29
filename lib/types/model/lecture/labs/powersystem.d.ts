import { type Params } from './lab-kit.js';
export declare function flowBalance(p: Params): {
    local: number;
    net: number;
    signed: number | null;
    required: number | null;
    whenIn: number;
    whenOut: number;
    residual: number | null;
};
export declare function anglePower(p: Params, angle: number): {
    maxPu: number;
    maxMW: number;
    pu: number;
    mw: number;
};
export declare function powerRoots(p: Params): number[];
export declare const sweptAngle: (p: Params, t: number) => number;
export declare const rootText: (p: Params, zh: boolean, through?: number) => string;
export declare function swing(p: Params, t: number): {
    slope: number;
    f: number;
    change: number;
};
export declare const models: {
    gridbalance: import("./definitions.js").LessonLab;
    powerangle: import("./definitions.js").LessonLab;
    inertiaresponse: import("./definitions.js").LessonLab;
};
//# sourceMappingURL=powersystem.d.ts.map