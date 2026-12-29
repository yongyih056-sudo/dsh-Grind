/**
 * 按这一节真要讲的内容，找几样可能用得上的现成实验。
 *
 * `choose.ts` 认的是课名：课名就叫「抽样分布」，才找得到抽样的实验。可是课名常常是「标准误」「解码策略」，
 * 能演的那件事写在某个知识点里，导师就不知道有现成的可用。这里把每个知识点都看一遍，再按字面有多像补几样。
 * 只报名字和它能让人看见什么，要不要用由导师看着教学需要定。名单有上限，实验再多也不会变长。
 */
import { subjects } from './labs/catalog.js'
import { aboutTerms, applicable, normalizeTopic, selectModels } from './physics/choose.js'
import { MODELS, modelOf, studies } from './physics/registry.js'

/** 学习者眼下要弄懂的这一节。`now`：他刚举手问的那句。 */
export interface ShelfLesson {
  readonly title: string
  readonly en?: string | undefined
  readonly ask?: string | undefined
  readonly points?: readonly string[] | undefined
  readonly topic?: string | undefined
  readonly unit?: string | undefined
  readonly now?: string | undefined
  readonly selected?: number | undefined
  readonly segment?: string | undefined
}
/** `sure`：说的就是这件事；不然只是字面上像，可能不合适。`point`：跟第几个知识点有关，从 1 数起。 */
export interface Offer { readonly model: string; readonly sure: boolean; readonly point?: number | undefined }

const MOST = 5
/** 字面上得有这么像才报。太低会把不相干的也报上去。 */
const ALIKE = 2.9
const MOST_ALIKE = 3
/** 比最像的那个差这么多，就只是沾边。 */
const NEAR = 0.5

/** 哪篇文章里都有、分不出讲的是什么的字。 */
const COMMON = new Set(('一个 每个 什么 怎么 为什 时候 可以 不是 就是 这个 那个 多少 没有 还是 一样 以后 以前 起来 出来 一次 每次 其他 它们 他们 自己 如果 因为 所以 但是 而是 时间 开始 写成 唯一 所有 一起 同一 怎样 验证 得到 用来 表示 之间 不同 相同 说明 知道 看出 意思 问题 情况 '
  + 'the and for with that this from into its are how why does what which when each one two more less not can you will').split(' '))
const EMPTY = /[的了吗呢是在和与把被就都也很又再不]/

/** 一段话里能认出题目的字：中文两个字两个字地看，英文看词。 */
function bits(...texts: readonly (string | undefined)[]): Set<string> {
  const out = new Set<string>()
  const text = texts.filter(Boolean).join(' ').normalize('NFKC').toLowerCase()
  for (const run of text.match(/[\u4e00-\u9fff]+/g) ?? []) {
    for (let i = 0; i + 2 <= run.length; i += 1) {
      const pair = run.slice(i, i + 2)
      if (!COMMON.has(pair) && !EMPTY.test(pair)) out.add(pair)
    }
  }
  for (const word of text.match(/[a-z][a-z-]{2,}/g) ?? []) if (!COMMON.has(word)) out.add(word.replace(/(?:ies|es|s)$/, ''))
  return out
}

interface Entry { readonly title: Set<string>; readonly controls: Set<string>; readonly head: Set<string>; readonly body: Set<string> }
interface Index { readonly entries: ReadonlyMap<string, Entry>; readonly weight: (bit: string) => number }
let built: Index | undefined
function index(): Index {
  if (built) return built
  const entries = new Map<string, Entry>()
  const seen = new Map<string, number>()
  for (const name of new Set([...Object.keys(MODELS), ...Object.keys(subjects)])) {
    const spec = modelOf(name)
    if (!spec) continue
    const study = studies[name]
    const title = bits(spec.title, spec.en)
    const controls = bits(...spec.controls.flatMap(({ label, en }) => [label, en]))
    const head = new Set([...title, ...bits(study?.why, study?.whyEn)])
    const body = new Set([...controls, ...bits(...(subjects[name]?.hint ?? []), study?.assumption)])
    entries.set(name, { title, controls, head, body })
    for (const bit of new Set([...head, ...body])) seen.set(bit, (seen.get(bit) ?? 0) + 1)
  }
  // 越少见的字越能认出是哪一个。除以总数的对数，实验再多，分数线也不用改
  const [size, full] = [entries.size, Math.log(1 + entries.size)]
  built = { entries, weight: (bit) => { const n = seen.get(bit); return n === undefined ? 0 : Math.log(1 + size / n) / full } }
  return built
}

const hits = (wanted: ReadonlySet<string>, { head, body }: Entry): [score: number, heads: number] => {
  const { weight } = index()
  let [score, heads] = [0, 0]
  for (const bit of wanted) {
    if (head.has(bit)) { score += 2 * weight(bit); heads += 1 } else if (body.has(bit)) score += weight(bit)
  }
  return [score, heads]
}

// 方向、阶段和增减是许多无关实验共用的说法，只能帮助排序，不能当作推荐的依据。
const GENERIC = new Set(('方向 水平 竖直 向右 向左 左边 右边 两边 原来 移动 大小 固定 位置 变化 观察 条件 指向 增加 减少 初始 此时 '
  + '哪些 还有 还能 系统 一条 忽略 正向 反向 为正 为负 简化 直接 收到 第一 下一 increase decrease change position initial system').split(' '))

/** 先核对对象和变量。若只靠其他描述，需要由多条独立线索相互印证。 */
function grounded(own: Set<string>, sections: Set<string>[], entry: Entry): boolean {
  const bits = [...own].filter(word => !GENERIC.has(word))
  const main = bits.filter(word => entry.head.has(word) || entry.controls.has(word))
  if (main.length < 2) return false
  const title = main.filter(word => entry.title.has(word)).length
  const controls = main.filter(word => entry.controls.has(word)).length
  if ((title >= 2 && main.length > title) || (controls >= 2 && main.length >= 4)) return true
  const evidence = bits.filter(word => entry.head.has(word) || entry.body.has(word))
  if (evidence.length >= 4 && sections.filter(field => evidence.some(word => field.has(word))).length >= 2) return true
  // 两个互相补充的知识点可以都在说同一组量，例如用割线和极限分别解释斜率。
  return main.filter(word => sections.filter(field => field.has(word)).length >= 2).length >= 2
}

export const gridFrequency = (text: string): boolean => /电网频率|负荷突变|惯性常数|惯量常数|电力系统|grid frequency|load step|inertia constant/i.test(text)
  && /频率|机械输入|frequency|mechanical (?:power|input)/i.test(text)

/** 只在本节查条件。有明确选点时，另一点的限定不能覆盖它。 */
export function allowedOffer(model: string, { title, en, ask, points = [], topic, unit, now, selected, segment }: ShelfLesson,
  observations: readonly string[] = [], vocabulary: readonly string[] = []): boolean {
  const focus = selected && points[selected - 1]
  const terms = [now, focus || undefined, segment, title, ask, en, ...observations, ...(!focus ? [...points, ...vocabulary] : [])].map(normalizeTopic).filter(Boolean)
  const text = terms.join('、')
  // 电网的功率平衡、负荷阻尼和三相电压并非化学、振子或串联谐振的实验条件。
  if (gridFrequency(text) && ['equilibrium', 'damping', 'temperament'].includes(model) && !subjects[model]?.cue.test(text)) return false
  if (model === 'rlcprobe' && /三相|three.phase/i.test(text) && !/RLC|谐振|resonan/i.test(text)) return false
  return !!modelOf(model) && !aboutTerms(terms[0] ?? '') && applicable(model, text, [text, normalizeTopic(topic), normalizeTopic(unit)].join(' '), observations.length > 0)
}

/** 缓存上限：提示词构建反复问同一节，留最近用过的这些节就够了。 */
export const OFFER_CACHE_LIMIT = 200

export interface OfferCacheStats {
  readonly size: number
  readonly hits: number
  readonly misses: number
  readonly evictions: number
  readonly limit: number
}

const cache = new Map<string, readonly Offer[]>()
let cacheHits = 0
let cacheMisses = 0
let cacheEvictions = 0

/**
 * 把全部输入编码成一个不会互相撞上的键。
 * 用数组 + JSON 而不是拼接分隔符：字符串里出现分隔符也不会串。
 * undefined 记成 null，空串、空数组、0 各自保留，所以 `en: undefined` 与 `en: ''` 不会命中同一条。
 */
function cacheKey(lesson: ShelfLesson): string {
  const { title, en, ask, points, topic, unit, now, selected, segment } = lesson
  return JSON.stringify([
    title,
    en === undefined ? null : en,
    ask === undefined ? null : ask,
    points === undefined ? null : points,
    topic === undefined ? null : topic,
    unit === undefined ? null : unit,
    now === undefined ? null : now,
    selected === undefined ? null : ['n', String(selected)],
    segment === undefined ? null : segment,
  ])
}

/** 缓存里存冻结的条目，交给调用方的是新数组和新对象，改返回值不会污染缓存。 */
function copyOffers(offers: readonly Offer[]): Offer[] {
  return offers.map((offer) => ({ ...offer }))
}

function computeOffers(lesson: ShelfLesson): Offer[] {
  const { title, en, ask, points = [], topic, unit, now, selected, segment } = lesson
  const context = [topic, title, unit, now, ask, segment]
  const found = new Map<string, Offer>()
  const add = (model: string, sure: boolean, point?: number): void => {
    const known = found.get(model)
    if (!known && allowedOffer(model, lesson)) found.set(model, { model, sure, point })
    else if (known && sure && point && (!known.point || selected === point)) found.set(model, { model, sure, point })
  }
  // 他正问着的排最前，再是课名，再是一个个知识点
  if (now) for (const model of selectModels([now], context)) add(model, true)
  for (const model of selectModels([title, ask, en], [topic, now, segment], unit)) add(model, true)
  points.forEach((point, i) => { for (const model of selectModels([point], context)) add(model, true, i + 1) })

  const [own, far] = [bits(title, en, ask, now, ...points), bits(topic, unit)]
  const each = points.map((point) => bits(point))
  // 课程和单元只消歧。一个要点以标题开头，不能算两份证据。
  const fields = [...new Set([title, en, ask, now, ...points].filter((text): text is string => !!text))]
  const sections = fields.filter(part => !fields.some(other => other !== part && other.includes(part))).map(text => bits(text))
  const alike = [...index().entries].flatMap(([model, entry]) => {
    const [score, heads] = hits(own, entry)
    if (heads < 2 || !grounded(own, sections, entry)) return []
    const [near] = hits(new Set([...far].filter((bit) => !own.has(bit))), entry)
    const total = score + near / 2
    if (total < ALIKE || !allowedOffer(model, lesson)) return []
    const best = each.map((point, i) => ({ i, score: hits(point, entry)[0] })).sort((a, b) => b.score - a.score)[0]
    return [{ model, total, point: best && best.score > 0 ? best.i + 1 : undefined }]
  }).sort((a, b) => b.total - a.total).slice(0, MOST_ALIKE)
  for (const { model, total, point } of alike) if (total >= alike[0]!.total * NEAR) add(model, false, point)
  const rank = new Map(alike.map(({ model, total }) => [model, total]))
  // 明确匹配按提问、课题、知识点顺序排列，不让相似度盖过正在问的事。
  return [...found.values()].sort((a, b) => Number(b.sure) - Number(a.sure)
    || (a.sure ? 0 : (rank.get(b.model) ?? 0) - (rank.get(a.model) ?? 0))).slice(0, MOST)
}

export function offersFor(lesson: ShelfLesson): Offer[] {
  const key = cacheKey(lesson)
  const cached = cache.get(key)
  if (cached !== undefined) {
    cacheHits += 1
    // 命中后挪到队尾：淘汰时先丢最久没用的。
    cache.delete(key)
    cache.set(key, cached)
    return copyOffers(cached)
  }
  cacheMisses += 1
  const stored: readonly Offer[] = Object.freeze(computeOffers(lesson).map((offer) => Object.freeze({ ...offer })))
  cache.set(key, stored)
  if (cache.size > OFFER_CACHE_LIMIT) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) {
      cache.delete(oldest)
      cacheEvictions += 1
    }
  }
  return copyOffers(stored)
}

export function offerCacheStats(): OfferCacheStats {
  return { size: cache.size, hits: cacheHits, misses: cacheMisses, evictions: cacheEvictions, limit: OFFER_CACHE_LIMIT }
}

/** 测试用：清空缓存和计数。 */
export function clearOfferCache(): void {
  cache.clear()
  cacheHits = 0
  cacheMisses = 0
  cacheEvictions = 0
}
