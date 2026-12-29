import { type Params } from './lab-kit.js';
export declare function gpio(p: Params, t: number): {
    step: number;
    pin: number | null;
    other: number | null;
    same: boolean;
    lit: boolean | null;
    direction: number | null;
    possible: number;
};
export declare function toRail(value: number | null): "?" | "VDD" | "GND";
export declare function needPins(p: Params, zh: boolean): string;
export declare const output: import("./definitions.js").LessonLab;
//# sourceMappingURL=embedded-gpio.d.ts.map