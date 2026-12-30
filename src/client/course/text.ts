/** 课程界面的文字，中英各一份。摸底的几道标准题也在这里：题目和选项就是界面上的字，答案原样交给导师。 */
import { REVIEW_WAY, SPRINT_HOURS } from '../../model/course/sprint.js'
import { NEVER_LEARNED } from '../../model/course/types.js'
import type { CourseKind } from '../../model/course/types.js'
import type { Locale } from '../../model/schema.js'
import { pauseEn, pauseZh } from '../lecture/pause-text.js'
import { getLocale, useLocale } from '../text.js'

/** 一般要多久，和过了多少秒就算比平时久。照真的等过的时间往宽了说：说两分钟等了一分半，比说一分钟等了一分半好。 */
export interface Usual { readonly hint: string; readonly over: number }
/** `multi`：一个人常常不止一个答案，可以选好几个。 */
export interface BasicQuestion { readonly question: string; readonly options: readonly string[]; readonly multi?: boolean; readonly hints?: readonly string[] }

const zhBasics: Record<CourseKind, readonly BasicQuestion[]> = {
  review: [
    REVIEW_WAY.zh,
    { question: '什么时候考？', options: ['今天', '明天', '这周内', '还有一两周', '还早，先复习起来'] },
    { question: '现在是什么感觉？', options: [NEVER_LEARNED.zh.review, '学过，大部分忘光了', '听过课，但一做题就错', '基本会，想查漏补缺', '挺稳的，想冲高分'] },
    { question: '想考到什么程度？', options: ['及格就行', '稳稳八十分', '尽量满分', '不考试，就是想捡起来'] },
  ],
  long: [
    { question: '你现在的基础是？', options: [NEVER_LEARNED.zh.long, '听说过一点', '学过一部分，不成体系', '用过，想从头补扎实'] },
    { question: '想学到什么地步？', options: ['能听懂别人在说什么', '能自己动手做点东西', '能用在学习或工作里', '想学深、学透'], multi: true },
    { question: '每周能花多少时间？', options: ['一两个小时', '三到五个小时', '每天一小时左右', '时间很多，越快越好'] },
  ],
  short: [
    { question: '你现在的基础是？', options: [NEVER_LEARNED.zh.short, '听说过，没细想过', '大概知道，但说不清楚', '懂一点，卡在某个地方'] },
    { question: '弄懂以后想干什么？', options: ['就是好奇', '马上要用到', '要讲给别人听', '看懂别的内容要靠它'], multi: true },
    { question: '现在能留多少时间？', options: ['十五分钟', '半小时', '一小时', '今天一整天都行'] },
  ],
}
const enBasics: Record<CourseKind, readonly BasicQuestion[]> = {
  review: [
    REVIEW_WAY.en,
    { question: 'When is the exam?', options: ['Today', 'Tomorrow', 'This week', 'In a week or two', 'Not soon, just getting started'] },
    { question: 'How does it feel right now?', options: [NEVER_LEARNED.en.review, 'I learned it but forgot most of it', 'I followed the class but get exercises wrong', 'Mostly fine, looking for gaps', 'Solid, aiming high'] },
    { question: 'What result do you want?', options: ['A pass is fine', 'A safe 80%', 'As close to full marks as possible', 'No exam, I just want it back'] },
  ],
  long: [
    { question: 'Where are you starting from?', options: [NEVER_LEARNED.en.long, 'Heard a little about it', 'Learned some parts, no big picture', 'Used it, want solid foundations'] },
    { question: 'How far do you want to go?', options: ['Follow what others say about it', 'Make something myself', 'Use it for study or work', 'Go deep'], multi: true },
    { question: 'How much time do you have each week?', options: ['An hour or two', 'Three to five hours', 'About an hour a day', 'Plenty, the faster the better'] },
  ],
  short: [
    { question: 'Where are you starting from?', options: [NEVER_LEARNED.en.short, 'Heard of it, never looked into it', 'I have a rough idea but cannot explain it', 'I know a bit and am stuck somewhere'] },
    { question: 'What do you need it for?', options: ['Just curious', 'I need to use it right away', 'I have to explain it to someone', 'I need it to understand something else'], multi: true },
    { question: 'How much time do you have now?', options: ['Fifteen minutes', 'Half an hour', 'An hour', 'All day'] },
  ],
}

const zh = {
  kinds: { short: '短时间搞懂', long: '长期自学', review: '复习备考' } satisfies Record<CourseKind, string>,
  opening: '正在打开…',
  kindHints: { short: '今天就想弄明白一件事', long: '从头到尾，扎扎实实学下来', review: '考前带你过一遍，也能期末速通' } satisfies Record<CourseKind, string>,
  routeName: { short: '学习路线', long: '课程路线', review: '复习指南' } satisfies Record<CourseKind, string>,

  setupTitle: { short: '先问你几句，免得讲偏', long: '先摸摸底，再给你排课', review: '先看看你差在哪，再排复习' } satisfies Record<CourseKind, string>,
  setupTopic: (topic: string) => `关于「${topic}」`,
  counter: (at: number, total: number) => `第 ${at} 题，共 ${total} 题`, counterMore: (at: number) => `第 ${at} 题`,
  tutorAsks: '导师专门为这个主题出的题', multi: '可以选好几个', pickDone: '选好了',
  own: '都不是？自己写', send: '就这样', youDecide: '你看着办', previous: '上一题',
  writing: '导师正在按你的主题出题…', writingHint: { hint: '一般半分钟左右，出完接着问你。', over: 60 },
  sorting: '导师正在翻你的卷子，把题按考点分开…', sortingHint: { hint: '一张张看过去，一般要两三分钟。可以先去做别的，分好了你来挑。', over: 200 },
  piles: '考点', pilesHint: '往年卷子上的题，按考点叠成一摞摞', pilesTitle: (count: number) => `题都剪下来了，按考点叠成 ${count} 摞`, pilesSay: (papers: number, count: number) => `${papers} 张卷子，${count} 道题。一道题一张纸条，叠得越高，考过的次数越多。`,
  times: (count: number) => `考过 ${count} 次`, inPapers: (own: number, all: number) => (all === 1 ? '' : own === all ? `${all} 张卷子都考了` : `${all} 张卷子里 ${own} 张考了`), marks: (count: number) => `一共 ${count} 分`, oneMark: (count: number) => `${count} 分`,
  take: '要复习', skip: '先不管', keepOften: '只留考过两次以上的', keepAll: '全都要', openPile: (name: string) => `摊开「${name}」这一摞`, closePile: '收起来',
  misplaced: '放错了？换一摞', putIn: '放到哪一摞？', noQuestion: '这不是一道题', loose: (count: number) => `还有 ${count} 道没归好`, looseHint: '导师没说这几道考的是什么。你可以自己放。', aside: (count: number) => `导师说有 ${count} 条不是题`, asideHint: '认错了就放回去。', inBook: '课本上在',
  resort: '跟导师说：比如「把传热和变凉合成一摞」', counted: '次数是数出来的：这几张卷子里出现过几道。下次考什么，没人知道。',
  planPiles: (count: number) => `照这 ${count} 摞排课`, replanPiles: '照新挑的改路线', pickOne: '至少挑一摞', chosenPiles: (piles: number, count: number) => `挑了 ${piles} 摞，${count} 道题`,
  askedBefore: (count: number, papers: number) => (papers === 1 ? `这张卷子里考过 ${count} 次` : `这 ${papers} 张卷子里考过 ${count} 次`), likeThis: (name: string) => `照着${name}出的`, seeOriginal: '看原题', hideOriginal: '收起原题',
  skipIntake: '跳过剩余摸底题',
  planning: '导师正在给你排课…', planningHint: { short: { hint: '一般要一到两分钟。可以先去做别的，回来还在。', over: 150 }, long: { hint: '一门课要排得全，一般要三到六分钟，内容多的久一点。可以先去做别的，回来还在。', over: 400 }, review: { hint: '要对着考点排，一般要两到四分钟。可以先去做别的，回来还在。', over: 260 } } satisfies Record<CourseKind, Usual>, longer: '这次比平时久，还在做，不用重来。', waited: (seconds: number) => `已经等了 ${seconds} 秒`,
  told: '你刚才说的', leftToTutor: '交给导师决定',
  stalled: '导师停下了，还没做完。原因一般写在对话里。', noAgent: '没能叫到导师。在对话里随便发一句话，再回来点「再叫一次」。', callAgain: '再叫一次导师', openChat: '看对话',

  draftTitle: '导师给你排好了，看看行不行', draftHint: '看不出合不合适也没关系，照这个上就行，上着上着随时能改。想现在改，直接动手，或者跟导师说一句。',
  confirm: '就按这个上', edit: '自己改', editDone: '改好了', editCancel: '不改了', addLesson: '加一节', addTest: '加一次测试',
  askChange: '让导师改：比如「第 2 天没空」「少讲点历史」', askChangeSend: '改', changing: '导师正在改路线…', preparing: (no: number) => `正在备第 ${no} 节的开头。不用等，现在就能点开。`,
  more: {
    unit: '学细一点', unitTitle: '这个单元想怎么学细一点？', unitWays: ['步子再小一点，拆开讲', '多加几道题来练', '往深里讲，讲到为什么'], unitOwn: '或者自己说：比如「多举几个例子」',
    unitAsk: (unit: string, want: string) => `「${unit}」这个单元我想学细一点：${want}。只在这个单元里加课或者拆课，别的都不动。`,
    endTitle: '还想多学？', endHint: '不够就接着加，加几次都行。只写新加的课，原来的不动。', endWays: ['接着往深里学', '学怎么用到实际里', '把这次没讲的补上'], endOwn: '或者自己说：比如「再加两个单元」',
    endAsk: (want: string) => `我想多学一点：${want}。请加在现在的路线后面，原来的都不动。`,
    send: '加课', busy: '导师正在写新加的课，原来的不动。一般一两分钟。', none: '导师停下了，这次没加上。原因一般写在对话里，也可以再说一次。', added: '新加的',
  },
  changed: {
    line: (parts: readonly string[]) => `和刚才比：${parts.join('，')}。`,
    gone: (names: readonly string[], rest: number) => `少了${names.map((name) => `「${name}」`).join('')}${rest > 0 ? `等 ${names.length + rest} 节` : ''}`,
    added: (count: number) => `多了 ${count} 节`, moved: (count: number) => `${count} 节换了日子`, all: '看全', fold: '收起',
  },
  again: {
    button: '重讲这一节', anew: '再重讲一遍', title: '从头再讲一遍，想怎么听？', close: '收起', dated: '这一节是按以前的讲法讲的，现在的讲法改过了。', hint: '要用掉差不多一节课的额度。以前那一遍、小测和笔记都留着，随时能回看。',
    plain: '再讲一遍', plainNew: '用现在的讲法再讲一遍', ways: ['慢一点，多铺垫几步', '换个例子讲', '多让我自己动手试'], own: '或者自己说：比如「第 2 个知识点没听懂」', send: '重讲',
    busy: '导师正在忙，等写完了再点。', none: '没能叫到导师，什么都没变。在对话里随便发一句话，再回来点一次。',
    go: '去听重讲', goOn: '接着听重讲', state: (part: number | undefined, title: string | undefined) => (part === undefined ? '正在重讲，还没开始听' : `重讲到第 ${part} 段「${title}」`),
    rest: (part: number) => `只换后面没听的，前 ${part} 段留着`,
    before: '以前讲的：', look: (no: number, day: string) => `第 ${no} 遍（${day}）`, pastBar: (no: number, day: string) => `以前讲的第 ${no} 遍${day && `，${day}听的`}。只能回看，不能提问。`, toNow: '看现在这一遍',
    pastDone: (no: number) => `第 ${no} 遍就讲到这里`, pastFacts: (parts: number) => `一共讲了 ${parts} 段。`,
  },
  half: {
    say: (no: number, part: number) => `讲课的办法改进过，还没上的课会自动用上。第 ${no} 节你听到第 ${part} 段，后面没听的要不要也换成新讲法？听过的留着，从停下的地方接着听。`,
    sayLast: (no: number) => `讲课的办法改进过，还没上的课会自动用上。第 ${no} 节只剩最后一段了，可以先听完，也可以从头用新讲法再听一遍。`,
    bar: '讲课的办法改进过，这一节后面没听的可以换成新讲法，会多用一点额度。', barBusy: '讲课的办法改进过，后面没听的可以换。导师正在写，等写完再点。', writing: '后面的正在照新讲法写，先接着听，写好了会自己接上。',
    rest: '后面的换成新讲法', all: '从头用新讲法讲', keep: '照旧接着上', cost: '换后面的会多用一点额度，从头讲要用掉差不多一节课的。', costAll: '从头讲要用掉差不多一节课的额度。',
    busy: '导师正在忙，等写完了再点。', none: '没能叫到导师，什么都没变。在对话里随便发一句话，再回来点一次。',
  },
  oldRoute: {
    say: '排课的办法改进过。还没上的课是按以前的办法排的，要让导师重新排一下吗？上过的不动。', go: '重排没上的课', keep: '不用',
    ask: '还没上的课，请照你现在排课的要求整个重新排一遍。上过的不动；要学到哪、我自己加的和改过的，都照旧。',
  },
  facts: (lessons: number, minutes: string) => `${lessons} 节，一共约 ${minutes}`, minutes: (count: number) => `${count} 分钟`, hours: (count: number) => `${count} 小时`,
  views: { map: '地图', list: '目录' }, viewLabel: '怎么看路线', unit: (n: number) => `第 ${n} 单元`, unitSize: (lessons: number, points: number) => `${lessons} 节 · ${points} 个知识点`, unitDone: (done: number, lessons: number) => `上完 ${done}/${lessons} 节`,
  legend: '小点是知识点', pointStates: { none: '还没讲', heard: '讲过了', right: '答对了', missed: '答错过', unfound: '没找到对应讲解' },
  slipTimes: (count: number, mended: boolean) => `一共错过 ${count} 次${mended ? '，补讲过' : ''}`, often: (count: number) => `同一个知识点错过 ${count} 次了：`, mend: '专门补一补', slipJoin: '；',
  slipText: (no: number, on: 'board' | 'quiz' | 'words', question: string, chose: string) => `第 ${no} 节${on === 'quiz' ? '小测' : '课上'}「${question}」，我${on === 'words' ? '写的' : '选的'}是「${chose}」`,
  mendAsk: (point: string, slips: string) => `「${point}」这一处我错过好几次：${slips}。请专门帮我把这一处补一补：先找出我到底是哪里想岔了，再换一个新的例子讲。`, makeUp: '补讲', makeUpAsk: (no: number, point: string) => `这一节的第 ${no} 个知识点「${point}」，我没找到是在哪一段讲的。请给我补讲一下。`, pointScore: (right: number, asked: number) => `答对 ${right}/${asked}`, toPart: '回到这里', goOn: (action: string, title: string) => `${action}：${title}`,
  fieldUnit: '这个单元叫什么', addUnit: '加一个单元',
  day: (n: number) => `第 ${n} 天`, today: '今天', tomorrow: '明天', late: '原定',
  test: '测试', testPoints: '不讲课，直接做题',
  start: '开始上课', startTest: '开始做题', go: '接着上', look: '回看', goQuiz: '去做小测', goOnQuiz: '接着做小测', seeQuiz: '看答题', next: '下一节',
  notStarted: '还没上', at: (part: number, title: string) => `讲到第 ${part} 段「${title}」`, taught: '讲完了，小测还没做', quizResult: (right: number, total: number) => `小测答对 ${right}/${total}`, quizOpen: (done: number, total: number) => `小测做到第 ${done}/${total} 题`,
  finishedTitle: '这门课上完了', finishedFacts: (lessons: number, right: number, total: number) => `上了 ${lessons} 节，小测 ${total} 题答对 ${right} 题。`, another: '再学点别的',
  wrongTitle: (count: number) => `答错的题（${count}）`, wrongHint: '回头看看这几题，比再做一遍对的更有用。', fromLesson: (no: number) => `第 ${no} 节`,
  fieldTitle: '这节课讲什么', fieldGoal: '上完能做到什么', fieldMinutes: '多久', fieldDay: '第几天', moveUp: '往前移', moveDown: '往后移', remove: '删掉这一节', startedLocked: '上过的课不能删', newLesson: '新的一节', newTest: '小测试', needTitle: '每一节都要有名字。',

  ownWords: '我自己是这么讲的', notes: '小抄', notesHint: '听过的重点和答错过的题，都收在这一页。点小喇叭回到白板再听一遍。', coveredHint: '重点挡住了。先自己想一想，再点开看。', cover: '挡住重点考自己', uncover: '全部打开', peek: '挡住的重点，点开看',
  saveNotes: '存进工作区', copyNotes: '复制', copied: '复制好了', copyFailed: '没有复制成功', saved: (path: string) => `存好了：${path}`, saveProblem: (code?: string): string | undefined => (code === 'no-workspace' ? '这个对话没有打开的文件夹，先用「复制」吧' : code === 'read-only' ? '这个对话现在是「仅可查看」。打开对话，在输入框下面改成「工作区内修改」，再点一次' : undefined), saveFailed: '没有存成功，请再试一次',
  notesEmpty: '还没有重点。听完一段再来看。', notesFailed: '小抄没读出来', slips: { key: '记住', example: '举例', careful: '容易错', plain: '要点', derive: '推导', table: '对照', missed: '小测答错过' } as Record<string, string>,
  back: '回课程路线', lessonName: (no: number, title: string) => `第 ${no} 节 · ${title}`, tabs: { board: '听课', quiz: '小测' }, tabsLabel: '这一节',
  lessonDone: '这一节讲完了', lessonDoneFacts: (parts: number, answers: number) => `讲了 ${parts} 段${answers > 0 ? `，你回答了 ${answers} 题` : ''}。趁热做几道题，看看记住了多少。`, lessonAllDone: '讲完了，题也做过了。这一节上完了。', toQuiz: '做小测',

  quizWriting: '导师正在出题…', quizWritingHint: { hint: '按这一节讲过的内容出，不会考没讲的。一般一分钟以内。', over: 80 }, quizEarlyWritingHint: { hint: '按整节课的内容出，你还没听到的也可能考到。一般一分钟以内。', over: 80 }, testWritingHint: { hint: '按你学过的和要考的来出。一般一两分钟。', over: 140 },
  quizEarly: '这一节还没讲完', quizEarlyHint: '讲完以后导师会自己把题出好。想现在就做也行，只是会考到你还没听的。', quizNow: '现在就出题', quizNone: '这一节的题还没出', backToBoard: '接着听课', hearRest: '把这一节听完',
  right: '对了', wrong: '不对', answerIs: '正确答案', youChose: '你选的', seeOptions: '看选项', unsure: '说不准', unsureLine: '没关系，看看答案。', nextQuestion: '下一题', seeResult: '看结果',
  astray: '解析里的 A、B、C 是出题时的选项顺序，和现在看到的可能不一样。',
  resultTitle: (right: number, total: number) => `答对 ${right} 题，共 ${total} 题`, resultAll: '全对！', resultMore: '挑一道没答对的，看看自己从哪一步开始和解析不同。', resultUnsure: '拿不准的题已标出，可以先试着说出第一步。',
  oneStep: (topic: string) => `可以先练「${topic}」。请导师带你走第一步，再换一道题自己试。也可以直接继续。`,
  oneStepAsk: (question: string, picked: string | undefined) => `「${question}」${picked === undefined ? '我还拿不准' : '我选了「' + picked + '」'}。请先用一个例子帮我检查第一步，再换个情境出一道同知识点的新题，等我自己答。`,
  tryOne: '在对话里练一道', askedOne: '已在对话里请导师带练',
  explain: '听导师讲这道题', hearAsk: (question: string, right: string) => `小测里这题我答对了，想听你把它讲一遍：「${question}」答案是「${right}」。请从题目开始，一步一步讲怎么想到的。`, explainAsk: (question: string, chose: string, right: string) => `小测里这题我没答对，请再讲讲：「${question}」我选的是「${chose}」，正确答案是「${right}」。`,
  retake: '再来一份新题', nextLesson: (title: string) => `上下一节：${title}`, toRoute: '回课程路线', yours: '你选的',

  cardAsk: (count: number) => `出了 ${count} 道选择题，想先了解你的情况`, cardPlan: (count: number) => `排好了 ${count} 节课`, cardQuiz: (title: string, count: number) => `「${title}」的小测出好了，${count} 题`,
  cardBusy: { course_ask: '正在想问你什么…', course_plan: '正在排课…', course_quiz: '正在出小测…' } as Record<string, string>, cardFailed: '这次写得不对，导师正在重写', cardOpen: '去看看',
  failed: '没有成功，请再试一次。', conflict: '路线刚刚变过，已经换成最新的，请再看一眼。', loadFailed: '这门课没打开', loadFailedHint: '学过的内容都还在，再试一次就好。', retry: '重试',
  separator: '、',

  ...pauseZh, checkWriting: '导师正在围着这几处出题…', checkWritingHint: { hint: '只考你停下来的地方，不考别的。一般一分钟以内。', over: 80 }, checkGone: '这几处的题还没出', toBoard: '回白板',
  checkResult: (right: number, total: number) => `这 ${total} 处，答对了 ${right} 处`, checkAll: '刚才停下来的地方，这次都答对了。', checkMore: '没答对的在前面，回白板看一眼，或者让导师再讲讲。', checkRest: '再考没答对的',
}
export type CourseCopy = typeof zh
const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`
const en: CourseCopy = {
  kinds: { short: 'Get it quickly', long: 'Study it properly', review: 'Prepare for an exam' },
  opening: 'Opening…',
  kindHints: { short: 'Understand one thing today', long: 'Start to finish, step by step', review: 'Go over it before the exam, or sprint' },
  routeName: { short: 'Your route', long: 'Course route', review: 'Review guide' },

  setupTitle: { short: 'A few questions first', long: 'Let’s see where you are, then plan', review: 'Let’s find the gaps, then plan' },
  setupTopic: (topic) => `About “${topic}”`,
  counter: (at, total) => `Question ${at} of ${total}`, counterMore: (at) => `Question ${at}`,
  tutorAsks: 'Written by your tutor for this topic', multi: 'Pick as many as you like', pickDone: 'Done',
  own: 'None of these? Write your own', send: 'Send', youDecide: 'You decide', previous: 'Previous',
  writing: 'Your tutor is writing questions about this topic…', writingHint: { hint: 'Usually about half a minute.', over: 60 },
  sorting: 'The tutor is going through your papers and sorting the questions…', sortingHint: { hint: 'It reads every page, usually two or three minutes. You can do something else, then choose.', over: 200 },
  piles: 'Topics', pilesHint: 'Questions from the past papers, stacked by topic', pilesTitle: (count) => `All cut out and sorted into ${count} ${count === 1 ? 'stack' : 'stacks'}`, pilesSay: (papers, count) => `${papers} ${papers === 1 ? 'paper' : 'papers'}, ${count} questions. One slip for each question: the taller the stack, the more often it came up.`,
  times: (count) => (count === 1 ? 'asked once' : `asked ${count} times`), inPapers: (own, all) => (all === 1 ? '' : own === all ? `in all ${all} papers` : `in ${own} of ${all} papers`), marks: (count) => `${count} marks in total`, oneMark: (count) => (count === 1 ? '1 mark' : `${count} marks`),
  take: 'Review', skip: 'Skip', keepOften: 'Only those asked more than once', keepAll: 'All of them', openPile: (name) => `Spread out “${name}”`, closePile: 'Fold up',
  misplaced: 'Wrong stack? Move it', putIn: 'Which stack?', noQuestion: 'This is not a question', loose: (count) => `${count} not sorted yet`, looseHint: 'The tutor did not say what these test. You can place them.', aside: (count) => `${count} the tutor says ${count === 1 ? 'is not a question' : 'are not questions'}`, asideHint: 'Put one back if that is wrong.', inBook: 'In the textbook:',
  resort: 'Tell the tutor, such as “put heat transfer and cooling together”', counted: 'These numbers are counted: how many questions appear in these papers. Nobody knows what the next exam will ask.',
  planPiles: (count) => `Plan with ${count === 1 ? 'this stack' : `these ${count} stacks`}`, replanPiles: 'Change the route to match', pickOne: 'Choose at least one', chosenPiles: (piles, count) => `${piles} ${piles === 1 ? 'stack' : 'stacks'} chosen, ${count} questions`,
  askedBefore: (count, papers) => `asked ${count === 1 ? 'once' : `${count} times`} in ${papers === 1 ? 'this paper' : `these ${papers} papers`}`, likeThis: (name) => `Modelled on ${name}`, seeOriginal: 'See the original', hideOriginal: 'Hide the original',
  skipIntake: 'Skip remaining questions',
  planning: 'Your tutor is planning the lessons…', planningHint: { short: { hint: 'Usually one to two minutes. You can do something else and come back.', over: 150 }, long: { hint: 'A full course usually takes three to six minutes, a big one a little longer. You can do something else and come back.', over: 400 }, review: { hint: 'Planning around the exam usually takes two to four minutes. You can do something else and come back.', over: 260 } }, longer: 'Longer than usual this time. It is still working; no need to start over.', waited: (seconds) => `${seconds} s so far`,
  told: 'What you said', leftToTutor: 'Left to the tutor',
  stalled: 'The tutor stopped before finishing. The chat usually says why.', noAgent: 'The tutor could not be reached. Send any message in the chat, then press “Call again”.', callAgain: 'Call again', openChat: 'Show chat',

  draftTitle: 'Here is the plan. Does it work for you?', draftHint: 'Not sure it fits? Just start with it; you can change it any time along the way. To change it now, edit it yourself or tell the tutor.',
  confirm: 'Looks good, start', edit: 'Edit', editDone: 'Save', editCancel: 'Cancel', addLesson: 'Add a lesson', addTest: 'Add a test',
  askChange: 'Ask the tutor: “I’m busy on day 2”, “less history”', askChangeSend: 'Ask', changing: 'The tutor is changing the route…', preparing: (no: number) => `Preparing the start of lesson ${no}. No need to wait, you can open it now.`,
  more: {
    unit: 'More detail', unitTitle: 'What would you like more of in this unit?', unitWays: ['Smaller steps', 'More problems to practise', 'Go deeper, into the reasons'], unitOwn: 'Or say it yourself: “more examples”',
    unitAsk: (unit, want) => `I want more in the unit “${unit}”: ${want}. Add or split lessons in this unit only and leave everything else as it is.`,
    endTitle: 'Want to learn more?', endHint: 'Add as much as you like, as often as you like. Only the new lessons are written; the rest stays.', endWays: ['Go further into the subject', 'How to use it for real', 'Cover what was left out'], endOwn: 'Or say it yourself: “add two more units”',
    endAsk: (want) => `I want to learn more: ${want}. Add it behind the route as it is now and leave everything else unchanged.`,
    send: 'Add lessons', busy: 'Your tutor is writing the new lessons; the rest stays. Usually a minute or two.', none: 'The tutor stopped and nothing was added. The chat usually says why. You can ask again.', added: 'New',
  },
  changed: {
    line: (parts) => `Compared with before: ${parts.join(', ')}.`,
    gone: (names, rest) => `${names.map((name) => `“${name}”`).join(', ')}${rest > 0 ? ` and ${rest} more` : ''} removed`,
    added: (count) => `${count} added`, moved: (count) => `${count} moved to another day`, all: 'Show all', fold: 'Show less',
  },
  again: {
    button: 'Teach this again', anew: 'Teach it once more', title: 'Teach it again from the start. How would you like it?', close: 'Close', dated: 'This lesson was taught the old way; the teaching has changed since. ', hint: 'It uses about as much as one lesson. The earlier one, the quiz and your notes all stay, and you can look back at any time.',
    plain: 'Once more', plainNew: 'Teach it the new way', ways: ['Slower, with more steps', 'With another example', 'Let me try more myself'], own: 'Or say it yourself: “I did not get point 2”', send: 'Teach again',
    busy: 'Your tutor is busy. Try again when it has finished writing.', none: 'The tutor could not be reached and nothing changed. Send any message in the chat, then try again.',
    go: 'Hear it again', goOn: 'Continue the new one', state: (part, title) => (part === undefined ? 'Being taught again, not started' : `Again, part ${part}: ${title}`),
    rest: (part) => `Only write the unheard parts again, keep ${part === 1 ? 'part 1' : `parts 1 to ${part}`}`,
    before: 'Earlier: ', look: (no, day) => `time ${no} (${day})`, pastBar: (no, day) => `This is time ${no}${day && `, heard on ${day}`}. You can look back at it but not ask questions.`, toNow: 'See the current one',
    pastDone: (no) => `That was time ${no}`, pastFacts: (parts) => `${plural(parts, 'part')} in total.`,
  },
  half: {
    say: (no, part) => `The teaching has improved, and lessons you have not started will use it. You are at part ${part} of lesson ${no}. Should the rest of it change too? What you heard stays, and you go on from where you stopped.`,
    sayLast: (no) => `The teaching has improved, and lessons you have not started will use it. Lesson ${no} has only its last part left. Finish it first, or hear the lesson again from the start, taught the new way.`,
    bar: 'The teaching has improved. The part of this lesson you have not heard can change too, at a little extra cost.', barBusy: 'The teaching has improved and the rest can change too. Your tutor is writing now, so wait for it to finish.', writing: 'The rest is being written the new way. Keep listening, and it will follow on.',
    rest: 'Teach the rest the new way', all: 'Start over the new way', keep: 'Go on as it is', cost: 'The rest costs a little extra. Starting over uses about as much as one lesson.', costAll: 'Starting over uses about as much as one lesson.',
    busy: 'Your tutor is busy. Try again when it has finished writing.', none: 'The tutor could not be reached and nothing changed. Send any message in the chat, then try again.',
  },
  oldRoute: {
    say: 'Planning has improved. The lessons you have not started were planned the old way. Should the tutor plan them again? Finished lessons stay.', go: 'Plan them again', keep: 'No need',
    ask: 'Please plan all the lessons I have not started again, the way you plan now. Leave the ones I have taken. Keep how far I want to go, and everything I added or changed myself.',
  },
  facts: (lessons, minutes) => `${plural(lessons, 'lesson')}, about ${minutes}`, minutes: (count) => `${count} min`, hours: (count) => `${count} h`,
  views: { map: 'Map', list: 'Outline' }, viewLabel: 'How to view the route', unit: (n) => `Unit ${n}`, unitSize: (lessons, points) => `${lessons} ${lessons === 1 ? 'lesson' : 'lessons'} · ${points} ${points === 1 ? 'point' : 'points'}`, unitDone: (done, lessons) => `${done}/${lessons} lessons done`,
  legend: 'Dots are points to learn', pointStates: { none: 'not yet', heard: 'explained', right: 'answered right', missed: 'missed', unfound: 'no matching part found' },
  slipTimes: (count, mended) => `missed ${count} times${mended ? ', gone over since' : ''}`, often: (count) => `Missed ${count} times on the same point: `, mend: 'Work on this one', slipJoin: '; ',
  slipText: (no, on, question, chose) => `lesson ${no}${on === 'quiz' ? ' quiz' : ''}, “${question}”: I ${on === 'words' ? 'wrote' : 'chose'} “${chose}”`,
  mendAsk: (point, slips) => `I keep getting “${point}” wrong: ${slips}. Please help me with this one point: first find out where my thinking goes off, then explain it with a new example.`, makeUp: 'Teach me this', makeUpAsk: (no, point) => `I could not find the part that teaches point ${no} of this lesson, “${point}”. Please teach it to me now.`, pointScore: (right, asked) => `${right}/${asked} right`, toPart: 'Back to this', goOn: (action, title) => `${action}: ${title}`,
  fieldUnit: 'What is this unit about', addUnit: 'Add a unit',
  day: (n) => `Day ${n}`, today: 'today', tomorrow: 'tomorrow', late: 'planned for',
  test: 'Test', testPoints: 'No lecture, just questions',
  start: 'Start the lesson', startTest: 'Start the test', go: 'Continue', look: 'Look back', goQuiz: 'Take the quiz', goOnQuiz: 'Continue the quiz', seeQuiz: 'See answers', next: 'Up next',
  notStarted: 'Not started', at: (part, title) => `Part ${part}: ${title}`, taught: 'Taught, quiz not taken', quizResult: (right, total) => `Quiz ${right}/${total}`, quizOpen: (done, total) => `Quiz: ${done}/${total} answered`,
  finishedTitle: 'You finished this course', finishedFacts: (lessons, right, total) => `${plural(lessons, 'lesson')}, and ${right} of ${total} quiz questions right.`, another: 'Learn something else',
  wrongTitle: (count) => `Questions you missed (${count})`, wrongHint: 'Going over these helps more than repeating what you already know.', fromLesson: (no) => `Lesson ${no}`,
  fieldTitle: 'What this lesson covers', fieldGoal: 'What you can do afterwards', fieldMinutes: 'Length', fieldDay: 'Day', moveUp: 'Move up', moveDown: 'Move down', remove: 'Remove this lesson', startedLocked: 'A lesson you started stays', newLesson: 'New lesson', newTest: 'Test', needTitle: 'Every lesson needs a name.',

  ownWords: 'How I explained it', notes: 'Cheat sheet', notesHint: 'Key points you have heard and questions you missed, on one page. The speaker takes you back to the board.', coveredHint: 'Key points are covered. Think first, then tap to see.', cover: 'Cover and test myself', uncover: 'Show everything', peek: 'Covered, tap to see',
  saveNotes: 'Save to workspace', copyNotes: 'Copy', copied: 'Copied', copyFailed: 'Could not copy', saved: (path) => `Saved: ${path}`, saveProblem: (code) => (code === 'no-workspace' ? 'This chat has no open folder. Use “Copy” instead' : code === 'read-only' ? 'This chat is “Read Only”. Open the chat, switch to “Workspace Write” below the message box, then try again' : undefined), saveFailed: 'Could not save. Please try again',
  notesEmpty: 'No key points yet. Come back after the first part.', notesFailed: 'The cheat sheet did not load', slips: { key: 'Remember', example: 'Example', careful: 'Watch out', plain: 'Point', derive: 'Working', table: 'Compare', missed: 'Missed in a quiz' },
  back: 'Back to the route', lessonName: (no, title) => `Lesson ${no} · ${title}`, tabs: { board: 'Lesson', quiz: 'Quiz' }, tabsLabel: 'This lesson',
  lessonDone: 'That’s the whole lesson', lessonDoneFacts: (parts, answers) => `${plural(parts, 'part')}${answers > 0 ? `, and you answered ${plural(answers, 'question')}` : ''}. Try a few questions while it is fresh.`, lessonAllDone: 'You heard all of it and took the quiz. This lesson is done.', toQuiz: 'Take the quiz',

  quizWriting: 'Your tutor is writing the quiz…', quizWritingHint: { hint: 'Only about what this lesson covered. Usually under a minute.', over: 80 }, quizEarlyWritingHint: { hint: 'It covers the whole lesson, including parts you have not heard yet. Usually under a minute.', over: 80 }, testWritingHint: { hint: 'Based on what you have learned and what the exam asks. Usually a minute or two.', over: 140 },
  quizEarly: 'This lesson is not finished yet', quizEarlyHint: 'The quiz is prepared when the lesson ends. You can take it now, but it may ask about parts you have not heard.', quizNow: 'Write it now', quizNone: 'No quiz for this lesson yet', backToBoard: 'Back to the lesson', hearRest: 'Hear the rest of this lesson',
  right: 'Correct', wrong: 'Not quite', answerIs: 'Correct answer', youChose: 'You chose', seeOptions: 'Options', unsure: 'Not sure', unsureLine: 'That’s fine. Here is the answer.', nextQuestion: 'Next question', seeResult: 'See the result',
  astray: 'A, B, C in the explanation follow the order the question was written in. That can differ from what you see here.',
  resultTitle: (right, total) => `${right} of ${total} correct`, resultAll: 'All correct!', resultMore: 'Pick one you missed and compare your steps with the explanation.', resultUnsure: 'The questions you were unsure about are marked. Try naming the first step.',
  oneStep: topic => `Try “${topic}”. Work through the first step with the tutor, then try a new question yourself. You can also continue now.`,
  oneStepAsk: (question, picked) => `For “${question}” ${picked === undefined ? 'I was unsure' : 'I chose “' + picked + '”'}. Help me check the first step with an example, then give me a fresh question on this point in a different setting. Wait for my answer.`,
  tryOne: 'Try one in chat', askedOne: 'Asked the tutor in chat',
  explain: 'Hear the tutor explain this one', hearAsk: (question, right) => `I got this quiz question right and would like to hear it worked through: “${question}” The answer is “${right}”. Start from the question and show how one gets there, step by step.`, explainAsk: (question, chose, right) => `I missed this quiz question, please explain it again: “${question}” I chose “${chose}”; the correct answer is “${right}”.`,
  retake: 'New questions', nextLesson: (title) => `Next lesson: ${title}`, toRoute: 'Back to the route', yours: 'your choice',

  cardAsk: (count) => `Wrote ${plural(count, 'question')} about where you are`, cardPlan: (count) => `Planned ${plural(count, 'lesson')}`, cardQuiz: (title, count) => `Quiz for “${title}” is ready, ${plural(count, 'question')}`,
  cardBusy: { course_ask: 'Thinking of what to ask…', course_plan: 'Planning the lessons…', course_quiz: 'Writing the quiz…' }, cardFailed: 'This had mistakes; the tutor is rewriting it', cardOpen: 'Open',
  failed: 'That did not work. Please try again.', conflict: 'The route just changed. This is the latest version, please check it again.', loadFailed: 'This course did not open', loadFailedHint: 'Everything you covered is still there. Try once more.', retry: 'Retry',
  separator: ', ',

  ...pauseEn, checkWriting: 'Your tutor is writing questions about these…', checkWritingHint: { hint: 'Only about where you paused. Usually under a minute.', over: 80 }, checkGone: 'No questions about these yet', toBoard: 'Back to the board',
  checkResult: (right, total) => `${right} of ${total} places right`, checkAll: 'You got everything you had paused at.', checkMore: 'The ones you missed come first. Look at the board again, or have them explained.', checkRest: 'Try the missed ones again',
}

export const courseText = (locale: Locale): CourseCopy => (locale === 'zh' ? zh : en)
export const useCourseText = (): CourseCopy => courseText(useLocale())
export const getCourseText = (): CourseCopy => courseText(getLocale())
/** 开头几道标准题，用这门课自己的语言。 */
export const basicsOf = (kind: CourseKind, locale: Locale): readonly BasicQuestion[] => (locale === 'zh' ? zhBasics : enBasics)[kind]
/** 速通的那几句：多问一句有几小时。「还早」「不考试」用不上，去掉。讲法和学法也不问，上课时随时能换。 */
export function sprintBasics(locale: Locale): readonly BasicQuestion[] {
  const [way, when, feel, goal] = basicsOf('review', locale) as [BasicQuestion, BasicQuestion, BasicQuestion, BasicQuestion]
  const short = (asked: BasicQuestion): BasicQuestion => ({ ...asked, options: asked.options.slice(0, -1) })
  return [way, short(when), SPRINT_HOURS[locale], feel, short(goal)]
}

/** 每节填的都是分钟。总量保留余下的分钟，和周表逐节相加一致。 */
export function lengthText(copy: CourseCopy, minutes: number): string {
  if (minutes < 60) return copy.minutes(minutes)
  const rest = minutes % 60
  return copy.hours(Math.floor(minutes / 60)) + (rest ? ' ' + copy.minutes(rest) : '')
}
