/**
 * 界面文案唯一字典（中英双语），语言跟随宿主 `ctx.locale`。
 *
 * - 宿主提供 `ctx.locale.getLocale().active` 与 `locale/change` 事件（rc.5 asar:478021-478044）。
 * - 宿主不可用时（测试或无 locale 服务），回退到浏览器 `navigator.language`。
 * - `ZH` 用 `typeof EN` 强约束，保证中英键一一对齐、零漏翻。
 */
import { useSyncExternalStore } from 'react'

import type { ConceptStatus, DiagnosisCompleteReason, GoalPhase } from '../model/derive.js'
import type { Blueprint, Locale, ProbeKind, Verdict } from '../model/schema.js'
import type { HostLocaleService } from './host-types.js'

const EN = {
  panelLabel: 'Learn',
  mirrorTabTitle: 'Tutor Board',
  chatHeading: 'Tutor Chat',
  chatAsk: 'Ask your tutor…',
  noSession: 'Open or create a conversation to start learning.',
  loading: 'Loading learning state…',
  openMirror: 'Move the board to the sidebar',
  openEmbedded: 'Back to board and chat side by side',
  retry: 'Try again',

  // Intake form
  intakeTitle: 'See how much you already know',
  intakeHint: 'One question at a time, to see what you know and where you’re stuck. Stop whenever you like.',
  goalLabel: 'Topic',
  goalPlaceholder: 'e.g. HTTP caching, linear algebra, financial statements, Python basics…',
  backgroundPlaceholder: 'What you already know or have built',
  backgroundLabel: 'What you already know',
  purposeLabel: 'Why learn this',
  purposePlaceholder: 'Project, interview, coursework, curiosity…',
  targetLevelLabel: 'Target depth',
  targetLevelPlaceholder: 'e.g. get the big picture, apply it confidently at work…',
  timeBudgetLabel: 'Time budget',
  timeBudgetPlaceholder: 'e.g. 30 min/day for 2 weeks',
  startButton: 'Start answering',
  startingButton: 'Getting ready…',
  stepsLabel: 'Where you are',
  stepAnswer: 'Answer',
  stepRoute: 'Set the route',
  stepLearn: 'Start learning',
  notPromptedNote: 'Saved. If the tutor doesn’t reply automatically, send a message in the chat.',

  // Answering
  progressLabel: 'Questions asked: {n} · up to {max}',
  endDiagnosis: 'Stop here and see results',
  endingDiagnosis: 'Finishing…',
  unjudgedBanner: 'The tutor is reading your answer…',
  questionNo: 'Question {n}',
  answerPlaceholder: 'Say it in your own words. Getting it wrong is fine.',
  answerSend: 'Send answer',
  notSure: 'I don’t know this one',
  thinkingFirst: 'The tutor is drawing the map and choosing a first question…',
  thinkingNext: 'The tutor is choosing the next question…',
  tutorStopped: 'The tutor has stopped. The chat usually says why.',
  callAgain: 'Ask the tutor to go on',
  tutorSilentNotice: 'The tutor hasn’t updated the board in its last few replies. Ask it in the chat to keep asking questions, or choose “Stop here and see results”.',
  conceptsTitle: 'Every concept, with your answers',
  prerequisitesLabel: 'Builds on',
  blockedNote: 'Held off for now: it relies on {names}, which aren’t in place yet.',
  quotedName: '“{name}”',
  listSeparator: ', ',
  evidenceEmpty: 'No answers recorded yet.',
  fieldFormat: '{label}:',
  questionLabel: 'Question',
  yourAnswerLabel: 'Your answer',
  answerTruncated: 'Your answer was too long. Only the first 4,000 characters were saved.',
  viaChat: 'in the chat',
  viaCard: 'on the card',
  tutorVerdictLabel: 'Tutor’s assessment',
  reasonLabel: 'Reason',
  misconceptionLabel: 'Misconception',
  selfReportNote: 'Self-reported only — not confirmed with a question yet.',

  // Result (no percentages, no scores)
  resultTitle: 'Here’s where you are',
  resultReasonLearnerEnded: 'You stopped here. Questions asked: {n}.',
  resultReasonMaxProbes: 'That was the last of {max} questions.',
  resultReasonAllCovered: 'Every concept we needed to check is covered. Questions asked: {n}.',
  resultReasonAllCoveredBlocked: 'We checked everything we could. Questions asked: {n}. Held off for now until the prerequisites are in place: {blocked} concept{s}.',
  resultReasonDone: 'Questions asked: {n}.',
  resultGroupTitle: '{label} ({n})',
  resultEmpty: 'No concepts were recorded this time.',

  // Concept map and "why it comes here" (M3). Only states facts already in the data.
  mapTitle: 'Concept map',
  mapHintAnswers: 'Arrows show what comes first. Select a concept to see your answers.',
  mapHintOutline: 'Arrows show what comes first. Select a concept to see your answers and its lessons.',
  mapHide: 'Hide map',
  mapShow: 'Show map',
  mapTooNarrow: 'There isn’t enough width to draw the links, so concepts are listed in order instead.',
  mapTooTangled: 'There are too many links to draw clearly, so concepts are listed in order instead.',
  mapLevel: 'Level {n}',
  mapAsking: 'Asking now',
  mapNodePrerequisites: 'builds on: {names}',
  clauseSeparator: ', ',
  mapLegend: 'Legend',
  close: 'Close',
  neededForLabel: 'Needed for',
  conceptLessonsLabel: 'Lessons',
  conceptNoLesson: 'No lesson covers this',
  answersLabel: 'Your answers',
  walkRoute: 'Walk through the route',
  lessonPosition: 'Lesson {i} of {n}',
  previousLesson: 'Previous',
  nextLesson: 'Next',
  whyTitle: 'Why it comes here',
  whyCovers: 'This lesson covers',
  whyNoPrerequisites: 'Nothing needs to come first',
  whyKnown: 'you already know this',
  whyKnownTaughtIn: 'you already know this; {code} also covers it',
  whyTaughtIn: 'taught in {code}',
  whyComesLater: 'comes later, in {code}',
  whyNotInOutline: 'not in the outline',
  whyLeadsTo: 'Leads to',
  whyMoreLessons: '{n} lessons in all',
  whyNoConcepts: 'This lesson isn’t linked to a concept.',
  showOnMap: 'Show on map',

  // Course outline (M2). Warnings are reminders only and never block confirming.
  outlineTitle: 'Your learning route',
  outlineReviewing: 'Reading your last answer, then drawing your route…',
  outlineDrafting: 'Drawing your learning route…',
  outlineNotDrafted: 'The tutor hasn’t drawn your route yet.',
  requestDraft: 'Ask the tutor to draw it',
  draftNotPrompted: 'The tutor couldn’t be reached automatically. Send “Please draft my learning route” in the chat to get it started.',
  diagnosisAlreadyEnded: 'The questions had already ended. If your route doesn’t show up here soon, send “Please draft my learning route” in the chat.',
  outlineDraftRev: 'Draft v{rev}',
  outlineConfirmedRev: 'Confirmed v{rev}',
  outlineEditing: 'Editing, not saved',
  author_tutor: 'Drafted by the tutor',
  author_learner: 'Edited by you',
  author_fallback: 'Program-generated draft',
  countModules: '{n} module{s}',
  countLessons: '{n} lesson{s}',
  countNotes: '{n} note{s}',
  outlineCounts: '{modules}, {lessons}',
  durationHm: '{h} h {m} min',
  durationH: '{h} h',
  durationM: '{m} min',
  durationApprox: 'about {d}',
  colLesson: 'Lesson',
  colConcepts: 'Concepts',
  colMinutes: 'Time',
  colActions: 'Edit',
  fallbackNotice: 'The program generated this route from your answers because the tutor’s version didn’t go through. You can edit it, or ask the tutor to change it.',
  warningsTitle: 'Notes',
  warningsHint: 'These are reminders only. You can still confirm.',
  warnUncovered: 'No lesson covers {name} ({status})',
  warnPrerequisiteOrder: '{prereq}, which {name} builds on, comes later',
  warnEmptyLesson: '{lesson} has no concepts',
  warnShownOnly: 'You already showed you know everything in {lesson}',
  warnGeneric: 'Part of this outline may need a look',
  editOutline: 'Edit it myself',
  moduleTitleLabel: 'Module name {code}',
  lessonTitleLabel: 'Lesson name {code}',
  minutesInputLabel: 'Minutes for {code}',
  moveUp: 'Move up',
  moveDown: 'Move down',
  deleteRow: 'Delete',
  editPending: 'Unsaved changes: {n}',
  previewing: 'Checking…',
  saveNoteLabel: 'Note for this version (optional)',
  saveVersion: 'Save as new version',
  discardChanges: 'Discard changes',
  conflictNotice: 'The tutor just updated the route, so your changes weren’t saved. Please make them again on the latest version.',
  confirmConflictNotice: 'The tutor just updated the route. Please review the latest version before confirming.',
  phaseChangedNotice: 'This route changed elsewhere. Showing the latest version.',
  issueTitle: 'Names need 1 to 120 characters.',
  issueMinutes: 'Each lesson takes 5 to 120 minutes.',
  issueKeepOne: 'Keep at least one lesson in the outline.',
  issueGeneric: 'This change couldn’t be applied.',
  replanButton: 'Ask for changes',
  replanLabel: 'What should the tutor change?',
  replanPlaceholder: 'e.g. Add a lesson on list comprehensions, and keep lessons under 30 minutes',
  replanSend: 'Send to tutor',
  replanSent: 'Sent. The tutor’s new version will show up here.',
  replanNotPrompted: 'Couldn’t reach the tutor automatically. You can send the request in the chat instead.',
  reasonSuffix: ' ({reason})',
  replanBlocked: 'Save or discard your changes before asking the tutor.',
  historyTitle: 'Version history ({n})',
  historyViewing: 'Viewing v{rev} (read-only)',
  backToLatest: 'Back to latest',
  confirmRoute: 'Use this route',
  confirmPrompt: 'Go with this route? The tutor won’t change it after this.',
  confirmWarnings: 'Notes still open: {n}. You can still confirm.',
  confirmYes: 'Yes, use it',
  confirmedTitle: 'Your route is set',
  confirmedNote: 'Next, get taught on the whiteboard, or look through the route first.',
  goTeach: 'Go to the whiteboard',
  cancel: 'Cancel',

  // Phases
  phase_intake: 'Setting goal',
  phase_diagnosing: 'Answering',
  phase_ready_for_blueprint: 'Questions done',
  phase_blueprint_draft: 'Route draft',
  phase_confirmed: 'Confirmed',

  // Concept statuses (no percentages)
  status_shown: 'Demonstrated',
  status_partial: 'Partial',
  status_gap: 'Not learned yet',
  status_misconception: 'Misconception',
  status_claimed: 'Self-reported',
  status_unprobed: 'Not asked yet',

  // Probe kinds
  kind_explain: 'Explain',
  kind_apply: 'Apply',
  kind_predict: 'Predict',
  kind_compare: 'Compare',
  kind_choice: 'Choice',
  kind_self_rate: 'Self-rate',

  // Judge verdicts
  verdict_solid: 'Demonstrated',
  verdict_partial: 'Partial',
  verdict_gap: 'Not learned yet',
  verdict_misconception: 'Misconception',
  verdict_skipped: 'Skipped',
  verdict_claimed: 'Self-reported',

  // Toolviews
  askCardTitle: 'A question for you',
  askToolSummary: 'Asked a question',
  askToolSummarySeq: 'Asked question #{n}',
  askPreparing: 'Preparing question…',
  askSubmitError: 'Could not submit answer',
  askAnswered: 'Answered',
  askWaiting: 'Answer on the board, or reply in the chat',
  judgeCardTitle: 'How the tutor read your answer',
  judgeNotRecorded: 'This one was not saved',
  judgeDowngraded: 'Self-rating is recorded as “Self-reported” until confirmed with a question.',
  choiceDowngraded: 'The choice answer was recorded as “Partial” because choosing an option did not show the reasoning.',
  bpCardDraft: 'Learning route',
  bpCardDrafting: 'Drawing the route…',
  bpCardNote: 'It’s on the board. Look it over there, then decide.',
  bpCardConfirmed: 'You’re using this route.',
  bpCardOutdated: 'There’s a newer version, v{rev}. Go by the one on the board.',
  bpCardFailed: 'This version didn’t pass the checks. The tutor is revising it.',
  bpToolSummary: 'Saved route v{rev}',
  viewOnBoard: 'See it on the board',
} as const

type CopyMap = { readonly [K in keyof typeof EN]: string }

const ZH: CopyMap = {
  panelLabel: '学习',
  mirrorTabTitle: '导师白板',
  chatHeading: '导师对话',
  chatAsk: '有不懂的，直接问',
  noSession: '请先在左栏新建或打开一个对话，再开始学习。',
  loading: '正在读取学习状态…',
  openMirror: '把白板放到右侧栏',
  openEmbedded: '回到白板和对话并排',
  retry: '再试一次',

  intakeTitle: '先看看你会多少',
  intakeHint: '一次一道题，看看你会什么、卡在哪。随时可以停。',
  goalLabel: '主题',
  goalPlaceholder: '例如：HTTP 缓存、线性代数、财务报表、Python 入门…',
  backgroundPlaceholder: '已经会什么、做过什么',
  backgroundLabel: '已经会什么',
  purposeLabel: '为什么学',
  purposePlaceholder: '做项目、面试、考试、兴趣…',
  targetLevelLabel: '想学到什么程度',
  targetLevelPlaceholder: '例如：懂基本概念、能上手做题或用在工作里…',
  timeBudgetLabel: '时间预算',
  timeBudgetPlaceholder: '例如：每天 30 分钟，持续两周',
  startButton: '开始答题',
  startingButton: '正在准备…',
  stepsLabel: '走到哪一步',
  stepAnswer: '答题',
  stepRoute: '定路线',
  stepLearn: '开始学',
  notPromptedNote: '已记下来了；如果导师没有自动回复，请在对话里发一句消息。',

  progressLabel: '已问 {n} 题 · 最多 {max} 题',
  endDiagnosis: '不答了，看结果',
  endingDiagnosis: '正在收尾…',
  unjudgedBanner: '导师正在看你的回答…',
  questionNo: '第 {n} 题',
  answerPlaceholder: '用自己的话写，说错也没关系',
  answerSend: '交回答',
  notSure: '这题我不会',
  thinkingFirst: '导师正在画知识地图、挑第一道题…',
  thinkingNext: '导师正在想下一题…',
  tutorStopped: '导师停下来了，原因一般写在对话里。',
  callAgain: '请导师接着出题',
  tutorSilentNotice: '导师最近几轮回复没有更新白板。你可以在对话里让它继续出题，或者点「不答了，看结果」。',
  conceptsTitle: '每个知识点和你的回答',
  prerequisitesLabel: '需要先会',
  blockedNote: '先不问：它要用到的{names}还没掌握。',
  quotedName: '「{name}」',
  listSeparator: '、',
  evidenceEmpty: '还没有问答记录。',
  fieldFormat: '{label}：',
  questionLabel: '题目',
  yourAnswerLabel: '你的原话',
  answerTruncated: '原话过长，只保存了前 4000 字',
  viaChat: '在对话里答的',
  viaCard: '在卡片上答的',
  tutorVerdictLabel: '导师判断',
  reasonLabel: '理由',
  misconceptionLabel: '误解',
  selfReportNote: '仅来自你的自述，还没用题目确认。',

  resultTitle: '答完了，这是你现在的情况',
  resultReasonLearnerEnded: '你停在了这里，一共问了 {n} 题。',
  resultReasonMaxProbes: '{max} 题都问完了。',
  resultReasonAllCovered: '该问的知识点都问到了，一共问了 {n} 题。',
  resultReasonAllCoveredBlocked: '能问的都问到了，一共问了 {n} 题。另有 {blocked} 个要先补前置，这次先不问。',
  resultReasonDone: '一共问了 {n} 题。',
  resultGroupTitle: '{label}（{n} 个）',
  resultEmpty: '这次没有记录任何知识点。',

  mapTitle: '知识地图',
  mapHintAnswers: '箭头从先学的指向后学的。点一个知识点，看你答过什么。',
  mapHintOutline: '箭头从先学的指向后学的。点一个知识点，看你答过什么、在哪一课讲。',
  mapHide: '收起地图',
  mapShow: '展开地图',
  mapTooNarrow: '这里太窄，画不下连线，先按先后分层列出来。',
  mapTooTangled: '连线太多，画出来看不清，先按先后分层列出来。',
  mapLevel: '第 {n} 层',
  mapAsking: '正在问',
  mapNodePrerequisites: '需要先会：{names}',
  clauseSeparator: '，',
  mapLegend: '图例',
  close: '关闭',
  neededForLabel: '后面要用到它的',
  conceptLessonsLabel: '对应的课',
  conceptNoLesson: '大纲里没有专门的课',
  answersLabel: '你的回答',
  walkRoute: '按路线走一遍',
  lessonPosition: '第 {i} / {n} 课',
  previousLesson: '上一课',
  nextLesson: '下一课',
  whyTitle: '为什么排在这里',
  whyCovers: '这一课讲',
  whyNoPrerequisites: '不需要先学别的',
  whyKnown: '你已经会了',
  whyKnownTaughtIn: '你已经会了，{code} 也会讲',
  whyTaughtIn: '{code} 讲',
  whyComesLater: '排在后面的 {code}',
  whyNotInOutline: '大纲里没排',
  whyLeadsTo: '学完才能接着学',
  whyMoreLessons: '等 {n} 课',
  whyNoConcepts: '这一课没有对应的知识点。',
  showOnMap: '在地图上看',

  outlineTitle: '你的学习路线',
  outlineReviewing: '正在看你的最后一个回答，看完就排路线…',
  outlineDrafting: '正在给你排学习路线…',
  outlineNotDrafted: '导师还没有排路线。',
  requestDraft: '请导师排路线',
  draftNotPrompted: '没能自动叫到导师。在对话里发一句「请起草学习路线」，导师就会开始。',
  diagnosisAlreadyEnded: '答题之前已经结束了。如果路线一直没有出现，请在对话里发一句「请起草学习路线」。',
  outlineDraftRev: '草稿 v{rev}',
  outlineConfirmedRev: '已确认 v{rev}',
  outlineEditing: '修改中，还没保存',
  author_tutor: '导师起草',
  author_learner: '你修改的',
  author_fallback: '程序生成的草稿',
  countModules: '{n} 个模块',
  countLessons: '{n} 课',
  countNotes: '{n} 条提示',
  outlineCounts: '{modules} {lessons}',
  durationHm: '{h} 小时 {m} 分',
  durationH: '{h} 小时',
  durationM: '{m} 分钟',
  durationApprox: '约 {d}',
  colLesson: '课时',
  colConcepts: '知识点',
  colMinutes: '时长',
  colActions: '操作',
  fallbackNotice: '这是程序根据你的回答排的，导师那版没有成功。你可以自己改，或者让导师改。',
  warningsTitle: '提示',
  warningsHint: '这些只是提醒，仍可以确认。',
  warnUncovered: '{name}没有课覆盖（{status}）',
  warnPrerequisiteOrder: '{name}要先学的{prereq}排得更晚',
  warnEmptyLesson: '{lesson}这课没有知识点',
  warnShownOnly: '{lesson}里的知识点你都已经会了',
  warnGeneric: '大纲里有一处可能需要留意',
  editOutline: '自己改',
  moduleTitleLabel: '{code} 模块名',
  lessonTitleLabel: '{code} 课名',
  minutesInputLabel: '{code} 分钟数',
  moveUp: '上移',
  moveDown: '下移',
  deleteRow: '删除',
  editPending: '有 {n} 处改动还没保存',
  previewing: '正在检查…',
  saveNoteLabel: '这一版的说明（选填）',
  saveVersion: '保存为新版本',
  discardChanges: '放弃修改',
  conflictNotice: '导师刚更新了路线，你的修改没有保存。请在最新版本上重新修改。',
  confirmConflictNotice: '导师刚更新了路线，请先看看最新版本再确认。',
  phaseChangedNotice: '路线在别处有了变化，已显示最新版本。',
  issueTitle: '名称要有 1 到 120 个字。',
  issueMinutes: '每课时长要在 5 到 120 分钟之间。',
  issueKeepOne: '大纲里至少要留一课。',
  issueGeneric: '这一步改动没有通过检查。',
  replanButton: '让导师改',
  replanLabel: '想让导师怎么改？',
  replanPlaceholder: '例如：加一课讲列表推导式，每课不超过 30 分钟',
  replanSend: '发给导师',
  replanSent: '已发给导师，新版本会出现在这里。',
  replanNotPrompted: '没能自动发给导师，你可以把要求直接发在对话里。',
  reasonSuffix: '（{reason}）',
  replanBlocked: '先保存或放弃修改，再让导师改。',
  historyTitle: '版本历史（{n}）',
  historyViewing: '正在查看 v{rev}（只读）',
  backToLatest: '回到最新版',
  confirmRoute: '就按这条路线学',
  confirmPrompt: '就按这条学？定下来以后，导师不会再改它。',
  confirmWarnings: '还有 {n} 条提示，仍可确认。',
  confirmYes: '定了',
  confirmedTitle: '路线定好了',
  confirmedNote: '接下来去白板上听课，也可以先看看下面的路线。',
  goTeach: '去听课',
  cancel: '先不',

  phase_intake: '了解目标',
  phase_diagnosing: '答题中',
  phase_ready_for_blueprint: '答完了',
  phase_blueprint_draft: '路线草稿',
  phase_confirmed: '已确认',

  status_shown: '会',
  status_partial: '部分会',
  status_gap: '还不会',
  status_misconception: '有误解',
  status_claimed: '只有自述',
  status_unprobed: '还没问',

  kind_explain: '解释',
  kind_apply: '应用',
  kind_predict: '预测',
  kind_compare: '对比',
  kind_choice: '选择',
  kind_self_rate: '自评',

  verdict_solid: '会',
  verdict_partial: '部分会',
  verdict_gap: '还不会',
  verdict_misconception: '有误解',
  verdict_skipped: '跳过',
  verdict_claimed: '只有自述',

  askCardTitle: '导师出题',
  askToolSummary: '出了一道题',
  askToolSummarySeq: '出了第 {n} 题',
  askPreparing: '正在出题…',
  askSubmitError: '提交回答失败',
  askAnswered: '已作答',
  askWaiting: '在白板上答，或者直接在这里回复',
  judgeCardTitle: '导师看了你的回答',
  judgeNotRecorded: '这次没记上',
  judgeDowngraded: '自评先记为「只有自述」，需通过提问确认。',
  choiceDowngraded: '这道选择题改记为「部分会」，因为选项作答未体现推理过程。',
  bpCardDraft: '学习路线',
  bpCardDrafting: '正在排路线…',
  bpCardNote: '已经放到白板上，去看看合不合适',
  bpCardConfirmed: '你已经定了这条路线',
  bpCardOutdated: '已有新版本 v{rev}，以白板为准',
  bpCardFailed: '这一版没有通过检查，导师正在修改',
  bpToolSummary: '学习路线 v{rev} 排好了',
  viewOnBoard: '去白板上看',
}

export type Copy = CopyMap

export function normalizeLocale(tag: unknown): Locale {
  if (typeof tag === 'string' && /^zh\b|^zh[-_]/i.test(tag.trim())) return 'zh'
  return 'en'
}

function detectBrowserLocale(): Locale {
  const nav = typeof navigator !== 'undefined' ? navigator.language : ''
  const doc = typeof document !== 'undefined' ? document.documentElement?.lang ?? '' : ''
  return normalizeLocale(nav || doc)
}

let activeLocale: Locale = detectBrowserLocale()
const localeListeners = new Set<() => void>()
const subscribeLocale = (listener: () => void): (() => void) => { localeListeners.add(listener); return () => { localeListeners.delete(listener) } }

function publishLocale(next: Locale): void {
  if (next === activeLocale) return
  activeLocale = next
  for (const listener of [...localeListeners]) listener()
}

export function getLocale(): Locale {
  return activeLocale
}

export function setLocale(next: Locale): void {
  publishLocale(next)
}

export function getText(locale: Locale = activeLocale): Copy {
  return locale === 'zh' ? ZH : EN
}

export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale)
}

export function useText(): Copy {
  return getText(useLocale())
}

export function phaseLabel(copy: Copy, phase: GoalPhase): string {
  switch (phase) {
    case 'intake': return copy.phase_intake
    case 'diagnosing': return copy.phase_diagnosing
    case 'ready-for-blueprint': return copy.phase_ready_for_blueprint
    case 'blueprint-draft': return copy.phase_blueprint_draft
    case 'confirmed': return copy.phase_confirmed
  }
}

export function statusLabel(copy: Copy, status: ConceptStatus): string {
  switch (status) {
    case 'shown': return copy.status_shown
    case 'partial': return copy.status_partial
    case 'gap': return copy.status_gap
    case 'misconception': return copy.status_misconception
    case 'claimed': return copy.status_claimed
    case 'unprobed': return copy.status_unprobed
  }
}

export function kindLabel(copy: Copy, kind: ProbeKind): string {
  switch (kind) {
    case 'explain': return copy.kind_explain
    case 'apply': return copy.kind_apply
    case 'predict': return copy.kind_predict
    case 'compare': return copy.kind_compare
    case 'choice': return copy.kind_choice
    case 'self-rate': return copy.kind_self_rate
  }
}

export function verdictLabel(copy: Copy, verdict: Verdict): string {
  switch (verdict) {
    case 'solid': return copy.verdict_solid
    case 'partial': return copy.verdict_partial
    case 'gap': return copy.verdict_gap
    case 'misconception': return copy.verdict_misconception
    case 'skipped': return copy.verdict_skipped
    case 'claimed': return copy.verdict_claimed
  }
}

/**
 * 把文案模板里的 `{key}` 换成对应的值。用函数做替换，知识点名称等值里的 `$` 不会被当成特殊写法；
 * 填进去的值也不会被再次替换。
 */
export function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (whole: string, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : whole,
  )
}

/** 数量：英文按单复数写「1 lesson」「13 lessons」，中文模板里没有 `{s}`。 */
export function countLabel(template: string, n: number): string {
  return fill(template, { n, s: n === 1 ? '' : 's' })
}

/** 时长：「8 小时 20 分」「8 小时」「45 分钟」；`approx` 时前面加「约」。 */
export function durationLabel(copy: Copy, minutes: number, approx = false): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  const text = h === 0 ? fill(copy.durationM, { m }) : fill(m === 0 ? copy.durationH : copy.durationHm, { h, m })
  return approx ? fill(copy.durationApprox, { d: text }) : text
}

/** 大纲规模：「4 个模块 13 课」「4 modules, 13 lessons」。 */
export function outlineCountsLabel(copy: Copy, modules: number, lessons: number): string {
  return fill(copy.outlineCounts, {
    modules: countLabel(copy.countModules, modules),
    lessons: countLabel(copy.countLessons, lessons),
  })
}

export function authorLabel(copy: Copy, author: Blueprint['author']): string {
  return author === 'tutor' ? copy.author_tutor : author === 'learner' ? copy.author_learner : copy.author_fallback
}

/** 本地时间，按界面语言写成「2026年12月16日 10:00」或「Dec 16, 2026, 10:00 AM」，不用斜杠日期。 */
export function timeLabel(locale: Locale, iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const format = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en', { dateStyle: 'medium', timeStyle: 'short' })
  return format.format(date)
}

export function askToolSummaryLabel(copy: Copy, seq: number | undefined): string {
  return seq !== undefined ? fill(copy.askToolSummarySeq, { n: seq }) : copy.askToolSummary
}

/** 字段标签后的冒号按语言来：「题目：」「Question:」。 */
export function fieldLabel(copy: Copy, label: string): string {
  return fill(copy.fieldFormat, { label })
}

/** 诊断进度：「已问 N 题 · 最多 M 题」（不写成分数或百分比）。 */
export function progressLabel(copy: Copy, asked: number, max: number): string {
  return fill(copy.progressLabel, { n: asked, max })
}

/** 诊断结束原因的一句话。`blocked` 是前置没掌握、这次先不问的知识点数，有的话要说出来，免得和下面的分组对不上。 */
export function resultReasonLabel(
  copy: Copy,
  reason: DiagnosisCompleteReason | undefined,
  asked: number,
  max: number,
  blocked = 0,
): string {
  switch (reason) {
    case 'learner-ended': return fill(copy.resultReasonLearnerEnded, { n: asked })
    case 'max-probes': return fill(copy.resultReasonMaxProbes, { max })
    case 'all-covered': return blocked === 0
      ? fill(copy.resultReasonAllCovered, { n: asked })
      : fill(copy.resultReasonAllCoveredBlocked, { n: asked, blocked, s: blocked === 1 ? '' : 's' })
    default: return fill(copy.resultReasonDone, { n: asked })
  }
}

/** 结果区分组标题：「还不会（2 个）」。 */
export function groupTitleLabel(copy: Copy, status: ConceptStatus, count: number): string {
  return fill(copy.resultGroupTitle, { label: statusLabel(copy, status), n: count })
}

/** 「先不问：它要用到的「X」、「Y」还没掌握。」只说明暂缓原因，当前知识点仍为「还没问」。 */
export function blockedNoteLabel(copy: Copy, prerequisiteNames: readonly string[]): string {
  const names = prerequisiteNames.map((name) => fill(copy.quotedName, { name })).join(copy.listSeparator)
  return fill(copy.blockedNote, { names })
}

/** 绑定宿主 `ctx.locale` 服务与 `locale/change` 事件，卸载时自动清理。 */
export function bindHostLocale(ctx: {
  get?(name: string): unknown
  on?(event: string, listener: (payload?: { readonly active?: string }) => void): () => void
}): () => void {
  const readHost = (): void => {
    try {
      const svc = ctx.get?.('locale') as HostLocaleService | undefined
      const active = svc?.getLocale?.()?.active
      if (typeof active === 'string' && active.length > 0) publishLocale(normalizeLocale(active))
    } catch {
      // 宿主没有挂载 locale 服务时保持浏览器语言
    }
  }
  readHost()
  let off: (() => void) | undefined
  try {
    off = ctx.on?.('locale/change', (payload) => {
      if (typeof payload?.active === 'string' && payload.active.length > 0) {
        publishLocale(normalizeLocale(payload.active))
      } else {
        readHost()
      }
    })
  } catch {
    off = undefined
  }
  return () => {
    off?.()
  }
}
