import { type Params } from './lab-kit.js';
export declare function allowance(p: Params): {
    cap: number;
    step: number;
    free: number;
    full: number;
    remainder: number;
    limiting: string;
    unit: string;
};
export declare const limitName: (p: Params, zh: boolean) => "接收窗口 rwnd" | "Receive window rwnd" | "拥塞窗口 cwnd" | "Congestion window cwnd" | "两个窗口同样大" | "Equal windows";
export declare const models: {
    flightcap: import("./definitions.js").LessonLab;
};
//# sourceMappingURL=flowcontrol.d.ts.map