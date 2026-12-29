/** 预览页：真实的主面板，配假的宿主、假的接口和一段假对话。 */
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import hostTheme from 'virtual:host-theme'
import '../../node_modules/katex/dist/katex.min.css'

import { TutorMainPanel, BOARD_SLOT } from '../../src/client/layout/index.js'
import { StudyBoard } from '../../src/client/study/study-board.js'
import { bindStudyHost, learnFrom, resetStudyForTests } from '../../src/client/study/state.js'
import { resetCourseForTests, showNotes } from '../../src/client/course/state.js'
import { CourseToolCard } from '../../src/client/course/toolcard.js'
import { setLocale } from '../../src/client/text.js'
import type { GoalView } from '../../src/model/derive.js'
import type { LectureView, Segment } from '../../src/model/lecture/types.js'
import { ToolCard } from '../../src/client/lecture/views/toolcard.js'
import { BlueprintCardBody } from '../../src/client/views/blueprint-card.js'
import { QuestionCardBody } from '../../src/client/views/question-card.js'
import { TutorJudgeToolView } from '../../src/client/views/toolviews.js'
import { fakeCourse } from './course.js'
import { activity, lecture, review, SESSION, TOPICS } from './fixtures.js'
import standIn from '../../src/client/ui/art/biology.webp'
import { notes, recall, recallAnswer } from './recall.js'

const query = new URLSearchParams(location.search)
const [place = 'home', kind = ''] = (query.get('s') ?? 'home').split('-')
const dark = query.get('theme') === 'dark'
const root = document.documentElement
root.dataset.theme = dark ? 'dark' : 'light'
if (dark) document.body.dataset.dsDarkTheme = 'dark'
document.head.insertAdjacentHTML('beforeend', `<style>${hostTheme}</style><style>body{background:var(--dsw-alias-bg-base);font-family:var(--dsw-font-family)}</style>`)
if (query.has('still')) document.head.insertAdjacentHTML('beforeend', '<style>*, *::before, *::after { animation-duration: 1ms !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition: none !important; }</style>')
// `wall=图片名`：照 dsh-wallpaper 的做法铺一张壁纸（底色变量改成透明，画垫在最后面）。图片放 WALLS 那个文件夹；写颜色名就是纯色
const wall = query.get('wall')
if (wall) {
  document.body.style.setProperty('--dsw-alias-bg-base', 'transparent')
  document.body.style.setProperty('--dsw-specific-sidebar-fill', 'transparent')
  document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;z-index:-1;background:${/\./.test(wall) ? `url(/walls/${encodeURIComponent(wall)}) center/cover` : wall}"></div>`)
}
if (query.has('glass')) localStorage.setItem('dsh-diagnostic-tutor:glass', query.get('glass') ? 'solid' : 'glass')
else localStorage.removeItem('dsh-diagnostic-tutor:glass')
setLocale(query.get('lang') === 'en' ? 'en' : 'zh')

const mode = place === 'review' ? 'review' : 'teach'
const home = place === 'home'
/** 主页上每个主题点进去各有各的内容，这样能从主页一路点到某一节再回来。 */
const INSIDE: Record<string, string> = { 's-1': 'course-lesson', [SESSION]: 'teach-mid', 's-2': 'review-draft', 's-3': 'teach-end', 's-4': 'review-open', 's-5': 'teach-ready', 's-6': 'teach-ready', 's-8': 'course-long', 's-9': 'course-basics', 's-10': 'course-done', 's-11': 'teach-end', 's-7': 'teach-end' }
let current: string = SESSION
let snapshot = { key: current }
const watching = new Set<() => void>()
/** 一整节写好的课，从头放。`at=段:步` 直接停在那一步。 */
async function lessonFile(): Promise<LectureView> {
  const { topic, parts } = await (await fetch(`/lessons/${query.get('lesson') ?? ''}.json`)).json() as { topic: string; parts: Pick<Segment, 'kind' | 'title' | 'steps' | 'last'>[] }
  const segments = parts.map((part, i): Segment => ({ v: 1, id: `seg-${i + 1}`, sessionId: SESSION, seq: i + 1, createdAt: new Date().toISOString(), ...part, ...(part.steps.some(({ do: action }) => action?.type === 'ask') ? { reply: null, repliedAfter: 1 } : {}) }))
  const [part, step] = (query.get('at') ?? '').split(':').map(Number)
  return { lecture: { ...lecture('ready').lecture, topic, ...(part ? { cursor: { segmentId: `seg-${part}`, step: step ?? 0 } } : {}) }, segments }
}
let teachView: LectureView | null = place !== 'teach' ? null : kind === 'file' ? await lessonFile() : lecture(kind)
let goalView: GoalView | null = place === 'review' && kind !== 'start' ? review(kind) : null
let course = place === 'course' ? fakeCourse(kind || 'route', SESSION, '高等数学：极限和导数', lecture(kind === 'lesson' || kind === 'half' ? 'mid' : 'default')) : null
const topics = course ? [{ ...TOPICS[0]!, sessionId: SESSION }] : home ? (kind === 'empty' ? [] : kind === 'one' ? TOPICS.slice(0, 1) : TOPICS) : [{ ...TOPICS[1]!, mode, title: mode === 'review' ? 'Python 列表' : TOPICS[1]!.title, review: goalView ? { phase: goalView.phase, answered: 5, pending: true } : null, teach: teachView ? TOPICS[1]!.teach : null }]
const agentless = query.has('noagent')
const courses = new Map<string, ReturnType<typeof fakeCourse>>()
function enter(sessionId: string): void {
  current = sessionId
  const [what, state = ''] = (INSIDE[sessionId] ?? '').split('-')
  const title = topics.find((topic) => topic.sessionId === sessionId)?.title ?? ''
  if (what === 'course' && !courses.has(sessionId)) courses.set(sessionId, fakeCourse(state, sessionId, title, lecture('default')))
  course = courses.get(sessionId) ?? null
  teachView = what === 'teach' ? lecture(state) : null
  goalView = what === 'review' ? review(state) : null
  snapshot = { key: sessionId }
  for (const tell of watching) tell()
}
const running = ['empty', 'mapping', 'judging', 'drafting'].includes(kind) && query.get('idle') === null

const realFetch = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const url = new URL(String(input), location.href)
  const path = url.pathname.replace('/diagnostic-tutor/', '')
  const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {}
  await new Promise((resolve) => setTimeout(resolve, 120))
  let reply: Record<string, unknown> = {}
  if (path === 'picture/one') return realFetch(`/pictures/${url.searchParams.get('pick')}.json`).then(async (r) => new Response(JSON.stringify({ ok: true, picture: r.ok && r.headers.get('content-type')?.includes('json') ? await r.json() : { title: 'Sample', by: 'Somebody', license: 'CC BY 4.0', page: 'https://commons.wikimedia.org/', src: standIn } })))
  if (path === 'picture/settings') return new Response(JSON.stringify({ ok: true, on: true }))
  if (path === 'picture/on' || path === 'picture/off') return new Response(JSON.stringify({ ok: true, on: path === 'picture/on' }))
  if (path === 'share/lesson') return new Response('<!DOCTYPE html>', { status: query.has('sharefail') ? 500 : 200 })
  if (path === 'voice/speak') return new Response(null, { status: 502 })
  if (path === 'voice/state') reply = { ready: true }
  else if (path === 'study/topics') reply = { topics }
  else if (path === 'study/update') reply = { current: '0.3.3', latest: query.has('new') ? '0.3.4' : null, phase: init?.method === 'POST' ? 'running' : query.get('new') || 'idle', able: !query.has('byhand') }
  else if (path === 'study/activity') reply = activity(kind)
  else if (path === 'study/recall') reply = body.id ? recallAnswer(String(body.id), body.choice as number | null) : recall(kind)
  else if (path === 'course/notes') reply = course ? notes(course.view(), lecture('facts')) : {}
  else if (path === 'course/notes/save') reply = { path: '学习笔记/高等数学 极限和导数.md' }
  else if (path.startsWith('course/')) { course?.call(path.slice(6), body); reply = { view: course?.view() ?? null, tutorRunning: course?.busy() === true || ['planning', 'draft-busy'].includes(kind) || ['course/answers', 'course/quiz'].includes(path) } }
  else if (path === 'study/arrange') { const at = topics.findIndex(({ sessionId }) => sessionId === body.sessionId); topics[at] = { ...topics[at]!, ...body, ...(body.title === null ? { title: topics[at]!.original ?? topics[at]!.title } : {}) } as typeof topics[number]; reply = { topic: topics[at] } }
  else if (path === 'study/topic' || path === 'study/open') reply = { topic: topics.find(({ sessionId }) => sessionId === (body.sessionId ?? url.searchParams.get('sessionId'))) ?? null }
  else if (path.startsWith('lecture/') && course) reply = { view: lecture(kind === 'lesson' || kind === 'half' ? 'mid' : 'default'), tutorRunning: false }
  else if (path.startsWith('lecture/')) {
    if (path === 'lecture/reply' && teachView) teachView = { ...teachView, segments: teachView.segments.map((s) => (s.id === body.segmentId ? { ...s, reply: body.text as string | null, repliedAfter: 1 } : s)) }
    reply = { view: teachView, tutorRunning: running && !agentless, prompted: !agentless }
  } else if (path === 'api/probes/answer') { goalView = review('judging'); reply = { view: goalView, prompted: true } }
  else if (path.startsWith('api/')) reply = { view: goalView, tutorRunning: running, prompted: true }
  return new Response(JSON.stringify({ ok: true, ...reply }), { headers: { 'content-type': 'application/json' } })
}

bindStudyHost({ currentSession: () => current, isBlank: () => false, canOpen: () => true, openSession: (sessionId: string) => { if (home) enter(sessionId) }, ready: async () => {}, newSession: async () => 'fresh', showPanel: () => {} })
resetStudyForTests({ place: place === 'sample' ? 'sample' : home ? 'home' : 'study', chatOpen: query.has('chat') ? true : query.has('nochat') ? false : null })
resetCourseForTests()
if (query.has('notes')) setTimeout(showNotes, 700)
if (query.has('from')) learnFrom(query.get('from') === 'file' ? { kind: 'file', name: '第三章 导数.pdf', path: '/课本/第三章 导数.pdf' } : { kind: 'chat', name: '为什么 0.1 + 0.2 不等于 0.3', text: '…' }, query.get('from') === 'file' ? '第三章 导数' : '为什么 0.1 + 0.2 不等于 0.3')
const studyWindow = { subscribe: (tell: () => void) => { watching.add(tell); return () => { watching.delete(tell) } }, getSnapshot: () => snapshot, hold: () => ({ sessionId: current }) }

const block = (body: unknown): Record<string, unknown> => ({ phase: 'result', sessionId: SESSION, block: { content: [{ type: 'text', text: JSON.stringify(body) }] } })
const Tool = ({ body }: { body: unknown }): ReactNode => <ToolCard {...block(body) as unknown as Parameters<typeof ToolCard>[0]} onOpen={() => {}} />
/** 复习考试的对话里会出现的几张卡片。 */
const Asked = ({ phase }: { phase: string }): ReactNode => (
  <>
    <TutorJudgeToolView {...block({ ok: true, probeId: 'p-4' }) as unknown as Parameters<typeof TutorJudgeToolView>[0]} />
    {phase === 'diagnosing' && <QuestionCardBody sessionId={SESSION} source="turn-row" phase="result" probeId="p-6" />}
    {phase === 'blueprint-draft' || phase === 'confirmed' ? <BlueprintCardBody sessionId={SESSION} source="turn-row" phase="result" card={{ state: 'saved', rev: 1, goalId: 'g-1', moduleCount: 2, lessonCount: 6, totalMinutes: 260 } as unknown as Parameters<typeof BlueprintCardBody>[0]['card']} onOpenBoard={() => {}} /> : null}
  </>
)
const Chat = (): ReactNode => (
  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 20, gap: 16, fontSize: 14, lineHeight: 1.7, color: 'var(--dsw-alias-label-primary)' }}>
    <div style={{ alignSelf: 'flex-end', maxWidth: '80%', padding: '10px 16px', borderRadius: 20, background: 'var(--dsw-specific-bubble, #edf3fe)' }}>我想学「{topics[0]?.title}」，会一点 Python。</div>
    {mode === 'teach' && <div>好，写在白板上了。听不懂就随时打断我。</div>}
    {teachView?.segments.map((s) => <Tool key={s.id} body={{ ok: true, title: s.title, kind: s.kind }} />)}
    {course && <><CourseToolCard {...block({ ok: true, questionCount: 3 }) as unknown as Parameters<typeof CourseToolCard>[0]} tool="course_ask" onOpen={() => {}} /><CourseToolCard {...block({ ok: true, lessonCount: 6 }) as unknown as Parameters<typeof CourseToolCard>[0]} tool="course_plan" onOpen={() => {}} /></>}
    {goalView && <Asked phase={goalView.phase} />}
    <div style={{ marginTop: 'auto', padding: '14px 16px', borderRadius: 20, boxShadow: 'var(--dsw-elevation-soft, 0 0 0 .5px rgba(0,0,0,.16))', color: 'var(--dsw-alias-label-tertiary)' }}>给 DeepSeek 发送消息</div>
  </div>
)
const renderSlot = (name: string): ReactNode => (name === BOARD_SLOT ? <StudyBoard sessionId={current} variant="embedded" onOpenMirror={() => {}} /> : <Chat />)
const Provider = ({ children }: { children?: ReactNode }): ReactNode => <>{children}</>
const Panel = TutorMainPanel as unknown as (props: Record<string, unknown>) => ReactNode
createRoot(document.getElementById('app')!).render(<Panel window={studyWindow} renderSlot={renderSlot} SessionProvider={Provider} onReturnToChat={() => {}} />)
