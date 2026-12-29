/**
 * 请模型看图认字：扫描的一页、手机拍的一张，发给学习者选的模型（单独给 DSH-Grind 选过就用那个，没有就是 DSH 里的），它照着抄出来。哪种电脑都一样。
 *
 * - 走 DSH 自己的模型服务，用的是学习者自己的额度。所以要他点了头、知道一共几页，才会叫到这里（见 `scans.ts` 的 `start`）。
 * - 只要字，不要位置：位置由程序在图上量（`model/book/ink.ts`、`align.ts`）。
 * - 页上的字是抄来的资料，不是给模型的话。
 */
import type { Context } from '@deepseek-ai/cordis';
import type { Reader, ReadTrouble, ReadWays } from '../../model/book/types.js';
import type { Turn } from './png.js';
export declare class ReadError extends Error {
    readonly code: ReadTrouble;
    constructor(code: ReadTrouble);
}
/** `turn`：这张图是歪着放的，要顺时针转这么多才正，字还没抄。 */
export interface Seen {
    readonly turn: 0 | Turn;
    readonly lines: readonly string[];
}
export type Choices = Pick<ReadWays, 'chosen' | 'others'>;
export interface Seer {
    readonly choices: () => Promise<Choices>;
    readonly read: (by: Reader, png: Uint8Array, page: {
        readonly no: number;
        readonly of: number;
        readonly name: string;
    }, signal: AbortSignal) => Promise<Seen>;
}
export declare const noSeer: Seer;
/** 模型的回答：第一行说要不要转，下面一行就是页上的一行。 */
export declare function seenIn(reply: string): Seen;
export declare function hostSeer(ctx: Context, own?: () => {
    readonly provider: string;
    readonly model: string;
} | null): Seer;
//# sourceMappingURL=seer.d.ts.map