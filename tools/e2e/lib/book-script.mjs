// 学习者带着《热学小课本》来上课时，假导师怎么做：先读书，再摸底、排课、把书页摆上白板讲。故意犯两个错，看插件退不退回。
const tool = (name, args) => ({ kind: 'tool', name, args })
const lesson = (title, en, pages, points) => ({ kind: 'lesson', title, en, goal: `能用自己的话说清${title}`, points, minutes: 15, day: 1, ...(pages ? { pages } : {}) })
const plan = (book, pages) => ({ note: '照着书的顺序来：先看它怎么变凉，再看那条公式。', lessons: [lesson('热传递与温差', 'Heat transfer', pages && { book, from: 7, to: 8 }, ['差得多凉得快', '最后停在室温']), lesson('牛顿冷却定律', 'Newton\'s law of cooling', pages && { book, from: 9, to: 10 }, ['成正比', '公式里的 20 和 70'])] })
const part = (book, snippet) => ({
  kind: 'lesson', title: '刚倒出来的时候凉得最快', covers: [1, 2], last: true,
  card: { want: '想知道这杯咖啡再放多久能喝', stuck: '按每分钟降一样多去算，越往后差得越远；得看它和屋里差几度', because: '热是从烫的地方往凉的地方跑，差得越多跑得越快', words: [], try: '一杯冰水放在屋里会怎样变暖？' },
  wonder: ['学这个有什么用？', '最后会凉到几度？'],
  notes: { words: [{ word: '温差', en: 'temperature difference', def: '两个物体温度的差。热总是从高温的一方传向低温的一方。' }], learned: ['能说清一杯咖啡为什么先快后慢地变凉'], careful: ['最后停在室温，不是 0 度。'] },
  steps: [
    { say: '我们翻到书上第 5 页。它一开头就说了一件有意思的事。', do: { type: 'page', id: 'sheet', book, page: 7, focus: '刚倒出来的咖啡' } },
    { say: '看这半句。差得最多的时候，凉得最快。', do: { type: 'mark', target: 'sheet', snippet, style: 'highlight' } },
    { say: '我把它画成一条线。你看，前面很陡，后面越来越平。', do: { type: 'plot', id: 'cool', fn: '20 + 70*exp(-0.12*x)', xMin: 0, xMax: 30, label: '咖啡的温度' } },
    { say: '书上还有一句，说它最后停在哪。', do: { type: 'mark', target: 'sheet', snippet: '最后停在室温', style: 'circle' } },
    { say: '所以记住两件事。', do: { type: 'write', id: 'two', style: 'key', text: '- 差得越多，凉得越快\n- 最后停在**室温**' } },
    { say: '书上这张图，画的就是我们刚才那条线。', do: { type: 'mark', target: 'sheet', snippet: '图 2-1 一杯咖啡的温度', style: 'underline' } },
    { say: '左边这一段最陡，凉得最快。', do: { type: 'mark', target: 'sheet', snippet: '最陡的一段', style: 'highlight', note: '凉得最快', area: { x: 22, y: 33, w: 14, h: 13 } } },
  ],
})
const answer = (seq) => ({ kind: 'answer', title: '因为差得多，热就跑得快', steps: [
  { say: '你圈的这句，说的是热跑得有多快。', do: { type: 'write', id: `why${seq}`, text: '- 和房间差 70 度：热跑得快\n- 只差 7 度：热跑得慢' } },
  { say: '再看书上这几个字，差得越少，凉得越慢。', do: { type: 'mark', target: 'sheet', snippet: '差得越少，凉得越慢', style: 'underline' } },
] })

/** 这一步该做什么；不是照着书上的课就没有。`results`：这一轮工具都回了什么。 */
export function decideBook({ said, state, results, next, open, seq }) {
  const book = /^- (b[0-9a-f]{10}) /m.exec(state)?.[1]
  if (!book) return undefined
  const read = results.some((text) => text.includes('--- sheet'))
  // 网上的一门课：先读大纲，再照它的顺序排
  const web = state.includes('(a website, ')
  if (web && /course_ask now|course_plan now/i.test(next) && !read) return tool('book_read', { book, from: 1, to: 3 })
  if (web && /course_plan now/.test(next)) return tool('course_plan', { note: '照课程日程的顺序来，先补一点 C 语言的指针。每周的截止时间是给那边学生的，没有照搬。', lessons: [
    lesson('进程和系统调用', 'Processes and system calls', { book, from: 1, to: 1 }, ['进程是什么', '一次系统调用经过哪里']),
    lesson('页表', 'Page tables', { book, from: 2, to: 3 }, ['虚拟地址怎么变成物理地址', '一级一级地查']),
  ] })
  if (said.startsWith('我打断一下') || said.startsWith('我在白板上圈')) return results.some((text) => text.includes('"ok":true')) ? { kind: 'text', text: '好了，回到白板上看吧。' } : tool('whiteboard_teach', { ...answer(seq), lesson: open })
  if (next.includes('call course_ask now') || next.includes('Call course_ask now')) return read ? tool('course_ask', { questions: [{ question: '书上「冷却」这一章，你看过吗？', options: ['没看过', '看过，没看懂那张图', '看懂了'] }] }) : tool('book_read', { book, from: 7 })
  if (/course_plan now/.test(next)) {
    if (!read) return tool('book_read', { book, from: 7, to: 10 })
    if (state.includes('线代小课本')) return tool('course_plan', { note: '先用消元法解出交点，再看两条直线平行时会发生什么。', lessons: [
      lesson('消元法', 'Elimination', { book, from: 7, to: 8 }, ['消去未知数', '回代']),
      lesson('方程组的解', 'Solutions', { book, from: 9, to: 10 }, ['平行', '重合']),
    ] })
    // 第一次忘了写是哪几页，要被退回来
    return tool('course_plan', plan(book, results.length > 1))
  }
  // 学习者还没打开的那一节，第一段也照样先读、先写好
  const early = results.some((text) => text.includes('"ok":true') && text.includes('"part"')) ? undefined : /prepare lesson (l\d+) before/.exec(next)?.[1]
  if (early || /Call whiteboard_teach (again )?now/.test(next)) {
    if (!read) return tool('book_read', { book, from: 7, look: true })
    // 第一次圈的字书上没有，要被退回来
    return tool('whiteboard_teach', { ...part(book, results.length > 1 ? '差得最多，所以凉得最快' : '温度差最大'), lesson: early ?? open })
  }
  return undefined
}
