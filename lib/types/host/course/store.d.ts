import type { Domain, DomainFacility } from '@deepseek-ai/dsh-storage-domain';
import type { LessonEdit, PlanArgs, QuizArgs } from '../../model/course/schema.js';
import type { CourseExam } from '../../model/book/exam.js';
import type { DraftBook } from '../../model/book/textbook.js';
import type { CourseBook } from '../../model/book/types.js';
import type { Course, CourseKind, CourseSource, CourseView, LessonView, Quiz, Told } from '../../model/course/types.js';
import type { LectureView, Locale } from '../../model/lecture/types.js';
import type { Outcome } from '../textbooks/search.js';
import type { Carried } from '../carry.js';
export declare const COURSE_DOMAIN = "dtcourse";
declare const domainDef: {
    name: string;
    version: number;
    layout: "per-record";
    invalidRecords: "backup-and-skip";
    tables: {
        courses: import("@deepseek-ai/dsh-storage-domain").DomainTableSpec<string, Course>;
        quizzes: import("@deepseek-ai/dsh-storage-domain").DomainTableSpec<string, Quiz>;
    };
};
export { CourseError } from './guards.js';
export declare class CourseStore {
    #private;
    private readonly domain;
    private readonly lectures;
    constructor(domain: Domain<typeof domainDef>, lectures: {
        tellings(id: string): LectureView[];
        tellingsMany?(ids: readonly string[]): Map<string, LectureView[]>;
    } | undefined);
    close(): Promise<void>;
    has(sessionId: string): boolean;
    /** Raw saved course, for lightweight lookups such as which protocols apply. */
    record(sessionId: string): Course | undefined;
    sessionIds(): string[];
    quizzes(sessionId: string): Quiz[];
    /** 整门课真的删掉，连同小测。课最后删，中途断了下次还找得到。 */
    erase(sessionId: string): Promise<void>;
    /** 整门课照抄到另一个对话名下，返回抄了什么。 */
    carry(from: string, to: string): Promise<Carried>;
    /** Course view plus the per-lesson lecture tellings it was built from, so callers can reuse them without rescanning. */
    viewWithLectures(sessionId: string): {
        view: CourseView;
        lectures: Map<string, LectureView[]>;
    } | undefined;
    view(sessionId: string): CourseView | undefined;
    need(sessionId: string): CourseView;
    needLesson(sessionId: string, lessonId: string): LessonView;
    start(input: {
        textbooks?: boolean | undefined;
        sessionId: string;
        kind: CourseKind;
        topic: string;
        locale: Locale;
        source?: CourseSource | undefined;
        books?: CourseBook[] | undefined;
        exam?: CourseExam | undefined;
    }): Promise<CourseView>;
    saveDraft(sessionId: string, draft: DraftBook[]): Promise<CourseView>;
    chooseBooks(sessionId: string, choice: 'own' | 'find' | 'use' | 'skip' | 'revise', books?: CourseBook[], topic?: string): Promise<CourseView>;
    /** 补书后的第一条路线必须先读过实页。记编号，不额外保存书中文字。 */
    recordReading(sessionId: string, id: string): Promise<void>;
    /** 请求之前先在磁盘记一笔，重复点击、重启都不重复扣搜索额度。 */
    searchBooks(sessionId: string, result?: Outcome): Promise<CourseView>;
    setBasics(sessionId: string, basics: Told[], ways?: {
        way?: string | undefined;
        learn?: string | undefined;
    }): Promise<CourseView>;
    /** 换讲法、换学法，给了哪个换哪个。从导师写的下一段开始算，讲过的不动。 */
    setWay(sessionId: string, change: {
        way?: string | undefined;
        learn?: string | undefined;
    }): Promise<CourseView>;
    ask(sessionId: string, questions: Course['rounds'][number]['questions']): Promise<CourseView>;
    /** 题按考点分好了。学习者挑之前可以重分；挑过以后就照他挑的来。 */
    setExam(sessionId: string, exam: CourseExam): Promise<CourseView>;
    /** 学习者说这题放错了。 */
    moveQuestion(sessionId: string, id: string, from: string | undefined, to: string | undefined): Promise<CourseView>;
    /** 学习者挑好要复习哪几摞。排好课以后也能重新挑。 */
    pickTopics(sessionId: string, picked: readonly string[]): Promise<CourseView>;
    skipIntake(sessionId: string, roundId?: string, answers?: (string | null)[]): Promise<CourseView>;
    answerRound(sessionId: string, roundId: string, answers: (string | null)[]): Promise<CourseView>;
    /** 导师排课。已经开始过的课原样留着，只换还没开始的。写了加在哪，就只加这几节，别的都不动。 */
    setPlan(sessionId: string, { note, lessons, after, instead_of: insteadOf }: PlanArgs): Promise<CourseView>;
    /** 排课的规则改过了，学习者说没上的课不用重排：以后不再问。 */
    keepPlan(sessionId: string): Promise<CourseView>;
    /** 学习者改路线：交上整张单子。开始过的课不能删，内容也不改，只能换日子和名字。 */
    editPlan(sessionId: string, rev: number, edits: readonly LessonEdit[]): Promise<CourseView>;
    /** 只有学习者能点头，导师没有这个工具。 */
    confirm(sessionId: string, rev: number, startOn: string): Promise<CourseView>;
    /** 重讲时放下之前的求卷请求。只有学习者点了小测才传 quiz。 */
    open(sessionId: string, lessonId: string, intent?: 'again' | 'rest' | 'quiz'): Promise<CourseView>;
    /** 学习者点了「考我这几处」。题出好以后就清掉。 */
    setChecking(sessionId: string, lessonId: string, pauses: string[]): Promise<CourseView>;
    /** 学习者点过「考我这几处」，写了 `place` 的这一份就只算考那几处的，和这一节的小测分开放。 */
    addQuiz(sessionId: string, { lesson: lessonId, questions: sent }: QuizArgs): Promise<CourseView>;
    /** 一题一题答，按顺序来，答过的不能改。 */
    answerQuiz(sessionId: string, lessonId: string, no: number, index: number, choice: number | null): Promise<CourseView>;
}
export declare function openCourseStore(facility: DomainFacility, lectures: ConstructorParameters<typeof CourseStore>[1]): Promise<CourseStore>;
//# sourceMappingURL=store.d.ts.map