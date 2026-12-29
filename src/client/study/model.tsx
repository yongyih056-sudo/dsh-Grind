/** 主页右上角的「模型」：DSH-Grind 上课用哪个。不选就跟着 DSH。选了马上生效，只管以后新开的课。 */
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'

import type { ModelChoices, ModelPick, OwnModel } from '../../model/own-model.js'
import { ApiError, post, request } from '../request.js'
import { Icon } from '../ui/icons.js'
import { forgetSpare } from './state.js'
import { useStudyText } from './text.js'

/** 每家都要问一遍有哪些模型，比平常的请求慢。 */
const PATIENCE_MS = 15_000
const keyOf = ({ provider, model }: ModelPick): string => JSON.stringify([provider, model])

export function ModelButton(): ReactNode {
  const copy = useStudyText()
  const { model } = copy
  const [open, setOpen] = useState(false)
  const [own, setOwn] = useState<OwnModel | null>(null)
  const [choices, setChoices] = useState<ModelChoices | null>(null)
  const [now, setNow] = useState<'loading' | 'unread' | 'idle' | 'saving' | 'saved' | 'gone' | 'failed'>('loading')
  const box = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    let here = true
    void request<{ own: OwnModel | null }>('/model', undefined, 'study').then((next) => { if (here) setOwn(next.own) }, () => { /* 主页照常用，点开时再问 */ })
    return () => { here = false }
  }, [])
  const look = async (): Promise<void> => {
    setNow('loading')
    try {
      const next = await request<ModelChoices>('/model/choices', { patience: PATIENCE_MS }, 'study')
      setChoices(next)
      setOwn(next.own)
      setNow(next.gone ? 'gone' : 'idle')
    } catch { setNow('unread') }
  }
  useEffect(() => { if (open) { box.current?.showModal(); void look() } }, [open])
  const save = async (next: ModelPick | null): Promise<void> => {
    setNow('saving')
    try {
      const saved = await post<{ own: OwnModel | null }>('/model', { own: next }, 'study')
      // 先建好还没用上的那个对话，带的是原来的模型
      forgetSpare()
      setOwn(saved.own)
      setNow('saved')
    } catch (error) { setNow(error instanceof ApiError && error.code === 'model-gone' ? 'gone' : 'failed') }
  }
  const at = own ? keyOf(own) : ''
  const picked = own && choices?.groups.find(({ id }) => id === own.provider)?.models.find(({ id }) => id === own.model)
  const efforts = picked?.efforts ?? []
  const effort = own?.reasoningEffort ?? ''
  return (
    <>
      <button type="button" className="dt2-btn dt2-btn-quiet dt2-model-open" data-dt2-action="model" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="spark" size={16} /><span>{own ? model.using(own.name) : model.follow}</span></button>
      {open && (
        <dialog ref={box} className="dt2-about" aria-labelledby="dt2-model-title" onClose={() => setOpen(false)} onClick={(event) => { if (event.target === box.current) box.current.close() }}>
          <div className="dt2-about-body dt2-model">
            <header>
              <h2 id="dt2-model-title">{model.title}</h2>
              <button type="button" className="dt2-btn dt2-btn-quiet dt2-btn-icon" data-dt2-action="close-model" aria-label={copy.about.close} title={copy.about.close} onClick={() => box.current?.close()}><Icon name="close" /></button>
            </header>
            {choices && now !== 'loading' && now !== 'unread' && (
              <>
                <label className="dt2-field">
                  <span className="dt2-label">{model.which}</span>
                  <select className="dt2-input" data-dt2-input="model" value={at} disabled={now === 'saving'} onChange={({ target: { value } }) => {
                    const [provider, id] = value === '' ? [] : JSON.parse(value) as [string, string]
                    void save(provider !== undefined && id !== undefined ? { provider, model: id } : null)
                  }}>
                    <option value="">{model.followNow(choices.dsh?.name)}</option>
                    {own && !picked && <option value={at} disabled>{model.missing(own.name)}</option>}
                    {choices.groups.map((group) => (
                      <optgroup key={group.id} label={group.name}>
                        {group.models.map(({ id, name }) => <option key={id} value={keyOf({ provider: group.id, model: id })}>{name}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </label>
                {own && efforts.length > 0 && (
                  <label className="dt2-field">
                    <span className="dt2-label">{model.effort}</span>
                    <select className="dt2-input" data-dt2-input="effort" value={effort} disabled={now === 'saving'} onChange={({ target: { value } }) => {
                      void save({ provider: own.provider, model: own.model, ...(value === '' ? {} : { reasoningEffort: value }) })
                    }}>
                      <option value="">{model.effortDefault}</option>
                      {effort !== '' && !efforts.some(({ id }) => id === effort) && <option value={effort} disabled>{model.missing(own.effortName ?? effort)}</option>}
                      {efforts.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                    </select>
                  </label>
                )}
              </>
            )}
            <p className={now === 'gone' || now === 'failed' || now === 'unread' ? 'dt2-error' : 'dt2-muted'} role="status">{model.says[now]}</p>
            {now === 'unread' && <button type="button" className="dt2-btn" onClick={() => { void look() }}>{copy.retry}</button>}
            <p className="dt2-muted">{model.note}</p>
          </div>
        </dialog>
      )}
    </>
  )
}
