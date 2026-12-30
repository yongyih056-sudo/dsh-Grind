import { parameterSchemaSpecToJsonSchema } from '@deepseek-ai/dsh-tools';
import { pilesOf } from '../../model/book/exam.js';
import { leftOver, sorted, sortIssues } from '../../model/book/sort.js';
import { checkPlan } from '../../model/course/check-plan.js';
import { AskArgsSchema, GaugeArgsSchema, PlanArgsSchema, QuizArgsSchema, SortArgsSchema } from '../../model/course/schema.js';
import { within } from '../../model/book/types.js';
import { timingNote } from '../../model/course/schedule.js';
import { withMissed } from '../book/exam.js';
import { toSpec, unwrap } from '../lecture/tool-spec.js';
import { ASK_DESCRIPTION, PLAN_DESCRIPTION, QUIZ_DESCRIPTION, TOPICS_DESCRIPTION } from './protocol.js';
import { askBlocks, leftBlocks } from './gauge.js';
import { requireIntake } from './guards.js';
import { GAUGE_DESCRIPTION } from './review-protocol.js';
import { COURSE_DOMAIN } from './store.js';
/** 有的模型会把整个数组写成一段 JSON 文字，先还原再查。 */
function read(schema, raw) {
    const plain = typeof raw === 'object' && raw !== null ? Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, unwrap(value)])) : raw;
    const parsed = schema.safeParse(plain);
    if (parsed.success)
        return parsed.data;
    const problems = parsed.error.issues.slice(0, 8).map((issue) => {
        const [root, index, ...rest] = issue.path;
        const where = typeof index === 'number' ? `${root === 'lessons' ? 'lesson' : root === 'topics' ? 'topic' : root === 'missed' ? 'missed' : root === 'blocks' ? 'block' : 'question'} ${index + 1}${rest.length ? ` ${rest.join('.')}` : ''}` : issue.path.join('.') || 'arguments';
        return `- ${where}: ${issue.message}`;
    });
    throw new Error(`rejected, nothing was shown to the learner. Fix and send it all again:\n${problems.join('\n')}`);
}
/** 分错两次还对不上，就照能对上的放好，剩下的留在外面，学习者看得见，也能自己放。 */
const STRICT_TRIES = 2;
export function createCourseTools(store, isLinked, hintOf, books) {
    const failures = new Map();
    /** 这次排课已经为写法退过一次的会话。 */
    const nagged = new Set();
    const tool = (name, title, description, schema, run) => ({
        name,
        description,
        parameters: { ...parameterSchemaSpecToJsonSchema(toSpec(schema).properties) },
        output: {
            schema: { type: 'object', additionalProperties: true },
            render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
        },
        presentCall: (args) => ({ card: 'generic', title, kind: 'other', rawInput: args }),
        execute: async (raw, { agent }) => {
            if (!agent || !isLinked(agent))
                throw new Error(`this conversation has no course; do not call ${name} here`);
            const sessionId = String(agent.id);
            const result = await run(sessionId, read(schema, raw));
            return JSON.parse(JSON.stringify({ ok: true, ...result, next: hintOf(sessionId) }));
        },
    });
    /** `before`：加课以前就有的，不用再报一遍。 */
    const planned = ({ course, lessons, schedule }, before = new Set()) => ({
        ...(schedule ? { totalMinutes: schedule.totalMinutes, ...(timingNote(schedule) ? { timing: timingNote(schedule) } : {}) } : {}),
        rev: course.plan?.rev, lessonCount: lessons.length, [before.size > 0 ? 'added' : 'lessons']: lessons.filter(({ id }) => !before.has(id)).map(({ id, title, day }) => ({ id, title, day })),
    });
    return [
        tool('course_ask', 'Questions', ASK_DESCRIPTION, AskArgsSchema, async (sessionId, { questions }) => {
            // 一个人常常不止一个答案，默认能选好几个；导师说了只能选一个，或者就两个选项，才是单选
            const saved = await store.ask(sessionId, questions.map((one) => ({ ...one, multi: one.multi ?? one.options.length > 2 })));
            return { questionCount: saved.asking.questions.length };
        }),
        tool('course_gauge', 'Memory check', GAUGE_DESCRIPTION, GaugeArgsSchema, async (sessionId, args) => {
            const { course } = await store.change(sessionId, (view) => askBlocks(view, args));
            return { blocks: course.gauge.blocks.map(({ id, name }) => ({ id, name })) };
        }),
        tool('course_plan', 'Course route', PLAN_DESCRIPTION, PlanArgsSchema, async (sessionId, args) => {
            // 写得像目录只退一次，再像也照收：学习者自己能改
            const current = store.need(sessionId);
            requireIntake(current);
            const { course, lessons } = current;
            const adding = args.after !== undefined || args.instead_of !== undefined;
            const problems = nagged.has(sessionId) ? [] : checkPlan(args.lessons, course.locale === 'zh');
            if (!nagged.has(sessionId) && !adding)
                problems.push(...leftBlocks(current, args.lessons));
            if (problems.length > 0) {
                nagged.add(sessionId);
                throw new Error(`rejected, nothing was shown to the learner. Fix and send it all again:\n${problems.map((text) => `- ${text}`).join('\n')}`);
            }
            const view = await store.setPlan(sessionId, args);
            nagged.delete(sessionId);
            return adding ? planned(view, new Set(lessons.map(({ id }) => id))) : planned(view);
        }),
        ...(books ? [tool('course_topics', 'Sort the questions', TOPICS_DESCRIPTION, SortArgsSchema, async (sessionId, args) => {
                const { course } = store.need(sessionId);
                if (!course.exam)
                    throw new Error('the learner brought no past papers; do not call course_topics here');
                const { exam, placed, issues } = args.missed?.length ? await withMissed(books, course.exam, args.missed) : { exam: course.exam, placed: [], issues: [] };
                const topics = args.topics.map((topic) => ({ ...topic, questions: [...topic.questions, ...placed.filter((one) => one.topic === topic.name).map(({ id }) => id)] }));
                const lost = [...new Set((args.missed ?? []).map(({ topic }) => topic))].filter((name) => !topics.some((topic) => topic.name === name));
                const pages = topics.flatMap(({ name, pages: own }) => { const book = own && course.books?.find(({ id }) => id === own.book); return !own || (book && within(book.picks, own.from, own.to)) ? [] : [`topic ${JSON.stringify(name)}: ${book ? 'those sheets are not among the ones the learner chose' : `the learner brought no textbook "${own.book}"`}`]; });
                const problems = [...issues, ...lost.map((name) => `"missed" names a topic ${JSON.stringify(name)} that is not in "topics"`), ...pages, ...sortIssues(exam, { topics, aside: args.aside })];
                const tries = failures.get(sessionId) ?? 0;
                if (problems.length > 0 && tries < STRICT_TRIES) {
                    failures.set(sessionId, tries + 1);
                    throw new Error(`rejected, nothing was shown to the learner. Fix and send it all again:\n${problems.map((text) => `- ${text}`).join('\n')}`);
                }
                failures.delete(sessionId);
                const kept = topics.filter(({ questions }) => questions.length > 0).map(({ pages: own, ...topic }) => ({ ...topic, ...(own && course.books?.some(({ id, picks }) => id === own.book && within(picks, own.from, own.to)) ? { pages: own } : {}) }));
                const done = sorted(exam, { topics: kept, aside: args.aside });
                if (pilesOf(done).length === 0)
                    throw new Error('rejected: no topic holds a question that exists');
                await store.setExam(sessionId, done);
                const left = leftOver(done);
                return { topics: pilesOf(done).map(({ topic, times, papers }) => ({ id: topic.id, name: topic.name, times, papers: papers.length })), ...(left.length ? { left, note: 'These questions stay outside; the learner can see them and sort them.' } : {}) };
            })] : []),
        tool('course_quiz', 'Quiz', QUIZ_DESCRIPTION, QuizArgsSchema, async (sessionId, args) => {
            const view = await store.addQuiz(sessionId, args);
            return { lesson: args.lesson, title: view.lessons.find(({ id }) => id === args.lesson)?.title, questionCount: args.questions.length };
        }),
    ];
}
/** 按会话开放工具，做法和白板那边一样。 */
export function createCourseRegistry(ctx, store, isActive, hintOf, bookTool, books) {
    const linked = new WeakSet();
    const refresh = (agent) => { if (store.has(String(agent.id)))
        linked.add(agent);
    else
        linked.delete(agent); };
    const teaching = (scope) => linked.has(scope) && isActive(String(scope.id));
    ctx.on('agent/created', ({ agent }) => { refresh(agent); return undefined; });
    ctx.on('domain/changed', ({ domain, table, key }) => {
        if (domain !== COURSE_DOMAIN || table !== 'courses')
            return;
        const agent = ctx.get('agents')?.get(key);
        if (agent)
            refresh(agent);
    });
    for (const agent of ctx.get('agents')?.list() ?? [])
        refresh(agent);
    const mine = (agent) => agent !== undefined && teaching(agent);
    const tools = createCourseTools(store, mine, hintOf, books);
    const book = bookTool?.(mine);
    /** 学习者带了资料，才给读资料的工具。排课前也能补书，每轮都查。 */
    const courseOf = (scope) => store.view(String(scope.id))?.course;
    const brought = (scope) => { const course = courseOf(scope); return course?.exam !== undefined || (course?.books?.length ?? 0) > 0; };
    const fits = (name, course) => (name === 'course_topics' ? course?.exam !== undefined : name !== 'course_gauge' || course?.kind === 'review');
    const getAll = (scope) => (scope === undefined || teaching(scope) ? [...tools.filter(({ name }) => scope === undefined || fits(name, courseOf(scope))), ...(book && (scope === undefined || brought(scope)) ? [book] : [])] : []);
    return { getAll, get: (name, scope) => getAll(scope).find((tool) => tool.name === name) };
}
//# sourceMappingURL=tools.js.map