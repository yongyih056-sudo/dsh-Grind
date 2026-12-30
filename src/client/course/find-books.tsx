import type { ReactNode } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'

import type { SelectionState, Title } from '../../model/book/textbook.js'
import type { Course } from '../../model/course/types.js'
import { DropHere, PaperPicker, useDropping } from '../book/picker.js'
import { useBookText } from '../book/text.js'
import { useWebText } from '../book/web-text.js'
import { borrowTray, broughtNow, closeDraft, trayState, useTray } from '../book/tray.js'
import { Choice } from '../ui/answer.js'
import { TutorFace, TutorFigure } from '../ui/tutor.js'
import { useChoiceKeys } from './parts.js'
import { chooseBooks, searchBooks, selectTopic, useCourse } from './state.js'
import { useCourseText } from './text.js'
import { Line } from '../ui/words.js'

const labels = {
  unspecified: ['难度没查到', 'Level unknown'], middle: ['初中', 'Middle school'], high: ['高中', 'High school'], college: ['大学基础', 'Introductory college'], advanced: ['大学进阶', 'Advanced college'],
  zh: ['中文', 'Chinese'], en: ['英文', 'English'],
  download: ['去下载', 'Get the PDF'], online: ['在线看', 'Read online'], buy: ['看出版社页面', 'Visit publisher'], unknown: ['看介绍', 'View details'],
}
const paceLabels = {
  quick: ['时间紧，先看', 'Short on time? Start with'], practice: ['动手试试', 'For practice'], exam: ['对照考纲看', 'Check against the syllabus'], depth: ['往深处读', 'For more depth'], start: ['先看', 'Start with'],
}
function Card({ book, first, topic, pace, i }: { book: Title; first: boolean; topic: string; pace: SelectionState['pace']; i: number }): ReactNode {
  const zh = i === 0
  const missing = zh ? '没查到' : 'Unknown'
  const chapter = book.chapters[topic]?.[i]
  const details = [
    [zh ? '作者' : 'Author', book.author],
    ...(book.title !== book.original ? [[zh ? '原名' : 'Original title', book.original]] : []),
    [zh ? '版次' : 'Edition', book.edition ? (zh && /^\d+$/.test(book.edition) ? `第 ${book.edition} 版` : book.edition) : missing],
    [zh ? '核实日期' : 'Checked', book.checked],
    [zh ? '格式' : 'Format', book.access === 'buy' ? (zh ? '纸书' : 'Print') : book.format],
    [zh ? '年份' : 'Year', book.year], [book.pdfChapter ? (zh ? '本章页数' : 'Chapter pages') : (zh ? '页数' : 'Pages'), book.pages],
    [zh ? '适合' : 'For', book.audience[i]], [zh ? '先会' : 'Prerequisites', book.needs[i]],
    [zh ? '注意' : 'Limitations', book.caveat[i]], [zh ? '来源' : 'Source', book.source],
  ]
  return <article className="dt2-biblio" data-dt2-title={book.id} data-first={first || undefined}>
    <div className="dt2-biblio-meta">{first && <strong>{zh ? '首选' : 'Best fit'}</strong>}{labels[book.language][i]} · {labels[book.level][i]} · {book.access === 'download' ? (book.format === 'PDF (chapter)' ? (zh ? '分章免费 PDF' : 'Free chapter PDFs') : (zh ? '免费 PDF' : 'Free PDF')) : book.access === 'buy' ? (zh ? '需购买或借阅' : 'Buy or borrow') : book.access === 'online' ? (zh ? '免费在线阅读' : 'Free online') : (zh ? '未确认可下载' : 'Download unconfirmed')}</div>
    <h3>{book.title}</h3>
    <p>{book.why[i]}</p>
    {first && book.level !== 'unspecified' && <p className="dt2-muted dt2-biblio-needs">{zh ? '读这本前' : 'Before you start'} · {book.needs[i]}</p>}
    {chapter && <p className="dt2-biblio-start">{paceLabels[pace ?? 'start'][i]} · {chapter}</p>}
    <div className="dt2-biblio-actions">
      <a className={first ? 'dt2-btn dt2-btn-accent' : 'dt2-btn'} href={book.url} target="_blank" rel="noopener noreferrer">{labels[book.access][i]} ↗</a>
      {book.access === 'download' && book.pdf && <a href={book.pdf} target="_blank" rel="noopener noreferrer">{book.pdfChapter ? (zh ? `第 ${book.pdfChapter} 章 PDF` : `Ch. ${book.pdfChapter} PDF`) : 'PDF'}{book.bytes ? ` · ${(book.bytes / 1e6).toFixed(1)} MB` : ''}</a>}
    </div>
    <details><summary>{zh ? '作者、先修要求和许可' : 'Author, prerequisites and license'}</summary>
      <dl>{details.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value ?? missing}</dd></div>)}
        <div><dt>{zh ? '许可' : 'License'}</dt><dd><a href={book.evidence} target="_blank" rel="noopener noreferrer">{book.license ?? (book.access === 'download' ? (zh ? '官方提供下载，没查到再分发许可' : 'Official download. Redistribution license unknown.') : (zh ? '没查到许可' : 'License unknown'))}</a></dd></div>
      </dl>
    </details>
  </article>
}

function Search({ selection, zh }: { selection: SelectionState; zh: boolean }): ReactNode {
  const { reply, busy } = useCourse()
  const { search } = selection
  if (reply?.choices) return <label className="dt2-book-topics">{zh ? '想看哪个方向的书？' : 'What subject should we look under?'}
    <select disabled={busy} defaultValue="" onChange={(event) => void selectTopic(event.target.value)}>
      <option disabled value="">{zh ? '选个方向' : 'Choose a topic'}</option>
      {reply.choices.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  </label>
  if (search) {
    const status = {
      pending: reply?.searching
        ? (zh ? '正在用 DSH 搜索，核对官网和 PDF。可以随时跳过。' : 'Searching with DSH and checking official pages and PDFs. You can skip this.')
        : (zh ? '上次搜索中断了。可以放自己的书，或直接开始。' : 'Search was interrupted. Add a book or start without one.'),
      failed: zh ? '这次没连上，或没能核实书的出处。可以直接开始。' : 'Couldn’t connect or verify the source. You can still start.',
      unavailable: zh ? '这个对话暂时用不了 DSH 搜索。可以放自己的书，或直接开始。' : 'DSH search is unavailable here. Add your own book or start without one.',
      empty: zh ? '没有找到能核实的其他教材。' : 'No further books could be verified.',
      done: zh ? '已核对官网信息。' : 'Checked against the official site.',
    }
    return <p role="status" className="dt2-muted" data-dt2-search={search}>{status[search]}</p>
  }
  if (!reply?.query) return null
  return <div className="dt2-book-search">
    <p>{zh ? '用 DSH 搜 1 次，可能会用掉额度。搜索词是' : 'One search with DSH may use credits. Search terms'} <bdi>{reply.query}</bdi></p>
    <button type="button" className="dt2-btn" disabled={busy} data-dt2-action="find-online" onClick={() => void searchBooks()}>{zh ? '联网找书' : 'Search online'}</button>
  </div>
}

/** 选项的号一直不变，摆出来的先后可以换：「不用书」总放最后。 */
const ORDER = [0, 1, 3, 2] as const

function Desk({ course, selection, web }: { course: Course; selection: SelectionState; /** 说了要照网上的课学。 */ web: boolean }): ReactNode {
  const { sessionId, locale } = course
  const { step, cards = [], topic } = selection
  const zh = locale === 'zh'
  const online = useWebText()
  const books = useBookText()
  const { busy } = useCourse()
  useLayoutEffect(() => borrowTray(sessionId, selection.draft), [sessionId])
  const tray = useTray()
  const { catches, over } = useDropping()
  const ready = trayState(tray)
  const finish = async (use: boolean): Promise<void> => {
    if (await chooseBooks(use ? 'use' : 'skip', use ? broughtNow()?.books : undefined)) closeDraft(sessionId)
  }
  return <section className="dt2-book-desk" {...catches}>
    <div className="dt2-biblio-actions">
      {step === 'own' && <button type="button" className="dt2-btn" disabled={busy} onClick={() => void chooseBooks('find')}>{zh ? '帮我找一本' : 'Find me a book'}</button>}
      <button type="button" className="dt2-btn dt2-btn-quiet" disabled={busy} data-dt2-action="skip-books" onClick={() => void finish(false)}>{zh ? '先不用书，直接开始' : 'Start without a book'}</button>
    </div>
    {step === 'find' && !!cards.length && <div className="dt2-biblios">
      {cards.map((book, n) => <Card key={book.id} book={book} first={!n} pace={selection.pace} topic={topic ?? ''} i={zh ? 0 : 1} />)}
    </div>}
    {step === 'find' && <Search selection={selection} zh={zh} />}
    <div className="dt2-grill-card dt2-book-drop">
      <b>{web ? online.pick : step === 'find' && cards.length ? (zh ? '下载好以后，把文件拖到这里' : 'After downloading, drop the file here') : (zh ? '把教材拖到这里' : 'Drop your book here')}</b>
      <p className="dt2-muted">{web ? online.keep : zh ? '文件留在本机。导师读到哪几页，才把那几页的文字发给模型。' : 'Files stay on this device. Text goes to the model as the tutor reads the selected pages.'}</p>
      <PaperPicker textbook topic={course.topic} web={web} />
      {ready === 'folder' && <p className="dt2-muted">{books.folderFirst}</p>}
      {ready === 'pick' && <p className="dt2-muted">{zh ? '勾选想学的章节。' : 'Choose the chapters to study.'}</p>}
      {ready !== 'none' && <button type="button" className="dt2-btn dt2-btn-accent" disabled={busy || ready !== 'ready'} data-dt2-action="use-books" onClick={() => void finish(true)}>{zh ? '照选好的内容排课' : 'Plan from my selection'}</button>}
    </div>
    {over && <DropHere textbook />}
  </section>
}

export function FindBooks({ course, selection }: { course: Course; selection: SelectionState }): ReactNode {
  const { busy, error } = useCourse()
  const copy = useCourseText()
  const online = useWebText()
  const zh = course.locale === 'zh'
  const ask = selection.step === 'ask'
  const [web, setWeb] = useState(false)
  const pick = (at: number): void => {
    const choice = ORDER[at]
    setWeb(choice === 3)
    void chooseBooks(choice === 1 ? 'find' : choice === 2 ? 'skip' : 'own')
  }
  useChoiceKeys(ORDER.length, ask && !busy, pick)
  const title = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => { title.current?.focus({ preventScroll: true }) }, [selection.step])
  return <div className="dt2-grill dt2-find" data-dt2-course="textbooks">
    <TutorFigure />
    <div className="dt2-grill-main">
      <div className="dt2-grill-say"><TutorFace size={34} /><div>
        <h2 className="dt2-grill-q" tabIndex={-1} ref={title}>{ask ? (zh ? '要不要照着一本书或一门课学？' : 'Would you like to follow a textbook or a course?') : selection.step === 'own' ? web ? online.which : (zh ? '想看哪几章？' : 'Which chapters would you like to study?') : selection.cards?.length ? (zh ? '选一本适合你的书' : 'Choose a textbook') : (zh ? '书单里还没找到合适的' : 'No close match in the catalog')}</h2>
        <p className="dt2-muted"><Line text={course.topic} /></p>
      </div></div>
      {ask ? <div className="dt2-grill-card dt2-grill-options">
        {ORDER.map((choice, at) =>
          <Choice key={choice} index={at} disabled={busy} data-dt2-book-choice={choice} onPick={() => pick(at)}>{(zh ? ['我有书，放进来', '帮我找一本', '不用书，直接讲', '照网上的一门课学'] : ['Add my book', 'Find me a book', 'Start without a book', 'Follow an online course'])[choice]}</Choice>)}
      </div> : <Desk course={course} selection={selection} web={web} />}
      {error && <p className="dt2-error" role="alert">{copy.failed}</p>}
    </div>
  </div>
}
