import type { Context } from '@deepseek-ai/cordis';
import type { ModelPick } from '../model/own-model.js';
export declare class NoRoomError extends Error {
}
/** `own`：学习者单独给 DSH-Grind 选的模型。没有就用 DSH 的默认模型，档位也照它的。 */
export declare function openRoom(ctx: Context, workspaceId: string, own?: ModelPick): Promise<string>;
export declare function openRoomAt(ctx: Context, cwd: string | undefined, own?: ModelPick): Promise<string>;
//# sourceMappingURL=room.d.ts.map