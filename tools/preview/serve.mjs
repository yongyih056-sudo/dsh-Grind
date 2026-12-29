/**
 * 界面预览：不启动宿主、不用模型，直接在浏览器里看真实组件配假数据的样子。改代码后自动刷新。
 *   DSH_THEME=<宿主仓库>/packages/client/ui-theme/src/styles node tools/preview/serve.mjs
 * 想看贴照片的场景（`?s=teach-photo`）用真照片，再加 PICTURES=<DSH 数据目录>/diagnostic-tutor/pictures。
 * 想看一整节写好的课（`?s=teach-file&lesson=文件名`），再加 LESSONS=<放课的文件夹>，文件是 { topic, parts: [whiteboard_teach 的参数…] }。
 * 想看铺了壁纸的样子（`wall=文件名` 或颜色名），再加 WALLS=<放图片的文件夹>；`glass` 是选了液态玻璃，`glass=0` 是选了实底，不写就是没选过。
 * 打开 http://127.0.0.1:5199/?s=home ，`s` 是场景（见 `main.tsx` 的 SCENES），`theme=dark` 看深色，`lang=en` 看英文。
 */
import { readdirSync, readFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '../..')
const store = join(root, 'node_modules/.pnpm')
const vite = readdirSync(store).find((name) => name.startsWith('vite@'))
if (!vite) throw new Error('先装好依赖')
const { createServer } = await import(pathToFileURL(join(store, vite, 'node_modules/vite/dist/node/index.js')).href)

const themeDir = process.env.DSH_THEME
const hostTheme = {
  name: 'host-theme',
  resolveId: (id) => (id === 'virtual:host-theme' ? '\0host-theme' : null),
  load(id) {
    if (id !== '\0host-theme') return null
    const css = themeDir ? ['base.css', 'design-platform.css', 'corner-shape.css'].map((file) => readFileSync(join(themeDir, file), 'utf8')).join('\n') : ''
    return `export default ${JSON.stringify(css)}`
  },
}
// 给了 PICTURES（DSH 数据目录下的 diagnostic-tutor/pictures），贴照片的场景就用里面的真照片
const pictures = {
  name: 'pictures',
  configureServer: ({ middlewares }) => { middlewares.use('/pictures', (req, res, next) => { try { res.setHeader('content-type', 'application/json').end(readFileSync(join(process.env.PICTURES ?? '', req.url.replace(/[^\w.-]/g, '')))) } catch { next() } }) },
}
const walls = {
  name: 'walls',
  configureServer: ({ middlewares }) => { middlewares.use('/walls', (req, res, next) => { try { res.end(readFileSync(join(process.env.WALLS ?? '', req.url.replace(/[^\w.-]/g, '')))) } catch { next() } }) },
}
const lessons = {
  name: 'lessons',
  configureServer: ({ middlewares }) => { middlewares.use('/lessons', (req, res, next) => { try { res.setHeader('content-type', 'application/json').end(readFileSync(join(process.env.LESSONS ?? '', req.url.replace(/[^\w.-]/g, '')))) } catch { next() } }) },
}
const server = await createServer({
  root: import.meta.dirname, configFile: false, plugins: [hostTheme, pictures, walls, lessons], cacheDir: join(root, 'node_modules/.vite-preview'),
  esbuild: { jsx: 'automatic' }, server: { host: '127.0.0.1', port: Number(process.env.PORT || 5199), strictPort: true, fs: { allow: [root, realpathSync(join(root, 'node_modules'))] } },
})
await server.listen()
server.printUrls()
