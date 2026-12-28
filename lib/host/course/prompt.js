import { courseHint, courseSummary } from '../../model/course/guide.js';
import { leftBy } from '../../model/course/carry.js';
import { isAgain, lessonKey, localDay, splitKey } from '../../model/course/types.js';
import { lastWordOpen, progressOf, waitingHint } from '../../model/lecture/guide.js';
import { BOOK_PROTOCOL, EXAM_PROTOCOL, PAPER_PROTOCOL, WEB_PROTOCOL } from '../book/protocol.js';
import { demosFor } from '../lecture/demos.js';
import { LECTURE_PROTOCOL } from '../lecture/protocol.js';
import { COURSE_PROTOCOL } from './protocol.js';
/** 每一段都写好了，学习者也没在等：没有欠着的回应，没举着手。 */
function readyFor(lecture) { const { complete, owed } = progressOf(lecture); return complete && !owed && waitingHint(lecture) === undefined; }
/** 正开着的那一节在白板上的进度；调用方已经算好课程视图时直接用，不再重算整门课。 */
function openIn(view, lectures, sessionId) {
    const open = view?.course.open;
    return open === undefined ? undefined : lectures?.view(lessonKey(sessionId, open));
}
/** 正开着的备好了、或者还没开课时，提前备的是哪一节。 */
function aheadIn(view, open, lectures, sessionId) {
    if (!view || !lectures)
        return undefined;
    if (open && !readyFor(open))
        return undefined;
    return view.lessons.find(({ id }) => { const lecture = lectures.view(lessonKey(sessionId, id)); return lecture?.lecture.early === true && lecture.segments.length === 0; })?.id;
}
/** 正开着的那一节在白板上的进度。 */
export function openLecture(store, lectures, sessionId) {
    return openIn(store.view(sessionId), lectures, sessionId);
}
/** 正开着的那一节都备好了（或者还没开课），程序又请导师提前备的是哪一节。 */
export function aheadOf(store, lectures, sessionId) {
    const view = store.view(sessionId);
    if (!view || !lectures)
        return undefined;
    return aheadIn(view, openIn(view, lectures, sessionId), lectures, sessionId);
}
export function hintOf(store, lectures, sessionId) {
    const view = store.need(sessionId);
    const open = openIn(view, lectures, sessionId);
    return courseHint(view, open, aheadIn(view, open, lectures, sessionId));
}
/** 最后那道自己写的题跳过了：没有回应可等，也就没有别的事会让导师接着去出小测。返回该对它说的话。 */
export function quizNext(store, lectures, key) {
    const { sessionId, lessonId } = splitKey(key);
    const [view, lecture] = [store.view(sessionId), lectures.view(key)];
    const at = view?.lessons.findIndex(({ id }) => id === lessonId) ?? -1;
    const lesson = view?.lessons[at];
    if (!view || !lecture || !lesson || lesson.quiz || view.course.open !== lessonId || !readyFor(lecture) || lastWordOpen(lecture))
        return undefined;
    return view.course.locale === 'zh' ? `请出第 ${at + 1} 节「${lesson.title}」的小测。` : `Please make the quiz for lesson ${at + 1}, "${lesson.title}".`;
}
export function registerCoursePrompt(systemPrompt, store, lectures, isActive, 
/** 这道题后来在每天回顾里答对了没有。 */
settled = () => false) {
    const idOf = (assembly) => {
        const id = String(assembly.agent?.id ?? '');
        return store.has(id) && isActive(id) ? id : undefined;
    };
    const disposeSection = systemPrompt.section({
        name: 'learning-course:protocol', order: 655, interpolate: false,
        text: (assembly) => {
            const id = idOf(assembly);
            if (id === undefined)
                return '';
            const { books = [], exam } = store.record(id) ?? {};
            return [COURSE_PROTOCOL, ...(books.some(({ article, kind }) => !article && kind !== 'web') ? [BOOK_PROTOCOL] : []), ...(books.some(({ kind }) => kind === 'web') ? [WEB_PROTOCOL] : []), ...(books.some(({ article }) => article) ? [PAPER_PROTOCOL] : []), ...(exam ? [EXAM_PROTOCOL] : []), LECTURE_PROTOCOL].join('\n\n');
        },
    });
    const disposeContext = systemPrompt.context({
        name: 'learning-course:state', order: 255, interpolate: false,
        text: (assembly) => {
            const id = idOf(assembly);
            const view = id === undefined ? undefined : store.view(id);
            if (id === undefined || !view)
                return '';
            const live = openIn(view, lectures, id);
            const ahead = aheadIn(view, live, lectures, id);
            const text = courseSummary(view, live, localDay(), ahead, (...at) => settled(id, ...at), (lesson) => leftBy(lectures?.best(lessonKey(id, lesson.id)), lesson.points));
            if (view.course.checking)
                return text;
            // 提前备课不能沿用上一节的插话、游标和单元。
            const target = view.lessons.find(l => l.id === (ahead ?? view.course.open));
            if (!target || target.kind !== 'lesson' || (!ahead && !live))
                return text;
            // 重讲不抹掉旧卷和进度，整门课仍可能显示已完成。只恢复正在重讲的这一节。
            const replay = view.phase === 'finished' && !ahead && live && isAgain(target);
            if (view.phase !== 'learning' && !replay)
                return text;
            return text + demosFor(ahead ? undefined : live, target, view.course.topic);
        },
    });
    return () => { disposeContext(); disposeSection(); };
}
//# sourceMappingURL=prompt.js.map