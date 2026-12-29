/** 从纸上剪下来的一块，摆上白板：往年卷子上的一道题，论文上的一张图、一张表、一条公式、几句原文。导师能在上面圈、划，学习者也能圈着问，和书页一样。 */
import type { ReactNode } from 'react'
import { useMemo } from 'react'

import type { Cut } from '../../../model/book/exam.js'
import { findOnPage } from '../../../model/book/find.js'
import type { PageLine } from '../../../model/book/types.js'
import { Face, clipSize, useEnd } from '../../book/clip.js'
import { booksAway, sheetOf, useSheet } from '../../book/sheets.js'
import { useBookText } from '../../book/text.js'
import { Icon } from '../../ui/icons.js'
import type { Item } from '../fold.js'
import type { LecturePlayer } from '../player.js'
import { ease, useProgress } from './progress.js'
import { Said } from './page.js'
import { Mark } from './write.js'

const WIDEST = 640
/** 论文上的一块按印着的大小放大这么多倍，不拉到一样宽：半栏的公式字会大得吓人，跨两栏的大图又要够宽才看得清。 */
const CLOSER = 1290
const WIDEST_CLIP = 860
type CutItem = Extract<Item, { kind: 'exam' | 'clip' }>

const inside = ({ x, y, w, h, low }: Cut) => ({ y: top, h: high, runs }: PageLine): boolean => { const [middle, at] = [top + high / 2, Math.min(...runs.map(([left]) => left))]; return middle >= y && middle <= (low ?? y + h) && at >= x - 0.01 && at <= x + w }

/** 一块。`first`：这几个字在前面那一块上已经找到了，就不在这一块上再圈一遍。 */
function Piece({ item, cut, at, book, player, wide }: { readonly item: CutItem; readonly cut: Cut; readonly at: number; readonly book: string; readonly player: LecturePlayer; readonly wide: number }): ReactNode {
  const sheet = useSheet(book, cut.page)
  const end = useEnd(book, cut, sheet?.src)
  const page = sheet?.page
  const { paper, left, top, high } = clipSize(cut, end, page ? page.h / page.w : 1.414, wide)
  const boxes = useMemo(() => {
    const own = page && { lines: page.lines.map((line) => (inside(cut)(line) ? line : { ...line, runs: [] })) }
    return item.marks.map(({ action }) => ((own && findOnPage(own, action.snippet ?? '')) ?? []).map(({ x, y, w, h }) => ({ x: x * paper.w, y: y * paper.h, w: w * paper.w, h: h * paper.h })))
  }, [page, item.marks.length, paper.w])
  return (
    <div className="dt2-wb-page-view" style={{ width: wide, height: high }}>
      <div className="dt2-wb-page-paper" data-book={book} data-no={cut.page} data-piece={at} style={{ width: paper.w, height: paper.h, transform: `translate(${(-left).toFixed(1)}px, ${(-top).toFixed(1)}px)` }}>
        {sheet ? <Face sheet={sheet} wide={paper.w} high={paper.h} cut /> : null}
        <svg className="dt2-wb-marks" aria-hidden="true">{item.marks.map((mark, i) => <Mark key={mark.beat} mark={mark} boxes={boxes[i] ?? []} player={player} lit={i === item.marks.length - 1} />)}</svg>
      </div>
    </div>
  )
}

export function CutCard({ item, player, width }: { readonly item: CutItem; readonly player: LecturePlayer; readonly width: number }): ReactNode {
  const copy = useBookText()
  const { book = '', cuts = [], label = '' } = item.action
  // 第一块翻得出来，后面几块就都在
  const sheet = useSheet(book, cuts[0]?.page ?? 0)
  const part = ease(useProgress(player, item.beat))
  const exam = item.kind === 'exam'
  const wide = Math.max(200, Math.min(width, exam ? WIDEST : Math.min(WIDEST_CLIP, (cuts[0]?.w ?? 1) * CLOSER)))
  const quoted = item.marks.flatMap(({ action }) => action.snippet ?? [])
  const pages = cuts.flatMap(({ page }) => sheetOf(book, page)?.page ?? [])
  const unplaced = sheet ? quoted.filter((text) => pages.some((page) => findOnPage(page, text)?.length === 0) && !pages.some((page) => findOnPage(page, text)?.length)) : []
  const away = booksAway() ? (exam ? [copy.sharedExam, copy.sharedExamPlain] : [copy.sharedClip, copy.sharedClipPlain])[quoted.length > 0 ? 0 : 1] : exam ? copy.lostExam : copy.lostClip
  return (
    <figure className={exam ? 'dt2-wb-page dt2-wb-exam' : 'dt2-wb-page dt2-wb-clip'} data-dt2-page={sheet ? 'ready' : sheet === null ? 'lost' : 'loading'} {...(item.action.type === 'exam' ? { 'data-dt2-exam': item.action.q } : { 'data-dt2-clip': item.action.part ?? 'words' })} style={part < 1 ? { opacity: part, transform: `translateY(${((1 - part) * 18).toFixed(1)}px) rotate(${((1 - part) * -1.4).toFixed(2)}deg)` } : undefined}>
      <figcaption style={{ maxWidth: wide }}><Icon name="cut" size={16} /><span>{label}</span></figcaption>
      <Said lines={unplaced} />
      {sheet === null
        ? <div className="dt2-wb-page-away" style={{ maxWidth: wide }}><p>{away}</p>{quoted.map((text, i) => <q key={i}>{text}</q>)}</div>
        : <div className="dt2-wb-exam-cuts">{cuts.map((cut, i) => <Piece key={`${cut.page}:${cut.x}:${cut.y}`} item={item} cut={cut} at={i} book={book} player={player} wide={wide} />)}</div>}
    </figure>
  )
}
