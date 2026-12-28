import type { CourseBook, Span } from '../../model/book/types.js';
import type { CourseExam } from '../../model/book/exam.js';
import type { Waits, WakeResult } from '../lecture/prompt.js';
import type { LectureStore } from '../lecture/store.js';
import { guarded } from '../trust-fence.js';
import type { Search } from '../textbooks/search.js';
import type { CourseStore } from './store.js';
export declare const COURSE_PREFIX = "/diagnostic-tutor/course";
export interface CourseHttpDeps {
    readonly search?: Search;
    readonly log?: (message: string) => void;
    readonly store: CourseStore;
    readonly lectures: LectureStore | undefined;
    readonly wake: (sessionId: string, text: string, waits?: Waits) => WakeResult;
    readonly running: (sessionId: string) => boolean;
    /** 学习者答了一题，记进当天的活跃度。 */
    readonly onAnswer?: (count: number) => void;
    /** 把小抄存进工作区，返回存在哪。 */
    readonly save: (sessionId: string, topic: string, locale: 'zh' | 'en', text: string) => Promise<string>;
    /** 用题目给还没有名字的对话起名。 */
    readonly name: (sessionId: string, topic: string) => void;
    /** 照编号找出学习者带来的资料。有一份不见了就是 undefined。 */
    readonly exam?: (ids: readonly string[]) => Promise<CourseExam | undefined>;
    readonly books?: (wanted: readonly {
        readonly id: string;
        readonly picks: readonly Readonly<Span>[];
        readonly article?: true | undefined;
    }[]) => Promise<CourseBook[] | undefined>;
}
export declare function createCourseHandler({ store, lectures, wake, running, onAnswer, save, name, books, exam, search, log }: CourseHttpDeps): ReturnType<typeof guarded>;
//# sourceMappingURL=http.d.ts.map