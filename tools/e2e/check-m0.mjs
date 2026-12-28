#!/usr/bin/env node
/**
 * M0 无头 Chrome 验收脚本（基于 CDP，照 t9 capture.mjs 的隔离做法）。
 *
 * 逐条检查 M0 的 5 项宿主接口与 M1 的 3 项新增断言，并将截图与结构化报告写入 `tools/e2e/screenshots/`：
 *   1. 插件加载、`dtutor` per-record 读写（存储根取 `$ROOT/storage-root.txt`）、
 *      预埋坏记录被 backup-and-skip（存在 `corrupt-m0.json.bak.*`）且好记录完好；
 *   2. 学习会话带协议、状态摘要与 `tutor_*` 工具；新开普通会话发一句话后，
 *      `/__mock/records` 确认 `hasProtocol=false`、`hasStateSummary=false` 且 `toolNames` 不含 `tutor_*`；
 *   3. `tutor_ask` 在嵌入对话与宿主原对话里真实可见（`getBoundingClientRect` 非零且
 *      `elementFromPoint` 落在卡片内部）：优先不展开折叠直接校验方案 D（`dtutor-question`
 *      turn 级对话行）；仅在宿主未提供 `uiConversation`、退回 toolview 时才展开折叠并如实记录路径；
 *   4. 学习者在对话里打字作答后被 `capture.ts` 记上，`tutor_judge` 通过并出现可见的 Q2 选择题卡片；
 *   5. 确认 Q2 选项真实可见后点击作答（HTTP），白板显示 Q1 的知识点「还不会」、Q2 的知识点因选择题降级为「部分会」并带降级说明和原话；
 *   6. 学习者在对话里答完 Q1 后，导师下一次请求里的状态摘要写的是 `Answered probe awaiting tutor_judge`
 *      而不是 `Pending unanswered probe`；
 *   7. 测量并记录白板从导师调用 `tutor_ask` 到显示「等你回答」的延迟（毫秒）以及投影推送 `rev` 是否送达；
 *   8. 不带登录 cookie 的写路由返回 401/403；带隔离宿主签发的登录 cookie、不带 Origin 和 `sec-fetch-site`
 *      模拟桌面版转发时，写路由能通过宿主鉴权。
 *
 * 用法：
 *   node tools/e2e/check-m0.mjs --from-log /tmp/dtutor-m0/host.log --mock http://127.0.0.1:18739 --root /tmp/dtutor-m0
 */
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const HERE = dirname(fileURLToPath(import.meta.url))
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

function parseArgs(argv) {
  const opts = {
    url: undefined,
    fromLog: undefined,
    mock: 'http://127.0.0.1:18739',
    root: '/tmp/dtutor-m0',
    out: resolve(HERE, 'screenshots'),
    port: 9335,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--from-log') opts.fromLog = argv[++i]
    else if (arg === '--mock') opts.mock = argv[++i]
    else if (arg === '--root') opts.root = argv[++i]
    else if (arg === '--out') opts.out = resolve(argv[++i])
    else if (arg === '--port') opts.port = Number(argv[++i])
    else if (!arg.startsWith('--') && !opts.url) opts.url = arg
    else throw new Error(`unknown argument: ${arg}`)
  }
  return opts
}

async function urlFromLog(logPath) {
  const text = (await readFile(logPath, 'utf8')).replace(/\x1b\[[0-9;]*m/g, '')
  const lines = text.split(/\r?\n/).filter((line) => line.includes('dsh web'))
  for (const line of [...lines].reverse()) {
    const match = line.match(/https?:\/\/[^\s'"<>]+/)
    if (match) return match[0]
  }
  return text.match(/https?:\/\/(?:127\.0\.0\.1|localhost)[^\s'"<>]*token[^\s'"<>]*/)?.[0]
}

const redact = (value) => String(value).replace(/(token=)[^&#\s]+/gi, '$1<redacted>')

class Cdp {
  #socket
  #next = 1
  #pending = new Map()
  #listeners = new Map()

  static async attach(port) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`)
        const targets = await res.json()
        const page = targets.find((t) => t.type === 'page')
        if (page?.webSocketDebuggerUrl) {
          const cdp = new Cdp()
          await cdp.#open(page.webSocketDebuggerUrl)
          return cdp
        }
      } catch {
        // waiting for Chrome
      }
      await sleep(250)
    }
    throw new Error('could not attach to Chrome')
  }

  #open(wsUrl) {
    return new Promise((done, fail) => {
      this.#socket = new WebSocket(wsUrl)
      this.#socket.addEventListener('open', () => done())
      this.#socket.addEventListener('error', fail)
      this.#socket.addEventListener('message', (event) => {
        const msg = JSON.parse(event.data)
        if (msg.id !== undefined) {
          const pending = this.#pending.get(msg.id)
          if (!pending) return
          this.#pending.delete(msg.id)
          clearTimeout(pending.timer)
          if (msg.error) pending.fail(new Error(JSON.stringify(msg.error)))
          else pending.done(msg.result)
          return
        }
        for (const fn of this.#listeners.get(msg.method) ?? []) fn(msg.params)
      })
    })
  }

  on(method, fn) {
    const list = this.#listeners.get(method) ?? []
    list.push(fn)
    this.#listeners.set(method, list)
  }

  send(method, params = {}, timeoutMs = 30_000) {
    const id = this.#next++
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id)
        fail(new Error(`CDP ${method} timed out`))
      }, timeoutMs)
      this.#pending.set(id, { done, fail, timer })
      this.#socket.send(JSON.stringify({ id, method, params }))
    })
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text)
    }
    return res.result?.value
  }

  close() {
    this.#socket?.close()
  }
}

const options = parseArgs(process.argv.slice(2))
const url = options.url ?? (options.fromLog ? await urlFromLog(options.fromLog) : undefined)
if (!url) {
  console.error('usage: node check-m0.mjs <dsh-url> | --from-log <host.log> [--mock url] [--root dir] [--out dir]')
  process.exit(2)
}

await mkdir(options.out, { recursive: true })
const origin = new URL(url).origin

const report = {
  startedAt: new Date().toISOString(),
  url: redact(url),
  isolation: { status: 'pending', evidence: {} },
  checks: {
    '1_storage_per_record_and_backup': { status: 'pending', evidence: {} },
    '2_prompt_gating_and_context': { status: 'pending', evidence: {} },
    '3_toolview_embedded_and_host': { status: 'pending', evidence: {} },
    '4_chat_answer_capture_and_judge': { status: 'pending', evidence: {} },
    '5_card_option_http_answer': { status: 'pending', evidence: {} },
    '6_prestep_answer_in_next_summary': { status: 'pending', evidence: {} },
    '7_board_push_latency': { status: 'pending', evidence: {} },
    '8_host_auth_and_desktop_forward': { status: 'pending', evidence: {} },
  },
  screenshots: [],
  console: [],
  exceptions: [],
}

const chromeProfile = await mkdtemp(join(tmpdir(), 'dtutor-m0-chrome-'))
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${options.port}`,
    `--user-data-dir=${chromeProfile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    '--window-size=1440,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

let cdp
let exitCode = 0

async function waitFor(expression, label, timeoutMs = 25_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      if (await cdp.evaluate(expression)) return true
    } catch {
      // still loading
    }
    await sleep(300)
  }
  throw new Error(`timed out waiting for ${label}`)
}

async function waitForCondition(fn, label, timeoutMs = 25_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const value = await fn()
      if (value) return value
    } catch {
      // retrying
    }
    await sleep(300)
  }
  throw new Error(`timed out waiting for ${label}`)
}

async function shot(file, label) {
  const data = await cdp.send('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(options.out, file), Buffer.from(data.data, 'base64'))
  report.screenshots.push({ file, label })
  console.log(`  [shot] ${file} — ${label}`)
}

async function clickPoint(point) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 })
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 })
}

async function clickSelector(selector) {
  const point = await cdp.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`)
  if (!point) return false
  await clickPoint(point)
  return true
}

/**
 * 检查目标节点是否在屏幕上真实可见：
 *   1. `getBoundingClientRect()` 宽高均大于 0；
 *   2. 中心点位于视口内且 `document.elementFromPoint(cx, cy)` 落在该节点内部。
 */
async function inspectVisibility(selector, { scope = 'any', last = false } = {}) {
  return cdp.evaluate(`(() => {
    const scope = ${JSON.stringify(scope)};
    let root = document;
    if (scope === 'embedded') {
      root = document.querySelector('[data-dt2-chat-col]');
    } else if (scope === 'host') {
      root = [...document.querySelectorAll('[data-conversation-content]')]
        .find((el) => !el.closest('[data-dt2-chat-col]')) ?? null;
    }
    if (!root) return { found: false, visible: false, reason: 'scope-missing' };

    const list = [...root.querySelectorAll(${JSON.stringify(selector)})];
    if (list.length === 0) return { found: false, visible: false, reason: 'not-in-dom' };

    const el = ${last ? 'list[list.length - 1]' : 'list[0]'};
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return { found: true, count: list.length, visible: false, reason: 'hidden-by-style' };
    }

    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    const nonZero = r.width > 0 && r.height > 0;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const inViewport = cx >= 0 && cy >= 0 && cx < window.innerWidth && cy < window.innerHeight;
    const hit = nonZero && inViewport ? document.elementFromPoint(cx, cy) : null;
    const hitInside = Boolean(hit && (hit === el || el.contains(hit)));
    return {
      found: true,
      count: list.length,
      rect: { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) },
      center: { x: cx, y: cy },
      nonZero,
      inViewport,
      hitInside,
      hitTag: hit ? hit.tagName : null,
      visible: nonZero && inViewport && hitInside,
    };
  })()`)
}

/** 查询当前区域里是否已有匹配该正则的可见控件（例如判断第二层「Called tools」是否已露出来）。 */
async function hasVisibleControl(scope, patternSource) {
  return cdp.evaluate(`(() => {
    const scope = ${JSON.stringify(scope)};
    const re = new RegExp(${JSON.stringify(patternSource)}, 'i');
    let root = document;
    if (scope === 'embedded') {
      root = document.querySelector('[data-dt2-chat-col]');
    } else if (scope === 'host') {
      root = [...document.querySelectorAll('[data-conversation-content]')]
        .find((el) => !el.closest('[data-dt2-chat-col]')) ?? null;
    }
    if (!root) return false;
    const norm = (el) => (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
    return [...root.querySelectorAll('button, [role="button"], summary')].some((el) => {
      const text = norm(el);
      if (!text || text.length > 80 || !re.test(text)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
  })()`)
}

/**
 * 退路专用：按需展开 rc.5 的两层折叠（Completed in Ns → Called tools）。
 * 每次点击前先检查目标是否已经可见；若第二层控件已露出，也不再点第一层，避免把已展开的折叠点回去。
 */
async function clickFoldControlsUntilVisible(scope, patternSource, targetSelector) {
  const clicked = []
  for (let pass = 0; pass < 6; pass += 1) {
    const cur = await inspectVisibility(targetSelector, { scope, last: true })
    if (cur.visible) break
    const next = await cdp.evaluate(`(() => {
      const scope = ${JSON.stringify(scope)};
      const re = new RegExp(${JSON.stringify(patternSource)}, 'i');
      let root = document;
      if (scope === 'embedded') {
        root = document.querySelector('[data-dt2-chat-col]');
      } else if (scope === 'host') {
        root = [...document.querySelectorAll('[data-conversation-content]')]
          .find((el) => !el.closest('[data-dt2-chat-col]')) ?? null;
      }
      if (!root) return null;

      const norm = (el) => (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
      const isExpandable = (el) => {
        if (!el || el.dataset?.dt2E2eExpanded === '1') return false;
        if (el.getAttribute('aria-expanded') === 'true') return false;
        if (el.closest('details[open]')) return false;
        const text = norm(el);
        if (!text || text.length > 80 || !re.test(text)) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };

      let candidates = [...root.querySelectorAll('button, [role="button"], summary')].filter(isExpandable);
      if (candidates.length === 0) {
        candidates = [...root.querySelectorAll('*')]
          .filter((el) => isExpandable(el) && ![...el.children].some((child) => re.test(norm(child))))
          .map((el) => el.closest('button, [role="button"], summary') ?? el)
          .filter((el, idx, arr) => arr.indexOf(el) === idx && el.dataset?.dt2E2eExpanded !== '1');
      }
      if (candidates.length === 0) return null;

      const target = candidates[candidates.length - 1];
      target.dataset.dt2E2eExpanded = '1';
      target.scrollIntoView({ block: 'center', inline: 'center' });
      const r = target.getBoundingClientRect();
      return { text: norm(target), x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`)
    if (!next) break
    await clickPoint(next)
    clicked.push(next.text)
    await sleep(450)
  }
  return clicked
}

async function expandToolFoldsIfNeeded(scope, targetSelector) {
  const before = await inspectVisibility(targetSelector, { scope, last: true })
  if (before.visible) return { layer1: [], layer2: [] }

  const layer2Pattern = 'Called\\s+(?:\\d+\\s+)?tools?\\b|调用(?:了\\s*\\d+\\s*个)?工具'
  const layer2AlreadyVisible = await hasVisibleControl(scope, layer2Pattern)
  const layer1 = layer2AlreadyVisible
    ? []
    : await clickFoldControlsUntilVisible(scope, 'Completed in\\b|已完成|耗时', targetSelector)
  const layer2 = await clickFoldControlsUntilVisible(scope, layer2Pattern, targetSelector)
  return { layer1, layer2 }
}

/**
 * 定位问题卡片（或指定选项按钮）并核验真实可见性：
 *   1. 优先不展开任何折叠，直接检查方案 D 的 `dtutor-question` 对话行（`data-dt2-question-card="turn-row"`）；
 *   2. 仅当方案 D 对话行未挂载（宿主未暴露 `uiConversation`，退回 `tool.call.toolview`）时，
 *      才检查 `data-dt2-question-card="toolview"` 并按需展开折叠；并在结果中明确标出走了哪条路径。
 */
async function locateQuestionCard(scope, { optionIndex = null } = {}) {
  const turnCardSel = '[data-dt2-question-card="turn-row"]'
  const turnTargetSel = optionIndex === null ? turnCardSel : `${turnCardSel} [data-dt2-option="${optionIndex}"]`
  const turnCardVis = await inspectVisibility(turnCardSel, { scope, last: true })
  const turnTargetVis = optionIndex === null ? turnCardVis : await inspectVisibility(turnTargetSel, { scope, last: true })

  if (turnCardVis.visible && turnTargetVis.visible) {
    return {
      path: 'turn-row',
      collapsedByDefault: false,
      note: '方案 D 生效（groupTree="turn"）：回合结束后无需展开折叠，问题卡片直接可见',
      expanded: { layer1: [], layer2: [] },
      cardVisibility: turnCardVis,
      targetVisibility: turnTargetVis,
    }
  }

  // 若 turn-row 节点已挂载但不可见，说明方案 D 本身未达到可见预期，不静默转退路掩盖
  if (turnCardVis.found) {
    return {
      path: 'turn-row-not-visible',
      collapsedByDefault: true,
      note: '方案 D 对话行已挂载但当前不可见（未展开任何折叠）',
      expanded: { layer1: [], layer2: [] },
      cardVisibility: turnCardVis,
      targetVisibility: turnTargetVis,
    }
  }

  // 退路：未拿到 uiConversation 时，使用 tool.call.toolview 的完整卡片
  const fbCardSel = '[data-dt2-question-card="toolview"]'
  const fbTargetSel = optionIndex === null ? fbCardSel : `${fbCardSel} [data-dt2-option="${optionIndex}"]`
  const beforeExpand = await inspectVisibility(fbTargetSel, { scope, last: true })
  const expanded = beforeExpand.visible ? { layer1: [], layer2: [] } : await expandToolFoldsIfNeeded(scope, fbTargetSel)
  const fbCardAfter = await inspectVisibility(fbCardSel, { scope, last: true })
  const fbTargetAfter = optionIndex === null ? fbCardAfter : await inspectVisibility(fbTargetSel, { scope, last: true })

  return {
    path: 'fallback-toolview',
    collapsedByDefault: !beforeExpand.visible,
    note: beforeExpand.visible
      ? '退回 toolview 路径（未拿到 uiConversation）：卡片已处于展开可见状态，未重复点击折叠'
      : '退回 toolview 路径（未拿到 uiConversation）：卡片默认被折叠，需展开两层（Completed in Ns → Called tools）',
    beforeExpand,
    expanded,
    cardVisibility: fbCardAfter,
    targetVisibility: fbTargetAfter,
  }
}

async function dismissPreviewNotice() {
  for (let tries = 0; tries < 3; tries += 1) {
    const point = await cdp.evaluate(`(() => {
      const btn = [...document.querySelectorAll('[role="dialog"] button, [role="alertdialog"] button')]
        .find((el) => el.textContent.trim() === 'Continue' || el.textContent.trim() === '继续');
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`)
    if (!point) return
    await clickPoint(point)
    await sleep(800)
  }
}

async function pressEnter() {
  const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key, text: '\r', unmodifiedText: '\r' })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key })
}

async function focusHostComposer() {
  return cdp.evaluate(`(() => {
    const host = [...document.querySelectorAll('[data-conversation-content]')]
      .find((el) => !el.closest('[data-dt2-chat-col]')) ?? document;
    const ed = host.querySelector('[contenteditable="true"][role="textbox"]') ?? host.querySelector('[contenteditable="true"]');
    if (!ed) return false;
    ed.focus();
    return true;
  })()`)
}

async function currentHostSessionId() {
  return cdp.evaluate(`(() => {
    const host = [...document.querySelectorAll('[data-conversation-content]')]
      .find((el) => !el.closest('[data-dt2-chat-col]'));
    return host ? (host.getAttribute('data-conversation-session') || '') : '';
  })()`)
}

async function fetchMockRecords() {
  const res = await fetch(`${options.mock}/__mock/records`)
  return res.json()
}

async function inspectStorageGoals() {
  const storageRoot = (await readFile(join(options.root, 'storage-root.txt'), 'utf8')).trim()
  const goalsDir = join(storageRoot, 'dtutor', 'goals')
  const files = await readdir(goalsDir)
  const backupFiles = files.filter((f) => f.startsWith('corrupt-m0.json.bak.'))
  const corruptStillPresent = files.includes('corrupt-m0.json')
  const goodGoalFiles = files.filter((f) => f.endsWith('.json') && !f.startsWith('corrupt-m0'))
  let goodRecordValid = false
  if (goodGoalFiles.length > 0) {
    try {
      const parsed = JSON.parse(await readFile(join(goalsDir, goodGoalFiles[0]), 'utf8'))
      goodRecordValid = parsed?.version === 1 && typeof parsed?.record?.id === 'string'
    } catch {
      goodRecordValid = false
    }
  }
  return { storageRoot, goalsDir, backupFiles, corruptStillPresent, goodGoalFiles, goodRecordValid }
}

async function readJsonSafe(res) {
  const raw = await res.text()
  try {
    return JSON.parse(raw)
  } catch {
    return { raw }
  }
}

try {
  // Check 8（前半）：不带登录 cookie 访问插件读写路由应被宿主鉴权拒绝（401 或 403）
  const unauthPostRes = await fetch(`${origin}/diagnostic-tutor/api/probes/answer`, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId: 'sess-unauth', probeId: 'p-1', text: 'unauthenticated' }),
  })
  const unauthPostJson = await readJsonSafe(unauthPostRes)
  const unauthGetRes = await fetch(`${origin}/diagnostic-tutor/api/goal?sessionId=nonexistent`, {
    headers: { accept: 'application/json' },
  })
  const unauthGetJson = await readJsonSafe(unauthGetRes)

  // Check 1（启动阶段）：坏记录已改名备份并跳过
  let bootStorage = null
  try {
    bootStorage = await inspectStorageGoals()
  } catch (err) {
    bootStorage = { error: String(err) }
  }

  cdp = await Cdp.attach(options.port)
  cdp.on('Runtime.consoleAPICalled', (ev) => {
    const text = (ev.args ?? []).map((a) => a.value ?? a.description ?? a.type).join(' ')
    if (ev.type === 'error' || ev.type === 'warning') report.console.push({ type: ev.type, text: redact(text).slice(0, 1200) })
  })
  cdp.on('Runtime.exceptionThrown', (ev) => {
    report.exceptions.push(redact(ev.exceptionDetails?.exception?.description ?? ev.exceptionDetails?.text ?? 'exception').slice(0, 1200))
  })
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Network.enable')
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
  await cdp.send('Page.navigate', { url })

  await waitFor('!!document.querySelector("[data-conversation-content]")', 'host conversation shell', 60_000)
  await sleep(1500)
  await dismissPreviewNotice()

  // 从已登录的隔离浏览器取出宿主签发的 cookie（退路：用 launch token 换 cookie），不落盘具体值
  const { cookies = [] } = await cdp.send('Network.getCookies', { urls: [origin] })
  let cookieNames = cookies.map((c) => c.name)
  let authCookie = cookies.map((c) => `${c.name}=${c.value}`).join('; ')
  if (!authCookie) {
    const exchange = await fetch(url, { redirect: 'manual' })
    const setCookies = typeof exchange.headers.getSetCookie === 'function' ? exchange.headers.getSetCookie() : []
    const pairs = setCookies.map((line) => line.split(';')[0]?.trim()).filter(Boolean)
    authCookie = pairs.join('; ')
    cookieNames = pairs.map((pair) => pair.split('=')[0])
  }

  // Check 1（API 读路由，仅带宿主 cookie、不带 Origin / sec-fetch-site，顺带验证桌面版转发读路由）
  const apiRes = await fetch(`${origin}/diagnostic-tutor/api/goal?sessionId=nonexistent`, {
    headers: { accept: 'application/json', ...(authCookie ? { cookie: authCookie } : {}) },
  })
  const apiJson = await readJsonSafe(apiRes)

  // 宿主的「预览版说明」弹窗出现得早晚不定，出现了就关掉
  await cdp.evaluate(`void setInterval(() => [...document.querySelectorAll('[role="dialog"] button')]
    .find((el) => /^(Continue|继续)$/.test(el.textContent.trim()))?.click(), 150)`)

  // 打开左栏插件主面板
  const openedPanel = await cdp.evaluate(`(() => {
    const btn = [...document.querySelectorAll('button, [role="button"]')]
      .find((el) => /^(Learn|学习)$/.test((el.getAttribute('aria-label') || el.textContent || el.title || '').trim()));
    if (!btn) return false;
    btn.click();
    return true;
  })()`)
  if (!openedPanel) throw new Error('could not find the Learn sidebar button')
  await waitFor('!!document.querySelector("[data-dt2-root=home] [data-dt2-form=new-topic]")', 'home page', 15_000)
  await sleep(800)
  await shot('01-embedded-intake.png', '主页初始表单')

  // Check 7（探针）：在点「开始」前挂接 MutationObserver，精确记录白板出现「等你回答」的毫秒时间与投影 rev 变化
  await cdp.evaluate(`(() => {
    const state = { pendingSeenAt: null, pendingProbeId: null, lastRev: null, revs: [] };
    const inspect = () => {
      const revEl = document.querySelector('[data-dt2-board-rev]');
      if (revEl) {
        const rev = revEl.getAttribute('data-dt2-board-rev');
        if (rev !== null && rev !== '' && rev !== state.lastRev) {
          state.lastRev = rev;
          state.revs.push({ rev, at: Date.now() });
        }
      }
      if (state.pendingSeenAt === null) {
        const pendingEl = document.querySelector('[data-dt2-board="embedded"] [data-dt2-pending]');
        if (pendingEl) {
          state.pendingSeenAt = Date.now();
          state.pendingProbeId = pendingEl.getAttribute('data-dt2-pending');
        }
      }
    };
    inspect();
    const observer = new MutationObserver(inspect);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-dt2-board-rev', 'data-dt2-pending'],
    });
    window.__dt2PushProbe = { state, observer };
  })()`)

  // 提交目标，启动诊断（intake -> map -> ask Q1 -> 助手结束回合）
  await cdp.evaluate(`(() => {
    const input = document.querySelector('[data-dt2-form="new-topic"] [name="topic"]');
    if (!input) throw new Error('goal input missing');
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set;
    setter.call(input, 'Learn HTTP caching');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    // 主页现在只开课程；这里验证的是老的复习考试，让开始请求改走它的接口
    const real = window.fetch;
    window.fetch = (url, init) => {
      if (!String(url).endsWith('/course/start')) return real(url, init);
      window.fetch = real;
      const { sessionId, topic, locale } = JSON.parse(init.body);
      return real(String(url).replace('course/start', 'api/start'), { ...init, body: JSON.stringify({ sessionId, goal: topic, locale }) });
    };
  })()`)
  await sleep(200)
  await clickSelector('[data-dt2-action="start-topic"]')
  await waitFor('!!document.querySelector("[data-dt2-root=embedded][data-dt2-shown=review]")', 'embedded whiteboard shell', 30_000)

  // 等待 Q1 回合结束（助手回复出现，回合收尾完成）
  await waitFor(
    `(() => {
      const col = document.querySelector('[data-dt2-chat-col]');
      return Boolean(col && /Please answer the question card above/i.test(col.innerText || ''));
    })()`,
    'Q1 turn settled in embedded chat',
    35_000,
  )
  await waitFor(
    'Boolean(document.querySelector("[data-dt2-board=embedded] [data-dt2-pending]"))',
    'Q1 pending banner on whiteboard',
    15_000,
  )
  await sleep(900)

  // Check 7：结算从导师调用 tutor_ask 到白板显示「等你回答」的延迟（毫秒，不卡阈值）及投影 rev 送达情况
  const pushProbe = await cdp.evaluate(`(() => {
    const p = window.__dt2PushProbe;
    if (!p) return null;
    p.observer.disconnect();
    delete window.__dt2PushProbe;
    return p.state;
  })()`)
  const afterQ1StartMock = await fetchMockRecords()
  const q1Records = afterQ1StartMock.records ?? []
  const q1AskRecord = q1Records.find((r) => r.action?.kind === 'tool' && r.action?.name === 'tutor_ask') ?? null
  const q1PostAskRecord = q1AskRecord
    ? (q1Records.find((r) => r.hasProtocol === true && (Number(r.seq) || 0) > (Number(q1AskRecord.seq) || 0)) ?? null)
    : null
  const askModelResponseAt = q1AskRecord?.at ? Date.parse(q1AskRecord.at) : null
  const askToolResultAt = q1PostAskRecord?.at ? Date.parse(q1PostAskRecord.at) : null
  const boardPendingShownAt = pushProbe?.pendingSeenAt ?? null
  const latencyFromAskCallMs =
    boardPendingShownAt !== null && askModelResponseAt !== null ? boardPendingShownAt - askModelResponseAt : null
  const latencyFromToolResultMs =
    boardPendingShownAt !== null && askToolResultAt !== null ? boardPendingShownAt - askToolResultAt : null
  const observedRevs = Array.isArray(pushProbe?.revs) ? pushProbe.revs : []
  const projectionDelivered = observedRevs.some((entry) => Number(entry.rev) > 0)
  report.checks['7_board_push_latency'] = {
    status:
      boardPendingShownAt !== null && latencyFromAskCallMs !== null && Number.isFinite(latencyFromAskCallMs)
        ? 'confirmed'
        : 'failed',
    evidence: {
      pendingProbeId: pushProbe?.pendingProbeId ?? null,
      askModelResponseAt: q1AskRecord?.at ?? null,
      askToolResultAt: q1PostAskRecord?.at ?? null,
      boardPendingShownAt: boardPendingShownAt !== null ? new Date(boardPendingShownAt).toISOString() : null,
      latencyFromAskCallMs,
      latencyFromToolResultMs,
      projectionDelivered,
      observedRevs,
    },
  }

  // Check 3a：嵌入对话里的 Q1 卡片可见性（不展开折叠优先断言方案 D，未拿到 uiConversation 才走退路）
  const embeddedQ1 = await locateQuestionCard('embedded')
  await sleep(300)
  await shot('02-embedded-q1-card.png', `嵌入布局 Q1 问题卡片（路径：${embeddedQ1.path}）`)

  // Check 3b：切回宿主原对话校验同一 Q1 卡片可见性
  await clickSelector('[data-dt2-action="return-chat"]')
  await waitFor(
    `(() => {
      const host = [...document.querySelectorAll('[data-conversation-content]')].find((el) => !el.closest('[data-dt2-chat-col]'));
      return Boolean(host && /Please answer the question card above/i.test(host.innerText || ''));
    })()`,
    'host chat with Q1 turn',
    15_000,
  )
  await sleep(900)

  const hostQ1 = await locateQuestionCard('host')
  await sleep(300)
  await shot('03-host-q1-card.png', `宿主原对话 Q1 问题卡片（路径：${hostQ1.path}）`)

  report.checks['3_toolview_embedded_and_host'] = {
    status: embeddedQ1.targetVisibility.visible && hostQ1.targetVisibility.visible ? 'confirmed' : 'failed',
    evidence: {
      path: embeddedQ1.path === hostQ1.path ? embeddedQ1.path : `${embeddedQ1.path}/${hostQ1.path}`,
      collapsedByDefault: embeddedQ1.collapsedByDefault || hostQ1.collapsedByDefault,
      note: embeddedQ1.note,
      embedded: embeddedQ1,
      host: hostQ1,
      embeddedShot: '02-embedded-q1-card.png',
      hostShot: '03-host-q1-card.png',
    },
  }

  // Check 4：在宿主对话里打字回答 Q1 -> capture.ts 在 pre-step 捕获 -> tutor_judge 通过 -> 出 Q2 选择题
  const beforeQ1AnswerMock = await fetchMockRecords()
  const beforeQ1AnswerSeq = (beforeQ1AnswerMock.records ?? []).reduce((max, r) => Math.max(max, Number(r.seq) || 0), 0)

  if (!(await focusHostComposer())) throw new Error('host chat composer not focusable')
  await cdp.send('Input.insertText', { text: 'It tells the browser to reuse the cached response for 60 seconds without revalidating.' })
  await sleep(300)
  await pressEnter()

  await waitFor(
    `(() => {
      const host = [...document.querySelectorAll('[data-conversation-content]')].find((el) => !el.closest('[data-dt2-chat-col]'));
      return Boolean(host && /Please pick an option on the question card above/i.test(host.innerText || ''));
    })()`,
    'Q2 turn settled in host chat',
    35_000,
  )
  await sleep(900)

  // Check 6：学习者在对话里答完 Q1 后，导师下一次请求的状态摘要写的是「Answered probe awaiting tutor_judge」而非「Pending unanswered probe」
  const afterQ1AnswerMock = await fetchMockRecords()
  const postQ1AnswerReq =
    (afterQ1AnswerMock.records ?? []).find((r) => r.hasProtocol === true && (Number(r.seq) || 0) > beforeQ1AnswerSeq) ?? null
  const postQ1Snap = typeof postQ1AnswerReq?.latestStateSnapshot === 'string' ? postQ1AnswerReq.latestStateSnapshot : ''
  const markerIdx = postQ1Snap.indexOf('[Diagnostic Tutor State]')
  const stateSummaryExcerpt = markerIdx >= 0 ? postQ1Snap.slice(markerIdx, markerIdx + 900) : postQ1Snap.slice(-900)
  const hasAnsweredAwaitingJudge = postQ1Snap.includes('Answered probe awaiting tutor_judge')
  const hasPendingUnanswered = postQ1Snap.includes('Pending unanswered probe')
  report.checks['6_prestep_answer_in_next_summary'] = {
    status: postQ1AnswerReq && hasAnsweredAwaitingJudge && !hasPendingUnanswered ? 'confirmed' : 'failed',
    evidence: {
      reqSeq: postQ1AnswerReq?.seq ?? null,
      action: postQ1AnswerReq?.action ?? null,
      hasAnsweredAwaitingJudge,
      hasPendingUnanswered,
      stateSummaryExcerpt,
    },
  }

  const hostQ2 = await locateQuestionCard('host', { optionIndex: 0 })
  await sleep(300)
  await shot('04-after-chat-answer-q2-card.png', `聊天回答 Q1 后出现 Q2 选择题卡片（路径：${hostQ2.path}）`)

  report.checks['4_chat_answer_capture_and_judge'] = {
    status: hostQ2.cardVisibility.visible && hostQ2.targetVisibility.visible ? 'confirmed' : 'failed',
    evidence: {
      path: hostQ2.path,
      collapsedByDefault: hostQ2.collapsedByDefault,
      note: hostQ2.note,
      q2: hostQ2,
      shot: '04-after-chat-answer-q2-card.png',
    },
  }

  // Check 5：确认 Q2 选项 0 真实可见后点击（走 HTTP /probes/answer -> 唤醒导师 judge Q2）
  const optionCheck = hostQ2.targetVisibility.visible ? hostQ2 : await locateQuestionCard('host', { optionIndex: 0 })
  let boardState = null
  if (optionCheck.targetVisibility.visible) {
    await clickPoint(optionCheck.targetVisibility.center)
    await sleep(3000)

    // 切回嵌入白板：Q1 判 gap；Q2 选择题判 solid 会被降级存成 partial，并显示降级说明和原话
    await cdp.evaluate(`(() => {
      const btn = [...document.querySelectorAll('button, [role="button"]')]
        .find((el) => /^(Learn|学习)$/.test((el.getAttribute('aria-label') || el.textContent || el.title || '').trim()));
      btn?.click();
    })()`)
    await waitFor(
      'Boolean(document.querySelector(\'[data-dt2-node="http-requests"][data-dt2-node-status="gap"]\') && document.querySelector(\'[data-dt2-node="saved-copy"][data-dt2-node-status="partial"]\'))',
      'Q1 gap and Q2 choice downgraded to partial on whiteboard',
      30_000,
    )
    // 答题时白板只留题目和地图，点地图上的知识点看问答
    await clickSelector('[data-dt2-node="saved-copy"]')
    await waitFor('Boolean(document.querySelector("[data-dt2-map-panel=concept] [data-dt2-evidence-answer]"))', 'saved-copy panel', 5_000)
    boardState = await cdp.evaluate(`(() => {
      const node = document.querySelector('[data-dt2-node="saved-copy"]');
      const card = document.querySelector('[data-dt2-map-panel="concept"]');
      return {
        q1Gap: Boolean(document.querySelector('[data-dt2-node="http-requests"][data-dt2-node-status="gap"]')),
        q2Partial: node?.getAttribute('data-dt2-node-status') === 'partial',
        q2DowngradeNote: Boolean(card?.querySelector('[data-dt2-choice-downgraded]')),
        q2Quote: (card?.querySelector('[data-dt2-evidence-answer]')?.textContent || '').trim(),
        shownCount: document.querySelectorAll('[data-dt2-node-status=shown]').length,
      };
    })()`)
    await sleep(800)
    await shot('05-after-card-answer-board.png', '卡片选项作答后：白板显示 Q1 还不会、Q2 选择题降级为部分会及原话')
  }

  report.checks['5_card_option_http_answer'] = {
    status: optionCheck.targetVisibility.visible && boardState?.q1Gap && boardState?.q2Partial && boardState?.q2DowngradeNote && boardState?.q2Quote && boardState?.shownCount === 0 ? 'confirmed' : 'failed',
    evidence: {
      path: optionCheck.path,
      collapsedByDefault: optionCheck.collapsedByDefault,
      note: optionCheck.note,
      optionVisibility: optionCheck.targetVisibility,
      expanded: optionCheck.expanded,
      boardState,
      shot: optionCheck.targetVisibility.visible ? '05-after-card-answer-board.png' : null,
    },
  }

  // Check 1（完整核验）：`$ROOT/storage-root.txt` 下的 `dtutor/goals/` 同时存在 `.bak.*` 备份与完好的目标记录
  let finalStorage = null
  try {
    finalStorage = await inspectStorageGoals()
  } catch (err) {
    finalStorage = { error: String(err) }
  }
  const storageOk =
    apiRes.ok &&
    apiJson.ok === true &&
    Array.isArray(finalStorage?.backupFiles) &&
    finalStorage.backupFiles.length > 0 &&
    finalStorage.corruptStillPresent === false &&
    Array.isArray(finalStorage?.goodGoalFiles) &&
    finalStorage.goodGoalFiles.length > 0 &&
    finalStorage.goodRecordValid === true
  report.checks['1_storage_per_record_and_backup'] = {
    status: storageOk ? 'confirmed' : 'failed',
    evidence: {
      httpStatus: apiRes.status,
      apiJson,
      bootStorage,
      finalStorage,
    },
  }

  // Check 2：新开普通会话发一句话，核验假模型 `/__mock/records` 的协议、状态摘要与工具列表门控
  await clickSelector('[data-dt2-action="return-chat"]')
  await waitFor(
    '!![...document.querySelectorAll("[data-conversation-content]")].find((el) => !el.closest("[data-dt2-chat-col]"))',
    'return to host chat before creating ordinary session',
    15_000,
  )
  await sleep(600)

  const learningSessionId = await currentHostSessionId()
  const composerPolicyLabel = await cdp.evaluate(`(() => {
    const btn = [...document.querySelectorAll('button, [role="button"]')]
      .find((el) => /Read[- ]?Only|Workspace Write|Full Access|只读|工作区可写/i.test((el.innerText || el.textContent || '').trim()));
    return btn ? (btn.innerText || btn.textContent || '').replace(/\\s+/g, ' ').trim() : null;
  })()`)
  const beforeOrdinary = await fetchMockRecords()
  const beforeOrdinarySeq = (beforeOrdinary.records ?? []).reduce((max, r) => Math.max(max, Number(r.seq) || 0), 0)

  const newSessionPoint = await cdp.evaluate(`(() => {
    const btn = [...document.querySelectorAll('button, [role="button"]')]
      .find((el) => {
        const aria = (el.getAttribute('aria-label') || '').trim();
        const text = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
        return /^(New session|新建对话|新会话)$/i.test(aria) || /^(New Session|新建对话|新会话)/i.test(text);
      });
    if (!btn) return null;
    btn.scrollIntoView({ block: 'center', inline: 'center' });
    const r = btn.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`)
  if (!newSessionPoint) throw new Error('could not find New Session button in sidebar')
  await clickPoint(newSessionPoint)

  await waitForCondition(async () => {
    const state = await cdp.evaluate(`(() => {
      const host = [...document.querySelectorAll('[data-conversation-content]')]
        .find((el) => !el.closest('[data-dt2-chat-col]'));
      if (!host) return null;
      return {
        session: host.getAttribute('data-conversation-session') || '',
        phase: host.getAttribute('data-content-phase') || '',
      };
    })()`)
    return Boolean(state && ((state.session && state.session !== learningSessionId) || state.phase === 'hero'))
  }, 'new ordinary session opened', 15_000)
  const ordinarySessionId = await currentHostSessionId()
  await sleep(600)

  if (!(await focusHostComposer())) throw new Error('ordinary session composer not focusable')
  await cdp.send('Input.insertText', { text: 'Hello ordinary session check' })
  await sleep(300)
  await pressEnter()

  await waitForCondition(async () => {
    const data = await fetchMockRecords()
    return (data.records ?? []).some((r) => (Number(r.seq) || 0) > beforeOrdinarySeq)
  }, 'ordinary session request logged by mock model', 25_000)
  await waitFor(
    `(() => {
      const host = [...document.querySelectorAll('[data-conversation-content]')].find((el) => !el.closest('[data-dt2-chat-col]'));
      return Boolean(host && /Ordinary session mock reply/i.test(host.innerText || ''));
    })()`,
    'ordinary session reply rendered',
    20_000,
  )
  await sleep(500)
  await shot('06-ordinary-session.png', '新开普通会话发消息：不带导师协议与 tutor_* 工具')

  const mockData = await fetchMockRecords()
  const allRecords = mockData.records ?? []
  const learningReqs = allRecords.filter((r) => r.hasProtocol === true)
  const ordinaryReqs = allRecords.filter((r) => (Number(r.seq) || 0) > beforeOrdinarySeq)
  const ordinaryToolNames = [...new Set(ordinaryReqs.flatMap((r) => r.toolNames ?? []))]
  const leakedTutorTools = ordinaryToolNames.filter((name) => name.startsWith('tutor_'))
  const learningHasState = learningReqs.length > 0 && learningReqs.every((r) => r.hasStateSummary === true)
  const learningHasTutorTools = learningReqs.length > 0 && learningReqs.every((r) => (r.toolNames ?? []).some((n) => n.startsWith('tutor_')))
  const ordinaryClean =
    ordinaryReqs.length > 0 &&
    ordinaryReqs.every((r) => r.hasProtocol === false && r.hasStateSummary === false) &&
    leakedTutorTools.length === 0

  report.checks['2_prompt_gating_and_context'] = {
    status: learningHasState && learningHasTutorTools && ordinaryClean ? 'confirmed' : 'failed',
    evidence: {
      learningSessionId,
      ordinarySessionId,
      totalRequests: mockData.count,
      learningRequestCount: learningReqs.length,
      ordinaryRequestCount: ordinaryReqs.length,
      learningHasState,
      learningHasTutorTools,
      ordinaryClean,
      ordinaryToolNames,
      leakedTutorTools,
      shot: '06-ordinary-session.png',
    },
  }

  // Check 8（后半）：用隔离宿主签发的登录 cookie，不带 Origin 与 sec-fetch-site，模拟桌面版 forwardWebRequest 调写路由
  const desktopEndWriteRes = learningSessionId
    ? await fetch(`${origin}/diagnostic-tutor/api/diagnosis/end`, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(authCookie ? { cookie: authCookie } : {}),
        },
        body: JSON.stringify({ sessionId: learningSessionId }),
      })
    : null
  const desktopEndWriteJson = desktopEndWriteRes ? await readJsonSafe(desktopEndWriteRes) : null

  const desktopProbeWriteRes = learningSessionId
    ? await fetch(`${origin}/diagnostic-tutor/api/probes/answer`, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(authCookie ? { cookie: authCookie } : {}),
        },
        body: JSON.stringify({
          sessionId: learningSessionId,
          probeId: 'p-nonexistent-desktop-check',
          text: 'desktop-forward-check',
        }),
      })
    : null
  const desktopProbeWriteJson = desktopProbeWriteRes ? await readJsonSafe(desktopProbeWriteRes) : null

  const unauthPostRejected = unauthPostRes.status === 401 || unauthPostRes.status === 403
  const unauthGetRejected = unauthGetRes.status === 401 || unauthGetRes.status === 403
  const desktopWritePassed =
    Boolean(authCookie) &&
    apiRes.status === 200 &&
    desktopEndWriteRes?.status === 200 &&
    desktopEndWriteJson?.ok === true &&
    desktopProbeWriteRes?.status === 404
  report.checks['8_host_auth_and_desktop_forward'] = {
    status: unauthPostRejected && unauthGetRejected && desktopWritePassed ? 'confirmed' : 'failed',
    evidence: {
      unauthPostStatus: unauthPostRes.status,
      unauthPostError: unauthPostJson?.error ?? null,
      unauthGetStatus: unauthGetRes.status,
      unauthGetError: unauthGetJson?.error ?? null,
      hasAuthCookie: Boolean(authCookie),
      cookieNames,
      desktopGetStatus: apiRes.status,
      desktopEndWriteStatus: desktopEndWriteRes?.status ?? null,
      desktopEndWriteOk: desktopEndWriteJson?.ok === true,
      desktopProbeWriteStatus: desktopProbeWriteRes?.status ?? null,
      desktopProbeWriteError: desktopProbeWriteJson?.error ?? null,
    },
  }

  // 隔离硬断言：假模型记录里每个 latestStateSnapshot 的 Current working directory 必须落在 --root 下
  const resolvedRoot = resolve(options.root)
  const realRoot = await realpath(resolvedRoot).catch(() => null)
  const allowedPrefixes = [...new Set([resolvedRoot, ...(realRoot ? [realRoot] : [])])]
  const isUnderRoot = (dir) => allowedPrefixes.some((prefix) => dir === prefix || dir.startsWith(`${prefix}/`))

  const snapshotRecords = allRecords.filter(
    (r) => typeof r.latestStateSnapshot === 'string' && r.latestStateSnapshot.length > 0,
  )
  const snapshotFindings = snapshotRecords.map((r) => {
    const snap = r.latestStateSnapshot
    const cwdMatch = snap.match(/Current working directory\s*:\s*([^\r\n]+)/i)
    const cwd = cwdMatch ? cwdMatch[1].trim().replace(/^['"`]|['"`]$/g, '') : null
    const policyMatch =
      snap.match(/(?:permission\s*mode|file\s*policy|sandbox\s*(?:mode|policy)|access\s*mode|policy)\s*:\s*([^\r\n]+)/i) ??
      snap.match(/\b(read-only|workspace-write|full-access)\b/i)
    const policy = policyMatch ? policyMatch[1].trim() : null
    return {
      seq: r.seq,
      cwd,
      underRoot: Boolean(cwd && isUnderRoot(cwd)),
      policy,
    }
  })
  const observedCwds = [...new Set(snapshotFindings.map((f) => f.cwd).filter(Boolean))]
  const observedPolicies = [...new Set(snapshotFindings.map((f) => f.policy).filter(Boolean))]
  const missingCwdSeqs = snapshotFindings.filter((f) => !f.cwd).map((f) => f.seq)
  const escapedCwds = snapshotFindings.filter((f) => f.cwd && !f.underRoot).map((f) => ({ seq: f.seq, cwd: f.cwd }))
  const isolationOk =
    snapshotFindings.length > 0 && missingCwdSeqs.length === 0 && escapedCwds.length === 0

  report.isolation = {
    status: isolationOk ? 'confirmed' : 'failed',
    evidence: {
      root: resolvedRoot,
      allowedPrefixes,
      snapshotCount: snapshotFindings.length,
      observedCwds,
      observedPolicies,
      composerPolicyLabel,
      missingCwdSeqs,
      escapedCwds,
    },
  }

  const failedChecks = Object.entries(report.checks)
    .filter(([, item]) => item.status !== 'confirmed')
    .map(([name, item]) => `${name}=${item.status}`)
  if (!isolationOk) {
    failedChecks.push(`isolation=failed(cwds=${JSON.stringify(observedCwds)},root=${resolvedRoot})`)
  }
  if (failedChecks.length > 0) {
    console.error(`M0 checks not all confirmed: ${failedChecks.join(', ')}`)
    exitCode = 1
  }
} catch (error) {
  report.fatal = String(error?.stack ?? error)
  console.error(error)
  // 留下中断那一刻的画面，不然只剩一句超时
  await shot('failed.png', '中断时的画面').catch(() => {})
  exitCode = 1
} finally {
  report.finishedAt = new Date().toISOString()
  await writeFile(join(options.out, 'm0-e2e-report.json'), `${JSON.stringify(report, null, 2)}\n`)
  cdp?.close()
  chrome.kill('SIGTERM')
  await sleep(500)
  await rm(chromeProfile, { recursive: true, force: true }).catch(() => {})
  console.log(`report -> ${join(options.out, 'm0-e2e-report.json')}`)
  process.exitCode = exitCode
}
