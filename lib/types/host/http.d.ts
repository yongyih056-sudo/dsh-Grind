/**
 * 学习者操作的 HTTP 路由：读取目标、开始学习、卡片作答、结束诊断和蓝图操作。
 *
 * - 全部路由由宿主准入（auth: 'required'），`guarded()` 只检查宿主传入的 Peer。
 * - 不直接碰 Cordis 或宿主服务，唤醒导师通过注入的 `prompt` 回调完成。
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { DtutorStore } from './store.js';
import { guarded } from './trust-fence.js';
export declare const API_PREFIX = "/diagnostic-tutor/api";
export interface WebServerLike {
    register(route: {
        kind: 'prefix';
        path: string;
        auth: 'required';
        handler: (req: IncomingMessage, res: ServerResponse, peer?: unknown) => Promise<void> | void;
    }): () => void;
}
export interface PromptResult {
    readonly prompted: boolean;
    readonly reason?: string;
}
export interface HttpDeps {
    readonly store: DtutorStore;
    readonly prompt: (sessionId: string | undefined, text: string) => PromptResult;
    /** 这个会话的导师是不是正在跑。是运行状态，不是推导结果，所以不放进 GoalView。 */
    readonly tutorRunning: (sessionId: string) => boolean;
    /** 内部错误只写日志，不把异常文本（可能带绝对路径）回给调用方。 */
    readonly log?: (message: string) => void;
}
export declare function createHttpHandler(deps: HttpDeps): ReturnType<typeof guarded>;
export declare function registerHttp(server: WebServerLike, deps: HttpDeps): () => void;
//# sourceMappingURL=http.d.ts.map