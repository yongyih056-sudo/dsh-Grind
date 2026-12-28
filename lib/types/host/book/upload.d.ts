import type { BookTrouble } from './read.js';
import type { OfficeKind } from './office.js';
export type AddTrouble = BookTrouble | 'type' | 'too-big' | 'office-size' | 'zip-bomb' | 'bad-photo' | 'no-office' | 'not-converted' | 'no-room' | 'incomplete';
export declare class BookError extends Error {
    readonly code: AddTrouble;
    constructor(code: AddTrouble);
}
export declare const MAX_BYTES: {
    readonly pdf: number;
    readonly office: number;
    readonly photos: number;
};
/** 0.4 的聊天导入服务有公开的 limits()。旧宿主或服务不可用时用同一默认值。 */
export declare function hostUploadBytes(ctx: {
    get: (name: string) => unknown;
}): number;
export declare function typeOf(bytes: Uint8Array, name: string): 'pdf' | OfficeKind | null;
export declare function diskError(error: unknown): unknown;
type Space = (dir: string) => Promise<{
    bavail: number;
    bsize: number;
}>;
export declare function checkRoom(dir: string, size: number, space?: Space): Promise<void>;
export declare function preflight(dir: string, expected: number | undefined, cap: number, name: string): Promise<void>;
export declare function keepConverted<T>(dir: string, data: Uint8Array, keep: (file: string) => Promise<T>): Promise<T>;
export interface Staged {
    file: string;
    id: string;
    type: 'pdf' | OfficeKind;
}
export declare function stage<T>(dir: string, input: AsyncIterable<Uint8Array>, name: string, expected: number | undefined, cap: number, keep: (file: Staged) => Promise<T>): Promise<T>;
export {};
//# sourceMappingURL=upload.d.ts.map