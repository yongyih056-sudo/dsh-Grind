import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { defineConfig } from 'vitest/config'

const ROOT = import.meta.dirname
const TESTS = join(ROOT, 'tests')

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return testFiles(path)
    return /\.test\.(?:tsx?|mjs)$/.test(entry.name) ? [relative(ROOT, path).split(sep).join('/')] : []
  })
}

// 61 个界面测试在文件头写 `@vitest-environment jsdom`，其余测试跑在 Node 里。
// 按文件头分成两个 project，既能单独跑，也不会让 Node 测试多加载一份 jsdom。
const all = testFiles(TESTS)
// The directive may follow a short docblock (tests/lecture/circle.test.tsx does).
const jsdom = all.filter((file) => readFileSync(join(ROOT, file), 'utf8').split(/\r?\n/, 10).join('\n').includes('@vitest-environment jsdom'))
const node = all.filter((file) => !jsdom.includes(file))

const timeouts = { testTimeout: 20_000, hookTimeout: 20_000 }

export default defineConfig({
  test: {
    ...timeouts,
    projects: [
      { test: { name: 'node', environment: 'node', include: node, ...timeouts } },
      { test: { name: 'jsdom', environment: 'jsdom', include: jsdom, ...timeouts } },
    ],
  },
})
