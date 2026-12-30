/** Markdown 和 txt：标题当目录，代码、公式照原文，图片只留一句。 */
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { crc32, deflateRawSync } from 'node:zlib'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { textBook } from '../../src/host/book/notes.js'
import { plainOffice } from '../../src/host/book/plain-office.js'
import { Books, MAX_BYTES, typeOf } from '../../src/host/book/shelf.js'
import { bareName, isPaged, officeOf } from '../../src/model/book/formats.js'
import { pageText } from '../../src/model/book/find.js'
import { pageName } from '../../src/model/book/types.js'
import { fakeOffice, readsAs } from './shelf.js'

let own: string
beforeEach(async () => { own = await mkdtemp(join(tmpdir(), 'dtnotes-')) })
afterEach(() => rm(own, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))

const VUE = `---
title: 不要的
---
# Vue 核心基础

开头这一段。

## 1. 响应式 \`ref\`

用 **ref** 包一个值，见[官网](https://vuejs.org)。

\`\`\`python
# 这是注释，不是标题
def f():
    return __init__
\`\`\`

![依赖图](./img/a.png)

### 1.1 为什么要 .value

$$E = mc^2$$

## 2. 计算属性 ##

<!-- ## 藏起来的 -->
| 写法 | 什么时候算 |
|---|---|
| computed | 用到才算 |

[image1]: <data:image/png;base64,AAAA>
`
const make = (text: string | Buffer, name = 'a.md') => textBook(Buffer.from(text as string), 'b0123456789', name)

it('只有一个大标题的，小标题才是章；代码里的 # 不算，缩进和公式不动', () => {
  const { book, pages } = make(VUE, '01-Vue 核心基础.md')
  expect(book).toMatchObject({ kind: 'text', name: '01-Vue 核心基础.md', pages: 3, blank: [] })
  expect(book.chapters.map(({ title, level, from, to }) => [title, level, from, to])).toEqual([['Vue 核心基础', 1, 1, 1], ['1. 响应式 ref', 1, 2, 2], ['2. 计算属性', 1, 3, 3]])
  const all = pages.map(pageText).join('\n')
  expect(all).toContain('# 这是注释，不是标题\ndef f():\n    return __init__')
  expect(all).toContain('$$E = mc^2$$')
  expect(all).toContain('[图片：依赖图]')
  expect(all).toContain('| computed | 用到才算 |')
  expect(all).not.toMatch(/不要的|藏起来|base64/)
})
it('长的一章按小节分段，小节也进目录；大标题底下没有字的并到后面', () => {
  const long = '这一段讲得很细，一句一句地说清楚。'.repeat(60)
  const { book } = make(`# 上篇\n## 甲\n${long}\n## 乙\n${long}\n# 下篇\n${long}`)
  expect(book.chapters.map(({ title, level }) => [title, level])).toEqual([['上篇', 1], ['甲', 2], ['乙', 2], ['下篇', 1]])
  expect(make('标题\n===\n\n字\n\n小的\n---\n字\n\n再一个\n---\n字').book.chapters.map(({ title }) => title)).toEqual(['标题', '小的', '再一个'])
})
it('公式里的小于号、星号、下划线不当成记号；贴图也留一句', () => {
  const { book, pages } = make('## 当 $a<b$ 且 $c>d$ 时 <b>重</b>\n$x__y$ 和 $p**q$，$a <b> c$ ![[示意.png]]\n## `a<b>` 与 **粗**\n字')
  expect(book.chapters.map(({ title }) => title)).toEqual(['当 $a<b$ 且 $c>d$ 时 重', 'a<b> 与 粗'])
  expect(pageText(pages[0]!)).toContain('$x__y$ 和 $p**q$，$a <b> c$ [图片：示意.png]')
})
it('没有标题的拿头几个字当目录；txt 认「第几章」；GBK 也读得出', () => {
  const plain = make(Array.from({ length: 6 }, (_, i) => `第${i}段开头，${'字'.repeat(900)}`).join('\n\n')).book
  expect(plain.chapters).toHaveLength(plain.pages)
  expect(plain.chapters[0]!.title).toMatch(/^第0段开头，字+…$/)
  expect(make('第一章 温度\n第二章 热\n\n第一章 温度\n冷热的程度。\n第二章 热\n怎么跑。', 'a.txt').book.chapters.map(({ title }) => title)).toEqual(['第一章 温度', '第二章 热'])
  const gbk = Buffer.from([0xb5, 0xda, 0xd2, 0xbb, 0xd5, 0xc2, 0x20, 0xce, 0xc2, 0xb6, 0xc8, 0x0a, 0xc0, 0xe4, 0xc8, 0xc8])
  expect(textBook(gbk, 'b0123456789', 'a.txt').pages.map(pageText)).toEqual(['第一章 温度\n冷热'])
})
it('放上书架：重复放还是同一份，不叫 Office，也没有图；空的、不是字的说清楚', async () => {
  const office = fakeOffice()
  const dir = join(own, 'books')
  const books = new Books(office.office, dir, readsAs())
  const book = await books.receive((async function* () { yield Buffer.from(VUE) })(), '笔记.md', Buffer.byteLength(VUE))
  expect(await books.add(Buffer.from(VUE), '别的名字.md')).toEqual(book)
  await books.draw(book.id, [1])
  expect(await books.picture(book.id, 1)).toBeUndefined()
  expect((await books.article(book.id))?.found.parts).toEqual([])
  expect([office.converted, office.drawn, await readdir(dir), (await readdir(join(dir, book.id))).sort()]).toEqual([[], [], [book.id], ['book.json', 'text.json']])
  expect(pageName(book, 2, 3)).toBe('第 2–3 段')
  await expect(books.add(Buffer.from('\n \n---\n'), 'a.md')).rejects.toMatchObject({ code: 'empty' })
  await expect(books.add(Buffer.from([65, 0, 66]), 'a.txt')).rejects.toMatchObject({ code: 'type' })
  await expect(books.check(MAX_BYTES.text + 1, MAX_BYTES.pdf, 'a.md')).rejects.toMatchObject({ code: 'heavy' })
})
it('放映版、带宏的 PPT 和 OpenDocument 都认；讲 PDF 的笔记还是笔记', () => {
  const [zip, old] = ['504b0304', 'd0cf11e0'].map((head) => Buffer.from(head, 'hex')) as [Buffer, Buffer]
  expect(['a.ppsx', 'a.PPTM', 'a.odp', 'a.docm', 'a.odt', 'a.pps'].map((name) => typeOf(name.endsWith('pps') ? old : zip, name))).toEqual(['pptx', 'pptx', 'odp', 'docx', 'odt', 'ppt'])
  expect([typeOf(old, 'a.ppsx'), typeOf(zip, 'a.md'), typeOf(Buffer.from('文件开头写着 %PDF-1.7'), 'a.md'), typeOf(Buffer.from('%PDF-1.7'), 'a.md')]).toEqual([null, null, 'text', 'pdf'])
  expect([officeOf('a.key'), isPaged('a.md'), bareName('3.5 节'), bareName('课件.ppsx'), bareName('笔记.md')]).toEqual([undefined, false, '3.5 节', '课件', '笔记'])
})

/** 一个只有两份文件的压缩包。 */
function zipOf(files: Readonly<Record<string, string>>): Buffer {
  const [body, list]: [Buffer[], Buffer[]] = [[], []]
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const [title, packed] = [Buffer.from(name), deflateRawSync(Buffer.from(text))]
    const same = Buffer.alloc(26)
    same.writeUInt16LE(20, 0); same.writeUInt16LE(8, 4); same.writeUInt32LE(crc32(Buffer.from(text)), 10); same.writeUInt32LE(packed.length, 14); same.writeUInt32LE(Buffer.byteLength(text), 18); same.writeUInt16LE(title.length, 22)
    const extra = Buffer.alloc(14); extra.writeUInt32LE(at, 10)
    list.push(Buffer.from('504b01021400', 'hex'), same, extra, title)
    const one = Buffer.concat([Buffer.from('504b0304', 'hex'), same, title, packed])
    body.push(one); at += one.length
  }
  const all = Buffer.concat(list)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(2, 8); end.writeUInt16LE(2, 10); end.writeUInt32LE(all.length, 12); end.writeUInt32LE(at, 16)
  return Buffer.concat([...body, all, end])
}
it('放映版和带宏的送去转换前改成普通的，别的文件不动；普通的、坏的原样还', () => {
  const odd = zipOf({ '[Content_Types].xml': '<Override ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideshow.main+xml"/>', 'ppt/a.xml': '<a/>' })
  const made = Buffer.from(plainOffice(odd))
  expect(made.includes('presentationml.presentation.main+xml')).toBe(true)
  // 旧的那份不留着；后面的文件挪了位置，目录里也改了
  const files = (zip: Buffer) => zip.toString('latin1').split('PK\x03\x04').length - 1
  expect([files(odd), files(made)]).toEqual([2, 2])
  const second = made.indexOf(Buffer.from('504b0102', 'hex'), made.indexOf(Buffer.from('504b0102', 'hex')) + 4)
  expect(made.toString('utf8', made.readUInt32LE(second + 42) + 30, made.readUInt32LE(second + 42) + 39)).toBe('ppt/a.xml')
  expect(plainOffice(made)).toBe(made)
  for (const same of [zipOf({ '[Content_Types].xml': '<a/>', b: 'c' }), Buffer.from('504b0304', 'hex'), odd.subarray(0, 60)]) expect(plainOffice(same)).toBe(same)
})
