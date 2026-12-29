/** 一门课的主区：摸底、路线、上课、小测。显示哪一页由课程的真实进度和学习者点开了什么决定。 */
import type { ReactNode } from 'react'
import { useEffect, useMemo } from 'react'

import { lessonKey, midQuiz, waysOf } from '../../model/course/types.js'
import type { CourseView, LessonView } from '../../model/course/types.js'
import { httpApi } from '../lecture/api.js'
import { pastApi } from '../lecture/local-api.js'
import { BOARD_STYLES } from '../lecture/styles.js'
import { Stage } from '../lecture/views/stage.js'
import { Hero, Opening } from '../ui/hero.js'
import { Icon } from '../ui/icons.js'
import { dayText, HalfwayBar } from './again.js'
import { Check } from './check.js'
import { Notes } from './notes.js'
import { Piles } from './piles.js'
import { Quiz } from './quiz.js'
import { Route } from './route.js'
import { Setup } from './setup.js'
import { declineCheck, loadCourse, questionSent, showRoute, showTab, startCheck, useCourse } from './state.js'
import { COURSE_STYLES } from './styles.js'
import { useCourseText } from './text.js'
import { useLocale } from '../text.js'
import { Ways } from './ways.js'
import { Style } from '../ui/style.js'
import { visibleInterval } from '../visibility.js'

export interface CourseBoardProps {
  readonly sessionId: string
  /** 宿主推来的数字，变了就说明对话有动静，重新读一次。 */
  readonly signal?: number | undefined
  readonly onChat?: (() => void) | undefined
  readonly onSample?: (() => void) | undefined
  readonly onHome: () => void
  /** 摆在课程页课表底下的东西。 */
  readonly foot?: ReactNode
}

/** 重讲以前的那一遍，原样回看。 */
function Past({ lesson, no }: { readonly lesson: LessonView; readonly no: number }): ReactNode {
  const copy = useCourseText()
  const locale = useLocale()
  const { part, sessionId } = useCourse()
  const key = lessonKey(sessionId ?? '', lesson.id)
  const api = useMemo(() => pastApi(key, no), [key, no])
  const on = lesson.past?.find((one) => one.no === no)?.on
  return (
    <div className="dt2-wb-root" data-dt2-wb-root="" data-dt2-telling={no}>
      <p className="dt2-past-bar"><Icon name="refresh" size={16} /><span>{copy.again.pastBar(no, on === undefined ? '' : dayText(on, locale))}</span><button type="button" className="dt2-btn-link" data-dt2-action="this-telling" onClick={() => showTab('board')}>{copy.again.toNow}</button></p>
      <Stage
        key={`${key}:${no}`} api={api} past onReview={showRoute} onHome={() => showTab('board')} look={part} points={lesson.points}
        end={{ title: copy.again.pastDone(no), facts: copy.again.pastFacts, main: copy.toRoute, home: copy.again.toNow, kept: lesson.heardIn === no }}
      />
    </div>
  )
}

function Lesson({ view, lesson, signal, onChat, onSample }: CourseBoardProps & { readonly view: CourseView; readonly lesson: LessonView }): ReactNode {
  const copy = useCourseText()
  const { tab, part, telling, question, point, busy, error, declined } = useCourse()
  const { sessionId } = view.course
  const api = useMemo(() => {
    const live = httpApi(lessonKey(sessionId, lesson.id))
    return { ...live, async question(...args: Parameters<typeof live.question>) {
      const sent = await live.question(...args)
      if (args[2] && sent.prompted !== false) questionSent(sessionId, lesson.id, args[0], args[3])
      return sent
    } }
  }, [sessionId, lesson.id])
  // 题已经做过了，讲完就去看下一节。`signal` 里加的零头：后面没听的刚作废，白板马上重读一次，不会再放旧的
  const done = lesson.quiz?.done === true
  if (tab === 'check') return <Check view={view} lesson={lesson} onChat={onChat} />
  if (tab === 'quiz' || lesson.kind === 'test') return <Quiz key={lesson.id} view={view} lesson={lesson} onChat={onChat} />
  if (telling !== null) return <Past lesson={lesson} no={telling} />
  return (
    <div className="dt2-wb-root" data-dt2-wb-root="" data-dt2-wb-session={lessonKey(sessionId, lesson.id)}>
      <HalfwayBar lesson={lesson} />
      <Stage
        key={`${lesson.id}:${lesson.again?.no ?? 1}`} api={api} signal={(signal ?? 0) + (lesson.half ? 0.5 : 0)} onChat={onChat} onSample={onSample}
        onReview={done ? showRoute : () => showTab('quiz')} onHome={done ? () => showTab('quiz') : showRoute} onFinished={() => { void loadCourse(sessionId) }}
        end={done ? { title: copy.lessonDone, facts: () => copy.lessonAllDone, main: copy.toRoute, home: copy.seeQuiz } : { title: copy.lessonDone, facts: copy.lessonDoneFacts, main: midQuiz(lesson) ? copy.goOnQuiz : copy.toQuiz, home: copy.toRoute }}
        check={{
          results: Object.fromEntries(lesson.pauses.map(({ id, result }) => [id, result])), left: lesson.check && !lesson.check.done ? lesson.check.items.length - lesson.check.answered : 0,
          busy, failed: error !== null, declined: declined.includes(lesson.id), onCheck: () => { void startCheck(lesson.id) }, onDecline: () => declineCheck(lesson.id),
        }}
        look={part} ask={question} askPoint={point} shareKey={lessonKey(sessionId, lesson.id)}
        tune={{ body: <Ways course={view.course} /> }} learn={waysOf(view.course).learn} points={lesson.points} puzzle={lesson.ask}
      />
    </div>
  )
}

export function CourseBoard(props: CourseBoardProps): ReactNode {
  const { sessionId, signal, onChat, onHome, foot } = props
  const copy = useCourseText()
  const state = useCourse()
  const { reply, loadFailed } = state
  const ours = state.sessionId === sessionId
  useEffect(() => { void loadCourse(sessionId) }, [sessionId, signal])
  const running = reply?.tutorRunning === true || reply?.searching === true
  // 推送是主要途径，轮询只兜底：导师在忙时 3 秒一次，平时 15 秒一次
  useEffect(() => {
    return visibleInterval(() => { void loadCourse(sessionId) }, running ? 3000 : 15_000)
  }, [sessionId, running])

  const view = ours ? reply?.view : undefined
  const lesson = view?.lessons.find(({ id }) => id === state.lesson)
  const page = (): ReactNode => {
    if (!view) return loadFailed ? <Hero topic="" title={copy.loadFailed} say={copy.loadFailedHint}><button type="button" className="dt2-btn dt2-btn-accent" onClick={() => { void loadCourse(sessionId) }}>{copy.retry}</button></Hero> : <Opening say={copy.opening} />
    if (state.heading) return <Opening say={copy.opening} />
    if (view.phase === 'picking') return <Piles view={view} />
    if (view.phase === 'textbooks' || view.phase === 'asking' || view.phase === 'planning') return <Setup view={view} onChat={onChat} />
    if (lesson && view.phase !== 'draft') return <Lesson {...props} view={view} lesson={lesson} />
    if (state.piles && view.course.exam?.topics) return <Piles view={view} />
    return state.notes ? <Notes view={view} /> : <Route view={view} onHome={onHome} foot={foot} />
  }
  return (
    <div className="dt2-course" data-dt2-root="course" data-dt2-session={sessionId}>
      <Style css={BOARD_STYLES + COURSE_STYLES} />
      {page()}
    </div>
  )
}
