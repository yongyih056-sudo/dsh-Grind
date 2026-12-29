/** 小测：一次一题，答完马上看对错和原因；最后只报答对几题，答错的可以让导师再讲。 */
import type { ReactNode } from 'react'
import { useState } from 'react'

import { pointParts } from '../../model/course/types.js'
import type { CourseView, LessonView, QuizItem, QuizView } from '../../model/course/types.js'
import { Hero } from '../ui/hero.js'
import { Icon } from '../ui/icons.js'
import { TutorFace } from '../ui/tutor.js'
import { LikeThis } from './from-exam.js'
import { Often } from './often.js'
import { Waiting } from './parts.js'
import { Answers, Astray, QuestionCard } from './question-card.js'
import { answerQuiz, askAbout, askInChat, openLesson, quizSource, requestQuiz, showRoute, showTab, useCourse } from './state.js'
import { useCourseText } from './text.js'
import { Line, Words } from '../ui/words.js'

/** 全部未答对时，可以挑一个有依据的起点。先选有具体作答的题。 */
function OneStep({ lesson, view, quiz, onChat }: { lesson: LessonView; view: CourseView; quiz: QuizView; onChat: (() => void) | undefined }): ReactNode {
  const copy = useCourseText()
  const { busy } = useCourse()
  const [sent, setSent] = useState(false)
  const item = quiz.items.find(entry => typeof entry.chosen === 'number') ?? quiz.items[0]
  if (!item) return null
  const home = view.lessons.find(entry => entry.id === item.older?.lesson) ?? lesson
  const number = item.older?.point ?? item.point
  const target = number && home.points[number - 1]
  const { term, text } = pointParts(target || item.question)
  const tryOne = async (): Promise<void> => {
    const picked = typeof item.chosen === 'number' ? item.options[item.chosen] : undefined
    if (!await askInChat(home, copy.oneStepAsk(item.question, picked), number ?? null, quizSource(lesson, quiz, item))) return
    setSent(true)
    onChat?.()
  }
  return <div data-dt2-first-step="">
    <p className="dt2-muted"><Line text={copy.oneStep(term ?? text)} /></p>
    {sent ? <span role="status">{copy.askedOne}</span> :
      <button type="button" className="dt2-btn-link" data-dt2-action="try-one" disabled={busy} onClick={() => { void tryOne() }}><Icon name="quiz" size={16} />{copy.tryOne}</button>}
  </div>
}

/** 答对几题画成一排格子，不算分数、不评级。 */
function Result({ view, lesson, quiz, onChat }: { readonly view: CourseView; readonly lesson: LessonView; readonly quiz: QuizView; readonly onChat: (() => void) | undefined }): ReactNode {
  const copy = useCourseText()
  const { busy, error } = useCourse()
  const next = view.lessons.find(({ id }) => id === view.next)
  const explain = async (item: QuizItem): Promise<void> => {
    const chose = item.chosen === null || item.chosen === undefined ? copy.unsure : item.options[item.chosen] ?? ''
    if (await askAbout(lesson, copy.explainAsk(item.question, chose, item.options[item.right ?? 0] ?? ''), quizSource(lesson, quiz, item)) === 'chat') onChat?.()
  }
  const items = [...quiz.items].sort((a, b) => Number(a.chosen === a.right) - Number(b.chosen === b.right))
  return (
    <div className="dt2-cq-result" data-dt2-quiz-result={`${quiz.correct}/${quiz.items.length}`}>
      <header>
        <TutorFace size={56} mood="talk" />
        <h2>{copy.resultTitle(quiz.correct, quiz.items.length)}</h2>
        <span className="dt2-cq-row" aria-hidden="true">{quiz.items.map((item, i) => <i key={i} data-right={item.chosen === item.right} />)}</span>
        {quiz.correct === 0 ? <OneStep key={quiz.no} view={view} lesson={lesson} quiz={quiz} onChat={onChat} /> :
          <p className="dt2-muted">{quiz.correct === quiz.items.length ? copy.resultAll : items.some(item => item.chosen === null) ? copy.resultUnsure : copy.resultMore}</p>}
        <div className="dt2-row">
          {/* 题先做完了，课还没听完：先回去听完 */}
          {lesson.kind === 'lesson' && !lesson.taught
            ? <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-action="hear-rest" onClick={() => showTab('board')}>{copy.hearRest}</button>
            : next && next.id !== lesson.id
            ? <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-action="next-lesson" disabled={busy} onClick={() => { void openLesson(next) }}>{copy.nextLesson(next.title)}<Icon name="forward" /></button>
            : <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" onClick={showRoute}>{copy.toRoute}</button>}
          <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-action="retake" disabled={busy} onClick={() => { void requestQuiz(lesson.id) }}>{copy.retake}</button>
        </div>
        {error && <p className="dt2-error" role="alert">{copy.failed}</p>}
      </header>
      <ul>
        {items.map((item) => {
          const right = item.chosen === item.right
          return (
            <li key={item.question} data-right={right}>
              <Icon name={right ? 'check' : item.chosen === null ? 'quiz' : 'close'} size={18} />
              <div>
                <p className="dt2-missed-q"><Words text={item.question} /></p>
                <Answers of={item} />
                <p className="dt2-muted"><Line text={item.why ?? ''} /></p>
                <Astray of={item} />
                <LikeThis like={item.like} exam={view.course.exam} />
                {!right && <button type="button" className="dt2-btn-link" data-dt2-action="explain" disabled={busy} onClick={() => { void explain(item) }}><Icon name="hand" size={16} />{copy.explain}</button>}
                {!right && typeof item.chosen === 'number' && <Often view={view} lesson={lesson} item={item} onChat={onChat} />}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function Quiz({ view, lesson, onChat }: { readonly view: CourseView; readonly lesson: LessonView; readonly onChat: (() => void) | undefined }): ReactNode {
  const copy = useCourseText()
  const { reply, busy, error } = useCourse()
  const { quiz, kind, taught } = lesson
  const running = reply?.tutorRunning === true
  const [asked, setAsked] = useState<number | null>(null)
  /** 停在哪一份的哪一题。刚答完的那题要停下来看原因，点了才往下走；新的一份从头来。 */
  const [seen, setSeen] = useState<{ readonly no: number; readonly at: number } | null>(null)
  const topic = lesson.title
  // 要了新的一份，还没出来
  const renewing = asked !== null && asked === (quiz?.no ?? 0)
  if (!quiz || (quiz.done && renewing)) {
    if (kind === 'test' || taught || renewing || (running && lesson.started && !lesson.at)) {
      if (kind === 'lesson' && !running && !renewing) {
        return <Hero topic={topic} say={copy.quizNone}><button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-action="ask-quiz" disabled={busy} onClick={() => { setAsked(quiz?.no ?? 0); void requestQuiz(lesson.id) }}>{copy.quizNow}</button></Hero>
      }
      return <Waiting topic={topic} say={copy.quizWriting} {...(kind === 'test' ? copy.testWritingHint : taught ? copy.quizWritingHint : copy.quizEarlyWritingHint)} onChat={onChat} />
    }
    return (
      <Hero topic={topic} title={copy.quizEarly} say={copy.quizEarlyHint} data-dt2-course="quiz-early">
        <div className="dt2-row">
          <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" onClick={() => showTab('board')}>{copy.backToBoard}</button>
          <button type="button" className="dt2-btn dt2-btn-lg" data-dt2-action="ask-quiz" disabled={busy} onClick={() => { setAsked(0); void requestQuiz(lesson.id) }}>{copy.quizNow}</button>
        </div>
        {error && <p className="dt2-error" role="alert">{copy.failed}</p>}
      </Hero>
    )
  }
  const total = quiz.items.length
  const at = seen?.no === quiz.no ? seen.at : quiz.answered
  const stay = (next: number): void => setSeen({ no: quiz.no, at: next })
  if (at >= total) return <Result view={view} lesson={lesson} quiz={quiz} onChat={onChat} />
  const item = quiz.items[at]!
  return (
    <div className="dt2-cq" data-dt2-course="quiz">
      <QuestionCard key={`${quiz.no}:${at}`} item={item} at={at} total={total} busy={busy} failed={error !== null} after={<LikeThis like={item.like} exam={view.course.exam} />} onPick={(choice) => { stay(at); void answerQuiz(lesson.id, quiz.no, at, choice) }} onNext={() => stay(at + 1)} />
    </div>
  )
}
