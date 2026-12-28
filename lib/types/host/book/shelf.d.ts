import type { FoundArticle } from '../../model/book/article.js';
import type { FoundExam } from '../../model/book/exam.js';
import type { Book, BookPage, Chapter, PageLine, Span } from '../../model/book/types.js';
import type { Eyes } from './eyes.js';
import type { Office } from './office.js';
import { drawPdf } from './read.js';
import type { ReadReply } from './read.js';
export { BookError, MAX_BYTES, typeOf } from './upload.js';
export type { AddTrouble } from './upload.js';
export declare const MOST_PHOTOS = 40;
/** 认出来的一页。`turn`：图转了多少才正，`png` 是转正了的。 */
export interface ReadPage {
    readonly lines: PageLine[];
    readonly turn?: BookPage['turn'];
    readonly png?: Uint8Array | undefined;
}
export declare class Books {
    #private;
    private readonly office;
    private readonly dir;
    private readonly read;
    private readonly eyes;
    private readonly pictures;
    constructor(office: Office, dir?: string, read?: (source: Uint8Array | string) => Promise<ReadReply>, eyes?: Eyes, pictures?: typeof drawPdf);
    check(size: number, cap: number, name: string): Promise<void>;
    /** 拖进来的文件和 DSH 里选中的文件用同一条路。Office 转换器需要小于等于 50 MiB 的缓冲区。 */
    receive(input: AsyncIterable<Uint8Array>, name: string, expected?: number, cap?: number): Promise<Book>;
    add(bytes: Uint8Array, name: string): Promise<Book>;
    /** 几张照片算一份，按给的顺序一张一页。 */
    addPhotos(photos: readonly Uint8Array[], name: string): Promise<Book>;
    /** 已经落盘的照片：边读边处理，不把整组放进内存。 */
    addPhotosFromFiles(files: readonly string[], name: string): Promise<Book>;
    /** `/photos` 的请求体边收边切，再交给 `addPhotosFromFiles`。 */
    receivePhotos(input: AsyncIterable<Uint8Array>, sizes: readonly number[], name: string): Promise<Book>;
    /** 网页读成的一份：没有原文件，只存字。 */
    adopt({ book, pages }: {
        readonly book: Book;
        readonly pages: BookPage[];
    }): Promise<Book>;
    /** 照着图认出来的几页，存回去。`by`：谁认的。 */
    learn(id: string, seen: ReadonlyMap<number, ReadPage>, by: string): Promise<void>;
    /** 认完了，或者先停下了：照现在有的字重新找目录、剪题。一个字都没认出来就说一声，整份认过的不留着。 */
    settle(id: string): Promise<'faint' | undefined>;
    /** 存着的几份，最近放的在前面。 */
    list(): Promise<Book[]>;
    /** 原文的 PDF 放在哪。 */
    fileOf(id: string): string;
    get(id: string): Promise<Book | undefined>;
    page(id: string, no: number): Promise<BookPage | undefined>;
    prepare(id: string, pages: readonly number[]): Promise<void>;
    progress(id: string, state?: 'paused' | 'reading', picks?: readonly Span[]): Promise<Book | undefined>;
    /** 这一份里的题。`extra`：导师指出来的、程序没认出来的几题从哪张哪行开始。 */
    exam(id: string, extra?: readonly (readonly [page: number, line: number])[]): Promise<FoundExam | undefined>;
    /** 学习者说了这一份是论文：看着像不像都照论文拆开，图、表、公式各在哪，有哪几节。 */
    article(id: string): Promise<{
        readonly found: FoundArticle;
        readonly chapters: Chapter[];
    } | undefined>;
    /** 一页的图。画不出来就没有，界面改用那一页的字。 */
    picture(id: string, no: number): Promise<Buffer | undefined>;
    /** 先画好这几页，用到时不用等。已经画好的、正在画的不重复画。 */
    draw(id: string, wanted: readonly number[]): Promise<void>;
    /** 从本机删掉我们存的这一份。学习者自己的原文件不动。 */
    remove(id: string): Promise<void>;
}
//# sourceMappingURL=shelf.d.ts.map