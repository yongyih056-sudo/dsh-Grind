/** 指令和存储记录的 zod 定义。只给宿主端用，客户端只能 import type，免得把 zod 打进浏览器包。 */
import { modelOf } from './physics/registry.js'
import { z } from 'zod'
import { PART_ID } from '../book/article.js'
import { BOOK_ID, MAX_PAGES } from '../book/types.js'
import { PICK } from './types.js'
import { FRAME, LOOKS, MOST_PARTS, SIDES, TONES } from './scene.js'
import { THINGS } from './things.js'
import { KEEP_ROUNDS, TELL_LENGTH, TELL_LINES } from './retell.js'
import { LESSON_KINDS, WANT_MAX } from './types.js'
import type { Action, Circled, Lecture, LessonCard, LessonSheet, Retell, Segment, Step, Telling, ToldLine } from './types.js'

export const SAFE_KEY = /^[A-Za-z0-9_-]{1,128}$/
const Id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/, 'must start with a letter; letters, digits, - and _ only, up to 32')
// 一行数据还要带上算法选项和目标键。讲稿与圈选回报共用上限，具体键仍由每个模型逐个核验。
export const LAB_INPUTS = 12
const Experiment = {
  focus: Id.optional(),
  params: z.array(z.strictObject({ key: Id, value: z.number() })).min(1).max(LAB_INPUTS).optional(),
  at: z.union([z.number().nonnegative(), Id]).optional(),
}
const Label = z.string().trim().min(1).max(40)
/** 一节课的第几个知识点，和它是哪一节。 */
const PointNo = z.number().int().min(1).max(8)
const LessonRef = z.string().regex(/^l\d+$/, 'must be a lesson id such as "l2"')
const Value = z.string().trim().max(24)
/** 轴的名字和单位。 */
const AxisName = z.string().trim().min(1).max(30)
const Coord = z.number().min(-100).max(100)
const vectorFields = {
  name: Id, x: Coord.optional(), y: Coord.optional(),
  combo: z.array(z.strictObject({ of: Id, by: z.number().min(-20).max(20) })).min(1).max(3).optional(),
  from: Id.optional(), as: z.enum(['arrow', 'point']).optional(), label: Label.optional(),
}
/** 请学习者先猜的一句话，会念出来。 */
const Invite = z.string().trim().min(1).max(90)
const Show = z.array(z.enum(['angle', 'pairs', 'charge'])).max(3)
const Wire = z.enum(['series', 'parallel'])
const Volts = z.number().min(1).max(24)
/** 拧下来的灯，从 1 数起。 */
const Out = z.array(z.number().int().min(1).max(3)).max(3)
const Stuff = z.enum(['air', 'water', 'ice', 'glass', 'diamond'])
const Angle = z.number().min(0).max(85)
const Cell = z.string().trim().max(60)
/** 关键词、它的英文、严格的定义、公式。 */
const Term = z.string().trim().min(1).max(40)
const English = z.string().trim().min(1).max(80)
const Definition = z.string().trim().min(1).max(300)
const Formula = z.string().trim().min(1).max(200)
const Side = z.strictObject({ title: Label, points: z.array(z.string().trim().min(1).max(80)).min(1).max(5) })
/** 从纸上剪下来的几块，占这一页的几成。 */
const Cuts = z.array(z.object({ page: z.number().int().min(1).max(MAX_PAGES), x: z.number(), y: z.number(), w: z.number(), h: z.number(), low: z.number().optional() })).max(12)
/** 行号、列号，从 1 数起。 */
const Nth = z.number().int().min(1).max(12)

/** 主图上的坐标：画布宽 100、高 70。线可以从外面伸进来一点。 */
const Across = z.number().min(-10).max(FRAME.w + 10)
const Down = z.number().min(-10).max(FRAME.h + 10)
const PartSchema = z.strictObject({
  id: Id, is: z.enum(['thing', 'box', 'block', 'shape', 'line', 'text', 'word']),
  x: Across.optional(), y: Down.optional(), text: z.string().trim().min(1).max(40).optional(), note: z.string().trim().min(1).max(60).optional(),
  look: z.enum(LOOKS).optional(), tone: z.enum(TONES).optional(), thing: z.enum(THINGS).optional(),
  hands: z.number().int().min(1).max(6).optional(), turn: z.number().min(-360).max(360).optional(), on: Id.optional(), hand: z.number().int().min(1).max(6).optional(),
  r: z.number().min(1).max(60).optional(), sides: z.number().int().min(3).max(12).optional(),
  from: Id.optional(), to: Id.optional(), x2: Across.optional(), y2: Down.optional(), arrow: z.boolean().optional(), thick: z.boolean().optional(),
  around: z.number().int().min(2).max(12).optional(), about: Id.optional(), by: Id.optional(), side: z.enum(SIDES).optional(),
})
const ChangeSchema = z.strictObject({ id: Id, x: Across.optional(), y: Down.optional(), text: z.string().trim().min(1).max(40).optional(), note: z.string().trim().min(1).max(60).optional(), look: z.enum(LOOKS).optional(), tone: z.enum(TONES).optional(), r: z.number().min(1).max(60).optional() })

/** 占整页的百分之几。 */
const Part = z.number().min(0).max(100)
export const ActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('write'), id: Id, text: z.string().min(1).max(700), style: z.enum(['key', 'example', 'careful']).optional() }),
  z.strictObject({ type: z.literal('derive'), id: Id, lines: z.array(z.strictObject({ tex: z.string().trim().min(1).max(300), why: z.string().trim().max(60).optional() })).min(2).max(7) }),
  z.strictObject({ type: z.literal('mark'), target: Id, snippet: z.string().min(1).max(120), style: z.enum(['circle', 'highlight', 'underline']), note: z.string().trim().min(1).max(40).optional(), area: z.strictObject({ x: Part, y: Part, w: Part, h: Part }).optional() }),
  z.strictObject({ type: z.literal('cross'), target: Id, snippet: z.string().min(1).max(120).optional() }),
  z.strictObject({
    type: z.literal('diagram'), id: Id,
    nodes: z.array(z.strictObject({ id: Id, label: Label, row: z.number().int().min(0).max(5), col: z.number().int().min(0).max(5), value: Value.optional() })).min(2).max(12),
    edges: z.array(z.strictObject({ from: Id, to: Id, label: z.string().trim().max(24).optional() })).max(16),
  }),
  z.strictObject({ type: z.literal('send'), target: Id, from: Id, to: Id, label: z.string().trim().min(1).max(24) }),
  z.strictObject({ type: z.literal('set'), target: Id, node: Id, value: Value }),
  z.strictObject({ type: z.literal('plot'), id: Id, fn: z.string().min(1).max(120), xMin: z.number(), xMax: z.number(), label: Label.optional(), xLabel: AxisName.optional(), yLabel: AxisName.optional(), guess: Invite.optional() }),
  z.strictObject({ type: z.literal('point'), target: Id, x: z.number(), y: z.number().optional(), name: Id.optional(), label: Label.optional(), tangent: z.boolean().optional() }),
  z.strictObject({ type: z.literal('curve'), target: Id, fn: z.string().min(1).max(120), label: Label.optional() }),
  z.strictObject({ type: z.literal('area'), target: Id, from: z.number(), to: z.number(), label: Label.optional() }),
  z.strictObject({ type: z.literal('plane'), id: Id, vectors: z.array(z.strictObject(vectorFields)).max(6), square: z.boolean().optional(), label: Label.optional() }),
  z.strictObject({ type: z.literal('vector'), target: Id, ...vectorFields }),
  z.strictObject({ type: z.literal('transform'), target: Id, matrix: z.array(z.number().min(-10).max(10)).length(4), label: Label.optional() }),
  z.strictObject({ type: z.literal('table'), id: Id, rows: z.array(z.array(Cell).min(1).max(8)).min(1).max(9), style: z.enum(['table', 'matrix', 'augmented']).optional(), label: Label.optional() }),
  z.strictObject({ type: z.literal('light'), target: Id, row: Nth.optional(), col: Nth.optional() }),
  z.strictObject({ type: z.literal('fill'), target: Id, row: Nth, col: Nth.optional(), values: z.array(Cell).min(1).max(8) }),
  z.strictObject({ type: z.literal('bars'), id: Id, items: z.array(z.strictObject({ label: Label, value: z.number() })).min(2).max(8), unit: z.string().trim().max(12).optional(), label: Label.optional(), guess: Invite.optional() }),
  z.strictObject({ type: z.literal('timeline'), id: Id, events: z.array(z.strictObject({ when: z.string().trim().min(1).max(20), what: z.string().trim().min(1).max(80) })).min(2).max(8) }),
  z.strictObject({ type: z.literal('term'), id: Id, word: Term, en: English.optional(), def: Definition, tex: Formula.optional() }),
  z.strictObject({ type: z.literal('brace'), id: Id, title: Label, items: z.array(z.strictObject({ label: Label, note: z.string().trim().min(1).max(80).optional() })).min(2).max(6) }),
  z.strictObject({ type: z.literal('versus'), id: Id, left: Side, right: Side }),
  z.strictObject({ type: z.literal('picture'), id: Id, pick: z.string().regex(PICK, 'must be a pick returned by whiteboard_pictures'), label: Label.optional() }),
  z.strictObject({ type: z.literal('page'), id: Id, book: z.string().regex(BOOK_ID, 'must be the id of a material in [Course State]'), page: z.number().int().min(1).max(MAX_PAGES), focus: z.string().trim().min(1).max(120).optional(), label: z.string().trim().max(60).optional() }),
  // 在哪几块、叫什么由程序填，导师写了也不算
  z.strictObject({ type: z.literal('exam'), id: Id, q: z.string().regex(/^[a-z]\d{1,3}$/, 'must be the id of a question in the past papers, such as "a12"'), book: z.string().regex(BOOK_ID).optional(), label: z.string().trim().max(60).optional(), cuts: Cuts.optional() }),
  z.strictObject({ type: z.literal('clip'), id: Id, book: z.string().regex(BOOK_ID, 'must be the id of a material in [Course State]').optional(), part: z.string().regex(PART_ID, 'must be the id of a figure, table or formula in [Course State], such as "f1", "t2" or "e3"').optional(), page: z.number().int().min(1).max(MAX_PAGES).optional(), from: z.string().trim().min(1).max(160).optional(), to: z.string().trim().min(1).max(160).optional(), label: z.string().trim().max(80).optional(), cuts: Cuts.optional() }),
  z.strictObject({ type: z.literal('molecule'), id: Id, formula: z.enum(['H2O', 'CO2', 'H2S', 'SO2', 'NO2', 'O3']), show: Show.optional(), label: Label.optional(), guess: Invite.optional() }),
  z.strictObject({ type: z.literal('circuit'), id: Id, wiring: Wire, volts: Volts, ohms: z.array(z.number().min(1).max(100)).min(1).max(3), out: Out.optional(), label: Label.optional(), guess: Invite.optional() }),
  z.strictObject({ type: z.literal('physics'), id: Id, model: Id.refine(k => !!modelOf(k), 'Choose a demonstration available for this topic'), guess: Invite.optional(), ...Experiment }),
  z.strictObject({ type: z.literal('tune'), target: Id, ...Experiment }),
  z.strictObject({ type: z.literal('ray'), id: Id, from: Stuff, to: Stuff, angle: Angle, label: Label.optional(), guess: Invite.optional() }),
  z.strictObject({ type: z.literal('adjust'), target: Id, show: Show.optional(), wiring: Wire.optional(), volts: Volts.optional(), out: Out.optional(), angle: Angle.optional(), from: Stuff.optional(), to: Stuff.optional() }),
  z.strictObject({ type: z.literal('scene'), id: Id, parts: z.array(PartSchema).min(1).max(MOST_PARTS), label: Label.optional() }),
  z.strictObject({ type: z.literal('grow'), target: Id, add: z.array(PartSchema).max(MOST_PARTS).optional(), change: z.array(ChangeSchema).max(MOST_PARTS).optional(), spread: z.number().int().min(1).max(4).optional(), clear: z.boolean().optional() }),
  z.strictObject({ type: z.literal('show'), target: Id }),
  z.strictObject({ type: z.literal('ask'), question: z.string().trim().min(1).max(300), options: z.array(z.string().trim().min(1).max(120)).min(2).max(4).optional(), replies: z.array(z.string().trim().min(1).max(400)).min(2).max(5).optional(),
    answer: z.string().trim().min(1).max(160).optional(), point: PointNo.optional(), of: LessonRef.optional() }),
]) satisfies z.ZodType<Action>

export const StepSchema = z.strictObject({ say: z.string().trim().min(1).max(400), do: ActionSchema.optional() }) satisfies z.ZodType<Step>
export const MAX_STEPS = { lesson: 9, answer: 5 } as const

const Thought = z.string().trim().min(1).max(300)
/** 备课卡。放在 `steps` 前面：先想清楚，再写这一段。 */
export const CardSchema = z.strictObject({
  kind: z.enum(LESSON_KINDS).optional(), want: Thought, stuck: Thought, because: Thought, breaks: Thought.optional(),
  words: z.array(z.strictObject({ word: Term, en: English.optional(), plain: z.string().trim().min(1).max(160), def: Definition.optional() })).max(8),
  see: z.array(z.strictObject({ what: z.string().trim().min(1).max(200), with: z.string().trim().min(1).max(40), id: Id.optional(), at: z.union([z.number().nonnegative(), Id]).optional() })).max(4).optional(),
  try: Thought, next: Thought.optional(),
}) satisfies z.ZodType<LessonCard>

/** 课后笔记。 */
export const SheetSchema = z.strictObject({
  words: z.array(z.strictObject({ word: Term, en: English.optional(), def: Definition, tex: Formula.optional() })).min(1).max(10),
  learned: z.array(z.string().trim().min(1).max(240)).min(1).max(8), careful: z.array(z.string().trim().min(1).max(240)).max(4).optional(),
}) satisfies z.ZodType<LessonSheet>

export const TeachArgsSchema = z.strictObject({
  kind: z.enum(['lesson', 'answer']),
  title: z.string().trim().min(1).max(60),
  /** 一节课的第一段带着它。 */
  card: CardSchema.optional(),
  steps: z.array(StepSchema).min(1).max(MAX_STEPS.lesson),
  /** 听到这里，没学过的人多半会想问的几句。 */
  wonder: z.array(z.string().trim().min(1).max(60)).max(3).optional(),
  last: z.boolean().optional(),
  /** 回答先给了准话，例子或者推导马上另送一份。 */
  more: z.boolean().optional(),
  replyTo: z.array(z.string().regex(/^[qs][1-9]\d*$/).max(32)).min(1).max(16).optional(),
  /** 课后笔记，跟着最后一段。 */
  notes: SheetSchema.optional(),
  replan: z.boolean().optional(),
  /** 这份回应在更正之前讲错的地方。 */
  correction: z.boolean().optional(),
  /** 这一段讲到这节课的第几个知识点，从 1 数起。 */
  covers: z.array(PointNo).max(8).optional(),
  /** 回应学习者自己写的回答时：他哪几个知识点讲错了，从 1 数起。 */
  missed: z.array(PointNo).max(8).optional(),
  /** 在一门课里时，这一段属于哪一节。 */
  lesson: LessonRef.optional(),
})
export type TeachArgs = z.infer<typeof TeachArgsSchema>

const Key = z.string().regex(SAFE_KEY)
export const LocaleSchema = z.enum(['zh', 'en'])
export const CursorSchema = z.object({ segmentId: Key, step: z.number().int().nonnegative() })

/** 问的话留这么长就够认出来了，原话在对话里。 */
export const QUESTION_MAX = 300
/** 圈住的一处。编号只有这几种写法，见 `client/lecture/circle/read.ts`。 */
const Where = z.object({ at: z.string().regex(/^[A-Za-z0-9_-]{1,128}:\d{1,2}$/), spots: z.array(z.string().regex(/^[umslxrpq][\w.,:@>-]{1,79}$/)).min(1).max(12) })
export const CircledSchema: z.ZodType<Circled> = Where.extend({
  words: z.string().trim().min(1).max(1200), within: z.string().trim().min(1).max(400).optional(), more: z.array(Where).max(7).optional(),
})

export const ToldLineSchema: z.ZodType<ToldLine> = z.object({ text: z.string().trim().min(1).max(TELL_LENGTH), circled: CircledSchema.optional(), spoken: z.boolean().optional() })
const Told = z.string().min(1).max(TELL_LENGTH)
const RetellSchema: z.ZodType<Retell> = z.object({
  no: z.number().int().positive(), lines: z.array(ToldLineSchema).min(1).max(TELL_LINES), toldAt: z.string(),
  back: z.object({
    marks: z.array(z.object({ line: z.number().int().positive(), quote: Told.optional(), heard: z.enum(['right', 'wrong', 'unclear']), note: Told.optional(), shown: CircledSchema.optional() })),
    missed: z.array(z.object({ what: Told, note: Told, shown: CircledSchema.optional() })), hard: z.array(Told), why: Told.optional(), say: z.string().min(1).max(300),
  }).optional(),
})

const HandSchema = z.object({
  id: Key, question: z.string().max(QUESTION_MAX).optional(), asked: CircledSchema.optional(),
  point: z.number().int().positive().optional(), mends: z.string().max(40).optional(),
})

const TellingSchema: z.ZodType<Telling> = z.object({
  from: z.number().int().positive(), to: z.number().int().nonnegative(), cursor: CursorSchema.optional(), finishedAt: z.string().optional(), heardTo: z.number().int().nonnegative().optional(),
  retells: z.array(RetellSchema).max(KEEP_ROUNDS).optional(), rules: z.number().int().optional(), want: z.string().max(WANT_MAX).optional(), createdAt: z.string(),
})
export const LectureSchema: z.ZodType<Lecture> = z.object({
  v: z.literal(1), sessionId: Key, topic: z.string().min(1).max(300), background: z.string().max(500).optional(),
  locale: LocaleSchema, cursor: CursorSchema.optional(), rate: z.number().positive().optional(), wokenAfter: z.number().int().optional(), requestedAt: z.string().optional(), finishedAt: z.string().optional(), heardTo: z.number().int().nonnegative().optional(), raised: z.boolean().optional(), hands: z.array(HandSchema).optional(), handCount: z.number().int().nonnegative().optional(), asked: CircledSchema.optional(), question: z.string().max(QUESTION_MAX).optional(), point: z.number().int().positive().optional(), mends: z.string().max(40).optional(),
  early: z.boolean().optional(), retells: z.array(RetellSchema).max(KEEP_ROUNDS).optional(), createdAt: z.string(),
  rules: z.number().int().optional(), renewed: z.number().int().optional(), kept: z.number().int().optional(), from: z.number().int().positive().optional(), want: z.string().max(WANT_MAX).optional(), past: z.array(TellingSchema).optional(),
})
export const SegmentSchema: z.ZodType<Segment> = z.object({
  v: z.literal(1), id: Key, sessionId: Key, seq: z.number().int().positive(), kind: z.enum(['lesson', 'answer']),
  title: z.string(), steps: z.array(StepSchema).min(1), covers: z.array(z.number().int()).optional(), lost: z.array(z.number().int().nonnegative()).optional(), heard: z.boolean().optional(), last: z.boolean().optional(), dropped: z.boolean().optional(), correction: z.boolean().optional(), more: z.boolean().optional(),
  replyTo: z.array(Key).max(16).optional(), answeredHands: z.array(HandSchema).max(16).optional(), repairFor: z.string().max(40).optional(),
  anchor: z.string().max(160).optional(), circled: CircledSchema.optional(), question: z.string().max(QUESTION_MAX).optional(), wonder: z.array(z.string().max(60)).max(3).optional(), card: CardSchema.optional(), sheet: SheetSchema.optional(), owed: z.boolean().optional(), instant: z.boolean().optional(), reply: z.string().max(2000).nullable().optional(), repliedAt: z.string().optional(), missed: z.array(z.number().int()).optional(), mends: z.string().max(40).optional(), repliedAfter: z.number().int().optional(), guesses: z.record(Id, z.array(z.number()).max(60).nullable()).optional(), createdAt: z.string(),
})
