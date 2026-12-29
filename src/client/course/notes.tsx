/** 小抄：听过的重点和答错过的题收成一页。能挡住重点考自己，能点回白板再听，也能存进工作区。 */
import type { ReactNode } from 'react'
import { useCallback, useEffect, useState } from 'react'

import type { LessonNotes, Slip } from '../../model/course/notes.js'
import type { CourseView, LessonView, PauseView } from '../../model/course/types.js'
import { familyOf, SMALL, useBoardPrefs } from '../lecture/prefs.js'
import { pauseName, saysWhy } from '../lecture/views/pauses.js'
import { SheetView } from '../lecture/views/sheet.js'
import { Said } from '../lecture/views/told.js'
import { ApiError, post, request } from '../request.js'
import { Cover } from '../ui/cover.js'
import { Hero } from '../ui/hero.js'
import { Icon } from '../ui/icons.js'
import { Cloze, InkText } from '../ui/ink-text.js'
import { Line, Words } from '../ui/words.js'
import { lookAt } from './check.js'
import { Astray } from './question-card.js'
import { openLesson, showRoute } from './state.js'
import { useCourseText } from './text.js'
import { LessonName } from './units.js'

interface Reply { readonly notes: readonly LessonNotes[]; readonly markdown: string }

function Table({ rows, cover }: { readonly rows: readonly (readonly string[])[]; readonly cover: string | null }): ReactNode {
  const [head = [], ...body] = rows
  return (
    <table>
      <thead><tr>{head.map((cell, i) => <th key={i}><Line text={cell} /></th>)}</tr></thead>
      {/* 第一列说的是谁，留着；要想的是后面几列 */}
      <tbody>{body.map((row, at) => <tr key={at}>{row.map((cell, i) => <td key={i}>{cover !== null && i > 0 ? <Cloze label={cover}><Line text={cell} /></Cloze> : <Line text={cell} />}</td>)}</tr>)}</tbody>
    </table>
  )
}

function SlipCard({ slip, cover, onListen }: { readonly slip: Slip; readonly cover: string | null; readonly onListen: () => void }): ReactNode {
  const copy = useCourseText()
  const label = copy.slips[slip.kind]
  return (
    <article className="dt2-slip" data-kind={slip.kind}>
      <header><b>{label}</b><button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-action="hear-slip" aria-label={copy.toPart} title={copy.toPart} onClick={onListen}><Icon name="sound" size={15} /></button></header>
      <InkText text={slip.text} cover={cover} />
      {slip.rows && <Table rows={slip.rows} cover={cover} />}
    </article>
  )
}

/** 停下来过的一处。挡住的时候，先自己想想当时差在哪、导师怎么说的。 */
function PauseCard({ pause, cover, onLook }: { readonly pause: PauseView; readonly cover: string | null; readonly onLook: () => void }): ReactNode {
  const copy = useCourseText()
  const { kind, said, during, answer, result } = pause
  const told = saysWhy(pause) ? <Line text={said} /> : answer?.title ?? ''
  return (
    <article className="dt2-slip" data-kind="pause" data-dt2-slip-pause={kind}>
      <header><b>{[copy.pauseKinds[kind], ...(result ? [copy.pauseStates[result]] : [])].join(' · ')}</b><button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-action="look-at" aria-label={copy.pauseLook} title={copy.pauseLook} onClick={onLook}><Icon name="board" size={15} /></button></header>
      <p><strong>{pauseName(pause)}</strong></p>
      {kind === 'circle' && said !== '' && <p>{copy.pauseAsked(said)}</p>}
      {kind === 'ask' && during && <p className="dt2-muted">{copy.pauseDuring(during)}</p>}
      <p>{!saysWhy(pause) && copy.pauseTaught('')}{cover === null ? told : <Cloze label={cover}>{told}</Cloze>}</p>
    </article>
  )
}

export function Notes({ view }: { readonly view: CourseView }): ReactNode {
  const copy = useCourseText()
  const { sessionId, topic } = view.course
  const { font } = useBoardPrefs()
  const [reply, setReply] = useState<Reply | null>(null)
  const [failed, setFailed] = useState(false)
  const [covered, setCovered] = useState(false)
  const [told, setTold] = useState<string | null>(null)
  const load = useCallback(async () => {
    setFailed(false)
    try { setReply(await request<Reply>(`/notes?sessionId=${encodeURIComponent(sessionId)}`, undefined, 'course')) } catch { setFailed(true) }
  }, [sessionId])
  useEffect(() => { void load() }, [load])

  if (failed) return <Hero topic={topic} say={copy.notesFailed}><button type="button" className="dt2-btn dt2-btn-accent" onClick={() => { void load() }}>{copy.retry}</button></Hero>
  if (!reply) return null
  if (reply.notes.length === 0) return <Hero topic={topic} say={copy.notesEmpty}><button type="button" className="dt2-btn dt2-btn-accent" onClick={showRoute}>{copy.toRoute}</button></Hero>
  const copyAll = async (): Promise<void> => {
    try { await navigator.clipboard.writeText(reply.markdown); setTold(copy.copied) } catch { setTold(copy.copyFailed) }
  }
  const save = async (): Promise<void> => {
    try { setTold(copy.saved((await post<{ path: string }>('/notes/save', { sessionId }, 'course')).path)) } catch (error) { setTold((error instanceof ApiError && copy.saveProblem(error.code)) || copy.saveFailed) }
  }
  const lessonOf = (id: string): LessonView | undefined => view.lessons.find((lesson) => lesson.id === id)
  const cover = covered ? copy.peek : null
  return (
    <div className="dt2-notes" data-dt2-course="notes" data-covered={covered}>
      <header className="dt2-notes-head">
        <Cover title={topic} draw />
        <div>
          <p className="dt2-route-kind">{copy.notes}</p>
          <h1>{topic}</h1>
          <p className="dt2-muted">{covered ? copy.coveredHint : copy.notesHint}</p>
        </div>
      </header>
      {/* 白板没开着的时候，小数字的字体要自己带上 */}
      <style>{SMALL}</style>
      <div className="dt2-notes-tools">
        <button type="button" className={covered ? 'dt2-btn' : 'dt2-btn dt2-btn-accent'} data-dt2-action="cover-notes" aria-pressed={covered} onClick={() => setCovered(!covered)}><Icon name={covered ? 'eye' : 'hide'} size={16} />{covered ? copy.uncover : copy.cover}</button>
        <button type="button" className="dt2-btn" data-dt2-action="save-notes" onClick={() => { void save() }}><Icon name="folder" size={16} />{copy.saveNotes}</button>
        <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="copy-notes" onClick={() => { void copyAll() }}><Icon name="copy" size={16} />{copy.copyNotes}</button>
        <span role="status">{told}</span>
      </div>
      {reply.notes.map((lesson, i) => (
        <section key={lesson.id} data-dt2-notes-of={lesson.id}>
          {lesson.unit && lesson.unit !== reply.notes[i - 1]?.unit && <p className="dt2-notes-unit">{lesson.unit}</p>}
          <h2><span>{copy.fromLesson(lesson.no)}</span><LessonName lesson={lesson} /></h2>
          {lesson.sheet && <article className="dt2-notes-sheet" key={String(covered)} style={{ fontFamily: familyOf(font) }}><SheetView sheet={lesson.sheet} cover={cover} /></article>}
          <div className="dt2-slips" style={{ fontFamily: familyOf(font) }}>
            {/* 挡住和打开时重新画，刚才点开的不留着 */}
            {lesson.slips.map((slip, at) => <SlipCard key={`${at}:${covered}`} slip={slip} cover={cover} onListen={() => { const target = lessonOf(lesson.id); if (target) void openLesson(target, 'board', slip.part, lesson.heardIn ?? null) }} />)}
            {lesson.own && (
              <article className="dt2-slip" data-kind="own" data-dt2-slip-own="">
                <header><b>{copy.ownWords}</b></header>
                {lesson.own.map((pieces, at) => <p key={at}><Said reviewed pieces={pieces} /></p>)}
              </article>
            )}
            {lesson.pauses.map((pause) => <PauseCard key={`${pause.id}:${covered}`} pause={pause} cover={cover} onLook={() => { const target = lessonOf(lesson.id); if (target) lookAt(target, pause) }} />)}
            {lesson.missed.map(({ question, answer, why, astray, options }, at) => (
              <article key={`missed-${at}:${covered}`} className="dt2-slip" data-kind="missed">
                <header><b>{copy.slips.missed}</b></header>
                <p><Words text={question} /></p>
                <p><strong>{cover === null ? <Line text={answer} /> : <Cloze label={cover}><Line text={answer} /></Cloze>}</strong></p>
                {cover === null && <><p className="dt2-muted"><Line text={why} /></p><Astray of={{ astray, why, options }} /></>}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
