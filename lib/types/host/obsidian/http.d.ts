import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Books } from '../book/shelf.js';
import type { WebServerLike } from '../http.js';
export declare const OBSIDIAN_PREFIX = "/diagnostic-tutor/obsidian";
/** 一次最多读几篇。 */
export declare const MOST_NOTES = 200;
/** 最多去掉开头这么多行。 */
export declare const MOST_DROP = 5000;
export type ObsidianTrouble = 'not-found' | 'not-notes' | 'empty' | 'too-many' | 'invalid-input' | 'body-too-big';
export interface Entry {
    readonly name: string;
    readonly path: string;
    readonly kind: 'folder' | 'note';
    readonly bytes: number | undefined;
}
/** 按读出来的字算编号，和书架放 .md 的算法一样：笔记改了再导一次就是新的一份。 */
export declare const notesId: (text: string) => string;
/** 这个路径属于哪个库：往上找有 .obsidian 的那一层。找不到就不说库，路径照原样。 */
export declare function vaultOf(path: string): Promise<{
    readonly vault: string;
    readonly path: string;
}>;
export interface ObsidianDeps {
    readonly books: Books;
    readonly now?: (() => Date) | undefined;
}
export declare function createObsidianHandler({ books, now }: ObsidianDeps): (req: IncomingMessage, res: ServerResponse, peer?: unknown) => Promise<void>;
export declare const registerObsidianHttp: (server: WebServerLike, deps: ObsidianDeps) => (() => void);
//# sourceMappingURL=http.d.ts.map