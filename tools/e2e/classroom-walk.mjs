/**
 * 16 个理工科实验的走查：真实宿主、真实浏览器、假模型，一分钟左右。先用 `run-m1.sh --mock` 起好宿主，再运行
 *   DTUTOR_E2E_ROOT=/tmp/<目录> node tools/e2e/classroom-walk.mjs
 * 先核对备课时导师收到了对得上的实验说明，再把 16 个都放上白板，挨个换条件、对比，看手机宽度，最后存成文件，离线打开再看一遍。
 */
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { until } from './lib/cdp.mjs'
import { $, check, click, fill, finish, media, mouse, overflow, page, records, root, shot, signal, size, toHome, waitFor } from './lib/walk.mjs'

const ALL = ['simplebeam', 'aliaspair', 'tonefilter', 'threephase', 'rotatingfield', 'neutralwire', 'gridbalance', 'powerangle', 'inertiaresponse', 'sketchlock', 'holeoffset', 'boredepth', 'gpio', 'pwm', 'irq', 'flightcap']
/** 每个实验画出来没有：有没有空白、算不出来的数、撑出边的。 */
const look = () => page.eval(() => [...document.querySelectorAll('.dt2-lab')].map((el) => {
  const box = el.getBoundingClientRect()
  const drawn = [...el.querySelectorAll('.dt2-lab-stage svg[role]')]
  return { model: el.dataset.model, shapes: drawn.reduce((sum, svg) => sum + svg.querySelectorAll('path,line,rect,circle,polyline,text').length, 0), bad: /NaN|undefined|Infinity/.test(el.innerHTML), wide: el.scrollWidth > el.clientWidth + 1 || drawn.some((svg) => svg.getBoundingClientRect().right > box.right + 1) }
}))
const sound = (all) => all.filter((one) => one.shapes < 5 || one.bad || one.wide).map((one) => JSON.stringify(one)).join()

let broken
try {
  await toHome()
  await fill('textarea[name="topic"]', '简支梁怎么受力')
  await sleep(200)
  await click('[data-dt2-action="start-topic"]')
  await waitFor('[data-dt2-batch="basics"]', '开始了', 30_000)
  const id = await page.eval(() => document.querySelector('[data-dt2-root="course"]').dataset.dt2Session)
  const ask = (path, body) => page.eval(async (to, data) => (await fetch(`/diagnostic-tutor/${to}`, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {})).json(), path, body)
  const state = async () => (await ask(`course/state?sessionId=${id}`)).view
  const quiet = (what) => until(async () => !(await ask(`course/state?sessionId=${id}`)).tutorRunning, what, signal, 30_000)
  await until(async () => (await state()).asking, '摸底题', signal, 30_000)
  await ask('course/basics', { sessionId: id, answers: [{ question: '基础', answer: null }, { question: '用处', answer: null }] })
  const { asking } = await state()
  await ask('course/answers', { sessionId: id, roundId: asking.id, answers: asking.questions.map(() => null) })
  await click('[data-dt2-book-choice="2"]')
  await until(async () => (await state()).phase === 'draft', '课排好了', signal, 30_000)
  await quiet('导师说完了')
  await click('[data-dt2-action="confirm-plan"]')
  await until(async () => (await state()).phase === 'learning', '开始上课', signal, 10_000)
  await quiet('第一节备好了')
  const told = (await records()).map((one) => one.demos ?? '').filter(Boolean).at(-1) ?? ''
  check('备课时导师收到了简支梁的实验说明，也写着怎么用', /\nsimplebeam \(/.test(told) && told.includes('Use simplebeam with the actual load positions'), told.slice(0, 60))

  await click('.dt2-lesson[data-state="now"] [data-dt2-open]')
  await waitFor('[data-dt2-wb-act="play"]', '第一段课备好', 30_000)
  await click('[data-dt2-wb-act="play"]')
  for (let i = 0; i < 90 && (await look()).length < ALL.length; i += 1) {
    for (const act of ['just-listen', 'skip-ask', 'next-part', 'skip']) if (await $(`[data-dt2-wb-act="${act}"]:not(:disabled)`)) { await click(`[data-dt2-wb-act="${act}"]`); break }
    await sleep(300)
  }
  await sleep(1500)
  await click('[data-dt2-wb-act="pause"]').catch(() => undefined)
  const wide = await look()
  check('16 个新实验都上了白板', wide.map((one) => one.model).join() === ALL.join(), wide.map((one) => one.model).join())
  check('都画出来了，没有算不出来的数，没有撑出边', sound(wide) === '', sound(wide))

  // 学生动手：点「自己试试」，拨一下条件，图要跟着变；再点对比，出现两组
  const tried = await page.eval(async () => {
    const wait = (ms) => new Promise((done) => setTimeout(done, ms))
    const picture = (el) => [...el.querySelectorAll('.dt2-lab-stage svg[role]')].map((svg) => svg.innerHTML + svg.getAttribute('aria-label')).join()
    const out = []
    for (const el of document.querySelectorAll('.dt2-lab')) {
      el.scrollIntoView({ block: 'center' })
      el.querySelector('header button').click(); await wait(160)
      const ruler = [...el.querySelectorAll('.dt2-lab-ruler input')].find((one) => one.getClientRects().length)
      const before = picture(el)
      if (ruler) {
        const to = Number(ruler.value) === Number(ruler.max) ? ruler.min : ruler.max
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(ruler, to); ruler.dispatchEvent(new Event('input', { bubbles: true }))
      }
      await wait(160)
      const moved = picture(el) !== before
      el.querySelector('header button').click(); await wait(80)
      const pair = el.querySelector('.dt2-lab-pair'); pair.click(); await wait(200)
      const two = pair.getAttribute('aria-pressed') === 'true'
      const bad = /NaN|undefined|Infinity/.test(el.innerHTML)
      pair.click(); await wait(60)
      out.push({ model: el.dataset.model, moved, two, bad })
    }
    return out
  })
  const stuck = tried.filter((one) => !one.moved || !one.two || one.bad)
  check('挨个动手：换条件图就跟着变，点「对比」就有两组', stuck.length === 0, JSON.stringify(stuck))

  // 真的用鼠标拖：梁上的载荷
  await page.eval(() => document.querySelector('.dt2-lab[data-model="simplebeam"]').scrollIntoView({ block: 'center' })); await sleep(500)
  const grip = () => page.eval(() => { const el = document.querySelector('.dt2-lab[data-model="simplebeam"] .dt2-lab-drag'); const { left, top, width, height } = el.getBoundingClientRect(); return { x: left + width / 2, y: top + height / 2, said: document.querySelector('.dt2-lab[data-model="simplebeam"] svg[role]').getAttribute('aria-label') } })
  const at = await grip()
  await mouse('mousePressed', at.x, at.y)
  for (let i = 1; i <= 8; i += 1) { await mouse('mouseMoved', at.x + i * 9, at.y); await sleep(30) }
  await mouse('mouseReleased', at.x + 72, at.y); await sleep(300)
  const then = await grip()
  check('用鼠标在梁上拖，条件跟着变', then.said !== at.said, `${at.said} → ${then.said}`)
  await shot('01-beam')

  for (const [i, model] of ['threephase', 'holeoffset', 'gpio', 'irq'].entries()) { await page.eval((name) => document.querySelector(`.dt2-lab[data-model="${name}"]`).scrollIntoView({ block: 'center' }), model); await sleep(500); await shot(`02-${i}-${model}`) }
  // 装了壁纸、用上液态玻璃，图还看得清
  await page.eval(() => { document.body.style.setProperty('--dsw-alias-bg-base', 'transparent'); document.documentElement.style.background = 'linear-gradient(130deg, #ff9b54, #3d5af1 55%, #0b132b)' }); await sleep(500)
  check('装了壁纸：课程页换成玻璃', (await page.eval(() => document.querySelector('[data-dt2-root]').dataset.dt2Back)) === 'glass')
  await shot('03-glass'); await media('dark'); await sleep(400); await shot('03-glass-dark'); await media('light')
  await page.eval(() => { document.body.style.removeProperty('--dsw-alias-bg-base'); document.documentElement.style.background = '' })

  await size(420); await sleep(900)
  const slim = await look()
  check('手机宽度：16 个都没有撑出边，页面不横向滚动', sound(slim) === '' && (await overflow()).length === 0, `${sound(slim)} ${(await overflow()).join()}`)
  await shot('04-slim')
  await size(1360)
  check('页面没有报错', (await page.eval(() => window.errs.length)) === 0, await page.eval(() => window.errs.join(' ; ')))

  // 存成文件：离线打开，16 个实验都在
  const html = await page.eval(async () => (await fetch('/diagnostic-tutor/share/lesson', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: document.querySelector('[data-dt2-wb-session]').dataset.dt2WbSession }) })).text())
  const file = join(root, 'shared.html')
  await writeFile(file, html)
  await page.send('Page.navigate', { url: `file://${file}` }); await sleep(2500)
  for (let i = 0; i < 90 && (await look()).length < ALL.length; i += 1) {
    await page.eval(() => { for (const act of ['play', 'just-listen', 'next-part', 'skip']) { const el = document.querySelector(`[data-dt2-wb-act="${act}"]:not(:disabled)`); if (el?.getClientRects().length) { el.click(); if (act !== 'play') return } } })
    await sleep(250)
  }
  const offline = await look()
  check('存成的文件离线打开：16 个实验都在、都画得出来', offline.map((one) => one.model).join() === ALL.join() && sound(offline) === '', `${Math.round(html.length / 1024)} KB ${offline.length} 个 ${sound(offline)}`)
  await shot('05-shared')
} catch (error) { broken = error }
await finish(broken)
