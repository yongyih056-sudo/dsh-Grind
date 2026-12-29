/**
 * 双击即可用的物理实验册。运行 node tools/lessons/physics/build.mjs <输出目录>。
 * 与课堂共享 Experiment 和模型，离线页不含会话、模型请求或外部资源。
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const out = process.argv[2]
const engineering = process.argv.includes('--engineering')
const lab = engineering || process.argv.includes('--lab')
const review = lab || process.argv.includes('--samples')
if (!out) throw new Error('请指定输出目录')
const root = resolve(import.meta.dirname, '../../..')
const require = createRequire(join(root, 'package.json'))
const { build } = await import(createRequire(require.resolve('tsdown')).resolve('rolldown'))
const art = join(root, 'src/client/lecture/art')
const skins = Object.fromEntries(readdirSync(art, {recursive:true}).filter(n => n.endsWith('.webp')).map(n => [
  n.slice(0, -5), 'data:image/webp;base64,' + readFileSync(join(art, n)).toString('base64'),
]))
const { output } = await build({
  input: join(import.meta.dirname, lab ? '../labs/review.tsx' : review ? 'review.tsx' : 'gallery.tsx'), platform: 'browser', cwd: root, write: false, logLevel: 'warn',
  moduleTypes: { '.webp': 'dataurl', '.woff2': 'dataurl', '.svg': 'dataurl' },
  transform: { define: { 'process.env.NODE_ENV': '"production"', __ENGINEERING__: JSON.stringify(engineering), __LESSON_ART__: JSON.stringify(skins) } },
  output: { format: 'iife', minify: true, codeSplitting: false },
})
const reactDom = createRequire(require.resolve('react-dom'))
const notices = [
  ...['NOTICE', 'LICENSE', 'licenses/CC-BY-NC-SA-4.0.txt', 'src/client/lecture/fonts/LICENSE'].map((path) => join(root, path)),
  join(require.resolve('react/package.json'), '../LICENSE'), join(require.resolve('react-dom/package.json'), '../LICENSE'),
  join(reactDom.resolve('scheduler/package.json'), '../LICENSE'),
  join(require.resolve('katex/package.json'), '../LICENSE'),
].map((path) => readFileSync(path, 'utf8')).join('\n\n').replace(/\*\//g, '* /')
const code = `/*! \n${notices}\n*/\n${output[0].code}`.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
const html = `<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:;font-src data:">
<title>DSH-Grind · ${engineering ? '理工科课堂' : lab ? '学科白板' : review ? '先猜再讲' : '物理实验'}</title></head>
<body style="margin:0"><div id="root"></div><script>${review ? `(()=>{const localStorage={getItem:()=>null,setItem:()=>{}};${code}\n})();` : code}</script></body></html>`
mkdirSync(out, { recursive: true })
writeFileSync(join(out, engineering ? '理工科课堂.html' : lab ? '试玩.html' : review ? 'Grind-三个物理样板.html' : 'Grind-物理实验室.html'), html)
