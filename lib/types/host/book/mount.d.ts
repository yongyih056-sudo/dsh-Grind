import type { Context } from '@deepseek-ai/cordis';
import type { CheckInput } from '../../model/lecture/check.js';
import type { Element } from '../../model/lecture/check.js';
import type { Step } from '../../model/lecture/types.js';
import type { CourseExam } from '../../model/book/exam.js';
import type { CourseBook, Span } from '../../model/book/types.js';
import type { CourseStore } from '../course/store.js';
import { Scans } from './scans.js';
import { hostSeer } from './seer.js';
import { Books } from './shelf.js';
export interface BookSide {
    readonly uploadBytes?: () => number;
    /** 允许从电脑里导入的根目录：当前打开的工作区。 */
    readonly importRoots?: () => string[];
    readonly books: Books;
    readonly scans: Scans;
    /** 导师翻得到的几份：课本勾了的那几张，卷子的每一张。 */
    readonly onTable: (sessionId: string) => readonly CourseBook[];
    readonly examOf: (sessionId: string) => CourseExam | undefined;
    /** 有没有哪门课还带着这一份。 */
    readonly used: (id: string) => boolean;
}
export declare const bookSide: (ctx: Context, courses: CourseStore, office?: import("./office.js").Office, own?: Parameters<typeof hostSeer>[1], eyes?: import("./eyes.js").Eyes, books?: Books) => BookSide;
/** 开课和补书时照编号把书找出来，记下名字、目录和勾好的范围。有一本找不到就是 undefined。 */
export declare function broughtBooks({ books }: BookSide, wanted: readonly {
    readonly id: string;
    readonly picks: readonly Readonly<Span>[];
    readonly article?: true | undefined;
}[]): Promise<CourseBook[] | undefined>;
type PageOf = NonNullable<CheckInput['pageOf']>;
/** 这几步要用到的书页，一次读到手边，好查「要圈的字书上有没有」。 */
export declare function pagesFor({ books, onTable }: BookSide, sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<PageOf | undefined>;
/** 这几步要用到的真题，一次读到手边。 */
export declare function questionsFor({ books, examOf }: BookSide, sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['questionOf']>;
/** 这几步要从论文上剪的几块，一次剪好。 */
export declare function clipsFor({ books, onTable }: BookSide, sessionId: string, steps: readonly Step[], onBoard: ReadonlyMap<string, Element>): Promise<CheckInput['clipOf']>;
/** 书页上写明是哪本书、印的第几页，真题写明是哪张卷子第几题，剪下来的写明是图几；顺手把图先画好。 */
export declare function nameSheets({ books, onTable, examOf }: BookSide, sessionId: string, steps: readonly Step[], locale: 'zh' | 'en'): Promise<Step[]>;
export {};
//# sourceMappingURL=mount.d.ts.map