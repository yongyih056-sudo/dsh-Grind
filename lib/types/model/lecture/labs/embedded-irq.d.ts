import { type Params } from './lab-kit.js';
export declare function irq(p: Params, t: number): {
    request: number;
    unmask: number;
    boundary: number;
    next: number;
    service: number;
    ready: number;
    accept: number | null;
    first: number | null;
    back: number | null;
    resume: number | null;
    end: number;
    time: number;
    tick: number;
    arrived: boolean;
    masked: boolean;
    pending: boolean;
    accepted: boolean;
    started: boolean;
    returned: boolean;
    resumed: boolean;
};
type State = ReturnType<typeof irq>;
export declare function irqFrame(a: State, zh: boolean): string;
export declare function irqStatus(a: State, zh: boolean): "主程序执行下一条" | "Main resumes" | "处理结束，返回" | "Return from ISR" | "执行处理程序" | "ISR running" | "响应并转入处理" | "IRQ accepted" | "挂起，仍被屏蔽" | "Pending · masked" | "挂起，边界未给" | "Boundary unknown" | "挂起，等待指令结束" | "Awaiting boundary" | "当前指令结束" | "Instruction ends" | "尚无请求" | "No request yet";
export declare const irqScale: (p: Params) => {
    min: number;
    max: number;
    step: number;
    start: number;
};
export declare const interrupt: import("./definitions.js").LessonLab;
export {};
//# sourceMappingURL=embedded-irq.d.ts.map