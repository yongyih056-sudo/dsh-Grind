import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const ROOT = resolve(import.meta.dirname, '..')
const SCRIPT = resolve(ROOT, 'tools/ci/check-release.mjs')

const FILES: Record<string, string> = {
  'package.json': JSON.stringify({
    version: '1.2.3',
    packageManager: 'pnpm@9.9.9',
    engines: { node: '^22.19.0 || >=24.0.0', dsh: '>=0.3.0-rc.2 <0.5.0' },
  }),
  'README.md': '版本-1.2.3-e8862a\n下载 `dsh-grind-1.2.3.tgz`。\n',
  'README.en.md': 'version-1.2.3-e8862a\nDownload `dsh-grind-1.2.3.tgz`.\n',
  'docs/development.md': '现在是 `1.2.3`。\nNode `^22.19.0 || >=24.0.0`，DSH `>=0.3.0-rc.2`。\n',
  'CHANGELOG.md': '# Changelog\n\n## [1.2.3] — 2026-12-28\n\n- 一条。\n',
  '.github/workflows/ci.yml': '      - uses: pnpm/action-setup@v1\n        with:\n          version: 9.9.9\n',
  '.github/workflows/release.yml': '      - uses: pnpm/action-setup@v1\n        with:\n          version: 9.9.9\n',
}

const dirs: string[] = []
function fixture(overrides: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-release-'))
  dirs.push(dir)
  for (const [path, text] of Object.entries({ ...FILES, ...overrides })) {
    const file = join(dir, path)
    mkdirSync(resolve(file, '..'), { recursive: true })
    writeFileSync(file, text, 'utf8')
  }
  return dir
}

function check(root: string) {
  return spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' })
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('release metadata', () => {
  it('accepts the repository as it stands', () => {
    const result = check(ROOT)
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('release metadata is consistent')
  })

  it('accepts a consistent fixture', () => {
    const result = check(fixture())
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  })

  it('rejects a stale README badge', () => {
    const result = check(fixture({ 'README.md': '版本-1.2.2-e8862a\n下载 `dsh-grind-1.2.3.tgz`。\n' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('README.md badge does not say 1.2.3')
  })

  it('rejects a stale tarball name', () => {
    const result = check(fixture({ 'README.en.md': 'version-1.2.3-e8862a\nDownload `dsh-grind-1.2.2.tgz`.\n' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('README.en.md does not name dsh-grind-1.2.3.tgz')
  })

  it('rejects a changelog whose top entry is not the current version', () => {
    const result = check(fixture({ 'CHANGELOG.md': '# Changelog\n\n## [1.2.2] — 2026-12-27\n\n- 旧。\n' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('CHANGELOG.md top entry is 1.2.2, expected 1.2.3')
  })

  it('rejects a changelog entry without a date', () => {
    const result = check(fixture({ 'CHANGELOG.md': '# Changelog\n\n## [1.2.3]\n\n- 一条。\n' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('has no date')
  })

  it('rejects a CI pnpm pin that differs from packageManager', () => {
    const result = check(fixture({ '.github/workflows/ci.yml': '          version: 9.9.8\n' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('ci.yml pnpm version does not match packageManager 9.9.9')
  })

  it('rejects a release workflow pnpm pin that differs from packageManager', () => {
    const result = check(fixture({ '.github/workflows/release.yml': '          version: 9.9.8\n' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('release.yml pnpm version does not match packageManager 9.9.9')
  })

  it('rejects docs that do not state the supported Node range', () => {
    const result = check(fixture({ 'docs/development.md': '现在是 `1.2.3`。\nDSH `>=0.3.0-rc.2`。\n' }))
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('does not state the Node range')
  })
})
