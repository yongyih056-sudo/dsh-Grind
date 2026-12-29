/**
 * offersFor 缓存基准。
 *
 * 先构建，再运行（脚本只读 lib 构建产物，不自己构建）：
 *   corepack pnpm build
 *   node tools/bench/offers.mjs
 *
 * 旧版没有缓存时，冷、热两行应接近；新版热调用应明显更快。
 * 冷调用用每轮不同的 segment 保证是第一次问；热调用反复问同一批输入。
 */
import { performance } from 'node:perf_hooks'
import { offersFor } from '../../lib/model/lecture/shelf.js'
import { measure } from './time.mjs'

const BASE = [
  { title: '标准误', en: 'Standard error', ask: '同一个均值，抽一次准，还是抽很多次才准？', topic: '统计推断入门', unit: '抽样与估计', points: ['标准误（standard error）：样本均值在反复抽样中波动的大小', '样本量的作用：每组多抽几个数，各组的均值就挤得更近', '标准差与标准误的区别：一个说单个数据，一个说均值'] },
  { title: '区间估计', en: 'Interval estimation', ask: '95% 说的到底是什么的 95%？', topic: '统计推断入门', unit: '抽样与估计', points: ['区间估计：用一个范围而不是一个数去估计参数', '置信水平：反复抽样做很多次，区间盖住真值的比例', '常见误解：不能说真值有 95% 的可能落在这一个区间里'] },
  { title: '频率与概率', en: 'Frequency and probability', ask: '抛 10 次有 7 次正面，硬币就不公平吗？', topic: '概率论', unit: '概率的含义', points: ['频率的稳定性：抛的次数越多，正面的比例越靠近概率', '小样本的波动：次数少时，比例忽高忽低很正常'] },
  { title: '阳性预测值', en: 'Positive predictive value', ask: '查出阳性，真得病的可能有多大？', topic: '循证医学基础', unit: '诊断试验', points: ['灵敏度与特异度：有病时查出来、没病时不误报的比例', '基率（base rate）：人群里本来有多少人得病', '阳性预测值：所有阳性里真得病的占多少'] },
  { title: '混杂因素', en: 'Confounding', ask: '每个科室都更好，合起来怎么反而更差？', topic: '数据分析', unit: '比较两组', points: ['分组比较：先在同类里比，再合起来看', '合计与分组结论相反：两组里难题和简单题的占比不同'] },
  { title: '优化算法', en: 'Optimization', ask: '参数每次该挪多少？', topic: '机器学习', unit: '训练模型', points: ['损失函数：用一个数说预测差了多少', '更新一步：沿着斜率的反方向挪动参数', '步长太大：参数在最低点两边来回跳，甚至越跳越远'] },
  { title: '解码策略', en: 'Decoding strategies', ask: '同一句提示，为什么每次回答不一样？', topic: '大语言模型原理', unit: '生成文本', points: ['logits：模型给每个 token 打的分', 'temperature：先除以它再做 softmax，决定概率有多集中', 'top-p：只在概率加起来够大的几个 token 里挑'] },
  { title: 'Transformer 编码器层', en: 'Transformer encoder layer', ask: '一个 token 怎么知道该看谁？', topic: '大语言模型原理', unit: '模型结构', points: ['自注意力（self-attention）：每个 token 按相关程度汇总别的 token', '前馈网络：对每个位置单独再加工一次'] },
  { title: '链式法则与参数更新', en: 'Chain rule and updates', ask: '最后错了一点，前面每个权重各担多少？', topic: '深度学习', unit: '训练网络', points: ['前向计算：从输入一路算到损失', '误差往回传：从输出开始，逐层算出每个权重的梯度'] },
  { title: '特征图', en: 'Feature map', ask: '网络怎么从一堆像素里看出一条边？', topic: '深度学习', unit: '图像模型', points: ['卷积核（kernel）：一小块权重，在图上一格一格滑过去', '特征图：每个位置算出的响应排成的新图'] },
  { title: '瞬时变化率', en: 'Instantaneous rate of change', ask: '一个瞬间没有长度，速度从哪来？', topic: '微积分', unit: '变化率', points: ['平均变化率：曲线上两点连线的斜率', '极限：让两点不断靠近，看斜率趋近哪个数'] },
  { title: '曲边梯形的面积', en: 'Area under a curve', ask: '边是弯的，面积怎么算？', topic: '微积分', unit: '累积', points: ['分割：把区间切成很多小段，每段用矩形代替', '求和与极限：切得越细，矩形面积之和越接近真实面积'] },
  { title: '矩阵的对角化', en: 'Diagonalization', ask: '有没有一组方向，让矩阵只剩拉伸？', topic: '线性代数', unit: '矩阵的结构', points: ['不变的方向：变换以后还落在原来那条直线上的向量', '对角化：换到这些方向上，矩阵只剩对角线'] },
  { title: '机械能守恒', en: 'Conservation of mechanical energy', ask: '弹簧推开木块，能量去哪了？', topic: '高中物理', unit: '机械能', points: ['弹性势能：弹簧被压缩时存着的能量', '动能与势能互相转换：木块经过平衡位置时最快'] },
  { title: '发电机的原理', en: 'How a generator works', ask: '转一转线圈，电从哪来？', topic: '高中物理', unit: '电与磁', points: ['磁通量：穿过线圈的磁感线有多少', '感应电动势：磁通量变得越快，它越大'] },
  { title: '光的粒子性', en: 'Particle nature of light', ask: '灯调得再亮，为什么也打不出电子？', topic: '近代物理', unit: '量子论的开端', points: ['光子能量：只由频率决定', '逸出功：电子要离开金属至少需要的能量'] },
  { title: '反应速率方程', en: 'Rate laws', ask: '浓度降了一半，反应也慢一半吗？', topic: '物理化学', unit: '化学动力学', points: ['速率方程：速率怎样随浓度变', '半衰期：一级反应里，每过同样的时间浓度减半'] },
  { title: '勒夏特列原理', en: "Le Chatelier's principle", ask: '往平衡里再加一点反应物会怎样？', topic: '高中化学', unit: '化学平衡', points: ['动态平衡：正反应和逆反应一样快', '平衡的移动：加入反应物以后，两个方向的快慢变得不同'] },
  { title: '指示剂的选择', en: 'Choosing an indicator', ask: '差一滴，颜色就变了？', topic: '分析化学', unit: '容量分析', points: ['滴定突跃：接近终点时，一滴碱就让 pH 猛地跳一大截', '变色范围：指示剂在哪一段 pH 里换颜色'] },
  { title: '种内竞争', en: 'Intraspecific competition', ask: '数量越多，长得越快吗？', topic: '生态学', unit: '种群', points: ['资源有限：每个个体分到的变少', '环境容纳量：数量接近它时，增长慢下来，曲线呈 S 形'] },
  { title: '细胞的吸水和失水', en: 'Water uptake and loss in cells', ask: '萎蔫的菜叶泡在水里为什么又挺起来？', topic: '高中生物', unit: '物质的运输', points: ['半透膜：水能过，溶质过不去', '渗透：水从溶质少的一侧往多的一侧净移动'] },
  { title: '价格管制', en: 'Price controls', ask: '房租不许涨，租房的人一定受益吗？', topic: '微观经济学', unit: '政府与市场', points: ['最高限价：法律规定的最高价格', '短缺：限价低于均衡价格时，想买的比想卖的多'] },
  { title: '调用栈与栈溢出', en: 'Call stack and stack overflow', ask: '函数自己调用自己，电脑怎么记得住？', topic: '程序设计', unit: '函数', points: ['栈帧：每次调用各存一份局部变量', '递归的返回：最里面一层先结束，再一层层往回算'] },
  { title: '网页加载时间', en: 'Page load time', ask: '带宽翻倍了，网页怎么还是慢？', topic: '计算机网络', unit: '性能', points: ['带宽与时延：一个说每秒能传多少，一个说一趟要多久', '往返时延：发出请求到收到第一个字节，要来回跑一趟'] },
  { title: '完备统计量', en: 'Complete statistic', ask: '怎样才算没有多余的信息？', topic: '数理统计', unit: '指数族与完备性', points: ['完备统计量：若其函数的期望对所有参数都为零，该函数几乎处处为零', '验证方法：把零期望写成求和方程，再用幂级数的唯一性'] },
  { title: '要约与承诺', en: 'Offer and acceptance', ask: '口头答应算不算数？', topic: '合同法', unit: '合同的订立', points: ['要约：内容具体，表明一经接受就受约束', '承诺：对要约内容完全同意的表示'] },
  { title: '意象', en: 'Imagery', ask: '月亮为什么总和思乡在一起？', topic: '中国古典诗歌', unit: '唐诗', points: ['意象：寄托了情感的具体事物', '反复使用：同一个意象在许多诗里带着相近的情感'] },
  { title: '行为面试法', en: 'Behavioral interviewing', ask: '怎么问，才听得到真话？', topic: '招聘与面试', unit: '提问', points: ['行为问题：请对方讲一件真做过的事', '追问细节：当时的情况、做了什么、结果怎样'] },
]

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

const COLD_ROUNDS = 4
// 先拿不参与计时的几节把 JIT 预热；新版也会顺手填几条缓存，但不影响后面的输入。
for (const [i, lesson] of BASE.slice(0, 8).entries()) offersFor({ ...lesson, segment: `bench-warmup-${i}` })

const cold = []
for (let round = 0; round < COLD_ROUNDS; round += 1) {
  const inputs = BASE.map((lesson) => ({ ...lesson, segment: `bench-cold-${round}` }))
  const started = performance.now()
  for (const input of inputs) offersFor(input)
  cold.push((performance.now() - started) / inputs.length)
}
const coldMs = median(cold)

const warmInputs = BASE.map((lesson) => ({ ...lesson }))
for (const input of warmInputs) offersFor(input)
const warm = measure(() => { for (const input of warmInputs) offersFor(input) }, 1, { warmup: 2, rounds: 5, minRoundMs: 100 })
const warmMs = warm.wallMs / warmInputs.length

const one = warmInputs[0]
for (let i = 0; i < 10; i += 1) offersFor(one)
const single = measure(() => offersFor(one), 10, { warmup: 5, rounds: 5, minRoundMs: 100 })

const fmt = (value) => value.toFixed(3)
console.log('offersFor benchmark (lib build)')
console.log(`lessons per pass: ${BASE.length}; cold rounds: ${COLD_ROUNDS}`)
console.log(`cold (first call per input): ${fmt(coldMs)} ms/call  [${cold.map(fmt).join(', ')}]`)
console.log(`warm (repeated input):       ${fmt(warmMs)} ms/call  (${warm.iterations} passes/round)`)
console.log(`speedup:                     ${(coldMs / warmMs).toFixed(1)}x`)
console.log(`single lesson warm:          ${fmt(single.wallMs)} ms/call`)
