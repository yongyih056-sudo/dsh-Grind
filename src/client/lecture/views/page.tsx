/**
 * 学习者自己的书翻到一页，摆上白板。
 *
 * - 一页太高，先开一扇窗，窗口对着正在讲的那几行；导师圈到哪，书就滑到哪。想看整页就点开。
 * - 圈和线照字的位置画，不用认图。
 * - 书只在这台电脑上：存成文件发给别人的课里没有这一页，只写圈的是哪几句。
 */
import type { ReactNode } from 'react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { adrift, findOnPage, overFigure } from '../../../model/book/find.js'
import type { Spot } from '../../../model/book/find.js'
import { Face } from '../../book/clip.js'
import { booksAway, useSheet } from '../../book/sheets.js'
import { useBookText } from '../../book/text.js'
import { Icon } from '../../ui/icons.js'
import { spotsOn } from '../circle/page.js'
import type { Item } from '../fold.js'
import type { LecturePlayer } from '../player.js'
import { ease, useProgress } from './progress.js'
import { Lit, Mark } from './write.js'

/** 再宽，字就比板书还大了。 */
const WIDEST = 640
/** 横着的一张 PPT 可以宽一点，反正不高。 */
const WIDEST_SLIDE = 720
const WINDOW = 420
const GLIDE = 560
/** 页边空白的地方，离左边这么远。 */
const EDGE = 0.06

/** 这几个框的中间在这一页的多高的地方。 */
const middleOf = (spots: readonly Spot[] | null | undefined): number | undefined => (spots?.length ? (Math.min(...spots.map(({ y }) => y)) + Math.max(...spots.map(({ y, h }) => y + h))) / 2 : undefined)

/** 书在窗口里滑动。一帧一帧地挪，描在书上的圈才跟得住。 */
function useGlide(top: number, ready: boolean): { readonly current: HTMLDivElement | null } {
  const paper = useRef<HTMLDivElement | null>(null)
  const at = useRef<number | null>(null)
  useLayoutEffect(() => {
    const put = (value: number): void => { at.current = value; if (paper.current) paper.current.style.transform = `translateY(${(-value).toFixed(1)}px)` }
    const from = at.current
    if (!ready || from === null || Math.abs(from - top) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) { put(top); return undefined }
    const start = performance.now()
    let frame = 0
    const step = (now: number): void => {
      const part = Math.min(1, Math.max(0, (now - start) / GLIDE))
      put(from + (top - from) * ease(part))
      if (part < 1) frame = requestAnimationFrame(step)
    }
    step(start)
    return () => cancelAnimationFrame(frame)
  }, [top, ready])
  return paper
}

/** 要圈的话在这一页上，只是不知道印在哪：写在纸的上面。整页很高，写在下面就看不见了。 */
export function Said({ lines }: { readonly lines: readonly string[] }): ReactNode {
  const copy = useBookText()
  return lines.length > 0 && <p className="dt2-wb-page-said">{copy.said}{lines.map((text, i) => <q key={i}>{text}</q>)}</p>
}

/** 导师给的是百分之几，出了纸边的那一截不要。 */
const areaOn = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }): Spot => ({ x: x / 100, y: y / 100, w: Math.min(w, 100 - x) / 100, h: Math.min(h, 100 - y) / 100 })
/** 图里标的那一块，旁边写几个字。上面放不下就写在下面。 */
function Beside({ mark, text, box, wide, player }: { readonly mark: { readonly beat: number }; readonly text: string; readonly box: Spot; readonly wide: number; readonly player: LecturePlayer }): ReactNode {
  if (useProgress(player, mark.beat) === 0) return null
  return <span className="dt2-wb-page-note" style={{ left: Math.min(box.x, wide * 0.6), top: box.y > 30 ? box.y - 30 : box.y + box.h + 7, maxWidth: wide - Math.min(box.x, wide * 0.6) - 8 }}>{text}</span>
}

/** `look`：学习者点了某个圈，要翻回那一处看看。 */
export function PageCard({ item, player, width, look }: { readonly item: Extract<Item, { kind: 'page' }>; readonly player: LecturePlayer; readonly width: number; readonly look?: { readonly spots: readonly string[]; readonly n: number } | null | undefined }): ReactNode {
  const copy = useBookText()
  const { book, page: no, focus, label = '' } = item.action
  const sheet = useSheet(book, no)
  const part = ease(useProgress(player, item.beat))
  const [open, setOpen] = useState(false)
  const page = sheet?.page
  const tall = page ? page.h / page.w : 1.414
  const wide = Math.max(200, Math.min(width, tall < 1 ? WIDEST_SLIDE : WIDEST))
  const high = Math.round(wide * tall)
  // 不知道字印在哪的页，滑不到讲的那一行，就摆整页
  const cut = high > WINDOW * 1.12 && !(page && adrift(page))
  const shown = cut && !open ? WINDOW : high
  const found = useMemo(() => item.marks.map(({ action }): Spot[] => action.area ? [areaOn(action.area)] : (page ? findOnPage(page, action.snippet ?? '') : null) ?? []), [page, item.marks.length])
  const sized = ({ x, y, w, h }: Spot): Spot => ({ x: x * wide, y: y * high, w: w * wide, h: h * high })
  const boxes = found.map((spots) => spots.map(sized))

  const opening = page && focus ? findOnPage(page, focus) ?? [] : []
  const start = middleOf(opening)
  const clamp = (value: number): number => Math.max(0, Math.min(high - shown, value))
  const rest = item.marks.reduce((now, { action }, i) => {
    const at = middleOf(found[i])
    if (at === undefined) return now
    // 看得舒服就不动；讲的是图的标题，就把它放低一点，露出上面的图
    const [y, figure] = [at * high, overFigure(action.snippet ?? '')]
    return y - now > shown * (figure ? 0.5 : 0.1) && y - now < shown * (figure ? 0.95 : 0.82) ? now : clamp(y - shown * (figure ? 0.88 : 0.4))
  }, clamp((start ?? 0) * high - shown * 0.4))
  const [back, setBack] = useState<number>()
  useEffect(() => { setBack(undefined) }, [item.marks.length])
  useEffect(() => { const at = page && look ? middleOf(spotsOn(page, look.spots)) : undefined; if (at !== undefined) setBack(at) }, [look?.n])
  const top = back === undefined ? clamp(rest) : clamp(back * high - shown * 0.4)
  const paper = useGlide(top, page !== undefined)

  const unplaced = page ? item.marks.flatMap(({ action }, i) => (action.snippet !== undefined && found[i]!.length === 0 ? [action.snippet] : [])) : []
  const quoted = item.marks.map(({ action }) => action.snippet).filter((text) => text !== undefined)
  const told = booksAway() ? (quoted.length > 0 ? copy.sharedPage : copy.sharedPlain) : copy.lostPage
  return (
    <figure className="dt2-wb-page" data-dt2-page={sheet ? 'ready' : sheet === null ? 'lost' : 'loading'} style={part < 1 ? { opacity: part, transform: `translateY(${((1 - part) * 18).toFixed(1)}px) rotate(${((1 - part) * 1.2).toFixed(2)}deg)` } : undefined}>
      <figcaption style={{ maxWidth: wide }}>
        <Icon name="book" size={16} /><span>{label}</span>
        {sheet && cut && <button type="button" className="dt2-btn-link" data-dt2-wb-act="whole-page" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? copy.closePage : copy.openPage}</button>}
      </figcaption>
      <Said lines={unplaced} />
      {sheet === null ? (
        <div className="dt2-wb-page-away" style={{ maxWidth: wide }}><p>{told}</p>{quoted.map((text, i) => <q key={i}>{text}</q>)}</div>
      ) : (
        <div className="dt2-wb-page-view" data-above={top > 4 ? '' : undefined} data-below={top + shown < high - 4 ? '' : undefined} style={{ width: wide, height: shown }}>
          <div ref={paper} className="dt2-wb-page-paper" data-book={book} data-no={no} role="img" aria-label={label} style={{ width: wide, height: high }}>
            {sheet ? <Face sheet={sheet} wide={wide} high={high} /> : <p className="dt2-wb-page-wait"><i /><i /><i /><i /><span>{copy.turning}</span></p>}
            <svg className="dt2-wb-marks" aria-hidden="true">{item.marks.length === 0 && part === 1 && <Lit boxes={opening.map(sized)} edge={wide * EDGE} />}{item.marks.map((mark, i) => <Mark key={mark.beat} mark={mark} boxes={boxes[i] ?? []} player={player} lit={i === item.marks.length - 1} edge={wide * EDGE} />)}</svg>
            {item.marks.map((mark, i) => mark.action.area && mark.action.note && boxes[i]?.[0] && <Beside key={mark.beat} mark={mark} text={mark.action.note} box={boxes[i][0]} wide={wide} player={player} />)}
          </div>
        </div>
      )}
    </figure>
  )
}
