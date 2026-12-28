/** OOXML 解压炸弹：只看 ZIP 中央目录，不解压。 */
import { describe, expect, it } from 'vitest'

import { ZIP_LIMITS, zipBomb, zipStats } from '../../src/host/book/zip.js'

function zip(entries: readonly { name: string; compressed: number; uncompressed: number }[]): Buffer {
  const central = entries.map((entry) => {
    const name = Buffer.from(entry.name)
    const header = Buffer.alloc(46 + name.length)
    header.writeUInt32LE(0x02014b50, 0)
    header.writeUInt32LE(entry.compressed, 20)
    header.writeUInt32LE(entry.uncompressed, 24)
    header.writeUInt16LE(name.length, 28)
    name.copy(header, 46)
    return header
  })
  const directory = Buffer.concat(central)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(directory.length, 12)
  eocd.writeUInt32LE(4, 16)
  return Buffer.concat([Buffer.from('504b0304', 'hex'), directory, eocd])
}

describe('OOXML zip guard', () => {
  it('reads entry count and sizes from the central directory', () => {
    expect(zipStats(zip([{ name: 'word/document.xml', compressed: 100, uncompressed: 1000 }, { name: 'word/styles.xml', compressed: 50, uncompressed: 200 }]))).toEqual({ entries: 2, compressed: 150, uncompressed: 1200 })
  })

  it('rejects too many entries, too much output, too high a ratio and oversized entries', () => {
    expect(zipBomb(zip([{ name: 'a', compressed: 100, uncompressed: 1000 }]))).toBe(false)
    expect(zipBomb(zip(Array.from({ length: ZIP_LIMITS.entries + 1 }, (_, i) => ({ name: `f${i}`, compressed: 1, uncompressed: 1 }))))).toBe(true)
    expect(zipBomb(zip([{ name: 'a', compressed: 100, uncompressed: ZIP_LIMITS.uncompressed + 1 }]))).toBe(true)
    expect(zipBomb(zip([{ name: 'a', compressed: 10, uncompressed: 1001 }]))).toBe(true)
    expect(zipBomb(zip([{ name: 'a', compressed: 1000, uncompressed: ZIP_LIMITS.entry + 1 }]))).toBe(true)
  })

  it('leaves malformed archives to the converter but rejects ZIP64 sentinels', () => {
    expect(zipBomb(Buffer.from('not a zip'))).toBe(false)
    expect(zipBomb(zip([{ name: 'a', compressed: 1, uncompressed: 1 }]).subarray(0, 10))).toBe(false)
    const zip64 = zip([{ name: 'a', compressed: 1, uncompressed: 1 }])
    zip64.writeUInt16LE(0xffff, zip64.length - 22 + 10)
    expect(zipBomb(zip64)).toBe(true)
  })
})
