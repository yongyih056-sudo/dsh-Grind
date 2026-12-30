/** 开课前的摸底：一次一道选择题，也能自己写、能说「你看着办」。先答标准题，导师趁这时候按主题出题，两边接得上。 */
import type { ReactNode } from 'react'
import { useCallback, useState } from 'react'

import { toldIn } from '../../model/course/level.js'
import { waysOf } from '../../model/course/types.js'
import type { CourseView } from '../../model/course/types.js'
import { AnswerRow, Choice } from '../ui/answer.js'
import { Icon } from '../ui/icons.js'
import { TutorFace, TutorFigure } from '../ui/tutor.js'
import { useChoiceKeys, Waiting } from './parts.js'
import { placed } from '../../model/course/gauge.js'
import { isSprint } from '../../model/course/sprint.js'
import type { Heap } from '../../model/course/gauge.js'
import { useGaugeText } from './gauge-text.js'
import { answer, batchOf, givenFor, previousAnswer, skipIntake, useCourse } from './state.js'
import type { Batch } from './state.js'
import { FindBooks } from './find-books.js'
import { useCourseText } from './text.js'
import { AXES, wayName, waysCopy } from './ways-text.js'
import { Line } from '../ui/words.js'

function Question({ batch, at }: { readonly batch: Batch; readonly at: number }): ReactNode {
  const copy = useCourseText()
  const { busy, error, reply } = useCourse()
  const [picked, setPicked] = useState<readonly number[]>([])
  /** 自己写的那一格。选了几个又写了几个字，点「选好了」要一起交，不能丢。 */
  const [own, setOwn] = useState('')
  const { question, note, options, multi = false, none, tag, hints, samples } = batch.questions[at]!
  const pick = useCallback((index: number): void => {
    // 「这些都还没学过」和别的选项不能一起选：点了它就是答完了
    const out = none === undefined ? -1 : options.indexOf(none)
    if (multi && index !== out) return setPicked((now) => (now.includes(index) ? now.filter((i) => i !== index) : [...now, index].sort()))
    setPicked([index])
    // 停一下，让人看清楚自己选了哪个
    setTimeout(() => { void answer(batch, options[index] ?? null) }, 180)
  }, [batch, multi, none, options])
  const locked = busy || ((!multi || (none !== undefined && picked[0] === options.indexOf(none))) && picked.length > 0 && error === null)
  const together = (text: string): string => [...picked.map((i) => options[i] ?? ''), text].filter(Boolean).join(copy.separator)
  useChoiceKeys(options.length, !locked, pick)
  return (
    <div className="dt2-grill-card" data-dt2-question={at} data-dt2-batch={batch.own ? 'tutor' : 'basics'}>
      <div className="dt2-grill-top">
        <span className="dt2-grill-dots" aria-hidden="true">{batch.questions.map((_, i) => <i key={i} data-on={i <= at ? '' : undefined} />)}</span>
        <span>{copy.counter(at + 1, batch.questions.length)}</span>
      </div>
      <h2 className="dt2-grill-q">{tag && <em>{tag}</em>}<Line text={question} /></h2>
      {note && <p className="dt2-muted">{note}</p>}
      {multi && <p className="dt2-muted">{copy.multi}</p>}
      <div className="dt2-grill-options">
        {options.map((option, i) => <Choice key={option} index={i} chosen={picked.includes(i)} disabled={locked} onPick={() => pick(i)}><Line text={option} />{hints?.[i] && <small className="dt2-choice-hint">{hints[i]}</small>}{samples?.[i] && <small className="dt2-choice-sample">{samples[i]}</small>}</Choice>)}
      </div>
      <AnswerRow placeholder={copy.own} send={copy.send} maxLength={300} disabled={locked} onDraft={setOwn} onSend={(text) => answer(batch, multi && picked.length ? together(text) : text)} />
      <div className="dt2-grill-foot">
        {at > 0 && <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="previous" disabled={busy} onClick={() => previousAnswer(batch)}><Icon name="back" size={16} />{copy.previous}</button>}
        <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="you-decide" disabled={locked} onClick={() => { void answer(batch, null) }}>{copy.youDecide}</button>
        {batch.own && !reply?.view?.course.exam && <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="skip-intake" disabled={locked} onClick={() => { void skipIntake(batch) }}>{copy.skipIntake}</button>}
        {multi && <button type="button" className="dt2-btn dt2-btn-accent" data-dt2-action="picked" disabled={busy || (picked.length === 0 && own === '')} onClick={() => { void answer(batch, together(own)) }}>{copy.pickDone}</button>}
      </div>
      {error && <p className="dt2-error" role="alert">{copy.failed}</p>}
    </div>
  )
}

/** 等的时候把刚才的回答摆出来，好知道导师是按什么排的。 */
function Told({ view }: { readonly view: CourseView }): ReactNode {
  const copy = useCourseText()
  const gauge = useGaugeText()
  const { basics, rounds, locale } = view.course
  const sprint = isSprint(view.course)
  const list = view.course.gauge?.settledAt ? placed(view.course) : []
  const heaps = sprint ? [false, true].flatMap((later) => {
    const names = list.flatMap((one) => (one.heap !== 'out' && one.later === later ? [one.block.name] : []))
    return names.length ? [{ question: later ? gauge.later : gauge.now, answer: names.join(copy.separator) }] : []
  }) : (['kept', 'rusty', 'lost'] as const satisfies readonly Heap[]).flatMap((heap) => {
    const names = list.flatMap((one) => (one.heap === heap ? [one.block.name] : []))
    return names.length ? [{ question: gauge.heaps[heap], answer: names.join(copy.separator) }] : []
  })
  const ways = waysOf(view.course)
  const told = [...(basics ? [...basics, ...(sprint ? [] : AXES).map((axis) => { const now = ways[axis]; return { question: waysCopy(locale)[axis].question, answer: now === undefined ? null : wayName(axis, now, locale) } })] : []), ...rounds.flatMap(toldIn), ...heaps]
  return (
    <dl className="dt2-told" aria-label={copy.told}>
      {told.map(({ question, answer: said }, i) => <div key={i}><dt><Line text={question} /></dt><dd>{said === null ? copy.leftToTutor : <Line text={said} />}</dd></div>)}
    </dl>
  )
}

export function Setup({ view, onChat }: { readonly view: CourseView; readonly onChat: (() => void) | undefined }): ReactNode {
  const copy = useCourseText()
  const state = useCourse()
  const { topic, kind } = view.course
  const batch = batchOf(view)
  if (view.phase === 'textbooks' && view.course.textbooks) return <FindBooks key={view.course.sessionId} course={view.course} selection={view.course.textbooks} />
  if (!batch || view.phase === 'planning') {
    const planning = view.phase === 'planning'
    return <Waiting key={view.phase} topic={topic} say={planning ? copy.planning : view.course.exam ? copy.sorting : copy.writing} {...(planning ? copy.planningHint[kind] : view.course.exam ? copy.sortingHint : copy.writingHint)} onChat={onChat}>
      <Told view={view} />
    </Waiting>
  }
  const at = Math.min(givenFor(state, batch).length, batch.questions.length - 1)
  return (
    <div className="dt2-grill" data-dt2-course="setup">
      <TutorFigure />
      <div className="dt2-grill-main">
        <div className="dt2-grill-say">
          <TutorFace size={34} />
          <div><p>{batch.own ? copy.tutorAsks : copy.setupTitle[kind]}</p><p className="dt2-muted"><Line text={copy.setupTopic(topic)} /></p></div>
        </div>
        <Question key={`${batch.id}:${at}:${givenFor(state, batch).length}`} batch={batch} at={at} />
      </div>
    </div>
  )
}
