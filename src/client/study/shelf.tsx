/**
 * 以前学过的：同一门学科收成一条，左边一张封面，右边几行主题，名字、进度、时间上下对齐。
 * 所有主题都在这里，正在学的也在，免得点过一次就换了地方。能按学没学完筛、能搜；每个主题能置顶、改名、收起来。收起来只是不摆在外面，什么都不会删；真要删的先进「最近删除」。
 */
import type { KeyboardEvent, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { isDone } from '../../model/done.js'
import type { StudyTopic } from '../../model/study.js'
import { useLocale } from '../text.js'
import { Cover, subjectOf } from '../ui/cover.js'
import type { Subject } from '../ui/cover.js'
import { Icon } from '../ui/icons.js'
import { loadRecall } from './recall-state.js'
import { GoneRow, RemoveAsk, useDismiss } from './remove.js'
import { arrangeTopic, openTopic } from './state.js'
import { progressText, useStudyText, whenText } from './text.js'

const MODE_ICONS = { teach: 'board', review: 'quiz', course: 'route' } as const
/** 一张卡先摆这么多行。 */
const ROWS = 4
/** 主题多到这个数，才值得摆一个搜索框。 */
const SEARCH_FROM = 7
type Shown = 'all' | 'open' | 'done' | 'away' | 'gone'

/** 收起来的不再问，改了名的回顾里也跟着改：整理完，回顾要重读一次。 */
const arrange: typeof arrangeTopic = async (sessionId, change) => { await arrangeTopic(sessionId, change); await loadRecall() }

/** 认学科和配封面时，改过名的也看原来的名字。 */
export const nameOf = ({ title, original }: StudyTopic): string => (original === undefined ? title : `${title} ${original}`)

interface Group { readonly key: Subject | 'pinned'; readonly topics: readonly StudyTopic[] }
/** 置顶的单独一张卡放最前，其余按学科收，最近学过的学科在前。 */
export function groupsOf(topics: readonly StudyTopic[]): Group[] {
  const groups = new Map<Group['key'], StudyTopic[]>()
  for (const topic of [...topics.filter(({ pinned }) => pinned), ...topics.filter(({ pinned }) => !pinned)]) {
    const key = topic.pinned && !topic.deletedAt ? 'pinned' : subjectOf(nameOf(topic))
    groups.set(key, [...(groups.get(key) ?? []), topic])
  }
  return [...groups].map(([key, list]) => ({ key, topics: list }))
}

function Menu({ topic, onRename }: { readonly topic: StudyTopic; readonly onRename: () => void }): ReactNode {
  const copy = useStudyText()
  const [open, setOpen] = useState<'menu' | 'remove' | false>(false)
  const root = useDismiss(open !== false, () => setOpen(false))
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (open !== 'menu') return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [open])
  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    if (items.length === 0) return
    const at = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown') { event.preventDefault(); items[(at + 1 + items.length) % items.length]!.focus() }
    else if (event.key === 'ArrowUp') { event.preventDefault(); items[(at - 1 + items.length) % items.length]!.focus() }
    else if (event.key === 'Home') { event.preventDefault(); items[0]!.focus() }
    else if (event.key === 'End') { event.preventDefault(); items[items.length - 1]!.focus() }
    else if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus() }
  }
  const item = (icon: 'pin' | 'edit' | 'box', label: string, act: () => void): ReactNode => (
    <button type="button" role="menuitem" className="dt2-btn dt2-btn-quiet" data-dt2-do={icon} onClick={() => { setOpen(false); act() }}><Icon name={icon} size={16} />{label}</button>
  )
  return (
    <div ref={root} className="dt2-row-menu" data-open={open !== false}>
      <button ref={trigger} type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" aria-haspopup="menu" aria-expanded={open !== false} aria-label={copy.arrange(topic.title)} title={copy.arrangeHint} onClick={() => setOpen(open ? false : 'menu')}><Icon name="more" size={18} /></button>
      {open === 'remove' && <div className="dt2-menu"><RemoveAsk topic={topic} onClose={() => setOpen(false)} /></div>}
      {open === 'menu' && (
        <div ref={menu} className="dt2-menu" role="menu" onKeyDown={onMenuKey}>
          {item('pin', topic.pinned ? copy.unpin : copy.pin, () => { void arrangeTopic(topic.sessionId, { pinned: !topic.pinned }) })}
          {item('edit', copy.rename, onRename)}
          {item('box', topic.away ? copy.putBack : copy.putAway, () => { void arrange(topic.sessionId, { away: !topic.away }) })}
          <button type="button" role="menuitem" className="dt2-btn dt2-btn-quiet" data-dt2-do="trash" onClick={() => setOpen('remove')}><Icon name="trash" size={16} />{copy.removing.yes}…</button>
        </div>
      )}
    </div>
  )
}

function Row({ topic }: { readonly topic: StudyTopic }): ReactNode {
  const copy = useStudyText()
  const locale = useLocale()
  const [naming, setNaming] = useState(false)
  const { course } = topic
  const save = (title: string): void => {
    setNaming(false)
    // 清空就是用回原来的名字
    if (title.trim() !== topic.title) void arrange(topic.sessionId, { title: title.trim() || null })
  }
  if (naming) {
    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
      if (event.nativeEvent.isComposing || event.keyCode === 229) return
      if (event.key === 'Enter') save(event.currentTarget.value)
      if (event.key === 'Escape') setNaming(false)
    }
    return <li className="dt2-topic"><input className="dt2-input" autoFocus aria-label={copy.rename} maxLength={120} defaultValue={topic.title} placeholder={topic.original} onKeyDown={onKeyDown} onBlur={(event) => save(event.currentTarget.value)} /></li>
  }
  return (
    <li className="dt2-topic" data-done={isDone(topic) ? '' : undefined}>
      <button type="button" className="dt2-topic-open" data-dt2-topic={topic.sessionId} onClick={() => openTopic(topic.sessionId)}>
        <Icon name={isDone(topic) ? 'check' : MODE_ICONS[topic.mode]} size={16} />
        <span className="dt2-topic-title">{topic.title}</span>
        {course && course.phase === 'learning' && course.total <= 40 && <span className="dt2-topic-steps" aria-hidden="true">{Array.from({ length: course.total }, (_, i) => <i key={i} data-on={i < course.done ? '' : undefined} />)}</span>}
        <span className="dt2-topic-at">{progressText(copy, topic)}</span>
        <time dateTime={topic.lastAt}>{whenText(copy, locale, topic.lastAt)}</time>
      </button>
      <Menu topic={topic} onRename={() => setNaming(true)} />
    </li>
  )
}

function Binder({ group: { key, topics } }: { readonly group: Group }): ReactNode {
  const copy = useStudyText()
  const [all, setAll] = useState(false)
  const rows = all || topics.length <= ROWS + 1 ? topics : topics.slice(0, ROWS)
  return (
    <article className="dt2-binder" data-dt2-subject={key}>
      <Cover title={nameOf(topics[0]!)} />
      <header>
        <h3>{key === 'pinned' ? copy.pinned : copy.subjects[key]}</h3>
        {topics.length > 1 && <small>{copy.topicCount(topics.length)}</small>}
      </header>
      <ul>{rows.map((topic) => (topic.deletedAt ? <GoneRow key={topic.sessionId} topic={topic} /> : <Row key={topic.sessionId} topic={topic} />))}</ul>
      {rows.length < topics.length && <button type="button" className="dt2-btn dt2-btn-quiet dt2-binder-all" onClick={() => setAll(true)}><Icon name="down" size={16} />{copy.showMore(topics.length - rows.length)}</button>}
    </article>
  )
}

export function Shelf({ topics }: { readonly topics: readonly StudyTopic[] }): ReactNode {
  const copy = useStudyText()
  const [chosen, setChosen] = useState<Shown>('all')
  const [query, setQuery] = useState('')
  const here = topics.filter(({ deletedAt }) => !deletedAt)
  const out = here.filter(({ away }) => !away)
  const lists: Record<Shown, readonly StudyTopic[]> = { all: out, open: out.filter((topic) => !isDone(topic)), done: out.filter(isDone), away: here.filter(({ away }) => away), gone: topics.filter(({ deletedAt }) => deletedAt) }
  const kinds = (['all', 'open', 'done', 'away', 'gone'] as const).filter((kind) => kind === 'all' || (lists[kind].length > 0 && (kind === 'gone' || lists[kind].length < here.length)))
  // 收起来的最后一个也放回去了，这一栏就没了，回到全部
  const shown = kinds.includes(chosen) ? chosen : 'all'
  const words = query.trim().toLowerCase()
  const found = lists[shown].filter((topic) => nameOf(topic).toLowerCase().includes(words))
  return (
    <section className="dt2-shelf" data-dt2-shelf={shown}>
      <header className="dt2-shelf-head">
        <h2 className="dt2-home-h">{copy.pastHeading}</h2>
        {kinds.length > 1 && (
          <div className="dt2-shelf-kinds" role="group" aria-label={copy.shelfFilter}>
            {kinds.map((kind) => <button key={kind} type="button" className="dt2-kind-chip" aria-pressed={shown === kind} data-dt2-kind={kind} onClick={() => setChosen(kind)}>{copy.shelfKinds[kind]}<small>{lists[kind].length}</small></button>)}
          </div>
        )}
        {here.length >= SEARCH_FROM && <label className="dt2-search"><Icon name="search" size={16} /><input type="search" className="dt2-input" placeholder={copy.search} aria-label={copy.search} value={query} onChange={(event) => setQuery(event.target.value)} /></label>}
      </header>
      {shown === 'gone' && <p className="dt2-muted dt2-shelf-note">{copy.removing.binNote}</p>}
      {found.length === 0
        ? <p className="dt2-muted">{words ? copy.notFound(query.trim()) : here.length === 0 ? copy.removing.empty : copy.allAway}</p>
        : <div className="dt2-binders">{groupsOf(found).map((group) => <Binder key={group.key} group={group} />)}</div>}
    </section>
  )
}
