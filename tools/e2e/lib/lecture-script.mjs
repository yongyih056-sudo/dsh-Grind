// 教学模式的剧本：示范课，和假模型扮演讲课导师时的反应。`tests/lecture/` 也用这份示范课。
export const LESSON = [
  {
    kind: 'lesson', title: 'CPU 怎么从内存里取一个数',
    card: { want: '想知道电脑从内存里取一个数，中间到底发生了什么', stuck: '以为数自己会跑过来；可是内存有那么多格子，得先说清要哪一格', because: '数据放在有编号的格子里，不先报编号，内存不知道该给哪一个', breaks: '数早就在 CPU 手边时，就不用跑这一趟', words: [{ word: '往返', en: 'round trip', plain: '一去一回，合起来算一趟', def: '一次请求从发出到收到回应的全过程' }], try: '要连着取 100 个数，时间花在哪？', next: '有没有办法少跑几趟？' },
    wonder: ['学这个有什么用？', '为什么不直接把数送过来？'],
    steps: [
      { say: '假设 CPU 想要内存里五号格子的数。这件事要三样东西配合：CPU、内存，还有中间的总线。', do: { type: 'diagram', id: 'bus', nodes: [{ id: 'cpu', label: 'CPU', row: 0, col: 0, value: '?' }, { id: 'ram', label: '内存', row: 0, col: 2, value: '[5] = 42' }], edges: [{ from: 'cpu', to: 'ram', label: '总线' }] } },
      { say: '第一步，CPU 发出去的不是数据，而是地址。它在说：我要五号格子。', do: { type: 'send', target: 'bus', from: 'cpu', to: 'ram', label: '地址 5' } },
      { say: '内存找到五号格子，把里面的四十二沿着总线送回来。', do: { type: 'send', target: 'bus', from: 'ram', to: 'cpu', label: '42' } },
      { say: '现在 CPU 手里就有四十二了。', do: { type: 'set', target: 'bus', node: 'cpu', value: '42' } },
      { say: '把刚才这一去一回记下来，合起来叫一次往返。', do: { type: 'write', id: 'steps', text: '## 读一次内存\n1. CPU → 内存：发**地址**\n2. 内存 → CPU：回**数据**\n\n取一个数要来回各走一趟，所以 $t = t_1 + t_2$' } },
      { say: '最容易记混的是第一步，先发的是地址，不是数据。', do: { type: 'mark', target: 'steps', snippet: '地址', style: 'circle', note: '不是数据！' } },
      { say: '那你来预测一下。如果 CPU 要连着取一百个数，最耽误时间的是什么？', do: { type: 'ask', question: 'CPU 要连着取 100 个数，最耽误时间的是什么？', options: ['CPU 算得太慢', '每个数都要在总线上来回一趟', '内存的格子不够用'], answer: '每个数都要在总线上来回一趟',
        replies: ['不是这个。CPU 算一次其实很快，它大半时间在干等。慢在每个数都得来回跑一趟。', '就是这个。跑一趟的时间，够 CPU 算好几百次。', '不是这个。格子够用，内存能放几十亿个数。慢在每个数都得来回跑一趟。', '那我来说：慢在每个数都得来回跑一趟。'] } },
    ],
  },
  {
    kind: 'lesson', title: '换个例子：沿着曲线往低处走', last: true, steps: [
      { say: '换个例子。从水里往外照一束光，太斜了就出不去。这条光路是算出来的，下面这条曲线也是。', do: { type: 'ray', id: 'beam', from: 'water', to: 'air', angle: 60 } },
      { say: '它先往下走，到最低点以后又往上翻。我们想找到这个最低点。', do: { type: 'plot', id: 'loss', fn: 'x^2 - 2*x + 2', xMin: -2, xMax: 4, label: '算出来的数', guess: '$x$ 从 $-2$ 走到 $4$，你觉得它会怎么变？先画一笔。' } },
      { say: '曲线是 $y = x^2 - 2x + 2$，先站在 $x = 3.5$ 这里。', do: { type: 'point', target: 'loss', x: 3.5, label: '起点' } },
      { say: '这里的坡很陡，所以往左迈一大步。', do: { type: 'point', target: 'loss', x: 2, label: '第 1 步' } },
      { say: '坡变缓了，步子也跟着变小。', do: { type: 'point', target: 'loss', x: 1.4, label: '第 2 步' } },
      { say: '写成公式就是这样：新的位置，等于旧的位置，减去步长乘以坡度。', do: { type: 'write', id: 'rule', text: '## 梯度下降\n$$x_{\\text{new}} = x - \\eta \\cdot f\'(x)$$\n- $\\eta$ 是步长，自己定\n- $f\'(x)$ 是坡度，越陡步子越大' } },
      { say: '记住越陡步子越大，这就是它能自己慢下来的原因。', do: { type: 'mark', target: 'rule', snippet: '越陡步子越大', style: 'highlight' } },
      { say: '这个办法叫梯度下降，英文是 gradient descent。', do: { type: 'term', id: 'gd', word: '梯度下降', en: 'gradient descent', def: '沿着坡度的反方向一步步走，让函数值越来越小的办法。', tex: 'x_{new} = x - \\eta f\'(x)' } },
      { say: '每一步走多远，看两样东西：步长和坡度。', do: { type: 'brace', id: 'size', title: '一步走多远', items: [{ label: '步长 learning rate', note: '自己定，一般不变' }, { label: '坡度 gradient', note: '越陡越大，到最低点变成 0' }] } },
    ],
    notes: {
      words: [
        { word: '梯度下降', en: 'gradient descent', def: '沿着坡度的反方向一步步走，让函数值越来越小的办法。', tex: 'x_{new} = x - \\eta f\'(x)' },
        { word: '学习率', en: 'learning rate', def: '每一步要迈多大的系数，记作 $\\eta$，由人来定。' },
        { word: '往返', en: 'round trip', def: '一次请求从发出到收到回应的全过程。' },
      ],
      learned: ['能说清 CPU 取一个数要先发地址、再等数据', '能沿着坡度找到曲线的最低点'],
      careful: ['先发出去的是地址，不是数据。'],
    },
  },
]

export const ANSWER = {
  kind: 'answer', title: '先发地址，是因为内存得知道找哪一格', steps: [
    { say: '好问题。你可以把内存想成一排带编号的抽屉。', do: { type: 'write', id: 'why', text: '- 内存 = 一排**带编号**的抽屉\n- 地址 = 抽屉的编号' } },
    { say: '不先说编号，内存就不知道该开哪个抽屉。', do: { type: 'mark', target: 'why', snippet: '抽屉的编号', style: 'underline' } },
    { say: '把两样放在一起看，就不会混了。', do: { type: 'versus', id: 'pair', left: { title: '地址 address', points: ['说要哪一格', 'CPU 先发出去'] }, right: { title: '数据 data', points: ['格子里放的东西', '内存后送回来'] } } },
  ],
}

/** 学习者说「讲错了吧」时，假导师认个错：划掉几个字、划掉整张图、写上对的。 */
export const FIX = {
  kind: 'answer', title: '数据走了两趟，不是一趟', correction: true, steps: [
    { say: '我从头核对了一遍，是我讲错了，这里不对。', do: { type: 'cross', target: 'steps', snippet: '数据' } },
    { say: '这张图也画错了，先划掉。', do: { type: 'cross', target: 'bus' } },
    { say: '对的写在这里。', do: { type: 'write', id: 'fixed', style: 'key', text: '对的是：**先回确认，再回数据**' } },
  ],
}

/** 主题写「学习率怎么选」的课给 `lab-walk.mjs` 用：第一段把小球放在谷底，第二段接着同一个实验换条件，再演一个超出原来滑块范围的。 */
const ball = (start, rate) => [{ key: 'start', value: start }, { key: 'rate', value: rate }]
export const LAB = [
  { kind: 'lesson', title: '学习率怎么选', card: LESSON[0].card, wonder: ['学习率是谁定的？'], steps: [
    { say: '看这个小球，学习率取 0.25，让它更新 6 次。', do: { type: 'physics', id: 'ball', model: 'descent', params: ball(0, 0.25) } },
    { say: '每更新 1 次，新的位置都等于旧的位置减去学习率乘以斜率。', do: { type: 'write', id: 'step', text: '$x_{\\text{new}} = x - \\eta \\cdot x$' } },
  ] },
  { kind: 'lesson', title: '换个起点再看', last: true, steps: [
    { say: '从 3 出发，学习率取 1.5。它来回跨过最低点，却越来越近。', do: { type: 'tune', target: 'ball', params: ball(3, 1.5) } },
    { say: '学习率取 2.2，它就越跑越远。', do: { type: 'tune', target: 'ball', params: [{ key: 'rate', value: 2.2 }] } },
    { say: '再看一块焦距 8 厘米的透镜，东西放在 60 厘米远。', do: { type: 'physics', id: 'glass', model: 'lens', params: [{ key: 'focal', value: 8 }, { key: 'distance', value: 60 }] } },
  ] },
]

/** 主题写「简支梁怎么受力」的课给 `classroom-walk.mjs` 用：16 个理工科实验分两段放上白板。 */
const show = (model, i) => ({ say: `看第 ${i + 1} 个实验，先看它自己动一遍。`, do: { type: 'physics', id: `lab${i}`, model } })
export const CLASSROOM = [
  { kind: 'lesson', title: '梁、信号和电机', card: LESSON[0].card, wonder: ['支座会往上顶吗？'],
    steps: ['simplebeam', 'aliaspair', 'tonefilter', 'threephase', 'rotatingfield', 'neutralwire', 'gridbalance', 'powerangle'].map(show) },
  { kind: 'lesson', title: '图纸、单片机和网络', last: true,
    steps: ['inertiaresponse', 'sketchlock', 'holeoffset', 'boredepth', 'gpio', 'pwm', 'irq', 'flightcap'].map((model, i) => show(model, i + 8)) },
]

// 第一次故意圈一个板书里没有的词，看插件会不会退回、导师能不能改对
const broken = structuredClone(LESSON[0])
broken.steps.find(({ do: action }) => action.type === 'mark').do.snippet = '指令'
const teach = args => ({ kind: 'tool', name: 'whiteboard_teach', args })
const textOf = content => typeof content === 'string' ? content
  : Array.isArray(content) ? content.map(part => part?.text ?? '').join('\n') : ''

/** 按学习者最后一句话和之后的工具结果决定这一步。`seq` 用来给每次插话的板书换编号。 */
export function decideLecture(messages, seq) {
  let ask = ''
  let results = []
  for (const message of messages) {
    if (message.role === 'user') {
      const said = textOf(message.content).trim()
      if (said && !said.startsWith('<system-reminder>')) { ask = said; results = [] }
    }
    if (message.role === 'tool') results.push(textOf(message.content))
  }
  if (results.some(result => result.includes('"ok":true'))) return { kind: 'text', text: '写在白板上了。' }
  if (ask.includes('请开始在白板上讲')) return teach(results.length === 0 ? broken : LESSON[0])
  if (ask.startsWith('我打断一下') && ask.includes('讲错了')) return teach(FIX)
  if (ask.startsWith('我打断一下')) return teach(JSON.parse(JSON.stringify(ANSWER).replaceAll('"why"', `"why${seq}"`).replaceAll('"pair"', `"pair${seq}"`)))
  if (/我的回答|先跳过|准备下一段/.test(ask)) return teach(LESSON[1])
  return { kind: 'text', text: '（假模型）收到。' }
}
