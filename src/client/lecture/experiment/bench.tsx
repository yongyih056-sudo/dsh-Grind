/** 播放台只持有学生这次试验的副本。画面、参数、读数、关键时刻都由学科给出。 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import type { Control, Params, PhysicsSpec, SceneProps, Study, Metric } from '../../../model/lecture/physics/types.js'
import type { Moment } from '../../../model/lecture/physics/moments.js'
import { playbackRate, rulerFor } from '../../../model/lecture/physics/controls.js'
import { decimal, measured } from '../../../model/lecture/physics/registry.js'
import { tex } from '../../ui/tex.js'
import { TutorFace } from '../../ui/tutor.js'
import { Icon } from '../../ui/icons.js'
import { spot } from '../circle/spots.js'
import { ForecastScale } from './scale.js'
import { Position, type Comparison } from './position.js'
import { Ruler, amountOf, rail, withLabel } from './ruler.js'
import { Hand, snapToScale, type Hands } from '../physics/drag.js'
import { useLabRoom } from '../physics/room.js'
import { TracePlot } from './trace.js'

interface Kit extends ExperimentProps {
  Scene: ComponentType<SceneProps>
  study: Study | undefined
  primary: string
  legacyTime: boolean
  steppingWave: boolean
  stopsFor: (name: string, p: Params, end: number) => Moment[]
  conditions: (name: string, p: Params, zh: boolean, timed: boolean) => string
  hint: (name: string, p: Params, zh: boolean) => string
  observation: (name: string, p: Params, t: number, metrics: Metric[], run: boolean, zh: boolean) => string
}

export interface ExperimentProps {
  name: string
  spec: PhysicsSpec
  initial: Params
  previous?: Params | undefined
  zh: boolean
  clock: number
  inView?: boolean
  following?: boolean
  moving?: boolean
  frozen?: boolean
  onPause?: () => void
  autoplay?: boolean
  prompt?: string
  focus?: string | undefined
  comparison?: Comparison | undefined
}
interface Trial { p: Params; t: number; running: boolean; goal?: number; origin?: Params }
const clockText = (t: number, end: number): string => {
  const [factor, unit] = end < 0.001 ? [1e6, 'μs'] : end < 1 ? [1000, 'ms'] : [1, 's']
  return `${(factor * t).toFixed(2)} ${unit}`
}

type Drawer = 'time' | 'values' | 'lines'
const lessMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (n: number, max: number): number => Math.min(max, Math.max(0, n))

// 细窄白板上别把数值和单位拆到两行。保留原文本给圈选和朗读。
const withUnits = (line: string): ReactNode => line.split(/([-+−]?\d+(?:\.\d+)? (?:kg\/m³|m\/s²|m\/s|km\/s|N\/C|N·m|kg·m\/s|cm|°C|Hz|kg|km|kPa|mWb|mV|mA|eV|mT|nm|ms|min|m|g|L|s|N|J|V|K)(?![A-Za-z]))/g)
  .map((text, i) => i % 2 ? <span className="dt2-lab-number" key={i}>{text}</span> : text)

export function Bench({ Scene, study, primary, previous, observation, hint: handleHint, stopsFor, conditions, legacyTime, steppingWave, name, spec, initial, zh, clock, inView = false, following = false, frozen = false, moving = false, onPause, autoplay, prompt, focus: topic, comparison }: Kit): ReactNode {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [saved, preserve] = useState<Params>()
  const hold = useRef<Trial | null>(null)
  const [own, setOwn] = useState<Trial | null>(() => autoplay && !lessMotion() ? { p: initial, t: clock, running: true } : null)
  const [slow, setSlow] = useState(false)
  const [drawer, open] = useState<Drawer | null>(null)
  const [touched, touch] = useState(false)
  const [opening, defer] = useState(false)
  const [selected, choose] = useState(primary)
  const locked = comparison !== undefined && comparison.marker.phase !== 'done'
  const trial = following || locked ? null : own
  const p = trial?.p ?? initial
  const t = trial?.t ?? clock
  const running = !frozen && (trial?.running ?? false)
  const stepping = running && trial?.goal !== undefined
  const exploring = (!!trial && !opening) || !onPause
  const comparing = exploring ? undefined : comparison
  const { frame, compact, stack } = useLabRoom(inView || exploring || !!comparing, frozen)
  const pair = exploring ? saved : undefined
  const extent = (parameters: Params) => Math.max(spec.duration(parameters), pair ? spec.duration(pair) : 0)
  const localEnd = Math.max(spec.duration(p), legacyTime && initial === p ? clock : 0)
  const duration = Math.max(localEnd, pair ? spec.duration(pair) : 0)
  // 周期实验仍共用绝对时钟。某一组先走完一圈时，按自己的周期继续。
  const timeFor = (end: number) => pair && spec.sharedEnd ? t : spec.loop && t > end && end > 0 ? t % end : Math.min(t, end)
  const now = timeFor(localEnd)
  const { metrics, formula, note, issue } = spec.sample(p, now, zh)
  const title = useMemo(() => (zh ? spec.title : spec.en), [zh, spec])
  const stops = useMemo(() => stopsFor(name, p, localEnd), [name, p, localEnd, stopsFor])
  // 公共进度条不是 B 组的单组时钟。短组的读数、图面、回看、圈问都使用该组实际采样时刻。
  const frameText = (setup: Params, time: number, end: number) => study?.frame?.(setup, time, zh)
    ?? (spec.illustrative ? `${Math.round(100 * time / end)}%` : clockText(time, end))
  const labelAt = (time: number) => frameText(p, time, localEnd)
  const localTick = labelAt(now)
  const savedTick = pair && frameText(pair, timeFor(spec.duration(pair)), spec.duration(pair))
  const separate = savedTick !== undefined && savedTick !== localTick
  const tick = separate ? `A · ${savedTick}　B · ${localTick}` : localTick
  const describe = (c: Control) => withLabel(zh ? c.label : c.en, amountOf(c, p[c.key]!, zh, true))
  const controlsText = useMemo(() => spec.controls.map(describe).join(zh ? '，' : ', '), [spec, p, zh])
  const given = comparing ? conditions(name, initial, zh, legacyTime && comparing.marker.timed) : ''
  const caption = comparing && locked ? `${title} · ${given}` : `${title} · ${localTick} · ${controlsText}`
  const origin = trial?.origin ?? initial
  const rulers = useMemo(() => spec.controls.map(c => {
    const r = rulerFor(c, origin[c.key]!, p)
    if (name === 'heat' && c.key === 'cold') r.max = Math.min(r.max, p.hot!)
    if (name === 'heat' && c.key === 'hot') r.min = Math.max(r.min, p.cold!)
    return r
  }), [spec, origin, p, name])
  const main = rulers.find((c) => c.key === selected) ?? rulers[0]!
  const rate = useMemo(() => playbackRate(duration, spec.speed) * (slow || stepping ? 0.25 : 1), [duration, spec, slow, stepping])
  useEffect(() => {
    if (frozen) setOwn((state) => state?.running ? { ...state, running: false } : state)
  }, [frozen])
  // 切回讲课要在按钮能再次接收按键前清空旧试验。延后一帧会抹掉紧接着的「自己试试」。
  useLayoutEffect(() => {
    if (!following) return
    setOwn(null); preserve(undefined); open(null); setSlow(false); touch(false); defer(false)
  }, [following])
  useEffect(() => {
    if (!running) return
    let id = 0, prev = performance.now()
    const frame = (stamp: number): void => {
      const dt = Math.min(100, Math.max(0, stamp - prev)) * rate / 1000
      prev = stamp
      setOwn((state) => {
        if (!state?.running) return state
        const time = state.t + dt
        if (state.goal !== undefined && time >= state.goal) return { p: state.p, t: state.goal, running: false, origin: state.origin ?? initial }
        return { ...state, t: spec.loop ? time % duration : Math.min(duration, time), running: !!spec.loop || time < duration }
      })
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [running, duration, spec, rate])

  function change(next: Trial): void {
    if (frozen) return
    if (following) onPause?.()
    setOwn({ origin, ...next })
  }
  const stop = (time: number): void => change({ p, t: clamp(time, duration), running: false })
  const hands: Hands = { zh, controls: rulers, p, t, duration, tick, change(key, n, at, gesture, second) {
    if (!Number.isFinite(n)) return
    // 按住器材的过程中不展开工具栏，否则手指还没动，纸面就挪了位置。
    if (gesture === 'hold') { hold.current = trial; if (!exploring) defer(true); stop(t); return }
    if (gesture !== 'move') defer(false)
    if (gesture === 'cancel') { setOwn(hold.current); return }
    if (gesture === 'drop' || gesture === 'pick') touch(true)
    if (key === 'time') { stop(n); return }
    const c = rulers.find((c) => c.key === key)
    if (!c) return
    // 点中节点时取其原值。节点可能在当前滑块的窗口之外，不能吸附到别的键。
    if (gesture === 'pick') {
      const picked:Params={}
      for(const input of second?[{key,value:n},second]:[{key,value:n}]){
        const c=spec.controls.find(v=>v.key===input.key)
        const x=input.value
        if (!c || !Number.isFinite(x) || x<c.min || x>c.max || (c.count && !Number.isInteger(x))) return
        picked[input.key]=x
      }
      const next={...p,...picked}, end=extent(next)
      choose(key)
      change({p:next,origin:{...origin,...picked},t:at==='end'?end:at==='start'?0:Math.min(t,end),running:false})
      return
    }
    const next = { ...p, [key]: n === p[key] ? n : snapToScale(c, n) }
    if(second){
      const other=rulers.find(item=>item.key===second.key)
      if(!other||!Number.isFinite(second.value))return
      next[other.key]=second.value===p[other.key]?second.value:snapToScale(other,second.value)
    }
    if (gesture === 'drop') choose(key)
    const end = extent(next)
    const release = (at === 'release' || at === 'opposite') && gesture === 'drop'
    const time = at === 'end' ? end : at === 'keep' ? Math.min(t, end) : at === 'opposite' ? spec.duration(next) / 2 : 0
    const finish = release && lessMotion() ? (spec.loop ?
      stopsFor(name, next, spec.duration(next)).find(s => s.t > time)?.t ?? end : end) : time
    change({ p: next, t: finish, running: release && !lessMotion() })
  } }
  const ruler = (c: Control): ReactNode => <Ruler key={c.key} visible={main === c} c={c} n={p[c.key]!} zh={zh} onSlide={(n) => {
    touch(true)
    const next = { ...p, [c.key]: n }
    // 定格在末尾时，调完条件仍看新条件的末尾，方便直接比较两次结果。
    const end = extent(next)
    change({ p: next, t: t === duration ? end : Math.min(t, end), running })
  }} />
  const restore = !exploring ? (zh ? '自己试试' : 'Try it') : onPause ? (zh ? '回到板书' : 'Restore lesson') : (zh ? '重置' : 'Reset')
  const playLabel = running || moving ? (zh ? '暂停' : 'Pause') : t >= duration ? (zh ? '重播' : 'Replay') : (zh ? '播放' : 'Play')
  const view = following ? null : drawer
  const feedback = issue ?? (stepping ? (zh ? '看蓝箭头往右移。红绳结也往右走了吗？' : 'The blue arrow moves right. Does the knot follow it?')
    : touched ? observation(name, p, t, metrics, running, zh) : prompt ?? (exploring ? handleHint(name, p, zh) : undefined))
  const seek = (time: number): void => { touch(true); stop(time) }
  const focus = stops.findIndex((m) => !running && Math.abs(m.t - t) < 1e-10)
  const cue = steppingWave ? stops[(focus + 1) % 3] : undefined
  const advance = (): void => {
    if (!cue) return
    if (trial?.goal !== undefined) { seek(trial.goal); return }
    if (cue.key === 'crest' || lessMotion()) { seek(cue.t); return }
    touch(true)
    // 真正放慢同一只钟，任意一帧都可以暂停或圈出来。终点按原值精确停住。
    change({ p, t, goal: cue.t, running: true })
  }
  const timeLabel = study?.frame ? (zh?'演示进度':'Progress') : spec.illustrative ? (zh ? '示意进度' : 'Illustration progress') : (zh ? '实验时间' : 'Experiment time')
  const play = () => {
    if (moving) { stop(t); return }
    if (!running && lessMotion()) { seek(t >= duration ? 0 : stops.filter(s => s.t > t + 1e-10).sort((a,b) => a.t - b.t)[0]?.t ?? duration); return }
    change({ p, t: !running && t >= duration ? 0 : t, running: !running })
  }
  const toggle = (key: Drawer, label: string, icon: 'clock' | 'book'): ReactNode =>
    <button type="button" className="dt2-btn dt2-btn-quiet dt2-lab-switch" title={label} aria-label={label}
      aria-expanded={view === key} aria-controls={`${uid}-${key}`}
      onClick={() => { if (following) stop(t); open(view === key ? null : key) }}>
      <Icon name={icon} /><span>{label}</span>
    </button>
  const compare = () => {
    if (pair) { preserve(undefined); stop(Math.min(t, localEnd)); return }
    // 学习者可能刚好调回前一步。先找课堂上不同的那组，避免并排摆两张完全相同的图。
    const other = [previous, initial].find(q => q && spec.controls.some(c => q[c.key] !== p[c.key]))
    const a = other ?? p
    const next = !other && study?.compare ? study.compare(p) : p
    preserve({ ...a })
    touch(false)
    choose(primary)
    open(null)
    // 手调的值可能正好不满足组合条件。不能拿它重定量程，截掉刚才可行的题面值。
    change({ p: next, origin: next === p ? origin : next, t: lessMotion() ? Math.max(spec.duration(a), spec.duration(next)) : 0, running: !lessMotion() })
  }
  const changed = pair && spec.controls.filter(c => pair[c.key] !== p[c.key])
  const captionFor = (setup: Params) => (changed?.length ? changed : [main])
    .map(c => withLabel(zh ? c.label : c.en, amountOf(c, setup[c.key]!, zh))).join(zh ? '，' : ', ')
  const lines = study?.traces
  const graph = !issue && !comparing && !!lines?.length && (exploring ? view === 'lines' : topic === 'trace')
  const focusOn = exploring ? undefined : topic === 'trace' ? lines?.[0]?.key : topic
  const only = study?.oneReading && !study.inline?.includes(focusOn ?? spec.focuses?.[0] ?? '') && !exploring && !comparing && !graph
    ? metrics[Math.max(0, spec.focuses?.indexOf(focusOn ?? '') ?? -1)] : undefined
  const notice = zh ? study?.sketch : study?.sketchEn
  const twin = pair && !study?.overlay
  const stacked = twin && stack
  const tight = compact || !!twin
  const pairHeight = stacked ? study?.pairHeight : undefined
  // 仅让绘图共用两组的轴域，手势和键盘继续用各自的刻度。
  const chartRulers = useMemo(() => pair ? rulers.map((r,i) => {
    const other = rulerFor(spec.controls[i]!, pair[r.key]!, pair)
    return { ...r, min: Math.min(r.min,other.min), max: Math.max(r.max,other.max) }
  }) : rulers, [pair, rulers, spec])
  const groupLabel = (setup: Params, group: 'A' | 'B') => {
    const at = timeFor(spec.duration(setup))
    const { metrics: values, issue } = spec.sample(setup,at,zh)
    const n = Math.max(0,spec.focuses?.indexOf(topic ?? '') ?? 0)
    // A different setup can use another mode with its own quantities and units.
    const preferred = values[n]
    const value = preferred && preferred.value !== '—' ? preferred : values.find(v => v.value !== '—') ?? preferred
    if (!value) return <div className="dt2-lab-case">{group}　{captionFor(setup)}</div>
    const result = measured(value)
    const inline = study?.inline?.includes(spec.focuses?.[values.indexOf(value)] ?? '')
    const focus = issue ?? `${zh ? value.label : value.en} ${result}`
    const phase = separate ? ` · ${group === 'A' ? savedTick : localTick}` : ''
    const title = `${group}　${captionFor(setup)}${phase}`
    return <div className="dt2-lab-case" {...spot('lab-pair-'+group,`[${group}] ${captionFor(setup)}${phase} · ${focus}`)}>{title}{(issue || !inline) && <b>{focus}</b>}</div>
  }
  const picture = (setup: Params, reference: boolean) => {
    const stamp = reference ? timeFor(spec.duration(setup)) : now
    const label = reference ? `A · ${captionFor(setup)} · ${savedTick}` : pair ? `B · ${caption}` : caption
    return <svg viewBox={tight ? `0 0 400 ${pairHeight ?? 400}` : '0 0 640 320'} role="group" data-setup={pair ? reference ? 'A' : 'B' : undefined} data-trial={exploring ? JSON.stringify({ values: spec.controls.map(c => setup[c.key]), time: stamp }) : undefined} aria-label={label}
      fill="var(--lab-ink)" strokeLinecap="round" strokeLinejoin="round" fontSize={18}
      {...spot(reference ? 'lab-saved' : 'lab-view', label, 'weak')}>
      <Position.Provider value={comparing?.marker ?? null}>
        <Hand.Provider value={frozen || locked || reference ? null : hands}>
          <Scene name={name} trying={exploring && !reference} p={setup} t={stamp} zh={zh} uid={reference ? uid + 'ref' : uid} compact={tight} pairHeight={pairHeight} still={!running && !moving}
            rulers={chartRulers}
            focus={focusOn} counterpart={reference ? p : pair} reference={study?.overlay ? pair : undefined} elapsed={t} paired={!!pair} graph={!!graph} />
        </Hand.Provider>
      </Position.Provider>
    </svg>
  }
  return <section className="dt2-lab" data-model={name} aria-label={title} data-following={following || undefined}
    data-quiet={study?.oneReading && !exploring || undefined} data-prediction={comparing?.marker.phase} data-lesson={onPause ? (exploring ? 'try' : 'watch') : undefined}
    onKeyDown={(e) => { if (e.key === 'Escape' && view) { e.stopPropagation(); open(null) } }}>
    <header>
      <div {...spot('lab-title', title)}><strong>{title}</strong>{zh && <small lang="en">{spec.en}</small>}</div>
      {!locked && <button type="button" className="dt2-btn dt2-btn-quiet" aria-label={restore} title={restore} disabled={frozen || (exploring && !trial && !slow)}
        onClick={() => {
          if (!exploring) { stop(t); return }
          setOwn(null); preserve(undefined); setSlow(false); open(null); touch(false); choose(primary)
        }}><Icon name={exploring ? 'refresh' : 'hand'} size={17} /><span>{restore}</span></button>}
    </header>
    {comparing && <div className="dt2-lab-givens">{withUnits(given)}</div>}
    {pair && !stacked && <div className="dt2-lab-pair-key" data-overlay={study?.overlay}>
      {twin ? <>{groupLabel(pair,'A')}{groupLabel(p,'B')}</> : <>
        <span {...spot('lab-ref', '[A] ' + captionFor(pair))}>A　{captionFor(pair)}</span>
        <span {...spot('lab-variant', '[B] ' + captionFor(p))}>B　{captionFor(p)}</span>
      </>}
    </div>}
    <div className="dt2-lab-stage" ref={frame} data-twin={twin || undefined} data-stack={stacked || undefined}>
      {pair && study?.overlay && <svg aria-hidden="true" className="dt2-lab-saved-data"
        data-trial={JSON.stringify({ values: spec.controls.map(c => pair[c.key]), time: timeFor(spec.duration(pair)) })} />}
      {stacked && groupLabel(pair,'A')}
      {twin && picture(pair, true)}
      {stacked && groupLabel(p,'B')}
      {picture(p, false)}
    </div>
    <div className="dt2-lab-below">
    {only && only.value !== '—' && <div className="dt2-lab-current" {...spot('lab-current', `${zh ? only.label : only.en} ${measured(only)}`)}>
      {zh ? only.label : only.en}　<b>{measured(only)}</b>
    </div>}
    {notice && !issue && !comparing && <div className="dt2-lab-disclaimer">{notice}</div>}
    {!exploring && graph && <TracePlot p={p} t={now} end={localEnd} tick={tick} compact={compact} lines={lines} labelAt={labelAt} zh={zh} />}
    {comparing && study?.forecast && !study.directMark && <ForecastScale name={name} marker={comparing.marker} compact={compact} zh={zh}
      answer={comparing.marker.phase === 'done' ? study.forecast.read(p,now) : 0} />}
    {comparing ? <div className="dt2-lab-compare">{comparing.panel}</div> :
    <div className="dt2-lab-tools" hidden={!exploring}>
      <div id={`${uid}-lines`}>{exploring && graph && <TracePlot p={p} t={now} end={localEnd} tick={labelAt(now)} compact={compact} lines={lines} labelAt={labelAt} zh={zh} />}</div>
      <div className="dt2-lab-time">
        <input type="range" aria-label={timeLabel}
          title={tick} aria-valuetext={tick} min={0} max={duration} step="any" value={t} style={rail(t / duration)}
          onChange={(e) => {
            // 浏览器可能仅回传 15 位有效数字。只修复时间尺末端的舍入，保留按钮指定的真实时刻。
            const value = +e.currentTarget.value
            seek(value >= duration * (1 - 1e-14) ? duration : value)
          }} />
      </div>
      {feedback && !pair && <div className="dt2-lab-observation" data-guide={prompt ? '' : undefined}>
        {prompt && <TutorFace size={40} />}
        <span {...spot('lab-observation', feedback)}>{withUnits(feedback)}</span>
      </div>}
      <div className="dt2-lab-controls">
        <button type="button" className="dt2-btn dt2-lab-play" aria-label={playLabel} title={playLabel} onClick={play}><Icon name={moving || running ? 'pause' : t >= duration ? 'refresh' : 'play'} size={21} /></button>
        <div className="dt2-lab-settings">
          <label className="dt2-lab-pick">
            <span>{zh ? main.label : main.en}</span>
            {spec.controls.length > 1 && <><Icon name="forward" size={15} />
              <select value={main.key} aria-label={zh ? '选择实验条件' : 'Choose a variable'} onChange={(e) => choose(e.currentTarget.value)}>
                {spec.controls.map((c) => <option key={c.key} value={c.key}>{zh ? c.label : c.en}　{amountOf(c, p[c.key]!, zh)}</option>)}
              </select>
            </>}
          </label>
          {rulers.map(ruler)}
        </div>
        <div className="dt2-lab-switches">
          {cue && <button type="button" className="dt2-btn dt2-btn-quiet dt2-lab-step" onClick={advance}>
            {stepping ? (zh ? '直接看结果' : 'Skip ahead') : cue.key === 'crest' ? (zh ? '停在波峰' : 'To crest') : (zh ? '走 ¼ 周期' : 'Step ¼ cycle')}<Icon name="forward" size={15} />
          </button>}
          <button type="button" className="dt2-btn dt2-btn-quiet dt2-lab-pair" aria-pressed={!!pair} onClick={compare}>
            {pair ? zh ? '结束对比' : 'End A/B' : zh ? '对比' : 'Compare'}</button>
          {lines?.length ? <button type="button" className="dt2-btn dt2-btn-quiet" aria-expanded={view === 'lines'} aria-controls={`${uid}-lines`}
            onClick={() => open(view === 'lines' ? null : 'lines')}>{zh ? '图线' : 'Graphs'}</button> : null}
          {toggle('time', zh ? '回看' : 'Replay controls', 'clock')}
          {toggle('values', zh ? '读数' : 'Readings', 'book')}
        </div>
      </div>
      <div className="dt2-lab-drawer dt2-lab-moments" id={`${uid}-time`} hidden={view !== 'time'}>
        <span>{tick}{!spec.illustrative && !study?.frame && rate !== 1 && !lessMotion() &&
          <small> · {zh ? '播放' : 'Replay '}{decimal(rate, 3)}×</small>}</span>
        <button type="button" className="dt2-btn dt2-btn-quiet" aria-pressed={stepping || slow} disabled={stepping || lessMotion()} title={zh ? '自己播放时放慢到四分之一' : 'Quarter speed in replay'}
          onClick={() => { setSlow(!slow); if (!running) change({ p, t: t >= duration ? 0 : t, running: true }) }}>{zh ? '慢放' : 'Slow'} ¼×</button>
        {stops.map((m) => <button key={m.key} type="button" className="dt2-btn dt2-btn-quiet" title={labelAt(m.t)}
          aria-pressed={!running && !moving && Math.abs(t - m.t) < 1e-10} onClick={() => seek(m.t)}>{zh ? m.zh : m.en}</button>)}
      </div>
      {exploring && view === 'values' && <div className="dt2-lab-drawer dt2-lab-notes" id={`${uid}-values`} hidden={view !== 'values'}>
        {!issue && <div className="dt2-lab-metrics">{metrics.map((m, i) => {
          const label = zh ? m.label : m.en
          return <span key={i} {...spot(`lab-m${i}`, `${caption} · ${label} ${measured(m)}`)}>
            {label} <b>{measured(m)}</b>
          </span>
        })}</div>}
        {!issue && !!(study?.tex.length ?? formula) && <div className="dt2-lab-tex" {...spot('lab-formula', formula)}>
          {study?.tex.map(line => <span key={line} dangerouslySetInnerHTML={{ __html: tex(line) }} />) ?? formula}
        </div>}
        <div {...spot('lab-note', note)}>{withUnits(note)}</div>
        {study && <small>{zh ? study.assumption : study.assumptionEn} · {study.source}</small>}
      </div>}
    </div>}
    </div>
  </section>
}
