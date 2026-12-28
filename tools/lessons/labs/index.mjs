/** 只生成静态 import。为几个学科共用同一版构建时，重新列一次磁盘上已有的学科即可。 */
import { readdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
const root=resolve(import.meta.dirname,'../../..')
const base=resolve(root,'src/model/lecture/labs')
const ui=resolve(root,'src/client/lecture/labs')
const labs=readdirSync(base).filter(k=>/^[a-z][a-z0-9]*\.ts$/.test(k)&&k!=='definitions.ts'&&k!=='catalog.ts').map(k=>k.slice(0,-3)).sort()
for(const k of labs) if(!existsSync(resolve(ui,k+'.tsx'))) throw Error(k+' has no drawing')
const kind='// node tools/lessons/labs/index.mjs\n'
const check=process.argv.includes('--check')
const outputs=[]
function catalog(path,header,signature,what){
  const imports=labs.map(s=>`import { ${what} as ${s} } from './${s}.js'\n`).join('')
  outputs.push([resolve(path,'catalog.ts'),kind+header+imports+signature+' = {'+labs.map(s=>` ...${s},`).join('')+' }\n'])
}
catalog(base,"import type { Collection } from './definitions.js'\n","export const subjects: Collection",'models')
catalog(ui,"import type { ComponentType } from 'react'\nimport type { SceneProps } from '../../../model/lecture/physics/types.js'\n",
  "export const scenes: Record<string,ComponentType<SceneProps>>",'views')

const demos=labs.length?labs:['physics']
const sources=demos.map(n=>`import * as ${n} from './${n}.js'\n`).join('')
const subject=demos.length===1?demos[0]+'.subject':"['学科白板','DSH-Grind']"
outputs.push([resolve(import.meta.dirname,'subjects.ts'),kind+sources+
  "import type { Pair,Example } from './cases.js'\nexport const subject: Pair = "+subject+
  "\nexport const examples: Record<string, Example> = {"+demos.map(n=>` ...${n}.examples,`).join('')+" }\n"])

let stale=false
for(const [file,content] of outputs){
  if(check){
    const old=existsSync(file)?readFileSync(file,'utf8'):''
    if(old!==content){ console.error('out of date: '+file); stale=true }
  } else writeFileSync(file,content)
}
if(stale) process.exit(1)
