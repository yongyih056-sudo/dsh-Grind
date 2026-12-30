/**
 * 白板播放器：决定现在讲哪一步、动作演到哪、什么时候停。不碰 DOM，时间由外面的 `tick` 推进，所以能直接测。
 *
 * 几条规则：
 * - 话开口了才动笔；语音 1.5 秒没开口就先画，不干等。
 * - 圈字等说到那几个字才圈。
 * - 话说完、画也画完，才算这一步结束。
 * - 一段讲完，没有题要答、下一段也备好了，就留一小会儿看板书，然后自己接着讲；学习者手一动就停在那里等他点。
 * - 导师请学习者先猜的图，先空着停下来；选了试试还是直接听，才开始讲这一步。
 * - 暂停以后再播、中途换语速或换声音，从停下的那个字接着讲，不从句首重来。
 * - 插话时记住停在哪一句；答完由学习者点一下，从那一句的开头接着讲，没问就回来的从停下的字接着讲。听回答时又插话，就一层层退回来。
 * - 自己读的时候没有「正在讲」：一段的话和板书一次摆完，停在要他动手和一段末尾，点了才往下。
 * - 问题发出去以后才等回答，而且只认新来的那一份：还在打字时，别的回答到了也不抢话。
 */
import { inviteOf } from '../../model/lecture/guess.js'
import { aloudOf, linesOf } from '../../model/lecture/said.js'
import { actionMs, speechMs } from '../../model/lecture/timing.js'
import type { Cursor, Guess, Segment } from '../../model/lecture/types.js'
import { orderBeats } from './order.js'
import type { Beat } from './order.js'
import { anchorsFor, beatLines, breakpoint, BREATH_MS, comingUp, cueOf, GAP_MS, GATE_MS, goesOn, isYours, repliedTo, restPhaseOf, saidIn, spokenOf, stoppedAt } from './playing.js'
import type { Breakpoint, Pace, Phase, PlayerHooks, PlayerLine, PlayerView } from './playing.js'
import { silentVoice } from './voice.js'
import type { Voice } from './voice.js'

export type { Pace, Phase, PlayerHooks, PlayerView } from './playing.js'

export class LecturePlayer {
  #segments: readonly Segment[] = []
  #anchors = new Map<string, string>()
  #order: Beat[] = []
  #shown = 0
  #active = -1
  #phase: Phase = 'empty'
  #pace: Pace = 'flow'
  #rate = 1
  #voice: Voice = silentVoice
  #instant = false
  #hooks: PlayerHooks
  #breaks: Breakpoint[] = []
  /** 问题或者答案发出去时，板上已经有哪些段落。没有就是不在等回应。 */
  #raised = false
  #sent: ReadonlySet<string> | undefined
  /** 让不让学习者先猜。主页小窗里没有人在猜，默认不停。 */
  #offer = false
  /** 空着等人猜的是哪一步。中间插话去听回答，它也还空着。 */
  #held: string | undefined
  #guesses = new Map<string, Guess>()
  /** 这一段是一路听过来的，讲完可以自己接着讲。学习者自己停下来就不算。 */
  #flowing = false
  /** 学习者点了只重听的那一段，讲完就停。 */
  #only: string | undefined
  /** 自己读。`#run`：这一次从哪一步摆起；`#reached`：讲到哪了，一次摆好几步的只报最后一步。 */
  #reading = false; #run: string | undefined; #since: string | undefined; #reached: Cursor | undefined

  // 当前这一步的进度
  #sentences: PlayerLine[] = []
  #sentence = 0; #sentenceMs = 0; #heard = 0
  /** 这一句从第几个字开的口，开口了没有。 */
  #from = 0; #spoke = false
  #speechDone = true
  #finished = true
  #live = false; #drawing = false
  #waited = 0; #rest = 0
  #elapsed = Infinity
  #duration = 0
  #stopVoice: () => void = () => {}

  #view: PlayerView
  #listeners = new Set<() => void>()
  #frames = new Set<() => void>()

  constructor(hooks: PlayerHooks = {}) {
    this.#hooks = hooks
    this.#view = this.#snapshot()
  }

  readonly subscribe = (fn: () => void): (() => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn) } }
  readonly getView = (): PlayerView => this.#view
  /** 每一帧通知一次，画面按 `elapsedOf` 取进度。 */
  readonly onFrame = (fn: () => void): (() => void) => { this.#frames.add(fn); return () => { this.#frames.delete(fn) } }
  /** 某一步的动作演了多少毫秒。已经演完的是 Infinity，还没轮到的是 0。 */
  readonly parkedAt = (beat: number) => this.#breaks.findLast((at) => at.key === this.#order[beat]?.key)?.experiment
  readonly elapsedOf = (beat: number): number =>
    this.parkedAt(beat)?.elapsed ?? (this.heldAt(beat) ? 0 : beat < this.#active ? Infinity : beat > this.#active ? (beat < this.#shown ? Infinity : 0) : this.#elapsed)
  readonly durationOf = (beat: number): number => this.parkedAt(beat)?.duration ?? (beat === this.#active ? this.#duration : 0)

  /** 这张图学习者猜过没有。null 是选了直接听，undefined 是还没选。 */
  guessAt(beat: number): Guess | undefined {
    const { key = '', segment, step } = this.#order[beat] ?? {}
    return this.#guesses.has(key) ? this.#guesses.get(key) : step?.do && 'id' in step.do ? segment?.guesses?.[step.do.id] : undefined
  }
  /** 这张图还空着，等人猜。 */
  heldAt(beat: number): boolean { return this.#held !== undefined && this.#order[beat]?.key === this.#held }
  setOffer(offer: boolean): void { this.#offer = offer; if (!offer) this.decide(null) }
  /** 猜好了，或者直接听：从这一步讲起。 */
  decide(guess: Guess): void {
    const { key, segment, step } = this.#order[this.#active] ?? {}
    if (this.#phase !== 'guessing' || !key || !segment || !step?.do || !('id' in step.do)) return
    this.#guesses.set(key, guess)
    this.#hooks.onGuess?.(segment.id, step.do.id, guess)
    this.#begin(this.#active, true)
    this.#emit()
  }

  /** 服务端的段落有变化时调用。第一次带上 `cursor`，恢复到上次讲到的地方。 */
  load(segments: readonly Segment[], cursor?: Cursor, raised = false): void {
    this.#raised = raised
    const first = this.#segments.length === 0
    const before = new Set(this.#segments.map(({ id }) => id))
    this.#segments = segments
    const { key: activeKey, step: was, segment: old } = this.#order[this.#active] ?? {}
    const shownKeys = new Set(this.#order.slice(0, this.#shown).map(({ key }) => key))
    if (first && cursor) shownKeys.add(`${cursor.segmentId}:0`)
    for (const [id, anchor] of anchorsFor(segments, this.#anchors, activeKey ?? (cursor && `${cursor.segmentId}:${cursor.step}`))) { this.#anchors.set(id, anchor); this.#hooks.onAnchor?.(id, anchor) }
    this.#order = orderBeats(segments, this.#anchors, shownKeys)
    if (first && cursor) {
      // 记录的那一步不在了（导师重排过、段落删了）：退到那一段最后一步，整段没了就退到板子上最后一样东西
      const at = [this.#order.findIndex(({ key }) => key === `${cursor.segmentId}:${cursor.step}`), this.#order.findLastIndex(({ key }) => key.startsWith(`${cursor.segmentId}:`)), this.#order.findLastIndex(({ key }) => shownKeys.has(key)), this.#order.length > 0 ? 0 : -1].find((n) => n >= 0)!
      this.#active = at; this.#shown = at + 1; if (at >= 0) this.#settle(at)
    } else {
      this.#active = this.#order.findIndex(({ key }) => key === activeKey)
      this.#shown = this.#order.reduce((last, { key }, index) => (shownKeys.has(key) ? index + 1 : last), 0)
    }
    if (this.#phase === 'empty' && this.#order.length > 0) this.#phase = this.#restPhase()
    // 刚答完导师的题，跟举手提问一样是在等回应：点评一到就讲
    // 题目还没念完就选好了，也不用再念
    else if (/^(asking|playing|paused)$/.test(this.#phase) && was?.do?.type === 'ask' && old?.reply === undefined && this.#answered()) { this.#settle(this.#active); this.#sent = before; this.#phase = this.#restPhase() }
    else if (this.#phase === 'part-end' || this.#phase === 'done') this.#phase = this.#restPhase()
    if (/^(interrupted|paused|answered)$/.test(this.#phase) && repliedTo(this.#segments, this.#sent, this.#order[this.#shown])) this.#begin(this.#shown)
    // 上次停在一段中间的，自己读就把这一段摆完
    if (first && this.#reading && this.#phase === 'paused' && !this.#yours()) this.#next()
    this.#emit()
  }

  setVoice(voice: Voice): void {
    this.#voice = voice
    if (this.#phase === 'playing' && !this.#speechDone) this.#say(this.#sentence, this.#at())
    this.#emit()
  }
  /** 系统设置了「减少动态效果」时，动作直接显示结果。 */
  setInstant(instant: boolean): void { this.#instant = instant }
  setPace(pace: Pace): void { this.#pace = pace; this.#emit() }
  setRate(rate: number): void {
    const from = this.#at(); this.#rate = rate
    if (this.#phase === 'playing' && !this.#speechDone) this.#say(this.#sentence, from)
    this.#emit()
  }

  setReading(on: boolean): void {
    if (this.#reading === on) return; this.#reading = on; this.#flowing = false
    if (on && (this.#phase === 'playing' || this.#phase === 'paused') && !this.#yours()) { this.#hush(); this.#finish(true) }
    this.#emit()
  }

  play(): void {
    if (this.#phase === 'answered' || this.#phase === 'interrupted') return this.resume()
    if (this.#phase === 'playing' || this.#phase === 'asking' || this.#phase === 'guessing' || this.#phase === 'empty') return
    if (this.#finished) this.#next()
    else { this.#phase = 'playing'; this.#say(this.#sentence, this.#at()) }
    this.#emit()
  }

  pause(): void {
    if (this.#onward()) { this.#flowing = false; this.#emit(); return }
    if (this.#phase !== 'playing') return
    this.#hush()
    this.#phase = 'paused'
    this.#emit()
  }

  /** 学习者要插话：停下来，记住断点。文字补完，物理实验保留被打断的那一帧。 */
  interrupt(): void {
    if (this.#active < 0 || this.#phase === 'interrupted') return
    this.#hush()
    // 回答已经听完了才又插话，就没有新的断点，直接回到上一个
    if (this.#phase !== 'answered') this.#breaks.push({ ...breakpoint(this.#order[this.#active], this.#sentence, this.#at(), this.#finished, this.#phase, this.#elapsed, this.#duration), since: this.#since })
    this.#elapsed = Infinity
    this.#flowing = false
    this.#phase = 'interrupted'
    this.#sent = undefined
    this.#emit()
  }
  /** 问题发出去了，等导师回答。没发成就 `asked(false)`。听完的那份说好还有下半截，也是等着，来了接着讲。 */
  asked(sent = true): void { this.#sent = sent ? new Set(this.#segments.map(({ id }) => id)) : undefined }

  /** 回到断点，从被打断的那一句开头接着讲。不想问了也走这里：没说过别的，就从停下的那个字接着讲。 */
  resume(): void {
    const straight = this.#phase === 'interrupted' && this.#sent === undefined
    this.#sent = undefined
    const at = this.#breaks.pop()
    const index = at ? this.#order.findIndex(({ key }) => key === at.key) : -1
    if (!at || index < 0) { this.#next(); this.#emit(); return }
    if (at.phase === 'guessing') { this.#begin(index, true); this.#emit(); return }
    this.#settle(index); this.#since = at.since
    if (at.experiment) { this.#elapsed = at.experiment.elapsed; this.#duration = at.experiment.duration }
    if (at.finished) {
      this.#phase = at.phase === 'asking' ? 'asking' : this.#restPhase()
      this.#breathe()
    } else {
      this.#finished = false
      this.#phase = 'playing'
      this.#say(at.sentence, straight ? at.from : 0)
    }
    this.#emit()
  }

  /** 重讲这一步；正好刚开始讲，或者已经停下，就退回上一步。 */
  back(): void {
    if (this.#active < 0) return
    const fresh = this.#phase !== 'playing' || (this.#sentence === 0 && this.#sentenceMs < 1500)
    this.#breaks = []
    this.#begin(fresh ? Math.max(0, this.#active - 1) : this.#active)
    this.#emit()
  }

  /** 讲完以后从头再听一遍：板书一步步重新写出来。 */
  restart(): void {
    if (this.#order.length === 0) return
    this.#breaks = []
    this.#begin(0)
    this.#emit()
  }

  /** 从这一段的开头重新讲。后面讲过的先收起来，跟着重新写出来。 */
  replayFrom(segmentId: string): void {
    const index = this.#order.findIndex(({ segment }) => segment.id === segmentId)
    if (index < 0 || index >= this.#shown) return
    this.#breaks = []
    this.#only = this.#order[index]!.part
    this.#begin(index)
    this.#emit()
  }

  /** 不等了，直接进下一步。 */
  skip(): void {
    if (this.#phase !== 'playing' && this.#phase !== 'paused') return
    if (this.#sentence === -1) { this.#elapsed = this.#duration; this.#phase = 'playing'; this.#say(0); this.#emit(); return }
    this.#hush()
    this.#finish(true)
    this.#emit()
  }

  tick(dt: number): void {
    if (this.#onward() && (this.#rest += dt) >= BREATH_MS) { this.#next(); this.#emit() }
    if (this.#phase !== 'playing') return
    this.#sentenceMs += dt
    if (!this.#live) { this.#waited += dt; if (this.#waited > GATE_MS) this.#live = true }
    if (this.#live && !this.#drawing) this.#drawing = this.#speechDone || spokenOf(this.#sentences, this.#sentence, this.#heard, this.#sentenceMs, this.#rate) >= cueOf(this.#order[this.#active]?.step.do, this.#sentences)
    if (this.#drawing) this.#elapsed += dt
    if (this.#sentence === -1 && this.#elapsed >= this.#duration) { this.#say(0); this.#emit(); return }
    if (this.#speechDone && this.#elapsed >= this.#duration) {
      this.#rest += dt
      if (this.#rest >= GAP_MS) { this.#finish(false); this.#emit() }
    }
    for (const fn of this.#frames) fn()
  }

  dispose(): void { this.#hush(); this.#listeners.clear(); this.#frames.clear() }

  /** `keep`：后面已经上板的（插话的回答）留着，不收起来。 */
  #begin(index: number, keep = false): void {
    this.#sent = undefined
    const beat = this.#order[index]
    if (!beat) return
    this.#hush()
    if (beat.part !== this.#only) this.#only = undefined
    this.#flowing = false
    this.#active = index; this.#run ??= beat.key
    this.#shown = keep ? Math.max(this.#shown, index + 1) : index + 1
    const invite = this.#inviteAt(index)
    if (invite !== undefined) this.#held = beat.key
    else if (this.#held === beat.key) this.#held = undefined
    const guess = this.guessAt(index)
    this.#sentences = invite === undefined ? beatLines(beat, guess, this.#hooks.verdict) : linesOf(invite, saidIn(beat))
    this.#duration = this.#instant || invite !== undefined ? 0 : actionMs(beat.step.do, speechMs(aloudOf(beat.step.say), this.#rate))
    this.#elapsed = 0
    this.#drawing = false
    this.#finished = false
    this.#phase = invite === undefined ? 'playing' : 'guessing'
    // 还没猜就不算讲到这一步：关掉再打开，会重新问
    if (invite === undefined) this.#reached = { segmentId: beat.segment.id, step: beat.index }
    // 学生标完位置先看实验。-1 代表还没开讲，抵达那一帧才读差值和解释。
    this.#say(guess && beat.step.do?.type === 'physics' && this.#duration > 0 ? -1 : 0)
  }

  #inviteAt(index: number): string | undefined {
    return this.#offer && this.guessAt(index) === undefined ? inviteOf(this.#order[index]?.step.do) : undefined
  }

  /** 把某一步摆成「已经演完」的样子。 */
  #settle(index: number): void {
    const beat = this.#order[index]
    this.#hush()
    this.#active = index
    this.#sentences = beat ? beatLines(beat, this.guessAt(index), this.#hooks.verdict) : []
    this.#sentence = Math.max(0, this.#sentences.length - 1)
    this.#duration = 0
    this.#elapsed = Infinity
    this.#drawing = true
    this.#finished = true
    this.#speechDone = true
  }

  /** 这一句说到第几个字了。还没开口，就还在上次停的地方。 */
  #at(): number {
    const text = this.#sentences[this.#sentence]?.aloud ?? ''
    return this.#speechDone ? text.length : this.#spoke ? Math.max(this.#from, stoppedAt(text, this.#heard, this.#sentenceMs, this.#rate)) : this.#from
  }

  #say(index: number, from = 0): void {
    this.#hush()
    if (this.#reading && this.#phase === 'playing') { this.#finish(true); return }
    this.#sentence = index
    this.#sentenceMs = this.#heard = this.#from = 0
    this.#spoke = false
    this.#rest = this.#waited = 0
    this.#live = this.#speechDone = false
    if (index === -1) { this.#live = this.#drawing = true; return }
    const text = this.#sentences[index]?.aloud
    if (text === undefined) { this.#speechDone = true; this.#live = true; return }
    const next = (): void => { if (index + 1 < this.#sentences.length) { this.#say(index + 1) } else this.#speechDone = this.#live = true; this.#emit() }
    // 只剩个句号，就当这一句说完了：光念标点有的声音不出声，会被当成坏了
    if (from > 0 && !/[\p{L}\p{N}]/u.test(text.slice(from))) return next()
    /** 前面说过的算上，圈字的时机才对得上。 */
    const before = speechMs(text, this.#rate) * (from / (text.length || 1))
    this.#from = from; this.#sentenceMs = before
    this.#voice.prepare?.(this.#coming(index))
    this.#stopVoice = this.#voice.speak(text, { rate: this.#rate, from,
      onStart: () => { this.#live = true; this.#spoke = true; this.#sentenceMs = before; this.#emit() },
      onProgress: (at) => { this.#heard = Math.max(this.#heard, at) },
      onEnd: next,
      onFail: () => {
        this.#voice = silentVoice
        this.#hooks.onVoiceFail?.()
        this.#say(index, this.#at())
        this.#emit()
      },
    })
  }

  #coming(index: number): string[] {
    const beat = this.#order[this.#active]
    const flows = this.#pace === 'flow' && this.#only === undefined && this.#breaks.length === 0 && (beat?.step.do?.type !== 'ask' || this.#answered())
    return comingUp(this.#sentences.slice(index + 1), { waiting: this.#phase === 'guessing' ? beat : undefined, beat, next: this.#order[this.#shown], flows, invite: this.#inviteAt(this.#shown) })
  }

  #hush(): void { this.#stopVoice(); this.#stopVoice = () => {} }

  #finish(forced: boolean): void {
    const beat = this.#order[this.#active], first = !this.#finished
    this.#elapsed = Infinity
    this.#finished = true
    this.#speechDone = true
    if (!beat) return
    const next = this.#order[this.#shown]
    if (beat.step.do?.type === 'ask' && !this.#answered()) this.#phase = 'asking'
    else if (this.#breaks.length > 0 && next?.segment.id !== beat.segment.id && !goesOn(next, this.#breaks.at(-1))) { this.#phase = 'answered'; if (beat.segment.more) this.asked() }
    else if (next?.part !== beat.part) { this.#phase = this.#restPhase(); this.#breathe() }
    else if ((this.#pace === 'step' && !forced) || (first && isYours(beat))) this.#phase = 'paused'
    else this.#next()
  }

  #breathe(): void { this.#flowing = this.#only === undefined && !isYours(this.#order[this.#active]); this.#rest = 0 }
  /** 正停在两段中间，等一小会儿就往下讲。下一段来晚了，从它来的时候算起。 */
  #onward(): boolean {
    return this.#flowing && !this.#reading && this.#phase === 'part-end' && this.#pace === 'flow' && this.#sent === undefined && this.#order[this.#shown] !== undefined
  }

  #next(): void {
    // 退回去听回答以后，前面还空着一张图：先回到它那里
    const held = this.#held === undefined ? -1 : this.#order.findIndex(({ key }) => key === this.#held)
    if (held >= 0 && held < this.#active && this.#order[this.#shown]?.segment.kind !== 'answer') this.#begin(held, true)
    else if (this.#shown < this.#order.length) this.#begin(this.#shown)
    else this.#phase = this.#restPhase()
  }

  #yours(): boolean { return this.#finished && /^(?:paused|part-end)$/.test(this.#phase) && isYours(this.#order[this.#active]) }
  #answered(): boolean { return this.#order[this.#active]?.segment.reply !== undefined }
  #restPhase(): Phase { return restPhaseOf(this.#order, this.#active, this.#shown, this.#segments, this.#hooks.offline, this.#raised) }

  #snapshot(): PlayerView {
    const next = this.#order[this.#shown]
    const caption = this.#active < 0 ? '' : (this.#sentences[this.#sentence]?.text ?? '')
    return {
      phase: this.#phase, yours: this.#yours(), beats: this.#order.slice(0, this.#shown), active: this.#active, caption, halted: this.#breaks[0]?.key, speaking: (this.#phase === 'playing' || this.#phase === 'guessing') && this.#spoke && !this.#speechDone, comparingMark: this.#sentences[this.#sentence]?.comparingMark,
      hasNext: next !== undefined, answerNext: next?.segment.kind === 'answer' && next.index === 0, awaiting: this.#sent !== undefined, onward: this.#onward(), pace: this.#pace, rate: this.#rate, silent: this.#voice.silent, reading: this.#reading, since: this.#since,
    }
  }

  #emit(): void {
    if (this.#run) { this.#since = this.#run; this.#run = undefined }
    if (this.#reached) { const at = this.#reached; this.#reached = undefined; this.#hooks.onCursor?.(at, this.#rate) }
    this.#view = this.#snapshot()
    for (const fn of this.#listeners) fn()
    for (const fn of this.#frames) fn()
  }
}
