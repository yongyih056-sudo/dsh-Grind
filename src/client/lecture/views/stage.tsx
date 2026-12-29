/** 一个会话的白板：读数据、管播放器和声音，把开课表单、白板和控制条拼起来。 */
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { verdictText } from '../../../model/lecture/guess.js'
import { pending } from '../../../model/lecture/pending.js'
import { pausesOf } from '../../../model/lecture/pauses.js'
import type { Circled, Locale } from '../../../model/lecture/types.js'
import type { LectureApi, StateReply } from '../api.js'
import { useClock } from '../clock.js'
import { deskOf } from '../desk.js'
import { foldBoard } from '../fold.js'
import { LecturePlayer } from '../player.js'
import { setBoardPrefs, useBoardPrefs } from '../prefs.js'
import { useLocale, useText } from '../text.js'
import { PASSING } from '../cloud-voice.js'
import { chosenVoice, silentVoice, warmVoices } from '../voice.js'
import type { Voice } from '../voice.js'
import { Icon } from '../../ui/icons.js'
import { visibleTrial } from '../experiment/frame.js'
import { Board } from './board.js'
import { Controls } from './controls.js'
import { useEfforts } from './effort.js'
import type { ControlsProps, QuestionState } from './controls.js'
import type { EndProps } from './hero.js'
import { ringsOf } from './pen.js'
import type { Picked } from './pen.js'
import { useKeys } from './keys.js'
import { QuoteButton } from './quote.js'
import type { Quoted } from './quote.js'
import { RetellDock } from './retell.js'
import { useRetell } from './retell-state.js'
import { VoicePick } from './voices.js'
import { Preparing } from './waiting.js'
import { Hero, Opening } from '../../ui/hero.js'
import { visibleInterval } from '../../visibility.js'

interface Prefill { readonly topic: string; readonly background: string }

function StartForm({ prefill, starting, onStart }: { readonly prefill: Prefill | undefined; readonly starting: boolean; readonly onStart: (topic: string, background: string) => Promise<void> }): ReactNode {
  const copy = useText()
  const [topic, setTopic] = useState(prefill?.topic ?? '')
  const [background, setBackground] = useState(prefill?.background ?? '')
  const [sending, setBusy] = useState(false)
  const busy = sending || starting
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (!topic.trim() || busy) return
    setBusy(true)
    try { await onStart(topic.trim(), background.trim()) } finally { setBusy(false) }
  }
  return (
    <Hero topic={topic} title={copy.startTitle} say={copy.startHint}>
      <form className="dt2-wb-start" data-dt2-wb-start="" onSubmit={(event) => { void submit(event) }}>
        <label className="dt2-wb-field">{copy.topic}<input className="dt2-input" name="topic" value={topic} maxLength={300} placeholder={copy.topicPlaceholder} onChange={(event) => setTopic(event.target.value)} /></label>
        <label className="dt2-wb-field">{copy.background}<input className="dt2-input" name="background" value={background} maxLength={500} placeholder={copy.backgroundPlaceholder} onChange={(event) => setBackground(event.target.value)} /></label>
        <button type="submit" className="dt2-btn dt2-btn-accent dt2-btn-lg" disabled={busy || !topic.trim()}>{busy ? copy.starting : copy.start}</button>
      </form>
    </Hero>
  )
}

export interface StageProps {
  readonly api: LectureApi
  /** 宿主推来的数字，变了就说明对话有动静，重新读一次。 */
  readonly signal?: number | undefined
  /** 这个主题已经做过复习考试时，开课表单先填好它的主题和背景。 */
  readonly prefill?: Prefill | undefined
  readonly onStarted?: () => void
  /** 讲完以后去复习考试，或者回主页。 */
  readonly onReview?: () => void
  readonly onHome?: () => void
  /** 外面已经替学习者点了开始，正在等结果；没成功时 `startFailed`。 */
  readonly starting?: boolean
  readonly startFailed?: boolean
  readonly onChat?: (() => void) | undefined
  /** 等备课时可以去看试听课。 */
  readonly onSample?: (() => void) | undefined
  /** 一门课里的一节：讲完时的说法，还有讲完了告诉外面一声。 */
  readonly end?: EndProps['end']
  readonly check?: EndProps['check']
  readonly onFinished?: () => void
  /** 打开时先翻到这一段看，不改讲到哪了。 */
  readonly look?: string | null
  /** 从别处带来的一个问题，打开白板就替学习者举手问出去。 */
  readonly ask?: string | null
  /** 这个问题是请导师补讲第几个知识点。 */
  readonly askPoint?: number | null
  readonly onAsked?: () => void
  /** 这就是试听课：打开就讲，讲到 `handStep` 时提示举手，讲完只有一个去处。 */
  readonly sample?: { readonly handStep: string; readonly from: 'home' | 'study' }
  /** 讲完能存成文件发给别人。这是后台认的编号。 */
  readonly shareKey?: string | undefined
  /** 设置面板里多加的一块。 */
  readonly tune?: ControlsProps['tune']
  /** 一门课里选的学法。自己讲一遍的，讲完时先请人来讲。 */
  readonly learn?: string | undefined
  /** 排课时说好这一节要学的几点，课后笔记里用。 */
  readonly points?: readonly string[] | undefined
  /** 这一节要弄清的那个问题。等导师备课时先摆出来。 */
  readonly puzzle?: string | undefined
  /** 这就是存下来的那个文件：没有导师在，不能举手，也不找图。 */
  readonly shared?: boolean
  /** 重讲以前的那一遍：只能回看。 */
  readonly past?: boolean
}

/** 停在这几处，接下来是导师自己开口，不经过播放按钮。 */
const SPEAKS_NEXT = /^(interrupted|asking|guessing|answered)$/

export function Stage({ api, signal, prefill, onStarted, onReview, onHome, starting = false, startFailed = false, onChat, onSample, end, check, onFinished, look = null, ask = null, askPoint = null, onAsked, sample, shareKey, tune, learn, points, puzzle, shared = false, past = false }: StageProps): ReactNode {
  const still = shared || past
  const copy = useText()
  const locale = useLocale()
  const [reply, setReply] = useState<StateReply | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  // 用不了语音、语音断了一下，只是知会一声，看到就够了；别的提示要学习者处理，一直留着
  useEffect(() => {
    if (notice !== copy.noVoice && !PASSING.some((problem) => notice === copy.cloudTrouble[problem])) return undefined
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice, copy])
  const [picking, setPicking] = useState(false)
  const [question, setQuestion] = useState<QuestionState>('typing')
  /** 手里拿着笔，和刚圈住的那一处。`missed`：刚才那一笔什么都没圈到。 */
  const [pen, setPen] = useState(false)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [missed, setMissed] = useState(false)
  /** 选中的不在板书上（标题、导师正在说的话），描不了圈，只引用这几个字。 */
  const [quoted, setQuoted] = useState<string | null>(null)
  const root = useRef<HTMLDivElement | null>(null)
  const voice = useRef<{ locale: Locale; voice: Voice | undefined } | null>(null)
  const { voice: choice, trying, sound } = useBoardPrefs()
  /** 这堂课用哪种语言讲。界面换了语言，导师说的话还是原来的。 */
  const spoken = useRef(locale)
  const tickets = useRef({ next: 0, applied: 0 })

  /** 请求可能乱序返回，只认更晚发出的那一次。 */
  const run = useCallback(async (task: () => Promise<StateReply>): Promise<boolean> => {
    const ticket = (tickets.current.next += 1)
    const result = await task()
    if (ticket < tickets.current.applied) return true
    tickets.current.applied = ticket
    setReply(result)
    setLoadFailed(false)
    return true
  }, [])
  const act = useCallback(async (task: () => Promise<StateReply>): Promise<boolean> => {
    setNotice(null)
    try { return await run(task) } catch { setNotice(copy.failed); return false }
  }, [copy.failed, run])

  const offline = still || sample !== undefined
  /** 按住快进时，平常是几倍速。 */
  const usual = useRef<number | null>(null)
  const player = useMemo(() => new LecturePlayer({
    offline,
    // 进度没报上去不影响听课，下一步会再报
    onCursor: (cursor, rate) => { run(() => api.cursor(cursor, usual.current ?? rate)).catch(() => undefined) },
    onAnchor: (id, anchor) => { run(() => api.anchor(id, anchor)).catch(() => undefined) },
    // 没记上也不影响这一次，只是下回打开会再问
    onGuess: (id, target, guess) => { run(() => api.guess(id, target, guess)).catch(() => undefined) },
    verdict: (action, guess) => verdictText(action, guess, spoken.current),
    onVoiceFail: () => { voice.current = voice.current && { ...voice.current, voice: undefined }; setNotice(copy.noVoice) },
  }), [api, copy.noVoice, run, offline])
  useEffect(() => {
    player.setInstant(matchMedia('(prefers-reduced-motion: reduce)').matches)
    return () => { voice.current?.voice?.dispose?.(); player.dispose() }
  }, [player])
  // 遇到能先猜的图，停不停下来请他试，由他在设置里定。学法不拦：选了听老师讲，也照样请
  const offer = trying !== 'listen'
  useEffect(() => player.setOffer(offer), [player, offer])
  // 语音列表来晚了：把「没有语音」的结论作废，下次点播放时重新找
  useEffect(() => warmVoices(() => { if (voice.current && !voice.current.voice) voice.current = null }), [])
  const view = useSyncExternalStore(player.subscribe, player.getView, player.getView)

  const refresh = useCallback(() => { run(() => api.state()).catch(() => setLoadFailed(true)) }, [api, run])
  useEffect(refresh, [refresh, signal, starting])
  const running = reply?.tutorRunning === true
  // 推送是主要途径，轮询只兜底：导师在忙时 3 秒一次，平时 15 秒一次
  useEffect(() => {
    if (!reply?.view) return undefined
    return visibleInterval(refresh, running ? 3000 : 15_000)
  }, [refresh, running, reply?.view === null])

  const lecture = reply?.view
  const waitingAnswer = useMemo(() => !offline && !!lecture && pending(lecture).ids.length > 0, [lecture, offline])
  spoken.current = lecture?.lecture.locale ?? locale
  const pauses = useMemo(() => (lecture && !shared ? pausesOf(lecture) : []), [lecture, shared])
  useEffect(() => { if (lecture) player.load(lecture.segments, lecture.lecture.cursor, lecture.lecture.raised) }, [player, lecture])
  useClock(player, view.phase === 'playing' || view.onward)

  /** 先记下「已经在问」，回答再快也认得出来。没发成就留在输入框，写好的话还在。 */
  const send = async (text: string, circled?: Circled, known?: boolean, point?: number): Promise<void> => {
    player.asked()
    const trial = !known ? visibleTrial(root.current, circled?.at) : undefined
    if (await act(() => trial ? api.question(text, circled, known, point, trial) : api.question(text, circled, known, point))) { setQuestion('sent'); setPen(false) }
    else { player.asked(false); setQuestion('typing') }
  }
  /** 板上的按钮替学习者举手问一句，不用再打开输入框。问的都是记下来过的：猜偏的那张图、小测里答错的题。 */
  const askFor = (text: string, point?: number): void => { player.interrupt(); setPicked(null); setQuestion('sent'); void send(text, undefined, true, point) }
  /** 拿起笔：讲课停下来等着，在板上圈哪就问哪。 */
  const takePen = (): void => { player.interrupt(); setPicked(null); setQuoted(null); setMissed(false); setPen(true); root.current?.focus({ preventScroll: true }) }
  /** 选中了几个字点「问这段」：和圈好了一样，等着写问题。 */
  const takeQuote = ({ circled, words }: Quoted): void => { player.interrupt(); setMissed(false); setPicked(circled ? { circled, raw: [], quoted: true } : null); setQuoted(circled ? null : words); setPen(true) }
  const efforts = useEfforts(api, view.phase === 'interrupted' && question === 'typing')
  const finished = view.phase === 'done'
  useEffect(() => { if (finished) onFinished?.() }, [finished])
  const canAsk = ask !== null && view.active >= 0
  useEffect(() => {
    if (!canAsk) return
    askFor(ask, askPoint ?? undefined)
    onAsked?.()
  }, [canAsk])

  // 提问发出去以后，导师停下来却没在白板上回答，就提示去看对话
  useEffect(() => { if (view.phase !== 'interrupted') { setQuestion('typing'); setPen(false); setPicked(null); setQuoted(null) } }, [view.phase])
  useEffect(() => {
    if (question !== 'sent' || running) return undefined
    const timer = setTimeout(() => setQuestion('unanswered'), 2500)
    return () => clearTimeout(timer)
  }, [question, running])

  const applyVoice = async (on: boolean): Promise<void> => {
    if (!on || !lecture) { player.setVoice(silentVoice); return }
    const want = lecture.lecture.locale
    if (voice.current?.locale !== want) {
      voice.current?.voice?.dispose?.()
      voice.current = { locale: want, voice: await chosenVoice(want, choice, (problem) => setNotice(copy.cloudTrouble[problem])) }
      if (!voice.current.voice) setNotice(copy.noVoice)
    }
    player.setVoice(voice.current.voice ?? silentVoice)
  }
  // 重新进来没点过播放，直接举手问、答题：老师的回应是自己开讲的，得先把声音备好，不然是哑的
  const readying = SPEAKS_NEXT.test(view.phase)
  useEffect(() => { if (readying && sound && !voice.current) void applyVoice(true) }, [readying])
  // 换了人来讲：正在讲就从这一句起换过来
  const lastChoice = useRef(choice)
  useEffect(() => {
    if (lastChoice.current === choice) return
    lastChoice.current = choice
    voice.current?.voice?.dispose?.()
    voice.current = null
    if (view.active >= 0) void applyVoice(sound)
  }, [choice])
  /** 不在讲课的时候念一句：导师听完说的话，和它当时是怎么讲的。 */
  const speak = (text: string, onEnd: () => void): (() => void) => {
    let stop = (): void => undefined
    let over = false
    const say = (by: Voice): void => { stop = by.speak(text, { rate: view.rate, onStart: () => undefined, onProgress: () => undefined, onEnd, onFail: () => { if (!over) say(silentVoice) } }) }
    void applyVoice(sound).then(() => { if (!over) say(sound ? voice.current?.voice ?? silentVoice : silentVoice) })
    return () => { over = true; stop() }
  }
  const retell = useRetell({ api, act, lecture, running, speak })
  const talking = retell?.on === true && view.phase === 'done' ? retell : undefined
  // 轮到学习者讲：板书收起来，面前只摆几张图和数据。上一遍没讲清的、已经指着讲过的，一定摆上
  const laying = talking?.stage === 'tell'
  const wanted = laying ? [...talking.gaps.map(({ shown }) => shown?.at), ...talking.lines.map(({ circled }) => circled?.at)].filter((at) => at !== undefined).join() : ''
  const desk = useMemo(() => (laying ? deskOf(foldBoard(view.beats), (at) => wanted.split(',').includes(at)) : null), [laying, view.beats, wanted])
  const play = (): void => { void applyVoice(sound).then(() => player.play()) }
  const replay = (): void => { void applyVoice(sound).then(() => player.restart()) }
  // 试听课是点了「试听一下」进来的，不用再点一次播放
  const autoplay = sample !== undefined && view.phase === 'ready'
  useEffect(() => { if (autoplay) play() }, [autoplay])
  /** 两段中间手一动，就是还想看看，不往下讲了。 */
  const stay = (): void => { if (view.onward) player.pause() }
  const [calledAt, setCalledAt] = useState<number | null>(null)
  const onKeyDown = (event: KeyboardEvent): void => {
    if (talking) { if (event.key === 'Escape' && !event.nativeEvent.isComposing) { event.stopPropagation(); talking.close() } return }
    if (event.key === 'Escape' && pen) { event.stopPropagation(); player.resume() }
  }
  const { fast, press } = useKeys({ root, player, blocked: pen || talking !== undefined || view.active < 0, play, usual })

  const opening = <div className="dt2-wb-stage"><Opening say={copy.opening} /></div>
  if (!reply) return loadFailed ? <Hero topic={prefill?.topic ?? ''} title={copy.loadFailed} say={copy.loadFailedHint}><button type="button" className="dt2-btn dt2-btn-accent" onClick={refresh}>{copy.retry}</button></Hero> : opening
  if (!lecture) {
    return (
      <div className="dt2-wb-stage">
        <StartForm prefill={prefill} starting={starting} onStart={async (topic, background) => { if (await act(() => api.start({ topic, locale, ...(background ? { background } : {}) }))) onStarted?.() }} />
        {(notice || startFailed) && <p className="dt2-wb-notice" role="alert">{notice ?? copy.failed}</p>}
      </div>
    )
  }
  if (view.phase === 'empty') {
    // 课读到了，只是还没装进播放器：这一眼不能说「导师停下了」
    if (lecture.segments.length > 0) return opening
    if (running) return <Preparing topic={lecture.lecture.topic} since={calledAt ?? Date.parse(lecture.lecture.requestedAt ?? lecture.lecture.createdAt)} brief={points && { ask: puzzle, points }} onSample={onSample} />
    return (
      <Hero topic={lecture.lecture.topic} say={reply.prompted === false ? copy.noAgent : copy.idle} data-dt2-wb-phase="empty">
        <div className="dt2-row">
          <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-wb-act="call-again" onClick={() => { setCalledAt(Date.now()); void act(() => api.more()) }}>{copy.callAgain}</button>
          {onChat && <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-wb-act="open-chat" onClick={onChat}>{copy.openChat}</button>}
        </div>
        {notice && <p className="dt2-error" role="alert">{notice}</p>}
      </Hero>
    )
  }
  /** 正讲的这一步没画出来，导师也还没补画过。补画的那份回答不记问的是什么，别的提问都记。 */
  const here = view.beats[view.active]
  const blank = here?.segment.lost?.includes(here.index) === true && !lecture.segments.some(({ kind, anchor, question: about, circled, correction }) => kind === 'answer' && anchor === here.key && !about && !circled && !correction)
  const toggleSound = (): void => {
    // 重新打开声音时再试一次语音，说不定刚才只是暂时用不了
    if (!sound) voice.current = null
    setBoardPrefs({ sound: !sound })
    setNotice(null)
    void applyVoice(!sound)
  }
  if (view.active < 0) {
    if (sample) return <div className="dt2-wb-stage" />
    return (
      <div className="dt2-wb-stage">
        <Hero topic={lecture.lecture.topic} say={shared ? copy.sharedReady : copy.ready} data-dt2-wb-phase={view.phase}>
          <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-wb-act="play" onClick={play}><Icon name="play" />{copy.play}</button>
          <button type="button" className="dt2-btn dt2-btn-quiet dt2-hero-sound" aria-pressed={sound} onClick={toggleSound}><Icon name={sound ? 'sound' : 'mute'} size={16} />{sound ? copy.withSound : copy.withoutSound}</button>
          {sound && (picking ? <div className="dt2-hero-voice"><VoicePick locale={lecture.lecture.locale} ownOnly={shared} /></div> : <button type="button" className="dt2-btn-link" data-dt2-wb-act="change-voice" onClick={() => setPicking(true)}>{copy.changeVoice}</button>)}
        </Hero>
        {notice && <p className="dt2-wb-notice" role="alert">{notice}</p>}
      </div>
    )
  }
  return (
    <div ref={root} className="dt2-wb-stage" tabIndex={-1} onKeyDown={onKeyDown} onPointerDownCapture={stay} onWheelCapture={stay} data-fast={fast ?? undefined} {...press}>
      {fast !== null && <p className="dt2-wb-fast" role="status">{copy.fast(fast)}</p>}
      <Board player={player} view={view} notice={notice} onReview={onReview} onHome={onHome} onReplay={replay} look={look} onHear={(id) => { void applyVoice(sound).then(() => player.replayFrom(id)) }} end={end} sample={sample?.from} shared={shared} share={shareKey === undefined ? undefined : { lessonKey: shareKey, title: lecture.lecture.topic }} onReply={async (id, text) => { await act(() => api.reply(id, text)) }} onAsk={still || sample ? undefined : (text) => askFor(text)}
        pauses={pauses} check={check} retell={retell} tell={learn === 'tell'} points={points} talk={talking && { covered: talking.covered, goto: talking.goto, desk: talking.covered ? desk : null, at: talking.draft.spot?.circled.at }}
        onCircle={talking ? (talking.stage === 'tell' ? talking.point : undefined) : pen && view.phase === 'interrupted' ? (next) => { setMissed(next === null); if (next) { setPicked(next); setQuoted(null) } } : undefined} rings={talking ? talking.rings : ringsOf(lecture, view, picked, question === 'sent', running)} />
      {talking ? <RetellDock side={talking} desk={desk !== null} inCourse={end !== undefined} /> : <Controls
        player={player} view={view} tutorRunning={running} waitingAnswer={waitingAnswer} sound={sound} locale={lecture.lecture.locale} question={question} onPlay={play}
        onSound={toggleSound}
        // 「讲深一点」是听懂了才问的，不算没懂的地方
        onAsk={(text) => send(pen && quoted !== null ? copy.quoteAsk(quoted, text) : text, pen ? picked?.circled : undefined, !pen && text === copy.ways.at(-1)![1])}
        efforts={efforts} lost={blank} onRedraw={still || sample ? undefined : () => askFor(copy.redrawAsk)}
        pen={still ? undefined : { on: pen, words: picked?.circled.words ?? quoted ?? undefined, quoted: picked ? picked.quoted === true : quoted !== null, missed, start: takePen, stop: () => { setPen(false); setPicked(null); setQuoted(null) } }}
        onMore={() => { void act(() => api.more()) }}
        onChat={onChat} handStep={sample?.handStep} shared={shared} still={still} tune={tune}
      />}
      {!still && !talking && !pen && (view.phase !== 'interrupted' || question === 'typing') && <QuoteButton root={root} onQuote={takeQuote} />}
    </div>
  )
}
