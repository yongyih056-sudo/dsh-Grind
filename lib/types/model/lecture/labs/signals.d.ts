import { type Params } from './lab-kit.js';
export declare function tone(turns: number, sine?: boolean): number;
export declare function aliasAt(p: Params, n: number): readonly [number, number];
/** 同相同幅余弦在 f → ±f + k fs 下不变。正弦取负频会翻号，除非两列都为零。 */
export declare function aliasMatch(p: Params): boolean;
export declare const samplePoint: (t: number) => number;
export declare function filterAt(p: Params): {
    a: number | null;
    b: number | null;
    atEdge: boolean;
    seconds: number;
    input: (s: number) => number;
    output: (s: number) => number | null;
    ga: number | null;
    gb: number | null;
};
export declare const models: {
    aliaspair: import("./definitions.js").LessonLab;
    tonefilter: import("./definitions.js").LessonLab;
};
//# sourceMappingURL=signals.d.ts.map