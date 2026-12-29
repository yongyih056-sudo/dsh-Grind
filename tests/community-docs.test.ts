import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '..')

describe('public docs and forms', () => {
  it('keeps links, issue forms and CI policy valid', () => {
    const result = spawnSync(process.execPath, [resolve(ROOT, 'tools/ci/check-community.mjs')], { cwd: ROOT, encoding: 'utf8' })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('Public docs, issue forms and CI policy passed.')
  })
})
