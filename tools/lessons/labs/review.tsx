import { provideArt } from '../../../src/client/lecture/experiment/art.js'
declare const __LESSON_ART__: Record<string, string>
if (typeof __LESSON_ART__ !== 'undefined') provideArt(__LESSON_ART__)

/** 只挂真实的白板与播放器，讲稿来自 cases.ts。没有宿主、账号、网络请求或合成语音。 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale } from '../../../src/client/text.js'
import { SHARE_STYLES } from '../../../src/client/share/styles.js'
import { STYLES } from '../../../src/client/lecture/styles.js'
import { useClock } from '../../../src/client/lecture/clock.js'
import { setBoardPrefs, useBoardPrefs } from '../../../src/client/lecture/prefs.js'
import { LecturePlayer } from '../../../src/client/lecture/player.js'
import { Board } from '../../../src/client/lecture/views/board.js'
import { Icon } from '../../../src/client/ui/icons.js'
import { Line } from '../../../src/client/ui/words.js'
import { TutorFace } from '../../../src/client/ui/tutor.js'
import { verdictText } from '../../../src/model/lecture/guess.js'

import * as standard from './cases.js'
import { engineering } from './engineering/index.js'

declare const __ENGINEERING__: boolean
const course=typeof __ENGINEERING__!=='undefined' && __ENGINEERING__?engineering():null
const {topics,lesson,subject}=course??standard

const options = new URLSearchParams(location.search)
const zh = options.get('lang') !== 'en'
setLocale(zh ? 'zh' : 'en')
document.documentElement.lang = zh ? 'zh-Hans' : 'en'
const theme = options.get('theme')
document.body.toggleAttribute('data-ds-dark-theme', theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches))
const names = Object.keys(topics)
const current = () => names.find(k=>k===location.hash.slice(1)) ?? names[0]!
const local = (chinese: string, english: string) => zh ? chinese : english

const style = `
html, body, #root { height:100%; }
.dt2-samples { background:var(--dt2-raised); color:var(--dt2-text); }
.dt2-samples button { font:inherit; }
.dt2-samples-bar,.dt2-samples-bottom { display:flex;align-items:center;gap:16px;padding:10px clamp(14px,3vw,34px);background:var(--dt2-raised);font:500 15px/1.5 var(--dsw-font-family,system-ui,sans-serif) }
.dt2-samples-bar { border-bottom:1px solid var(--dt2-line); }
.dt2-samples-bar strong { display:flex;align-items:center;gap:9px;margin-right:auto;white-space:nowrap; }
.dt2-samples-bar nav { display:flex; gap:6px; }
.dt2-samples-bar .dt2-btn, .dt2-samples-bottom .dt2-btn { color:var(--dt2-accent-ink);gap:5px; }
.dt2-samples-bottom { min-height:60px; border-top:1px solid var(--dt2-line); }
.dt2-samples-bottom .dt2-btn { flex:none; padding-inline:9px; }
.dt2-samples-bottom p { flex:1; margin:0; font-size:15px; text-wrap:pretty; }
.dt2-samples .dt2-wb-sheet { padding-bottom:32px; }
.dt2-samples .dt2-wb-group { margin-bottom:0; }
.dt2-samples-tag { color:var(--dt2-muted); font-size:13px; text-wrap:pretty; }
.dt2-samples:has(.dt2-lab[data-lesson=try]) .dt2-lab-trying {display:block}
.dt2-samples:has(.dt2-lab[data-lesson=try]) .dt2-lab-trying + p {display:none}
@media(max-width:640px){
 .dt2-samples-bar,.dt2-samples-bottom { gap:7px; padding:8px 12px; font-size:14px; }
 .dt2-samples-bar strong span,.dt2-samples-bar .dt2-btn span {display:none}
 .dt2-samples-bar strong { margin:0; }
 .dt2-samples-bar nav { margin:auto; gap:0; }
 .dt2-samples-bar a { padding:7px 12px; }
 .dt2-samples-bottom p { font-size:14px; }
 .dt2-samples-bottom { min-height:58px; }
 .dt2-samples-bottom .dt2-btn { padding-inline:4px; }
}
/* 允许实验名先收窄，给中英切换、明暗和重播留位置。 */
.dt2-samples-bar select { min-width:0; background:var(--dt2-raised); border:0; font-family:inherit;font-weight:600;line-height:1.3; font-size:16px; color:var(--dt2-text); margin-inline:auto; padding:8px; max-width:min(57vw,460px); text-overflow:ellipsis }
.dt2-samples-bar .dt2-shift { min-width:34px; padding-inline:5px; font:500 14px/1.2 system-ui; }
.dt2-samples-bar span { font-size:15px; }
.dt2-samples-bar strong { margin-right:0 }
.dt2-samples:has(.dt2-lab[data-lesson=try]) .dt2-bound { display:none; }
.dt2-samples-bar .dt2-problem { flex:none;white-space:nowrap;color:var(--dt2-accent-ink); }
.dt2-samples-bar dialog { width:min(460px,calc(100vw - 36px));padding:22px 24px;border:1px solid var(--dt2-line);border-radius:16px;color:var(--dt2-text);background:var(--dt2-raised);font-weight:400;box-sizing:border-box; }
.dt2-samples-bar dialog::backdrop { background:rgba(12,24,53,.32); }
.dt2-samples-bar dialog p { margin:14px 0;line-height:1.8;font-size:16px }
.dt2-samples-bar dialog form { display:flex;justify-content:flex-end; }
.dt2-samples-bar dialog small { font-size:14px;color:var(--dt2-muted); }
.dt2-samples-bar select { min-width:0; }
@media(max-width:640px) {
  .dt2-samples-bar select { max-width:calc(100vw - 170px); padding-inline:0; font-size:15px }
  .dt2-samples-bar .dt2-btn {padding-inline:4px;min-width:28px;}
}
`

function Lesson({name,reset}: {name:string; reset:()=>void}) {
  const segment = useMemo(() => lesson(name,zh),[name])
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const player = useMemo(() => new LecturePlayer({ verdict:(a,g)=>verdictText(a,g,zh?'zh':'en') }),[])
  const view = useSyncExternalStore(player.subscribe,player.getView)
  const { trying } = useBoardPrefs()
  useEffect(()=>{
    player.setInstant(reduce)
    player.setPace('step')
    const first=segment.steps[0]?.do
    player.load([segment],first?.type==='write'?{segmentId:segment.id,step:0}:undefined)
    player.setOffer(trying !== 'listen')
    player.play()
    return ()=>player.dispose()
  },[player,segment,reduce])
  useEffect(()=> player.setOffer(trying!=='listen'),[player,trying])
  useClock(player,view.phase==='playing')
  const waiting = view.phase==='guessing', playing = view.phase==='playing'
  const finished = view.phase==='part-end' || view.phase==='done'
  const next = () => { if(finished) reset(); else if(playing) player.skip(); else player.play() }
  const compared = player.guessAt(view.active) && player.elapsedOf(view.active)>=player.durationOf(view.active)
  // 减少动态时画面直接停在本步终点，随图保留整步讲解。等预测时只显示问题。
  const spoken = reduce && !waiting ? segment.steps[view.active]?.say : view.caption
  const caption = compared ? segment.steps[view.active]?.say || segment.title : spoken || segment.title
  const supply=course?.questions.get(name)?.missing && view.active===1
  return <>
    <div className="dt2-wb-stage"><Board plain player={player} view={view} onReply={async()=>{}} /></div>
    <div className="dt2-samples-bottom" data-review-phase={view.phase} data-index={view.active}>
      {waiting ? <span className="dt2-samples-tag">{local('先标一下，也可以直接听。拖动和方向键都能用。','Mark a prediction by dragging or using the arrow keys, or listen directly.')}</span> : <>
        {playing && <button className="dt2-btn dt2-btn-quiet dt2-bound" type="button" aria-label={local('暂停','Pause')} data-play=""
          onClick={()=>player.pause()}><Icon name="pause"/></button>}
        <p className="dt2-lab-trying">{local('改的是这次实验。点「回到板书」恢复原题。','Your changes stay here. Restore the lesson to return to the original example.')}</p>
        <p><Line text={caption}/></p>
        <button type="button" className="dt2-btn dt2-btn-quiet dt2-bound" data-next="" onClick={next}>
          {finished ? local('再看一遍','Replay') : supply ? local('补上条件','Add data') : playing ? local('下一步','Next') : local('继续','Continue')}<Icon name={finished?'refresh':'forward'} size={17}/>
        </button>
      </>}
    </div>
  </>
}

function App(){
  const [name,select] = useState(current)
  const [take,again] = useState(0)
  const problem=course?.question(name,zh)
  const dialog=useRef<HTMLDialogElement>(null)
  const option=(k:string)=><option key={k} value={k}>{local(...topics[k]!)}</option>
  const reset=()=>{setBoardPrefs({trying:'ask'});again(x=>x+1)}
  useEffect(()=>{
    const choose = () => {select(current());reset()}
    window.addEventListener('hashchange',choose)
    return ()=>window.removeEventListener('hashchange',choose)
  },[])
  const change=(key:string,value:string)=>{const url=new URL(location.href);url.searchParams.set(key,value);location.href=url.href}
  return <main className="dt2-wb-root dt2-samples">
    <style>{SHARE_STYLES+STYLES+style}</style>
    <header className="dt2-samples-bar">
      <strong><TutorFace size={34}/><span>{local(...subject)}</span></strong>
      <select aria-label={local('选择实验','Choose a demonstration')} value={name} onChange={e=>{location.hash=e.target.value}}>
        {course?course.groups.map(g=><optgroup key={g.title[1]} label={local(...g.title)}>{g.keys.map(option)}</optgroup>):names.map(option)}
      </select>
      {problem&&<>
        <button type="button" className="dt2-btn dt2-btn-quiet dt2-problem" aria-haspopup="dialog"
          onClick={()=>dialog.current?.showModal()}>{local('原题','Task')}</button>
        <dialog ref={dialog} key={name} aria-label={local('原题','Problem')}>
          <small>{local(...topics[name]!)}</small>
          <p><Line text={problem}/></p>
          <form method="dialog"><button className="dt2-btn dt2-btn-quiet">{local('回到课堂','Back to lesson')}</button></form>
        </dialog>
      </>}
      <button type="button" className="dt2-btn dt2-btn-quiet dt2-shift" onClick={()=>change('lang',zh?'en':'zh')}>{zh?'EN':'中文'}</button>
      <button type="button" className="dt2-btn dt2-btn-quiet dt2-shift" aria-label={local('切换明暗','Theme')} onClick={()=>change('theme',document.body.hasAttribute('data-ds-dark-theme')?'light':'dark')}>◐</button>
      <button className="dt2-btn dt2-btn-quiet" type="button" aria-label={local('从头看','Restart')} onClick={reset}><Icon name="refresh" size={17}/></button>
    </header>
    <Lesson key={name+take} name={name} reset={reset}/>
  </main>
}
createRoot(document.getElementById('root')!).render(<App />)
