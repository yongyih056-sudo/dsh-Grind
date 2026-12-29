import { type Params } from './lab-kit.js';
export declare const scanTime = 6;
export declare function beamLoads(p: Params): {
    x: number;
    f: number;
}[];
export declare function beamError(p: Params, zh: boolean): string[];
export declare function beamState(p: Params, t: number): {
    L: number;
    loads: {
        x: number;
        f: number;
    }[];
    total: number;
    A: number;
    B: number;
    corners: {
        x: number;
        m: number;
        left: number;
        right: number;
    }[];
    x: number;
    before: number;
    after: number;
    M: number;
    peak: number;
    from: number;
    to: number;
};
export type Beam = ReturnType<typeof beamState>;
export declare const peakLabel: (a: Beam) => string;
export declare const models: {
    simplebeam: import("./definitions.js").LessonLab;
};
//# sourceMappingURL=statics.d.ts.map