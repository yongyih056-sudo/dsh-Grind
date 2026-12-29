/** 白板界面用的接口：读进度、开课、报告讲到哪、回答提问、插话、请导师接着准备。 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { followThrough } from './resume.js';
import type { AskEfforts } from './effort.js';
import type { Waits, WakeResult } from './prompt.js';
import type { LectureStore } from './store.js';
export declare const API_PREFIX = "/diagnostic-tutor/lecture";
type Handler = (req: IncomingMessage, res: ServerResponse, peer?: unknown) => Promise<void>;
export interface WebServerLike {
    register(route: {
        kind: 'prefix';
        path: string;
        auth: 'required';
        handler: Handler;
    }): () => void;
}
export interface HttpDeps {
    readonly store: LectureStore;
    readonly log?: (message: string) => void;
    /** 学习者正干等着的，带上 `waits`。 */
    readonly wake: (sessionId: string, text: string, waits?: Waits) => WakeResult;
    readonly running: (sessionId: string) => boolean;
    /** 这个会话还在教学模式。切走以后，迟到的进度报告不能再叫导师备课。 */
    readonly teaching?: (sessionId: string) => boolean;
    /** 选了这一项，是不是在同一个知识点上又错了：是哪一个（`l3:2`），和要对导师说的话。不在一门课里就没有。 */
    readonly wrongAgain?: (key: string, segmentId: string, choice: string) => {
        readonly mends: string;
        readonly text: string;
    } | undefined;
    /** 学习者请导师补讲这一节的第几个知识点：它要是反复错的，就记下这是专门去补的。 */
    readonly mendsOf?: (key: string, point: number) => string | undefined;
    /** 最后那道自己写的题跳过了，没有回应可等：该请导师出小测了。返回要对它说的话。不在一门课里就没有。 */
    readonly quizNext?: (key: string) => string | undefined;
    /** 举手问的这一句想多深。 */
    readonly efforts?: Pick<AskEfforts, 'list' | 'turn'> | undefined;
    /** 听了一步、答了一题，记进当天的活跃度。 */
    readonly onStudied?: (what: 'steps' | 'answers') => void;
}
export declare function createHandler(deps: HttpDeps): Handler & Pick<ReturnType<typeof followThrough>, 'ended' | 'forget'>;
export {};
//# sourceMappingURL=http.d.ts.map