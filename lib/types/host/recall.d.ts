import type { Domain, DomainFacility } from '@deepseek-ai/dsh-storage-domain';
import type { RecallReply, RecallView } from '../model/recall.js';
import type { StudyTopic } from '../model/study.js';
import type { CourseStore } from './course/store.js';
import type { Carried } from './carry.js';
export declare const RECALL_DOMAIN = "dtrecall";
declare const domainDef: {
    name: string;
    version: number;
    layout: "per-record";
    invalidRecords: "backup-and-skip";
    tables: {
        cards: import("@deepseek-ai/dsh-storage-domain").DomainTableSpec<string, {
            v: 1;
            id: string;
            sessionId: string;
            step: number;
            due: string | null;
            right: boolean;
        }>;
    };
};
export interface RecallSides {
    readonly course: CourseStore | undefined;
    /** 主题现在的名字，还有收起来没有。收起来的、删掉的不问。 */
    readonly topic: (sessionId: string) => StudyTopic | undefined;
    readonly onAnswer?: () => void;
}
export declare class Recall {
    #private;
    private readonly domain;
    private readonly sides;
    constructor(domain: Domain<typeof domainDef>, sides: RecallSides);
    close(): Promise<void>;
    view(today?: string): RecallView;
    /** 小测里答错的这道题，后来回顾时答对了没有。 */
    settled(sessionId: string, lessonId: string, no: number, index: number): boolean;
    /** 课真的删掉了，这些题的安排也不留。和答题排在同一条队里，删掉的不会被答题后写的旧样子带回来。 */
    forget(sessionId: string): Promise<void>;
    /** 课换了对话，这些题的安排跟着抄过去。 */
    carry(from: string, to: string): Promise<Carried>;
    /** 这个对话名下的回顾记录，按编号排好。换对话时核对抄齐没有用。 */
    snapshot(sessionId: string): unknown;
    /** 今天没到时候、或者已经答过的，不再算一次。 */
    answer(id: string, choice: number | null, today?: string): Promise<RecallReply | undefined>;
}
export declare const openRecall: (facility: DomainFacility, sides: RecallSides) => Promise<Recall>;
export {};
//# sourceMappingURL=recall.d.ts.map