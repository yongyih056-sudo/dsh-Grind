/** 主页、顶栏和模式开关的文字，中英各一份。语言和插件其余部分共用一个开关（`../text.ts`）。 */
import type { CourseKind, CoursePhase } from '../../model/course/types.js'
import type { StudyMode, StudyTopic } from '../../model/study.js'
import type { Locale } from '../../model/schema.js'
import { useLocale } from '../text.js'
import type { Subject } from '../ui/cover.js'

const zh = {
  home: '主页', trail: '现在在哪', backTo: (where: string) => `回到「${where}」`, sampleFrom: '刚才的主题', switchLabel: '怎么学', returnToBoard: '回到白板', returnToBoardHint: '回到刚才学的地方', show: { board: '看白板', chat: '看对话' }, openChat: '打开对话', closeChat: '收起对话',
  about: {
    open: '关于和交流', close: '关闭', group: '微信群「DSH-Grind（2 群）」', codeAlt: '微信群「DSH-Grind（2 群）」的二维码', scan: '用微信扫一扫进群，问问题、说想法都行。', until: '微信群码 7 天一换，这张在 2027 年 1 月 5 日前有效。',
    ended: '这一版带的群码过期了。最新的放在 GitHub 上。', newCode: '看最新的群码', trouble: '碰到毛病', troubleNote: '群里消息容易被冲走，要修的毛病写在 GitHub 上，能带张截图最好。', issue: '反馈问题', changes: '更新记录',
    fresh: (version: string) => `有新版 ${version}`, updateNow: '更新', updateAgain: '再试一次', reload: '重新打开页面', howTo: '看更新步骤',
    updated: (version: string) => `已经更新到 ${version}`, updateNote: '先上完这节课再更新。更新时页面会短暂关闭，按提示重新打开 DSH。课程保存在本机。', updateByHand: '你的 DSH 不能在这里直接更新，要到「插件」页装新的。',
    update: { unknown: '还没收到更新结果', running: '正在更新', restart: '装好了，重开 DSH 就换上', failed: '没更新成', gone: '没更新成，旧版也没装回来' },
    updateNotes: { unknown: '请到「插件」页检查版本。安装还在进行时不要重复点更新。', running: '先别关 DSH。', done: '不用重开 DSH，学过的课都在。', restart: '要完全退出再打开：Mac 按 Command + Q；Windows 在屏幕右下角右键点 DSH 的图标，选退出。', failed: '请到「插件」页检查版本。如果还是旧版，等网络稳定后再试。', gone: '学过的课都还在。到「插件」页填 @yongyih056/dsh-grind，重新装一次就好。' },
  },
  model: {
    follow: '模型：跟着 DSH', using: (name: string) => `模型：${name}`, title: '上课用哪个模型', which: '模型', effort: '排课和备课的推理等级', effortDefault: '用这个模型的默认等级', answers: '平时回答的推理等级', answersSame: '和排课、备课一样',
    answersNote: '等级高，想得久；等级低，回得快。平时回答包括举手提问、圈着问、你写的答案，还有「换你来讲」。', apart: '想让排课和平时回答用不同的推理等级，先在上面单独选一个模型。',
    followNow: (name: string | undefined) => `跟着 DSH${name === undefined ? '' : `（现在是 ${name}）`}`, missing: (name: string) => `${name}（现在用不了）`,
    note: '以后新开的课都用它，认扫描的课本也用它。已经在上的课不变，想换就在那门课的对话里换。',
    noteApart: '模型和排课备课的等级，管以后新开的课；认扫描的课本也用这个模型。平时回答的等级马上生效，在上的课用的是这个模型也算。在上的课想换模型，去那门课的对话里换。',
    says: { loading: '正在看有哪些模型…', unread: '没读到有哪些模型。', idle: '', saving: '正在保存…', saved: '已经换好了。', gone: '选的这个现在用不了，请换一个，或者改回跟着 DSH。', failed: '没存上，请再选一次。' },
    startGone: '给 DSH-Grind 选的模型现在用不了。点右上角的「模型」换一个，再来开始，写好的内容还在。',
  },
  artCredit: '插画为二次创作 · 原角色「溟月」：上善无形 · DeepSeek 鲸鱼娘：ZipZipPipe · CC BY-NC-SA 4.0',
  anotherQuote: '换一句', daysUnit: '天', daysAgoUnit: '天前',
  models: 'DeepSeek 模型', olderModel: '更早的模型', newerModel: '更新的模型', releasedOn: (on: string) => `${on}发布`, releaseGap: (days: number) => `跟上一个隔了 ${days} 天`, releaseFirst: '官方更新日志里最早的一个',
  thisWeek: '最近七天学了', thisWeekNote: (steps: number, answers: number) => (steps + answers === 0 ? '今天开始也不晚' : [steps > 0 && `听了 ${steps} 步`, answers > 0 && `答了 ${answers} 题`].filter(Boolean).join('，')),
  firstTime: '你第一次来学习', firstToday: '今天', firstTodayNote: '今天就是第一天', firstNote: (on: string) => `从${on}开始`,
  noDays: '学一步，这里就亮一格', daysLearned: (count: number) => `一共学了 ${count} 天`, fewer: '少', plenty: '多',
  dayDone: (steps: number, answers: number) => (steps + answers === 0 ? '没有学' : [steps > 0 && `听了 ${steps} 步`, answers > 0 && `答了 ${answers} 题`].filter(Boolean).join('，')),
  sampleName: '试听课', sampleTitle: '先看看导师怎么上课', sampleHint: '一节一分钟左右的小课，会出声，也有字幕。不用等，点开就讲。', samplePlay: '试听一下', sampleSkip: '不看了', sampleAgain: '再看一遍试听课',
  ideasLabel: '没想好？点一个就开始', ideas: {
    short: ['CPU 怎么从内存里取数', '为什么天空是蓝的', '导数到底在说什么'],
    long: ['从零开始学 Python', '看懂经济新闻', '英语写作'],
    review: ['高等数学：极限和导数', '有机化学反应', '中国近代史'],
    paper: [],
  } as Record<CourseKind, readonly string[]>,
  modes: { teach: '教学', review: '复习考试', course: '课程' } satisfies Record<StudyMode, string>,
  resume: { teach: '接着听', start: '开始听', again: '再看一遍', answer: '去答题', route: '看学习路线', textbooks: '接着选书', asking: '接着答', picking: '去挑考点', gauging: '接着答', planning: '看看排好没', draft: '看看排课', lesson: (no: number) => `去上第 ${no} 节`, go: '接着上', quiz: '去做小测', midQuiz: '接着做小测', finished: '回看' },
  newHeading: '今天想学点什么？', topic: '想学什么',
  recall: '今天的回顾', recallHint: (count: number) => `以前小测里的 ${count} 题，看看还记得吗`, recallGo: '开始回顾', recallNext: (days: number, count: number) => `今天没有要回顾的。${days <= 1 ? '明天' : `${days} 天后`}有 ${count} 题`,
  recallAgain: '刚才没答对，再试一次', recallDue: (days: number) => (days <= 1 ? '明天再问你' : `${days} 天后再问你`), recallOver: '这题记牢了，不再问了', recallLesson: '回到那一节',
  recallDone: (right: number, total: number) => `${total} 题里记得 ${right} 题`, recallNone: '今天的都答完了', recallAll: '全都记得，下次隔久一点再问。', recallSome: '没记住的，明天再问一次。', recallWeek: '接下来七天', recallHome: '回主页', recallMore: (count: number) => `再来 ${count} 题`,
  learnReply: '拿去学：照着这段回答上一课', learnFile: '学这份', learnFileHint: '照着这个文件上一课', material: { file: '照着文件学', chat: '照着一段回答学' }, dropMaterial: '不用这份材料',
  topicPlaceholders: { short: '想弄懂什么？比如：CPU 是怎么从内存里取数据的', long: '想学会什么？比如：从零开始学 Python', review: '要考什么？比如：明天考高数，极限和导数', paper: '先把论文放进来，PDF、Word 都行' } satisfies Record<CourseKind, string>,
  more: '多说两句', less: '收起', start: '开始', starting: '正在开始…',
  startFailed: '没有开始成功，写好的内容还在，请再试一次。', noWorkspace: '还没有工作区。先在左栏打开一个文件夹，再回来开始。',
  pastHeading: '以前学过的', shelfFilter: '看哪些', shelfKinds: { all: '全部', open: '没学完', done: '学完了', away: '收起来的', gone: '最近删除' }, search: '找一个主题', notFound: (words: string) => `没有找到「${words}」。`, allAway: '都收起来了。',
  pinned: '置顶', topicCount: (count: number) => `${count} 个主题`, showMore: (count: number) => `还有 ${count} 个`, arrange: (title: string) => `整理「${title}」`, arrangeHint: '置顶、改名、收起来、删除', pin: '置顶', unpin: '取消置顶', rename: '改名', putAway: '收起来', putBack: '放回来',
  removing: {
    here: '删除这门课', ask: (title: string) => `删除「${title}」？`, note: (mode: StudyMode) => `${mode === 'course' ? '每节课、课后笔记和小测' : mode === 'teach' ? '这堂课和板书' : '答过的题和学习路线'}都会删掉。30 天内能在主页的「最近删除」里放回来。`,
    askForever: (title: string) => `彻底删掉「${title}」？`, foreverNote: '课、笔记和小测删了就再也找不回来。和导师的聊天记录归 DSH 保管，它不提供删除，会留在这台电脑上。', yes: '删除', yesForever: '彻底删掉', foreverOf: (title: string) => `彻底删掉「${title}」`, no: '先留着', failed: '没有删成，请再试一次。',
    done: (title: string) => `删掉了「${title}」`, undo: '撤销', back: '放回来', left: (days: number) => `还留 ${days} 天`, binNote: '删掉的先放在这里，满 30 天才真的删掉。和导师的聊天记录归 DSH 保管，不会跟着删。', empty: '这里没有别的了。',
    goneBoard: (title: string, days: number) => `「${title}」已经删掉了，还能放回来，留 ${days} 天。`,
  },
  subjects: {
    math: '数学', stats: '概率统计', ai: '人工智能', code: '编程', hardware: '计算机', network: '网络', engineering: '工程',
    physics: '物理', astronomy: '天文', chemistry: '化学', biology: '生物', medicine: '医学', geography: '地理', psychology: '心理学',
    economy: '经济', business: '商业和理财', history: '历史和社会', law: '法律', philosophy: '哲学', language: '语言和写作', art: '美术和设计', music: '音乐', sport: '运动', life: '生活', other: '其他',
  } satisfies Record<Subject, string>,
  loadFailed: '学过的主题读不出来。', retry: '重试', loading: '正在读取…',
  reviewThis: '用这个主题做一次复习考试',
  course: { textbooks: '正在选教材', asking: '还没答完开头几道题', picking: '题分好了，等你挑复习哪几摞', gauging: '先看看忘了多少，等你答几道', planning: '导师正在排课', draft: '课排好了，等你点头', finished: '全部上完了' } satisfies Omit<Record<CoursePhase, string>, 'learning'>,
  lessonQuiz: (done: number, total: number, no: number, answered: number, all: number) => `上完 ${done}/${total} 节，第 ${no} 节的小测做了 ${answered}/${all} 题`,
  lessonsDone: (done: number, total: number, next: string) => `上完 ${done}/${total} 节，下一节「${next}」`, lessonOn: (done: number, total: number, no: number, title: string) => `上完 ${done}/${total} 节，正在上第 ${no} 节「${title}」`, lessonTaught: (done: number, total: number, no: number, title: string) => `上完 ${done}/${total} 节，第 ${no} 节「${title}」讲完了，还没小测`,
  notStarted: '还没开始讲', firstReady: '第一段备好了，还没开始听', at: (part: number, title: string) => `讲到第 ${part} 段「${title}」`, finished: '讲完了',
  notAnswered: '还没答题', answered: (count: number) => `答了 ${count} 题`, pending: '有一题等你回答',
  noRoute: '问完了，路线还没排', routeDraft: '学习路线等你确认', routeConfirmed: '学习路线已确认',
  today: '今天', yesterday: '昨天',
}
type StudyCopy = typeof zh
const en: StudyCopy = {
  home: 'Home', trail: 'Where you are', backTo: (where) => `Back to ${where}`, sampleFrom: 'Your topic', switchLabel: 'How to learn', returnToBoard: 'Back to the board', returnToBoardHint: 'Back to where you were', show: { board: 'Board', chat: 'Chat' }, openChat: 'Show chat', closeChat: 'Hide chat',
  about: {
    open: 'About and community', close: 'Close', group: 'WeChat group “DSH-Grind” (group 2)', codeAlt: 'QR code of the WeChat group “DSH-Grind” (group 2)', scan: 'Scan it in WeChat to join. The chat is mostly in Chinese.', until: 'WeChat replaces group codes every 7 days. This one works until January 5, 2027.',
    ended: 'The group code in this version has expired. The latest one is on GitHub.', newCode: 'See the latest code', trouble: 'Something wrong?', troubleNote: 'Chat messages get buried, so please report problems on GitHub, with a screenshot if you can.', issue: 'Report a problem', changes: 'Change log',
    fresh: (version) => `Version ${version} is out`, updateNow: 'Update', updateAgain: 'Try again', reload: 'Reload', howTo: 'How to update',
    updated: (version) => `Updated to ${version}`, updateNote: 'Finish your lesson first. This page may close briefly. Restart DSH if asked. Your courses stay on this device.', updateByHand: 'Your DSH can’t update it from here. Install the new version on the Plugins page.',
    update: { unknown: 'No update result yet', running: 'Updating', restart: 'Installed. Restart DSH to use it', failed: 'The update didn’t work', gone: 'The update didn’t work, and the old version is gone too' },
    updateNotes: { unknown: 'Check the version on the Plugins page. If the installation is still running, let it finish.', running: 'Don’t quit DSH yet.', done: 'No need to restart DSH. Your courses are all here.', restart: 'Quit DSH completely and open it again: Command + Q on a Mac; on Windows, right-click the DSH icon at the bottom right of the screen and choose Quit.', failed: 'Check the version on the Plugins page. If the old version is still installed, try again later.', gone: 'Your courses are safe. On the Plugins page, enter @yongyih056/dsh-grind and install it again.' },
  },
  model: {
    follow: 'Model: same as DSH', using: (name) => `Model: ${name}`, title: 'Model for your courses', which: 'Model', effort: 'Reasoning effort for planning and preparing lessons', effortDefault: 'This model’s default', answers: 'Reasoning effort for replies', answersSame: 'Same as planning and preparing',
    answersNote: 'Higher thinks longer; lower replies sooner. Replies cover raised hands, circled questions, your written answers, and explaining it back.', apart: 'To use different reasoning efforts for planning and for replies, choose a model above first.',
    followNow: (name) => `Same as DSH${name === undefined ? '' : ` (now ${name})`}`, missing: (name) => `${name} (not available now)`,
    note: 'New courses will use it, and so will reading scanned books. Courses you have already started stay as they are; to change one, switch the model in its own chat.',
    noteApart: 'The model and the effort for planning apply to new courses; scanned books are read with this model too. The effort for replies applies right away, including to courses you have already started with this model. To change the model of a course you have started, switch it in its own chat.',
    says: { loading: 'Looking up your models…', unread: 'Could not load your models.', idle: '', saving: 'Saving…', saved: 'Done.', gone: 'This choice is not available now. Choose another one, or go back to the same as DSH.', failed: 'That was not saved. Please choose again.' },
    startGone: 'The model you chose for DSH-Grind is not available now. Choose another one under “Model” at the top right, then start again. Your text is still here.',
  },
  artCredit: 'Fan art · Original character “Mingyue” by 上善无形 · DeepSeek whale girl by ZipZipPipe · CC BY-NC-SA 4.0',
  anotherQuote: 'Another one', daysUnit: 'days', daysAgoUnit: 'days ago',
  models: 'DeepSeek models', olderModel: 'Older model', newerModel: 'Newer model', releasedOn: (on) => `Released ${on}`, releaseGap: (days) => `${days} days after the one before`, releaseFirst: 'The first one in the official change log',
  thisWeek: 'Learned in the last seven days', thisWeekNote: (steps, answers) => (steps + answers === 0 ? 'Today is a good day to start' : [steps > 0 && `${steps} ${steps === 1 ? 'step' : 'steps'} heard`, answers > 0 && `${answers} answered`].filter(Boolean).join(', ')),
  firstTime: 'You first came to learn', firstToday: 'Today', firstTodayNote: 'This is day one', firstNote: (on) => `Since ${on}`,
  noDays: 'Every step you take lights up a square', daysLearned: (count) => (count === 1 ? '1 day of learning' : `${count} days of learning`), fewer: 'Less', plenty: 'More',
  dayDone: (steps, answers) => (steps + answers === 0 ? 'nothing yet' : [steps > 0 && `${steps} ${steps === 1 ? 'step' : 'steps'} heard`, answers > 0 && `${answers} answered`].filter(Boolean).join(', ')),
  sampleName: 'Sample lesson', sampleTitle: 'See how the tutor teaches', sampleHint: 'A small lesson of about a minute, with sound and captions. It plays right away.', samplePlay: 'Play the sample', sampleSkip: 'Close', sampleAgain: 'Watch the sample lesson again',
  ideasLabel: 'Not sure yet? Pick one to start', ideas: {
    short: ['How a CPU reads from memory', 'Why the sky is blue', 'What a derivative really means'],
    long: ['Python from scratch', 'Reading economic news', 'English writing'],
    review: ['Calculus: limits and derivatives', 'Organic chemistry reactions', 'The Roman Empire'],
    paper: [],
  },
  modes: { teach: 'Teach', review: 'Review', course: 'Course' },
  resume: { teach: 'Keep listening', start: 'Start listening', again: 'Watch again', answer: 'Answer questions', route: 'See your route', textbooks: 'Choose a textbook', asking: 'Keep answering', picking: 'Choose topics', gauging: 'Keep answering', planning: 'Check the plan', draft: 'See the plan', lesson: (no) => `Go to lesson ${no}`, go: 'Continue', quiz: 'Take the quiz', midQuiz: 'Continue the quiz', finished: 'Look back' },
  newHeading: 'What do you want to learn today?', topic: 'What to learn',
  recall: 'Today’s recall', recallHint: (count) => `${count} ${count === 1 ? 'question' : 'questions'} from earlier quizzes. Still remember?`, recallGo: 'Start', recallNext: (days, count) => `Nothing to recall today. ${count} ${days <= 1 ? 'tomorrow' : `in ${days} days`}`,
  recallAgain: 'You missed this one, try again', recallDue: (days) => (days <= 1 ? 'Asking again tomorrow' : `Asking again in ${days} days`), recallOver: 'You know this one, no more asking', recallLesson: 'Back to that lesson',
  recallDone: (right, total) => `You remembered ${right} of ${total}`, recallNone: 'All done for today', recallAll: 'You remembered everything. Next time comes later.', recallSome: 'The ones you missed come back tomorrow.', recallWeek: 'The next seven days', recallHome: 'Home', recallMore: (count) => `${count} more`,
  learnReply: 'Learn this: take a lesson based on this answer', learnFile: 'Learn this', learnFileHint: 'Take a lesson based on this file', material: { file: 'Based on a file', chat: 'Based on an answer' }, dropMaterial: 'Do not use this material',
  topicPlaceholders: { short: 'What do you want to understand? e.g. how a CPU reads data from memory', long: 'What do you want to learn? e.g. Python from scratch', review: 'What is the exam about? e.g. calculus tomorrow: limits and derivatives', paper: 'Add the paper first, as a PDF or Word file' },
  more: 'Add details', less: 'Hide', start: 'Start', starting: 'Starting…',
  startFailed: 'That did not start. Your text is still here, so please try again.', noWorkspace: 'There is no workspace yet. Open a folder in the sidebar first.',
  pastHeading: 'Earlier topics', shelfFilter: 'Which ones', shelfKinds: { all: 'All', open: 'In progress', done: 'Finished', away: 'Put away', gone: 'Recently deleted' }, search: 'Find a topic', notFound: (words) => `Nothing matches “${words}”.`, allAway: 'Everything is put away.',
  pinned: 'Pinned', topicCount: (count) => (count === 1 ? '1 topic' : `${count} topics`), showMore: (count) => `${count} more`, arrange: (title) => `Organize ${title}`, arrangeHint: 'Pin, rename, put away or delete', pin: 'Pin', unpin: 'Unpin', rename: 'Rename', putAway: 'Put away', putBack: 'Put back',
  removing: {
    here: 'Delete this course', ask: (title) => `Delete “${title}”?`, note: (mode) => `This deletes ${mode === 'course' ? 'its lessons, notes and quizzes' : mode === 'teach' ? 'the lesson and its board' : 'your answers and the route'}. For 30 days you can put it back from “Recently deleted” on the home page.`,
    askForever: (title) => `Delete “${title}” for good?`, foreverNote: 'The lessons, notes and quizzes cannot be brought back. DSH keeps the chat with your tutor and has no way to delete it, so that stays on this computer.', yes: 'Delete', yesForever: 'Delete for good', foreverOf: (title) => `Delete ${title} for good`, no: 'Keep it', failed: 'That was not deleted. Please try again.',
    done: (title) => `Deleted “${title}”`, undo: 'Undo', back: 'Put back', left: (days) => (days === 1 ? '1 day left' : `${days} days left`), binNote: 'Deleted topics stay here for 30 days before they are gone for good. DSH keeps the chats with your tutor; those are not deleted.', empty: 'Nothing else here.',
    goneBoard: (title, days) => `“${title}” was deleted. You can still put it back for ${days === 1 ? '1 day' : `${days} days`}.`,
  },
  subjects: {
    math: 'Math', stats: 'Statistics', ai: 'Artificial intelligence', code: 'Programming', hardware: 'Computers', network: 'Networks', engineering: 'Engineering',
    physics: 'Physics', astronomy: 'Astronomy', chemistry: 'Chemistry', biology: 'Biology', medicine: 'Medicine', geography: 'Geography', psychology: 'Psychology',
    economy: 'Economics', business: 'Business and money', history: 'History and society', law: 'Law', philosophy: 'Philosophy', language: 'Language and writing', art: 'Art and design', music: 'Music', sport: 'Sport', life: 'Everyday life', other: 'Other',
  },
  loadFailed: 'Could not load your topics.', retry: 'Retry', loading: 'Loading…',
  reviewThis: 'Review this topic',
  course: { textbooks: 'Choosing a textbook', asking: 'A few questions left to answer', picking: 'Questions sorted, choose what to review', gauging: 'Checking what you still remember', planning: 'The tutor is planning', draft: 'Plan ready, waiting for you', finished: 'All lessons done' },
  lessonQuiz: (done, total, no, answered, all) => `${done}/${total} lessons done, ${answered}/${all} answered in the quiz for lesson ${no}`,
  lessonsDone: (done, total, next) => `${done}/${total} lessons done, next: ${next}`, lessonOn: (done, total, no, title) => `${done}/${total} lessons done, on lesson ${no}: ${title}`, lessonTaught: (done, total, no, title) => `${done}/${total} lessons done, lesson ${no} still needs its quiz: ${title}`,
  notStarted: 'Not started yet', firstReady: 'The first part is ready', at: (part, title) => `Part ${part}: ${title}`, finished: 'Finished',
  notAnswered: 'No answers yet', answered: (count) => (count === 1 ? '1 answer' : `${count} answers`), pending: 'one question is waiting for you',
  noRoute: 'Questions done, no route yet', routeDraft: 'Route waiting for you to confirm', routeConfirmed: 'Route confirmed',
  today: 'today', yesterday: 'yesterday',
}

export const studyText = (locale: Locale): StudyCopy => (locale === 'zh' ? zh : en)
export const useStudyText = (): StudyCopy => studyText(useLocale())

/** 上次停在哪里。只说事实，不评价学得怎么样。 */
export function progressText(copy: StudyCopy, topic: StudyTopic): string {
  const { course } = topic
  if (course) {
    const { phase, done, total, next } = course
    if (phase !== 'learning') return copy.course[phase]
    if (next?.quiz) return copy.lessonQuiz(done, total, next.no, next.quiz.answered, next.quiz.total)
    if (next?.taught) return copy.lessonTaught(done, total, next.no, next.title)
    return next?.started ? copy.lessonOn(done, total, next.no, next.title) : copy.lessonsDone(done, total, next?.title ?? '')
  }
  if (topic.mode === 'teach') {
    const { teach } = topic
    if (teach?.finished) return copy.finished
    if (teach?.at) return copy.at(teach.at.part, teach.at.title)
    return teach?.ready ? copy.firstReady : copy.notStarted
  }
  const { review } = topic
  if (!review) return copy.notAnswered
  if (review.phase === 'confirmed') return copy.routeConfirmed
  if (review.phase === 'blueprint-draft') return copy.routeDraft
  if (review.phase === 'ready-for-blueprint') return copy.noRoute
  const separator = copy === zh ? '，' : ', '
  return (review.answered === 0 ? copy.notAnswered : copy.answered(review.answered)) + (review.pending ? separator + copy.pending : '')
}

/** 主页「接着学」按钮上的字：点下去会发生什么就写什么。 */
export function resumeText(copy: StudyCopy, { mode, teach, review, course }: StudyTopic): string {
  const { resume } = copy
  if (course) return course.phase !== 'learning' ? resume[course.phase] : course.next?.quiz ? resume.midQuiz : course.next?.taught ? resume.quiz : course.next?.started ? resume.go : resume.lesson(course.next?.no ?? 1)
  if (mode === 'teach') return teach?.finished ? resume.again : teach?.at ? resume.teach : resume.start
  return review && review.phase !== 'intake' && review.phase !== 'diagnosing' ? resume.route : resume.answer
}

/** 今天、昨天带上钟点，更早的只写日期，不是今年的写上年份。 */
export function whenText(copy: StudyCopy, locale: Locale, iso: string, now = new Date()): string {
  const date = new Date(iso)
  const tag = locale === 'zh' ? 'zh-CN' : 'en'
  const day = (value: Date): number => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const daysAgo = Math.round((day(now) - day(date)) / 86_400_000)
  if (daysAgo === 0 || daysAgo === 1) {
    return `${daysAgo === 0 ? copy.today : copy.yesterday} ${date.toLocaleTimeString(tag, { hour: '2-digit', minute: '2-digit', hour12: false })}`
  }
  return date.toLocaleDateString(tag, { month: 'long', day: 'numeric', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
}
