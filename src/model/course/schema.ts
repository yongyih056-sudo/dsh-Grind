/** 课程记录和导师指令的 zod 定义。只给宿主端用，客户端只能 import type。 */
import { z } from 'zod'
import { quizModels } from '../circuit/plan.js'
import { CircuitSchema } from '../circuit/schema.js'

import { Selection } from '../book/textbook.js'
import { MAX_PAPERS } from '../book/exam.js'
import type { CourseExam } from '../book/exam.js'
import { BOOK_ID, MAX_BOOKS, MAX_PAGES } from '../book/types.js'
import type { CourseBook } from '../book/types.js'
import { LocaleSchema, SAFE_KEY } from '../schema.js'
import type { Gauge } from './gauge.js'
import { SHARED_FORMAT, SHARED_VERSION } from './shared.js'
import type { FromOther, SharedCourse } from './shared.js'
import type { Course, Quiz } from './types.js'

const Key = z.string().regex(SAFE_KEY)
export const LessonId = z.string().regex(/^l\d+$/)
const PauseId = z.string().min(1).max(160)
export const DaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const CourseKindSchema = z.enum(['review', 'long', 'short'])
export const ANSWER_MAX = 300
/** 摸底题能选好几个，还能再写一句：全选（5 个，每个最多 120 字）加上自己写的也收得下。 */
export const PICKED_MAX = 1000
export const MAX_ROUNDS = 2
/** 只防离谱的，平时碰不到。一门课多长由内容定，学习者想多学随时能加。以前写给导师「6 到 20 节」，它门门都排满 20 节、四个单元。 */
export const MAX_LESSONS = 300

const Told = z.object({ question: z.string().min(1).max(200), answer: z.string().trim().min(1).max(PICKED_MAX).nullable() })
export const BasicsSchema = z.array(Told).min(1).max(6)
export const WaySchema = z.string().trim().min(1).max(ANSWER_MAX)

const Options = z.array(z.string().trim().min(1).max(120)).min(2).max(5)
  .refine((options) => new Set(options).size === options.length, 'options must all be different')
const Question = z.strictObject({ question: z.string().trim().min(1).max(200), options: Options, multi: z.boolean().optional(), newcomer: z.boolean().optional(), before: z.boolean().optional() })

const Minutes = z.number().int().min(5).max(90)
const Day = z.number().int().min(1).max(3000)
/** 第几张，从 1 数起。 */
const Sheet = z.number().int().min(1).max(MAX_PAGES)
const Pages = z.strictObject({ book: z.string().regex(BOOK_ID, 'must be the id of a material in [Course State]'), from: Sheet, to: Sheet }).refine(({ from, to }) => from <= to, 'from must not be after to')
const Span = z.tuple([Sheet, Sheet]).refine(([from, to]) => from <= to)
/** 开课时带来的：哪几份，勾了哪几张，是不是论文。 */
export const PicksSchema = z.array(z.object({ id: z.string().regex(BOOK_ID), picks: z.array(Span).min(1).max(300), article: z.literal(true).optional() })).min(1).max(MAX_BOOKS)
const BookKindSchema = z.enum(['pdf', 'word', 'slides', 'photos', 'web', 'text'])
const Cuts = z.array(z.object({ page: Sheet, x: z.number(), y: z.number(), w: z.number(), h: z.number(), low: z.number().optional() })).min(1)
const CourseBookSchema: z.ZodType<CourseBook> = z.object({
  id: z.string().regex(BOOK_ID), name: z.string(), kind: BookKindSchema, pages: Sheet, shift: z.number().int().nonnegative().optional(),
  chapters: z.array(z.object({ title: z.string(), level: z.union([z.literal(1), z.literal(2)]), from: Sheet, to: Sheet })), picks: z.array(z.tuple([Sheet, Sheet])).min(1),
  source: z.object({ url: z.string().url(), by: z.enum(['direct', 'deepseek']), from: Sheet }).optional(),
  // 这里不挑编号的写法：读存着的课时有一处不合格，整门课都会被当成坏记录收走
  article: z.object({ title: z.string().optional(), parts: z.array(z.object({ id: z.string(), kind: z.enum(['figure', 'table', 'formula']), no: z.string(), text: z.string(), cuts: Cuts })) }).optional(),
})
/** 开课时带来的往年卷子：哪几份文件。 */
export const ExamsSchema = z.array(z.string().regex(BOOK_ID)).min(1).max(MAX_BOOKS)
export const QuestionId = z.string().regex(/^[a-z]\d{1,3}$/, 'must be the id of a question, such as "a12"')
export const TopicId = z.string().regex(/^t\d{1,2}$/, 'must be the id of a topic in [Course State], such as "t2"')
const ExamSchema: z.ZodType<CourseExam> = z.object({
  files: z.array(z.object({ id: z.string().regex(BOOK_ID), name: z.string(), kind: BookKindSchema, pages: Sheet })).min(1).max(MAX_BOOKS),
  papers: z.array(z.object({
    key: z.string().regex(/^[a-z]$/), book: z.string().regex(BOOK_ID), name: z.string(), from: Sheet, to: Sheet,
    questions: z.array(z.object({
      id: QuestionId, by: z.literal('tutor').optional(), no: z.string(), at: z.tuple([Sheet, z.number().int().nonnegative()]), marks: z.number().optional(), start: z.string(),
      cuts: Cuts,
    })),
  })).max(MAX_PAPERS),
  topics: z.array(z.object({ id: TopicId, name: z.string(), questions: z.array(QuestionId), pages: Pages.optional() })).optional(),
  aside: z.array(QuestionId).optional(), picked: z.array(TopicId).optional(),
})
export const BlockId = z.string().regex(/^b\d{1,2}$/, 'must be the id of a block in [Course State], such as "b2"')
const DepthSchema = z.enum(['kept', 'rusty', 'lost'])
export const HeapSchema = z.enum(['kept', 'rusty', 'lost', 'out'])
export const PutSchema = z.enum(['in', 'later'])
const GaugeSchema: z.ZodType<Gauge> = z.object({
  blocks: z.array(z.object({
    id: BlockId, name: z.string(), question: z.string(), options: z.array(z.string()), right: z.number().int().nonnegative(), why: z.string(),
    needs: z.array(BlockId).optional(), topic: TopicId.optional(), said: z.number().int().nonnegative().nullable().optional(), moved: HeapSchema.optional(),
    marks: z.number().optional(), put: PutSchema.optional(),
  })),
  more: z.string().optional(), skippedAt: z.string().optional(), settledAt: z.string().optional(),
})
/** 放宽一点：为了超出几个字退回重写，学习者要多等一轮。 */
const POINT_MAX = 200
const lessonFields = {
  kind: z.enum(['lesson', 'test']),
  title: z.string().trim().min(1).max(80),
  en: z.string().trim().min(1).max(100).optional(),
  ask: z.string().trim().min(1).max(120).optional(),
  goal: z.string().trim().min(1).max(300),
  points: z.array(z.string().trim().min(1).max(POINT_MAX)).min(1).max(8),
  minutes: Minutes,
  day: Day,
  unit: z.string().trim().min(1).max(80).optional(),
}
/** 学习者自己加的课只写了标题，目标和要点等上课时由导师补。 */
const loose = { ...lessonFields, goal: z.string().trim().max(300), points: z.array(z.string().trim().min(1).max(POINT_MAX)).max(8) }
const Lesson = z.object({ id: LessonId, ...loose, pages: Pages.optional(), exam: z.array(TopicId).optional(), depth: DepthSchema.optional(), pace: DepthSchema.optional(), blocks: z.array(BlockId).optional() })

/** 别人发来的文件：只收认得的几栏，多出来的丢掉。里面的字会给导师看，所以限长、去掉控制字符。 */
const clean = <T extends z.ZodType>(schema: T) => z.preprocess((text) => (typeof text === 'string' ? text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ') : text), schema)
const ForeignBook = z.object({
  id: z.string().regex(BOOK_ID), name: clean(z.string().trim().min(1).max(200)), kind: BookKindSchema, pages: Sheet, shift: z.number().int().nonnegative().optional(),
  chapters: z.array(z.object({ title: clean(z.string().trim().max(200)), level: z.union([z.literal(1), z.literal(2)]), from: Sheet, to: Sheet })).max(1000),
  picks: z.array(Span).min(1).max(300), article: z.literal(true).optional(), url: z.string().url().regex(/^https?:\/\//).max(2000).optional(),
})
const ForeignLesson = z.object({
  kind: lessonFields.kind, minutes: Minutes, day: Day,
  title: clean(lessonFields.title), en: clean(lessonFields.en), ask: clean(lessonFields.ask), unit: clean(lessonFields.unit),
  goal: clean(loose.goal), points: z.array(clean(z.string().trim().min(1).max(POINT_MAX))).max(8),
  pages: z.object({ book: z.number().int().nonnegative(), from: Sheet, to: Sheet }).refine(({ from, to }) => from <= to).optional(),
})
export const SharedCourseSchema = z.object({
  format: z.literal(SHARED_FORMAT), v: z.literal(SHARED_VERSION), topic: clean(z.string().trim().min(1).max(300)), kind: CourseKindSchema, locale: LocaleSchema,
  lessons: z.array(ForeignLesson).min(1).max(MAX_LESSONS), books: z.array(ForeignBook).max(MAX_BOOKS).optional(),
}).refine(({ lessons, books = [] }) => lessons.every(({ pages }) => !pages || pages.book < books.length), 'a lesson points at a material that is not in the file')
  .refine(({ books = [] }) => new Set(books.map(({ id }) => id)).size === books.length, 'the same material is listed twice') as z.ZodType<SharedCourse>
const FromOtherSchema: z.ZodType<FromOther> = z.object({
  at: z.string(), lacks: z.array(ForeignBook.extend({ lessons: z.array(z.object({ id: LessonId, from: Sheet, to: Sheet })) })) as unknown as z.ZodType<FromOther['lacks']>,
})

const Name = z.string().trim().min(1).max(200)
export const SOURCE_TEXT_MAX = 12_000
/** 照着学的材料。那段回答的原文只随第一句话发给导师，不存进课程记录。 */
export const SourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('file'), name: Name, path: z.string().min(1).max(1000).regex(/^[^\r\n`]+$/) }),
  z.object({ kind: z.literal('chat'), name: Name, text: z.string().trim().min(1).max(SOURCE_TEXT_MAX) }),
])
export type Source = z.infer<typeof SourceSchema>

export const CourseSchema: z.ZodType<Course> = z.object({
  v: z.literal(1), sessionId: Key, kind: CourseKindSchema, topic: z.string().min(1).max(300), locale: LocaleSchema, createdAt: z.string(),
  source: z.object({ kind: z.enum(['file', 'chat']), name: z.string(), path: z.string().optional() }).optional(),
  books: z.array(CourseBookSchema).max(MAX_BOOKS).optional(), exam: ExamSchema.optional(),
  textbooks: Selection.optional(), fromOther: FromOtherSchema.optional(), gauge: GaugeSchema.optional(),
  basics: BasicsSchema.optional(), intakeSkippedAt: z.string().optional(), way: WaySchema.optional(), learn: WaySchema.optional(),
  rounds: z.array(z.object({
    id: Key, askedAt: z.string(), questions: z.array(z.object({ question: z.string(), options: z.array(z.string()), multi: z.boolean().optional(), newcomer: z.boolean().optional(), before: z.boolean().optional(), none: z.string().optional() })).min(1),
    answers: z.array(z.string().max(PICKED_MAX).nullable()).optional(), skippedFrom: z.number().int().nonnegative().optional(), answeredAt: z.string().optional(),
  })),
  plan: z.object({ rev: z.number().int().positive(), note: z.string(), lessons: z.array(Lesson), by: z.enum(['tutor', 'learner']), rules: z.number().int().optional() }).optional(),
  confirmedAt: z.string().optional(), startOn: DaySchema.optional(), lastLesson: z.number().int().nonnegative(), open: LessonId.optional(),
  checking: z.object({ lessonId: LessonId, pauses: z.array(PauseId).min(1) }).optional(),
  quizRequest: z.object({ lessonId: LessonId, after: z.number().int().nonnegative() }).optional(),
})
const LabFigureSchema = z.strictObject({
  model: z.enum(quizModels),
  params: z.array(z.strictObject({ key: z.string().trim().min(1).max(40), value: z.number().finite() })).max(16).optional(),
})

export const QuizSchema: z.ZodType<Quiz> = z.object({
  v: z.literal(1), sessionId: Key, lessonId: LessonId, no: z.number().int().positive(), createdAt: z.string(),
  questions: z.array(z.object({ question: z.string(), circuit: CircuitSchema.optional(), lab: LabFigureSchema.optional(), options: z.array(z.string()), right: z.number().int().nonnegative(), why: z.string(), point: z.number().int().positive().optional(), pause: PauseId.optional(), like: QuestionId.optional(), kept: z.boolean().optional(), older: z.object({ lesson: LessonId, point: z.number().int().positive() }).optional() })).min(1),
  answers: z.array(z.number().int().nonnegative().nullable()), times: z.array(z.string()).optional(), answeredAt: z.string().optional(),
})

/* ------------------------------------------------------- 导师的三个工具 */

export const AskArgsSchema = z.strictObject({ questions: z.array(Question).min(1).max(5) })
export const PlanArgsSchema = z.strictObject({
  note: z.string().trim().min(1).max(300),
  lessons: z.array(z.strictObject({ ...lessonFields, pages: Pages.optional(), exam: z.array(TopicId).min(1).max(8).optional(), depth: DepthSchema.optional(), blocks: z.array(BlockId).max(8).optional() })).min(1).max(MAX_LESSONS),
  /** 只加几节时才写：跟在哪一节后面，换掉哪几节还没上的。别的课原样不动。 */
  after: LessonId.optional(), instead_of: z.array(LessonId).min(1).max(40).optional(),
})
export type PlanArgs = z.infer<typeof PlanArgsSchema>
/** 复习之前看看忘了多少：一块一道题。`needs`：前面第几块想不起来，这块就做不了。 */
export const GaugeArgsSchema = z.strictObject({ blocks: z.array(z.strictObject({
  name: z.string().trim().min(1).max(60), question: z.string().trim().min(1).max(400), options: z.array(z.string().trim().min(1).max(160)).min(2).max(6),
  answer: z.string().trim().min(1).max(160), why: z.string().trim().min(1).max(300),
  needs: z.array(z.number().int().min(1).max(20)).max(8).optional(), topic: TopicId.optional(), marks: z.number().min(0).max(300).optional(),
})).min(1).max(20) })
export type GaugeArgs = z.infer<typeof GaugeArgsSchema>
export const QuizArgsSchema = z.strictObject({
  lesson: LessonId,
  questions: z.array(z.strictObject({
    question: z.string().trim().min(1).max(400), options: Options, circuit: CircuitSchema.optional(), lab: LabFigureSchema.optional(),
    answer: z.string().trim().min(1).max(120), why: z.string().trim().min(1).max(400),
    /** 考的是这一节的第几个知识点。 */
    point: z.number().int().min(1).max(8).optional(),
    /** 考的是以前哪一节的知识点时写那一节的编号。 */
    of: LessonId.optional(),
    /** 只在学习者点了「考我这几处」时用：考的是第几处，从 1 数起。 */
    place: z.number().int().min(1).max(5).optional(),
    /** 照着往年卷子上的哪一题出的。 */
    like: QuestionId.optional(),
  })).min(1).max(12),
})
export type QuizArgs = z.infer<typeof QuizArgsSchema>
/** 把往年卷子上的题按考点分开。`missed`：程序没认出来的题，指给程序看写在哪。 */
export const SortArgsSchema = z.strictObject({
  topics: z.array(z.strictObject({ name: z.string().trim().min(1).max(60), questions: z.array(QuestionId).max(200), pages: Pages.optional() })).min(1).max(24),
  aside: z.array(QuestionId).max(100).optional(),
  missed: z.array(z.strictObject({ book: z.string().regex(BOOK_ID), sheet: Sheet, starts: z.string().trim().min(2).max(60), topic: z.string().trim().min(1).max(60) })).max(60).optional(),
})
export type SortArgs = z.infer<typeof SortArgsSchema>

/* ------------------------------------------------------- 学习者改路线 */

/** 整张单子交上来：有编号的是原来的课，没编号的是新加的。 */
export const EditSchema = z.array(z.object({ id: LessonId.optional(), ...loose })).min(1).max(MAX_LESSONS)
export type LessonEdit = z.infer<typeof EditSchema>[number]
