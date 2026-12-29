import { useState } from 'react'
import { Drag, blue, muted, paper } from './paper.js'

export const navy='var(--lab-print)'
export function Stock({uid}:{uid:string}){
  return <defs>
    <linearGradient id={uid+'face'} x1="0" y1="0" x2=".16" y2="1">
      <stop stopColor="var(--lab-sky)" stopOpacity=".62"/>
      <stop offset=".48" stopColor="var(--lab-sky)" stopOpacity=".24"/>
      <stop offset="1" stopColor={blue} stopOpacity=".14"/>
    </linearGradient>
    <pattern id={uid+'cut'} width="8" height="8" patternUnits="userSpaceOnUse">
      <path d="M-1 1L1 -1M0 8L8 0M7 9L9 7" stroke={navy} opacity=".46" strokeWidth="1.2"/>
    </pattern>
  </defs>
}

export function Face({uid,x,y,w,h}:{uid:string;x:number;y:number;w:number;h:number}){
  return <g>
    <rect x={x} y={y} width={w} height={h} fill={paper}/>
    <rect x={x} y={y} width={w} height={h} fill={`url(#${uid}face)`} stroke={navy} strokeWidth={1.7}/>
    <path d={`M${x+1.5} ${y+h-2}h${w-3}`} stroke={navy} opacity=".14" strokeWidth={2}/>
  </g>
}

export function Bore({x,y,r,tone=navy}:{x:number;y:number;r:number;tone?:string}){
  return <g>
    <circle cx={x} cy={y} r={r} fill={paper} strokeWidth={2} stroke={tone}/>
    <path d={`M${x-r+1} ${y}a${r-1} ${r-1} 0 0 1 ${2*r-2} 0`} fill="none" stroke={tone} opacity=".22" strokeWidth={2}/>
    <path d={`M${x-r-3} ${y}h${2*r+6}M${x} ${y-r-3}v${2*r+6}`} fill="none" stroke={tone} strokeWidth={1.2}/>
  </g>
}

/** Dimension between witness lines. Small distances keep the exact endpoints. */
export function Span({x,y,len,tone=muted,vertical=false}:{x:number;y:number;len:number;tone?:string;vertical?:boolean}){
  const a=Math.min(7,len*.32)
  return <g transform={`translate(${x} ${y}) rotate(${vertical?90:0})`} fill={tone}>
    <path d={`M0 -5V5M0 0H${len}M${len} -5V5`} stroke={tone} strokeWidth={1.4}/>
    {a>1&&<path d={`M0 0l${a} -3v6zM${len} 0l${-a} -3v6z`}/>}
  </g>
}

export function Grip({x,y,tone=blue,vertical=false}:{x:number;y:number;tone?:string;vertical?:boolean}){
  return <g transform={`translate(${x} ${y}) rotate(${vertical?90:0})`}>
    <circle r={17} fill={paper} stroke={tone} strokeWidth={2}/>
    <path d="M-10 0H10M-5 -5L-10 0L-5 5M5 -5L10 0L5 5" fill="none" stroke={tone} strokeWidth={2}/>
  </g>
}

/** The whole edge is touchable. Keep the focus ring on the handle, off the dimensions. */
export function EdgeControl({x,y,reach,vertical=false,centered=false,trying,control,label,read}:{
  x:number;y:number;reach:number;vertical?:boolean;centered?:boolean;trying:boolean;control:string;label:string;read:(v:number)=>number
}){
  const [focused,focus]=useState(false)
  const offset=centered?0:19, hit=centered?0:9
  const tx=x+(vertical?0:offset),ty=y+(vertical?offset:0)
  return <g>
    {(trying||focused)&&<>
      {!centered&&<path d={`M${x} ${y}L${tx} ${ty}`} stroke={blue} strokeWidth={1.5}/>}
      <Grip x={tx} y={ty} vertical={vertical}/>
      {focused&&<circle cx={tx} cy={ty} r={21} stroke={blue} strokeWidth={1.8} strokeDasharray="3 4" fill="none"/>}
    </>}
    <g opacity="0" onFocus={()=>focus(true)} onBlur={()=>focus(false)}
      transform={`translate(${x} ${y}) scale(${vertical?reach/29:1} ${vertical?1:reach/29})`}>
      <Drag control={control} at="end" fixed cx={vertical?0:hit} cy={vertical?hit:0} r={29} label={label}
        value={(px,py)=>read((vertical?y+py:x+px)-hit)}/>
    </g>
  </g>
}
