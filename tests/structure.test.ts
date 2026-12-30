/**
 * 结构守护测试（ARCHITECTURE 第 1 节与第 7 节落地原则）：
 *   1. 卡住每个文件的行数上限。
 *   2. `src/model/` 不许 import `host/`、`client/` 或 `@deepseek-ai/*`。
 *   3. `src/client/` 不许 import `host/`，从 `model/`（不带 zod 的纯函数文件除外，见 `CLIENT_MODEL_FILES`）和 `@deepseek-ai/*` 只能 `import type`。
 *   4. 插件入口禁止 `export default`。
 *   5. 样式表只用 `.dt2-` 前缀，不出现 `!important`。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, posix } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')

const FILE_LINE_CAPS: Record<string, number> = {
  'model/schema.ts': 300,
  'model/text.ts': 30,
  'model/derive.ts': 350,
  'model/blueprint.ts': 300,
  'model/board.ts': 250,
  'host/index.ts': 150,
  'host/store.ts': 300,
  'host/capture.ts': 120,
  'host/trust-fence.ts': 50,
  'host/http.ts': 300,
  'host/http-blueprint.ts': 150,
  'host/tutor/protocol.ts': 250,
  'host/tutor/prompt.ts': 150,
  'host/tutor/tools.ts': 450,
  'host/tutor/blueprint-tool.ts': 150,
  'client/index.tsx': 200,
  'client/host-types.ts': 220,
  'client/request.ts': 80,
  'client/goal-store.ts': 200,
  'client/data.ts': 120,
  'client/data-blueprint.ts': 120,
  'client/layout/index.tsx': 200,
  'client/views/intake.tsx': 200,
  'client/views/board.tsx': 250,
  'client/views/rich-text.tsx': 80,
  'client/views/toolviews.tsx': 250,
  'client/views/outline.tsx': 400,
  'client/views/outline-table.tsx': 250,
  'client/views/outline-ops.ts': 150,
  'client/book/tray.ts': 450,
  'client/text.ts': 700,
  'client/styles.ts': 600,
}

const DEFAULT_CAP = 400

/** 浏览器端可以直接用的纯函数文件。它们自己不带 zod，也不从别的文件间接带进来。 */
const CLIENT_MODEL_FILES = ['lecture/bits', 'lecture/seen', 'rules', 'book/types', 'book/formats', 'book/find', 'book/exam', 'book/pick', 'book/paper', 'book/article', 'text', 'done', 'kept', 'graph', 'lecture/types', 'lecture/timing', 'lecture/said', 'lecture/stretch', 'lecture/labels', 'lecture/aloud', 'lecture/cases', 'lecture/numbers', 'lecture/typed', 'lecture/loose', 'lecture/units', 'lecture/readings', 'lecture/symbols', 'lecture/ink', 'lecture/layout', 'lecture/things', 'lecture/scene', 'lecture/expr', 'lecture/plane', 'lecture/guess', 'lecture/pauses', 'lecture/retell', 'lecture/cut', 'lecture/live', 'lecture/molecule', 'lecture/circuit', 'lecture/ray', 'lecture/instant', 'lecture/task', 'lecture/talk', 'lecture/sheet', 'course/types', 'course/units', 'lecture/physics/choose', 'lecture/physics/controls', 'lecture/physics/angles', 'lecture/physics/prediction', 'lecture/physics/moments', 'lecture/physics/registry', 'lecture/physics/study', 'lecture/physics/guide', 'lecture/physics/fluids', 'lecture/physics/mechanics', 'lecture/physics/waves', 'lecture/physics/extra', ...readdirSync(join(SRC, 'model/lecture/labs')).filter(f=>f.endsWith('.ts')).map(f=>'lecture/labs/'+f.slice(0,-3))]

CLIENT_MODEL_FILES.push('circuit/plan', 'circuit/solve', 'circuit/lesson', 'circuit/steps')
CLIENT_MODEL_FILES.push('lecture/order', 'lecture/pending', 'options', 'sums/read', 'sums/check', 'lecture/ask', 'lecture/worked', 'course/level', 'course/slips', 'course/shared', 'lecture/jots-limits', 'course/gauge', 'course/sprint', 'lecture/solid')

function listSourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...listSourceFiles(full))
    else if (full.endsWith('.ts') || full.endsWith('.tsx')) out.push(full)
  }
  return out.sort()
}

interface ParsedImport {
  readonly isTypeOnly: boolean
  readonly specifier: string
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/[^\r\n]*/gm, '$1')
}

function parseImports(source: string): ParsedImport[] {
  const cleaned = stripComments(source)
  const results: ParsedImport[] = []
  const sideEffectRe = /^\s*import\s+(type\s+)?['"]([^'"]+)['"]/gm
  for (const match of cleaned.matchAll(sideEffectRe)) {
    results.push({ isTypeOnly: Boolean(match[1]), specifier: match[2]! })
  }
  const fromRe =
    /^\s*(?:import|export)\s+(type\s+)?(?:\*|\{[^}]*\}|[A-Za-z_$][\w$]*(?:\s*,\s*(?:\*\s+as\s+[A-Za-z_$][\w$]*|\{[^}]*\}))?)\s*(?:as\s+[A-Za-z_$][\w$]*\s+)?from\s+['"]([^'"]+)['"]/gm
  for (const match of cleaned.matchAll(fromRe)) {
    results.push({ isTypeOnly: Boolean(match[1]), specifier: match[2]! })
  }
  return results
}

describe('architecture structure guard', () => {
  const files = listSourceFiles(SRC)

  it('keeps every source file within its line cap', () => {
    for (const file of files) {
      const rel = relative(SRC, file).replace(/\\/g, '/')
      const lines = readFileSync(file, 'utf8').split(/\r?\n/).length
      const cap = FILE_LINE_CAPS[rel] ?? DEFAULT_CAP
      expect(lines, `${rel} (${lines} lines) exceeds cap ${cap}`).toBeLessThanOrEqual(cap)
    }
  })

  it('keeps src/model/ free of host, client, React, and @deepseek-ai imports', () => {
    for (const file of files) {
      const rel = relative(SRC, file).replace(/\\/g, '/')
      if (!rel.startsWith('model/')) continue
      const imports = parseImports(readFileSync(file, 'utf8'))
      for (const imp of imports) {
        // 子目录之间可以互相用，但不能走出 model/
        const allowed = imp.specifier === 'zod' || resolve(dirname(file), imp.specifier).startsWith(join(SRC, 'model'))
        expect(allowed, `${rel} must not import "${imp.specifier}"`).toBe(true)
      }
    }
  })

  it('keeps host out of src/client/ and allows runtime model imports only from zod-free model files', () => {
    for (const file of files) {
      const rel = relative(SRC, file).replace(/\\/g, '/')
      if (!rel.startsWith('client/')) continue
      const imports = parseImports(readFileSync(file, 'utf8'))
      for (const imp of imports) {
        expect(imp.specifier, `${rel} must not import host`).not.toMatch(/(?:^|\/)host(?:\/|$)/)
        if (imp.specifier.startsWith('@deepseek-ai/')) {
          expect(imp.isTypeOnly, `${rel} must use import type for "${imp.specifier}"`).toBe(true)
        }
        if (imp.specifier.includes('/model/') && !CLIENT_MODEL_FILES.some((name) => imp.specifier.endsWith(`/model/${name}.js`))) {
          expect(imp.isTypeOnly, `${rel} must use import type for "${imp.specifier}" so zod stays out of client.js`).toBe(true)
        }
      }
    }
  })

  it('keeps the model files used by the client free of zod, directly or through other files', () => {
    for (const name of CLIENT_MODEL_FILES) {
      const folder = name.slice(0, name.lastIndexOf('/') + 1)
      for (const imp of parseImports(readFileSync(join(SRC, 'model', `${name}.ts`), 'utf8'))) {
        if (imp.isTypeOnly) continue
        const target = posix.normalize(folder + imp.specifier.replace(/^\.\//, '').replace(/\.js$/, ''))
        expect(CLIENT_MODEL_FILES, `model/${name}.ts must not load "${imp.specifier}" at runtime`).toContain(target)
      }
    }
  })

  it('forbids dynamic import() anywhere in src/', () => {
    for (const file of files) {
      const rel = relative(SRC, file).replace(/\\/g, '/')
      const code = stripComments(readFileSync(file, 'utf8'))
      expect(code, `${rel} must not use dynamic import()`).not.toMatch(/(?<!\.)\bimport\s*\(/) // `ObjC.import(...)` 是 osascript 里的方法，不是这个
    }
  })

  it('forbids export default in plugin entry points', () => {
    for (const entry of ['host/index.ts', 'client/index.tsx']) {
      const content = readFileSync(join(SRC, entry), 'utf8')
      expect(content, `${entry} must use named exports only`).not.toMatch(/\bexport\s+default\b/)
    }
  })

  it('keeps styles scoped to .dt2- without !important', () => {
    const sheets = files.filter((file) => file.endsWith('styles.ts'))
    expect(sheets.map((file) => relative(SRC, file).replace(/\\/g, '/'))).toEqual(['client/course/gauge-styles.ts', 'client/course/styles.ts', 'client/layout/chat-styles.ts', 'client/layout/styles.ts', 'client/lecture/styles.ts', 'client/share/styles.ts', 'client/study/styles.ts', 'client/styles.ts', 'client/ui/glass-styles.ts', 'client/ui/styles.ts'])
    for (const file of sheets) {
      const content = readFileSync(file, 'utf8')
      expect(content).not.toContain('!important')
      const css = content.slice(content.indexOf('`\n'))
      for (const [, name] of css.matchAll(/(?<![\w)])\.([a-z][\w-]*)/gi)) {
        expect(name, `${relative(SRC, file)}: .${name}`).toMatch(/^dt2-/)
      }
    }
  })

  it('defines each class in one style sheet only', () => {
    // 几份样式会装在同一页上。两处各写一个 .dt2-node，一处的 :hover 就会盖掉另一处的定位
    const owners = new Map<string, Set<string>>()
    for (const file of files.filter((one) => one.endsWith('styles.ts'))) {
      const css = stripComments(readFileSync(file, 'utf8'))
      for (const [, selectors] of css.matchAll(/([^{}`]+)\{/g)) {
        for (const selector of selectors!.replace(/\([^()]*\)/g, '').split(',')) {
          const name = /^\s*(?:button)?\.(dt2-[\w-]+)(?::(?!:)[\w-]+|\[[^\]]*\])*\s*$/.exec(selector)?.[1]
          if (name) owners.set(name, (owners.get(name) ?? new Set()).add(relative(SRC, file)))
        }
      }
    }
    expect(owners.size).toBeGreaterThan(200)
    expect([...owners].filter(([, sheets]) => sheets.size > 1).map(([name, sheets]) => `${name}: ${[...sheets].join(', ')}`)).toEqual([])
  })

  it('keeps zod out of the built client bundle (lib/client.js)', () => {
    const clientBundle = join(ROOT, 'lib', 'client.js')
    if (!existsSync(clientBundle)) {
      // Skipped only when vitest is invoked directly without `pretest` / `pnpm build`.
      return
    }
    const code = stripComments(readFileSync(clientBundle, 'utf8'))
    expect(code).not.toMatch(/\bZodError\b/)
    expect(code).not.toMatch(/\bzod\b/i)
    // 存成文件那一页自己的样式会改整页的底色，不能混进 DSH 里
    expect(code).not.toContain('dt2-shared-foot')
  })
})
