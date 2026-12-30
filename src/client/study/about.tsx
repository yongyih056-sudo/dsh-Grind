/** 主页右上角的设置：更新、语言和外观。 */
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import { GlassSwitch } from '../ui/glass.js'
import { Icon } from '../ui/icons.js'
import { PlainSwitch } from '../ui/plain.js'
import { useLocale } from '../text.js'
import { ModelButton } from './model.js'
import { useStudyText } from './text.js'
import { updatingFrom, useUpdate } from './update.js'

/** 打包时由 `tsdown.config.ts` 写进来。测试和预览里没有。 */
declare const __GRIND_VERSION__: string | undefined
const VERSION = typeof __GRIND_VERSION__ === 'string' ? __GRIND_VERSION__ : ''

export function About(): ReactNode {
  const copy = useStudyText()
  const { about } = copy
  const locale = useLocale()
  const [open, setOpen] = useState(() => updatingFrom() !== null)
  const box = useRef<HTMLDialogElement | null>(null)
  useEffect(() => { if (open) box.current?.showModal() }, [open])
  const { view, phase, start } = useUpdate()
  const fresh = view?.latest ?? null
  const title = phase === 'idle' ? about.fresh(fresh ?? '') : phase === 'done' ? about.updated(view?.current ?? '') : about.update[phase]
  return (
    <>
      <div className="dt2-about-open">
        {(fresh || phase !== 'idle') && <button type="button" className="dt2-btn" data-dt2-action="new-version" aria-haspopup="dialog" onClick={() => setOpen(true)}>{title}</button>}
        <ModelButton />
        <button type="button" className="dt2-btn dt2-btn-quiet" data-dt2-action="about" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="tune" size={16} />{about.open}</button>
      </div>
      {open && (
        <dialog ref={box} className="dt2-about" aria-labelledby="dt2-about-title" onClose={() => setOpen(false)} onClick={(event) => { if (event.target === box.current) box.current.close() }}>
          <div className="dt2-about-body">
            <header>
              <h2 id="dt2-about-title">DSH-Grind{VERSION && <small>{VERSION}</small>}</h2>
              <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-action="close-about" aria-label={about.close} title={about.close} onClick={() => box.current?.close()}><Icon name="close" /></button>
            </header>
            {(fresh || phase !== 'idle') && (
              <section className="dt2-about-update" aria-live="polite">
                <h3>{title}</h3>
                <p>{phase === 'idle' ? (view?.able ? about.updateNote : about.updateByHand) : about.updateNotes[phase]}</p>
                <div className="dt2-about-links">
                  {view?.able && (phase === 'idle' || phase === 'failed') && <button type="button" className="dt2-btn dt2-btn-accent" data-dt2-action="update" onClick={() => { void start() }}>{phase === 'failed' ? about.updateAgain : about.updateNow}</button>}
                  {phase === 'done' && VERSION !== view?.current && <button type="button" className="dt2-btn dt2-btn-accent" data-dt2-action="reload" onClick={() => location.reload()}>{about.reload}</button>}
                </div>
              </section>
            )}
            <section className="dt2-about-look"><PlainSwitch locale={locale} /></section>
            <section className="dt2-about-look"><GlassSwitch locale={locale} /></section>
            <p className="dt2-about-credit">{copy.artCredit}</p>
          </div>
        </dialog>
      )}
    </>
  )
}
