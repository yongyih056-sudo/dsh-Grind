import type { Context } from '@deepseek-ai/cordis';
import type { UpdatePhase, UpdateView } from '../model/update.js';
interface Result {
    readonly application?: string;
}
interface Bundle {
    readonly name: string;
    readonly installed?: boolean;
    readonly enabled?: boolean;
    readonly source?: string;
    readonly removable?: boolean;
    readonly update?: string;
}
export interface PluginManager {
    listBundles(options: {
        readonly names: readonly string[];
    }): Promise<readonly Bundle[]>;
    updateBundle?(name: string, version: string, options: {
        readonly spec?: string;
    }): Promise<{
        readonly result: Result;
        readonly restore?: Result;
    }>;
    removeBundle(name: string): Promise<Result>;
    installBundle(spec: string, options: {
        readonly enabled?: boolean;
        readonly saveExact?: boolean;
    }): Promise<Result>;
}
interface Shared {
    phase: UpdatePhase;
    latest?: string;
    askedAt?: number;
}
interface Target {
    readonly version: string;
    readonly spec: string;
}
/** 只比正式版的三个数。 */
export declare function newer(a: string, b: string): boolean;
/** 问自己的仓库：main 最新提交，和那个提交里 package.json 的版本号。连不上就抛错（当没有新版）。 */
declare function askLatest(): Promise<Target>;
export interface Updates {
    view(): Promise<UpdateView>;
    start(): Promise<UpdateView>;
}
export declare function createUpdates(manager: () => PluginManager | undefined, warn: (message: string) => void, { current, ask, state }?: {
    current?: string | undefined;
    ask?: typeof askLatest | undefined;
    state?: Shared | undefined;
}): Updates;
export declare const hostUpdates: (ctx: Context) => Updates;
export {};
//# sourceMappingURL=update.d.ts.map