/** 只在有课程的会话里加课程协议、讲课协议和当前进度。协议按阶段给：摸底/排课不背整份讲课协议，确认路线后才给。 */
import type { SystemPrompt } from '@deepseek-ai/dsh-system-prompt';
import type { Settled } from '../../model/course/guide.js';
import type { Course } from '../../model/course/types.js';
import type { LectureView } from '../../model/lecture/types.js';
import type { LectureStore } from '../lecture/store.js';
import type { CourseStore } from './store.js';
type ProtocolCourse = Pick<Course, 'confirmedAt' | 'plan' | 'books' | 'exam' | 'basics' | 'rounds' | 'intakeSkippedAt' | 'textbooks' | 'kind' | 'locale' | 'topic'>;
/** 这一阶段该给导师看的协议。书/卷子/论文/网课的附加协议仍按带了什么给。 */
export declare function courseProtocols(course: ProtocolCourse): string[];
/** 正开着的那一节在白板上的进度。 */
export declare function openLecture(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): LectureView | undefined;
/** 正开着的那一节都备好了（或者还没开课），程序又请导师提前备的是哪一节。 */
export declare function aheadOf(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): string | undefined;
export declare function hintOf(store: CourseStore, lectures: LectureStore | undefined, sessionId: string): string;
/** 最后那道自己写的题跳过了：没有回应可等，也就没有别的事会让导师接着去出小测。返回该对它说的话。 */
export declare function quizNext(store: CourseStore, lectures: LectureStore, key: string): string | undefined;
export declare function registerCoursePrompt(systemPrompt: Pick<SystemPrompt, 'section' | 'context'>, store: CourseStore, lectures: LectureStore | undefined, isActive: (sessionId: string) => boolean, 
/** 这道题后来在每天回顾里答对了没有。 */
settled?: (sessionId: string, ...at: Parameters<Settled>) => boolean): () => void;
export {};
//# sourceMappingURL=prompt.d.ts.map