/**
 * 学习者存下来的笔记：整块讲完的白板摊成一张纸，自己写的画的都在原来的地方。往下翻着看，也能打印。
 * 宽窄、字号照存的时候排；两边写过备注的，纸就多宽一截，把它们都露出来。
 */
import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { orderBeats } from '../../model/lecture/order.js'
import type { SavedNotes, Segment } from '../../model/lecture/types.js'
import { useJots } from '../lecture/jot/state.js'
import { LecturePlayer } from '../lecture/player.js'
import { setBoardPrefs } from '../lecture/prefs.js'
import { STYLES } from '../lecture/styles.js'
import { useText } from '../lecture/text.js'
import { Board } from '../lecture/views/board.js'
import { ringsOf } from '../lecture/views/pen.js'
import { Icon } from '../ui/icons.js'
import { NOTES_STYLES, SHARE_STYLES } from './styles.js'
import { Line } from '../ui/words.js'

/** 边上的字离纸边多远。 */
const GAP = 24
/** 竖着的纸印得下多宽、横着的呢。A4 和美国信纸取窄的那个，去掉了页边。 */
const TALL = 718
const WIDE = 980
/** 竖着放要缩得比这还小，字就看着费劲，改成横着。 */
const SMALLEST = 0.66
/** 横着的纸印得下多高。有一样东西（多半是整页的书）快占满一张，就还是竖着，不然前后空一大片。 */
const LOW = 700
const MOST = 0.62

/** 直接摆到讲完的样子。 */
function told(segments: readonly Segment[]): { readonly player: LecturePlayer; readonly segments: readonly Segment[] } {
  const end = segments.findLast(({ kind }) => kind === 'lesson')
  const all = segments.map((segment) => (segment === end ? { ...segment, last: true } : segment))
  const last = orderBeats(all, new Map(), new Set()).at(-1)
  const player = new LecturePlayer({ offline: true })
  player.setInstant(true)
  player.load(all, last && { segmentId: last.segment.id, step: last.index })
  return { player, segments: all }
}

export function NotesPage({ notes }: { readonly notes: SavedNotes }): ReactNode {
  const copy = useText()
  const { lecture } = notes.view
  const { player, segments } = useMemo(() => { setBoardPrefs({ font: notes.look.font, size: notes.look.size }); return told(notes.view.segments) }, [notes])
  useEffect(() => () => player.dispose(), [player])
  const view = player.getView()
  const jots = useJots(useMemo(() => ({ load: async () => notes.jots }), [notes]), false)
  const rings = useMemo(() => ringsOf({ lecture, segments: [...segments] }, view, null, false, false), [lecture, segments, view])

  const page = useRef<HTMLElement | null>(null)
  const [sides, setSides] = useState({ left: 0, right: 0, tall: 0 })
  useEffect(() => {
    const sheet = page.current?.querySelector('.dt2-wb-sheet')
    if (!sheet) return undefined
    const measure = (): void => {
      const own = sheet.getBoundingClientRect()
      const all = [...sheet.querySelectorAll('.dt2-jots [data-jot]')].map((el) => el.getBoundingClientRect()).filter(({ width, height }) => width + height > 0)
      const [left, right] = [own.left - Math.min(own.left + GAP, ...all.map((box) => box.left)), Math.max(own.right - GAP, ...all.map((box) => box.right)) - own.right].map((far) => Math.max(0, Math.ceil(far + GAP)))
      const tall = Math.max(0, ...[...sheet.querySelectorAll('.dt2-wb-item')].map((el) => Math.ceil(el.getBoundingClientRect().height)))
      setSides((was) => (Math.abs(was.left - left!) < 2 && Math.abs(was.right - right!) < 2 && was.tall === tall ? was : { left: left!, right: right!, tall }))
    }
    let frame = 0
    // 笔记自己也要等一帧才量好位置，跟在它后面
    const later = (): void => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { frame = requestAnimationFrame(measure) }) }
    later()
    document.fonts?.ready.then(later).catch(() => undefined)
    const resized = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(later)
    resized?.observe(sheet)
    return () => { cancelAnimationFrame(frame); resized?.disconnect() }
  }, [jots.list])

  const wide = notes.look.width + sides.left + sides.right
  const across = TALL / wide < SMALLEST && sides.tall * Math.min(1, WIDE / wide) < LOW * MOST
  // 手机上整张缩进屏幕里，再自己放大看
  useEffect(() => { document.querySelector('meta[name="viewport"]')?.setAttribute('content', `width=${Math.max(wide, 360)}`) }, [wide])
  const day = new Date(lecture.finishedAt ?? lecture.createdAt)
  return (
    <main ref={page} className="dt2-mynotes" style={{ '--wide': `${wide}px`, '--left': `${sides.left}px`, '--right': `${sides.right}px`, '--fit': Math.min(1, (across ? WIDE : TALL) / wide).toFixed(4) } as CSSProperties}>
      <style>{`${STYLES}${SHARE_STYLES}${NOTES_STYLES}@page { size: ${across ? 'landscape' : 'portrait'}; margin: 10mm; }`}</style>
      <header className="dt2-mynotes-head">
        <h1><Line text={lecture.topic} /></h1>
        <time dateTime={day.toISOString()}>{day.toLocaleDateString(lecture.locale === 'zh' ? 'zh-CN' : 'en', { year: 'numeric', month: 'long', day: 'numeric' })}</time>
        <button type="button" className="dt2-btn" data-dt2-notes="print" onClick={() => print()}><Icon name="file" size={16} />{copy.jotPrint}</button>
      </header>
      <div className="dt2-wb-root"><Board player={player} view={view} jots={jots} rings={rings} saved points={notes.points} onReply={async () => {}} /></div>
      <footer className="dt2-shared-foot">
        <span>{copy.sharedMade}<a href="https://github.com/yongyih056-sudo/dsh-Grind" target="_blank" rel="noreferrer noopener">{copy.sharedPlugin}</a></span>
        <span>{copy.sharedArt}</span>
      </footer>
    </main>
  )
}
