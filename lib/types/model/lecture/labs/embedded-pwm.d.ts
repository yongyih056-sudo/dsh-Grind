import { type Params } from './lab-kit.js';
export declare function pwm(p: Params, t: number): {
    clock: number;
    top: number;
    compare: number;
    ticks: number;
    elapsed: number;
    count: number;
    high: number;
    period: number;
    duty: number;
    hz: number;
    level: number;
    width: number;
};
export declare const countScale: (p: Params) => {
    min: number;
    max: number;
    step: number;
    start: number;
};
export declare const timer: import("./definitions.js").LessonLab;
//# sourceMappingURL=embedded-pwm.d.ts.map