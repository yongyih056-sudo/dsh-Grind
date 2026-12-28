/** 插画：每个学科有自己的封面，文件都用上了，总大小没有失控，该写的作者写了。 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { studyText } from '../src/client/study/text.js'
import { Cover, paletteOf, subjectOf } from '../src/client/ui/cover.js'
import { TutorFace, TutorReaction } from '../src/client/ui/tutor.js'
import type { Reaction } from '../src/client/ui/tutor.js'

const ART = resolve(import.meta.dirname, '../src/client/ui/art')
const files = readdirSync(ART).filter((name) => name.endsWith('.webp'))
describe('covers', () => {
  const topics = { biology: '光合作用', hardware: 'CPU 是怎么从内存里取数据的', network: 'HTTP 缓存', math: '导数的直觉', code: 'Python 列表', economy: '供给和需求', history: '罗马共和国', chemistry: '化学键', physics: '为什么天空是蓝的', language: '英语写作', other: '怎么做决定' }

  it('gives every subject its own picture and falls back to the general one', () => {
    for (const [name, title] of Object.entries(topics)) expect(subjectOf(title), title).toBe(name)
    expect(subjectOf('')).toBe('other')
  })

  it('stays decorative: hidden from screen readers, palette follows the picture', () => {
    const html = renderToStaticMarkup(<Cover title="Python 列表" />)
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('alt=""')
    expect(html).toContain(`dt2-art-${paletteOf('Python 列表')}`)
  })
})

describe('tutor face', () => {
  const images = (mood: 'calm' | 'talk' | 'think'): string[] => [...renderToStaticMarkup(<TutorFace mood={mood} />).matchAll(/([\w-]+)\.webp/g)].map((match) => match[1]!)

  it('shows one picture at rest and opens the mouth over it while talking', () => {
    expect(images('calm')).toEqual(['tutor-calm'])
    expect(images('think')).toEqual(['tutor-think'])
    expect(images('talk')).toEqual(['tutor-calm', 'tutor-talk'])
  })
})

describe('tutor reactions', () => {
  it('gives each moment its own picture and leaves the words to the text next to it', () => {
    for (const [kind, file] of Object.entries({ think: 'think', aha: 'aha', right: 'right', miss: 'miss', bye: 'bye' })) {
      const html = renderToStaticMarkup(<TutorReaction kind={kind as Reaction} />)
      expect(html).toContain(`react-${file}.webp`)
      expect(html).toContain('alt=""')
    }
  })
})

describe('art files', () => {
  it('are all used and stay small enough to ship', () => {
    const code = ['cover.tsx', 'tutor.tsx', 'things.tsx', '../study/about.tsx'].map((name) => readFileSync(join(ART, '..', name), 'utf8')).join('')
    const covers = new Set(['ai', 'art', 'astronomy', 'biology', 'business', 'chemistry', 'code', 'economy', 'engineering', 'geography', 'hardware', 'history', 'language', 'law', 'life', 'math', 'medicine', 'music', 'network', 'other', 'philosophy', 'physics', 'psychology', 'sport', 'stats'])
    const coverSource = readFileSync(join(ART, '..', 'cover.tsx'), 'utf8')
    for (const name of files) {
      const base = name.replace(/\.webp$/, '')
      if (covers.has(base)) expect(coverSource, name).toContain(`'${base}'`)
      else expect(code, name).toContain(`/art/${name}'`)
    }
    expect(files.reduce((sum, name) => sum + statSync(join(ART, name)).size, 0)).toBeLessThan(2_600_000)
  })

  it('credit both original authors and the licence, in the app and next to the files', () => {
    for (const text of [studyText('zh').artCredit, studyText('en').artCredit, readFileSync(join(ART, 'README.md'), 'utf8')]) {
      for (const word of ['上善无形', 'ZipZipPipe', 'CC BY-NC-SA 4.0']) expect(text).toContain(word)
    }
  })
})
