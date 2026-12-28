/** 进程内的小工具：限制同时跑的 PDF 线程数，给付费接口一个简单的频率上限。 */
/** 最多同时跑 `max` 个任务，其余排队。 */
export declare class Semaphore {
    #private;
    private readonly max;
    constructor(max: number);
    run<T>(task: () => Promise<T>): Promise<T>;
}
/** 每个 key 在 `windowMs` 内最多 `max` 次。 */
export declare class RateLimiter {
    #private;
    private readonly max;
    private readonly windowMs;
    constructor(max: number, windowMs: number);
    allow(key: string, now?: number): boolean;
}
//# sourceMappingURL=limits.d.ts.map