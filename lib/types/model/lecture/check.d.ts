/**
 * 指令的语义检查：引用在不在、要圈的字找不找得到、格子有没有撞、算式算不算得出来。
 * 全部是纯函数，错误信息写给模型看，要说清哪一步、错在哪、怎么改。
 */
import type { Clipping } from '../book/article.js';
import type { BookPage } from '../book/types.js';
import type { Element } from './elements.js';
import type { Action, Locale, SegmentKind, Step } from './types.js';
export { actionsOf, elementsOf } from './elements.js';
export type { Element } from './elements.js';
export interface CheckInput {
    readonly kind: SegmentKind;
    readonly steps: readonly Step[];
    /** 之前已经上板的东西，可以被这一段继续圈、继续动。 */
    readonly onBoard: ReadonlyMap<string, Element>;
    /** 之前几段做过的动作，用来认出坐标平面上后来补的箭头。 */
    readonly drawn?: readonly Action[] | undefined;
    /** 试排一个公式，返回错误原因，排得出返回 null。 */
    readonly checkTex: (tex: string) => string | null;
    /** 这张图拿到了没有，返回原因，拿到了返回 null。不给就不查。 */
    readonly checkPick?: ((pick: string) => string | null) | undefined;
    /** 这份资料的这一页上有哪些字；翻不到就返回原因。不给就是这节课没有带资料。 */
    readonly pageOf?: ((book: string, page: number, /** 要按位置标，得先看过那一页的图。 */ area?: boolean) => BookPage | string) | undefined;
    /** 往年卷子上的这一题印着哪些字，一块一块的；没有这一题就返回原因。 */
    readonly questionOf?: ((q: string) => readonly Pick<BookPage, 'lines'>[] | string) | undefined;
    /** 论文上要剪的这一块印着哪些字，一块一块的；剪不出来就返回原因。 */
    readonly clipOf?: ((clip: Clipping) => readonly Pick<BookPage, 'lines'>[] | string) | undefined;
    /** 这堂课用哪种语言讲。只有救场时要替导师说一句才用得到。 */
    readonly locale?: Locale | undefined;
}
/** `step` 从 1 数起；0 说的是整段。 */
export interface Issue {
    readonly step: number;
    readonly message: string;
}
export declare const issueLines: (issues: readonly Issue[]) => string;
export declare function checkSteps(input: CheckInput): Issue[];
export interface Salvaged {
    steps: Step[];
    /** 送来的第几步（从 1 数起）去掉了动作。 */
    dropped: number[];
    /** 留下来的第几步（从 0 数起）少了画面，界面上要照实说。 */
    lost: number[];
}
/**
 * 模型连着几次改不对时的退路：去掉画不出来的动作，不靠画面也听得懂的话照讲。
 * 指着那样东西说的话一起换掉，后面接着指的也是，直到板上又有了新的动静。
 */
export declare function salvage(input: CheckInput): Salvaged;
//# sourceMappingURL=check.d.ts.map