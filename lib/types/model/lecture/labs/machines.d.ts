import { type Params } from './lab-kit.js';
export declare const crest: (p: Params, k: number) => number;
/** 只交换 B 和 C 的时序。观测侧、三根绕组的空间正轴和 t=0 的参考轴都不动。 */
export declare function phaseFrame(p: Params, t: number): {
    theta: number;
    values: number[];
    axes: (readonly [number, number])[];
    components: (readonly [number, number])[];
    x: number;
    y: number;
    magnitude: number;
    mechanical: number;
    rpm: number;
    ms: number;
};
export declare const phaseText: (p: Params) => string;
/** 相电流以流入负载为正。中性线以回源为正。谐波与基波按各自频率相加。 */
export declare function neutralState(p: Params): {
    x: number;
    y: number;
    mag: number;
    angle: number | null;
    third: number;
    rms: number;
    meters: number[];
};
export declare function neutralSteps(p: Params, t: number): {
    points: [[number, number], [number, number], [number, number], [number, number]];
    x: number;
    y: number;
    mag: number;
    angle: number | null;
    third: number;
    rms: number;
    meters: number[];
};
export declare const models: {
    threephase: import("./definitions.js").LessonLab;
    rotatingfield: import("./definitions.js").LessonLab;
    neutralwire: import("./definitions.js").LessonLab;
};
//# sourceMappingURL=machines.d.ts.map