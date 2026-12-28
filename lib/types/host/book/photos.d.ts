import type { Book, BookKind, BookPage } from '../../model/book/types.js';
import type { Eyes } from './eyes.js';
export interface PhotoOwn {
    readonly book: Book;
    readonly pages: readonly BookPage[];
}
/** 请求体长度和 `sizes` 对不上：这是输入问题，不是文件坏了。 */
export declare class PhotoSizeError extends Error {
}
export interface PhotoDeps {
    readonly dir: string;
    readonly eyes: Eyes;
    readonly once: (id: string, work: () => Promise<Book>) => Promise<Book>;
    readonly get: (id: string) => Promise<Book | undefined>;
    readonly beforeIds: (ids: readonly string[]) => Promise<PhotoOwn | undefined>;
    readonly keep: (id: string, pdf: Uint8Array | string, given: string, kind: BookKind, before?: PhotoOwn) => Promise<Book>;
}
/** 从已经落盘的几张照片建一份。编号按内容算，和 `addPhotos` 一致。 */
export declare function addPhotosFromFiles(files: readonly string[], name: string, deps: PhotoDeps): Promise<Book>;
/** 把 `/photos` 的请求体按 `sizes` 切成几张照片文件，再交给 `add`。 */
export declare function receivePhotos(input: AsyncIterable<Uint8Array>, sizes: readonly number[], name: string, deps: {
    readonly dir: string;
    readonly add: (files: readonly string[], name: string) => Promise<Book>;
}): Promise<Book>;
//# sourceMappingURL=photos.d.ts.map