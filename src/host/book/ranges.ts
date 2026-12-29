/** 只在读书的进程里打开文件。禁用 pdf.js 的预取，按它要的偏移读交叉引用表、字体和页。 */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs'
import { PDFDataRangeTransport } from 'pdfjs-dist/legacy/build/pdf.mjs'

// 短讲义通常会读遍所有页，稍宽的块能少跑几次往返；大文件点读仍取 64 KiB。
const blockFor = (length: number): number => length <= 8 * 1024 ** 2 ? 128 * 1024 : 64 * 1024
// 文件损坏时 pdf.js 可能尝试线性扫描整本。单批不能为此把 5 GiB 都读回来。
const BUDGET = 96 * 1024 * 1024

export class Ranges extends PDFDataRangeTransport {
  #fd: number | undefined
  readonly block: number
  #received = 0
  constructor(path: string) {
    const fd = openSync(path, 'r')
    try {
      const length = fstatSync(fd).size
      const first = new Uint8Array(Math.min(blockFor(length), length))
      if (readSync(fd, first, 0, first.length, 0) !== first.length) throw new Error('incomplete read')
      super(length, first)
      this.block = blockFor(length)
      this.#received = first.length
    } catch (error) { closeSync(fd); throw error }
    this.#fd = fd
  }

  override requestDataRange(begin: number, end: number): void {
    const size = end - begin
    if (this.#fd === undefined || begin < 0 || end > this.length || size <= 0 || this.#received + size > BUDGET) throw new Error('range unavailable')
    const data = new Uint8Array(size)
    let at = 0
    while (at < size) {
      const read = readSync(this.#fd, data, at, size - at, begin + at)
      if (!read) throw new Error('incomplete read')
      at += read
    }
    this.#received += size
    this.onDataRange(begin, data)
  }

  override abort(): void {
    if (this.#fd !== undefined) closeSync(this.#fd)
    this.#fd = undefined
  }
}
