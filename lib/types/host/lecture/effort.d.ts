import type { Context } from '@deepseek-ai/cordis';
import type { AskEffortReply } from '../../model/own-model.js';
import type { OwnModels } from '../own-model.js';
import type { LectureStore } from './store.js';
export declare class AskEfforts {
    #private;
    private readonly ctx;
    private readonly store;
    private readonly models;
    private readonly open;
    /** `open`：这门课现在开着哪一节。 */
    constructor(ctx: Context, store: Pick<LectureStore, 'view'>, models: Pick<OwnModels, 'dir' | 'effortsOf'>, open?: (sessionId: string) => string | undefined);
    load(): Promise<this>;
    /** 这门课的模型有哪几档，平常用的是哪一档。模型不分档、一时问不到，就是空的。 */
    list(board: string): Promise<AskEffortReply>;
    /** 要问了，换上他选的。没选、选的这个模型没有，就用这门课原来的。 */
    turn(board: string, effort: string | undefined): Promise<void>;
    /** 答完了就换回来。手还举着、答应的下半截还没讲，先不换；可他要是没等答完就去上别的一节了，也换回来，不能让那一节跟着用。 */
    settle(sessionId: string): void;
}
//# sourceMappingURL=effort.d.ts.map