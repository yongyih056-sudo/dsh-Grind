/**
 * 主页、一门课从头到尾、以前的两种模式的走查：真实宿主、真实浏览器、假模型。先用 `run-m1.sh --mock` 起好宿主，再运行
 *   DTUTOR_E2E_ROOT=/tmp/<目录> node tools/e2e/learn-walk.mjs
 * 分成三段，互不相干，可以各配一个宿主同时跑：`learn-walk.mjs course`（主页、试听、一门课、小抄）、`learn-walk.mjs old`（以前的两种模式、普通对话）
 * 和 `learn-walk.mjs dsh`（从 DSH 的回答、文件过来学）。别的宿主另设 DTUTOR_E2E_PORT、DTUTOR_MOCK_PORT，并用 DTUTOR_E2E_SKIP_BUILD=1 免得两边同时重新打包。
 * 每一步都核对界面，也核对假模型那边实际收到了哪套工具和规则。截图在 <目录>/shots。
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { until } from './lib/cdp.mjs'
import { pressEnter, startOldMode } from './lib/m1-board.mjs'
import { $, check, circleIt, click, fill, finish, folder, media, mouse, overflow, page, records, seen, shell, shot, sidebar, signal, size, talk, toHome, waitFor } from './lib/walk.mjs'

const half = process.argv[2]
if (half && !['course', 'old', 'dsh'].includes(half)) throw new Error('只认 course、old 和 dsh，不写就都走')

let broken
try {
  await toHome()
  if (!half || half === 'course') {
  check('第一次来：一个输入框，三个现成的主题', !(await $('[data-dt2-action="resume"]')) && !(await $('.dt2-shelf')) && await page.eval(() => document.querySelectorAll('.dt2-idea').length) === 3)
  const now = new Date()
  check('主页开头：今天的日期、一句话、鲸鱼娘、格子图', (await $('[data-dt2-root="home"] h1')).includes(`${now.getMonth() + 1}月${now.getDate()}日`) && Boolean(await $('.dt2-bubble blockquote')) && Boolean(await $('.dt2-today img')) && Boolean(await $('.dt2-heat-grid')), await $('.dt2-bubble blockquote'))
  await shot('01-home-empty')

  // 试听课：不新建对话、不叫导师，从头走到尾
  await page.eval(() => { const speak = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { u.volume = 0; speak(u) } })
  const before = { asked: (await records()).length, hash: await page.eval(() => location.href) }
  await click('[data-dt2-action="sample"]')
  await waitFor('[data-dt2-root="sample"] .dt2-wb-caption', '试听课开讲')
  // 第一张图先自己画：选「我先试试」，用鼠标从起点拖一条直线到头，再看真的
  for (let i = 0; i < 6 && !(await $('[data-dt2-wb-turn]')); i += 1) { await sleep(400); if (await $('[data-dt2-wb-act="skip"]')) await click('[data-dt2-wb-act="skip"]') }
  await sleep(500)
  check('先猜再讲：两个选择摆着，真的那条线还没露出来', Boolean(await $('[data-dt2-wb-act="try-first"]')) && Boolean(await $('[data-dt2-wb-act="just-listen"]')) && await page.eval(() => !document.querySelector('.dt2-wb-curve')?.getAttribute('d')))
  await shot('01a-guess-choose')
  await click('[data-dt2-wb-act="try-first"]')
  await sleep(300)
  const pad = await page.eval(() => { const [area, dot] = ['.dt2-wb-draw rect', '.dt2-wb-mine-dot'].map((sel) => document.querySelector(sel).getBoundingClientRect()); return { x: dot.left + dot.width / 2, y: dot.top + dot.height / 2, right: area.right - 14, bottom: area.bottom - 40 } })
  await mouse('mousePressed', pad.x, pad.y)
  for (let i = 1; i <= 12; i += 1) await mouse('mouseMoved', pad.x + ((pad.right - pad.x) * i) / 12, pad.y + ((pad.bottom - pad.y) * i) / 12)
  await mouse('mouseReleased', pad.right, pad.bottom)
  await sleep(300)
  await shot('01a-guess-drawn')
  await click('[data-dt2-wb-act="reveal"]')
  await until(() => page.eval(() => document.querySelector('.dt2-wb-turn-note')?.textContent), '画完以后那句话', signal, 10_000)
  await sleep(400)
  const verdict = await page.eval(() => ({ said: document.querySelector('.dt2-wb-turn-note').textContent, mine: document.querySelectorAll('.dt2-wb-mine').length, real: Boolean(document.querySelector('.dt2-wb-curve').getAttribute('d')) }))
  check('先猜再讲：真的叠上来，自己那条还在，说清楚差在哪', verdict.said.includes('先快后慢') && verdict.mine === 1 && verdict.real, verdict.said)
  await shot('01a-guess-real')
  for (let i = 0; i < 10 && !(await $('[data-dt2-wb-act="interrupt"][data-hint]')); i += 1) { await sleep(500); await click('[data-dt2-wb-act="skip"]') }
  await sleep(600)
  check('试听课：讲到举手时，按钮亮起来', await page.eval(() => Boolean(document.querySelector('[data-dt2-wb-act="interrupt"][data-hint]'))))
  await shot('01b-sample-hand')
  const tried = await circleIt('.dt2-wb-note .dt2-wb-bold + .dt2-wb-bold')
  await shot('01b-sample-circled')
  await click('[data-dt2-wb-way="这是什么意思？"]')
  await waitFor('.dt2-wb-group-answer', '试听课的回答')
  check('试听课：圈住几个字就能问，圈正好描在那几个字上', tried.words.includes('100') && tried.off < 8, JSON.stringify(tried))
  for (let i = 0; i < 8 && !(await $('[data-dt2-wb-act="resume"]')); i += 1) { await sleep(400); if (await $('[data-dt2-wb-act="skip"]')) await click('[data-dt2-wb-act="skip"]') }
  await click('[data-dt2-wb-act="resume"]')
  for (let i = 0; i < 8 && !(await $('[data-dt2-wb-ask="open"]')); i += 1) { await sleep(400); if (await $('[data-dt2-wb-act="skip"]')) await click('[data-dt2-wb-act="skip"]') }
  await page.eval(() => document.querySelectorAll('[data-dt2-wb-ask="open"] button')[1].click())
  for (let i = 0; i < 20 && !(await $('[data-dt2-wb-end="sample"]')); i += 1) { await sleep(500); for (const act of ['just-listen', 'next-part', 'skip']) if (await $(`[data-dt2-wb-act="${act}"]`)) { await click(`[data-dt2-wb-act="${act}"]`); break } }
  await sleep(1200)
  await shot('01c-sample-end')
  await click('[data-dt2-wb-act="sample-done"]')
  await waitFor('[data-dt2-root="home"]')
  check('试听课：能提问、能答题、能讲完，没有叫过模型', (await records()).length === before.asked && (await page.eval(() => location.href)) === before.hash)

  // 一门课：选学法 → 摸底 → 排课 → 自己改 → 上课 → 小测 → 回看
  const open = async (path) => (await page.eval(async (p) => (await fetch(`/diagnostic-tutor/${p}`)).json(), path))
  const step = async (...acts) => { for (const act of acts) if (await $(`[data-dt2-wb-act="${act}"]:not(:disabled)`)) { await click(`[data-dt2-wb-act="${act}"]`); return true } return false }
  const listen = async () => {
    await waitFor('[data-dt2-wb-act="play"]', '这一节备好了', 30_000)
    await click('[data-dt2-wb-act="play"]')
    for (let i = 0; i < 80 && !(await $('[data-dt2-wb-end]')); i += 1) { await sleep(250); await step('just-listen', 'skip-ask', 'next-part', 'skip') }
    await waitFor('[data-dt2-wb-end]', '这一节讲完')
  }
  const takeQuiz = async () => {
    for (let i = 0; i < 12 && !(await $('[data-dt2-quiz-result]')); i += 1) {
      await waitFor('[data-dt2-quiz-item] .dt2-choice:not(:disabled), [data-dt2-action="next-question"], [data-dt2-quiz-result]', '小测的题', 30_000)
      if (await $('[data-dt2-action="next-question"]')) { await click('[data-dt2-action="next-question"]'); continue }
      if (await $('[data-dt2-quiz-result]')) break
      await click('[data-dt2-quiz-item] .dt2-choice:not(:disabled)')
      await waitFor('.dt2-verdict', '当场看对错')
    }
    await waitFor('[data-dt2-quiz-result]', '小测结果')
  }
  let from = (await records()).length
  await fill('textarea[name="topic"]', '明天考高数：导数')
  await page.eval(() => document.querySelector('input[name="kind"][value="review"]').click())
  await shot('02-home-topic')
  await click('[data-dt2-action="start-topic"]')
  await waitFor('[data-dt2-batch="basics"]', '摸底第一题')
  await shot('03-grill')
  await page.eval(() => document.querySelectorAll('.dt2-choice')[1].click())
  await until(() => page.eval(() => document.querySelector('[data-dt2-question]')?.dataset.dt2Question === '1'), '第二题', signal, 5000)
  await fill('.dt2-grill-card textarea', '听过课，但一做题就错')
  await page.eval(() => document.querySelector('.dt2-grill-card textarea').focus())
  await pressEnter(page)
  for (let i = 0; i < 4 && !(await $('.dt2-grill-q')).includes('讲法'); i += 1) { await click('[data-dt2-batch="basics"] [data-dt2-action="you-decide"]'); await sleep(400) }
  await shot('03b-way')
  await page.eval(() => document.querySelectorAll('[data-dt2-batch="basics"] .dt2-choice')[1].click())
  await until(async () => (await $('.dt2-grill-q')).includes('学法'), '再问学法', signal, 5000); await sleep(400)
  await shot('03c-learn')
  await click('[data-dt2-batch="basics"] [data-dt2-action="you-decide"]')
  await waitFor('[data-dt2-batch="tutor"]', '导师按主题出的题', 30_000)
  check('摸底：导师只拿到课程和讲课这一套', !(await seen(from)).includes('诊断'), await seen(from))
  await page.eval(() => [...document.querySelectorAll('.dt2-choice')].slice(0, 2).forEach((el) => el.click()))
  await sleep(200)
  await shot('04-grill-tutor')
  await click('[data-dt2-action="picked"]')
  await waitFor('[data-dt2-batch="tutor"] .dt2-choice:not(:disabled)')
  await click('[data-dt2-batch="tutor"] .dt2-choice')
  // 没写明只能选一个的题，默认可以选好几个
  await click('[data-dt2-action="picked"]')
  await click('[data-dt2-book-choice="2"]')
  await waitFor('[data-dt2-action="confirm-plan"]', '课排好了', 30_000)
  await sleep(900)
  const course = (await shell()).id ?? await page.eval(() => document.querySelector('[data-dt2-root="course"]').dataset.dt2Session)
  const state = async () => (await open(`course/state?sessionId=${course}`)).view
  check('排课：是草稿，等学习者点头', (await state()).phase === 'draft')
  const told = (await state()).course.basics.map(({ answer }) => answer)
  check('摸底：选的、自己写的、交给导师的都记下来了', told[1] === '听过课，但一做题就错' && told[2] === null, told.join(' / '))
  await shot('05-plan')

  await click('[data-dt2-action="edit-plan"]')
  await click('[data-dt2-action="add-lesson"]')
  await page.eval(() => { const rows = document.querySelectorAll('[data-dt2-edit]'); rows[rows.length - 1].querySelector('input').dataset.new = '' })
  await fill('[data-new]', '再练十道')
  await shot('06-plan-edit')
  await click('[data-dt2-action="save-plan"]')
  await until(async () => (await state()).lessons.length === 4, '自己改的存下来', signal, 5000)
  check('路线：自己能加一节', (await state()).lessons.at(-1).title === '再练十道')
  await waitFor('[data-dt2-action="confirm-plan"]')
  await fill('.dt2-route-foot .dt2-answer-text', '第 2 天没空')
  await page.eval(() => document.querySelector('.dt2-route-foot .dt2-answer-text').focus())
  await pressEnter(page)
  await until(async () => (await state()).course.plan.by === 'tutor' && (await state()).course.plan.rev === 3, '导师按要求改', signal, 20_000)
  const after = (await state()).lessons
  check('路线：说一句，导师也能改；自己加的那节还在', after.length === 4 && after.every(({ day }) => day !== 2) && after.at(-1).title === '再练十道', after.map(({ title, day }) => `${title} 第 ${day} 天`).join('，'))
  // 导师这一轮还没收工时按钮是灰的，点了不算
  await until(() => page.eval(() => document.querySelector('[data-dt2-action="confirm-plan"]')?.disabled === false), '导师收工，按钮能点了', signal, 20_000)
  await click('[data-dt2-action="confirm-plan"]')
  await waitFor('[data-dt2-open^="l"]', '可以上课了')
  await shot('07-route')
  const wayIs = async () => (await state()).course.way
  const first = await wayIs()
  await click('.dt2-route-ways > summary'); await sleep(500)
  await shot('07b-ways')
  await click('.dt2-route-ways [data-dt2-ways="way"] [data-dt2-way="own"]')
  await fill('.dt2-route-ways textarea', '多举工作里的例子')
  await page.eval(() => document.querySelector('.dt2-route-ways textarea').focus())
  await pressEnter(page)
  await until(async () => (await wayIs()) === '多举工作里的例子', '自己说想怎么听', signal, 5000)
  await size(420); await sleep(300); await shot('07c-ways-slim'); await size(1360)
  await click('.dt2-route-ways [data-dt2-way="story"]')
  await until(async () => (await wayIs()) === 'story', '再换回来', signal, 5000)
  check('讲法：开课时选的记下来了，课程页上能换、能自己说；学法另外记', first === 'story' && (await state()).course.learn === undefined && await page.eval(() => document.querySelectorAll('.dt2-route-ways [data-dt2-ways]').length) === 2)
  // 路线一点头，第一节的第一段就开始备：点开之前已经好了
  const firstUp = (await state()).next
  const ready = await until(async () => page.eval(async (id) => (await (await fetch(`/diagnostic-tutor/lecture/state?sessionId=${encodeURIComponent(id)}`)).json()).view?.segments?.length, `${course}--${firstUp}`).catch(() => 0), '第一节提前备好', signal, 20_000).catch(() => 0)
  check('提前备课：还没点开第一节，第一段已经写好了', ready === 1, String(ready))

  await click('.dt2-lesson[data-state="now"] [data-dt2-open]')
  await waitFor('[data-dt2-wb-act="play"]', '第一节备好', 30_000)
  await shot('08-lesson-ready')
  check('上课：对话默认收着，地方都给白板', !(await page.eval(() => document.querySelector('[data-dt2-chat-col]')?.getClientRects().length)))
  // 从这里起，记下字幕上写过什么、配音念过什么
  await page.eval(() => {
    Object.assign(window, { heardLines: [], shownLines: new Set() })
    const speak = speechSynthesis.speak.bind(speechSynthesis)
    // 每一句等了多久才出声，一直没出声的记 -1
    window.voiceWaits = []
    speechSynthesis.speak = (u) => {
      const i = window.heardLines.push(u.text) - 1, asked = performance.now()
      window.voiceWaits[i] = -1
      u.addEventListener('start', () => { window.voiceWaits[i] = Math.round(performance.now() - asked) })
      u.volume = 0; speak(u)
    }
    new MutationObserver(() => {
      const caption = document.querySelector('.dt2-wb-dock .dt2-wb-caption')?.cloneNode(true)
      caption?.querySelectorAll('annotation').forEach((el) => el.remove())
      if (caption) window.shownLines.add(`${caption.querySelector('math') ? '[式子]' : ''}${caption.textContent}`)
    }).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
  let maths = false
  const superscript = { size: 1 }
  const spotMaths = async () => { if (!maths && await $('.dt2-wb-dock .dt2-wb-caption .dt2-math')) {
    maths = true
    await shot('09b-caption-maths')
    superscript.size = await page.eval(() => { const el = document.querySelector('.dt2-wb-dock .dt2-math .msupsub .mtight'); return el ? parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(el.closest('.katex')).fontSize) : 1 })
  } }
  await click('[data-dt2-wb-act="play"]'); await sleep(900)
  for (let i = 0; i < 4; i += 1) { await step('skip'); await sleep(250) }
  await step('pause')
  await shot('09-lesson')
  const type = () => page.eval(() => { const at = getComputedStyle(document.querySelector('.dt2-wb-sheet')); return { size: at.fontSize, family: at.fontFamily } })
  const was = await type()
  check('白板：默认是 CMU Serif，字比以前小', was.size === '16px' && was.family.startsWith('dt2-cmu') && await page.eval(() => document.fonts.check('16px dt2-cmu')), JSON.stringify(was))
  await click('[data-dt2-wb-act="tune"]')
  await click('[data-dt2-size="small"]')
  await page.eval(() => { const pick = document.querySelector('[data-dt2-font]'); pick.value = 'system'; pick.dispatchEvent(new Event('change', { bubbles: true })) })
  await sleep(300)
  await shot('10-lesson-font')
  const small = await type()
  check('白板：字体和大小自己能换', small.size === '14px' && !small.family.startsWith('dt2-cmu'), JSON.stringify(small))
  await click('.dt2-wb-pop [data-dt2-way="direct"]')
  await until(async () => (await wayIs()) === 'direct', '白板上也能换', signal, 5000)
  await sleep(300); await shot('10a-lesson-way')
  check('怎么讲：听课时在设置里也能换，正讲着的不断', Boolean(await $('.dt2-wb-pop [data-dt2-way="direct"][aria-pressed="true"]')) && (await $('.dt2-wb-dock .dt2-wb-caption')).length > 0)
  await click('[data-dt2-size="medium"]')
  await page.eval(() => { const pick = document.querySelector('[data-dt2-font]'); pick.value = 'cmu'; pick.dispatchEvent(new Event('change', { bubbles: true })) })
  await click('[data-dt2-wb-act="tune"]')

  await click('.dt2-wb-dock [data-dt2-term]')
  await waitFor('[data-dt2-wb-mean]', '新词的大白话'); await sleep(300)
  await shot('10a-term')
  check('新词能点：字幕里点一下，出来一句大白话', (await $('[data-dt2-wb-mean]')).includes('一去一回'), await $('[data-dt2-wb-mean]'))
  await click('[data-dt2-wb-mean] button')
  await click('[data-dt2-wb-act="interrupt"]')
  await click('[data-dt2-wb-met] [data-dt2-term]')
  await waitFor('[data-dt2-wb-mean]', '举手时也能看新词'); await sleep(300)
  await shot('10a-term-hand')
  await fill('[data-dt2-wb-question] textarea', '为什么要先发地址？')
  await page.eval(() => document.querySelector('[data-dt2-wb-question] textarea').focus())
  await pressEnter(page)
  await waitFor('.dt2-wb-group-answer', '课上提问的回答', 20_000)
  check('上课：能打断提问', true)
  await step('skip'); await sleep(300); await step('skip'); await sleep(300); await step('resume')
  // 圈一下就问：圈住图上的一个方框
  await step('pause'); await sleep(300)
  const spot = await circleIt('[data-spot="ncpu"]')
  await shot('10d-circled')
  await click('[data-dt2-wb-way="这是什么意思？"]')
  await waitFor('[data-dt2-wb-act="look-back"]', '圈着问的回答', 20_000)
  await sleep(900)
  await shot('10e-circle-answer')
  const answered = await page.eval(async () => (await (await fetch(`/diagnostic-tutor/lecture/state?sessionId=${encodeURIComponent(document.querySelector('[data-dt2-wb-session]').dataset.dt2WbSession)}`)).json()).view)
  check('圈一下就问：圈住一个方框，导师的回答记着圈的是它，板上留着圈和小问号', spot.words.includes('CPU') && spot.off < 8 && answered.segments.at(-1).circled?.words === spot.words && !answered.lecture.asked && Boolean(await $('[data-dt2-wb-act="ring-answer"]')), JSON.stringify({ ...spot, told: answered.segments.at(-1).circled }))
  await click('[data-dt2-wb-act="look-back"]'); await sleep(900)
  await shot('10f-look-back')
  await step('skip'); await sleep(300); await step('skip'); await sleep(300); await step('resume')
  // 觉得讲错了：点一下就问出去，导师划掉错的、写上对的
  await step('pause'); await sleep(300)
  await click('[data-dt2-wb-act="interrupt"]')
  await waitFor('[data-dt2-wb-way]', '现成的几句话')
  await sleep(300)
  await shot('10b-raise-hand')
  check('举手：说不出该问什么的，有现成的两句', (await $('[data-dt2-wb-wonder]'))?.includes('学这个有什么用？'), await $('[data-dt2-wb-wonder]'))
  await size(700)
  await shot('10b-raise-hand-slim')
  await size(1360)
  await click('[data-dt2-wb-way="doubt"]')
  await waitFor('[data-fix]', '导师的更正', 20_000)
  await step('skip'); await sleep(300); await step('skip'); await sleep(1200)
  await shot('10c-correction')
  const crossed = await page.eval(() => ({ words: document.querySelectorAll('.dt2-wb-note .dt2-wb-stroke').length, whole: document.querySelectorAll('[data-crossed]').length, tag: document.querySelector('[data-fix] .dt2-wb-tag')?.textContent }))
  // 课上一份、更正里接过来一份，两份都要划掉
  check('上课：说讲错了，错的划掉、写上对的', crossed.words >= 2 && crossed.whole === 2 && crossed.tag === '导师的更正', JSON.stringify(crossed))
  await step('skip'); await sleep(300); await step('resume')
  // 选一项：备好的话马上说出来，不叫导师
  for (let i = 0; i < 30 && !(await $('[data-dt2-wb-ask="open"]')); i += 1) { await sleep(250); await spotMaths(); await step('just-listen', 'resume', 'skip', 'play') }
  const calls = (await records()).length
  await page.eval(() => document.querySelectorAll('[data-dt2-wb-ask="open"] button')[0].click())
  const quick = Date.now()
  await waitFor('.dt2-wb-instant', '备好的回应', 5000)
  const took = Date.now() - quick
  await sleep(500); await shot('10g-instant')
  check('选一项：马上就有回应，不用等导师', took < 2000 && (await $('.dt2-wb-instant')).includes('大半时间在干等'), `${took} 毫秒，这之间导师被叫了 ${(await records()).length - calls} 次`)
  await listen().catch(async () => { for (let i = 0; i < 80 && !(await $('[data-dt2-wb-end]')); i += 1) { await sleep(250); await spotMaths(); await step('just-listen', 'resume', 'skip-ask', 'next-part', 'skip', 'play') } })
  await waitFor('[data-dt2-wb-end]', '第一节讲完')
  const lines = await page.eval(() => ({ shown: [...window.shownLines], heard: window.heardLines, voices: speechSynthesis.getVoices().length, waits: window.voiceWaits }))
  check('字幕：式子写成记号，没有露出 $ 和反斜杠', lines.shown.some((line) => line.startsWith('[式子]') && line.includes('先站在')) && !lines.shown.some((line) => /[$\\]|的平方|逗号/.test(line)), lines.shown.find((line) => line.startsWith('[式子]')))
  check('公式：上标比底下的字小', superscript.size < 0.8, superscript.size.toFixed(2))
  check('配音：式子念成话', lines.heard.some((line) => line === '曲线是 y 等于 x 的平方减二 x 加 2，先站在 x 等于 3.5 这里。') && !lines.heard.some((line) => /[$\\^]/.test(line)), lines.heard.find((line) => line.includes('曲线是')) ?? `念了 ${lines.heard.length} 句，浏览器里有 ${lines.voices} 个声音，每句等了 ${lines.waits.join('、')} 毫秒`)
  check('字幕：以前那样用汉字说的数，也换成数字', lines.shown.some((line) => line.includes('手里就有 42 了')) && lines.heard.some((line) => line.includes('四十二了')))
  await until(async () => (await state()).lessons[0].quiz, '小测已经出好', signal, 30_000)
  const guesses = await page.eval(async () => Object.assign({}, ...(await (await fetch(`/diagnostic-tutor/lecture/state?sessionId=${encodeURIComponent(document.querySelector('[data-dt2-wb-session]').dataset.dt2WbSession)}`)).json()).view.segments.map((s) => s.guesses ?? {})))
  check('先猜再讲：课上选了「直接听」，记下来了，不会再问', JSON.stringify(guesses) === '{"loss":null}', JSON.stringify(guesses))
  const beam = async () => page.eval(() => [...document.querySelectorAll('.dt2-wb-live-note')].at(-1)?.textContent ?? '')
  const inside = await beam()
  await click('[data-dt2-wb-swap]')
  check('活模型：光从水里出不去；反过来照，就照进水里了', inside.includes('全都反射') && (await beam()).includes('拐成 40.5°'), `${inside} → ${await beam()}`)
  check('讲完：还没测，不算上完', (await state()).lessons[0].taught && !(await state()).lessons[0].done)
  const big = await page.eval(() => [...document.querySelectorAll('.dt2-wb-math math')].map((el) => parseFloat(getComputedStyle(el).fontSize)).filter((px) => px > 21))
  check('白板：公式没有被宿主的样式放大', big.length === 0 && Boolean(await $('.dt2-wb-math math')), big.join())
  // 存成文件：真的从宿主拿回来一份，看里面有什么、没有什么
  await click('[data-dt2-wb-act="share"]')
  await waitFor('[data-dt2-share="made"]', '文件做好了')
  const file = await page.eval(async () => {
    const reply = await fetch('/diagnostic-tutor/share/lesson', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: document.querySelector('[data-dt2-wb-session]').dataset.dt2WbSession }) })
    const text = await reply.text()
    const doc = new DOMParser().parseFromString(text, 'text/html')
    return { status: reply.status, kb: Math.round(text.length / 1024), parts: JSON.parse(doc.getElementById('lesson').textContent).parts.length, fixes: JSON.parse(doc.getElementById('lesson').textContent).parts.flatMap((part) => part.fixes ?? []).length, asked: text.includes('我打断一下') || text.includes('我在白板上圈住') || doc.getElementById('lesson').textContent.includes('circled'), key: text.includes(location.pathname.split('/').at(-1) || '\0') }
  })
  check('存成文件：课和更正都在，学生打断时说的话不在', file.status === 200 && file.parts >= 2 && file.fixes === 1 && !file.asked, JSON.stringify(file))
  await shot('11-lesson-end')
  await size(700); await sleep(400)
  await shot('11a-lesson-end-slim')
  await size(1360); await sleep(400)
  // 白板记得哪里没懂：两次提问都在清单里，说讲错了的那次和「直接听」的图不在
  const inSight = await page.eval(() => { const [card, pane] = ['.dt2-wb-sheetcard', '[data-dt2-wb-board]'].map((one) => document.querySelector(one).getBoundingClientRect()); return card.top >= pane.top && card.top < pane.bottom - 120 })
  check('讲完：中途翻回去看过，课后笔记也自己到眼前', inSight)
  const sheet = await page.eval(() => ({ words: [...document.querySelectorAll('.dt2-wb-sheetcard dt')].map((el) => el.innerText.replace(/\s+/g, ' ')), defs: [...document.querySelectorAll('.dt2-wb-sheetcard dd')].every((el) => el.textContent.trim().length > 5), kinds: [...document.querySelectorAll('.dt2-wb-sheetcard [data-kind]')].map((el) => el.dataset.kind).join() }))
  check('课后笔记：术语中英文都有，对着定义；再是学了什么、哪里容易错', sheet.words.join() === '梯度下降 gradient descent,学习率 learning rate,往返 round trip' && sheet.defs && sheet.kinds === 'learned,careful', JSON.stringify(sheet))
  await page.eval(() => document.querySelector('.dt2-wb-sheetcard').scrollIntoView({ block: 'start' })); await sleep(300); await shot('11z-sheet')
  for (const [name, at] of [['term', '.dt2-wb-term'], ['versus', '.dt2-wb-versus'], ['aside', '.dt2-wb-aside']]) { await page.eval((sel) => document.querySelector(sel).scrollIntoView({ block: 'center' }), at); await sleep(500); await shot(`11z-${name}`) }
  await page.eval(() => document.querySelector('.dt2-wb-pauses').scrollIntoView({ block: 'center' })); await sleep(500)
  const paused = () => page.eval(() => [...document.querySelectorAll('[data-dt2-wb-pause]')].map((el) => ({ kind: el.dataset.kind, text: el.innerText.replace(/\s+/g, ' ') })))
  const stops = await paused()
  check('停下来的地方：圈着问的、举手问的和课上选错的都在，更正和直接听的不算', stops.map(({ kind }) => kind).sort().join() === 'ask,circle,pick' && stops.some(({ kind, text }) => kind === 'circle' && text.includes('CPU')) && stops.some(({ kind, text }) => kind === 'ask' && text.includes('为什么要先发地址')), JSON.stringify(stops))
  await click('[data-dt2-wb-pause][data-kind="circle"]')
  const flash = () => page.eval(() => { const box = document.querySelector('.dt2-wb-rings [data-flash]')?.getBoundingClientRect(); const pane = document.querySelector('[data-dt2-wb-board]').getBoundingClientRect(); return box ? { top: Math.round(box.top - pane.top), bottom: Math.round(pane.bottom - box.bottom) } : null })
  // 白板是慢慢滚过去的，等它停稳再量。电脑忙的时候，700 毫秒还没滚完
  await sleep(500)
  let flashed = await flash()
  for (let tries = 0; tries < 8; tries += 1) { await sleep(150); const now = await flash(); if (!now || now.top === flashed?.top) break; flashed = now }
  await shot('11b-look-at')
  check('停下来的地方：点一处，白板翻回去，那个圈闪一下', flashed !== null && flashed.top >= 0 && flashed.bottom >= 0, JSON.stringify(flashed))
  await click('.dt2-wb-follow'); await sleep(900)
  // 换你来讲：板书收起来，面前只留图和数据，指着图讲两句；导师标出哪里不对，再讲一遍讲清楚
  // 开口讲：假麦克风放一段录好的话（先一句，停三秒，再一句），真的在本机变成字
  const aloud = async () => {
    await click('[data-dt2-wb-act="retell-again"]'); await waitFor('[data-dt2-wb-tell="tell"]'); await sleep(500)
    if (!(await $('[data-dt2-wb-choose]'))) await click('[data-dt2-wb-act="talk-back"]')
    while (await page.eval(() => { const el = document.querySelector('.dt2-wb-told .dt2-btn-icon'); el?.click(); return el !== null })) await sleep(120)
    const spot = async (part) => { const at = await page.eval((share) => { const path = document.querySelector('.dt2-wb-curve[data-curve]:not(.dt2-wb-curve-more)'); const m = path.getScreenCTM(); const { x, y } = path.getPointAtLength(path.getTotalLength() * share); return { x: m.a * x + m.e, y: m.d * y + m.f } }, part); await mouse('mousePressed', at.x, at.y); await sleep(40); await mouse('mouseReleased', at.x, at.y) }
    const where = await page.eval(() => document.querySelector('[data-dt2-wb-choose]')?.dataset.dt2WbChoose)
    await shot('12a-choose')
    await spot(0.2); await sleep(500)
    await click('[data-dt2-wb-act="talk-open"]')
    await waitFor('[data-dt2-wb-talk="on"][data-speaking]', '听到有人在说话', 15_000)
    await sleep(1500); await shot('12b-speaking')
    const level = await page.eval(() => Number(getComputedStyle(document.querySelector('.dt2-wb-mic')).getPropertyValue('--level')))
    await waitFor('.dt2-wb-told[data-dt2-wb-told="1"]', '第一句变成字', 40_000)
    await spot(0.5)
    await waitFor('.dt2-wb-told[data-dt2-wb-told="2"]', '第二句变成字', 40_000)
    // 换了一处以后，正说着的那半句也归它：等两句都说完、都变成字
    for (let n = 0; n < 40 && !(await $('.dt2-wb-told'))?.includes('停下来'); n += 1) await sleep(500)
    await sleep(400)
    await shot('12c-written')
    const words = await page.eval(() => [...document.querySelectorAll('.dt2-wb-told li button:first-child')].map((el) => el.textContent))
    const tags = await page.eval(() => [...document.querySelectorAll('.dt2-wb-ring-tag')].map((el) => el.textContent))
    check('开口讲：两句话真的在本机变成字，各自指着自己那一处', where === 'local' && words.length === 2 && /低处走/.test(words.join('')) && /步子/.test(words.join('')) && /停下来/.test(words[1]) && tags.join() === '1,2', JSON.stringify({ where, level, words, tags }))
    await click('[data-dt2-wb-act="tell-finish"]')
    await waitFor('[data-dt2-wb-tell="heard"]', '导师听完标好', 30_000); await sleep(900)
    await shot('12d-heard')
    const live = await page.eval(() => navigator.mediaDevices.enumerateDevices().then(() => document.querySelector('.dt2-wb-mic')))
    check('开口讲：讲完交给导师，话筒收起来', live === null && (await $('.dt2-wb-tell .dt2-wb-caption')).includes('听明白了'), await $('.dt2-wb-tell .dt2-wb-caption'))
  }
  const insert = async (words) => { await page.eval(() => { const el = document.querySelector('[name="tell"]'); el.focus(); el.select() }); await page.send('Input.insertText', { text: words }); await pressEnter(page); await sleep(250) }
  await click('[data-dt2-wb-act="retell"]')
  await waitFor('[data-dt2-wb-tell="tell"]', '换学习者来讲'); await sleep(700)
  const laid = () => page.eval(() => { const pane = document.querySelector('[data-dt2-wb-board]').getBoundingClientRect(); const dock = document.querySelector('.dt2-wb-tell').getBoundingClientRect(); const cards = [...document.querySelectorAll('.dt2-wb-card')].map((el) => el.getBoundingClientRect()); return { pictures: cards.length, seen: cards.filter(({ top, bottom }) => top >= pane.top && bottom <= dock.top + 4).length, wide: cards.every(({ left, right }) => left >= pane.left && right <= pane.right), facts: [...document.querySelectorAll('.dt2-wb-fact')].map((el) => el.textContent), notes: document.querySelectorAll('.dt2-wb-note').length } })
  const table = await laid()
  await shot('11d-desk')
  check('换你来讲：板书收起来，面前摆着几张图和数据，结尾卡让开', table.pictures >= 1 && table.pictures <= 4 && table.wide && table.notes === 0 && !(await $('[data-dt2-wb-end]')), JSON.stringify(table))
  await click('[data-dt2-wb-act="peek"]'); await sleep(300)
  const whole = await page.eval(() => document.querySelectorAll('.dt2-wb-note').length)
  await click('[data-dt2-wb-act="peek"]'); await sleep(500)
  check('换你来讲：忘了能翻看整块白板，再收起来', whole > 0 && (await laid()).notes === 0, `${whole} 张便签`)
  // 能开口讲的地方先挑打字；没登录的说清楚差什么
  if (await $('[data-dt2-wb-choose]')) { await click('[data-dt2-wb-act="talk-type"]'); await sleep(300) }
  else check('换你来讲：没有能把话变成字的，说清楚差什么，照样能打字', (await $('.dt2-wb-lack-note'))?.includes('先打字'), await $('.dt2-wb-lack-note'))
  await page.eval(() => document.querySelector('.dt2-wb-curve[data-curve]:not(.dt2-wb-curve-more)').closest('[data-at]').scrollIntoView({ block: 'center' })); await sleep(500)
  const low = await page.eval(() => { const path = document.querySelector('.dt2-wb-curve[data-curve]:not(.dt2-wb-curve-more)'); const m = path.getScreenCTM(); const long = path.getTotalLength(); const dots = Array.from({ length: 201 }, (_, i) => path.getPointAtLength((long * i) / 200)).map(({ x, y }) => ({ x: m.a * x + m.e, y: m.d * y + m.f })); return dots.reduce((a, b) => (b.y > a.y ? b : a)) })
  await mouse('mousePressed', low.x, low.y); await sleep(40); await mouse('mouseReleased', low.x, low.y)
  await waitFor('[data-dt2-wb-caught]', '认出指着哪一段'); await sleep(400)
  const pointed = await $('[data-dt2-wb-caught]')
  await insert('一直往低处走，坡越陡步子越大，最后停在最高点'); await insert('这叫梯度下降')
  await shot('11e-tell')
  await click('[data-dt2-wb-act="tell-finish"]')
  await waitFor('[data-dt2-wb-tell="heard"]', '导师听完标好', 30_000); await sleep(1200)
  await shot('11f-heard')
  const marked = await page.eval(() => ({ pieces: [...document.querySelectorAll('.dt2-wb-tell .dt2-wb-piece[data-heard]')].map((el) => `${el.dataset.heard}:${el.textContent}`), note: document.querySelector('[data-dt2-wb-note]')?.textContent, rings: document.querySelectorAll('[data-dt2-wb-ring="wrong"] path').length }))
  check('换你来讲：对的和不对的分开标，圈住图上那一处写着其实是怎样', /横轴从/.test(pointed) && marked.pieces.join('|') === 'right:一直往低处走，坡越陡步子越大，|wrong:最后停在最高点|right:这叫梯度下降' && marked.note?.includes('最低点') && marked.rings >= 2, JSON.stringify({ pointed, ...marked }))
  await click('[data-dt2-wb-act="gap-hear"]'); await sleep(400)
  check('换你来讲：回去听这里，说的是当时讲的话', (await $('.dt2-wb-tell .dt2-wb-caption')).includes('它先往下走，到最低点以后又往上翻'), await $('.dt2-wb-tell .dt2-wb-caption'))
  const gaps = (await state()).lessons[0].pauses.map(({ kind }) => kind)
  check('换你来讲：没讲清的、漏掉的进了「停下来的地方」', [...gaps].sort().join() === 'ask,circle,left,pick,told', gaps.join())
  await click('[data-dt2-wb-act="retell-again"]'); await waitFor('[data-dt2-wb-tell="tell"]'); await sleep(400)
  await shot('11g-tell-again')
  const there = await page.eval(() => { const [curve, pane, dock] = ['.dt2-wb-curve[data-curve]:not(.dt2-wb-curve-more)', '[data-dt2-wb-board]', '.dt2-wb-tell'].map((one) => document.querySelector(one).getBoundingClientRect()); return curve.top >= pane.top && curve.bottom <= dock.top })
  const todo = await $('.dt2-wb-todo')
  await click('[data-dt2-wb-act="tell-change"]'); await sleep(200)
  await insert('一直往低处走，坡越缓步子越小，最后停在最低点')
  await page.eval(() => document.querySelectorAll('[data-dt2-wb-act="tell-change"]')[1].click()); await sleep(200)
  await insert('就像闭着眼睛下山，一步步试')
  await click('[data-dt2-wb-act="tell-finish"]')
  await waitFor('.dt2-wb-less', '第二遍讲清了', 30_000); await sleep(600)
  await shot('11h-clear')
  check('换你来讲：再讲一遍，提醒不用难词；讲清了，那两处从清单上去掉', todo.includes('不用「梯度下降」这个词') && !todo.includes('最低点') && there && (await $('.dt2-wb-less')).includes('这一遍都讲清了') && (await state()).lessons[0].pauses.map(({ kind }) => kind).sort().join() === 'ask,circle,pick', await $('.dt2-wb-less'))
  if (process.env.DTUTOR_E2E_MIC) await aloud()
  await click('[data-dt2-wb-act="retell-close"]'); await waitFor('[data-dt2-wb-end]', '回到结尾卡'); await sleep(900)
  await click('[data-dt2-wb-act="check-pauses"]')
  await waitFor('[data-dt2-course="check"] [data-dt2-quiz-item]', '只考这几处的题', 30_000)
  await shot('11c-check')
  await click('[data-dt2-quiz-item] .dt2-choice')
  await waitFor('.dt2-verdict')
  await click('[data-dt2-action="next-question"]')
  // 三处各一题：圈着问的、举手问的、课上选错的
  for (let i = 0; i < 2; i += 1) {
    await waitFor(`[data-dt2-quiz-item="${i + 1}"]`)
    await page.eval(() => [...document.querySelectorAll('[data-dt2-quiz-item] .dt2-choice')].find((el) => el.innerText.includes('先说清'))?.click())
    await waitFor('.dt2-verdict')
    await click('[data-dt2-action="next-question"]')
  }
  await waitFor('[data-dt2-check-result]', '按处说的结果')
  await sleep(500)
  await shot('11d-check-result')
  const tested = (await state()).lessons[0]
  check('只考这几处：一处一题，和这一节的小测分开，考完不算上完', tested.check?.done && tested.check.items.length === 3 && tested.pauses.every(({ result }) => result) && tested.quiz.answered === 0 && !tested.done, JSON.stringify({ check: tested.check?.correct, pauses: tested.pauses.map(({ result }) => result), quiz: tested.quiz?.answered }))
  await click('[data-dt2-action="to-quiz"]')
  await waitFor('[data-dt2-quiz-item]')
  await click('[data-dt2-quiz-item] .dt2-choice')
  await waitFor('.dt2-verdict')
  await shot('12-quiz')
  await takeQuiz()
  await shot('13-quiz-result')
  const sizes = await page.eval(() => [...document.querySelectorAll('[data-dt2-quiz-result] .dt2-math math')].map((el) => parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(el.closest('p')).fontSize)))
  check('小测：公式排得出来，跟旁边的字一样大', sizes.length > 0 && sizes.every((times) => times < 1.1) && !(await $('[data-dt2-quiz-result]')).includes('$f'), sizes.join())
  check('小测做完：这一节上完了，下一节接上', (await state()).lessons[0].done && (await state()).next === (await state()).lessons[1].id, await $('[data-dt2-quiz-result] h2'))
  await click('[data-dt2-action="route"]')
  await waitFor('.dt2-line[data-state="done"]')
  await shot('14-route-done')
  await click('[data-dt2-view="map"]'); await sleep(500); await shot('14a-route-map'); await click('[data-dt2-view="list"]')
  // 小抄：听过的都收着，存进工作区是真的写了文件，再存一次不覆盖
  await click('[data-dt2-action="notes"]')
  await waitFor('.dt2-slip', '小抄')
  await click('[data-dt2-action="cover-notes"]')
  await sleep(300)
  await shot('14b-notes-covered')
  const hidden = await page.eval(() => document.querySelectorAll('.dt2-cloze[aria-expanded="false"]').length)
  check('小抄：能挡住重点', hidden > 0, `${hidden} 处`)
  check('小抄：停下来的三处也在', (await page.eval(() => document.querySelectorAll('[data-dt2-slip-pause]').length)) === 3)
  await click('[data-dt2-action="cover-notes"]')
  // 新对话默认是「仅可查看」：不替学习者放开，说清楚去哪里改
  await click('[data-dt2-action="save-notes"]')
  await until(async () => ((await $('.dt2-notes-tools [role="status"]')) ?? '').includes('仅可查看'), '说清楚为什么没存', signal, 8000)
  check('小抄：对话是「仅可查看」时不写文件', (await readdir(folder)).length === 0, await $('.dt2-notes-tools [role="status"]'))
  await shot('14c-notes-locked')
  await click('[data-dt2-action="toggle-chat"]')
  const pick = (source) => until(() => page.eval((text) => { const el = [...document.querySelectorAll('button,[role="menuitem"],[role="menuitemradio"],[role="option"]')].find((one) => one.getClientRects().length && new RegExp(text).test(one.getAttribute('aria-label') || one.innerText || '')); el?.click(); return Boolean(el) }, source), source, signal, 8000)
  await pick('^访问模式')
  await pick('^\\s*工作区内修改')
  await sleep(600)
  await click('[data-dt2-action="toggle-chat"]')
  const kept = async () => { await click('[data-dt2-action="save-notes"]'); return until(async () => /[：:]\s*(.+\.md)/.exec((await $('.dt2-notes-tools [role="status"]')) ?? '')?.[1], '存好了', signal, 8000) }
  const one = await kept()
  await page.eval(() => { document.querySelector('.dt2-notes-tools [role="status"]').textContent = '' })
  const two = await until(async () => { const path = await kept(); return path !== one && path }, '再存一份', signal, 8000)
  const text = await readFile(join(folder, one), 'utf8')
  check('小抄：存进工作区的文件夹，再存不覆盖', text.startsWith('# 明天考高数：导数') && text.includes('**停下来的地方**') && text.includes('为什么要先发地址') && /\*\*我自己是这么讲的\*\*\n\n- .?一直往低处走/.test(text) && (await readFile(join(folder, two), 'utf8')) === text, `${one} / ${two}`)
  const plan = (await page.eval(async () => (await fetch('/diagnostic-tutor/study/recall')).json()))
  check('回顾：刚做完的小测当天不问，排在后面几天', plan.cards.length === 0 && plan.coming.length > 0, plan.coming.map(({ date, count }) => `${date} ${count} 题`).join('，'))
  await shot('14d-notes')
  await click('[data-dt2-action="route"]')
  await waitFor('.dt2-line[data-state="done"]')
  from = (await records()).length
  await page.eval(() => document.querySelector('.dt2-line[data-state="done"] .dt2-line-open').click())
  await sleep(300)
  await click('.dt2-lesson[data-state="done"] [data-dt2-open$=":board"]')
  await waitFor('[data-dt2-wb-board]', '回看')
  check('回看：上过的随时能看，不再叫导师', (await records()).length === from && Boolean(await $('.dt2-wb-title')))
  await click('[data-dt2-wb-act="replay"]')
  await sleep(500)
  check('回看：能从头再听一遍', !(await $('[data-dt2-wb-end]')))
  await click('[data-dt2-action="route"]')
  await click('[data-dt2-action="home"]')
  await waitFor('[data-dt2-action="resume"]')
  check('主页：接着上次，写着上完几节', (await $('.dt2-resume')).includes('上完 1/4 节'), (await $('.dt2-resume')).replace(/\n+/g, ' '))
  check('格子图：今天亮了', Number(await page.eval(() => document.querySelector('.dt2-heat [data-today]').dataset.level)) > 0, await $('.dt2-heat-foot'))
  await shot('15-home-course')
  const trail = () => page.eval(() => [...document.querySelectorAll('.dt2-crumb, .dt2-bar-title')].map((el) => el.textContent).join(' › '))
  await click('.dt2-resume-open')
  await waitFor('.dt2-route')
  check('主页点课程名：先到课程页，不直接掉进某一节', !(await $('[data-dt2-wb-root]')) && (await trail()) === '主页 › 明天考高数：导数', await trail())
  await shot('15b-course-page')
  await click('[data-dt2-action="home"]')
  await click('[data-dt2-action="resume"]')
  await waitFor('[data-dt2-wb-act="play"]', '接着上的那一节备好课', 20_000)
  check('主页点「接着上」：直接进该上的那一节，顶栏写着三层', (await trail()).startsWith('主页 › 明天考高数：导数 › 第 2 节'), await trail())
  await shot('15c-lesson')

  // 苹果电脑上把 DSH 的侧栏收起来：窗口的三个圆点和 DSH 自己的图标浮在左上角，我们的顶栏要让开
  const fold = () => page.eval(() => { const el = [...document.querySelectorAll('button')].find((one) => one.getClientRects().length && !one.closest('[data-dt2-root]') && /(收起|展开|打开|折叠|切换|隐藏|显示|collapse|expand|toggle|hide|show|open)[^a-z]*.*(侧边?栏|sidebar)/i.test(one.getAttribute('aria-label') || one.title || '')); el?.click(); return el?.getAttribute('aria-label') ?? el?.title })
  await page.eval(() => { document.documentElement.dataset.platform = 'darwin' })
  const folded = await fold(); await sleep(700)
  await shot('15d-folded')
  const clash = await page.eval(() => {
    const seen = (list) => list.map((el) => ({ what: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 12), box: el.getBoundingClientRect() })).filter(({ box }) => box.width > 0 && box.top < 56 && box.left < innerWidth / 2)
    const theirs = [...seen([...document.querySelectorAll('button')].filter((el) => !el.closest('[data-dt2-root]'))), { what: '窗口的三个圆点', box: { left: 0, right: 76, top: 0, bottom: 56 } }]
    const ours = seen([...document.querySelectorAll('.dt2-bar :is(button, .dt2-art, .dt2-bar-title)')])
    return { count: ours.length, theirs: theirs.map(({ what }) => what), hit: ours.flatMap((a) => theirs.filter((b) => a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom).map((b) => `${a.what} × ${b.what}`)) }
  })
  check('收起 DSH 的侧栏：顶栏不和窗口按钮叠在一起', clash.count >= 2 && clash.hit.length === 0, `${folded} ${JSON.stringify(clash)}`)
  await fold(); await sleep(500)
  await page.eval(() => { delete document.documentElement.dataset.platform })

  // 对话只在这里看，没有通往 DSH 对话页的口子
  if (!(await page.eval(() => document.querySelector('[data-dt2-chat-col]')?.getClientRects().length))) await click('[data-dt2-action="toggle-chat"]')
  await shot('16-chat')
  check('导师对话：在课旁边打开，能打字，不通向 DSH 的对话页', await page.eval(() => Boolean(document.querySelector('[data-dt2-chat-col] [contenteditable="true"]')) && !document.querySelector('[data-dt2-action="return-chat"]')))
  await media('dark'); await shot('17-course-dark')
  await size(700); await sleep(500)
  check('窄窗口：课程不横向滚动', (await overflow()).length === 0, (await overflow()).join())
  await shot('18-course-narrow')
  await size(1360); await media('light')
  await click('[data-dt2-action="home"]').catch(async () => { await click('[data-dt2-action="route"]'); await click('[data-dt2-action="home"]') })
  await waitFor('textarea[name="topic"]')

  }

  if (!half || half === 'old') {
  // 以前开的「教学」「复习考试」主题还能接着学
  let from = (await records()).length
  await fill('textarea[name="topic"]', 'CPU 怎么从内存里取数')
  await startOldMode(page, 'teach', { background: '会一点 Python' })
  await click('[data-dt2-action="start-topic"]')
  await waitFor('[data-dt2-root="embedded"][data-dt2-shown="teach"]', '进入教学')
  await waitFor('[data-dt2-wb-act="play"]', '第一段课备好', 20_000)
  const first = await shell()
  check('教学：导师只拿到讲课这一套', (await seen(from)) === '讲课工具+讲课规则+讲课状态', await seen(from))
  await shot('20-teach-ready')
  await click('[data-dt2-wb-act="play"]')
  await sleep(1200)
  for (let i = 0; i < 4; i += 1) { await click('[data-dt2-wb-act="skip"]'); await sleep(250) }
  await click('[data-dt2-wb-act="pause"]')
  const heard = await $('.dt2-wb-count')
  await shot('21-teach-paused')

  await click('[data-dt2-mode="review"]')
  await waitFor('[data-dt2-form="intake"]', '复习考试的开始表单')
  if (await $('[data-dt2-form="intake"] [aria-expanded="false"]')) await click('[data-dt2-form="intake"] [aria-expanded="false"]')
  check('换到复习考试：主题和背景已经填好', (await page.eval(() => [...document.querySelectorAll('[data-dt2-form="intake"] input')].slice(0, 2).map((el) => el.value).join('/'))) === 'CPU 怎么从内存里取数/会一点 Python')
  await shot('22-review-form')
  from = (await records()).length
  await click('[data-dt2-action="start"]')
  await waitFor('[data-dt2-board="embedded"] [data-dt2-pending]', '第一道题', 30_000)
  await sleep(600)
  check('复习考试：导师只拿到诊断这一套', (await seen(from)) === '诊断工具+诊断规则+诊断状态', await seen(from))
  check('还是同一个对话', (await shell()).id === first.id)
  await shot('23-review-question')
  await talk('不知道')
  await until(async () => (await page.eval(async (id) => (await (await fetch(`/diagnostic-tutor/api/goal?sessionId=${id}`)).json()).view.probes.filter((p) => p.answer).length, first.id)) === 1, '回答记下来', signal, 15_000)
  await sleep(1500)

  from = (await records()).length
  await click('[data-dt2-mode="teach"]')
  await waitFor('[data-dt2-wb-act="play"]', '回到白板')
  check('切回教学：停在刚才那一步', (await $('.dt2-wb-count')) === heard, `${heard}`)
  // 重新进来、一次播放都没点，直接举手：回答也得念出声
  await page.eval(() => { window.aloud = []; const speak = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { if (u.text.trim()) window.aloud.push(u.text); u.volume = 0; speak(u) } })
  await click('[data-dt2-wb-act="interrupt"]')
  await waitFor('[data-dt2-wb-question] textarea')
  await fill('[data-dt2-wb-question] textarea', '为什么要先发地址？')
  await page.eval(() => document.querySelector('[data-dt2-wb-question] textarea').focus())
  await pressEnter(page)
  await waitFor('.dt2-wb-group-answer', '白板上的回答', 20_000)
  await sleep(1500)
  const aloud = await page.eval(() => ({ said: window.aloud, voices: speechSynthesis.getVoices().length }))
  check('重新进来直接举手：导师的回答念出声', aloud.said.length > 0, `念了 ${aloud.said.length} 句，这台有 ${aloud.voices} 个声音`)
  check('教学里打断提问：又只剩讲课这一套', (await seen(from)) === '讲课工具+讲课规则+讲课状态', await seen(from))
  await talk('谢谢')
  await sleep(1800)
  const answered = await page.eval(async (id) => (await (await fetch(`/diagnostic-tutor/api/goal?sessionId=${id}`)).json()).view.probes.filter((p) => p.answer).length, first.id)
  check('教学里在对话说话，不会被当成答题', answered === 1, `答了 ${answered} 题`)
  await shot('24-teach-answer')

  await click('[data-dt2-action="home"]')
  await waitFor('[data-dt2-action="resume"]')
  check('主页：能接着上次学', (await $('.dt2-resume-name')) === 'CPU 怎么从内存里取数', await $('.dt2-resume-at'))
  await fill('textarea[name="topic"]', 'HTTP 缓存')
  await startOldMode(page, 'review')
  await shot('25-home-resume')
  from = (await records()).length
  await click('[data-dt2-action="start-topic"]')
  await waitFor('[data-dt2-board="embedded"] [data-dt2-pending]', '第二个主题开始', 30_000)
  const second = await shell()
  check('新主题用新的对话', second.id !== first.id && second.shown === 'review', `${await seen(from)}`)
  // 直接在白板上答，不用去对话里打字
  if (await $('[data-dt2-board-option]')) await click('[data-dt2-board-option="0"]')
  else { await fill('[data-dt2-pending] textarea', '会先看有没有存过'); await click('[data-dt2-pending] button[type="submit"]') }
  await until(async () => (await page.eval(async (id) => (await (await fetch(`/diagnostic-tutor/api/goal?sessionId=${id}`)).json()).view.probes.filter((p) => p.answer?.via === 'card').length, second.id)) === 1, '白板上的回答记下来', signal, 15_000)
  check('复习考试：在白板上就能答题', true)
  await shot('26-board-answered')
  await sleep(1500)
  await click('[data-dt2-action="home"]')
  await waitFor('.dt2-shelf')
  await until(async () => (await $('.dt2-resume-name')) === 'HTTP 缓存', '主页更新', signal, 5000)
  check('主页：旧主题在「以前学过的」里', (await $('.dt2-shelf')).includes('CPU 怎么从内存里取数'))
  await shot('27-home-list')
  await media('dark'); await shot('28-home-dark')
  await size(700); await shot('29-home-narrow')
  check('主页不横向滚动', (await overflow()).length === 0, (await overflow()).join())
  await size(1360)
  await click(`.dt2-shelf [data-dt2-topic="${first.id}"]`)
  await until(async () => (await shell()).id === first.id, '打开旧主题', signal, 10_000)
  await waitFor('[data-dt2-wb-board]')
  check('点旧主题：回到它的对话和模式', (await shell()).shown === 'teach')
  await shot('30-teach-dark')
  await size(700); await sleep(500)
  check('窄窗口：一次只看一边，不横向滚动', Boolean(await $('[data-dt2-action="show-chat"]')) && (await overflow()).length === 0, (await overflow()).join())
  await shot('31-teach-narrow')
  await size(1360); await media('light'); await sleep(500)

  const chatShown = () => page.eval(() => Boolean(document.querySelector('[data-dt2-chat-col]').getClientRects().length))
  const folded = await chatShown()
  await click('[data-dt2-action="toggle-chat"]')
  await sleep(300)
  check('对话收得起来，也打得开', (await chatShown()) !== folded)
  await shot('32-teach-chat-open')
  if (!(await chatShown())) await click('[data-dt2-action="toggle-chat"]')

  // 第三个主题：讲完以后点「考考我」，不用再填一遍就开始出题
  await click('[data-dt2-action="home"]')
  await waitFor('textarea[name="topic"]')
  await fill('textarea[name="topic"]', '光合作用')
  await startOldMode(page, 'teach')
  await click('[data-dt2-action="start-topic"]')
  await waitFor('[data-dt2-shown="teach"] [data-dt2-wb-act="play"]', '第三个主题备好课', 30_000)
  const third = await shell()
  await click('[data-dt2-wb-act="play"]')
  for (let i = 0; i < 60 && !(await $('[data-dt2-wb-end]')); i += 1) {
    await sleep(300)
    for (const act of ['just-listen', 'skip-ask', 'next-part', 'skip']) if (await $(`[data-dt2-wb-act="${act}"]:not(:disabled)`)) { await click(`[data-dt2-wb-act="${act}"]`); break }
  }
  await sleep(800)
  await shot('33-teach-end')
  await click('[data-dt2-wb-act="review"]')
  await waitFor('[data-dt2-board="embedded"] [data-dt2-pending]', '考考我：直接出题', 30_000)
  const goal = await page.eval(async (id) => (await (await fetch(`/diagnostic-tutor/api/goal?sessionId=${id}`)).json()).view.goal, third.id)
  check('考考我：一点就出题，不用再填主题', (await shell()).id === third.id && goal.text === '光合作用', goal.text)
  await shot('34-review-after-lesson')

  await page.eval(() => [...document.querySelectorAll('button,[role="button"]')].find((el) => el.getClientRects().length && /^(New session|New chat|新建对话|新对话|新会话|新建会话)/.test((el.getAttribute('aria-label') || el.innerText || '').trim()))?.click())
  await until(() => page.eval(() => Boolean(document.querySelector('[data-content-phase="hero"] [contenteditable="true"]'))), '普通新对话', signal, 10_000)
  from = (await records()).length
  await page.eval(() => document.querySelector('[data-content-phase="hero"] [contenteditable="true"]').focus())
  await page.send('Input.insertText', { text: '你好' })
  await pressEnter(page)
  await until(async () => (await records()).length > from, '普通对话的请求', signal, 10_000)
  check('普通对话：哪一套都没有，也没有返回按钮', (await seen(from)) === '普通' && !(await $('[data-dt2-action="return-board"]')), await seen(from))
  await sidebar()
  await waitFor('[data-dt2-root="embedded"]')
  check('从普通对话点回学习：还是刚才那门课', (await shell()).id === third.id)
  }
  if (!half || half === 'dsh') {
  // 从 DSH 自己的界面过来学：先在普通对话里问一句
  const plain = () => until(() => page.eval(() => {
    if (document.querySelector('[data-content-phase="hero"] [contenteditable="true"]')?.getClientRects().length) return true
    const fresh = [...document.querySelectorAll('button,[role="button"]')].find((el) => el.getClientRects().length && /^(New session|New chat|新建对话|新对话|新会话|新建会话)/.test((el.getAttribute('aria-label') || el.innerText || '').trim()))
    fresh?.click()
    return false
  }), '普通新对话', signal, 15_000)
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, '第三章 导数.md'), '# 导数\n\n割线越靠越近，就成了切线。\n')
  await plain()
  await page.eval(() => document.querySelector('[data-content-phase="hero"] [contenteditable="true"]').focus())
  await page.send('Input.insertText', { text: '为什么天空是蓝的？' })
  await pressEnter(page)
  await waitFor('[data-dt2-action="learn-reply"]', '回答下面的「拿去学」', 20_000)
  await sleep(500)
  await shot('40-learn-reply')
  const place = await page.eval(() => {
    const el = document.querySelector('[data-dt2-action="learn-reply"]')
    const near = [...el.closest('[class]').parentElement.closest('[class]').querySelectorAll('button')].filter((one) => one !== el && one.getClientRects().length)
    return { mine: el.getBoundingClientRect().height, top: el.getBoundingClientRect().top, others: near.map((one) => [one.getBoundingClientRect().height, one.getBoundingClientRect().top]) }
  })
  check('拿去学：跟旁边的图标一样高、在一条线上', place.others.length > 0 && place.others.every(([height, top]) => Math.abs(height - place.mine) <= 2 && Math.abs(top - place.top) <= 2), JSON.stringify(place))
  let from = (await records()).length
  await click('[data-dt2-action="learn-reply"]')
  await waitFor('[data-dt2-material="chat"]', '主页上带着这段回答')
  check('拿去学：题目是刚才问的那句，还没开始', (await $('textarea[name="topic"]')) === '为什么天空是蓝的？' && (await records()).length === from, await $('[data-dt2-material]'))
  await shot('41-learn-home')
  await click('[data-dt2-action="start-topic"]')
  await waitFor('[data-dt2-batch="basics"]', '摸底第一题')
  const course = await page.eval(() => document.querySelector('[data-dt2-root="course"]').dataset.dt2Session)
  const told = async (id) => (await page.eval(async (one) => (await fetch(`/diagnostic-tutor/course/state?sessionId=${one}`)).json(), id)).view.course.source
  check('拿去学：开的是新的课，记着材料是一段回答', (await told(course))?.kind === 'chat', JSON.stringify(await told(course)))
  await until(async () => (await records()).length > from, '导师收到第一句话', signal, 15_000)
  check('拿去学：导师用的是课程这一套', !(await seen(from)).includes('诊断'), await seen(from))
  await click('[data-dt2-action="toggle-chat"]')
  await sleep(600)
  // 我们替学习者发的那句话不显示，点开它看里面写了什么
  await page.eval(() => document.querySelector('[data-dt2-chat-col] [data-turn-trigger] button').click())
  await sleep(500)
  check('拿去学：那段回答原样交给了导师，对话里不显示', await page.eval(() => { const col = document.querySelector('[data-dt2-chat-col]'); return col.textContent.includes('Ordinary session mock reply') && !col.innerText.includes('Ordinary session mock reply') }))
  check('学习对话里，回答下面不再放「拿去学」', !(await $('[data-dt2-chat-col] [data-dt2-action="learn-reply"]')))
  await shot('42-learn-course')

  // 右侧栏里打开一个文件
  await click('[data-dt2-action="home"]')
  await plain()
  const press = (pattern) => page.eval((source) => { const el = [...document.querySelectorAll('button,[role="button"],[role="treeitem"],[role="menuitem"],[role="tab"],a')].find((one) => one.getClientRects().length && new RegExp(source, 'i').test((one.getAttribute('aria-label') || one.innerText || '').trim())); el?.click(); return Boolean(el) }, pattern)
  if (!(await press('^(Expand|Open|Show|展开|打开).*(sidebar|侧边栏|右侧|面板|panel)'))) console.log('· 没找到右侧栏的展开按钮')
  await sleep(900)
  await shot('43-right-sidebar')
  await until(async () => { if (await $('[data-dt2-action="learn-file"]')) return true; if (!(await press('^第三章 导数'))) await press('^(Files|文件|Workspace files|工作区文件)'); await sleep(500); return false }, '文件预览上的「学这份」', signal, 20_000)
  await shot('44-learn-file')
  await click('[data-dt2-action="learn-file"]')
  await waitFor('[data-dt2-material="file"]', '主页上带着这个文件')
  check('学这份：题目是文件名', (await $('textarea[name="topic"]')) === '第三章 导数', await $('[data-dt2-material]'))
  from = (await records()).length
  await click('[data-dt2-action="start-topic"]')
  await waitFor('[data-dt2-batch="basics"]', '摸底第一题')
  const next = await page.eval(() => document.querySelector('[data-dt2-root="course"]').dataset.dt2Session)
  check('学这份：课里记着是哪个文件', (await told(next))?.path?.endsWith('/default-workspace/第三章 导数.md') === true, (await told(next))?.path?.split('/').slice(-2).join('/'))
  await shot('45-learn-file-course')
  }
  check('页面没有报错', (await page.eval(() => window.errs.length)) === 0, await page.eval(() => window.errs.join(' ; ')))
} catch (error) { broken = error }
await finish(broken)
