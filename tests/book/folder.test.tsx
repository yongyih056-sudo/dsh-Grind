// @vitest-environment jsdom
/** 整个文件夹放进来：散成一章一个文件的教材、照片文件夹、拖进来的、放不下的。 */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { droppedFolders, sortFolder, walkFolders } from '../../src/client/book/folder.js'
import { PaperPicker } from '../../src/client/book/picker.js'
import { addFiles, addFolder, borrowTray, broughtNow, confirmFolder, dismissFolder, resetTrayForTests, trayState, traysNow } from '../../src/client/book/tray.js'
import { setLocale } from '../../src/client/text.js'
import { MAX_BOOKS } from '../../src/model/book/types.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const at = (path: string) => ({ path, file: new File(['x'], path.split('/').at(-1)!) })
beforeEach(() => { setLocale('zh'); resetTrayForTests(); vi.stubGlobal('fetch', () => new Promise(() => {})) })
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })

it('几层里的都找到，第 2 章在第 10 章前面；临时文件和系统文件不算', () => {
  const { docs, photos, skipped } = sortFolder(['书/第10章.pdf', '书/第2章.pdf', '书/附录/答案.docx', '书/.DS_Store', '书/~$答案.docx', '书/封面.jpg', '书/说明.txt'].map(at))
  expect(docs.map(({ name }) => name)).toEqual(['第2章.pdf', '第10章.pdf', '答案.docx'])
  expect([photos, skipped]).toEqual([[], 2])
})
it('重名的写上文件夹；全是照片的文件夹拼成一份', () => {
  const { docs, photos } = sortFolder(['书/上/1.pdf', '书/下/1.pdf', '书/卷子/2.jpg', '书/卷子/1.jpg'].map(at))
  expect(docs.map(({ name }) => name)).toEqual(['上 1.pdf', '下 1.pdf'])
  expect(photos.map(({ name, files }) => [name, files.map((one) => one.name)])).toEqual([['卷子', ['1.jpg', '2.jpg']]])
})
it('拖进来的文件夹：一次给不完的接着要；只拖文件的还走原来的路', async () => {
  const leaf = (name: string) => ({ name, isFile: true, isDirectory: false, file: (done: (file: File) => void) => done(new File(['x'], name)) })
  const dir = (name: string, batches: unknown[][]) => ({ name, isFile: false, isDirectory: true, createReader: () => { const rest = [...batches]; return { readEntries: (done: (list: unknown[]) => void) => done(rest.shift() ?? []) } } })
  const items = (entries: unknown[]) => entries.map((entry) => ({ kind: 'file', webkitGetAsEntry: () => entry })) as unknown as DataTransferItemList
  expect(droppedFolders(items([leaf('a.pdf')]))).toBeUndefined()
  const entries = droppedFolders(items([dir('书', [[leaf('1.pdf')], [dir('里面', [[leaf('2.pdf')]])]])]))!
  expect((await walkFolders(entries)).map(({ path }) => path)).toEqual(['书/1.pdf', '书/里面/2.pdf'])
})
it('放不下时先让学习者勾选留哪几份；已放满时只说一声', async () => {
  const box = document.body.appendChild(document.createElement('div'))
  const root = createRoot(box)
  await act(async () => { root.render(<PaperPicker />) })
  expect(box.querySelector('[data-dt2-folder]')?.hasAttribute('webkitdirectory')).toBe(true)

  // 超过剩余名额：先展开勾选卡，不立即上传
  await act(async () => { addFolder([...Array.from({ length: MAX_BOOKS + 2 }, (_, i) => at(`书/${i + 1}.pdf`)), at('书/卷子/1.jpg'), at('书/卷子/2.jpg'), at('书/说明.txt')]) })
  expect(traysNow().papers).toEqual([])
  expect(box.querySelector('[data-dt2-folder-pick]')?.getAttribute('data-dt2-folder-pick')).toBe(String(MAX_BOOKS + 3))
  expect(box.querySelector('[data-dt2-folder-pick] .dt2-paper-head b')?.textContent).toBe('书')
  expect(box.querySelector('[data-dt2-folder-pick] [role="status"]')?.textContent).toBe(`找到 ${MAX_BOOKS + 3} 份资料，这门课还能放 ${MAX_BOOKS} 份。 另有 1 个文件没收，是别的格式，或是和文档放在一起的图片。`)

  const checks = () => [...box.querySelectorAll<HTMLInputElement>('[data-dt2-folder-pick] input[type="checkbox"]')]
  expect(checks().filter((el) => el.checked)).toHaveLength(MAX_BOOKS)
  expect(checks().at(-1)?.disabled).toBe(true)

  // 取消勾选第 1 份后，可以改选照片文件夹
  await act(async () => { checks()[0]!.click() })
  expect(checks().at(-1)?.disabled).toBe(false)
  await act(async () => { checks().at(-1)!.click() })
  expect(checks().filter((el) => el.checked)).toHaveLength(MAX_BOOKS)

  // 确认导入后按选中的放进来，并给出结果提示
  await act(async () => { box.querySelector<HTMLButtonElement>('[data-dt2-action="confirm-folder"]')!.click() })
  expect(box.querySelector('[data-dt2-folder-pick]')).toBeNull()
  expect(traysNow().papers.map(({ name }) => name)).toEqual([...Array.from({ length: MAX_BOOKS - 1 }, (_, i) => `${i + 2}.pdf`), '卷子'])
  expect(box.querySelector('[data-dt2-folder-note]')?.textContent).toBe(`从文件夹里放进来 ${MAX_BOOKS} 份。还有 3 份没放：一门课最多带 ${MAX_BOOKS} 份。另有 1 个文件没收，是别的格式，或是和文档放在一起的图片。`)

  // 已经放满时再放文件夹：直接提示，不展开勾选卡
  await act(async () => { addFolder([at('更多/a.pdf'), at('更多/b.pdf')]) })
  expect(box.querySelector('[data-dt2-folder-pick]')).toBeNull()
  expect(box.querySelector('[data-dt2-folder-note]')?.textContent).toBe(`还有 2 份没放：一门课最多带 ${MAX_BOOKS} 份。`)

  // 再放普通文件，提示收起
  await act(async () => { addFiles([new File(['x'], 'a.pdf')], String) })
  expect(box.querySelector('[data-dt2-folder-note]')).toBeNull()
  await act(async () => root.unmount())
})
it('勾选卡支持清空、重选前几份、取消，且切去补书时互不串桌', async () => {
  const box = document.body.appendChild(document.createElement('div'))
  const root = createRoot(box)
  await act(async () => { root.render(<PaperPicker />) })
  await act(async () => { addFolder(Array.from({ length: MAX_BOOKS + 2 }, (_, i) => at(`书/${i + 1}.pdf`))) })
  const toggle = () => box.querySelector<HTMLButtonElement>('[data-dt2-action="folder-toggle"]')!
  const confirm = () => box.querySelector<HTMLButtonElement>('[data-dt2-action="confirm-folder"]')!

  await act(async () => { toggle().click() })
  expect(confirm().disabled).toBe(true)
  expect(toggle().textContent).toBe(`先选前 ${MAX_BOOKS} 份`)

  await act(async () => { toggle().click() })
  expect(confirm().disabled).toBe(false)

  // 切去补书桌时先收起主页待选卡，回来时恢复
  let restore!: () => void
  await act(async () => { restore = borrowTray('session-1') })
  expect(box.querySelector('[data-dt2-folder-pick]')).toBeNull()
  await act(async () => { restore() })
  expect(box.querySelector('[data-dt2-folder-pick]')).not.toBeNull()

  await act(async () => { box.querySelector<HTMLButtonElement>('[data-dt2-action="cancel-folder"]')!.click() })
  expect(box.querySelector('[data-dt2-folder-pick]')).toBeNull()
  expect(traysNow().papers).toEqual([])
  await act(async () => root.unmount())
})
it('少选未放满时不误报上限；等待期间名额变少时按最新名额截断', async () => {
  const box = document.body.appendChild(document.createElement('div'))
  const root = createRoot(box)
  await act(async () => { root.render(<PaperPicker />) })
  await act(async () => { addFolder(Array.from({ length: MAX_BOOKS + 2 }, (_, i) => at(`书/${i + 1}.pdf`))) })

  // 先清空再只选 2 份
  await act(async () => { box.querySelector<HTMLButtonElement>('[data-dt2-action="folder-toggle"]')!.click() })
  const checks = [...box.querySelectorAll<HTMLInputElement>('[data-dt2-folder-pick] input[type="checkbox"]')]
  await act(async () => { checks[1]!.click(); checks[3]!.click() })
  await act(async () => { box.querySelector<HTMLButtonElement>('[data-dt2-action="confirm-folder"]')!.click() })
  expect(traysNow().papers.map(({ name }) => name)).toEqual(['2.pdf', '4.pdf'])
  expect(traysNow().folder).toEqual({ added: 2, left: 0, skipped: 0 })

  // 再放超出剩余名额（22）的文件夹，确认期间先塞进 1 份普通文件
  await act(async () => { addFolder(Array.from({ length: MAX_BOOKS }, (_, i) => at(`补/${i + 1}.pdf`))) })
  const ids = traysNow().pending!.items.map(({ id }) => id)
  await act(async () => { addFiles([new File(['x'], 'solo.pdf')], String) })
  await act(async () => { confirmFolder(ids) })
  expect(traysNow().papers.filter(({ trouble }) => trouble === undefined)).toHaveLength(MAX_BOOKS)
  expect(traysNow().folder).toEqual({ added: MAX_BOOKS - 3, left: 3, skipped: 0 })
  await act(async () => root.unmount())
})
it('还没挑完就不算准备好：这时不能开课，免得挑的几份悄悄丢掉；取消了才照没放文件夹来算', () => {
  addFolder(Array.from({ length: MAX_BOOKS + 1 }, (_, i) => at(`书/${i + 1}.pdf`)))
  expect(trayState(traysNow())).toBe('folder')
  expect(broughtNow()).toBeUndefined()
  dismissFolder()
  expect(trayState(traysNow())).toBe('none')
})
it('空文件夹说清楚', () => { addFolder([at('书/a.txt')]); expect(traysNow().folder).toEqual({ added: 0, left: 0, skipped: 1 }) })
