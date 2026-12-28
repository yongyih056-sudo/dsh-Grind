import type { Domain, DomainFacility } from '@deepseek-ai/dsh-storage-domain';
import type { Circled, Cursor, Guess, HeardBack, Lecture, LectureView, Locale, Segment, Step, ToldLine } from '../../model/lecture/types.js';
export declare const DOMAIN_NAME = "wblecture";
declare const domainDef: {
    name: string;
    version: number;
    layout: "per-record";
    invalidRecords: "backup-and-skip";
    tables: {
        lectures: import("@deepseek-ai/dsh-storage-domain").DomainTableSpec<string, Lecture>;
        segments: import("@deepseek-ai/dsh-storage-domain").DomainTableSpec<string, Segment>;
    };
};
type LectureDomain = Domain<typeof domainDef>;
import type { Carried } from '../carry.js';
export declare class LectureError extends Error {
    readonly code: 'not-found' | 'conflict' | 'invalid-input';
    constructor(code: 'not-found' | 'conflict' | 'invalid-input', message: string);
}
/** 回头重听不会使听完的段落变回待备课。旧课可能只记了结课时间。 */
export declare const discardable: (view: LectureView) => readonly Segment[];
export declare class LectureStore {
    #private;
    private readonly domain;
    constructor(domain: LectureDomain);
    close(): Promise<void>;
    has(sessionId: string): boolean;
    /** 单独的一堂课，不含一门课里的各节。 */
    sessionIds(): string[];
    /** 这个对话里的白板课都真的删掉，一门课里的每一节也算。 */
    erase(sessionId: string): Promise<void>;
    /** 这个对话里的白板课，连同一门课里的每一节，照抄到另一个对话名下。 */
    carry(from: string, to: string): Promise<Carried>;
    /** 讲过的每一遍，最后一个是现在这一遍。 */
    tellings(sessionId: string): LectureView[];
    /** 一次扫描取多门课的讲课记录（一门课的各节），不逐节重扫整张 segments 表。 */
    tellingsMany(sessionIds: readonly string[]): Map<string, LectureView[]>;
    /** 现在这一遍；写了 `no` 就是第几遍。 */
    view(sessionId: string, no?: number): LectureView | undefined;
    /** 听完了的最近一遍。 */
    best(sessionId: string): LectureView | undefined;
    need(sessionId: string): LectureView;
    /** `early`：学习者还没打开这一节，先请导师备第一段。 */
    start(input: {
        sessionId: string;
        topic: string;
        background?: string | undefined;
        locale: Locale;
        early?: boolean;
    }): Promise<LectureView>;
    /** 学习者打开了提前备的那一节：从现在起算开课。 */
    opened(sessionId: string, topic: string): Promise<LectureView>;
    /** 从头重讲。以前那一遍留着，随时能回看。返回改之前的记录，没叫到导师时放得回去。 */
    again(sessionId: string, want?: string): Promise<Lecture>;
    /** 提前备的开头还没人听过，讲课的规则已经改了：旧的不用了，请导师重写。 */
    renew(sessionId: string): Promise<Lecture>;
    /** 上到一半，讲课的规则改过了：听过的留着，后面备好还没听的不用了。返回改之前的记录和不用的那几段，没叫到导师时放得回去。 */
    renewRest(sessionId: string): Promise<{
        lecture: Lecture;
        unheard: readonly Segment[];
        part: number;
    }>;
    /** 上到一半，学习者说照旧接着上：这一版不再问。 */
    keepOld(sessionId: string): Promise<LectureView>;
    /** 没叫到导师：记录放回原来的样子。 */
    restore(lecture: Lecture, unheard?: readonly Segment[]): Promise<void>;
    addSegment(sessionId: string, input: Pick<Segment, 'kind' | 'title' | 'replyTo' | 'covers' | 'lost' | 'missed' | 'correction' | 'more' | 'wonder' | 'card' | 'sheet'> & {
        forLecture?: string;
        steps: Step[];
        last: boolean;
        replan: ReadonlySet<string> | undefined;
    }): Promise<{
        segment: Segment;
        view: LectureView;
        discarded: string[];
    }>;
    setCursor(sessionId: string, cursor: Cursor, rate?: number): Promise<LectureView>;
    markWoken(sessionId: string, seq: number): Promise<LectureView>;
    /** 问题分别排队，圈、原话和补讲目标跟着这一次举手。 */
    setAsked(sessionId: string, asked: Circled | undefined, question?: string, point?: number, mends?: string): Promise<LectureView>;
    /** 学习者自己讲了一遍。上一遍导师还没听完，就当是重讲，换成这一遍。 */
    tell(sessionId: string, lines: ToldLine[]): Promise<LectureView>;
    /** 导师听完了，把标注记到那一遍上。 */
    heed(sessionId: string, no: number, back: HeardBack): Promise<LectureView>;
    /** 回答接在哪一步后面，由先看到它的界面定，之后不再改。 */
    setAnchor(sessionId: string, id: string, anchor: string): Promise<LectureView>;
    /** 先猜的那一笔，或者选了直接听。记过一次就不再改。 */
    setGuess(sessionId: string, id: string, target: string, guess: Guess): Promise<LectureView>;
    /**
     * 记下回答。导师备好了回应的，同时接上；`owed`：还得请导师现回。
     * `mends`：在同一个知识点上又错了一次，备好的那句不够，这一回请导师专门补（`l3:2`）。
     */
    setReply(sessionId: string, id: string, reply: string | null, mends?: string): Promise<{
        view: LectureView;
        owed: boolean;
    }>;
    /** 叫不到导师来专门补：还是说备好的那一句，不让学习者干等。没备的就没办法。 */
    sayPrepared(sessionId: string, id: string): Promise<LectureView>;
}
export declare function openLectureStore(facility: DomainFacility): Promise<LectureStore>;
export {};
//# sourceMappingURL=store.d.ts.map