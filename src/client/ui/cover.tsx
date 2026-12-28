/**
 * 主题封面：按主题里的字挑一张画。同一个主题每次都是同一张。
 * 只是装饰，不代表学到了什么程度。画的出处和授权见 `art/README.md`。
 */
import { useEffect, useState, type ReactNode } from 'react'


/** 和画里那块底色同一支颜色，用在画的周围（见 `styles.ts` 的 ART）。 */
type Palette = 'sea' | 'coral' | 'sun' | 'leaf' | 'slate'
export type Subject =
  | 'math' | 'stats' | 'ai' | 'code' | 'hardware' | 'network' | 'engineering'
  | 'physics' | 'astronomy' | 'chemistry' | 'biology' | 'medicine' | 'geography' | 'psychology'
  | 'economy' | 'business' | 'history' | 'law' | 'philosophy' | 'language' | 'art' | 'music' | 'sport' | 'life' | 'other'
type Picture = readonly [words: RegExp, subject: Subject, palette: Palette]

/**
 * 从上往下找，先认出来的算数。名字越专门的越靠前：「强化学习」里有「化学」，「音乐史」里有「历史」，得先认前面那个。
 * 光一个字容易认错（「血」「星」「雨」），前后都要拦一下。
 */
const PICTURES: readonly Picture[] = [
  [/强化学习|马尔可夫|策略梯度|学习率|pytorch|tensorflow|机器学习|深度学习|监督学习|迁移学习|神经网络|人工智能|大(语言)?模型|智能体|提示词|扩散模型|注意力机制|计算机视觉|自然语言处理|transformer|chatgpt|deepseek|\b(ai|llms?|gpt|rag|nlp|agents?)\b|(machine|deep|reinforcement|supervised) learning|neural net|language model/i, 'ai', 'leaf'],
  [/心理|注意力|教育|情绪|人格|性格|焦虑|抑郁|认知偏差|潜意识|弗洛伊德|psycholog|emotion|cognitive bias|personality/i, 'psychology', 'coral'],
  [/医学|医生|药|疾病|病理|病人|诊断|急救|护理|中医|解剖|癌|糖尿病|血压|手术|感冒|发烧|营养|medic|disease|diagnos|\bdrugs?\b|pharma|nursing|cancer|diabetes|anatomy|first aid/i, 'medicine', 'leaf'],
  [/法律|法学|宪法|民法|刑法|合同|诉讼|法考|司法|律师|知识产权|版权|\blaws?\b|legal|contract|constitution|copyright/i, 'law', 'sun'],
  [/音乐|乐理|钢琴|吉他|和弦|作曲|唱歌|声乐|五线谱|节奏|\bmusic|piano|guitar|\bchords?\b|\bsinging\b|songwriting/i, 'music', 'sea'],
  [/美术|绘画|画画|素描|水彩|油画|插画|设计|摄影|色彩|构图|艺术|雕塑|书法|电影|动画|\barts?\b|drawing|painting|sketch|design|photograph|\bfilm|animation/i, 'art', 'coral'],
  [/哲学|伦理|逻辑(?!回归|电路|门)|形而上|存在主义|康德|尼采|柏拉图|苏格拉底|philosoph|ethics|metaphysic|existential|\bkant\b|nietzsche|\bplato\b/i, 'philosophy', 'sea'],
  [/概率|统计|回归(?:分析|模型)|逻辑回归|线性回归|假设检验|正态分布|抽样|数据分析|数据科学|贝叶斯|probab|statistic|regression|hypothesis test|bayes|data (analysis|science)/i, 'stats', 'sun'],
  [/天文|宇宙|黑洞|星系|恒星|行星|星座|银河|月亮|月球|月食|日食|太阳|火箭|航天|astronom|universe|cosmo|black hole|galax|planet|\bstars?\b|\bmoon|eclipse|\bsun\b|rocket/i, 'astronomy', 'slate'],
  [/光合|生物|细胞|基因|遗传|植物|进化|生态|动物|人体|血液|血为什么|心脏|大脑|病毒|细菌|疫苗|免疫|恐龙|昆虫|酶|dna|biolog|\bcells?\b|genetic|plant\b|plants|evolution|photosyn|animal|blood|\bbrains?\b|virus|bacteri|vaccin|dinosaur|insect/i, 'biology', 'leaf'],
  [/cpu|gpu|内存|芯片|计算机组成|计算机原理|电脑|处理器|操作系统|硬件|memory|\bchips?\b|computer|hardware|operating system/i, 'hardware', 'sun'],
  [/http|网络|缓存|tcp|dns|浏览器|服务器|协议|internet|network|cache|server|\bweb\b/i, 'network', 'sea'],
  [/python|java|excel|linux|kubernetes|docker|区块链|比特币|react ?(?:入门|教程|组件|hooks|native|js)|\bvue\b|代码|编程|程序|算法|列表|数组|排序|数据结构|数据库|前端|后端|软件|计算机|code|coding|program|algorithm|sql|\barrays?\b|software|\bc\+\+|\brust (lang|程序|语言)/i, 'code', 'coral'],
  [/数学|高数|密码学|函数|导数|微分|积分|微积分|极限|几何|代数|矩阵|方程|梯度|向量|数列|三角|math|calculus|derivative|integral|algebra|geometry|gradient|matri(x|ces)|equation|vector/i, 'math', 'sun'],
  [/经济|供给|供需|博弈|需求|货币|通货膨胀|通胀|利率|汇率|gdp|econom|inflation|interest rate|supply and demand/i, 'economy', 'coral'],
  [/商业|管理|营销|创业|会计|财务|金融|投资|股票|基金|理财|市场|品牌|运营|产品经理|价格|business|management|marketing|startup|accounting|financ|invest|stock|market|price/i, 'business', 'coral'],
  [/历史|近代|史(?:$|纲|学|[ ：:（(])|帝国|共和|战争|王朝|朝代|罗马|革命|古代|文艺复兴|政治|社会学|考古|histor|empire|\bwars?\b|dynasty|revolution|ancient|renaissance|politic|sociolog/i, 'history', 'sun'],
  [/地理|地质|地震|火山|气候|洋流|板块|地图|海洋|河流|季风|geograph|geolog|earthquake|volcano|climate|\bocean|plate tectonic|\bmaps?\b/i, 'geography', 'leaf'],
  [/(?<![强深优异])化学|分子|原子|电池|酸碱|酸|燃烧|生锈|晶体|元素周期|氧化|chemi|molecul|\batoms?\b|battery|\brust(s|ing)?\b|crystal|periodic table/i, 'chemistry', 'sea'],
  [/信号|控制(?:理论|工程|系统)|信息论|机械|土木|建筑|桥梁|自动化|电路|电子工程|材料力学|工程|机器人|汽车|发动机|制造|cad\b|engineer|mechanical|circuit|robot|\bengines?\b|architectur|bridge/i, 'engineering', 'sun'],
  [/物理|量子|引力|热学|传热|光学|波动|天空|光|力学|相对论|热力|电磁|地球|雪|下雨|雨滴|彩虹|闪电|打雷|天气|磁|声音|physic|quantum|gravity|\blight\b|\bsky\b|relativity|thermodynamic|\bsnow|\brain(bow|s)?\b|lightning|weather|magnet|\bsound/i, 'physics', 'slate'],
  [/运动|健身|跑步|马拉松|篮球|足球|游泳|瑜伽|羽毛球|网球|滑雪|sport|fitness|workout|running|marathon|basketball|football|soccer|swimming|yoga|tennis/i, 'sport', 'sea'],
  [/围棋|象棋|桥牌|做菜|做饭|烹饪|烘焙|做一碗|咖啡|茶|种花|园艺|收纳|旅行|旅游|育儿|开车|驾照|穿搭|睡眠|cook|recipe|baking|coffee|garden|travel|parenting|driving|sleep/i, 'life', 'sun'],
  [/语|文学|名著|红楼梦|三国演义|水浒|西游记|莎士比亚|写作|诗|单词|阅读|小说|作文|雅思|托福|english|writing|language|grammar|poem|reading|ielts|toefl|vocabulary|novel/i, 'language', 'coral'],
]
const OTHER: Picture = [/^/, 'other', 'sea']
const pictureOf = (title: string): Picture => PICTURES.find(([words]) => words.test(title)) ?? OTHER

export const paletteOf = (title: string): Palette => pictureOf(title)[2]
export const subjectOf = (title: string): Subject => pictureOf(title)[1]

/** 存成文件的课自己带着那一张封面，别的画不在文件里。 */
let own: string | undefined
export const provideCover = (src: string): void => { own = src }
/** 正常界面里封面按需向宿主取；分享文件里直接给 data URL。 */
let fetchCover: ((subject: Subject) => Promise<string | undefined>) | undefined
export function provideCoverReader(read: (subject: Subject) => Promise<string | undefined>): void { fetchCover = read }
const loaded = new Map<Subject, string>()
const loading = new Map<Subject, Promise<string | undefined>>()
export async function coverData(title: string): Promise<string | undefined> {
  if (own) return own
  const subject = subjectOf(title)
  const have = loaded.get(subject)
  if (have) return have
  if (!fetchCover) return undefined
  if (!loading.has(subject)) loading.set(subject, fetchCover(subject).then((data) => {
    if (data?.startsWith('data:image/webp;base64,')) loaded.set(subject, data)
    return data
  }).catch(() => undefined).finally(() => loading.delete(subject)))
  return loading.get(subject)
}
export const coverOf = (title: string): string => own ?? loaded.get(subjectOf(title)) ?? ''
/** 测试用：清掉分享封面和按需读取的缓存。 */
export function resetCoverForTests(): void { own = undefined; fetchCover = undefined; loaded.clear(); loading.clear() }

/** `draw`：第一次出现时像刚印出来一样，从上往下露出来。 */
export function Cover({ title, draw = false, className = '' }: { readonly title: string; readonly draw?: boolean; readonly className?: string }): ReactNode {
  const palette = paletteOf(title)
  const [src, setSrc] = useState(() => coverOf(title))
  useEffect(() => {
    if (src) return
    let live = true
    void coverData(title).then((data) => { if (live && data) setSrc(data) })
    return () => { live = false }
  }, [title, src])
  return <span className={`dt2-art dt2-art-${palette}${draw ? ' dt2-art-draw' : ''} ${className}`} aria-hidden="true"><img src={src} alt="" draggable={false} /></span>
}
