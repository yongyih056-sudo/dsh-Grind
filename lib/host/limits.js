/** 进程内的小工具：限制同时跑的 PDF 线程数，给付费接口一个简单的频率上限。 */
/** 最多同时跑 `max` 个任务，其余排队。 */
export class Semaphore {
    max;
    #active = 0;
    #waiting = [];
    constructor(max) {
        this.max = max;
    }
    async run(task) {
        if (this.#active >= this.max)
            await new Promise((resolve) => { this.#waiting.push(resolve); });
        this.#active += 1;
        try {
            return await task();
        }
        finally {
            this.#active -= 1;
            this.#waiting.shift()?.();
        }
    }
}
/** 每个 key 在 `windowMs` 内最多 `max` 次。 */
export class RateLimiter {
    max;
    windowMs;
    #hits = new Map();
    constructor(max, windowMs) {
        this.max = max;
        this.windowMs = windowMs;
    }
    allow(key, now = Date.now()) {
        const since = now - this.windowMs;
        const recent = (this.#hits.get(key) ?? []).filter((at) => at > since);
        if (recent.length >= this.max) {
            this.#hits.set(key, recent);
            return false;
        }
        recent.push(now);
        this.#hits.set(key, recent);
        return true;
    }
}
//# sourceMappingURL=limits.js.map