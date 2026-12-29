/**
 * 更新后课还在不在：真实宿主、真实浏览器、假模型。开两门课（一门刚开头，一门排好了没上），再在插件里点更新。
 *   DTUTOR_E2E_ROOT=/tmp/<目录> DTUTOR_TO=<新版号> node tools/e2e/lost-walk.mjs
 */
import { setTimeout as sleep } from 'node:timers/promises'

import { until } from './lib/cdp.mjs'
import { check, click, fill, finish, listed, page, records, seen, shot, sidebar, signal, talk, toHome, waitFor } from './lib/walk.mjs'

const to = process.env.DTUTOR_TO
const ask = (path, body) => page.eval(async (at, data) => { try { return await (await fetch(`/diagnostic-tutor/${at}`, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : undefined)).json() } catch { return {} } }, path, body)
const view = async (id) => (await ask(`course/state?sessionId=${id}`)).view
const NAMES = ['光合作用是怎么回事', '电是从哪里来的']
/** 主页上看得到哪几门。 */
const onHome = () => page.eval((names) => names.filter((name) => (document.querySelector('[data-dt2-root="home"]')?.innerText ?? '').includes(name)), NAMES)
const begin = async (topic) => {
  await fill('textarea[name="topic"]', topic)
  await sleep(200)
  await click('[data-dt2-action="start-topic"]')
  await waitFor('[data-dt2-batch="basics"]', '开始了', 30_000)
  const id = await page.eval(() => document.querySelector('[data-dt2-root="course"]').dataset.dt2Session)
  await until(async () => (await view(id))?.asking ?? null, '导师出了摸底题', signal, 20_000)
  return id
}
let error
try {
  await toHome()
  await begin(NAMES[0])
  await click('[data-dt2-action="home"]')
  await waitFor('textarea[name="topic"]')
  const id = await begin(NAMES[1])
  const { asking } = await view(id)
  await ask('course/basics', { sessionId: id, answers: [{ question: '基础', answer: '听说过' }] })
  await ask('course/answers', { sessionId: id, roundId: asking.id, answers: asking.questions.map(() => null) })
  await click('[data-dt2-book-choice="2"]')
  await until(async () => (await view(id)).phase === 'draft', '排出课来', signal, 20_000)
  await sleep(1500)
  await click('[data-dt2-action="home"]')
  await sleep(1500)
  const before = await onHome()
  check('更新前两门都在主页', before.length === 2, before.join('、'))
  await shot('l1-before')
  await waitFor('[data-dt2-action="new-version"]')
  await click('[data-dt2-action="new-version"]')
  await click('[data-dt2-action="update"]')
  await until(async () => { const now = await ask('study/update'); return now.current === to && now.phase === 'idle' }, '更新好', signal, 90_000)
  await sleep(4000)
  await shot('l2-updated')
  const has = (await ask('study/topics')).topics ?? []
  console.log('  记录里还有', has.length, '门')
  await click('[data-dt2-action="home"]').catch(() => sidebar())
  await waitFor('[data-dt2-root="home"]')
  await sleep(2500)
  const after = await onHome()
  check('更新后两门还在主页', after.length === 2, after.join('、') || '一门都看不见')
  await shot('l3-home')
  if (after.length === 2) {
    await page.eval((name) => [...document.querySelectorAll('.dt2-topic-open')].find((el) => el.innerText.includes(name))?.click(), NAMES[1])
    await waitFor('[data-dt2-root="course"]')
    await sleep(1500)
    check('点得开，路线还在', await page.eval(() => document.body.innerText.includes('导师给你排好了')))
    await shot('l4-open')
    const from = (await records()).length
    await talk('先讲电池吧')
    await until(async () => (await records()).length > from, '导师收到话', signal, 20_000)
    await sleep(1500)
    const got = await seen(from)
    check('导师接得上', got.includes('课程工具+课程规则+课程状态') && !got.includes('普通'), got)
    await shot('l5-talk')
    check('没有报错', (await page.eval(() => window.errs.length)) === 0, (await page.eval(() => window.errs.join(' | '))))
    const { rows } = await listed()
    check('没掉进左栏', !rows.some((row) => NAMES.some((name) => row.includes(name))), rows.join('|'))
  } else {
    await page.eval(() => location.reload())
    await toHome()
    await sleep(1500)
    console.log('  刷新页面以后看得到：', (await onHome()).join('、') || '没有')
    await shot('l5-reload')
  }
} catch (caught) { error = caught }
await finish(error)
