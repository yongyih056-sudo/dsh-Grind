/**
 * 离线播放器仍是一份经典脚本。构建时按静态注册表找出各实验的代码区间。
 * 导出时只做切片。课程不能提供代码、偏移量、文件名或模块路径。
 * 用绑定后的符号追踪依赖，不猜测压缩后的变量名，也不在源字符串里搜括号。
 */
import ts from 'typescript'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { MODELS } from '../../../lib/model/lecture/physics/registry.js'
import { subjects } from '../../../lib/model/lecture/labs/catalog.js'

const path = resolve(import.meta.dirname, '../../../lib/share.js')
const program = ts.createProgram([path], {noLib:true, noResolve:true, types:[], allowJs:true, target:ts.ScriptTarget.Latest})
const checker = program.getTypeChecker()
const file = program.getSourceFile(path)
const script = readFileSync(path, 'utf8')
const marker = '\n/*grind:labs:1='
if (file.text !== script || script.includes(marker)) throw Error('Run on a fresh share.js')
const names = Object.keys({...MODELS,...subjects}), known = new Set(names)
const children = n => { const a=[]; ts.forEachChild(n, c=>{ a.push(c) }); return a }
let body = file
while (!ts.isBlock(body)) {
  const group = children(body).filter(c=>c.kind!==ts.SyntaxKind.EndOfFileToken)
  if (group.length !== 1) throw Error('Expected a single IIFE in share.js')
  body = group[0]
}

// 只认播放器顶层的静态注册表。诸如电场返回的 {field, force} 不是注册表。
const declarations = new Map(), globals = new Set(), tables = new Set()
const symbol = n => checker.getSymbolAtLocation(n)
for (const s of body.statements) {
  const decls = ts.isVariableStatement(s) ? s.declarationList.declarations : [s]
  for (const d of decls) {
    if ((!ts.isVariableDeclaration(d) && !ts.isFunctionDeclaration(d)) || !d.name || !ts.isIdentifier(d.name)) continue
    declarations.set(symbol(d.name),d)
    globals.add(d)
  }
}
const guards = new Map(), models = new Set(), drawings = new Set()
function register(node, key, value, replace) {
  guards.set(node, [key,replace])
  // 实验可以先写成一个常量再登记（{gpio: output}）。顺着名字看它是不是一份实验，不然就是画面。
  const from = ts.isIdentifier(value) ? declarations.get(symbol(value))?.initializer : value
  const text = from && !ts.isArrowFunction(from) ? from.getText(file) : ''
  if (text.includes('cue:') || text.includes('controls:')) models.add(key)
  else if (ts.isIdentifier(value)) drawings.add(key)
}
for (const d of globals) {
  const obj = d.initializer
  if (!obj || !ts.isObjectLiteralExpression(obj)) continue
  const rows = obj.properties.filter(p=>!ts.isSpreadAssignment(p))
  if (!rows.length || !rows.every(p=>ts.isPropertyAssignment(p) && known.has(p.name.text))) continue
  tables.add(symbol(d.name))
  for (const row of rows) register(row,row.name.text,row.initializer,'...{}')
}

// 旧课还有 models.x = lab(...)、views.x = X 和按物理模型名分派的 switch。
function scan(n) {
  // 短表可能被内联到顶层的 for (… of Object.entries({…})) 中，例如物理图的比例说明。
  if (ts.isForOfStatement(n) && n.parent===body && ts.isCallExpression(n.expression)) {
    const obj=n.expression.arguments[0]
    if (obj && ts.isObjectLiteralExpression(obj) && obj.properties.every(p=>known.has(p.name?.text))) {
      for (const p of obj.properties) guards.set(p,[p.name.text,'...{}'])
    }
  }
  if (ts.isBinaryExpression(n) && n.operatorToken.kind===ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(n.left) && known.has(n.left.name.text) && tables.has(symbol(n.left.expression))) {
    register(n,n.left.name.text,n.right,'0')
  }
  if (ts.isSwitchStatement(n)) {
    const cases = n.caseBlock.clauses.filter(ts.isCaseClause)
    if (cases.length && cases.every(c=>known.has(c.expression.text) && c.statements.length)) {
      for (const c of cases) {
        const key=c.expression.text
        guards.set(c,[key,''])
        if (ts.isPropertyAccessExpression(n.expression) && n.expression.name.text==='name') drawings.add(key)
      }
    }
  }
  ts.forEachChild(n,scan)
}
scan(body)
for (const [kind,found] of [['model',models],['scene',drawings]]) {
  const missing = names.filter(name=>!found.has(name))
  if (missing.length) throw Error('share.js: missing '+kind+' boundaries for '+missing.join(', '))
}

// 顶层函数和常量由哪些入口引用？公共代码优先保留，两个实验共用的只要其一在场就保留。
const base = Symbol('base'), edges = new Map(), containsTable = new Set()
function walk(n,owner) {
  if (globals.has(n)) owner=n
  if (guards.has(n)) {
    if (globals.has(owner)) containsTable.add(owner)
    owner=guards.get(n)[0]
  }
  if (ts.isIdentifier(n)) {
    const p=n.parent
    const ref=ts.isShorthandPropertyAssignment(p) ? checker.getShorthandAssignmentValueSymbol(p) : symbol(n)
    const target=declarations.get(ref)
    if (target && target!==owner && n!==target.name) {
      if (!edges.has(owner)) edges.set(owner,new Set())
      edges.get(owner).add(target)
    }
  }
  ts.forEachChild(n,c=>walk(c,owner))
}
walk(body,base)
function reachable(root) {
  const seen=new Set([root])
  for (const key of seen) for (const child of edges.get(key)??[]) seen.add(child)
  return seen
}
const shared=reachable(base), uses=new Map()
for (const name of names) {
  for (const d of reachable(name)) {
    if (d===name || shared.has(d) || containsTable.has(d)) continue
    if (!uses.has(d)) uses.set(d,[])
    uses.get(d).push(name)
  }
}
const cuts = []
function cut(node,keys,replacement) {
  cuts.push([node.getStart(file),node.end,replacement,keys])
}
for (const [node,[key,replace]] of guards) cut(node,[key],replace)
for (const [d,keys] of uses) {
  if (ts.isFunctionDeclaration(d)) cut(d,keys,';')
  else if (d.initializer) cut(d.initializer,keys,'0')
}
cuts.sort((a,b)=>a[0]-b[0])
let last=0
for (const [from,to] of cuts) {
  if (from<last || from>=to) throw Error('Overlapping share slices at '+from)
  last=to
}
const hash=createHash('sha256').update(script).digest('hex')
writeFileSync(path,script+marker+JSON.stringify({hash,cuts})+'*/\n')
console.log('Offline lesson: '+names.length+' experiments, '+cuts.length+' regions')
