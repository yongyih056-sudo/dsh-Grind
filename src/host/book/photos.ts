/** 照片导入：请求体边收边写到临时文件，再一张一张处理，不把整组照片同时放进内存。 */
import { createHash } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, open, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'

import type { Book, BookKind, BookPage } from '../../model/book/types.js'
import type { Eyes } from './eyes.js'
import { jpegSize, photosToPdfFile } from './photo-pdf.js'
import { photoType } from './scan.js'
import { BookError, MAX_BYTES } from './upload.js'

export interface PhotoOwn { readonly book: Book; readonly pages: readonly BookPage[] }
/** 请求体长度和 `sizes` 对不上：这是输入问题，不是文件坏了。 */
export class PhotoSizeError extends Error {}
export interface PhotoDeps {
  readonly dir: string
  readonly eyes: Eyes
  readonly once: (id: string, work: () => Promise<Book>) => Promise<Book>
  readonly get: (id: string) => Promise<Book | undefined>
  readonly beforeIds: (ids: readonly string[]) => Promise<PhotoOwn | undefined>
  readonly keep: (id: string, pdf: Uint8Array | string, given: string, kind: BookKind, before?: PhotoOwn) => Promise<Book>
}

/** 从已经落盘的几张照片建一份。编号按内容算，和 `addPhotos` 一致。 */
export async function addPhotosFromFiles(files: readonly string[], name: string, deps: PhotoDeps): Promise<Book> {
  const hash = createHash('sha256')
  const prefixes: string[] = []
  const types: (string | null)[] = []
  for (const file of files) {
    const bytes = await readFile(file)
    hash.update(bytes)
    prefixes.push(`b${hash.copy().digest('hex').slice(0, 10)}`)
    types.push(photoType(bytes))
  }
  const id = prefixes.at(-1)!
  const beforeIds = prefixes.slice(0, -1).reverse()
  return deps.once(id, async () => {
    const had = await deps.get(id)
    if (had) return had
    if (types.length === 0 || types.length > 40 || types.includes(null)) throw new BookError('type')
    const before = await deps.beforeIds(beforeIds)
    const folder = join(deps.dir, `.photos-${id}-${process.pid}`)
    try {
      await mkdir(folder, { recursive: true })
      if (!deps.eyes.ready()) {
        for (const file of files) if (jpegSize(await readFile(file)) === undefined) throw new BookError('bad-photo')
        const pdf = join(folder, 'all.pdf')
        await photosToPdfFile(files, pdf)
        return await deps.keep(id, pdf, name, 'photos', before)
      }
      const copies = files.map((_, i) => join(folder, `${i + 1}.${types[i]}`))
      await Promise.all(files.map((file, i) => copyFile(file, copies[i]!)))
      await deps.eyes.photos(copies, join(folder, 'all.pdf')).catch(() => { throw new BookError('bad-photo') })
      return await deps.keep(id, join(folder, 'all.pdf'), name, 'photos', before)
    } finally { await rm(folder, { recursive: true, force: true }).catch(() => undefined) }
  })
}

/** 把 `/photos` 的请求体按 `sizes` 切成几张照片文件，再交给 `add`。 */
export async function receivePhotos(input: AsyncIterable<Uint8Array>, sizes: readonly number[], name: string, deps: { readonly dir: string; readonly add: (files: readonly string[], name: string) => Promise<Book> }): Promise<Book> {
  const total = sizes.reduce((sum, size) => sum + size, 0)
  if (sizes.length === 0 || sizes.length > 40 || !sizes.every((size) => Number.isInteger(size) && size > 0) || total > MAX_BYTES.photos) throw new BookError('too-big')
  await mkdir(deps.dir, { recursive: true })
  const folder = await mkdtemp(join(deps.dir, '.photos-in-'))
  let handle: Awaited<ReturnType<typeof open>> | undefined
  try {
    const files = sizes.map((_, i) => join(folder, `${i + 1}.bin`))
    let at = 0
    let written = 0
    const openNext = async (): Promise<void> => { if (handle) await handle.close(); handle = await open(files[at]!, 'w') }
    await openNext()
    for await (const chunk of input) {
      let offset = 0
      while (offset < chunk.length) {
        if (at >= sizes.length) throw new PhotoSizeError('more bytes than sizes')
        const take = Math.min(sizes[at]! - written, chunk.length - offset)
        await handle!.write(chunk.subarray(offset, offset + take))
        offset += take
        written += take
        if (written === sizes[at]) { at += 1; written = 0; if (at < sizes.length) await openNext() }
      }
    }
    if (handle) await handle.close()
    handle = undefined
    if (at !== sizes.length) throw new PhotoSizeError('fewer bytes than sizes')
    return await deps.add(files, name)
  } finally {
    if (handle) await handle.close().catch(() => undefined)
    await rm(folder, { recursive: true, force: true }).catch(() => undefined)
  }
}
