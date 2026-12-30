/** 课存成文件发给别人；别人发来的课，点头之前问一句底子、把缺的书放进来。 */
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { asksBackground } from '../../model/course/level.js'
import { shortName } from '../../model/book/types.js'
import type { Course, CourseView } from '../../model/course/types.js'
import { ACCEPT_BOOKS } from '../../model/book/formats.js'
import { putBook } from '../book/tray.js'
import { safeName, saveAs } from '../lecture/share.js'
import { useLocale } from '../text.js'
import { useDismiss } from '../study/remove.js'
import { Icon } from '../ui/icons.js'
import { findBooks, packed, setLevel, useCourse } from './state.js'
import type { Unused } from './state.js'
import { sharedText } from './shared-text.js'
import { basicsOf } from './text.js'

/** 顶栏上的「分享」：点开一小块，存成文件。 */
export function GiveCourse({ course }: { readonly course: Course }): ReactNode {
  const copy = sharedText(useLocale())
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'saved'>('idle')
  const root = useDismiss(open, () => setOpen(false))
  const save = async (): Promise<void> => {
    setState('busy')
    try {
      const file = await packed(course.sessionId)
      saveAs(new Blob([JSON.stringify(file)], { type: 'application/json' }), copy.fileName(safeName(file.topic)))
      setState('saved')
    } catch { setState('failed') }
  }
  return (
    <div ref={root} className="dt2-give">
      <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="give-course" aria-label={copy.give} aria-expanded={open} title={copy.giveHint} onClick={() => { setOpen(!open); setState('idle') }}><Icon name="share" size={16} /><span>{copy.give}</span></button>
      {open && (
        <div className="dt2-menu" data-dt2-give={state}>
          {state === 'saved' ? <p role="status">{copy.saved}</p> : (
            <>
              <p>{copy.inside(Boolean(course.books?.length || course.fromOther?.lacks.length))}</p>
              <button type="button" className="dt2-btn dt2-btn-accent" data-dt2-action="save-course" disabled={state === 'busy'} onClick={() => { void save() }}>{state === 'busy' ? copy.saving : copy.save}</button>
              {state === 'failed' && <p className="dt2-error" role="alert">{copy.giveFailed}</p>}
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** 你的底子：点头之前能改，只问这一句。 */
function Level({ view }: { readonly view: CourseView }): ReactNode {
  const copy = sharedText(useLocale())
  const { busy } = useCourse()
  const { kind, locale, basics } = view.course
  const asked = basicsOf(kind, locale).find(({ question }) => asksBackground(question))
  if (!asked) return null
  const said = basics?.find(({ question }) => question === asked.question)?.answer
  return (
    <div data-dt2-received="level">
      <b>{copy.level}</b>
      <div className="dt2-more-ways">
        {asked.options.map((option) => <button key={option} type="button" className="dt2-chip" data-dt2-level={option} aria-pressed={said === option} disabled={busy} onClick={() => { void setLevel(asked.question, option) }}>{option}</button>)}
      </div>
    </div>
  )
}

/** 还缺的书。进来时先在以前放过的里找一遍，找着了就不用学习者动手。 */
function Lacking({ view }: { readonly view: CourseView }): ReactNode {
  const copy = sharedText(useLocale())
  const { busy } = useCourse()
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const [unused, setUnused] = useState<readonly Unused[]>([])
  const input = useRef<HTMLInputElement | null>(null)
  const lacks = view.course.fromOther?.lacks ?? []
  const [sites, books] = [lacks.filter(({ url }) => url !== undefined), lacks.filter(({ url }) => url === undefined)]
  useEffect(() => { if (books.length > 0) void findBooks([]) }, [])
  const put = async (files: readonly File[]): Promise<void> => {
    if (files.length === 0) return
    setState('busy')
    setUnused([])
    try {
      const ids: string[] = []
      for (const file of files) ids.push((await putBook(file)).id)
      setUnused(await findBooks(ids))
      setState('idle')
    } catch { setState('failed') }
  }
  if (lacks.length === 0) return null
  return (
    <div data-dt2-received="books">
      {books.map(({ id, name }, i) => (
        <div key={id} className="dt2-received-book">
          <span><b>{copy.named(shortName(name, 40))}</b><small>{copy.bookHint}</small></span>
          {i === 0 && <button type="button" className="dt2-btn" data-dt2-action="put-received" disabled={busy || state === 'busy'} onClick={() => input.current?.click()}>{state === 'busy' ? copy.putting : copy.put}</button>}
        </div>
      ))}
      <input ref={input} type="file" hidden multiple accept={ACCEPT_BOOKS} data-dt2-file="received" onChange={(event) => { const files = [...event.target.files ?? []]; event.target.value = ''; void put(files) }} />
      {unused.map(({ name, why }) => <p key={name} className="dt2-error" role="alert" data-dt2-unused={why}>{copy.unused[why](shortName(name, 40))}</p>)}
      {state === 'failed' && <p className="dt2-error" role="alert">{copy.putFailed}</p>}
      {sites.map(({ id, name, url }) => <a key={id} href={url} target="_blank" rel="noopener noreferrer">{name}</a>)}
    </div>
  )
}

/** 别人发来的课：底子和缺的书放在一张卡里。 */
export function Received({ view }: { readonly view: CourseView }): ReactNode {
  const { course: { fromOther }, phase } = view
  if (!fromOther || (phase !== 'draft' && fromOther.lacks.length === 0)) return null
  return <section className="dt2-received">{phase === 'draft' && <Level view={view} />}<Lacking view={view} /></section>
}
