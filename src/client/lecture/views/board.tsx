/** 白板本体：按段落排列讲过的内容，并跟着正在讲的地方滚动。 */
import type { ReactNode } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'

import type { Desk } from '../desk.js'
import { focusOf, foldBoard, isCopy, pictureOf } from '../fold.js'
import type { Item } from '../fold.js'
import type { LecturePlayer, PlayerView } from '../player.js'
import { FONT_FACES, familyOf, SIZE_PX, useBoardPrefs } from '../prefs.js'
import { Icon } from '../../ui/icons.js'
import { TutorFace } from '../../ui/tutor.js'
import { shownOf } from '../../../model/lecture/said.js'
import { Line } from '../../ui/words.js'
import { useText } from '../text.js'
import { readBoard } from '../circle/read.js'
import { inBox, middle, regionOf } from '../circle/shape.js'
import type { Dot } from '../circle/shape.js'
import { AskCard } from './ask.js'
import { BarsCard } from './bars.js'
import { CircuitCard } from './circuit.js'
import { DeriveCard, TableCard, TimelineCard } from './cards.js'
import { DiagramCard } from './diagram.js'
import { Earlier, earlierOf } from './earlier.js'
import type { Turn } from './guess.js'
import { EndCard } from './hero.js'
import type { EndProps } from './hero.js'
import type { Pause } from '../../../model/lecture/pauses.js'
import { MoleculeCard } from './molecule.js'
import { Glass, Rings, ringsOn } from './pen.js'
import type { Picked, Ring } from './pen.js'
import { CutCard } from './exam.js'
import { PageCard } from './page.js'
import { PictureCard } from './picture.js'
import { PlaneCard } from './plane.js'
import { PlotCard } from './plot.js'
import { PhysicsCard } from '../physics/lab.js'
import { RayCard } from './ray.js'
import type { Goto } from './retell-state.js'
import { SceneCard } from './scene.js'
import { BraceCard, TermCard, VersusCard } from './terms.js'
import { UnitView, WriteCard } from './write.js'
import { Style } from '../../ui/style.js'

export interface BoardProps extends EndProps {
  readonly player: LecturePlayer
  readonly view: PlayerView
  /** 出了小状况时的一句话，浮在底栏上方，不挡板书。 */
  readonly notice?: string | null
  /** 主页小窗里只放板书，不放结尾卡。 */
  readonly plain?: boolean
  /** 打开时先翻到这一段。 */
  readonly look?: string | null
  /** 从这一段重新听。 */
  readonly onHear?: (segmentId: string) => void
  readonly onReply: (segmentId: string, text: string | null) => Promise<void>
  /** 替学习者举手问一句。没有导师在的地方不给。 */
  readonly onAsk?: ((text: string) => void) | undefined
  /** 手里拿着笔：在板上画的都是在圈东西。什么都没圈到就给 null。 */
  readonly onCircle?: ((picked: Picked | null) => void) | undefined
  /** 板上的圈：刚圈的、等着回答的、回答过的。 */
  readonly rings?: readonly Ring[] | undefined
  /** 换学习者来讲：结尾卡先收起来，`goto` 说白板翻到哪。`desk`：面前只摆这几张图和数据；没有就是整块白板，`covered` 时挡住关键的字。 */
  readonly talk?: { readonly covered: boolean; readonly goto: Goto | null; readonly desk: Desk | null; /** 正指着哪样东西讲。 */ readonly at?: string | undefined } | undefined
}

/** 回答框左右的内边距，和样式里的 .dt2-wb-group-answer 对应。 */
const ANSWER_INSET = 48
/** 白板够宽时，字和图各占一边，讲到后面图还看得见；先讲到的那样放左边。再窄就上下排。 */
const SPLIT_WIDTH = 820
const SPLIT_GAP = 44
/** 摆在学习者面前的图：太窄了字看不清，就整张缩小；一张图不用撑满整块白板。 */
const DESK_GAP = 18
const DESK_PAD = 14
const DESK_NATURAL = 430
const DESK_WIDEST = 620
/** 有主图的那一段，图占大一点的那一半。 */
const MAIN_SHARE = 0.56
/** 主图上面那一行标题留多高；底下控制条压住白板多少。 */
const HEAD_ROOM = 72
const DOCK_LAP = 56
/** 只有一栏时，一行太长读着累。 */
const COLUMN_WIDTH = 760

/** 算作图的几样，宽白板上放在另一边。 */
const FIGURES: ReadonlySet<string> = new Set<Item['kind']>(['diagram', 'plot', 'plane', 'table', 'bars', 'timeline', 'brace', 'versus', 'picture', 'molecule', 'circuit', 'ray', 'physics', 'scene'])
/** 按格子和坐标画的，跟着字号整个放大缩小；其余的用字搭成，字号变了自己会变。 */
const SCALED: ReadonlySet<string> = new Set<Item['kind']>(['diagram', 'plot', 'plane', 'molecule', 'circuit', 'ray', 'scene'])
/** 整段里有没有图、有没有字，一开始就看好，免得讲到一半突然变成两栏。书页和导师画的图也各占一边，对着看。 */
/** 主图和实验：讲它的时候一直停在眼前。 */
const isMain = ({ kind }: Pick<Item, 'kind'>): boolean => kind === 'scene' || kind === 'physics'
const TEXTS: ReadonlySet<string> = new Set(['write', 'derive', 'term'])
/** 从学习者自己的资料上来的：书页、卷子上的题、论文上剪的一块。 */
const SHEETS: ReadonlySet<string> = new Set<Item['kind']>(['page', 'exam', 'clip'])
/** 每一段的板上会有哪几种东西。用到前面几段的，会接一份过来，也算这一段的。 */
function kindsIn(beats: PlayerView['beats']): ReadonlyMap<string, ReadonlySet<string>> {
  const segments = new Set(beats.map(({ segment }) => segment))
  const made = new Map([...segments].flatMap(({ steps }) => steps.flatMap(({ do: action }) => (action && 'id' in action ? [[action.id, action.type] as const] : []))))
  return new Map([...segments].map(({ id, steps }) => [id, new Set<string>(steps.flatMap(({ do: action }) => (action && 'target' in action ? made.get(action.target) ?? [] : action?.type ?? [])))]))
}
const some = (kinds: ReadonlySet<string> | undefined, of: ReadonlySet<string>): boolean => [...kinds ?? []].some((kind) => of.has(kind))
function splitting(kinds: ReadonlyMap<string, ReadonlySet<string>>): ReadonlySet<string> {
  const ids = [...kinds].flatMap(([id, own]) => ((some(own, FIGURES) && (some(own, TEXTS) || own.has('ask') || some(own, SHEETS))) || (some(own, SHEETS) && some(own, TEXTS)) ? [id] : []))
  return new Set(ids)
}
/**
 * 分成两栏：按坐标画的图在一边，字在另一边；表格、条形图和时间线放哪边都行，哪边东西少就放哪边，不会一边很长一边空着。
 * 一张图配一排：讲到另一张图就另起一排，说它的话都挨着它，不会字在上面、图在下面。
 * 每一样只看排在它前面的，后面再讲多少，前面的都不会挪地方。
 */
interface Row { readonly notes: Item[]; readonly pictures: Item[] }
function pile(items: readonly Item[], drawn: boolean, main: boolean): Row[] {
  const rows: Row[] = [{ notes: [], pictures: [] }]
  // 导师在这一段里还要画图，书页和真题就摆在字那边，和图并排；不画，书页自己占图的那一边
  const big = ({ kind }: Item): boolean => (main ? isMain({ kind }) : SHEETS.has(kind) ? !drawn : SCALED.has(kind))
  for (const item of items) {
    if (big(item) && rows.at(-1)!.pictures.some(big)) rows.push({ notes: [], pictures: [] })
    const { notes, pictures } = rows.at(-1)!
    ;(big(item) || (!main && FIGURES.has(item.kind) && pictures.length <= notes.length) ? pictures : notes).push(item)
  }
  return rows
}

export function Board({ player, view, notice, plain, look = null, onHear, onReply, onAsk, onCircle, rings = [], talk, ...end }: BoardProps): ReactNode {
  const copy = useText()
  const scroller = useRef<HTMLDivElement | null>(null)
  const sheet = useRef<HTMLDivElement | null>(null)
  /** 上一次滚动时的宽度：刚打开、或者宽度变了重新排过，就直接跳过去，不慢慢滚。 */
  const settled = useRef(0)
  const [width, setWidth] = useState(560)
  const [follow, setFollow] = useState(look === null)
  const groups = useMemo(() => foldBoard(view.beats), [view.beats])
  const lessons = [...new Set(groups.filter(({ kind }) => kind === 'lesson').map(({ segmentId }) => segmentId))]
  const now = focusOf(groups, view.beats, view.active)
  const { font, size } = useBoardPrefs()
  const { text, figure } = SIZE_PX[size]
  const desk = talk?.desk ?? null
  const kinds = useMemo(() => kindsIn(view.beats), [view.beats])
  const split = useMemo(() => (width >= SPLIT_WIDTH ? splitting(kinds) : new Set<string>()), [kinds, width])
  const over = view.phase === 'done' && !plain && !talk
  const focus = over ? 'end' : now

  useEffect(() => {
    // 量内容区而不是外面的滚动区：滚动条出现时会吃掉几像素，只有内容区知道
    const el = sheet.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    // 藏起来时量到 0，保留原来的宽度，免得切回来时整块重排
    const observer = new ResizeObserver(([entry]) => {
      // 向下取整：clientWidth 会四舍五入，多出半像素就会冒出一条横向滚动条
      const inner = Math.floor(entry?.contentRect.width ?? 0)
      if (inner > 0) setWidth(inner)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  /** 正讲的那一份。插话打断过的那一段，同一张图上下各有一份，看下面那份。 */
  const placed = (at: string | undefined): HTMLElement | undefined => (at === undefined ? undefined : [...(scroller.current?.querySelectorAll<HTMLElement>('[data-beat]') ?? [])].findLast(({ dataset }) => dataset.beat === at))
  const spotted = (): HTMLElement | undefined => placed(focus)
  /** 学习者自己动过屏幕，还没轮到我们再滚。 */
  const touched = useRef(false)
  /** 他动了一下屏幕：正讲的还在眼前就接着跟，翻走了才停下，翻回来又跟上。 */
  const glance = (): void => {
    if (!touched.current) return
    const el = scroller.current
    const target = spotted()
    if (!el || !target) { setFollow(false); return }
    const [box, pane] = [target.getBoundingClientRect(), el.getBoundingClientRect()]
    const seen = Math.min(box.bottom, pane.bottom - DOCK_LAP) - Math.max(box.top, pane.top)
    setFollow(seen > 0 && seen >= Math.min(90, box.height / 2))
  }
  const onTouch = (): void => { touched.current = true; glance() }

  // 只滚白板自己，不用 scrollIntoView，免得把宿主页面也带着滚
  useEffect(() => {
    const el = scroller.current
    const target = spotted()
    if (!el || !target || (!follow && !onCircle)) return
    const box = target.getBoundingClientRect()
    // 拿起笔的时候，眼前有东西就不动，一动要圈的地方就跑了；从结尾卡过来眼前是空的，才滑回刚讲的地方
    if (onCircle && box.bottom > el.getBoundingClientRect().top + el.clientHeight * 0.55) return
    const spare = Math.max(24, (el.clientHeight - box.height) / 2.6)
    // 图停在右边一直看得见，画面就不用为它来回滚
    const pane = el.getBoundingClientRect()
    // 他自己挪过屏幕，正讲的又看得全：别去动他停好的地方
    if (touched.current && settled.current === width && box.top >= pane.top + 8 && box.bottom <= pane.bottom - DOCK_LAP) return
    touched.current = false
    if (settled.current === width && target.closest('.dt2-wb-col-draw') && box.top >= pane.top && box.bottom <= pane.bottom - 20) return
    const jump = settled.current !== width || matchMedia('(prefers-reduced-motion: reduce)').matches
    settled.current = width
    // 图和正讲的东西一起露出来。装不下时先保住正讲的，图能露多少露多少；图自己会停住的、怎么也露不出多少的，正讲的就摆在中间
    const scene = (target.closest('.dt2-wb-two') ?? target.closest('.dt2-wb-group'))?.querySelector('[data-main]')
    const picture = scene ?? placed(pictureOf(groups, view.beats, view.active, FIGURES))
    const apart = (): number => {
      const centred = box.top - pane.top - spare
      if (!picture || picture === target) return centred
      const two = picture.closest('.dt2-wb-two')
      const tall = picture.getBoundingClientRect().height
      const high = (two ?? picture).getBoundingClientRect().top
      const space = el.clientHeight - DOCK_LAP
      const spot = [HEAD_ROOM, 24].find((head) => Math.max(box.bottom, high + tall) - Math.min(high, box.top) + head <= space)
      if (spot !== undefined) return Math.min(high, box.top) - spot - pane.top
      const last = Math.min(box.top - 24, box.bottom - space) - pane.top
      return scene || (!two && high + tall - pane.top - last >= tall * 0.4) ? last : centred
    }
    el.scrollTo({ top: el.scrollTop + apart(), behavior: jump ? 'auto' : 'smooth' })
    // 轮到学习者时控制条会变高，得再让一让，别压住答题框
  }, [focus, view.active, follow, width, view.phase === 'asking'])

  // 翻回去看过以后又点了接着讲：白板重新跟上，不然后面讲的和下课的清单都在屏幕外面。讲的时候自己往回翻，不去抢
  const phase = useRef(view.phase)
  useEffect(() => {
    if (view.phase === 'playing' && phase.current !== 'playing') setFollow(true)
    phase.current = view.phase
  }, [view.phase])

  // 从路线上点一个知识点过来：直接停在讲它的那一段，不跟着讲课的地方跑
  useEffect(() => {
    const el = scroller.current
    const target = look === null ? undefined : [...(el?.querySelectorAll<HTMLElement>('[data-dt2-wb-group]') ?? [])].find((group) => group.dataset.dt2WbGroup === look)
    if (el && look?.includes(':')) turnTo(({ dataset }) => dataset.at === look, true)
    if (el && target) el.scrollTo({ top: el.scrollTop + target.getBoundingClientRect().top - el.getBoundingClientRect().top - 16 })
  }, [look, width])

  /** 回答和圈互相找得到：点回答上的「你圈的」就翻回那一处，那个圈闪一下；点圈边上的问号就翻到回答。 */
  const [flash, setFlash] = useState<{ readonly id: string; readonly n: number } | null>(null)
  const turnTo = (find: (el: HTMLElement) => boolean, light = false): void => {
    const el = scroller.current
    const target = [...(el?.querySelectorAll<HTMLElement>('[data-at], [data-dt2-wb-group]') ?? [])].find(find)
    if (!el || !target) return
    touched.current = false
    setFollow(false)
    // 翻过去以后亮一下，一眼看得出说的是哪样东西
    if (light) { target.removeAttribute('data-lit'); void target.offsetWidth; target.setAttribute('data-lit', '') }
    const [box, pane] = [target.getBoundingClientRect(), el.getBoundingClientRect()]
    if (box.top >= pane.top + 12 && box.bottom <= pane.bottom - 40) return
    el.scrollTo({ top: el.scrollTop + box.top - pane.top - Math.max(24, (pane.height - box.height) / 3), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  // 换学习者来讲：指到哪、标到哪，白板就翻到哪；讲完收起来，回到结尾卡
  const talking = talk !== undefined
  useEffect(() => { if (!talking) setFollow(look === null) }, [talking])
  useEffect(() => {
    if (!talk?.goto) return
    const { at, ring } = talk.goto
    turnTo(({ dataset }) => dataset.at === at, ring === undefined)
    if (ring) setFlash((last) => ({ id: ring, n: (last?.n ?? 0) + 1 }))
  }, [talk?.goto?.n])
  const lookBack = (ring: Ring): void => { turnTo(({ dataset }) => dataset.at === ring.circled.at); setFlash((last) => ({ id: ring.id, n: (last?.n ?? 0) + 1 })) }
  /** 从下课的清单翻回去：圈过的让那个圈闪一下，猜偏的亮一下那张图，打字问的看导师的回答。 */
  const lookAt = ({ kind, at, what, answer }: Pause): void => {
    const ring = kind === 'circle' ? rings.find(({ circled }) => circled.at === at && circled.words === what) : undefined
    if (ring) lookBack(ring)
    else if (kind === 'ask' ? answer : at) turnTo(({ dataset }) => (kind === 'ask' ? dataset.dt2WbGroup === answer?.id : dataset.at === at), true)
  }
  // 圈着问的，开始回答时白板翻到回答那里，不用自己找
  const playing = view.beats[view.active]?.segment
  useEffect(() => { if (playing?.circled) setFollow(true) }, [playing?.id])
  const stroke = (dots: readonly Dot[]): boolean => {
    const drawn = regionOf(dots)
    // 一个数据很小，圈到、点到都算指着它整个
    const onFact = desk !== null && [...(sheet.current?.querySelectorAll('.dt2-wb-fact') ?? [])].some((el) => { const { left, top, width: w, height: h } = el.getBoundingClientRect(); return inBox({ x: left, y: top, w, h }, middle(drawn.box), 0) })
    const circled = sheet.current && readBoard(sheet.current, onFact ? { ...drawn, kind: 'tap' } : drawn, copy.spots)
    onCircle?.(circled ? { circled, raw: dots } : null)
    return circled !== null
  }

  /** 正讲的那张图底下多出一句话，被控制条挡住时往上挪一点。学习者自己翻走了就不动。 */
  const showNote = (): void => {
    const el = scroller.current
    const note = el?.querySelector(`[data-beat="${now}"] .dt2-wb-turn-note`)
    if (!el || !note || !follow) return
    const hidden = note.getBoundingClientRect().bottom - (el.getBoundingClientRect().bottom - 56)
    if (hidden > 0) el.scrollTo({ top: el.scrollTop + hidden, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  const lastGroup = groups.at(-1)?.segmentId
  /** 要闪一下的圈就在这一页书上：书得先滑回那一处。 */
  const lookAtPage = (at: string): { spots: readonly string[]; n: number } | null => {
    const ring = flash && rings.find(({ id, circled }) => id === flash.id && circled.at === at)
    return ring ? { spots: ring.circled.spots, n: flash.n } : null
  }
  const turnOf = (beat: number): Turn => ({ waiting: player.heldAt(beat), live: view.phase === 'guessing' && view.active === beat, guess: player.guessAt(beat), now: view.active === beat && view.phase !== 'done', onNote: showNote, decide: (guess) => player.decide(guess), onAsk: view.phase === 'interrupted' ? undefined : onAsk })
  /** `scale`：这一张整个放大缩小了多少，留给它的宽度要先除回去。书页和真题照原宽摆，除了就会露不全。 */
  const card = (item: Item, room: number, scale = SCALED.has(item.kind) ? figure : 1): ReactNode => {
    const width = Math.floor(room / scale)
    switch (item.kind) {
      case 'write': return <WriteCard item={item} player={player} />
      case 'page': return <PageCard item={item} player={player} width={width} look={lookAtPage(item.at)} />
      case 'exam': case 'clip': return <CutCard item={item} player={player} width={width} />
      case 'diagram': return <DiagramCard item={item} player={player} width={width} active={view.active} />
      case 'plot': return <PlotCard item={item} player={player} width={width} turn={turnOf(item.beat)} />
      case 'plane': return <PlaneCard item={item} player={player} width={width} />
      case 'derive': return <DeriveCard item={item} player={player} />
      case 'table': return <TableCard item={item} player={player} />
      case 'bars': return <BarsCard item={item} player={player} turn={turnOf(item.beat)} />
      case 'timeline': return <TimelineCard item={item} player={player} />
      case 'term': return <TermCard item={item} player={player} />
      case 'brace': return <BraceCard item={item} player={player} />
      case 'versus': return <VersusCard item={item} player={player} />
      case 'picture': return <PictureCard item={item} player={player} />
      case 'molecule': return <MoleculeCard item={item} player={player} width={width} turn={turnOf(item.beat)} />
      case 'circuit': return <CircuitCard item={item} player={player} width={width} turn={turnOf(item.beat)} />
      case 'physics': return <PhysicsCard follow={follow} item={item} player={player} turn={turnOf(item.beat)} playing={view.phase === 'playing'} frozen={!talking && (!!onCircle || view.phase === 'interrupted')} />
      case 'ray': return <RayCard item={item} player={player} width={width} turn={turnOf(item.beat)} />
      case 'scene': return <SceneCard item={item} player={player} width={width} free={view.phase !== 'playing'} />
      case 'ask': return <AskCard item={item} shared={end.shared === true && (view.hasNext || item.segmentId !== lastGroup)} onReply={onReply} />
    }
  }

  const ringsAt = (at: string | undefined): ReactNode => { const own = ringsOn(rings, at); return own.length > 0 && <Rings rings={own} flash={flash} onAnswer={(id) => turnTo(({ dataset }) => dataset.dt2WbGroup === id)} /> }
  /** 换学习者来讲时面前摆的：上面一排数据，下面几张图。一张图居中，两张以上并排，尽量一眼都看得见。 */
  const laid = ({ pictures, facts }: Desk): ReactNode => {
    const cols = pictures.length < 2 || width < 480 ? 1 : pictures.length === 3 && width >= 960 ? 3 : 2
    const inner = Math.min(DESK_WIDEST, Math.floor((width - DESK_GAP * (cols - 1)) / cols)) - DESK_PAD * 2
    const small = Math.min(1, inner / DESK_NATURAL)
    return (
      <div className="dt2-wb-desk" data-dt2-wb-desk={pictures.length}>
        {facts.length > 0 && <div className="dt2-wb-facts" role="group" aria-label={copy.deskFacts}>{facts.map(({ at, from, units }) => {
          return <div key={`${at}-${from}`} data-beat={at} data-at={at} className="dt2-wb-item dt2-wb-fact"><div className="dt2-wb-line"><div className="dt2-wb-line-body">{units.map((unit, i) => <UnitView key={i} unit={unit} index={from + i} shown />)}</div></div>{ringsAt(at)}</div>
        })}</div>}
        {pictures.length > 0 && <div className="dt2-wb-cards" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, ${DESK_WIDEST}px))` }}>{pictures.map((item) => {
          const { at } = item
          const zoom = SCALED.has(item.kind) ? figure * small : small
          return <div key={at} className="dt2-wb-card" data-kind={item.kind} data-now={at === talk?.at ? '' : undefined}><div data-beat={at} data-at={at} className="dt2-wb-item" style={{ zoom }}>{card(item, inner, zoom)}{ringsAt(at)}</div></div>
        })}</div>}
      </div>
    )
  }

  const items = (list: readonly Item[], room: number): ReactNode => list.map((item) => {
    const { at } = item
    return (
    <div key={at} data-beat={at} data-at={at} data-copy={isCopy(item) ? '' : undefined} data-main={isMain(item) ? '' : undefined} className={at === now ? 'dt2-wb-item dt2-wb-item-now' : 'dt2-wb-item'} data-crossed={item.crossed === undefined ? undefined : ''} style={SCALED.has(item.kind) ? { zoom: figure } : undefined}>{card(item, room)}{item.crossed !== undefined && <span className="dt2-wb-crossed"><Icon name="alert" size={14} />{copy.crossed}</span>}{ringsAt(at)}</div>
    )
  })

  return (
    <div className="dt2-wb-board-wrap">
      <Style css={FONT_FACES} />
      <div ref={scroller} className="dt2-wb-board" data-dt2-wb-board="" data-retell={talking || undefined} data-pen={onCircle ? '' : undefined} data-covered={talk?.covered && !desk ? '' : undefined} data-desk={desk ? '' : undefined} onWheel={onTouch} onTouchMove={onTouch} onScroll={glance}>
        <div ref={sheet} className="dt2-wb-sheet" data-dt2-wb-size={size} style={{ fontFamily: familyOf(font), fontSize: text }}>
          {desk ? laid(desk) : groups.map((group, index) => {
            if (group.instant !== undefined) return <section key={group.key} className="dt2-wb-group dt2-wb-instant" data-beat={group.key} data-dt2-wb-instant="" data-dt2-wb-group={group.segmentId}><TutorFace size={34} /><p><Line text={shownOf(group.instant)} /></p></section>
            const inset = group.kind === 'answer' ? ANSWER_INSET : 0
            // 先猜、演示、对照始终占用同一张纸。恢复讲解时才把原有笔记放回去。
            const covered = group.items.find(i => i.kind === 'physics' && i.action.guess &&
              (player.heldAt(i.beat) || (player.guessAt(i.beat) && (view.active === i.beat || player.parkedAt(i.beat)))))
            const two = !covered && split.has(group.segmentId) && group.items.length > 0
            const own = kinds.get(group.segmentId)
            // 这一段里有主图或者实验：图那边只放它，别的都放字那边，它一直停在眼前，提问的时候也看得见
            const main = own?.has('scene') === true || own?.has('physics') === true
            const both = width - inset - SPLIT_GAP
            const drawRoom = Math.floor(both * (main ? MAIN_SHARE : 0.5))
            const room = two ? (main ? both - drawRoom : drawRoom) : Math.min(COLUMN_WIDTH, width - inset)
            const rows = two ? pile(group.items, some(own, FIGURES), main) : []
            // 先讲到的放左边，后面几排都照第一排
            const left = rows[0]?.pictures[0] === group.items[0]
            const earlier = two && main && !talk ? earlierOf(groups, index) : []
            const ring = group.kind === 'answer' ? rings.find(({ answer }) => answer === group.segmentId) : undefined
            const row = ({ notes, pictures }: Row, i: number): ReactNode => {
              const words = <div key="notes" className="dt2-wb-col">{i === 0 && earlier.length > 0 && <Earlier list={earlier} onLook={(at) => turnTo(({ dataset }) => dataset.at === at, true)} />}{items(notes, room)}</div>
              const drawings = <div key="pictures" className="dt2-wb-col dt2-wb-col-draw" data-one={pictures.length === 1 ? '' : undefined}>{items(pictures, drawRoom)}</div>
              return <div key={i} className="dt2-wb-two" style={main ? { gridTemplateColumns: left ? `${drawRoom}px minmax(0, 1fr)` : `minmax(0, 1fr) ${drawRoom}px` } : undefined}>{left ? [drawings, words] : [words, drawings]}</div>
            }
            return (
            <section key={group.key} className={`dt2-wb-group dt2-wb-group-${group.kind}`} data-fix={group.correction ? '' : undefined} data-scene={main ? '' : undefined} data-dt2-wb-group={group.segmentId}>
              {group.kind === 'answer' && group.heading && (
                <div className="dt2-wb-answer-head">
                  <span className="dt2-wb-tag"><TutorFace size={24} />{group.correction ? copy.fixTag : copy.answerTag}</span>
                  {ring && <button type="button" className="dt2-wb-caught" data-dt2-wb-act="look-back" title={copy.circleBack} onClick={() => lookBack(ring)}><Icon name="circle" size={15} /><span>{copy.circleGot} <Line text={ring.circled.words} /></span></button>}
                </div>
              )}
              {group.heading && !covered && (
                <div className="dt2-wb-group-head">
                  {group.kind === 'lesson' && <span className="dt2-wb-group-no" aria-hidden="true">{lessons.indexOf(group.segmentId) + 1}</span>}
                  <h2 className="dt2-wb-title"><span><Line text={group.title} /></span></h2>
                  {onHear && group.kind === 'lesson' && <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon dt2-wb-hear" data-dt2-wb-hear={group.segmentId} aria-label={copy.hearAgain} title={copy.hearAgain} onClick={() => { setFollow(true); onHear(group.segmentId) }}><Icon name="refresh" size={16} /></button>}
                </div>
              )}
              {two ? rows.map(row) : group.items.some(({ kind }) => kind === 'physics')
                // 量到宽度前、窄屏和先猜时沿用双栏里放图的那个节点。改排版不卸载实验，也不打乱单栏原有顺序。
                ? [<div key={0} style={{ display: 'contents' }}><div key="pictures" style={{ display: 'contents' }}>{items(covered ? [covered] : group.items, room)}</div></div>]
                : items(group.items, room)}
            </section>
            )
          })}
          {over && <div data-beat="end"><EndCard groups={groups} segments={view.beats.map(({ segment }) => segment)} onLook={lookAt} {...end} /></div>}
        </div>
      </div>
      {onCircle && <Glass scroller={scroller} onStroke={stroke} />}
      <div className="dt2-wb-float">
        {notice && <p className="dt2-wb-notice" role="alert">{notice}</p>}
        {!follow && !talk && view.active >= 0 && <button type="button" className="dt2-btn dt2-wb-follow" onClick={() => setFollow(true)}><Icon name="down" size={16} />{over ? copy.followEnd : copy.follow}</button>}
      </div>
    </div>
  )
}
