/** 白板下沿的控制台：导师正在说的话、播放、举手提问。节奏、语速和声音收在一个小面板里。 */
import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { AnswerRow } from '../../ui/answer.js'
import { Icon } from '../../ui/icons.js'
import { GlassSwitch } from '../../ui/glass.js'
import { PlainSwitch } from '../../ui/plain.js'
import { TutorFace, TutorReaction } from '../../ui/tutor.js'
import type { Locale, Segment } from '../../../model/lecture/types.js'
import type { LecturePlayer, PlayerView } from '../player.js'
import { BREATH_MS } from '../playing.js'
import { CMU, localFonts, setBoardPrefs, SIZES, SYSTEM, TRYING, useBoardPrefs } from '../prefs.js'
import { Line, LineWithTerms, termPattern } from '../../ui/words.js'
import { useLocale, useText } from '../text.js'
import { setPicturesOn, usePicturesOn } from '../pictures.js'
import { CircleCaption, CirclePanel } from './circle.js'
import type { PenState } from './circle.js'
import type { AskEffortReply } from '../../../model/own-model.js'
import { EffortPick } from './effort.js'
import { VoicePick } from './voices.js'
import { WaitedHere } from './waiting.js'

export type QuestionState = 'typing' | 'sent' | 'unanswered'
export interface ControlsProps {
  readonly player: LecturePlayer
  readonly view: PlayerView
  readonly tutorRunning: boolean
  readonly waitingAnswer?: boolean
  readonly sound: boolean
  /** 这堂课用哪种语言讲，决定列哪些声音。 */
  readonly locale: Locale
  readonly question: QuestionState
  /** 圈一下就问。没有导师在的地方不给。 */
  readonly pen?: PenState | undefined
  readonly onPlay: () => void
  readonly onSound: () => void
  readonly onAsk: (text: string) => Promise<void>
  /** 举手提问能选哪几档推理等级。 */
  readonly efforts?: AskEffortReply | undefined
  readonly onMore: () => void
  /** 这一步少了画面，还没补上。 */
  readonly lost?: boolean
  /** 请导师重画。没有导师在的地方不给。 */
  readonly onRedraw?: (() => void) | undefined
  /** 打开旁边的对话。右侧栏里没有这一栏，就不给。 */
  readonly onChat?: (() => void) | undefined
  /** 试听课讲到举手这一步：让「举手提问」亮一下。 */
  readonly handStep?: string | undefined
  /** 存下来的文件里没有导师在：不能举手，也不找图。 */
  readonly shared?: boolean
  /** 只能回看：不能举手，也没有准备好的问话。 */
  readonly still?: boolean
  /** 外面加进设置面板的一块，放在最前面。一门课里用它换讲法和学法。 */
  readonly tune?: { readonly body: ReactNode } | undefined
}

const RATES = [0.8, 1, 1.25, 1.5, 2]

/** 白板的字体和大小。列出来的都是这台机器上真有的，没有想要的就自己填名字。 */
function Type(): ReactNode {
  const copy = useText()
  const { font, size } = useBoardPrefs()
  const fonts = [{ value: CMU, label: copy.fontCmu }, { value: SYSTEM, label: copy.fontSystem }, ...localFonts()]
  const known = fonts.some(({ value }) => value === font)
  const [own, setOwn] = useState(!known)
  return (
    <>
      <div className="dt2-wb-pop-row">{copy.size}
        <div className="dt2-seg" data-of="3" data-at={SIZES.indexOf(size)}>
          {SIZES.map((value) => <button key={value} type="button" className="dt2-seg-item" aria-pressed={size === value} data-dt2-size={value} onClick={() => setBoardPrefs({ size: value })}>{copy.sizes[value]}</button>)}
        </div>
      </div>
      <label className="dt2-wb-pop-row">{copy.font}
        <select className="dt2-input" data-dt2-font="" value={own ? '' : font} onChange={({ target: { value } }) => { setOwn(value === ''); if (value) setBoardPrefs({ font: value }) }}>
          {fonts.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          <option value="">{copy.fontOwn}</option>
        </select>
        {own && <input className="dt2-input" aria-label={copy.fontOwn} placeholder={copy.fontOwnHint} defaultValue={known ? '' : font} maxLength={60} onChange={({ target: { value } }) => setBoardPrefs({ font: value.trim() || CMU })} />}
      </label>
    </>
  )
}

/** 导师能不能去网上找图。这是给以后的课定的，已经贴上的图不受影响。 */
function Photos(): ReactNode {
  const copy = useText()
  const on = usePicturesOn()
  if (on === null) return null
  return (
    <div className="dt2-wb-pop-row">{copy.photos}
      <div className="dt2-seg" data-at={on ? 0 : 1}>
        {([true, false] as const).map((value) => <button key={String(value)} type="button" className="dt2-seg-item" aria-pressed={on === value} data-dt2-photos={value ? 'on' : 'off'} onClick={() => { void setPicturesOn(value) }}>{value ? copy.photosOn : copy.photosOff}</button>)}
      </div>
      <small>{copy.photosHint}</small>
    </div>
  )
}

export function Tune({ player, view, sound, locale, onSound, shared = false, tune }: Pick<ControlsProps, 'player' | 'view' | 'sound' | 'locale' | 'onSound' | 'shared' | 'tune'>): ReactNode {
  const copy = useText()
  const [open, setOpen] = useState(false)
  const look = useLocale()
  const { trying } = useBoardPrefs()
  const root = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open) return undefined
    const away = (event: PointerEvent): void => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    const escape = (event: globalThis.KeyboardEvent): void => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape) }
  }, [open])
  return (
    <div ref={root} className="dt2-wb-tune">
      <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-wb-act="tune" aria-expanded={open} aria-label={copy.tune} title={copy.tune} onClick={() => setOpen(!open)}><Icon name={sound ? 'tune' : 'mute'} /></button>
      {open && (
        <div className="dt2-wb-pop" role="group" aria-label={copy.tune}>
          {tune && <div className="dt2-wb-pop-row">{tune.body}</div>}
          <div className="dt2-wb-pop-row">{copy.sound}
            <div className="dt2-seg" data-at={sound ? 0 : 1}>
              <button type="button" className="dt2-seg-item" aria-pressed={sound} onClick={() => { if (!sound) onSound() }}><Icon name="sound" size={16} />{copy.soundOn}</button>
              <button type="button" className="dt2-seg-item" aria-pressed={!sound} onClick={() => { if (sound) onSound() }}><Icon name="mute" size={16} />{copy.soundOff}</button>
            </div>
          </div>
          {sound && <VoicePick locale={locale} ownOnly={shared} />}
          <div className="dt2-wb-pop-row">{copy.pace}
            <div className="dt2-seg" data-at={view.pace === 'step' ? 1 : 0}>
              {(['flow', 'step'] as const).map((pace) => <button key={pace} type="button" className="dt2-seg-item" aria-pressed={view.pace === pace} onClick={() => player.setPace(pace)}>{copy[pace]}</button>)}
            </div>
          </div>
          <div className="dt2-wb-pop-row">{copy.speed}
            <div className="dt2-wb-rates">{RATES.map((rate) => <button key={rate} type="button" className="dt2-btn dt2-btn-quiet" aria-pressed={view.rate === rate} onClick={() => player.setRate(rate)}>{rate}×</button>)}</div>
          </div>
          <div className="dt2-wb-pop-row">{copy.trying}
            <div className="dt2-seg" data-of="3" data-at={TRYING.indexOf(trying)}>
              {TRYING.map((way) => <button key={way} type="button" className="dt2-seg-item" aria-pressed={trying === way} data-dt2-trying={way} onClick={() => setBoardPrefs({ trying: way })}>{copy.tryings[way]}</button>)}
            </div>
          </div>
          <Type />
          <div className="dt2-wb-pop-row"><PlainSwitch locale={look} /></div>
          {!shared && <div className="dt2-wb-pop-row"><GlassSwitch locale={look} /></div>}
          {!shared && <Photos />}
        </div>
      )}
    </div>
  )
}

/** 这一段出了题，还没答。 */
const owing = ({ reply, steps }: Segment): boolean => reply === undefined && steps.some((step) => step.do?.type === 'ask')
const PURPOSE = /有什么用|有啥用|good for/i

export function Controls(props: ControlsProps): ReactNode {
  const { player, view, tutorRunning, question, onPlay, onAsk, onMore, lost = false, onRedraw, onChat, handStep, pen, shared = false, still = shared } = props
  const copy = useText()
  const [busy, setBusy] = useState(false)
  const ask = async (text: string): Promise<void> => { setBusy(true); try { await onAsk(text) } finally { setBusy(false) } }
  const { phase } = view
  const beat = view.beats[view.active]
  const parts = [...new Set(view.beats.map(({ part }) => part))]
  const started = view.active >= 0
  /** 准备好的几句问话，问过的不再列。这一段还有题没答，就先列上一段的，免得把答案说出来；问「有什么用」的漏不了，照列。 */
  const asked = new Set(view.beats.map(({ segment }) => segment.question))
  const lessons = view.beats.flatMap(({ segment }, i) => (i <= view.active && segment.kind === 'lesson' ? [segment] : []))
  const [here, settled] = [lessons.at(-1), lessons.findLast((segment) => !owing(segment))]
  const wonders = [...new Set([...(settled?.wonder ?? []), ...(here?.wonder ?? []).filter((text) => here === settled || PURPOSE.test(text))])].filter((text) => !asked.has(text))
  /** 这一节的新词。字幕里说到了就能点，点开时先停下来等人看完。 */
  const words = view.beats.findLast(({ segment }) => segment.card)?.segment.card?.words ?? []
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => { if (phase === 'playing') setPicked(null) }, [phase])
  const meaning = words.find(({ word }) => word === picked)
  const tap = (word: string): void => { player.pause(); setPicked(word === picked ? null : word) }
  /** 已经从导师嘴里说出来过的那几个。没讲到的不提前露出来。 */
  const met = words.filter(({ word }) => { const said = termPattern([word]); return said !== null && view.beats.some(({ segment, index }, i) => i <= view.active && !player.heldAt(i) && said.test(segment.steps[index]?.say ?? '')) })
  const asking = phase === 'interrupted'
  const circling = asking && question === 'typing' && pen?.on ? pen : undefined
  const waitingNext = phase === 'part-end' && !view.hasNext && tutorRunning
  /** 刚写的那句话导师还在看。下一段备好了就先往下听，不用干等。 */
  const reading = phase === 'part-end' && view.awaiting && tutorRunning
  /** 先给了准话，下半截还在写。 */
  const more = phase === 'answered' && view.awaiting && tutorRunning
  const retry = !still && !tutorRunning && props.waitingAnswer
  const mood = phase === 'playing' ? 'talk' : waitingNext || reading || more || (asking && question === 'sent') ? 'think' : 'calm'
  /** 学习者问了一句：等回答时她在想，刚开口回答时她听懂了，讲到第二步就换回小头像。自己改口的那种不算。 */
  const reaction = asking && question === 'sent' ? 'think' : !asking && beat?.segment.kind === 'answer' && !beat.segment.correction && beat.index === 0 && phase === 'playing' ? 'aha' : undefined

  /** 每个时刻只有一个最该点的按钮。 */
  const main = (): ReactNode => {
    if (phase === 'answered') return <>
      {retry && <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-wb-act="more" onClick={onMore}>{copy.resumeAnswer}</button>}
      <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-wb-act="resume" onClick={onPlay}>{copy.resume}</button>
    </>
    if (phase === 'asking' || phase === 'guessing' || phase === 'done' || waitingNext) return null
    if (phase === 'part-end') {
      return view.hasNext
        ? (
            <>
              <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-onward={view.onward ? '' : undefined} style={{ '--breath': `${BREATH_MS}ms` } as CSSProperties} data-dt2-wb-act="next-part" onClick={onPlay}>{copy.nextPart}<Icon name="forward" /></button>
              {view.onward && <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-wb-act="hold" onClick={() => player.pause()}>{copy.holdHere}</button>}
            </>
          )
        : <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-wb-act="more" onClick={onMore}>{retry ? copy.resumeAnswer : copy.askPrep}</button>
    }
    const playing = phase === 'playing'
    return (
      <>
        <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-wb-act="back" title={copy.keys.back} aria-label={copy.back} onClick={() => player.back()}><Icon name="prev" /></button>
        <button type="button" className={playing ? 'dt2-btn dt2-wb-round dt2-wb-pause' : 'dt2-btn dt2-btn-accent dt2-wb-round'} data-dt2-wb-act={playing ? 'pause' : 'play'} title={playing ? copy.keys.pause : copy.keys.play} aria-label={playing ? copy.pause : copy.resumePlay} onClick={playing ? () => player.pause() : onPlay}><Icon name={playing ? 'pause' : 'play'} size={22} /></button>
        <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-wb-act="skip" title={copy.keys.skip} aria-label={copy.skip} onClick={() => player.skip()}><Icon name="next" /></button>
      </>
    )
  }
  const comparing = beat?.step.do?.type === 'physics' && player.guessAt(view.active) && (view.comparingMark || !view.caption)
  const guide = props.locale === 'zh' ? '看橙色标记和物体的位置。' : 'Compare your orange mark with the object.'
  const caption = asking ? { typing: copy.listening, sent: copy.thinking, unanswered: copy.inChat }[question]
    : phase === 'asking' ? copy.askFirst : phase === 'guessing' ? copy.turnFirst : reading ? (view.hasNext ? copy.readingYours : copy.readingOnly) : waitingNext ? copy.preparingNext : more ? copy.moreComing : phase === 'paused' && view.answerNext ? copy.answerReady : comparing ? guide : view.caption

  return (
    <footer className="dt2-wb-dock" data-dt2-wb-phase={phase}>
      {beat && !asking && <div className="dt2-wb-steps" aria-hidden="true">{beat.segment.steps.map((_, i) => <i key={i} data-on={i <= beat.index ? '' : undefined} />)}</div>}
      {/* 讲完以后，板上的结尾卡已经说了，这里不再说一遍 */}
      {(phase !== 'done' || asking) && (
        <div className="dt2-wb-say">
          {reaction ? <TutorReaction kind={reaction} /> : <TutorFace mood={mood} size={36} />}
          {!asking && !reading && !waitingNext && beat?.segment.kind !== 'answer' && <p className="dt2-lab-trying" role="status">{props.locale === 'zh' ? '正在用你调的条件。点「回到板书」就能恢复原题。' : 'Trying your settings. Restore the lesson to see the original setup.'}</p>}
          <p className="dt2-wb-caption" aria-live="polite" data-quiet={caption === view.caption || circling?.words !== undefined ? undefined : ''}>{circling ? <CircleCaption pen={circling} />
            : <LineWithTerms text={caption} words={caption === view.caption ? words.map(({ word }) => word) : []} open={picked} tip={copy.termTip} onTap={tap} />}{asking && question === 'sent' && <> <WaitedHere /></>}</p>
        </div>
      )}
      {/* 照实说，不让人以为是自己漏看了 */}
      {lost && !asking && phase !== 'done' && <p className="dt2-wb-lost" role="status" data-dt2-wb-lost=""><Icon name="alert" size={15} />{copy.lostStep}{onRedraw && <button type="button" className="dt2-chip" disabled={busy} data-dt2-wb-act="redraw" onClick={onRedraw}>{copy.redraw}</button>}</p>}
      {asking && question === 'typing' && !circling && met.length > 0 && (
        <p className="dt2-wb-met" data-dt2-wb-met="">{copy.terms}{met.map(({ word }) => <button key={word} type="button" className="dt2-term" title={copy.termTip} aria-expanded={picked === word} data-dt2-term={word} onClick={() => tap(word)}>{word}</button>)}</p>
      )}
      {meaning && (!asking || (question === 'typing' && !circling)) && (
        <p className="dt2-wb-mean" role="note" data-dt2-wb-mean=""><span><b>{meaning.word}</b><Line text={meaning.plain} /></span><button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" aria-label={copy.termClose} title={copy.termClose} onClick={() => setPicked(null)}><Icon name="close" size={14} /></button></p>
      )}
      {circling && <CirclePanel pen={circling} busy={busy} onAsk={ask} onCancel={() => player.resume()}><EffortPick choices={props.efforts} disabled={busy} /></CirclePanel>}
      {/* 说不出该问什么的人，从这几句开口 */}
      {!still && wonders.length > 0 && ((asking && question === 'typing' && !circling) || phase === 'part-end') && (
        <div className="dt2-wb-wonder" data-dt2-wb-wonder=""><span>{copy.wonder}</span>{wonders.map((text) => <button key={text} type="button" className="dt2-chip" disabled={busy} onClick={() => { if (!asking) player.interrupt(); void ask(text) }}><Line text={text} /></button>)}</div>
      )}
      {asking && question === 'typing' && !circling && (
        <div className="dt2-wb-raise" data-dt2-wb-question="">
          {/* 说不清哪里没懂时，点一下就行 */}
          <div className="dt2-wb-ways">
            {pen && <button type="button" className="dt2-chip dt2-wb-circle" title={copy.circleTip} disabled={busy} data-dt2-wb-act="circle" onClick={pen.start}><Icon name="circle" size={16} />{copy.circleOut}</button>}
            {copy.ways.map(([label, text]) => <button key={label} type="button" className="dt2-chip" title={text} disabled={busy} data-dt2-wb-way={label} onClick={() => { void ask(text) }}>{label}</button>)}
            <button type="button" className="dt2-chip dt2-wb-doubt" title={copy.doubt[1]} disabled={busy} data-dt2-wb-way="doubt" onClick={() => { void ask(copy.doubt[1]) }}><Icon name="alert" size={15} />{copy.doubt[0]}</button>
          </div>
          <AnswerRow autoFocus placeholder={copy.questionPlaceholder} send={copy.send} disabled={busy} onSend={ask}>
            <button type="button" className="dt2-btn dt2-btn-quiet" onClick={() => player.resume()}>{copy.cancel}</button>
          </AnswerRow>
          <EffortPick choices={props.efforts} disabled={busy} />
        </div>
      )}
      {asking && question !== 'typing' && <div className="dt2-wb-main"><button type="button" className={question === 'sent' ? 'dt2-btn' : 'dt2-btn dt2-btn-accent'} onClick={() => player.resume()}>{question === 'sent' ? copy.listenOn : copy.resume}</button>{question === 'unanswered' && onChat && <button type="button" className="dt2-btn" data-dt2-wb-act="open-chat" onClick={onChat}>{copy.openChat}</button>}</div>}
      {!asking && (
        <div className="dt2-wb-bar">
          <span className="dt2-wb-count">{beat && copy.part(parts.indexOf(beat.part) + 1, beat.index + 1, beat.segment.steps.length)}</span>
          <div className="dt2-wb-main">{main()}</div>
          <div className="dt2-wb-side">
            {started && pen && <button type="button" className="dt2-btn dt2-btn-quiet" data-hint={beat && beat.key === handStep ? '' : undefined} data-dt2-wb-act="circle" title={copy.circleTip} aria-label={copy.circle} onClick={pen.start}><Icon name="circle" /><span className="dt2-wb-hand-label">{copy.circle}</span></button>}
            {started && !still && <button type="button" className="dt2-btn dt2-btn-quiet" data-hint={beat && beat.key === handStep ? '' : undefined} data-dt2-wb-act="interrupt" title={copy.interrupt} aria-label={copy.interrupt} onClick={() => player.interrupt()}><Icon name="hand" /><span className="dt2-wb-hand-label">{copy.interrupt}</span></button>}
            <Tune {...props} />
          </div>
        </div>
      )}
    </footer>
  )
}
