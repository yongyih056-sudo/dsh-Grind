/** 主页：先看今天，再接着上次学或者说一个新主题；以前学过的摆在下面。每次只有一个蓝色按钮，指着最该做的那件事。 */
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import { useEffect, useLayoutEffect, useRef } from 'react'

import { DropHere, PaperPicker, useDropping } from '../book/picker.js'
import { useBookText } from '../book/text.js'
import { articlesIn, booksIn, examsIn, readAs, trayState, useTray } from '../book/tray.js'
import { COURSE_KINDS } from '../../model/course/types.js'
import { isDone } from '../../model/done.js'
import type { StudyTopic } from '../../model/study.js'
import { useCourseText } from '../course/text.js'
import { BOARD_STYLES } from '../lecture/styles.js'
import { STYLES } from '../styles.js'
import { useLocale } from '../text.js'
import { visibleInterval } from '../visibility.js'
import { Cover } from '../ui/cover.js'
import { Backdrop } from '../ui/glass.js'
import { Icon } from '../ui/icons.js'
import { About } from './about.js'
import { RecallTeaser } from './recall.js'
import { JustRemoved } from './remove.js'
import { SampleCard } from './sample-lesson.js'
import { nameOf, Shelf } from './shelf.js'
import { editDraft, getStudy, homeShown, loadTopics, openSample, openTopic, startIdea, startTopic, useStudy } from './state.js'
import { STUDY_STYLES } from './styles.js'
import { progressText, resumeText, useStudyText, whenText } from './text.js'
import { Today } from './today.js'
import { Style } from '../ui/style.js'

const KIND_ICONS = { short: 'spark', long: 'route', review: 'clock', paper: 'file' } as const

/** 说一个主题，挑一种学法就能开始。基础、目标、有多少时间，都在后面用选择题问。 */
function Composer({ first, over }: { readonly first: boolean; readonly over: boolean }): ReactNode {
  const copy = useStudyText()
  const course = useCourseText()
  const { draft, starting, startError } = useStudy()
  const paper = useBookText()
  const tray = useTray()
  const papers = trayState(tray)
  // 带了资料可以不写题目，照着资料学；资料还没读好、章节还没勾，就先不能开始
  const [exams, articles, books] = [examsIn(tray).length > 0, articlesIn(tray).length > 0, booksIn(tray)]
  /** 选了读论文，手上还没有论文。 */
  const missing = draft.kind === 'paper' && !articles
  const ready = missing ? false : papers === 'none' ? draft.topic.trim() !== '' : papers === 'ready'
  // 放了往年卷子，多半是要备考；放了论文，多半是要读懂它。他自己挑过学法就不动
  useEffect(() => {
    if (draft.chosen) return
    const kind = exams ? 'review' : articles ? 'paper' : draft.kind === 'paper' ? 'short' : draft.kind
    if (kind !== draft.kind) editDraft({ kind })
  }, [exams, articles])
  // 说了要读论文，又放进来一份程序没看出来的：就是它。他自己改成别的，不再替他改回来
  const taken = useRef(new Set<number>())
  useEffect(() => {
    const one = missing && draft.chosen ? books.find(({ key }) => !taken.current.has(key)) : undefined
    if (one) { taken.current.add(one.key); readAs(one.key, 'article') }
  }, [draft.kind, books.length])
  const { source } = draft
  const form = useRef<HTMLFormElement | null>(null)
  // 带着材料过来的，直接看到填好的这一块
  useEffect(() => { if (source) { form.current?.scrollIntoView?.({ block: 'center' }); form.current?.querySelector('textarea')?.focus({ preventScroll: true }) } }, [source])
  const submit = (event: FormEvent): void => { event.preventDefault(); void startTopic() }
  const onKeyDown = (event: KeyboardEvent): void => {
    // 输入法选字时的回车不算提交
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    void startTopic()
  }
  return (
    <section className="dt2-home-new">
      <h2 className="dt2-home-h">{copy.newHeading}</h2>
      <form ref={form} className="dt2-composer" data-dt2-form="new-topic" data-ready={ready} onSubmit={submit}>
        {source && (
          <p className="dt2-material" data-dt2-material={source.kind}>
            <Icon name={source.kind === 'file' ? 'file' : 'chat'} size={16} />
            <span>{copy.material[source.kind]}</span><b>{source.name}</b>
            <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-action="drop-material" aria-label={copy.dropMaterial} title={copy.dropMaterial} disabled={starting} onClick={() => editDraft({ source: undefined })}><Icon name="close" size={14} /></button>
          </p>
        )}
        <div className="dt2-composer-ask">
          <textarea className="dt2-composer-text" name="topic" rows={1} aria-label={copy.topic} value={draft.topic} placeholder={papers === 'none' ? copy.topicPlaceholders[draft.kind] : exams ? paper.exam.topic : articles ? paper.article.topic : paper.topic} maxLength={300} disabled={starting} onChange={(event) => editDraft({ topic: event.target.value.replace(/\n/g, ' ') })} onKeyDown={onKeyDown} />
          <button type="submit" className={ready ? 'dt2-btn dt2-btn-accent dt2-composer-go' : 'dt2-btn dt2-composer-go'} data-dt2-action="start-topic" disabled={starting || !ready} title={papers === 'folder' ? paper.folderFirst : papers === 'wait' ? paper.wait : papers === 'scan' ? paper.scan.first : papers === 'pick' ? paper.pick : missing ? (papers === 'none' ? paper.article.first : paper.article.which) : undefined}>{starting ? copy.starting : papers === 'wait' ? paper.wait : copy.start}</button>
        </div>
        <PaperPicker want={missing && papers !== 'wait'} topic={draft.topic} />
        <fieldset className="dt2-kinds" aria-label={copy.switchLabel} disabled={starting}>
          {COURSE_KINDS.map((kind) => (
            <label key={kind} className="dt2-kind">
              <input type="radio" name="kind" value={kind} checked={draft.kind === kind} onChange={() => editDraft({ kind, chosen: true })} />
              <Icon name={KIND_ICONS[kind]} size={20} />
              <span><b>{course.kinds[kind]}</b><small>{course.kindHints[kind]}</small></span>
            </label>
          ))}
        </fieldset>
        {over && <DropHere />}
      </form>
      {startError !== null && <p className="dt2-error" role="alert">{startError === 'no-workspace' ? copy.noWorkspace : startError === 'model-gone' ? copy.model.startGone : copy.startFailed}</p>}
      {first && papers === 'none' && copy.ideas[draft.kind].length > 0 && (
        <div className="dt2-ideas" role="group" aria-label={copy.ideasLabel}>
          <p className="dt2-ideas-h">{copy.ideasLabel}</p>
          {copy.ideas[draft.kind].map((topic, i) => (
            <button key={topic} type="button" className="dt2-idea" style={{ '--n': i } as Record<string, number>} disabled={starting} onClick={() => { void startIdea(topic) }}>
              <Cover title={topic} draw /><span>{starting && draft.topic === topic ? copy.starting : topic}</span>
            </button>
          ))}
        </div>
      )}
      {first && <SampleCard quiet />}
    </section>
  )
}

/** 接着上次：一行就够，不抢今天的风头。点名字到课程页，点按钮直接接着上。已经在写新主题时，蓝色按钮让给「开始」。 */
function Resume({ topic, quiet }: { readonly topic: StudyTopic; readonly quiet: boolean }): ReactNode {
  const copy = useStudyText()
  const locale = useLocale()
  return (
    <section className="dt2-resume" data-dt2-latest={topic.sessionId}>
      <button type="button" className="dt2-resume-open" onClick={() => openTopic(topic.sessionId)}>
        <Cover title={nameOf(topic)} />
        <span className="dt2-resume-name">{topic.title}</span>
        <span className="dt2-resume-at">{progressText(copy, topic)} · {whenText(copy, locale, topic.lastAt)}</span>
      </button>
      <button type="button" className={quiet ? 'dt2-btn' : 'dt2-btn dt2-btn-accent'} data-dt2-action="resume" onClick={() => openTopic(topic.sessionId, topic.course?.phase === 'learning' ? 'next' : 'route')}>{resumeText(copy, topic)}</button>
    </section>
  )
}

/** 进了一个主题再回来，还停在刚才点的地方。从 DSH 别处过来就从头看。 */
let leftAt = 0

/** `openable`：对话还在不在。归档或删掉的打不开，不列出来。 */
export function Home({ openable = () => true }: { readonly openable?: (sessionId: string) => boolean }): ReactNode {
  const copy = useStudyText()
  const { topics, order, failed, draft } = useStudy()
  const root = useRef<HTMLDivElement | null>(null)
  const { over, catches } = useDropping()
  const busy = trayState(useTray()) !== 'none'
  useEffect(() => { void loadTopics(); return homeShown() }, [])
  useLayoutEffect(() => {
    const el = root.current
    if (el) el.scrollTop = leftAt
    return () => { leftAt = getStudy().place === 'home' ? 0 : el?.scrollTop ?? 0 }
  }, [])

  const all = (order ?? []).filter(openable).flatMap((id) => topics[id] ?? [])
  const known = all.filter(({ deletedAt }) => !deletedAt)
  // 收起来的不当成「接着上次」；还有没学完的，就不拿学完的来接着
  const out = known.filter(({ away }) => !away)
  const latest = out.find((topic) => !isDone(topic)) ?? out[0]
  // 导师在排课，排好了这里自己就变，不用学习者来回点
  const planning = out.some(({ course }) => course?.phase === 'planning')
  useEffect(() => {
    if (!planning) return undefined
    return visibleInterval(() => { void loadTopics() }, 4000)
  }, [planning])
  return (
    <div ref={root} className="dt2-home" data-dt2-root="home" {...catches}>
      <Backdrop /><Style css={STYLES + BOARD_STYLES + STUDY_STYLES} />
      <div className="dt2-home-body" data-first={known.length === 0}>
        <About />
        <Today />
        {failed && (
          <div className="dt2-home-failed" role="alert">
            <span>{copy.loadFailed}</span>
            <button type="button" className="dt2-btn" onClick={() => { void loadTopics() }}>{copy.retry}</button>
          </div>
        )}
        {latest && <Resume topic={latest} quiet={busy || draft.topic.trim() !== ''} />}
        <RecallTeaser openable={openable} />
        {/* 读到有没有旧主题之前先不画，免得表单出现后又被顶下去 */}
        {(order !== null || failed) && <Composer first={known.length === 0} over={over} />}
        {/* 只有一门课时上面已经有了；更早的主题没有课程页，要整理只能在这里 */}
        {(known.length > 1 || known.some(({ course, away }) => away || !course) || all.length > known.length) && <Shelf topics={all} />}
        {latest && <button type="button" className="dt2-btn dt2-btn-quiet dt2-home-sample" data-dt2-action="sample" onClick={openSample}><Icon name="play" size={16} />{copy.sampleAgain}</button>}
        {/* 画是二次创作，授权要求写上原作者 */}
        <p className="dt2-home-credit">{copy.artCredit}</p>
      </div>
      <JustRemoved />
    </div>
  )
}
