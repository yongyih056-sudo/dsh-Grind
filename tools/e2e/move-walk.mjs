/**
 * 旧课搬家的走查：真实宿主、真实浏览器、假模型。分两段，中间把宿主重启一次（`run-m1.sh` 起的宿主停掉，用同一个目录再起）：
 *   DTUTOR_E2E_ROOT=/tmp/<目录> node tools/e2e/move-walk.mjs before   用以前的办法开一门课，占着左栏的普通对话
 *   DTUTOR_E2E_ROOT=/tmp/<目录> node tools/e2e/move-walk.mjs after    课搬走了，进度和聊天记录都在，导师接着教
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'

import { until } from './lib/cdp.mjs'
import { check, click, fill, finish, listed, page, root, seen, shot, signal, talk, toHome, waitFor } from './lib/walk.mjs'

const NOTE = join(root, 'move.json')
const TOPIC = '光合作用是怎么回事'
const SAID = '叶子为什么是绿的'
const ask = (path, body) => page.eval(async (to, data) => (await fetch(`/diagnostic-tutor/${to}`, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {})).json(), path, body)
const view = async (id) => (await ask(`course/state?sessionId=${id}`)).view
const bare = (value) => JSON.stringify(value, (key, one) => (key === 'sessionId' ? undefined : one))

let broken
try {
  await toHome()
  if (process.argv[2] === 'before') {
    // 装作宿主端给不了，前端就走以前的路：在左栏里新建一个普通对话
    await page.eval(() => { const real = window.fetch; window.fetch = (url, init) => (String(url).endsWith('/study/room') ? Promise.reject(new Error('no room')) : real(url, init)) })
    await fill('textarea[name="topic"]', TOPIC)
    await sleep(200)
    await click('[data-dt2-action="start-topic"]')
    await waitFor('[data-dt2-batch="basics"]', '开始了', 30_000)
    const id = await page.eval(() => document.querySelector('[data-dt2-root="course"]').dataset.dt2Session)
    const { asking } = await until(async () => { const now = await view(id); return now.asking ? now : null }, '导师出了摸底题', signal, 20_000)
    await ask('course/basics', { sessionId: id, answers: [{ question: '基础', answer: '听说过' }] })
    await ask('course/answers', { sessionId: id, roundId: asking.id, answers: asking.questions.map(() => null) })
    await click('[data-dt2-book-choice="2"]') // 不用书，直接讲
    await until(async () => (await view(id)).phase === 'draft', '排出课来', signal, 20_000)
    await talk(SAID)
    await sleep(3000)
    const { rows } = await listed()
    check('旧课在左栏里', rows.some((row) => row.includes(TOPIC)), rows.join('|'))
    await shot('m1-before')
    await writeFile(NOTE, JSON.stringify({ id, view: bare(await view(id)) }))
  } else {
    const old = JSON.parse(await readFile(NOTE, 'utf8'))
    await waitFor('.dt2-resume-name')
    const { topics } = await ask('study/topics')
    check('主页还是这一门课，换了编号', topics.length === 1 && topics[0].sessionId !== old.id, `${old.id} → ${topics.map(({ sessionId }) => sessionId)}`)
    const id = topics[0].sessionId
    // 重新读盘以后字段的先后会变，比内容不比先后
    check('课程内容一个字没变', isDeepStrictEqual(JSON.parse(bare(await view(id))), JSON.parse(old.view)))
    const { open, rows } = await listed()
    check('左栏展开着，里面没有它了', open && !rows.some((row) => row.includes(TOPIC)), rows.join('|') || '一条都没有')
    await shot('m2-home')
    const files = await readdir(join(root, 'dsh-home/diagnostic-tutor/moved'))
    check('备份存下了', files.length === 1 && files[0] === `${id}.json`, files.join())
    const { global } = JSON.parse(await readFile(join(root, 'dsh-home/storages/workspace.json'), 'utf8'))
    check('原来的对话归档了，没删', global.archivedSessionIds.includes(old.id) && !global.archivedSessionIds.includes(id))
    await page.eval(() => [...document.querySelectorAll('.dt2-resume-name')][0].closest('div,button,section').parentElement.querySelector('button.dt2-btn-primary, button')?.click())
    await waitFor('[data-dt2-root="course"]')
    await sleep(1000)
    if (!(await page.eval(() => document.body.innerText)).includes(SAID)) await click('[data-dt2-action="toggle-chat"]').catch(() => {})
    await until(async () => (await page.eval(() => document.body.innerText)).includes(SAID), '以前的聊天记录', signal, 10_000).then(() => check('以前和导师说过的话还在', true), () => check('以前和导师说过的话还在', false))
    await shot('m3-course')
    await talk('那花为什么不是绿的')
    await sleep(3000)
    const got = await seen(0)
    check('导师接得上，拿到的是课程的规则和工具', got.includes('课程工具+课程规则+课程状态') && !got.includes('普通'), got)
    await shot('m4-talk')
  }
} catch (error) { broken = error }
await finish(broken)
