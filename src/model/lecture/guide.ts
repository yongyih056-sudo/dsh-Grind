/** 由讲课进度推出「导师下一步该做什么」和给模型看的状态摘要。只在这里算，别处不重复判断。 */
import { modelFor } from './physics/choose.js'
import { experimentFacts, modelOf, tuned } from './physics/registry.js'
import { inviteOf, verdictText } from './guess.js'
import type { GuessAction } from './guess.js'
import { judged, rightOf } from './ask.js'
import { adjusted, factsOf, isLive } from './live.js'
import type { LiveAction } from './live.js'
import { num, startOf, step } from './plane.js'
import type { PlaneState } from './plane.js'
import { countHeard, gapsOf, lastHeard, openRetell } from './retell.js'
import { orderBeats } from './order.js'
import { stepKey } from './types.js'
import { pendingLine, pendingParts } from './pending.js'
import { unshown } from './seen.js'
import { cardOf, unsaid } from './talk.js'
import { aloudOf } from './said.js'
import { actionMs, speechMs } from './timing.js'
import type { AskAction, PhysicsAction, Circled, ClipAction, LectureView, Segment, Step } from './types.js'

export interface Progress {
  /** 正在讲的那段课，还没开讲就没有。 */
  readonly current: Segment | undefined
  /** 备好了、还没讲的课。 */
  readonly ahead: readonly Segment[]
  /** 学习者用自己的话答了题、导师还没回应的那段课。选了选项的，程序已经用备好的话回了。 */
  readonly owed: Segment | undefined
  readonly complete: boolean
}

export function progressOf({ lecture, segments }: LectureView): Progress {
  const byId = new Map(segments.map((segment) => [segment.id, segment]))
  let current = lecture.cursor && byId.get(lecture.cursor.segmentId)
  // 正在讲的是插话的回答时，顺着它接的位置找回原来那段课
  for (let hop = 0; current?.kind === 'answer' && hop <= segments.length; hop += 1) {
    current = current.anchor === undefined ? undefined : byId.get(current.anchor.split(':')[0] ?? '')
  }
  const lessons = segments.filter((segment) => segment.kind === 'lesson' && !segment.dropped).sort((a, b) => a.seq - b.seq)
  return {
    current,
    ahead: lessons.filter((segment) => segment.seq > (current?.seq ?? 0)),
    owed: pendingParts(segments).written[0],
    complete: lessons.some((segment) => segment.last),
  }
}

/** 最后一段末尾请他用自己的话答，他还没答，也没跳过。选选项的不算：对错程序当场就判了。 */
export function lastWordOpen({ segments }: LectureView): boolean {
  const last = segments.find(({ kind, dropped, last }) => kind === 'lesson' && !dropped && last)
  const ask = last?.steps.at(-1)?.do
  return ask?.type === 'ask' && !ask.options && last!.reply === undefined
}

export interface LectureSummary {
  /** 讲到第几段、那一段的标题。还没开始听就没有。 */
  readonly at?: { readonly part: number; readonly title: string }
  /** 至少备好了一段课。 */
  readonly ready: boolean
  /** 听完过一遍。 */
  readonly finished: boolean
}
/** 学习者讲到哪了，只摆事实。主页和课程路线都用它。 */
export function summarizeLecture(view: LectureView): LectureSummary {
  const lessons = view.segments.filter(({ kind, dropped }) => kind === 'lesson' && !dropped)
  const { current } = progressOf(view)
  return {
    ready: lessons.length > 0,
    ...(current === undefined ? {} : { at: { part: lessons.filter(({ seq }) => seq <= current.seq).length, title: current.title } }),
    finished: view.lecture.finishedAt !== undefined || atEnd(view),
  }
}
/** 正停在最后一段的最后一步。 */
export function atEnd({ lecture: { cursor }, segments }: LectureView): boolean {
  const last = segments.find(({ kind, dropped, last }) => kind === 'lesson' && !dropped && last)
  return last !== undefined && cursor?.segmentId === last.id && cursor.step === last.steps.length - 1
}

/** 学习者讲完一遍，等着导师听。没有就是 undefined。 */
export const listenHint = ({ lecture }: LectureView): string | undefined =>
  (openRetell(lecture) ? 'The learner has just explained this lesson to you in their own words. Call whiteboard_listen now, exactly once, with a mark for every line. Do not call whiteboard_teach and do not reply in chat. Then stop.' : undefined)

/* 新问题有优先权，原先答应过的下一步仍然保留。 */
export function promised(view: LectureView): Segment | undefined {
  return view.lecture.raised ? undefined : pendingParts(view.segments).promises[0]
}
/** 学习者正等着的，排在备课和出题前面。没有就是 undefined。 */
export function waitingHint(view: LectureView): string | undefined {
  const listening = listenHint(view)
  if (listening) return listening
  const { lecture } = view
  // 举没举着手由程序记，回答上了板才算完：手头备到一半停下来的，不会忘了先回答哪一件
  if (lecture.raised) return `The learner raised a hand${lecture.question === undefined ? '' : ` and asked ${JSON.stringify(lecture.question)}`}, and nothing on the board answers it yet. They are waiting: call whiteboard_teach with kind "answer" now, before you prepare anything else.${pendingLine(view)} Then follow "next".`
  const open = promised(view)
  return open && `You said more was coming after ${open.id} ${JSON.stringify(open.title)}. The learner is waiting for it: send it now as one kind "answer" with 1 to 4 steps that goes on from there. Do not say again what ${open.id} said.${pendingLine(view)} Then follow "next".`
}

/**
 * 手里要有够听这么久的课，导师才停下来。只改这一个数就行。
 * 从 7 节真课的记录里算的：一段能听 33 到 109 秒，多数一分钟左右；接着写下一段要 7 到 73 秒。这里取最慢的两倍。
 */
export const AHEAD_MS = 150_000
/** 段子都很短时，也不会一口气备太多：学习者一问，后面的可能要重写。 */
export const MOST_AHEAD = 4

/** 备好的课还能听多久：正在听的这一段剩下的，加上后面备好的。停下来答题、提问的工夫没算，实际只会更久。 */
export function listeningMs(view: LectureView): number {
  const { lecture: { cursor, rate = 1 }, segments } = view
  const from = ({ steps }: Segment, step: number): number => steps.slice(step).reduce((sum, { say, do: action }) => { const spoken = speechMs(aloudOf(say), rate); return sum + Math.max(spoken, actionMs(action, spoken)) }, 0)
  let left = progressOf(view).ahead.reduce((sum, segment) => sum + from(segment, 0), 0)
  let at = cursor
  // 正在听插话的回答：听完还要回到原来那段课，把剩下的听完
  for (let hop = 0; at && hop <= segments.length; hop += 1) {
    const { segmentId, step } = at
    const playing = segments.find(({ id }) => id === segmentId)
    if (!playing) break
    left += from(playing, step)
    const [id, after] = playing.kind === 'answer' ? playing.anchor?.split(':') ?? [] : []
    at = id === undefined ? undefined : { segmentId: id, step: Number(after) + 1 }
  }
  return left
}
const enough = (view: LectureView): boolean => progressOf(view).ahead.length >= MOST_AHEAD || listeningMs(view) >= AHEAD_MS

/** 手头总留着够听一阵的课。按能听多久算，不按段数：两段各 10 秒和两段各 2 分钟，能给导师争取的工夫差很多。 */
export function nextHint(view: LectureView): string {
  const waiting = waitingHint(view)
  if (waiting) return waiting
  const { current, ahead, owed, complete } = progressOf(view)
  // 回应没回应过由程序记着，不让模型猜：猜的时候它会把同一个回答讲两遍
  if (owed && (owed.repairFor ?? view.lecture.mends) && markOf(owed)) return `The learner chose a wrong option in ${owed.id}, on a point they had got wrong before. Your prepared reply was not said; they see which option is right and are waiting for you. Send one kind "answer" with 2 to 5 steps now that deals with this point on purpose (section 3 of the course protocol says how).${pendingLine(view)} Then follow "next".`
  if (owed) return `Respond to what the learner wrote as their answer to ${owed.id} now: one kind "answer" with 1 to 3 steps. They are waiting for it.${pendingLine(view)} Then follow "next".`
  if (complete) return 'Stop now. Every part is ready and their answers have been responded to. Send nothing more; do not repeat the lesson in chat.'
  if (!current && ahead.length === 0) return 'Call whiteboard_teach now with the first lesson part. Work out its "card" first, then write the part from it.'
  if (!enough(view)) return 'Call whiteboard_teach again now with the next lesson part, so it is ready before they get there.'
  return 'Stop now. You will be asked for the next part when they get close.'
}

/** 备好的快听完了，该叫导师接着准备。给的是现在备到第几段，同一段后面只叫一次；不用叫就是 undefined。 */
export function prepAfter(view: LectureView): number | undefined {
  const { current, ahead, complete } = progressOf(view)
  const ready = ahead.at(-1) ?? current
  return current !== undefined && ready && !complete && !enough(view) && view.lecture.wokenAfter !== ready.seq ? ready.seq : undefined
}

/** 学习者先猜过的图：猜成什么样、差在哪，都是程序算的。 */
const guessesOf = ({ steps, guesses = {} }: Segment): string => steps.flatMap(({ do: action }) => {
  const guess = action && 'id' in action ? guesses[action.id] : undefined
  return guess && inviteOf(action) !== undefined ? [`; before seeing "${(action as GuessAction).id}" the learner tried it, and the program told them: ${JSON.stringify(verdictText(action as GuessAction, guess, 'en'))}`] : []
}).join('')

/** `段 id:第几步` 指的那一步。段被作废了、没有这一步，就没有。 */
export function stepAt({ segments }: LectureView, key: string): Step | undefined {
  const [id, step] = key.split(':')
  return segments.find((segment) => segment.id === id && !segment.dropped)?.steps[Number(step)]
}
/** 学习者圈着哪一处在问。它看不见白板，所以要说清是哪样板书里的什么。 */
const circledLine = (view: LectureView, circled: Circled): string => `The learner circled this on the board and is asking about it: ${pointed(view, circled)}. "This", "it" and "here" in the question mean exactly that.`
/** 论文上剪下来的是哪一块。 */
const clipName = ({ part, from }: ClipAction): string => (part !== undefined ? `${part} cut from the paper` : `the words from ${JSON.stringify(from)} cut from the paper`)
function pointed(view: LectureView, { at, words, within, spots, more = [] }: Circled): string {
  // 一次圈住好几样：一样一样说在哪，不然只会答其中一样
  if (more.length > 0) {
    const ids = [at, ...more.map((one) => one.at)].flatMap((key) => { const action = stepAt(view, key)?.do; return action && 'id' in action ? [`${action.id} (${action.type})`] : [] })
    return `${JSON.stringify(words)}, one big loop over ${more.length + 1} things on the board${ids.length > 0 ? `: ${[...new Set(ids)].join(', ')}` : ''}. Answer about them together, starting from how they connect`
  }
  const action = stepAt(view, at)?.do
  const sheet = (cuts: readonly { readonly page: number }[] | undefined): number | undefined => cuts?.[Number(/@(\d+)$/.exec(spots[0] ?? '')?.[1] ?? 0)]?.page
  const where = action?.type === 'clip' ? ` in ${action.id}, ${clipName(action)} (sheet ${sheet(action.cuts)} of ${action.book}) on the board` : action?.type === 'page' ? ` in ${action.id}, sheet ${action.page} of ${action.book} on the board` : action?.type === 'exam' ? ` in ${action.id}, question ${action.q} of the past papers (sheet ${sheet(action.cuts)} of ${action.book}) on the board` : action && 'id' in action ? ` in ${action.id} (${action.type})` : ''
  // 圈的是书上的一块图：字里看不出来，得去看那一页的图
  if ((action?.type === 'page' || action?.type === 'exam' || action?.type === 'clip') && spots[0]?.startsWith('q')) return `${JSON.stringify(words)}, an area${where} that holds a picture, table or formula${within ? ` with the words ${JSON.stringify(within)}` : ''}; see it with book_read and "look": true`
  return `${JSON.stringify(words)}${where}${within ? `, in the line ${JSON.stringify(within)}` : ''}`
}
/** 学习者自己讲的那一遍：等着听的，一句句编上号；听过的，只说还差哪几处。 */
function retellLines(view: LectureView): string[] {
  const open = openRetell(view.lecture)
  const last = lastHeard(view.lecture)
  const left = last ? gapsOf(last).map(({ what, note }) => `${JSON.stringify(what)} (${note})`) : []
  const before = last ? `the last time (round ${last.no}), ${countHeard(last).right} of the pieces you marked were right${left.length ? `; not right yet: ${left.join('; ')}` : ''}` : ''
  if (!open) return before ? [`The learner explained the lesson back in their own words; ${before}`] : []
  return [
    `The learner is explaining the lesson back to you, round ${open.no}. Their lines, by number:`,
    ...(open.lines.some(({ spoken }) => spoken) ? ['They said this out loud and speech recognition typed it. A word that makes no sense but sounds like the right one was misheard, not wrong: judge what they meant.'] : []),
    ...open.lines.map(({ text, circled }, i) => `${i + 1}) ${JSON.stringify(text)}${circled ? `, pointing at ${pointed(view, circled)}` : ''}`),
    ...(before ? [`For comparison, ${before}${last!.back.hard.length ? `. Words they were asked to do without: ${last!.back.hard.map((word) => JSON.stringify(word)).join(', ')}` : ''}${last!.back.why ? `. You had asked: ${JSON.stringify(last!.back.why)}` : ''}`] : []),
  ]
}

/** 下一步要请学习者先猜，还没猜：这时来的问题，别把答案说出来。 */
const pendingGuess = ({ steps, guesses = {} }: Segment, index: number): string => {
  const action = steps[index]?.do
  return inviteOf(action) !== undefined && !((action as GuessAction).id in guesses) ? `. Next they may try "${(action as GuessAction).id}" themselves before seeing it: if they ask something now, do not give that answer away` : ''
}

/** 备课卡：导师自己写的，讲到后面几段时好照着走。 */
function cardLines({ segments }: LectureView, shown: Segment[]): string[] {
  const card = cardOf(segments)
  if (!card) return []
  const { want, stuck, because, breaks, words, see = [], next } = card
  const left = unsaid(card, segments)
  const missing = (parts: Segment[]) => new Set(unshown(card, parts, name => modelOf(name) !== undefined))
  const lessons = (parts: Segment[]) => parts.filter(s => s.kind === 'lesson' && !s.dropped)
  const unseen = missing(lessons(segments))
  const here = missing(lessons(shown))
  const all = missing(segments)
  const prepared = see.flatMap((goal, i) => !unseen.has(goal) && here.has(goal) ? [i + 1] : [])
  const privateOnly = see.flatMap((goal, i) => unseen.has(goal) && !all.has(goal) ? [i + 1] : [])
  return [
    'Your card for this lesson (the learner does not see it):',
    ...(card.kind ? [`- kind of lesson: ${card.kind}`] : []),
    `- to get done: ${want}`, `- gets stuck: ${stuck}`, `- why it works: ${because}`, ...(breaks ? [`- fails when: ${breaks}`] : []),
    `- new words: ${words.map(({ word, en, plain }) => `${JSON.stringify(en ? `${word} (${en})` : word)} = ${plain}`).join('; ') || 'none'}${left.length ? `. Not said yet: ${left.map((word) => JSON.stringify(word)).join(', ')}` : ''}`,
    ...(see.length > 0 ? [`- they have to see: ${see.map((one) => `${one.what} (${one.with}${one.id ? ` #${one.id}` : ''}${one.at !== undefined ? ` at ${one.at}` : ''}${unseen.has(one) ? ', not shown yet' : ''})`).join('; ')}`] : []),
    ...(prepared.length ? [`- See items prepared, not shown yet: ${prepared.join(', ')}. Do not assume the learner has seen them.`] : []),
    ...(privateOnly.length ? [`- See items in an answer only: ${privateOnly.join(', ')}. Not part of the shared lesson.`] : []),
    `- at the end they try: ${card.try}`, ...(next ? [`- leads on to: ${next}`] : []),
  ]
}

/** 插话时只能看到讲到的条件。后面备好的 tune 可能已经换了物体、质量和时刻。 */
function playedParts({ lecture, segments }: LectureView, current: Segment | undefined): Segment[] {
  const limits = new Map<string, number>()
  let at = lecture.cursor
  while (at && !limits.has(at.segmentId)) {
    const { segmentId, step } = at
    limits.set(segmentId, step)
    const anchor = segments.find((s) => s.id === segmentId)?.anchor
    if (!anchor) break
    const [parent, index] = anchor.split(':')
    at = { segmentId: parent!, step: Number(index) }
  }
  // 回到正文仍要看得到前面纠正过的地方。插话可能嵌在另一段回答里，不能按备课序号猜。
  const fixed = new Set<string>()
  if (lecture.cursor && segments.some(s => s.correction && !s.dropped)) {
    const key = stepKey(lecture.cursor.segmentId, lecture.cursor.step)
    const beats = orderBeats(segments, new Map(), new Set())
    const stop = beats.findIndex(beat => beat.key === key)
    for (const { segment: s } of beats.slice(0, Math.max(0, stop))) {
      if (s.correction && !limits.has(s.id)) fixed.add(s.id)
    }
  }
  // 先取讲到的正文，再沿回答的锚点从外往里重放。答疑里借来的图，返回正文就自动复原。
  return segments.flatMap(s => {
    if (s.dropped) return []
    if (fixed.has(s.id)) {
      // 留下划掉的内容、更正里新写的东西和对它的操作，不留下试调正文里那张图的条件。
      const own = new Set(s.steps.flatMap(({ do: a }) => a && 'id' in a ? [a.id] : []))
      return [{ ...s, steps: s.steps.filter(({ do: a }) => a && (a.type === 'cross' || 'id' in a || ('target' in a && own.has(a.target)))) }]
    }
    const last = limits.get(s.id) ?? (s.kind === 'lesson' && current && s.seq < current.seq ? s.steps.length - 1 : -1)
    return last < 0 ? [] : [{ ...s, steps: s.steps.slice(0, last + 1) }]
  }).sort((a, b) => a.seq - b.seq)
}

function shownExperiments(parts: Segment[]): Map<string, PhysicsAction> {
  const shown = new Map<string, PhysicsAction>()
  for (const s of parts) {
    for (const { do: a } of s.steps) {
      if (a?.type === 'physics') shown.set(a.id, a)
      if (a?.type === 'tune') {
        const lab = shown.get(a.target)
        if (lab) shown.set(lab.id, tuned(lab, a))
      }
    }
  }
  return shown
}

/** 选得对不对，程序照导师写的答案判。自己写的那种，要导师自己看。 */
function markOf({ steps, reply }: Segment): string {
  const ask = steps.at(-1)?.do
  const right = ask?.type === 'ask' ? judged(ask, reply) : undefined
  return right === undefined ? '' : right ? ' (right)' : ` (wrong; right: ${JSON.stringify(rightOf(ask as AskAction))})`
}

/** `next` 由课程给时用课程的：一节课讲完以后该出小测，不是停下。 */
export function stateSummary(view: LectureView, next = nextHint(view), shortHint = true): string {
  const { lecture, segments } = view
  const { current } = progressOf(view)
  const hint = shortHint ? modelFor(lecture.topic) : undefined
  const at = lecture.cursor
  const playing = segments.find((segment) => segment.id === at?.segmentId)
  const reached = playedParts(view, current)
  const actions = reached.flatMap(segment => segment.steps.flatMap(({ do: action }) => action ?? []))
  const visible = new Set(actions.flatMap(a => 'id' in a ? [a.id] : []))
  const reserved = segments.filter(s => !s.dropped).flatMap(s => s.steps.flatMap(({ do: a }) => a && 'id' in a && !visible.has(a.id) ? [a.id] : []))
  const crossed = new Set(actions.flatMap((action) => (action.type === 'cross' ? [action.target] : [])))
  // 活模型记的是动过以后的样子，数是程序算的
  const labs = shownExperiments(reached)
  const labStatus = (a: PhysicsAction): string => {
    const shown = labs.get(a.id)
    return shown ? experimentFacts(shown) : `${a.model}, reserved id, not in the current playback`
  }
  const live = new Map<string, LiveAction>()
  // 坐标平面上的箭头现在各在哪：接着往下画的时候要对得上
  const planes = new Map<string, PlaneState>()
  for (const segment of reached) {
    for (const { do: action } of segment.steps) {
      if (isLive(action)) live.set(action.id, action)
      if (action?.type === 'plane') planes.set(action.id, startOf(action))
      if (!action || !('target' in action)) continue
      const [model, plane] = [live.get(action.target), planes.get(action.target)]
      if (action.type === 'adjust' && model) live.set(model.id, adjusted(model, action))
      if ((action.type === 'vector' || action.type === 'transform') && plane) planes.set(action.target, step(plane, action))
    }
  }
  const arrowsOf = (id: string): string => planes.get(id)?.arrows.map(({ name, x, y }) => `${name} (${num(x)}, ${num(y)})`).join(', ') || 'no arrows'
  const entries = actions.flatMap((action) => {
    if (!('id' in action)) return []
    const extra = action.type === 'physics' ? `: ${labStatus(action)}` : live.has(action.id) ? `: ${factsOf(live.get(action.id)!)}` : action.type === 'plane' ? `: ${arrowsOf(action.id)}` : action.type === 'page' ? `: sheet ${action.page} of ${action.book}, shown as ${JSON.stringify(action.label ?? '')}` : action.type === 'exam' ? `: question ${action.q}, shown as ${JSON.stringify(action.label ?? '')}` : action.type === 'clip' ? `: ${clipName(action)}, shown as ${JSON.stringify(action.label ?? '')}` : ''
    return [{ id: action.id, type: action.type, extra, crossed: crossed.has(action.id) }]
  })
  // 板书上常有一长串同类的字：只有一条时照旧写 `id (type)`，多了就按类型收成一行，省掉重复的 `(write)`。
  const writes = entries.filter(({ type, extra, crossed: out }) => type === 'write' && extra === '' && !out)
  const grouped = writes.length > 1
  const board: string[] = []
  let listedWrites = false
  for (const { id, type, extra, crossed: out } of entries) {
    if (grouped && type === 'write' && extra === '' && !out) {
      if (!listedWrites) {
        board.push(`write: ${writes.map(({ id }) => id).join(', ')}`)
        listedWrites = true
      }
      continue
    }
    board.push(`${id} (${type}${extra}${out ? ', crossed out as wrong' : ''})`)
  }
  const lines = [
    '[Whiteboard Lecture State]',
    `Topic: ${lecture.topic}`,
    ...(hint && !labs.size ? [`For this topic, use the working physics model "${hint}" only if it makes the crucial step easier to see. A standard board action may suffice.`] : []),
    `Learner background: ${lecture.background ?? 'not given'}`,
    `Language: ${lecture.locale === 'zh' ? 'Simplified Chinese' : 'English'}`,
    ...cardLines(view, reached),
    ...segments.map((s) => {
      const status = s.dropped ? 'dropped' : s.instant ? 'your prepared reply, already said' : s === current ? 'in progress' : s.kind === 'answer' ? (s.correction ? 'correction' : 'answer') : s.seq < (current?.seq ?? 0) ? 'taught' : 'ready, not taught yet'
      const reply = s.reply === undefined ? '' : s.reply === null ? '; learner skipped the question' : `; learner answered: ${JSON.stringify(s.reply)}${markOf(s)}`
      return `- ${s.id} [${s.kind}] ${JSON.stringify(s.title)}, ${s.steps.length} steps, ${status}${s.circled ? ` about what the learner circled: ${JSON.stringify(s.circled.words)}` : ''}${reply}${guessesOf(s)}`
    }),
    ...(lecture.renewed === undefined ? [] : [`The parts up to s${lecture.renewed} were written by older rules, and the learner asked for the rest the new way. What those parts established still holds, and their pictures can still be used. Do not teach them again, and do not copy their tone, pace or layout: write every part from here on by the rules as they are now.`]),
    at && playing
      ? `Learner is at: ${playing.id} step ${at.step + 1}/${playing.steps.length}, hearing: ${JSON.stringify(playing.steps[at.step]?.say ?? '')}${pendingGuess(playing, at.step + 1)}`
      : 'Learner has not started yet.',
    `On the board: ${board.join(', ') || 'nothing'}`,
    ...(reserved.length ? [`Reserved IDs outside the current playback (do not reuse): ${reserved.join(', ')}`] : []),
    ...(lecture.asked ? [circledLine(view, lecture.asked)] : []),
    ...retellLines(view),
    // 先说清「有问必答」，不然弱模型看到后面的 Stop 就不回答插话了
    waitingHint(view) ? `Next: ${next}` : `Next: If the learner's latest message is a question you have not answered on the board yet, answer it now with kind "answer". Otherwise: ${next}`,
  ]
  return lines.join('\n')
}
