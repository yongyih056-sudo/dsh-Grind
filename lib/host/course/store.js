/** 课程和小测的存储。写操作排队执行，不会互相覆盖；能不能写都在这里查。 */
import { randomUUID } from 'node:crypto';
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain';
import { addLessons } from '../../model/course/add.js';
import { courseView, requestedQuiz } from '../../model/course/guide.js';
import { CourseSchema, MAX_LESSONS, MAX_ROUNDS, QuizSchema } from '../../model/course/schema.js';
import { wantsGauge } from '../../model/course/gauge.js';
import { forNewcomer, withWayOut } from '../../model/course/level.js';
import { isNewcomer, lessonKey, waysOf } from '../../model/course/types.js';
import { pilesOf } from '../../model/book/exam.js';
import { draftOf } from '../../model/book/pick.js';
import { moved } from '../../model/book/sort.js';
import { tidyUnits, UNIT_FREE } from '../../model/course/units.js';
import { ROUTE_RULES } from '../../model/rules.js';
import { walked } from './gauge.js';
import { checkPages, checkStart, checkTopics, CourseError, requireIntake, skipRemaining } from './guards.js';
import { asked, placeProblems, quizProblems, readable, shuffled } from './asked.js';
import { searchFor } from '../textbooks/search.js';
import { topics } from '../textbooks/topics.js';
import { recommend, wantsBooks } from '../textbooks/catalog.js';
import { received } from './received.js';
import { carryRows } from '../carry.js';
export const COURSE_DOMAIN = 'dtcourse';
const domainDef = defineDomain({
    name: COURSE_DOMAIN,
    version: 1,
    layout: 'per-record',
    invalidRecords: 'backup-and-skip',
    tables: { courses: domainTable(CourseSchema), quizzes: domainTable(QuizSchema) },
});
export { CourseError } from './guards.js';
const inOrder = (lessons) => tidyUnits(lessons.map((lesson, i) => [lesson, i]).sort(([a, i], [b, j]) => a.day - b.day || i - j).map(([lesson]) => lesson));
export class CourseStore {
    domain;
    lectures;
    #queue = Promise.resolve();
    constructor(domain, lectures) {
        this.domain = domain;
        this.lectures = lectures;
    }
    close() { return this.domain.close(); }
    #write(task) {
        const run = this.#queue.then(task, task);
        this.#queue = run.catch(() => undefined);
        return run;
    }
    has(sessionId) { return this.domain.table('courses').get(sessionId) !== undefined; }
    sessionIds() { return [...this.domain.table('courses').entries()].map(([id]) => id); }
    quizzes(sessionId) {
        return [...this.domain.table('quizzes').entries()].flatMap(([, quiz]) => (quiz.sessionId === sessionId ? [quiz] : []));
    }
    /** 整门课真的删掉，连同小测。课最后删，中途断了下次还找得到。 */
    erase(sessionId) {
        return this.#write(async () => {
            await this.domain.table('quizzes').deleteMany([...this.domain.table('quizzes').entries()].flatMap(([key, quiz]) => (quiz.sessionId === sessionId ? [key] : [])));
            await this.domain.table('courses').delete(sessionId);
        });
    }
    /** 整门课照抄到另一个对话名下，返回抄了什么。 */
    carry(from, to) {
        return this.#write(async () => ({ courses: await carryRows(this.domain.table('courses'), from, to), quizzes: await carryRows(this.domain.table('quizzes'), from, to) }));
    }
    view(sessionId) {
        const course = this.domain.table('courses').get(sessionId);
        if (!course)
            return undefined;
        const found = new Map();
        const tellings = (id) => { const all = found.get(id) ?? this.lectures?.tellings(lessonKey(sessionId, id)) ?? []; found.set(id, all); return all; };
        return courseView({ course, quizzes: this.quizzes(sessionId), lectureOf: (id) => tellings(id).at(-1), pastOf: (id) => tellings(id).slice(0, -1) });
    }
    need(sessionId) {
        const view = this.view(sessionId);
        if (!view)
            throw new CourseError('not-found', 'this conversation has no course');
        return view;
    }
    needLesson(sessionId, lessonId) {
        const lesson = this.need(sessionId).lessons.find(({ id }) => id === lessonId);
        if (!lesson)
            throw new CourseError('not-found', `no lesson "${lessonId}" on the route`);
        return lesson;
    }
    start(input) {
        return this.#write(async () => {
            if (this.has(input.sessionId))
                throw new CourseError('conflict', 'this conversation already has a course');
            const { textbooks, ...rest } = input;
            const offer = textbooks && !input.books?.length && !input.exam && !input.source;
            await this.domain.table('courses').put(input.sessionId, { v: 1, ...rest, ...(offer ? { textbooks: { step: 'ask' } } : {}), createdAt: new Date().toISOString(), rounds: [], lastLesson: 0 });
            return this.need(input.sessionId);
        });
    }
    /** 收下别人发来的课，先是草稿。 */
    receive(sessionId, file) {
        return this.#write(async () => {
            if (this.has(sessionId))
                throw new CourseError('conflict', 'this conversation already has a course');
            await this.domain.table('courses').put(sessionId, received(sessionId, file));
            return this.need(sessionId);
        });
    }
    #patch(sessionId, change) {
        return this.#write(async () => {
            const view = this.need(sessionId);
            const next = { ...view.course, ...change(view) };
            if (next.textbooks?.step === 'ask' && next.basics && (next.rounds.length || next.intakeSkippedAt || isNewcomer(next)) &&
                next.rounds.every(({ answers }) => answers) && wantsBooks(next))
                next.textbooks = recommend(next);
            await this.domain.table('courses').put(sessionId, next);
            return this.need(sessionId);
        });
    }
    /** 改什么由别处算：复习之前看看忘了多少在 `gauge.ts`，别人发来的课在 `received.ts`。 */
    change(sessionId, make) { return this.#patch(sessionId, make); }
    saveDraft(sessionId, draft) {
        return this.#patch(sessionId, ({ course: { textbooks }, phase }) => {
            if (phase !== 'textbooks' || !textbooks || textbooks.step === 'ask')
                throw new CourseError('conflict', 'the learner is not choosing books');
            return { textbooks: { ...textbooks, draft } };
        });
    }
    chooseBooks(sessionId, choice, books, topic) {
        return this.#patch(sessionId, ({ course, phase }) => {
            if (choice === 'revise') {
                const selection = course.textbooks;
                if (phase !== 'planning' || selection?.step !== 'use' || course.plan || !course.books)
                    throw new CourseError('conflict', 'the selection is closed');
                return { books: undefined, textbooks: { ...selection, step: selection.cards ? 'find' : 'own', draft: course.books.map(draftOf), read: undefined } };
            }
            if (phase !== 'textbooks' || !course.textbooks || course.books || course.exam || course.plan || course.confirmedAt)
                throw new CourseError('conflict', 'the learner is not choosing books');
            if (choice === 'find' && !course.textbooks.topic && topic && Object.hasOwn(topics, topic))
                return { textbooks: { ...recommend(course, topic), draft: course.textbooks.draft } };
            if (choice === 'find' && !course.textbooks.cards)
                return { textbooks: { ...recommend(course), draft: course.textbooks.draft } };
            if (choice === 'use' && !books?.length)
                throw new CourseError('invalid-input', 'choose chapters first');
            return { textbooks: { ...course.textbooks, step: choice, draft: choice === 'own' || choice === 'find' ? course.textbooks.draft : undefined }, ...(choice === 'use' ? { books } : {}) };
        });
    }
    /** 补书后的第一条路线必须先读过实页。记编号，不额外保存书中文字。 */
    async recordReading(sessionId, id) {
        const own = this.view(sessionId)?.course;
        if (own?.textbooks?.step !== 'use' || own.plan || own.textbooks.read?.includes(id))
            return;
        await this.#patch(sessionId, ({ course }) => {
            const selection = course.textbooks;
            if (selection?.step !== 'use' || course.plan || !course.books?.some((book) => book.id === id))
                return {};
            return { textbooks: { ...selection, read: [...new Set([...(selection.read ?? []), id])] } };
        });
    }
    /** 请求之前先在磁盘记一笔，重复点击、重启都不重复扣搜索额度。 */
    searchBooks(sessionId, result) {
        return this.#patch(sessionId, ({ course, phase }) => {
            const choice = course.textbooks;
            if (phase !== 'textbooks' || !choice || !searchFor(course) || choice.search !== (result ? 'pending' : undefined)) {
                throw new CourseError('conflict', 'search already used or no longer needed');
            }
            if (!result)
                return { textbooks: { ...choice, search: 'pending' } };
            return { textbooks: { ...choice, search: result.status, cards: [...choice.cards ?? [], ...result.books].slice(0, 3) } };
        });
    }
    setBasics(sessionId, basics, ways = {}) {
        return this.#patch(sessionId, ({ course }) => {
            if (course.basics)
                throw new CourseError('conflict', 'these questions are already answered');
            // 导师的题是同时在写的，写的时候还不知道人家学没学过
            const rounds = isNewcomer({ ...course, basics }) ? course.rounds.flatMap((round) => { const questions = round.answers ? round.questions : forNewcomer(round.questions); return questions.length > 0 ? [{ ...round, questions }] : []; }) : course.rounds;
            return { basics, rounds, ...(ways.way === undefined ? {} : { way: ways.way }), ...(ways.learn === undefined ? {} : { learn: ways.learn }) };
        });
    }
    /** 换讲法、换学法，给了哪个换哪个。从导师写的下一段开始算，讲过的不动。 */
    setWay(sessionId, change) {
        return this.#patch(sessionId, ({ course }) => ({ ...waysOf(course), ...change }));
    }
    ask(sessionId, questions) {
        return this.#patch(sessionId, ({ course, phase, asking }) => {
            if (phase === 'textbooks')
                throw new CourseError('conflict', 'the learner is choosing a textbook; stop and wait');
            if (phase === 'picking')
                throw new CourseError('conflict', 'the learner is choosing from the topics; stop and wait');
            if (wantsGauge(course) && (!course.exam || course.exam.topics))
                throw new CourseError('conflict', course.gauge ? 'the learner is going through the memory check; stop and wait' : 'this course reviews what was learned before: call course_gauge instead, one question for each block');
            if (phase !== 'asking' && phase !== 'planning')
                throw new CourseError('conflict', 'the route already exists; do not ask intake questions now');
            if (asking)
                throw new CourseError('conflict', 'your earlier questions are still waiting for answers; stop and wait');
            if (course.exam && !course.exam.picked)
                throw new CourseError('conflict', course.exam.topics ? 'the learner is choosing from the topics; stop and wait' : 'sort the questions of the past papers with course_topics first; the learner answers by choosing from the topics');
            if (course.intakeSkippedAt)
                throw new CourseError('conflict', 'the learner skipped the remaining questions; plan the route now');
            if (course.rounds.length >= MAX_ROUNDS)
                throw new CourseError('conflict', `you have already asked ${MAX_ROUNDS} times; plan the route with what you know`);
            const fit = (isNewcomer(course) ? forNewcomer(questions) : questions).map((question) => withWayOut(question, course.locale));
            if (fit.length === 0)
                throw new CourseError('conflict', 'nothing was shown: the learner says they have never learned this, so do not ask what they know. Plan the route now, from the very first step');
            return { rounds: [...course.rounds, { id: `r-${randomUUID().slice(0, 8)}`, askedAt: new Date().toISOString(), questions: fit }] };
        });
    }
    /* --------------------------------------------------------- 往年卷子 */
    /** 题按考点分好了。学习者挑之前可以重分；挑过以后就照他挑的来。 */
    setExam(sessionId, exam) {
        return this.#patch(sessionId, ({ course }) => {
            if (!course.exam)
                throw new CourseError('conflict', 'the learner brought no past papers');
            if (course.exam.picked)
                throw new CourseError('conflict', 'the learner has already chosen from the topics; they can move a question themselves');
            // 考点的编号变了，照着旧考点出的题也不能用了
            return { exam, gauge: undefined };
        });
    }
    /** 学习者说这题放错了。 */
    moveQuestion(sessionId, id, from, to) {
        return this.#patch(sessionId, ({ course }) => {
            const exam = course.exam && moved(course.exam, id, from, to);
            if (!exam)
                throw new CourseError('invalid-input', 'no such question or topic');
            return { exam };
        });
    }
    /** 学习者挑好要复习哪几摞。排好课以后也能重新挑。 */
    pickTopics(sessionId, picked) {
        return this.#patch(sessionId, ({ course, phase }) => {
            if (phase === 'asking' || !course.exam?.topics)
                throw new CourseError('conflict', 'there is nothing to choose from now');
            const known = pilesOf(course.exam).map(({ topic }) => topic.id);
            const own = known.filter((id) => picked.includes(id));
            if (own.length === 0)
                throw new CourseError('invalid-input', 'choose at least one topic');
            return { exam: { ...course.exam, picked: own } };
        });
    }
    skipIntake(sessionId, roundId, answers = []) {
        return this.#patch(sessionId, view => skipRemaining(view, roundId, answers));
    }
    answerRound(sessionId, roundId, answers) {
        return this.#patch(sessionId, ({ course }) => {
            const round = course.rounds.find(({ id }) => id === roundId);
            if (!round)
                throw new CourseError('not-found', 'no such questions');
            if (round.answers)
                throw new CourseError('conflict', 'these questions are already answered');
            if (answers.length !== round.questions.length)
                throw new CourseError('invalid-input', 'answer every question, or leave it as null');
            return { rounds: course.rounds.map((item) => (item === round ? { ...round, answers, answeredAt: new Date().toISOString() } : item)) };
        });
    }
    /* --------------------------------------------------------- 路线 */
    /** 导师排课。已经开始过的课原样留着，只换还没开始的。写了加在哪，就只加这几节，别的都不动。 */
    setPlan(sessionId, { note, lessons: sent, after, instead_of: insteadOf }) {
        return this.#patch(sessionId, view => {
            requireIntake(view);
            const { course, lessons: now } = view;
            const lessons = walked(course, sent);
            const started = new Set(now.flatMap(({ id, started: begun }) => (begun ? [id] : [])));
            const adding = after !== undefined || insteadOf !== undefined;
            if (adding && !course.plan)
                throw new CourseError('conflict', 'there is no route yet, so leave out "after" and "instead_of" and send all of it');
            const kept = (course.plan?.lessons ?? []).filter(({ id }) => (adding ? !insteadOf?.includes(id) : started.has(id)));
            if (kept.length + lessons.length > MAX_LESSONS)
                throw new CourseError('invalid-input', `at most ${MAX_LESSONS} lessons in all`);
            const loose = adding ? -1 : lessons.findIndex(({ unit }) => !unit);
            if (kept.length + lessons.length > UNIT_FREE && loose >= 0)
                throw new CourseError('invalid-input', `lesson ${loose + 1} has no unit. With more than ${UNIT_FREE} lessons, group them: give every lesson the name of its unit`);
            if (course.textbooks?.step === 'use' && !adding && lessons.some((lesson) => lesson.kind !== 'test' && !lesson.pages)) {
                throw new CourseError('invalid-input', 'give the selected sheets in "pages" for each lesson');
            }
            checkPages(course.books, lessons, adding || course.exam !== undefined || course.books?.some(({ article }) => article) === true);
            if (!course.plan && course.textbooks?.step === 'use') {
                const missing = course.books?.find(({ id }) => !course.textbooks?.read?.includes(id));
                if (missing)
                    throw new CourseError('conflict', 'Read the chosen pages with book_read first. No readable text or image yet for ' + missing.id);
            }
            checkTopics(course.exam, lessons, kept);
            let last = course.lastLesson;
            const rev = (course.plan?.rev ?? 0) + 1;
            if (adding) {
                const route = addLessons(course.plan.lessons, started, lessons.map((lesson) => ({ id: `l${(last += 1)}`, ...lesson })), { after, insteadOf }, course.kind === 'review');
                if (typeof route === 'string')
                    throw new CourseError('invalid-input', route);
                checkStart(view, route);
                return { plan: { rev, note, lessons: route, by: 'tutor', rules: course.plan.rules }, lastLesson: last };
            }
            // 新课排在上过的课后面，日子也不会跑到前面去
            const floor = Math.max(1, ...kept.map(({ day }) => day));
            const added = inOrder(lessons.map((lesson) => ({ id: `l${(last += 1)}`, ...lesson, day: Math.max(floor, lesson.day) })));
            const route = tidyUnits([...kept, ...added]);
            checkStart(view, route);
            return { plan: { rev, note, lessons: route, by: 'tutor', rules: ROUTE_RULES }, lastLesson: last };
        });
    }
    /** 排课的规则改过了，学习者说没上的课不用重排：以后不再问。 */
    keepPlan(sessionId) {
        return this.#patch(sessionId, ({ course }) => {
            if (!course.plan)
                throw new CourseError('conflict', 'there is no route yet');
            return { plan: { ...course.plan, rules: ROUTE_RULES } };
        });
    }
    /** 学习者改路线：交上整张单子。开始过的课不能删，内容也不改，只能换日子和名字。 */
    editPlan(sessionId, rev, edits) {
        return this.#patch(sessionId, ({ course, lessons: now }) => {
            if (!course.plan)
                throw new CourseError('conflict', 'there is no route yet');
            if (course.plan.rev !== rev)
                throw new CourseError('conflict', 'the route has changed; read it again');
            const ids = edits.flatMap(({ id }) => id ?? []);
            if (new Set(ids).size !== ids.length || ids.some((id) => !now.some((lesson) => lesson.id === id)))
                throw new CourseError('invalid-input', 'unknown or repeated lesson');
            if (now.some(({ id, started }) => started && !ids.includes(id)))
                throw new CourseError('invalid-input', 'a lesson that has started cannot be removed');
            let last = course.lastLesson;
            const lessons = edits.map(({ id, ...edit }) => {
                const before = now.find((lesson) => lesson.id === id);
                return { ...edit, id: id ?? `l${(last += 1)}`, kind: before?.kind ?? edit.kind, ...(before?.pages ? { pages: before.pages } : {}), ...(before?.exam ? { exam: before.exam } : {}), ...(before?.depth ? { depth: before.depth } : {}), ...(before?.pace ? { pace: before.pace } : {}), ...(before?.blocks ? { blocks: before.blocks } : {}) };
            });
            return { plan: { ...course.plan, rev: rev + 1, lessons: inOrder(lessons), by: 'learner' }, lastLesson: last };
        });
    }
    /** 只有学习者能点头，导师没有这个工具。 */
    confirm(sessionId, rev, startOn) {
        return this.#patch(sessionId, ({ course, phase }) => {
            if (phase !== 'draft')
                throw new CourseError('conflict', 'there is no draft to confirm');
            if (course.plan?.rev !== rev)
                throw new CourseError('conflict', 'the route has changed; read it again');
            return { confirmedAt: new Date().toISOString(), startOn };
        });
    }
    /** 重讲时放下之前的求卷请求。只有学习者点了小测才传 quiz。 */
    open(sessionId, lessonId, intent) {
        return this.#patch(sessionId, ({ course, lessons }) => {
            const lesson = lessons.find(one => one.id === lessonId);
            if (!lesson)
                throw new CourseError('not-found', `no lesson "${lessonId}" on the route`);
            if (course.confirmedAt === undefined)
                throw new CourseError('conflict', 'confirm the route first');
            const reset = course.open !== lessonId || intent === 'again' || intent === 'rest';
            const wants = intent === 'quiz' && lesson.kind === 'lesson' && lesson.quiz?.done !== false;
            return {
                open: lessonId, ...(reset && course.checking ? { checking: undefined } : {}),
                ...(wants ? { quizRequest: { lessonId, after: lesson.quiz?.no ?? 0 } } : reset && course.quizRequest ? { quizRequest: undefined } : {}),
            };
        });
    }
    /** 学习者点了「考我这几处」。题出好以后就清掉。 */
    setChecking(sessionId, lessonId, pauses) {
        return this.#patch(sessionId, () => ({ checking: { lessonId, pauses }, quizRequest: undefined }));
    }
    /* --------------------------------------------------------- 小测 */
    /** 学习者点过「考我这几处」，写了 `place` 的这一份就只算考那几处的，和这一节的小测分开放。 */
    addQuiz(sessionId, { lesson: lessonId, questions: sent }) {
        return this.#write(async () => {
            const questions = readable(sent);
            // 在写队列内从最新讲稿重算，前一轮给过出卷提示也可能刚有学生举手。
            const view = this.need(sessionId);
            const { course, lessons } = view;
            const lesson = lessons.find(one => one.id === lessonId);
            if (!lesson)
                throw new CourseError('not-found', `no lesson "${lessonId}" on the route`);
            const places = course.checking?.lessonId === lessonId ? course.checking.pauses : [];
            const waiting = lesson.quiz !== undefined && !lesson.quiz.done;
            const check = places.length > 0 && (waiting || questions.some(({ place }) => place !== undefined));
            const requested = !check && requestedQuiz(course, lesson);
            if (check) {
                const invalid = placeProblems(places.length, questions);
                if (invalid.length)
                    throw new CourseError('invalid-input', `the learner asked to be tested only on the places where they paused. ${invalid.join('; ')}`);
            }
            else if (waiting)
                throw new CourseError('conflict', `lesson ${lessonId} already has a quiz the learner has not finished; stop and wait`);
            else if (lesson.kind !== 'test' && !requested) {
                const pending = lessons.find(one => (one.id === lessonId || one.id === course.open) && one.waitingForAnswer);
                if (pending)
                    throw new CourseError('conflict', `lesson ${pending.id} has a pending question or answer. Follow the current lesson state and wait to make a quiz.`);
            }
            const problems = quizProblems(view, lesson, questions);
            if (problems.length)
                throw new CourseError('invalid-input', problems.join('; '));
            const no = Math.max(0, ...this.quizzes(sessionId).filter((quiz) => quiz.lessonId === lessonId).map((quiz) => quiz.no)) + 1;
            await this.domain.table('quizzes').put(`${lessonKey(sessionId, lessonId)}--q${no}`, {
                v: 1, sessionId, lessonId, no, createdAt: new Date().toISOString(), answers: [],
                questions: asked(view, lesson, questions, shuffled, check ? places : undefined),
            });
            if (check || requested)
                await this.domain.table('courses').put(sessionId, { ...course, ...(check ? { checking: undefined } : { quizRequest: undefined }) });
            return this.need(sessionId);
        });
    }
    /** 一题一题答，按顺序来，答过的不能改。 */
    answerQuiz(sessionId, lessonId, no, index, choice) {
        return this.#write(async () => {
            const key = `${lessonKey(sessionId, lessonId)}--q${no}`;
            const quiz = this.domain.table('quizzes').get(key);
            const question = quiz?.questions[index];
            if (!quiz || !question)
                throw new CourseError('not-found', 'no such question');
            if (index !== quiz.answers.length)
                throw new CourseError('conflict', 'this question is already answered');
            if (choice !== null && choice >= question.options.length)
                throw new CourseError('invalid-input', 'no such option');
            const answers = [...quiz.answers, choice];
            // 以前答过几题的那一份没有时间，补不出来，就都不记
            const times = (quiz.times?.length ?? 0) === index ? { times: [...(quiz.times ?? []), new Date().toISOString()] } : {};
            await this.domain.table('quizzes').put(key, { ...quiz, answers, ...times, ...(answers.length === quiz.questions.length ? { answeredAt: new Date().toISOString() } : {}) });
            return this.need(sessionId);
        });
    }
}
export async function openCourseStore(facility, lectures) {
    return new CourseStore(await facility.open(domainDef), lectures);
}
//# sourceMappingURL=store.js.map