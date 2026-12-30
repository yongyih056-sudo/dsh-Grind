/** 课程路线：几个单元，每个单元一条路，一站一节课。草稿时等学习者点头，上课以后每一站都能回看；随时能改。 */
import { QuestionFigure } from '../circuit/question.js'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { isWalk, placed } from '../../model/course/gauge.js'
import { isSprint } from '../../model/course/sprint.js'
import { dayDate, dayNumber, localDay, waysOf } from '../../model/course/types.js'
import type { CourseView, LessonView } from '../../model/course/types.js'
import { useLocale } from '../text.js'
import { AnswerRow } from '../ui/answer.js'
import { Cover } from '../ui/cover.js'
import { Icon } from '../ui/icons.js'
import { TutorFace } from '../ui/tutor.js'
import { Line } from '../ui/words.js'
import { Halfway, isOldRoute, OldRoute } from './again.js'
import { useGaugeText } from './gauge-text.js'
import { ChangeLine, changeIn } from './changed.js'
import { addedIn, MoreAtEnd } from './more.js'
import { ScheduleNotice } from './schedule.js'
import { Received } from './shared.js'
import { sharedText } from './shared-text.js'
import { RouteEditor } from './route-edit.js'
import { askPlan, confirmPlan, freshen, openLesson, pickStop, showList, showNotes, showPiles, useCourse } from './state.js'
import { lengthText, useCourseText } from './text.js'
import { Actions, Legend, Units } from './units.js'
import { Ways } from './ways.js'
import { Answers, Astray } from './question-card.js'
import { AXES, wayName, waysCopy } from './ways-text.js'

/** 答错的题收在一起，考前翻一遍正好。 */
function Missed({ lessons }: { readonly lessons: readonly LessonView[] }): ReactNode {
  const copy = useCourseText()
  const missed = lessons.flatMap((lesson, at) => (lesson.quiz?.items ?? []).flatMap((item, i) =>
    (item.right === undefined || item.chosen === item.right ? [] : [{ lesson, no: at + 1, item, key: `${lesson.id}:${i}` }])))
  if (missed.length === 0) return null
  return (
    <details className="dt2-missed" data-dt2-missed={missed.length}>
      <summary><Icon name="refresh" size={16} />{copy.wrongTitle(missed.length)}</summary>
      <p className="dt2-muted">{copy.wrongHint}</p>
      <ul>
        {missed.map(({ lesson, no, item, key }) => (
          <li key={key}>
            <p className="dt2-missed-q"><Line text={item.question} /></p>
            <QuestionFigure circuit={item.circuit} lab={item.lab} compact />
            <Answers of={item} />
            <p className="dt2-muted"><Line text={item.why ?? ''} /></p>
            <Astray of={item} />
            <button type="button" className="dt2-btn-link" onClick={() => { void openLesson(lesson, 'quiz') }}>{copy.fromLesson(no)} · <Line text={lesson.title} /></button>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** 第几天是几号。没点头之前先按今天算第一天。 */
function useDayName(startOn: string | undefined): (day: number) => string {
  const copy = useCourseText()
  const locale = useLocale()
  const today = localDay()
  return (day) => {
    const date = dayDate(startOn ?? today, day)
    const name = date === today ? copy.today : date === dayDate(today, 2) ? copy.tomorrow
      : new Date(`${date}T00:00`).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en', { month: 'long', day: 'numeric' })
    return `${copy.day(day)} · ${name}`
  }
}

export function Route({ view, onHome, foot }: { readonly view: CourseView; readonly onHome: () => void; readonly foot?: ReactNode }): ReactNode {
  const copy = useCourseText()
  const locale = useLocale()
  const { reply, busy, error, picked: open, listed: list, more, rerouting, changed } = useCourse()
  const { course, lessons, phase, next } = view
  const root = useRef<HTMLDivElement | null>(null)
  const [editing, setEditing] = useState(false)
  // 回看完一节回来，还停在那一站
  useEffect(() => {
    const stop = open && root.current?.querySelector(`[data-dt2-detail="${open}"]`)
    if (stop && stop.getBoundingClientRect().bottom > innerHeight) stop.scrollIntoView?.({ block: 'center' })
  }, [])
  const added = addedIn(view, more)
  const [firstNew] = added
  const change = changeIn(view, changed)
  // 加好了，带学习者去看新的在哪
  useEffect(() => { if (firstNew) root.current?.querySelector(`[data-dt2-lesson="${firstNew}"]`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }) }, [firstNew])
  // 提前备好的开头是升级以前写的，趁还没点开换成新的。路线也旧的话，先等学习者说要不要重排，免得备了又不用
  const stale = reply?.stale !== undefined && reply.tutorRunning !== true && !isOldRoute(view)
  const tried = useRef(false)
  useEffect(() => { if (stale && !tried.current) { tried.current = true; void freshen() } }, [stale])
  const dayName = useDayName(course.startOn)
  const plan = course.plan!
  const draft = phase === 'draft'
  const gauge = useGaugeText()
  const walks = lessons.some(isWalk)
  const over = new Set(lessons.flatMap(({ done, blocks: own = [] }) => (done ? own : [])))
  const blocks = placed(course).filter(({ heap }) => heap !== 'out')
  // 速通时先放下的；后来补着过了的不算
  const later = blocks.filter((one) => one.later && !over.has(one.block.id)).length
  const ways = waysOf(course)
  // 导师在忙：要么在提前备下一节，要么在改路线。备课的时候照样能改、能开始上
  const early = reply?.tutorRunning ? lessons.findIndex(({ id }) => id === reply.ahead) : -1
  const changing = reply?.tutorRunning === true && early < 0
  // 导师刚排完课、在收尾，或者在备小测，也算在忙；那不是在改路线，别说成是
  const rewriting = changing && rerouting === plan.rev
  const shown = open ?? next ?? lessons[0]?.id ?? null
  // 一进课程页就看得到接着上哪一节，不用往下找
  const upNext = draft ? undefined : lessons.find(({ id }) => id === next)
  const heard = lessons.some(({ at, taught, quiz }) => at || taught || quiz?.answered)
  const tested = lessons.flatMap(({ quiz }) => (quiz?.done ? [quiz] : []))
  const today = course.startOn === undefined ? undefined : dayNumber(course.startOn, localDay())
  if (editing) return <RouteEditor plan={plan} lessons={lessons} dayName={dayName} onClose={() => setEditing(false)} />
  return (
    <div ref={root} className="dt2-route" data-dt2-course={phase}>
      <header className="dt2-route-head">
        <Cover title={course.topic} draw />
        <div>
          <p className="dt2-route-kind">{course.fromOther ? `${sharedText(locale).from} · ` : ''}{isSprint(course) ? gauge.sprint : copy.routeName[course.kind]}</p>
          <h1>{phase === 'finished' ? (walks ? gauge.finished : copy.finishedTitle) : draft && !course.fromOther ? copy.draftTitle : <Line text={course.topic} />}</h1>
          <p className="dt2-muted">{phase === 'finished' && walks
            ? gauge.finishedFacts(blocks.length - later, lessons.length, tested.reduce((sum, { items }) => sum + items.length, 0), tested.reduce((sum, { correct }) => sum + correct, 0)) + (later > 0 ? ` ${gauge.leftOut(later)}` : '')
            : phase === 'finished'
            ? copy.finishedFacts(lessons.length, tested.reduce((sum, { correct }) => sum + correct, 0), tested.reduce((sum, { items }) => sum + items.length, 0))
            : copy.facts(lessons.length, lengthText(copy, lessons.reduce((sum, { minutes }) => sum + minutes, 0))) + (draft || !heard ? '' : ` · ${copy.unitDone(lessons.filter(({ done }) => done).length, lessons.length)}`)}</p>
          {(upNext || heard || course.exam?.topics) && (
            <div className="dt2-row">
              {upNext && <Actions lesson={upNext} main only={copy.lessonName(lessons.indexOf(upNext) + 1, upNext.title)} />}
              {heard && <button type="button" className={walks && phase === 'finished' ? 'dt2-btn dt2-btn-accent' : 'dt2-btn'} data-dt2-action="notes" title={walks ? gauge.pageHint : copy.notesHint} onClick={showNotes}><Icon name="note" size={16} />{walks ? gauge.page : copy.notes}</button>}
              {course.exam?.topics && <button type="button" className="dt2-btn" data-dt2-action="piles" title={copy.pilesHint} onClick={() => showPiles()}><Icon name="cut" size={16} />{copy.piles}</button>}
            </div>
          )}
        </div>
      </header>
      <Halfway view={view} />
      <div className="dt2-route-body" data-draft={draft ? '' : undefined}>
      <aside className="dt2-route-side">
      <p className="dt2-route-note"><TutorFace size={34} mood={reply?.tutorRunning ? 'think' : 'calm'} /><span>{early >= 0 && <b role="status">{copy.preparing(early + 1)}</b>}{rewriting ? copy.changing : <Line text={plan.note} />}</span></p>
      <Received view={view} />
      <ChangeLine key={`changed-${plan.rev}`} change={change} />
      <ScheduleNotice key={plan.rev} view={view} disabled={busy || changing} edit={() => setEditing(true)} />
      <OldRoute view={view} />
      {phase !== 'finished' && (
        <details className="dt2-route-ways">
          <summary><Icon name="tune" size={16} />{AXES.map((axis) => <span key={axis}>{waysCopy(locale)[axis].label}<b>{wayName(axis, ways[axis], locale)}</b></span>)}<em>{waysCopy(locale).change}</em></summary>
          <Ways course={course} />
        </details>
      )}
      </aside>
      <main className="dt2-route-main">
      <div className="dt2-route-view">
        <div className="dt2-seg" role="group" aria-label={copy.viewLabel} data-at={list ? 0 : 1}>
          {([true, false] as const).map((value) => <button key={String(value)} type="button" className="dt2-seg-item" aria-pressed={list === value} data-dt2-view={value ? 'list' : 'map'} onClick={() => showList(value)}><Icon name={value ? 'list' : 'route'} size={16} />{value ? copy.views.list : copy.views.map}</button>)}
        </div>
        {!draft && <Legend lessons={lessons} />}
      </div>
      <Units exam={course.exam} books={course.books} lessons={lessons} next={next} draft={draft} list={list} open={shown} today={today} dayName={dayName} added={new Set([...added, ...change.added])} grown={added.size > 0} onOpen={pickStop} />
      <MoreAtEnd />
      <Missed lessons={lessons} />
      {foot}
      </main>
      <footer className={draft ? 'dt2-route-foot dt2-route-foot-draft' : 'dt2-route-foot'}>
        {error && <p className="dt2-error" role="alert">{error === 'conflict' ? copy.conflict : copy.failed}</p>}
        {draft && <p className="dt2-muted">{copy.draftHint}</p>}
        <AnswerRow key={plan.rev} placeholder={copy.askChange} send={copy.askChangeSend} maxLength={500} disabled={busy || changing} onSend={async (text) => { await askPlan(text) }} />
        <div className="dt2-row">
          <button type="button" className="dt2-btn" data-dt2-action="edit-plan" disabled={busy || changing} onClick={() => setEditing(true)}><Icon name="edit" size={16} />{copy.edit}</button>
          {draft && <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" data-dt2-action="confirm-plan" disabled={busy || changing} onClick={() => { void confirmPlan(plan.rev) }}>{rewriting ? copy.changing : copy.confirm}</button>}
          {phase === 'finished' && <button type="button" className="dt2-btn dt2-btn-accent dt2-btn-lg" onClick={onHome}>{copy.another}</button>}
        </div>
      </footer>
      </div>
    </div>
  )
}
