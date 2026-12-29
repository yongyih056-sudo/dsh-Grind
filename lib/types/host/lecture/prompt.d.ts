/** 只在正上着课的会话里加讲课协议和当前进度；叫醒导师也在这里。 */
import type { Context } from '@deepseek-ai/cordis';
import type { SystemPrompt } from '@deepseek-ai/dsh-system-prompt';
import type { Desk, Waits } from './desk.js';
import type { AskEfforts } from './effort.js';
import type { LectureStore } from './store.js';
declare module '@deepseek-ai/dsh-llm/types' {
    interface MessageSourceMap {
        'whiteboard-lecture': {
            readonly kind: 'whiteboard-lecture';
        };
    }
}
export declare function registerPrompt(systemPrompt: Pick<SystemPrompt, 'section' | 'context'>, store: LectureStore, isActive?: (sessionId: string) => boolean): () => void;
export interface WakeResult {
    readonly prompted: boolean;
    readonly reason?: string;
}
export declare const isRunning: (ctx: Context, sessionId: string) => boolean;
/** 学习者正干等着这件事：举手、写了回答、刚点开一节课。不写就是不急，比如请导师提前备下一段。 */
export type { Waits };
/**
 * `steer`：导师闲着就开始，正忙就在它下一步插进去。
 * 光插进去不够：它手头那一段要整个写完才算一步，学习者举了手也得干等。所以他等着的事来了，手头只是提前备课的，先停下（`desk` 分得清）。
 * 它正忙的是另一种模式的事时改用 `followup`，等那一轮结束、换成讲课规则以后再说。
 */
export declare function wake(ctx: Context, sessionId: string, text: string, { midTurn, waits, desk, efforts }?: {
    readonly midTurn?: boolean;
    readonly waits?: Waits | undefined;
    readonly desk?: Desk;
    readonly efforts?: AskEfforts | undefined;
}): WakeResult;
//# sourceMappingURL=prompt.d.ts.map