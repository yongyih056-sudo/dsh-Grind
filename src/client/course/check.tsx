/** 只考停下来的那几处：一次一题，做完按「处」来说，不混进这一节的小测。 */
import type { ReactNode } from 'react'
import { useState } from 'react'

import type { CourseView, LessonView, PauseView, QuizItem, QuizView } from '../../model/course/types.js'
import { midQuiz } from '../../model/course/types.js'
import { PAUSE_ICONS, pauseName } from '../lecture/views/pauses.js'
import { Hero } from '../ui/hero.js'
import { Icon } from '../ui/icons.js'
import { TutorFace } from '../ui/tutor.js'
import { Line, Words } from '../ui/words.js'
import { Waiting } from './parts.js'
import { Answers, Astray, QuestionCard } from './question-card.js'
import { answerQuiz, askAbout, openLesson, quizSource, showRoute, showTab, startCheck, useCourse } from './state.js'
import { useCourseText } from './text.js'

/** 这一处叫什么，前面带着当时是怎么停下来的。 */
function Place({ pause }: { readonly pause: PauseView }): ReactNode {
  const copy = useCourseText()
  return <span className="dt2-place" data-kind={pause.kind} title={copy.pauseKinds[pause.kind]}><Icon name={PAUSE_ICONS[pause.kind]} size={14} /><span>{pauseName(pause)}</span></span>
}

/** 去白板上看这一处。猜偏的和圈过的停在那样东西上，打字问的停在回答那里。 */
export const lookAt = (lesson: LessonView, { kind, at, answer, telling }: PauseView): void => { void openLesson(lesson, 'board', (kind === 'ask' ? answer?.id : at) ?? null, telling ?? null) }

function Result({ lesson, check, onChat }: { readonly lesson: LessonView; readonly check: QuizView; readonly onChat: (() => void) | undefined }): ReactNode {
  const copy = useCourseText()
  const { busy, error } = useCourse()
  const places = lesson.pauses.flatMap((pause) => {
    const items = check.items.filter((item) => item.pause === pause.id)
    return items.length === 0 ? [] : [{ pause, items, right: items.every(({ chosen, right }) => chosen === right) }]
  })
  const right = places.filter((place) => place.right).length
  const explain = async (item: QuizItem): Promise<void> => {
    const chose = item.chosen === null || item.chosen === undefined ? copy.unsure : item.options[item.chosen] ?? ''
    if (await askAbout(lesson, copy.explainAsk(item.question, chose, item.options[item.right ?? 0] ?? ''), quizSource(lesson, check, item)) === 'chat') onChat?.()
  }
  const quizDone = lesson.quiz?.done === true
  return (
    <div className="dt2-cq-result" data-dt2-check-result={`${right}/${places.length}`}>
      <header>
        <TutorFace size={56} mood="talk" />
        <h2>{copy.checkResult(right, places.length)}</h2>
        <span className="dt2-cq-row" aria-hidden="true">{places.map(({ pause, right: ok }) => <i key={pause.id} data-right={ok} />)}</span>
        <p className="dt2-muted">{right === places.length ? copy.checkAll : copy.checkMore}</p>
        <div className="dt2-row">
          {quizDone
            ? <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" onClick={showRoute}>{copy.toRoute}</button>
            : <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-action="to-quiz" onClick={() => showTab('quiz')}>{midQuiz(lesson) ? copy.goOnQuiz : copy.toQuiz}</button>}
          {places.some((place) => !place.right && place.pause.telling === undefined) && <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-action="check-again" disabled={busy} onClick={() => { void startCheck(lesson.id) }}>{copy.checkRest}</button>}
          <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-lg" onClick={() => showTab('board')}>{copy.toBoard}</button>
        </div>
        {error && <p className="dt2-error" role="alert">{copy.failed}</p>}
      </header>
      <ul>
        {[...places].sort((a, b) => Number(a.right) - Number(b.right)).map(({ pause, items, right: ok }) => (
          <li key={pause.id} data-right={ok}>
            <Icon name={ok ? 'check' : 'close'} size={18} />
            <div>
              <Place pause={pause} />
              {items.map((item) => (
                <div key={item.question} className="dt2-place-item">
                  <p className="dt2-missed-q"><Words text={item.question} /></p>
                  <Answers of={item} />
                  <p className="dt2-muted"><Line text={item.why ?? ''} /></p>
                  <Astray of={item} />
                  {item.chosen !== item.right && <button type="button" className="dt2-btn-link" data-dt2-action="explain" disabled={busy} onClick={() => { void explain(item) }}><Icon name="hand" size={16} />{copy.explain}</button>}
                </div>
              ))}
              <button type="button" className="dt2-btn-link" data-dt2-action="look-at" disabled={busy} onClick={() => lookAt(lesson, pause)}><Icon name="board" size={16} />{copy.pauseLook}</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Check({ view, lesson, onChat }: { readonly view: CourseView; readonly lesson: LessonView; readonly onChat: (() => void) | undefined }): ReactNode {
  const copy = useCourseText()
  const { busy, error } = useCourse()
  /** 停在哪一份的哪一题。刚答完的那题要停下来看原因。 */
  const [seen, setSeen] = useState<{ readonly no: number; readonly at: number } | null>(null)
  const { check } = lesson
  if (view.course.checking?.lessonId === lesson.id) return <Waiting topic={lesson.title} say={copy.checkWriting} {...copy.checkWritingHint} onChat={onChat} />
  if (!check) return <Hero topic={lesson.title} say={copy.checkGone}><button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" onClick={() => showTab('board')}>{copy.toBoard}</button></Hero>
  const at = seen?.no === check.no ? seen.at : check.answered
  const item = check.items[at]
  if (!item) return <Result lesson={lesson} check={check} onChat={onChat} />
  const pause = lesson.pauses.find(({ id }) => id === item.pause)
  const stay = (next: number): void => setSeen({ no: check.no, at: next })
  return (
    <div className="dt2-cq" data-dt2-course="check">
      <QuestionCard
        key={`${check.no}:${at}`} item={item} at={at} total={check.items.length} busy={busy} failed={error !== null} from={pause && <Place pause={pause} />}
        onPick={(choice) => { stay(at); void answerQuiz(lesson.id, check.no, at, choice) }} onNext={() => stay(at + 1)}
      />
    </div>
  )
}

/** 课程页上点开一节课，看得到当时停在哪几处。 */
export function PausedAt({ lesson }: { readonly lesson: LessonView }): ReactNode {
  const copy = useCourseText()
  const { busy } = useCourse()
  if (lesson.pauses.length === 0) return null
  return (
    <div className="dt2-paused" data-dt2-paused={lesson.pauses.length}>
      <span>{copy.pauses}</span>
      {lesson.pauses.map((pause) => (
        <button key={pause.id} type="button" className="dt2-place" data-kind={pause.kind} data-result={pause.result} disabled={busy} title={[copy.pauseKinds[pause.kind], ...(pause.result ? [copy.pauseStates[pause.result]] : [])].join(copy.separator)} onClick={() => lookAt(lesson, pause)}>
          <Icon name={pause.result === 'right' ? 'check' : PAUSE_ICONS[pause.kind]} size={14} /><span>{pauseName(pause)}</span>
        </button>
      ))}
    </div>
  )
}
