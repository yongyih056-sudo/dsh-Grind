import type { Domain, DomainFacility } from '@deepseek-ai/dsh-storage-domain';
import type { ActivityDay, Arrange, StudyMode, StudyTopic } from '../model/study.js';
import type { Carried } from './carry.js';
import type { Activity } from './activity.js';
import type { CourseStore } from './course/store.js';
import type { LectureStore } from './lecture/store.js';
import type { DtutorStore } from './store.js';
/** 宿主自带的提问工具会绕开学习记录，这两种模式里不让用，告诉导师该用什么。 */
export declare const ASK_INSTEAD: {
    readonly [mode in StudyMode]?: string;
};
export declare const STUDY_DOMAIN_NAME = "dtstudy";
declare const studyDomain: {
    name: string;
    version: number;
    layout: "per-record";
    invalidRecords: "backup-and-skip";
    tables: {
        sessions: import("@deepseek-ai/dsh-storage-domain").DomainTableSpec<string, {
            v: 1;
            sessionId: string;
            mode: "review" | "course" | "teach";
            openedAt: string;
            title?: string | undefined;
            pinned?: boolean | undefined;
            away?: boolean | undefined;
            deletedAt?: string | undefined;
            movedFrom?: string | undefined;
            carried?: boolean | undefined;
        }>;
    };
};
export interface StudySides {
    readonly tutor: DtutorStore;
    /** 讲课记录打不开时没有这一边，诊断照常能用。 */
    readonly lecture: LectureStore | undefined;
    readonly course?: CourseStore | undefined;
    readonly activity?: Activity | undefined;
    readonly running: (sessionId: string) => boolean;
    /** 让导师停下手头的事。删掉主题时用，免得还在为它备课。 */
    readonly stop?: (sessionId: string) => void;
    /** 真的删掉时，别处为它记的东西也一起删。 */
    readonly forget?: (sessionId: string) => Promise<void>;
    /** 课换了对话，别处为它记的东西也跟着抄。 */
    readonly carry?: (from: string, to: string) => Promise<Carried | undefined>;
    readonly onSaveError?: (error: unknown) => void;
    /** 这个对话名下的回顾记录，换对话时核对抄齐没有用。 */
    readonly recallView?: (sessionId: string) => unknown;
}
export declare class Study {
    #private;
    private readonly domain;
    private readonly sides;
    constructor(domain: Domain<typeof studyDomain>, sides: StudySides);
    close(): Promise<void>;
    has(sessionId: string, mode: StudyMode): boolean;
    /** 学习者选的模式。合并以前的旧记录没有选过，有哪边就是哪边。 */
    mode(sessionId: string): StudyMode | undefined;
    /** 学习者删掉了，还没到真的没有的那一天。 */
    gone(sessionId: string): boolean;
    /** 导师这一轮用的模式。 */
    active(sessionId: string): StudyMode | undefined;
    /** 这一轮是课里叫起来的，或者导师已经动了课里的工具。 */
    turnIsOurs(sessionId: string): void;
    /** 进入某种模式，顺便记下这个主题刚学过。那一边得先建好。学完的打开看看不算又学了一次，时间不动。 */
    enter(sessionId: string, mode: StudyMode): Promise<void>;
    /** 学习者在哪一边做了事，就进入哪种模式，再去叫导师。主题已经删掉、别处还开着旧页面的，不叫。 */
    during<T>(sessionId: string, mode: StudyMode, call: () => T): T | {
        readonly prompted: false;
        readonly reason: string;
    };
    /** 置顶、改名、收起来。不算学过一次，排在哪里不变。 */
    arrange(sessionId: string, { title, pinned, away }: Arrange): Promise<void>;
    /** 删掉：记录先都留着，只是哪里都不再用它。没存成就当没删，如实报出去。 */
    remove(sessionId: string): Promise<void>;
    restore(sessionId: string): Promise<void>;
    /** 真的删掉，找不回来了。只删学习者已经删掉的；这个对话的记录最后删，中途断了下次接着删。 */
    erase(sessionId: string): Promise<void>;
    /**
     * 整个主题换到另一个对话名下。先抄，核对一样了、`keep` 存好备份了，才删原来的。
     * 新的那条记着从哪儿来、抄齐没有：没抄齐就断了，抄的作废，原来的照用；抄齐了才断的，下次接着删原来的。
     */
    carry(from: string, to: string, keep: (rows: Carried) => Promise<void>): Promise<void>;
    /** 上次搬到一半断了的，收拾好。 */
    settleCarried(): Promise<void>;
    /** 到了日子的，真的删掉。一个没删成不碍着别的，下次再来。 */
    sweep(now?: number): Promise<void>;
    turnEnded(sessionId: string): void;
    topic(sessionId: string): StudyTopic | undefined;
    /** 学过的全部主题，最近的在前。删掉还没到日子的也在，带着 `deletedAt`。 */
    topics(): StudyTopic[];
    /** 每天学了多少，还有第一次来学是什么时候。 */
    activity(): {
        days: ActivityDay[];
        firstAt: string | null;
    };
}
export declare function openStudy(facility: DomainFacility, sides: StudySides): Promise<Study>;
export {};
//# sourceMappingURL=study.d.ts.map