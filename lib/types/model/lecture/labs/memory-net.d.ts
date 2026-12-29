import { type Params } from './lab-kit.js';
import type { Collection } from './definitions.js';
type Part = {
    start: number;
    size: number;
    more: boolean;
};
export declare function routeIP(p: Params): {
    routes: {
        net: number;
        bits: number;
        via: string;
    }[];
    match: {
        net: number;
        bits: number;
        via: string;
    }[];
    chosen: {
        net: number;
        bits: number;
        via: string;
    };
    first: Part[];
    next: Part[];
    drop: number;
};
export declare function inspectIP(p: Params, t: number): {
    hop: number;
    parts: Part[];
    part: Part | undefined;
    dropped: boolean | 0;
    routes: {
        net: number;
        bits: number;
        via: string;
    }[];
    match: {
        net: number;
        bits: number;
        via: string;
    }[];
    chosen: {
        net: number;
        bits: number;
        via: string;
    };
    first: Part[];
    next: Part[];
    drop: number;
};
export declare function windowTrace(p: Params): {
    kind: string;
    id: number;
    base: number;
    next: number;
    dup: number;
    drop: boolean;
    retry: number;
    stored: number[];
}[];
export declare function tcpEvent(p: Params, t: number, zh: boolean): {
    v: {
        kind: string;
        id: number;
        base: number;
        next: number;
        dup: number;
        drop: boolean;
        retry: number;
        stored: number[];
    };
    frames: {
        kind: string;
        id: number;
        base: number;
        next: number;
        dup: number;
        drop: boolean;
        retry: number;
        stored: number[];
    }[];
    i: number;
    f: number;
    word: string;
    ack: number;
    last: number;
    slots: number;
};
export declare function saw(p: Params): {
    i: number;
    cwnd: number;
    threshold: number;
    event: string;
}[];
export declare function roundText(kind: string, zh: boolean): "丢包 · 快速恢复" | "Loss · fast recovery" | "丢包 · 超时" | "Loss · timeout" | "慢启动" | "Slow start" | "拥塞避免" | "Congestion avoidance";
export declare const transport: Collection;
export {};
//# sourceMappingURL=memory-net.d.ts.map