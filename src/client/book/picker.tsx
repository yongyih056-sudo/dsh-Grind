/**
 * 主页上放教材和往年卷子：一份一张卡，左边是它的第一页。教材的右边是目录，勾要学的章节，勾上的像用荧光笔划过；
 * 卷子的右边是剪下来的前几道题，论文的右边是找到的头几张图和表，看得见程序认对了没有。
 */
import type { DragEvent, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { branchesOf, tickedOf } from '../../model/book/pick.js'
import type { Branch, Ticked } from '../../model/book/pick.js'
import { countParts, showcase } from '../../model/book/article.js'
import { ACCEPT, PHOTOS } from '../../model/book/formats.js'
import { onlyWords, pageName, shortName, within } from '../../model/book/types.js'
import type { Book, Chapter, PaperRole } from '../../model/book/types.js'
import { useLocale } from '../text.js'
import { Icon } from '../ui/icons.js'
import { Clip } from './clip.js'
import { ScanAsk, ScanBar } from './scan.js'
import { chosenFolder, droppedFolders, walkFolders } from './folder.js'
import { useSheet } from './sheets.js'
import { useBookText } from './text.js'
import { WebPut, WebRetry } from './web.js'
import { useWebText } from './web-text.js'
import { addFiles, addFolder, articlesIn, bookProgress, chooseByPage, confirmFolder, dismissFolder, dropPaper, examsIn, forget, loadKept, morePhotos, MUCH, nameOfPaper, needsScan, pagesIn, readAs, setRange, slotsLeft, spansOf, takeKept, tick, tickAll, useTray } from './tray.js'
import type { Paper, PendingFolder } from './tray.js'

/** 目录不长就全摊开，长的先只看每一章。 */
const SHORT = 14

/** 不勾章节也行：带了卷子或者论文，教材只是拿来翻的。 */
type Lax = 'exam' | 'article' | undefined
const ROLES: readonly PaperRole[] = ['book', 'exam', 'article']
/** 往年卷子要把题剪成图，只有字的剪不了。 */
const rolesOf = ({ kind }: Book): readonly PaperRole[] => (kind === 'text' ? ['book', 'article'] : ROLES)

function Tick({ state, onTick, label, children }: { readonly state: Ticked; readonly onTick: () => void; readonly label: string; readonly children: ReactNode }): ReactNode {
  const box = useRef<HTMLInputElement | null>(null)
  useEffect(() => { if (box.current) box.current.indeterminate = state === 'some' }, [state])
  return (
    <label className="dt2-toc-row" data-ticked={state}>
      <input ref={box} type="checkbox" checked={state === 'all'} aria-label={label} onChange={onTick} />
      <i className="dt2-toc-box" aria-hidden="true">{state === 'all' && <Icon name="check" size={13} />}</i>
      {children}
    </label>
  )
}

function Contents({ paper, book, lax }: { readonly paper: Paper; readonly book: Book; readonly lax: Lax }): ReactNode {
  const copy = useBookText()
  const locale = useLocale()
  const branches = branchesOf(book.chapters)
  const chosen = new Set(paper.chosen)
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set(book.chapters.length <= SHORT ? branches.map(({ at }) => at) : []))
  const row = ({ title, from, to }: Chapter, at: number, state: Ticked): ReactNode => (
    <Tick state={state} label={title} onTick={() => tick(paper.key, at)}><span className="dt2-toc-name"><span><b>{title}</b></span></span><small>{pageName(book, from, to, locale)}</small></Tick>
  )
  const branch = (one: Branch): ReactNode => (
    <li key={one.at}>
      <div className="dt2-toc-line">
        {row(one.chapter, one.at, tickedOf(one, chosen))}
        {one.subs.length > 0 && <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon dt2-toc-more" aria-expanded={open.has(one.at)} aria-label={copy.open(one.chapter.title)} title={copy.open(one.chapter.title)} onClick={() => { const next = new Set(open); if (!next.delete(one.at)) next.add(one.at); setOpen(next) }}><Icon name="forward" size={14} /></button>}
      </div>
      {one.subs.length > 0 && open.has(one.at) && <ul>{one.subs.map(({ at, chapter }) => <li key={at}>{row(chapter, at, chosen.has(at) ? 'all' : 'none')}</li>)}</ul>}
    </li>
  )
  return (
    <div className="dt2-toc" data-dt2-toc={book.id}>
      <p className="dt2-toc-ask"><span>{lax === 'exam' ? copy.exam.which : lax === 'article' ? copy.article.lookup : book.kind === 'web' ? copy.whichWeb : copy.which}</span><button type="button" className="dt2-btn-link" data-dt2-action="tick-all" onClick={() => tickAll(paper.key, paper.chosen.length === 0)}>{paper.chosen.length === 0 ? copy.all : copy.none}</button></p>
      <ul>{branches.map(branch)}</ul>
    </div>
  )
}

/** 没有目录的，就说第几页到第几页。印着页码的照印的数。 */
function Pages({ paper: { key, range }, book: { pages, shift: printed, chapters } }: { readonly paper: Paper; readonly book: Book }): ReactNode {
  const copy = useBookText()
  const shift = printed && range[0] > printed ? printed : 0
  const input = (label: string, value: number, onSet: (value: number) => void): ReactNode => (
    <input type="number" className="dt2-input" aria-label={label} min={1} max={pages - shift} key={label + '-' + shift + '-' + value} defaultValue={value - shift} onBlur={(event) => onSet(Number(event.target.value) + shift)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() } }} />
  )
  return <p className="dt2-toc-pages"><span>{printed && !shift ? copy.index.sheet : chapters.length ? copy.index.range : copy.noChapters}</span>{input(copy.from, range[0], (from) => setRange(key, from, range[1]))}<span>{copy.until}</span>{input(copy.to, range[1], (to) => setRange(key, range[0], to))}</p>
}

/** `busy`：正在照着图认字，有一道光扫过去。 */
function Front({ book, busy }: { readonly book: Book; readonly busy: boolean }): ReactNode {
  const sheet = useSheet(book.id, 1)
  return <span className="dt2-paper-front" style={{ aspectRatio: `1 / ${book.tall}` }} data-wide={book.tall < 1 ? '' : undefined} data-photo={book.kind === 'photos' ? '' : undefined} data-busy={busy ? '' : undefined}>{sheet?.src ? <img src={sheet.src} alt="" draggable={false} /> : <Icon name={book.kind === 'web' ? 'globe' : 'book'} size={22} />}</span>
}

/** 剪出来的头几道题，叠着露个头。 */
const PEEK = 3
function Snips({ book, last }: { readonly book: Book; readonly last: boolean }): ReactNode {
  const copy = useBookText()
  const { exam } = book
  const count = exam?.papers.reduce((sum, { questions }) => sum + questions.length, 0) ?? 0
  return (
    <div className="dt2-snips" data-dt2-snips={count}>
      <p>{exam ? copy.exam.found(exam.papers.length, count) : copy.exam.later}</p>
      {count > 0 && <div aria-hidden="true">{exam!.papers.flatMap(({ questions }) => questions).slice(0, PEEK).map(({ at, cuts, start }) => <span key={at.join()}><Clip book={book.id} cuts={cuts} peek start={start} /></span>)}</div>}
      {last && <small>{copy.exam.next}</small>}
    </div>
  )
}

/** 论文里找到的头几张图和表。没编号的论文（多半是文科的）没有，就只说一句。 */
function Pieces({ book, last }: { readonly book: Book; readonly last: boolean }): ReactNode {
  const copy = useBookText()
  const parts = book.article?.parts
  const { figure, table, formula } = countParts(parts ?? [])
  return (
    <div className="dt2-snips" data-dt2-pieces={parts?.length ?? ''}>
      <p>{parts ? copy.article.found(figure, table, formula) : copy.article.reading}</p>
      {parts && parts.length > 0 && <div aria-hidden="true">{showcase(parts, PEEK).map(({ id, cuts, text }) => <span key={id}><Clip book={book.id} cuts={cuts} peek start={text} /></span>)}</div>}
      {last && <small>{copy.article.next}</small>}
    </div>
  )
}

/** `lead`：这是第一份等着认字的。`lax`：带了卷子或者论文，教材不勾章节也行。`last`：几份卷子、几篇论文里的最后一份，接下来会怎样只在这里说一遍。 */
function PaperCard({ paper, lax, last, lead, textbook }: { readonly textbook: boolean; readonly paper: Paper; readonly lax: Lax; readonly last: boolean; readonly lead: boolean }): ReactNode {
  const copy = useBookText()
  const web = useWebText()
  const { key, name, book, trouble, role, now, photos } = paper
  const more = useRef<HTMLInputElement | null>(null)
  const indexing = book?.index?.state === 'reading'
  useEffect(() => {
    if (!indexing) return undefined
    const timer = setInterval(() => { void bookProgress(key) }, 900)
    return () => clearInterval(timer)
  }, [key, indexing])
  const count = pagesIn(paper)
  const firstPick = book?.index?.picks?.[0]?.[0]
  const same = book?.index?.picks && JSON.stringify(book.index.picks) === JSON.stringify(spansOf(paper))
  // 只说选了的那几页里有几页；封面、插页没有字是常事
  const mute = book ? book.blank.filter((no) => within(spansOf(paper), no) && !book.scan?.todo.includes(no)).length : 0
  const busy = now !== undefined && now.trouble === undefined
  // 扫描的，一页都还没认：先认字，别的等认好了再说
  const unread = needsScan(paper)
  const read = book?.scan ? book.scan.all.length - book.scan.todo.length : 0
  return (
    <li className="dt2-paper" data-dt2-paper={trouble !== undefined ? 'failed' : !book ? 'reading' : busy ? 'scanning' : unread ? 'unread' : 'ready'}>
      {book ? <Front book={book} busy={busy} /> : <span className="dt2-paper-front" aria-hidden="true">{trouble !== undefined ? <Icon name="alert" size={22} /> : <><i /><i /><i /></>}</span>}
      <div className="dt2-paper-head">
        <b title={name}>{nameOfPaper(paper)}</b>
        <p role={trouble !== undefined ? 'alert' : 'status'}>{trouble !== undefined ? copy.trouble[trouble] ?? web.trouble[trouble] ?? copy.trouble.failed : book ? role !== 'book' || unread ? copy.size[book.kind](book.pages) : <>{copy.size[book.kind](book.pages)} · {lax && count === 0 ? (lax === 'exam' ? copy.exam.whole : copy.article.whole) : <span data-none={count === 0 ? '' : undefined}>{copy.chosen(count, onlyWords(book.kind) ? '段' : book.kind === 'slides' || book.kind === 'photos' ? '张' : '页')}</span>}</> : photos ? copy.developing : copy.reading}</p>
        {book?.index && book.index.state !== 'ready' && <p data-dt2-progress={book.index.state}>
          <span role="status">{firstPick && indexing ? (book.index.through ?? 0) < firstPick ? copy.index.starting(firstPick) : copy.index.picking(book.index.through!) : copy.index[book.index.state](book.index.through ?? book.index.done, book.pages)}</span>{' '}
          <button type="button" className="dt2-btn-link" data-dt2-action="index-book" onClick={() => void bookProgress(key, indexing ? 'paused' : 'reading')}>{indexing ? copy.index.pause : copy.index.go}</button>{' '}
          {count > 0 && count < book.pages && !(same && (indexing || book.index.state === 'selected')) &&
            <button type="button" className="dt2-btn-link" data-dt2-action="index-picks" onClick={() => void bookProgress(key, 'reading', spansOf(paper))}>{copy.index.pick(count)}</button>}
        </p>}
        {book?.index && role === 'book' && book.chapters.length > 0 && <p>
          <button type="button" className="dt2-btn-link" data-dt2-action="by-page" disabled={busy} onClick={() => chooseByPage(key, !paper.byPage)}>{paper.byPage ? copy.index.byChapter : copy.index.byPage}</button>
        </p>}
        {book?.scan && read > 0 && !busy && <p>{copy.scan.done(read, book.pages, copy.scan.who(book.scan.by), book.kind === 'photos')}</p>}
        {mute > 0 && !unread && <p>{copy.some(mute)}</p>}
        {photos && book && !busy && (
          <p>
            <input ref={more} type="file" hidden multiple accept={PHOTOS} data-dt2-more="" onChange={(event) => { void morePhotos(key, [...event.target.files ?? []], copy.photos); event.target.value = '' }} />
            <button type="button" className="dt2-btn-link" data-dt2-action="more-photos" onClick={() => more.current?.click()}>{copy.more}</button>
          </p>
        )}
        {(trouble === 'web-closed' || trouble === 'web-thin') && paper.link && <WebRetry id={key} link={paper.link} tried={!!paper.triedPaid} />}
        {book?.source && <p data-dt2-source={book.source.by}>{web.pages(book.source.from)}{book.source.by === 'deepseek' && ` · ${web.paid}`} · <a href={book.source.url} target="_blank" rel="noopener noreferrer">{web.site} ↗</a></p>}
        {book && !unread && !textbook && book.kind !== 'web' && (
          <div className="dt2-seg" role="group" aria-label={copy.role} data-of={rolesOf(book).length} data-at={rolesOf(book).indexOf(role)}>
            {rolesOf(book).map((one) => <button key={one} type="button" className="dt2-seg-item" aria-pressed={role === one} data-dt2-role={one} onClick={() => readAs(key, one)}>{copy.roles[one]}</button>)}
          </div>
        )}
      </div>
      <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-action="drop-paper" aria-label={copy.remove} title={copy.remove} onClick={() => dropPaper(key)}><Icon name="close" size={16} /></button>
      {book && (busy ? <ScanBar paper={paper} photos={book.kind === 'photos'} /> : <ScanAsk paper={paper} book={book} lead={lead} />)}
      {book && (!unread || book.index) && (role === 'exam' ? <Snips book={book} last={last} /> : role === 'article' ? <Pieces book={book} last={last} /> : !paper.byPage && book.chapters.length > 0 ? <Contents paper={paper} book={book} lax={lax} /> : <Pages paper={paper} book={book} />)}
    </li>
  )
}

function FolderPick({ folder, left }: { readonly folder: PendingFolder; readonly left: number }): ReactNode {
  const copy = useBookText()
  const box = useRef<HTMLDivElement | null>(null)
  const [picked, setPicked] = useState<readonly string[]>(() => folder.items.slice(0, left).map(({ id }) => id))
  useEffect(() => { box.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }) }, [])
  const known = new Set(folder.items.map(({ id }) => id))
  const effective = picked.filter((id) => known.has(id)).slice(0, left)
  const chosen = new Set(effective)
  const firstCount = Math.min(left, folder.items.length)
  const title = folder.roots.length > 0 ? folder.roots.join(copy.folderPick.separator) : copy.folderPick.title
  const toggle = (id: string): void => {
    setPicked(() => {
      if (chosen.has(id)) return effective.filter((one) => one !== id)
      return effective.length < left ? [...effective, id] : effective
    })
  }
  const skippedNote = folder.skipped > 0 ? ` ${copy.folderPick.skipped(folder.skipped)}` : ''
  return (
    <div ref={box} className="dt2-paper dt2-folder-pick" data-dt2-folder-pick={folder.items.length}>
      <span className="dt2-paper-front dt2-folder-front" aria-hidden="true"><Icon name="folder" size={26} /></span>
      <div className="dt2-paper-head">
        <b title={title}>{title}</b>
        <p role="status">{left === 0 ? copy.folderPick.full : copy.folderPick.found(folder.items.length, left)}{skippedNote}</p>
      </div>
      <div className="dt2-toc">
        {left > 0 && (
          <p className="dt2-toc-ask">
            <span>{copy.folderPick.pick(effective.length, left)}</span>
            <button type="button" className="dt2-btn-link" data-dt2-action="folder-toggle" onClick={() => setPicked(effective.length > 0 ? [] : folder.items.slice(0, firstCount).map(({ id }) => id))}>{effective.length > 0 ? copy.none : copy.folderPick.first(firstCount)}</button>
          </p>
        )}
        <ul>
          {folder.items.map((item) => {
            const label = item.kind === 'photos' ? (item.name ? `${item.name} · ${copy.photos(item.files.length)}` : copy.photos(item.files.length)) : item.name
            const checked = chosen.has(item.id)
            const disabled = !checked && effective.length >= left
            return (
              <li key={item.id}>
                <label className="dt2-toc-row" data-ticked={checked ? 'all' : 'none'} data-disabled={disabled ? '' : undefined}>
                  <input type="checkbox" checked={checked} disabled={disabled} aria-label={label} onChange={() => toggle(item.id)} />
                  <i className="dt2-toc-box" aria-hidden="true">{checked && <Icon name="check" size={13} />}</i>
                  <span className="dt2-toc-name"><span><b>{label}</b></span></span>
                </label>
              </li>
            )
          })}
        </ul>
        <div className="dt2-folder-actions">
          <button type="button" className="dt2-btn dt2-btn-accent" data-dt2-action="confirm-folder" disabled={effective.length === 0} onClick={() => confirmFolder(effective)}>{copy.folderPick.add(effective.length)}</button>
          <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="cancel-folder" onClick={dismissFolder}>{copy.folderPick.cancel}</button>
        </div>
      </div>
    </div>
  )
}

/** 论文的文件名常常是一串数字，写它自己的名字才认得出来。 */
const keptName = ({ name, article }: Book): string => (article?.likely ? article.title : undefined) ?? name
export function PaperPicker({ textbook = false, topic = '', web = false, beside }: { /** 「照网上的课学」旁边再放一个来处。 */ readonly beside?: ReactNode;  readonly textbook?: boolean; /** 他写了想学什么。 */ readonly topic?: string; /** 说了要照网上的课学，一上来就摊开。 */ readonly web?: boolean }): ReactNode {
  const copy = useBookText()
  const { papers, kept, folder, pending } = useTray()
  const file = useRef<HTMLInputElement | null>(null)
  const whole = useRef<HTMLInputElement | null>(null)
  const list = useRef<HTMLUListElement | null>(null)
  useEffect(() => { void loadKept() }, [])
  // 拖进来时这一块可能不在屏幕上，放好以后让他看得见
  const count = useRef(papers.length)
  useEffect(() => { if (papers.length > count.current) list.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); count.current = papers.length }, [papers.length])
  const rest = (kept ?? []).filter(({ id }) => !papers.some(({ book }) => book?.id === id)).slice(0, 4)
  const [exams, articles] = [examsIn({ papers }), articlesIn({ papers })]
  const lax: Lax = exams.length > 0 ? 'exam' : articles.length > 0 ? 'article' : undefined
  const waiting = papers.find((paper) => needsScan(paper) && (!paper.now || paper.now.trouble !== undefined))?.key
  const total = papers.reduce((sum, paper) => sum + pagesIn(paper), 0)
  const left = slotsLeft({ papers })
  return (
    <div className="dt2-papers">
      {papers.length > 0 && <ul ref={list}>{papers.map((paper) => <PaperCard textbook={textbook} key={paper.key} paper={paper} lax={lax} last={paper.key === exams.at(-1)?.key || paper.key === articles.at(-1)?.key} lead={paper.key === waiting} />)}</ul>}
      {pending && <FolderPick key={pending.key} folder={pending} left={left} />}
      {total > MUCH && <p className="dt2-papers-note" role="status">{copy.much(total)}</p>}
      {web && <WebPut topic={topic} start />}
      <div className="dt2-papers-put">
        <input ref={file} type="file" hidden multiple accept={ACCEPT} data-dt2-file="" onChange={(event) => { addFiles([...event.target.files ?? []], copy.photos); event.target.value = '' }} />
        <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="put-papers" onClick={() => file.current?.click()}><Icon name="book" size={18} />{textbook ? copy.putBook : copy.put}</button>
        <input ref={whole} type="file" hidden multiple {...{ webkitdirectory: '' }} data-dt2-folder="" onChange={(event) => { const found = chosenFolder([...event.target.files ?? []]); event.target.value = ''; if (found.length > 0) addFolder(found) }} />
        <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="put-folder" onClick={() => whole.current?.click()}><Icon name="folder" size={18} />{copy.putFolder}</button>
        <small>{papers.length > 0 ? (textbook ? null : copy.stay) : copy.putHint}</small>
      </div>
      {folder && <p className="dt2-papers-note" role="status" data-dt2-folder-note="">{copy.folder(folder.added, folder.left, folder.skipped)}</p>}
      {!web && <WebPut topic={topic} beside={beside} />}
      {rest.length > 0 && (
        <div className="dt2-papers-kept" role="group" aria-label={copy.before}>
          <small>{copy.before}</small>
          {rest.map((book) => (
            <span key={book.id} className="dt2-kept">
              <button type="button" data-dt2-kept={book.id} title={copy.use(keptName(book))} onClick={() => takeKept(book)}>{shortName(keptName(book), 16)}</button>
              <button type="button" aria-label={copy.forget(keptName(book))} title={book.used ? copy.inUse : copy.forgetHint} disabled={book.used} onClick={() => { void forget(book.id) }}><Icon name="close" size={12} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/** 整个主页都接得住拖进来的文件。自己接了，就不再传给 DSH 的输入框，免得两边都收一份。 */
/** `onCourse`：拖进来的是别人发来的课，不是资料。 */
export function useDropping(onCourse?: (file: File) => void): { readonly over: boolean; readonly catches: Record<'onDragEnter' | 'onDragOver' | 'onDragLeave' | 'onDrop', (event: DragEvent) => void> } {
  const copy = useBookText()
  const depth = useRef(0)
  const [over, setOver] = useState(false)
  const mine = (then: (event: DragEvent) => void) => (event: DragEvent): void => {
    if (![...event.dataTransfer.types].includes('Files')) return
    event.preventDefault()
    event.stopPropagation()
    then(event)
  }
  const reset = (): void => { depth.current = 0; setOver(false) }
  return {
    over,
    catches: {
      onDragEnter: mine(() => { depth.current += 1; setOver(true) }),
      onDragOver: mine((event) => { event.dataTransfer.dropEffect = 'copy' }),
      onDragLeave: mine(() => { depth.current -= 1; if (depth.current <= 0) reset() }),
      onDrop: mine((event) => {
        reset()
        const folders = droppedFolders(event.dataTransfer.items)
        if (folders) void walkFolders(folders).then(addFolder)
        else {
          const files = [...event.dataTransfer.files]
          const course = onCourse && files.find(({ name }) => /\.json$/i.test(name))
          if (course) onCourse(course)
          else addFiles(files, copy.photos)
        }
      }),
    },
  }
}
export function DropHere({ textbook = false }: { textbook?: boolean }): ReactNode {
  const copy = useBookText()
  return <div className="dt2-drop" aria-hidden="true"><Icon name="book" size={30} /><b>{copy.drop}</b><span>{textbook ? copy.putHint : copy.dropHint}</span></div>
}
