/** 播放器的状态和对外的约定。规则在 `player.ts`。 */
import type { GuessAction } from '../../model/lecture/guess.js'
import { pendingParts } from '../../model/lecture/pending.js'
import { linesOf } from '../../model/lecture/said.js'
import type { Sentence } from '../../model/lecture/said.js'
import { speechMs } from '../../model/lecture/timing.js'
import type { Action, Cursor, Guess, Segment } from '../../model/lecture/types.js'
import type { Beat } from './order.js'

/** 两步之间空多久；语音多久没开口就先画。 */
export const GAP_MS = 450
export const GATE_MS = 1500
/** 一段讲完，留多久看一眼板书再往下讲。 */
export const BREATH_MS = 2500

/** `guessing`：停在一张还没画的图前面，等学习者选先试试还是直接听。 */
export type Phase =
  | 'empty' | 'ready' | 'playing' | 'paused' | 'asking'
  | 'guessing' | 'interrupted' | 'answered' | 'part-end' | 'done'
export type Pace = 'flow' | 'step'

export interface PlayerView {
  readonly phase: Phase
  /** 已经上板的步子。 */
  readonly beats: readonly Beat[]
  /** 正在讲（或刚讲完）的那一步。 */
  readonly active: number
  readonly caption: string
  /** 差距和原因已经写在实验下方，字幕条不重复抄写。 */
  readonly comparingMark?: boolean | undefined
  /** 下一段课已经备好。 */
  readonly hasNext: boolean
  /** 接下来是一份还没讲的回应：离开的时候导师回好了。 */
  readonly answerNext: boolean
  /** 刚写了一句话给导师，回应还没到。接下来那一段要是备好了，可以先往下听。 */
  readonly awaiting: boolean
  /** 一段讲完了，没有题要答，停一小会儿就自己接着讲下一段。 */
  readonly onward: boolean
  readonly pace: Pace
  readonly rate: number
  readonly silent: boolean
}

export interface PlayerHooks {
  /** 离线分享、回看旧课和试听没有导师，不等待新答疑。 */
  readonly offline?: boolean
  /** 开始讲新的一步，用来告诉导师讲到哪了。 */
  /** `rate`：这会儿用几倍速在听。 */
  readonly onCursor?: (cursor: Cursor, rate: number) => void
  readonly onAnchor?: (segmentId: string, anchor: string) => void
  /** 学习者先猜了一笔，或者选了直接听（null）。 */
  readonly onGuess?: (segmentId: string, target: string, guess: Guess) => void
  /** 猜完以后先说的那一两句：和真的差在哪。 */
  readonly verdict?: (action: GuessAction, guess: Guess) => string
  /** 语音引擎用不了，已经换成无声。 */
  readonly onVoiceFail?: () => void
}

/** 恢复断点时仍使用带比较结果的原句序号。 */
export type PlayerLine = Sentence & { readonly comparingMark?: boolean }
export function beatLines(beat: Beat, guess: Guess | undefined, verdict: PlayerHooks['verdict']): PlayerLine[] {
  const response = guess ? verdict?.(beat.step.do as GuessAction, guess) ?? '' : ''
  const comparison = linesOf(response).map(line => ({ ...line, comparingMark: beat.step.do?.type === 'physics' }))
  return [...comparison, ...linesOf(beat.step.say, saidIn(beat))]
}
/** 这一段导师说的话。同一句先备着和真的念，要给一样的，不然会当成两句。 */
export const saidIn = ({ segment }: Beat): string => segment.steps.map(({ say }) => say).join('\n')

/** 被插话打断时停在哪。 */
export interface Breakpoint {
  readonly key: string
  readonly sentence: number
  /** 停在这一句的第几个字。没问成、直接回来的，从这里接着讲。 */
  readonly from: number
  readonly finished: boolean
  readonly phase: Phase
  readonly experiment: { elapsed: number; duration: number } | undefined
}

/** 文字可以补完，正在问的物体却不能突然跑到别处。用原步骤的 key 找回打断时的画面。 */
export function breakpoint(beat: Beat | undefined, sentence: number, from: number, finished: boolean, phase: Phase, elapsed: number, duration: number): Breakpoint {
  const action = beat?.step.do
  const experiment = action?.type === 'physics' || action?.type === 'tune' ? { elapsed, duration } : undefined
  return { key: beat?.key ?? '', sentence, from, finished, phase, experiment }
}

const aloudLength = (lines: readonly Sentence[]): number => lines.reduce((sum, { aloud }) => sum + aloud.length, 0)

/** 这一步已经说到第几个字。引擎报的位置（`heard`）优先，没报就按这一句说了多久来估。 */
export function spokenOf(lines: readonly Sentence[], at: number, heard: number, ms: number, rate: number): number {
  const text = lines[at]?.aloud ?? ''
  return aloudLength(lines.slice(0, at)) + (heard > 0 ? heard : text.length * Math.min(1, ms / speechMs(text, rate)))
}

/**
 * 这一句停在第几个字，再开口从那里接着说。引擎报的位置优先，没报就按说了多久估；往回让两个字，
 * 英文单词和数字从头说起，免得接上时少半个音。
 */
export function stoppedAt(text: string, heard: number, ms: number, rate: number): number {
  let at = heard > 0 ? heard : Math.max(0, Math.floor(text.length * Math.min(1, ms / speechMs(text, rate))) - 2)
  while (at > 0 && /[A-Za-z0-9.]/.test(text[at] ?? '') && /[A-Za-z0-9.]/.test(text[at - 1]!)) at -= 1
  return at
}

/** 等的那份回答来了。它总是排在正在讲的这一步后面；前面要是还有没讲的回答，从那一份讲起。 */
export const repliedTo = (segments: readonly Segment[], sent: ReadonlySet<string> | undefined, next: Beat | undefined): boolean =>
  segments.some(({ id, kind }) => kind === 'answer' && sent?.has(id) === false) && next?.segment.kind === 'answer'
/** 一份回答讲完，后面还是回答：另一份从头讲起，或者没有断点停在里面，就不用停下。 */
export const goesOn = (next: Beat | undefined, stopped: Breakpoint | undefined): boolean =>
  next?.segment.kind === 'answer' && (next.index === 0 || !stopped?.key.startsWith(`${next.segment.id}:`))

/** 停下来时该显示什么。 */
export function restPhaseOf(order: readonly Beat[], active: number, shown: number, segments: readonly Segment[], offline = false, raised = false): Phase {
  const beat = order[active]
  if (!beat) return order.length > 0 ? 'ready' : 'empty'
  if (beat.step.do?.type === 'ask' && beat.segment.reply === undefined) return 'asking'
  const next = order[shown]
  if (next) return next.part === beat.part ? 'paused' : 'part-end'
  if (!offline) {
    const { written, promises } = pendingParts(segments)
    if (raised || written.length || promises.length) return 'part-end'
  }
  return segments.some((s) => s.kind === 'lesson' && s.last && !s.dropped) ? 'done' : 'part-end'
}

/** 动作该在说到第几个字时开始。圈字等说到那几个字，稍微提前一点；其他动作一开口就动。 */
export function cueOf(action: Action | undefined, lines: readonly Sentence[]): number {
  if (!action || !('snippet' in action) || action.snippet === undefined) return 0
  const wanted = bare(action.snippet)
  let before = 0
  for (const { text, aloud } of lines) {
    // 圈的是公式的话，念出来的字和写的不一样，按写到第几成来算
    for (const line of [aloud, text]) {
      const at = bare(line).indexOf(wanted)
      if (at >= 0) return Math.max(0, before + Math.floor((at / bare(line).length) * aloud.length) - 2)
    }
    before += aloud.length
  }
  return Math.floor(before * 0.25)
}
const bare = (text: string): string => text.replace(/[$\s]/g, '').toLowerCase()
