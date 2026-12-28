/**
 * 讲课记录的存储：每个编号一堂课，每段课一条记录。写操作排队执行，不会互相覆盖。
 * 编号一般就是会话编号；一门课里的每一节各有一堂，编号是「会话编号--课号」（`model/course/types.ts` 的 `lessonKey`）。
 */
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import type { Domain, DomainFacility } from '@deepseek-ai/dsh-storage-domain'

import { LectureSchema, SegmentSchema } from '../../model/lecture/schema.js'
import { splitKey } from '../../model/course/types.js'
import { atEnd, progressOf } from '../../model/lecture/guide.js'
import { guessFits, inviteOf } from '../../model/lecture/guess.js'
import { instantAnswer } from '../../model/lecture/instant.js'
import { handsOf, pending } from '../../model/lecture/pending.js'
import { KEEP_ROUNDS } from '../../model/lecture/retell.js'
import { bestOf, halfwayOf, startedAgain, tellingsOf } from '../../model/lecture/tellings.js'
import { LESSON_RULES } from '../../model/rules.js'
import type { Circled, Cursor, Guess, HeardBack, Lecture, LectureView, Locale, RaisedHand, Retell, Segment, Step, ToldLine } from '../../model/lecture/types.js'

export const DOMAIN_NAME = 'wblecture'
const domainDef = defineDomain({
  name: DOMAIN_NAME,
  version: 1,
  layout: 'per-record',
  invalidRecords: 'backup-and-skip',
  tables: {
    lectures: domainTable<string, Lecture>(LectureSchema),
    segments: domainTable<string, Segment>(SegmentSchema),
  },
})
type LectureDomain = Domain<typeof domainDef>

import { carryRows } from '../carry.js'
import type { Carried } from '../carry.js'

export class LectureError extends Error {
  constructor(readonly code: 'not-found' | 'conflict' | 'invalid-input', message: string) { super(message) }
}
const segmentKey = (sessionId: string, id: string): string => `${sessionId}--${id}`

/** 回头重听不会使听完的段落变回待备课。旧课可能只记了结课时间。 */
export const discardable = (view: LectureView): readonly Segment[] =>
  view.lecture.finishedAt !== undefined ? [] : progressOf(view).ahead.filter(({ seq }) => seq > (view.lecture.heardTo ?? 0))

function projectHands(hands: RaisedHand[], repair?: string): Partial<Lecture> {
  const last = hands.at(-1)
  return { hands: last ? hands : undefined, raised: last ? true : undefined, asked: last?.asked, question: last?.question, point: last?.point, mends: last?.mends ?? repair }
}

/** 在同一个写队列里校验目标。旧回答即使来迟了，也不能顶替刚问的另一题。 */
function resolveAnswer(before: LectureView, input: Pick<Segment, 'kind' | 'replyTo' | 'missed'>) {
  const { hands, written, ids } = pending(before)
  const answer = input.kind === 'answer'
  const replyTo = answer ? input.replyTo ?? (ids.length <= 1 ? ids : undefined) : []
  if (!replyTo || (answer && ids.length && !replyTo.length) || replyTo.some(id => !ids.includes(id)) || new Set(replyTo).size !== replyTo.length) {
    throw new LectureError('conflict', `rejected: set replyTo to the pending IDs this answer actually addresses. Pending: ${JSON.stringify(ids)}. Nothing was cleared.`)
  }
  const targets = new Set(replyTo)
  const answered = hands.filter(h => targets.has(h.id))
  const replies = written.filter(s => targets.has(s.id))
  const fixes = new Set([...answered.map(h => h.mends), ...replies.map(s => s.repairFor ?? (!before.lecture.raised ? before.lecture.mends : undefined))].filter(Boolean))
  if (fixes.size > 1 || (replies.length > 1 && input.missed?.length)) {
    throw new LectureError('conflict', 'rejected: attach each correction to one specific replyTo so the learner’s mistakes are recorded on the right question.')
  }
  const remaining = hands.filter(h => !targets.has(h.id))
  const otherRepair = written.find(s => !targets.has(s.id) && s.repairFor)?.repairFor
  return { replyTo, answered, remaining, otherRepair, owed: replies[0], mends: [...fixes][0] }
}

export class LectureStore {
  #queue: Promise<unknown> = Promise.resolve()
  constructor(private readonly domain: LectureDomain) {}

  close(): Promise<void> { return this.domain.close() }

  #write<T>(task: () => Promise<T>): Promise<T> {
    const run = this.#queue.then(task, task)
    this.#queue = run.catch(() => undefined)
    return run
  }

  has(sessionId: string): boolean { return this.domain.table('lectures').get(sessionId) !== undefined }

  /** 单独的一堂课，不含一门课里的各节。 */
  sessionIds(): string[] { return [...this.domain.table('lectures').entries()].map(([id]) => id).filter((id) => splitKey(id).lessonId === undefined) }

  /** 这个对话里的白板课都真的删掉，一门课里的每一节也算。 */
  erase(sessionId: string): Promise<void> {
    const own = (key: string): boolean => splitKey(key).sessionId === sessionId
    return this.#write(async () => {
      const { segments, lectures } = { segments: this.domain.table('segments'), lectures: this.domain.table('lectures') }
      await segments.deleteMany([...segments.entries()].flatMap(([key, segment]) => (own(segment.sessionId) ? [key] : [])))
      await lectures.deleteMany([...lectures.entries()].flatMap(([key]) => (own(key) ? [key] : [])))
    })
  }

  /** 这个对话里的白板课，连同一门课里的每一节，照抄到另一个对话名下。 */
  carry(from: string, to: string): Promise<Carried> {
    return this.#write(async () => ({ lectures: await carryRows(this.domain.table('lectures'), from, to), segments: await carryRows(this.domain.table('segments'), from, to) }))
  }

  #all(sessionId: string): LectureView | undefined {
    const lecture = this.domain.table('lectures').get(sessionId)
    if (!lecture) return undefined
    const segments: Segment[] = []
    for (const [, segment] of this.domain.table('segments').entries()) if (segment.sessionId === sessionId) segments.push(segment)
    return { lecture, segments: segments.sort((a, b) => a.seq - b.seq) }
  }
  /** 已经用到的最后一个段号。以前几遍的、换掉不用的都算，新的一段不会盖住旧的。 */
  #last(sessionId: string): number { return this.#all(sessionId)?.segments.at(-1)?.seq ?? 0 }

  /** 讲过的每一遍，最后一个是现在这一遍。 */
  tellings(sessionId: string): LectureView[] { const all = this.#all(sessionId); return all ? tellingsOf(all) : [] }
  /** 一次扫描取多门课的讲课记录（一门课的各节），不逐节重扫整张 segments 表。 */
  tellingsMany(sessionIds: readonly string[]): Map<string, LectureView[]> {
    const ids = new Set(sessionIds)
    const lectures = this.domain.table('lectures')
    const records = new Map<string, Lecture>()
    for (const id of ids) { const lecture = lectures.get(id); if (lecture) records.set(id, lecture) }
    const grouped = new Map<string, Segment[]>()
    for (const id of records.keys()) grouped.set(id, [])
    if (grouped.size > 0) {
      for (const [, segment] of this.domain.table('segments').entries()) grouped.get(segment.sessionId)?.push(segment)
    }
    const out = new Map<string, LectureView[]>()
    for (const [id, lecture] of records) out.set(id, tellingsOf({ lecture, segments: grouped.get(id)!.sort((a, b) => a.seq - b.seq) }))
    return out
  }
  /** 现在这一遍；写了 `no` 就是第几遍。 */
  view(sessionId: string, no?: number): LectureView | undefined { return this.tellings(sessionId).at(no === undefined ? -1 : no - 1) }
  /** 听完了的最近一遍。 */
  best(sessionId: string): LectureView | undefined { return bestOf(this.tellings(sessionId)) }

  need(sessionId: string): LectureView {
    const view = this.view(sessionId)
    if (!view) throw new LectureError('not-found', 'this conversation has no lecture')
    return view
  }

  /** `early`：学习者还没打开这一节，先请导师备第一段。 */
  start(input: { sessionId: string; topic: string; background?: string | undefined; locale: Locale; early?: boolean }): Promise<LectureView> {
    return this.#write(async () => {
      if (this.has(input.sessionId)) throw new LectureError('conflict', 'this conversation already has a lecture')
      const lecture: Lecture = {
        v: 1, sessionId: input.sessionId, topic: input.topic, locale: input.locale, rules: LESSON_RULES, createdAt: new Date().toISOString(),
        ...(input.background ? { background: input.background } : {}), ...(input.early ? { early: true } : {}),
      }
      await this.domain.table('lectures').put(input.sessionId, lecture)
      return this.need(input.sessionId)
    })
  }

  /** 学习者打开了提前备的那一节：从现在起算开课。 */
  opened(sessionId: string, topic: string): Promise<LectureView> { return this.#patchLecture(sessionId, { early: undefined, topic, requestedAt: undefined, createdAt: new Date().toISOString() }) }

  /** 从头重讲。以前那一遍留着，随时能回看。返回改之前的记录，没叫到导师时放得回去。 */
  again(sessionId: string, want?: string): Promise<Lecture> {
    return this.#replace(sessionId, (lecture) => startedAgain(lecture, this.#last(sessionId), LESSON_RULES, want))
  }
  /** 提前备的开头还没人听过，讲课的规则已经改了：旧的不用了，请导师重写。 */
  renew(sessionId: string): Promise<Lecture> {
    return this.#replace(sessionId, (lecture) => ({ ...lecture, from: this.#last(sessionId) + 1, requestedAt: new Date().toISOString(), rules: LESSON_RULES }))
  }
  #replace(sessionId: string, change: (lecture: Lecture) => Lecture): Promise<Lecture> {
    return this.#write(async () => {
      const { lecture } = this.need(sessionId)
      await this.domain.table('lectures').put(sessionId, change(lecture))
      return lecture
    })
  }
  /** 上到一半，讲课的规则改过了：听过的留着，后面备好还没听的不用了。返回改之前的记录和不用的那几段，没叫到导师时放得回去。 */
  renewRest(sessionId: string): Promise<{ lecture: Lecture; unheard: readonly Segment[]; part: number }> {
    return this.#write(async () => {
      const view = this.need(sessionId)
      const half = halfwayOf(view)
      if (!half || half.upto.last) throw new LectureError('conflict', 'there is nothing left of this lesson to write again')
      for (const old of half.ahead) await this.domain.table('segments').put(segmentKey(sessionId, old.id), { ...old, dropped: true })
      await this.domain.table('lectures').put(sessionId, { ...view.lecture, rules: LESSON_RULES, renewed: half.upto.seq, wokenAfter: half.upto.seq, kept: undefined })
      return { lecture: view.lecture, unheard: half.ahead, part: half.part }
    })
  }
  /** 上到一半，学习者说照旧接着上：这一版不再问。 */
  keepOld(sessionId: string): Promise<LectureView> { return this.#patchLecture(sessionId, { kept: LESSON_RULES }) }
  /** 没叫到导师：记录放回原来的样子。 */
  restore(lecture: Lecture, unheard: readonly Segment[] = []): Promise<void> {
    return this.#write(async () => {
      for (const old of unheard) await this.domain.table('segments').put(segmentKey(lecture.sessionId, old.id), old)
      await this.domain.table('lectures').put(lecture.sessionId, lecture)
    })
  }

  addSegment(sessionId: string, input: Pick<Segment, 'kind' | 'title' | 'replyTo' | 'covers' | 'lost' | 'missed' | 'correction' | 'more' | 'wonder' | 'card' | 'sheet'> & { forLecture?: string; steps: Step[]; last: boolean; replan: ReadonlySet<string> | undefined }): Promise<{ segment: Segment; view: LectureView; discarded: string[] }> {
    return this.#write(async () => {
      const before = this.need(sessionId)
      if (input.forLecture !== undefined && before.lecture.createdAt !== input.forLecture) {
        throw new LectureError('conflict', 'rejected: the lecture changed before the segment was saved. Check the active lecture and pending requests.')
      }
      const table = this.domain.table('segments')
      // 工具按当时待作废的段落检查了板书编号。等图时可能已开讲，写入前在队列内复核。
      const expected = input.replan
      const discarded = expected ? discardable(before) : []
      if (expected && (expected.size !== discarded.length || discarded.some(({ id }) => !expected.has(id)))) {
        throw new LectureError('conflict', 'rejected: the pending parts changed while preparing this part. Nothing was replaced. Check the current board and replan only what has not been taught.')
      }
      const { replyTo, answered, remaining, otherRepair, owed, mends } = resolveAnswer(before, input)
      if (discarded.some(s => replyTo.includes(s.id))) throw new LectureError('conflict', 'rejected: cannot discard the question being answered')
      const dropped: Segment[] = []
      let saved: Segment | undefined
      try {
        for (const old of discarded) { await table.put(segmentKey(sessionId, old.id), { ...old, dropped: true }); dropped.push(old) }
        const seq = this.#last(sessionId) + 1
        const { asked, question } = answered[0] ?? {}
        if (owed && input.missed?.length) await table.put(segmentKey(sessionId, owed.id), { ...owed, missed: [...new Set(input.missed)] })
        const covers = [...new Set([...(input.covers ?? []), ...answered.flatMap(h => h.point ? [h.point] : [])])]
        const segment: Segment = {
          v: 1, id: `s${seq}`, sessionId, seq, kind: input.kind, title: input.title, steps: input.steps, createdAt: new Date().toISOString(),
          ...(covers.length ? { covers } : {}), ...(input.lost?.length ? { lost: input.lost } : {}),
          ...(input.correction && input.kind === 'answer' ? { correction: true } : {}), ...(input.more && input.kind === 'answer' ? { more: true } : {}),
          ...(input.last && input.kind === 'lesson' ? { last: true } : {}),
          ...(input.kind === 'lesson' && input.wonder?.length ? { wonder: [...new Set(input.wonder)] } : {}), ...(input.kind === 'lesson' && input.card ? { card: input.card } : {}),
          ...(input.last && input.kind === 'lesson' && input.sheet ? { sheet: input.sheet } : {}),
          ...(input.kind === 'answer' ? { replyTo } : {}), ...(answered.length > 1 ? { answeredHands: answered } : {}),
          ...(asked ? { circled: asked } : {}), ...(question ? { question } : {}), ...(mends ? { mends } : {}),
        }
        await table.put(segmentKey(sessionId, segment.id), segment)
        saved = segment
        if (answered.length || owed?.repairFor || mends) {
          await this.domain.table('lectures').put(sessionId, { ...before.lecture, ...projectHands(remaining, otherRepair) })
        }
        return { segment, view: this.need(sessionId), discarded: discarded.map(({ id }) => id) }
      } catch (error) {
        // 写到一半失败：把新段删掉、旧段恢复，别让板书缺一块。
        if (saved) await table.delete(segmentKey(sessionId, saved.id)).catch(() => undefined)
        for (const old of dropped) await table.put(segmentKey(sessionId, old.id), old).catch(() => undefined)
        throw error
      }
    })
  }

  #patchLecture(sessionId: string, patch: Partial<Lecture>): Promise<LectureView> {
    return this.#write(async () => {
      const { lecture } = this.need(sessionId)
      await this.domain.table('lectures').put(sessionId, { ...lecture, ...patch })
      return this.need(sessionId)
    })
  }

  #patchSegment(sessionId: string, id: string, patch: (segment: Segment) => Partial<Segment>): Promise<LectureView> {
    return this.#write(async () => {
      const segment = this.need(sessionId).segments.find((s) => s.id === id)
      if (!segment) throw new LectureError('not-found', `no part "${id}"`)
      await this.domain.table('segments').put(segmentKey(sessionId, id), { ...segment, ...patch(segment) })
      return this.need(sessionId)
    })
  }

  setCursor(sessionId: string, cursor: Cursor, rate = 1): Promise<LectureView> {
    return this.#write(async () => {
      const { lecture, segments } = this.need(sessionId)
      const segment = segments.find((s) => s.id === cursor.segmentId)
      if (!segment || cursor.step >= segment.steps.length) throw new LectureError('not-found', 'no such step')
      if (segment.dropped) throw new LectureError('conflict', 'this part has been replaced')
      const end = cursor.step === segment.steps.length - 1
      const heardTo = Math.max(lecture.heardTo ?? 0, segment.kind !== 'lesson' ? 0 : end ? segment.seq : segment.seq - 1)
      // 续答可以只带前一段的编号。每段各记自己的播放末步，不能靠当前游标推测以前听到哪儿。
      if (segment.kind === 'answer' && !segment.instant && !segment.heard && end) {
        await this.domain.table('segments').put(segmentKey(sessionId, segment.id), { ...segment, heard: true })
      }
      const next = { ...lecture, cursor, heardTo, rate: rate === 1 ? undefined : rate }
      if (next.finishedAt === undefined && atEnd({ lecture: next, segments })) next.finishedAt = new Date().toISOString()
      await this.domain.table('lectures').put(sessionId, next)
      return this.need(sessionId)
    })
  }

  markWoken(sessionId: string, seq: number): Promise<LectureView> { return this.#patchLecture(sessionId, { wokenAfter: seq }) }

  /** 问题分别排队，圈、原话和补讲目标跟着这一次举手。 */
  setAsked(sessionId: string, asked: Circled | undefined, question?: string, point?: number, mends?: string): Promise<LectureView> {
    return this.#write(async () => {
      const { lecture } = this.need(sessionId)
      const hands = handsOf(lecture)
      const handCount = (lecture.handCount ?? hands.length) + 1
      const next = [...hands, { id: `q${handCount}`, asked, question, point, mends }]
      await this.domain.table('lectures').put(sessionId, { ...lecture, handCount, ...projectHands(next) })
      return this.need(sessionId)
    })
  }

  /** 学习者自己讲了一遍。上一遍导师还没听完，就当是重讲，换成这一遍。 */
  tell(sessionId: string, lines: ToldLine[]): Promise<LectureView> {
    return this.#patchRetells(sessionId, (retells, before) => {
      const last = retells.at(-1)
      const next: Retell = { no: last ? last.no + (last.back ? 1 : 0) : before + 1, lines, toldAt: new Date().toISOString() }
      return [...(last && !last.back ? retells.slice(0, -1) : retells), next].slice(-KEEP_ROUNDS)
    })
  }
  /** 导师听完了，把标注记到那一遍上。 */
  heed(sessionId: string, no: number, back: HeardBack): Promise<LectureView> {
    return this.#patchRetells(sessionId, (retells) => {
      if (!retells.some((one) => one.no === no && !one.back)) throw new LectureError('conflict', 'the learner is not explaining anything right now')
      return retells.map((one) => (one.no === no ? { ...one, back } : one))
    })
  }
  /** `before`：这节课重讲以前，已经自己讲过几遍。编号接着往下编。 */
  #patchRetells(sessionId: string, change: (retells: Retell[], before: number) => Retell[]): Promise<LectureView> {
    return this.#write(async () => {
      const { lecture } = this.need(sessionId)
      const before = Math.max(0, ...(lecture.past ?? []).flatMap(({ retells = [] }) => retells.map(({ no }) => no)))
      await this.domain.table('lectures').put(sessionId, { ...lecture, retells: change(lecture.retells ?? [], before) })
      return this.need(sessionId)
    })
  }

  /** 回答接在哪一步后面，由先看到它的界面定，之后不再改。 */
  setAnchor(sessionId: string, id: string, anchor: string): Promise<LectureView> {
    return this.#patchSegment(sessionId, id, (segment) => {
      if (segment.kind !== 'answer') throw new LectureError('invalid-input', 'only answers have an anchor')
      const host = this.need(sessionId).segments.find((s) => anchor.startsWith(`${s.id}:`))
      // 只能接在更早的段落后面，不会绕成圈
      if (!host || host.seq >= segment.seq) throw new LectureError('invalid-input', 'the anchor must be an earlier step')
      return segment.anchor === undefined ? { anchor } : {}
    })
  }

  /** 先猜的那一笔，或者选了直接听。记过一次就不再改。 */
  setGuess(sessionId: string, id: string, target: string, guess: Guess): Promise<LectureView> {
    return this.#patchSegment(sessionId, id, ({ steps, guesses = {} }) => {
      const action = steps.find(({ do: one }) => one && 'id' in one && one.id === target)?.do
      if (inviteOf(action) === undefined || (guess !== null && !guessFits(action, guess))) throw new LectureError('invalid-input', 'nothing to guess there')
      return target in guesses ? {} : { guesses: { ...guesses, [target]: guess && [...guess] } }
    })
  }

  /**
   * 记下回答。导师备好了回应的，同时接上；`owed`：还得请导师现回。
   * `mends`：在同一个知识点上又错了一次，备好的那句不够，这一回请导师专门补（`l3:2`）。
   */
  setReply(sessionId: string, id: string, reply: string | null, mends?: string): Promise<{ view: LectureView; owed: boolean }> {
    return this.#write(async () => {
      const { lecture, segments } = this.need(sessionId)
      const segment = segments.find((one) => one.id === id)
      if (!segment) throw new LectureError('not-found', `no part "${id}"`)
      if (segment.dropped) throw new LectureError('conflict', 'this question was replaced')
      if (segment.steps.at(-1)?.do?.type !== 'ask') throw new LectureError('invalid-input', 'this part has no question')
      if (segment.reply !== undefined) {
        if (segment.reply !== reply || segment.repairFor !== mends) throw new LectureError('conflict', 'this question is already answered')
        // 上一次可能只写了一半：把缺的补上；已经写完整的就是重复作答。
        const instant = mends === undefined ? instantAnswer(segment, reply, (segment.repliedAfter ?? Math.max(...segments.map(({ seq }) => seq))) + 1, lecture.locale) : undefined
        const instantDone = instant === undefined || segments.some((one) => one.id === instant.id)
        const mendsDone = mends === undefined || lecture.raised || lecture.mends === mends
        if (instantDone && mendsDone) throw new LectureError('conflict', 'this question is already answered')
        if (!instantDone && instant) await this.domain.table('segments').put(segmentKey(sessionId, instant.id), instant)
        if (!mendsDone && mends !== undefined) await this.domain.table('lectures').put(sessionId, { ...lecture, mends })
        return { view: this.need(sessionId), owed: segment.owed === true }
      }
      const repliedAfter = Math.max(...segments.map(({ seq }) => seq))
      const instant = mends === undefined ? instantAnswer(segment, reply, repliedAfter + 1, lecture.locale) : undefined
      const owed = reply !== null && !instant
      const table = this.domain.table('segments')
      await table.put(segmentKey(sessionId, id), { ...segment, reply, repliedAt: new Date().toISOString(), repliedAfter, ...(owed ? { owed, repairFor: mends } : {}) })
      if (instant) await table.put(segmentKey(sessionId, instant.id), instant)
      if (mends !== undefined && !lecture.raised) await this.domain.table('lectures').put(sessionId, { ...lecture, mends })
      return { view: this.need(sessionId), owed }
    })
  }

  /** 叫不到导师来专门补：还是说备好的那一句，不让学习者干等。没备的就没办法。 */
  sayPrepared(sessionId: string, id: string): Promise<LectureView> {
    return this.#write(async () => {
      const { lecture, segments } = this.need(sessionId)
      const segment = segments.find((one) => one.id === id)
      const instant = segment?.reply === undefined ? undefined : instantAnswer(segment, segment.reply, this.#last(sessionId) + 1, lecture.locale)
      if (!segment || !instant) return this.need(sessionId)
      await this.domain.table('segments').put(segmentKey(sessionId, id), { ...segment, owed: undefined, repairFor: undefined })
      await this.domain.table('segments').put(segmentKey(sessionId, instant.id), instant)
      if (!lecture.raised) await this.domain.table('lectures').put(sessionId, { ...lecture, mends: pending(this.need(sessionId)).written.find(s => s.repairFor)?.repairFor })
      return this.need(sessionId)
    })
  }
}

export async function openLectureStore(facility: DomainFacility): Promise<LectureStore> {
  return new LectureStore(await facility.open(domainDef))
}
