import type { ChildProcess } from 'node:child_process';
import type { Mark } from '../../model/book/outline.js';
import type { BookPage } from '../../model/book/types.js';
export type Input = string | Uint8Array;
export interface ReadTask {
    readonly data?: Uint8Array<ArrayBuffer>;
    readonly file?: string;
    readonly cmaps: string;
    readonly wasm: string;
    readonly sheets?: readonly number[];
    readonly draw?: {
        readonly pages: readonly number[];
        readonly long: number;
    };
}
export interface Drawn {
    readonly pngs: ReadonlyMap<number, Uint8Array>;
    readonly rough: ReadonlyMap<number, Uint8Array>;
    readonly rest: readonly number[];
    readonly pdf?: Uint8Array | undefined;
}
export type BookTrouble = 'locked' | 'broken' | 'heavy' | 'unread';
export interface TextPart {
    readonly pages: BookPage[];
    readonly marks: Mark[];
    readonly labels: string[] | null;
    readonly total?: number;
    readonly stopped?: boolean;
    readonly trouble?: undefined;
}
export type ReadReply = TextPart | {
    readonly trouble: BookTrouble;
};
export type Progress = {
    opened: TextPart;
} | {
    page: BookPage;
} | {
    finished: true;
    stopped: boolean;
};
/** Windows 路径也要以 / 结尾。 */
export declare function folderFor(url: URL, windows?: boolean): string;
/** 小文件写盘时就加载 pdf.js，写完并查重后才把文件路径给它。不跨文件复用进程。 */
export declare function warmReader(): {
    read: typeof readPdf;
    discard: () => void;
};
export declare function readPdf(source: Input, reader?: URL, cmaps?: URL, sheets?: readonly number[], warm?: ChildProcess): Promise<ReadReply>;
export declare const readSheets: (file: string, pages: readonly number[]) => Promise<ReadReply>;
export declare const drawPdf: (source: Input, pages: readonly number[], long: number, reader?: URL, cmaps?: URL) => Promise<Drawn | undefined>;
//# sourceMappingURL=read.d.ts.map