/**
 * tsdown build — client half only.
 *
 * The host half is not bundled: `tsc` already emits plain node ESM with
 * relative imports, which is how published DSH plugins ship.
 *
 * The client bundle replicates the official client-bundle preset's contract:
 *   - platform modules (`react`, `react-dom`, `@deepseek-ai/cordis`) stay
 *     external and are resolved at runtime from DSH's shared module table;
 *     everything else is inlined;
 *   - the output is ONE classic script registering itself through
 *     `window.__ModuleLoader__.load({ id, factory })`, and `id` MUST equal
 *     `package.json#name` — the loader assembles by package name;
 *   - it must stay a single file (the module table serves only
 *     `/plugins/<id>/client.js`), so the client source may contain no dynamic
 *     import.
 *
 * Styles never go through the bundler: `src/client/styles.ts` exports one CSS
 * string whose selectors all carry the plugin prefix, and each plugin root
 * renders it inside its own tree (no global stylesheet is injected).
 *
 * The host half has one bundled file as well: `lib/book-reader.js`, the process
 * that reads a PDF. pdf.js (Apache-2.0) is inlined there with its character
 * maps and its license next to it, so installing the plugin does not pull in the 40 MB package.
 *
 * Pictures (`src/client/ui/art/*.webp`) and board fonts (`src/client/lecture/fonts/*.woff2`) are inlined as `data:` URLs for the same
 * single-file reason.
 *
 * Note the external list uses `@deepseek-ai/cordis`, which is what the module
 * table actually exposes. Two published plugins list the bare `cordis` name
 * instead, which silently does nothing.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'tsdown'

// 分享网页可以脱离安装包单独分发。保留插画出处及内嵌字体、播放器的许可。
const sharedCredits = [
  'DSH-Grind artwork adapted from 上善无形 (溟月) and ZipZipPipe by the DSH-Grind project.',
  'https://www.bilibili.com/opus/1231977657712771073 https://space.bilibili.com/4168597',
  'CC BY-NC-SA 4.0 https://creativecommons.org/licenses/by-nc-sa/4.0/',
  'KaTeX and KaTeX_Main fonts', readFileSync('src/client/lecture/fonts/LICENSE', 'utf8'),
  'React, React DOM and Scheduler', readFileSync('node_modules/react/LICENSE', 'utf8'),
].join('\n')

/** Seed words of the web module table (`apps/web`'s PLATFORM_MODULES). */
const CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
]

/** 存成文件的课只带讲课时用得到的三张小头像、五张反应和方框里的小图。封面由界面挑好那一张一起放进去，别的画不带，文件才不会太大。 */
const onlyFaces = {
  name: 'only-faces',
  load: (id: string) => (/\/ui\/art\/(?!(?:tutor-(?:calm|talk|think)|(?:react|thing)-\w+)\.webp)[\w-]+\.webp$/.test(id.replaceAll('\\', '/')) ? { code: "export default ''", moduleType: 'js' as const } : null),
}

/**
 * 界面的插画（封面、小图、头像）不内嵌进 client.js：模块值换成宿主路由上的地址，
 * 浏览器用到哪张才取哪张（路由见 `src/host/art.ts`，文件拷到 `lib/art/`）。
 * 分享文件是离线单文件，仍走 `onlyFaces` + data URL，不经过这里。
 */
const artUrls = {
  name: 'art-urls',
  load: (id: string) => {
    const match = /\/ui\/art\/([\w-]+)\.webp$/.exec(id.replaceAll('\\', '/'))
    return match ? { code: `export default '/diagnostic-tutor/art/${match[1]}.webp'`, moduleType: 'js' as const } : null
  },
}

/**
 * pdf.js 一加载就去找 `@napi-rs/canvas`，那是一块编译好的画图程序。我们只取字和现成的图，用不着。
 * 可是别的插件要是装了它（依赖 pdfjs-dist 4 的都会带上），就会被一起加载进来；以前在线程里读，读完就关，
 * 在 Windows 上会让整个 DSH 跟着崩掉。所以打包时去掉，不去找。
 */
const noCanvas = {
  name: 'no-native-canvas',
  transform(code: string, id: string): string | undefined {
    if (!/pdfjs-dist[\\/]legacy[\\/]build[\\/]pdf\.mjs$/.test(id)) return undefined
    const call = 'require("@napi-rs/canvas")'
    if (!code.includes(call)) throw new Error('pdf.js 换了写法：看看它怎么加载 @napi-rs/canvas，再改这里')
    return code.replaceAll(call, 'undefined')
  },
}

export default defineConfig([
  {
    entry: { client: 'src/client/index.tsx' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    dts: false,
    sourcemap: true,
    minify: true,
    clean: false,
    define: { __GRIND_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
    loader: { '.webp': 'dataurl', '.woff2': 'dataurl' },
    plugins: [artUrls],
    copy: [{ from: 'src/client/ui/art/*.webp', to: 'lib/art' }, { from: 'src/host/lecture/bridge/*.py', to: 'lib/host/lecture' }],
    // `deps.neverBundle` is the current spelling of the old `external` option.
    deps: { neverBundle: CLIENT_EXTERNALS, alwaysBundle: ['katex'] },
    outputOptions: {
      entryFileNames: 'client.js',
      banner: "window.__ModuleLoader__.load({ id: '@yongyih056/dsh-grind', factory: (require) => {",
      footer: 'return module.exports; } });',
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
  // 存成文件的课用的播放器：不依赖 DSH，连 React 也带在里面，由 `host/lecture/share.ts` 放进网页里。
  {
    entry: { share: 'src/client/share/index.tsx' },
    outDir: 'lib',
    format: 'iife',
    platform: 'browser',
    dts: false,
    sourcemap: false,
    minify: true,
    clean: false,
    define: { 'process.env.NODE_ENV': '"production"' },
    loader: { '.webp': 'dataurl', '.woff2': 'dataurl' },
    deps: { alwaysBundle: [/./] },
    plugins: [onlyFaces],
    copy: [
      ...readdirSync('src/client/lecture/art', { withFileTypes: true }).filter(d => d.isDirectory()).map(d => ({
        from: `src/client/lecture/art/${d.name}/*.webp`, to: `lib/lab-art/${d.name}`,
      })),
      { from: 'src/client/lecture/fonts/LICENSE', to: 'lib', rename: 'katex.LICENSE' },
      { from: 'node_modules/react/LICENSE', to: 'lib', rename: 'react.LICENSE' },
      { from: 'src/host/web/guide-LICENSE', to: 'lib', rename: 'csdiy.LICENSE' },
    ],
    outputOptions: { entryFileNames: 'share.js', banner: '/*!\n' + sharedCredits.replaceAll('*/', '* /') + '\n*/' },
  },
  // 读 PDF 的进程，由 `host/book/read.ts` 打开。取文字，也拿扫描页上的图；`wasm` 里是解黑白扫描件和 JPEG 2000 用的。
  {
    entry: { 'book-reader': 'src/host/book/reader.ts' },
    plugins: [noCanvas],
    outDir: 'lib',
    format: 'esm',
    platform: 'node',
    dts: false,
    sourcemap: false,
    minify: true,
    clean: false,
    deps: { alwaysBundle: [/./] },
    // 压缩会丢掉原来的授权说明，而 Apache-2.0 要求带着：开头写一行，全文放在旁边
    copy: [{ from: 'node_modules/pdfjs-dist/cmaps', to: 'lib' }, { from: 'node_modules/pdfjs-dist/LICENSE', to: 'lib', rename: 'book-reader.LICENSE' },
      ...['jbig2.wasm', 'openjpeg.wasm', 'LICENSE_JBIG2', 'LICENSE_PDFJS_JBIG2', 'LICENSE_OPENJPEG', 'LICENSE_PDFJS_OPENJPEG'].map((name) => ({ from: `node_modules/pdfjs-dist/wasm/${name}`, to: 'lib/wasm' }))],
    outputOptions: { entryFileNames: 'book-reader.js', banner: '/*! Contains PDF.js, Copyright Mozilla Foundation, Apache License 2.0. See book-reader.LICENSE. */' },
  },
])
