/** 架构约束：model 保持纯数据/规则，host 不依赖 client，client 不依赖 host；生成的实验目录两边一致。 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(import.meta.dirname, '../src')

function files(dir: string, ext: RegExp): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...files(path, ext))
    else if (ext.test(entry.name)) out.push(path)
  }
  return out
}

const importsOf = (file: string): string[] => [...readFileSync(file, 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1]!)

describe('architecture boundaries', () => {
  it('src/model stays pure: no host/client, Node, DSH runtime or React imports', () => {
    const bad: string[] = []
    for (const file of files(join(SRC, 'model'), /\.ts$/)) {
      for (const spec of importsOf(file)) {
        if (/^(node:|@deepseek-ai\/|react$|react\/)/.test(spec) || /(^|\/)(host|client)\//.test(spec)) bad.push(`${relative(SRC, file)} -> ${spec}`)
      }
    }
    expect(bad).toEqual([])
  })

  it('host does not import client and client does not import host', () => {
    const bad: string[] = []
    for (const file of files(join(SRC, 'host'), /\.ts$/)) {
      for (const spec of importsOf(file)) if (/(^|\/)client\//.test(spec)) bad.push(`${relative(SRC, file)} -> ${spec}`)
    }
    for (const file of files(join(SRC, 'client'), /\.tsx?$/)) {
      for (const spec of importsOf(file)) if (/(^|\/)host\//.test(spec)) bad.push(`${relative(SRC, file)} -> ${spec}`)
    }
    expect(bad).toEqual([])
  })

  it('generated model and client lab catalogs list the same subjects', () => {
    const keys = (file: string): string[] => [...readFileSync(file, 'utf8').matchAll(/^\s*\.\.\.(\w+),$/gm)].map((match) => match[1]!).sort()
    expect(keys(join(SRC, 'model/lecture/labs/catalog.ts'))).toEqual(keys(join(SRC, 'client/lecture/labs/catalog.ts')))
  })
})
