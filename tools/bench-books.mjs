/** 先 pnpm build，再依次 node tools/bench-books.mjs 1、50、300、1024，每次独立进程。 */
import assert from 'node:assert/strict'
import { createReadStream } from 'node:fs'
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { BOOK_PREFIX, createBookHandler } from '../lib/host/book/http.js'
import { Books } from '../lib/host/book/shelf.js'
import { readPdf } from '../lib/host/book/read.js'
import { makeBook } from './e2e/lib/large-book.mjs'

const mib = Number(process.argv[2])
assert.ok([1, 50, 300, 1024].includes(mib), '一次一种大小，单位 MiB')
const size = mib * 1024 ** 2
const pages = mib === 1 ? 14 : 512
const root = await mkdtemp(join(tmpdir(), 'grind-size-'))
try {
  const path = join(root, 'exercise.pdf')
  const shelf = join(root, 'books')
  const expected = await makeBook(path, size, pages)
  let sample
  const office = {
    ready: () => false, draws: () => true,
    async draw(pdf, _, wanted) {
      assert.deepEqual(wanted, [1])
      sample = await pdf()
      return new Map([[1, Buffer.from('mock')]])
    },
  }
  const books = new Books(office, shelf)
  // 走插件真实的上传路由，用文件流代表已经通过 DSH 鉴权的请求，不对外开端口。
  const handle = createBookHandler({ books, used: () => false })
  const upload = Object.assign(createReadStream(path, { highWaterMark: 256 * 1024 }), {
    method: 'POST', headers: { 'content-length': String(size) }, url: BOOK_PREFIX + '/add?name=exercise.pdf',
  })
  let response
  const res = { setHeader() {}, end: (text) => { response = JSON.parse(text) } }
  const start = performance.now()
  const elapsed = () => Math.round(performance.now() - start)
  await handle(upload, res, {})
  assert.equal(res.statusCode, 200, JSON.stringify(response?.error))
  const { book } = response
  const previewMs = elapsed()
  assert.equal(book.id, expected)
  assert.equal((await stat(books.fileOf(book.id))).size, size)
  assert.equal(book.pages, pages)
  assert.equal(book.chapters.length, 2)
  assert.equal(book.chapters[1].to, pages)
  assert.equal(book.chapters[1].from, pages / 2 + 1)
  assert.equal(book.index?.done ?? pages, mib === 1 ? pages : 6)
  if (book.index) await books.progress(book.id, 'paused')
  await books.draw(book.id, [1])
  sample = undefined
  const jumpStart = elapsed()
  const reopened = new Books(office, shelf)
  assert.equal((await reopened.get(book.id)).index?.state, book.index ? 'paused' : undefined)
  const verify = (page) => assert.ok(JSON.stringify(page.lines).includes('Practice ' + pages + '.'))
  verify(await reopened.page(book.id, pages))
  const jumpMs = elapsed() - jumpStart
  if (book.index) {
    // 暂停后点最后一页，中间的暂不碰。
    assert.deepEqual((await readdir(join(shelf, book.id))).filter((name) => name.startsWith('text-')), ['text-' + pages + '.json'])
    assert.ok(await reopened.picture(book.id, pages))
    assert.ok(sample && sample.length < size)
    const read = await readPdf(sample)
    assert.equal(read.pages.length, 1)
    verify(read.pages[0])
    await reopened.progress(book.id, 'reading')
    for (;;) {
      const { index } = await reopened.get(book.id)
      if (index.state !== 'reading') {
        assert.equal(index.state, 'ready', JSON.stringify(index))
        assert.equal(index.done, pages)
        break
      }
      await sleep(50)
    }
    assert.equal((await readdir(join(shelf, book.id))).filter((name) => name.startsWith('text-')).length, pages - book.index.preview)
  }
  console.log(JSON.stringify({ mib, pages, previewMs, jumpMs, sampleBytes: sample?.length, allMs: elapsed(), peakMiB: +(process.resourceUsage().maxRSS / 1024).toFixed(1) }))
} finally {
  await rm(root, { recursive: true, force: true, maxRetries: 5 })
  assert.equal(await stat(root).catch((error) => error.code), 'ENOENT')
}
