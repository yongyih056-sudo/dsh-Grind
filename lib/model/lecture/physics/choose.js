/** 给正在写讲稿的导师一次具体提醒。按本段的话、单元和课程挑选，保留学科边界。 */
import { subjects } from '../labs/catalog.js';
import { contextualTopic } from '../labs/topic-context.js';
import { otherExample } from '../labs/topic-limits.js';
import { route } from '../labs/topic-groups.js';
import { imagingTask } from './waves.js';
const cues = [
    ...Object.entries(subjects).map(([name, lab]) => [name, lab.cue]),
    ['buoyancy', /浮力|浮沉|沉浮条件|阿基米德原理|浮在水|漂在水|排开.{0,3}水|\bbuoyan(?:t|cy)\b|archimedes['’]s? principle/i],
    ['pressure', /压强|静水压|hydrostatic pressure|fluid pressure|water pressure/i],
    ['phase', /熔化(?:热|曲线|过程)|沸腾(?:时|曲线|过程)|冰.{0,6}(?:熔化|融化|加热)|水(?:的)?沸腾|熔点(?:和|与)沸点|加热.{0,6}冰|汽化热|物态变化|heating curve|latent heat|melting ice|melting and boiling/i],
    ['heat', /热传递|热平衡|冷热水|heat transfer|thermal equilibrium|^heat$/i],
    ['gas', /理想气体|玻意耳定律|查理定律|ideal gas|boyle.?s law/i],
    ['collision', /一维碰撞|弹性碰撞|非弹性碰撞|动量|恢复系数|\b(?:in)?elastic collision|conservation of momentum|one[- ]dimensional collision/i],
    ['spring', /胡克定律|简谐(?:运动|振动)|弹性势能|弹性形变|弹簧(?!床|刀|鞋)|劲度系数|hooke.?s law|spring[- ]mass|spring oscillator|simple harmonic motion/i],
    ['pulley', /阿特伍德(?:机|装置)|滑轮|atwood.{0,3} machine|\bpulleys?\b/i],
    ['incline', /斜面|inclined plane|forces on an incline/i],
    ['projectile', /自由落体|平抛|竖直上抛|斜抛|抛体运动|projectile motion|\bfree fall\b/i],
    ['motion', /^motion$|匀(?:变速|加速|减速|速)(?:直线)?运动|匀变速|匀减速|刹车距离|刹车时|制动距离|速度时间图|constant acceleration|kinematics/i],
    ['pendulum', /单摆|摆长|摆球|pendulum/i],
    ['orbit', /卫星.{0,5}(?:绕地|轨道)|地球同步轨道|orbital speed|satellite orbit|circular orbit/i],
    ['induction', /电磁感应|楞次定律|感应电动势|感应电流|electromagnetic induction|faraday.{0,3} law|lenz.{0,3} law/i],
    ['magnetic', /洛伦兹力|磁场中的质子|(?:质子|带电粒子).{0,8}磁场|磁场.{0,8}(?:质子|带电粒子)|lorentz force|(?:charged particle|proton).{0,15}magnetic field/i],
    ['circular', /圆周运动|向心力|向心加速度|centripetal|circular motion/i],
    ['lever', /杠杆|力矩平衡|平衡力矩|\blevers?\b|balanced torques/i],
    ['force', /牛顿第二定律|摩擦力|水平推力|Force & friction|newton.?s second law|\bfriction\b/i],
    ['interference', /波的叠加|相消干涉|相长干涉|波的干涉|wave interference/i],
    ['sound', /声波|疏密波|声音的传播|longitudinal (?:sound )?wave|sound waves?/i],
    ['wave', /横波|波速与波长|机械波|transverse wave/i],
    ['lens', /凸透镜|会聚透镜|convex lens|converging lens/i],
    ['field', /点电荷|库仑定律|point charge|coulomb.?s law/i],
    ['photoelectric', /光电效应|逸出功|光电子的|photoelectric effect/i],
];
const candidates = route(cues);
// 问读法、查就业方向时，课题只是这句话里的一个词。
const aboutWords = /(?:这个词|单词|英文|英语|拼音|名字)(?:的)?(?:读音|拼写|怎么(?:念|读|拼|说))|(?:怎么念|怎么拼写|怎么发音|[a-z][.a-z+-]*\s*怎么读)$|翻译成(?:中文|英语|英文)|就业(?:前景|方向)|职业前景|求职路线|的历史人物|\b(?:as a surname|career prospects|job prospects|how (?:do I|to) pronounce|pronunciation of)\b/i;
export const aboutTerms = (s) => aboutWords.test(s) || /(?:背|听写|拼写|翻译).{0,6}(?:单词|词汇)|怎么拼写|这个词怎么读|造(?:一|两|几)?句|\b(?:spelling|vocabulary) (?:quiz|test)\b/i.test(s);
// 短标题是入口，不是承诺能演同名领域里的每道题。先排除同名词和明确不合模型的题型。
const different = {
    pendulum: /双摆|耦合摆|倒立摆|双重摆|double pendulum|coupled pendul|inverted pendulum/i,
    normalmodes: /安全模式|普通模式|display mode|normal mode of operation/i,
    phasespace: /量子|复分析|有界整函数|哈密顿量算符|量子比特|quantum|holomorphic|bounded entire/i,
    groupmeans: /重复测量|双因素|二因素|协方差分析|多元方差分析|GLM[- ]?4|大模型|智谱|two.way|repeated measures/i,
    pidcontrol: /进程|Linux|进程号|process ID/i,
    huffman: /演员|电影|遗产|篮球|hoffman film/i,
    renewal: /软件|系统更新|版本|升级|客户端|缓存|参数更新|数据更新|模型更新|梯度更新|泊松过程的强度估计|非齐次|inhomogeneous|software update/i,
    martingale: /几何布朗|分数布朗|布朗桥|股票|Black.Scholes|geometric Brownian|fractional Brownian|Brownian bridge/i,
    primecount: /等差数列中|孪生素数猜想|素数定理的证明|黎曼猜想|primality test|proof of the prime number theorem/i,
    remainders: /加密|解密|密码|RSA|私钥|攻击|cryptograph|signature|cracking/i,
    maxflow: /网络流量|网络流行|客流量|流量套餐|最大流量|最大流速|流体|network traffic|maximum flow rate|network flow rate/i,
    party: /经济增长|经济学|Ramsey model|母函数求递推|指数生成函数/i,
    surfaces: /网络拓扑|拓扑排序|交换机|拓扑绝缘体|拓扑材料|网络基本群|基本群众|拓扑空间中的分离/i,
    knot: /鞋带|如何系|打领带|中国结编法|knot tying/i,
    metricplane: /透视画法教程|透视绘画|摄影构图|几何画板安装|摄影机校正|透视校正/,
    transport: /搬家|物流|物体平行移动|平移作图|图形平行移动|运输成本|parallel transportation/i,
    dihedral: /微信群|群聊|社群|群发|学习群|交流群|群论坛|群论战|置换群的阶|对称群S|alternating group/i,
    cosets: /微信群|群聊|亲子群|电子群|粒子群|原子群|亚群分析|subgroup analys|group chat/i,
    residues: /理想气体|环境|戒指|环路|循环|光环|年轮|哈希环|生态|金融圈|哈希表|多项式环|多项式域|扩域|extension field|polynomial ring/i,
    uniform: /一致收敛速度的估计|随机变量|经验风险|概率论|级数一致收敛|函数项级数|uniform convergence of series/i,
    measure: /中心性测度|风险测度|测度论中的概率|概率测度|风险度量|measure of risk/i,
    raster: /光栅衍射|光栅传感器|光栅方程|地图数据|GIS|数字高程|grating|geographic/i,
    lightpath: /焦距|透镜|折射率|玻璃|镜片|光线追踪算法优化|显卡|显卡推荐|GPU benchmark|lens design/i,
    testcut: /地理|人口覆盖|网络覆盖|信号覆盖|医保|统计推断|置信区间/,
    gitgraph: /git bisect|分支预测|合并冲突解决|rebase conflict|reset password/i,
    kvreuse: /数据库|排名算法|优先队列|堆排序|流式计数|数据结构|top.k query/i,
    qgrid: /深度强化学习网络|DQN|连续动作|policy gradient/i, bandit: /老虎机游戏|赢钱|投注|赌场|betting|casino/i,
    perspective: /绘画|素描|消失点|摄影|透镜|射影几何|心态|写作|摄影技巧|vanishing point/i,
    axesfit: /核技巧|核函数|非线性|soft.margin|kernel|人脸识别|镇痛|主成分回归/i,
    diffusion: /气体|布朗|热传导|溶液|细胞|扩散方程|稳定扩散安装|安装教程|diffusion equation/i,
    retrieval: /rag doll|ragtime|布娃娃|钢琴|抹布/i,
    astar: /矩阵|复共轭|共轭转置|伴随算子|字符串|正则|星号|matrix|kleene|regular expression|multiply|multiplication|A\s*\*\s*[B-Z]\b/i,
    minimax: /下界证明|统计决策|逼近|最小二乘|函数逼近|定理证明|regret|approximation/i,
    guardcells: /栈溢出递归|内存地址|利用|shellcode|attack|exploit/i,
    trustboundary: /攻击代码|实战|构造攻击|payload|exploit|bypass|绕过/i,
    redelivery: /幂等矩阵|幂等元|幂等半群|HTTP|幂等映射|恒等函数|线性代数/i,
    shuffle: /洗牌|播放器|扑克|shuffle dance|随机播放/i,
    blockmode: /欧洲央行|央行|货币政策|利率|通胀|点击率|central bank|interest rate|monetary policy|cricket/i,
    keymath: /攻击|破解|分解|密钥恢复|漏洞|伪造|attack|crack|break |factoriz|factoring|padding|key recovery|TLS|签名/i,
    digest: /一致性散列|哈希表|哈希环|一致性哈希|哈希冲突|哈希索引|布隆|装填因子|哈希分片|数字签名法|手写签名|加盐做菜|attack|crack|cracking|破解|攻击|MD5|collision|hash table|consistent hashing/i,
    capnet: /帽子|瓶盖|利率上限|市值|market cap|baseball|salary|polar cap|cap and trade|swim cap|cap rate|气象|蛋白|翻译|首字母/i,
    raft: /漂流|皮筏|木筏|救生筏|游戏|生存|rafting|boats?|river|game|life raft|lipid|脂筏/i,
    bft: /拜占庭帝国|拜占庭建筑|历史|painting|empire/i,
    causalclock: /内存模型|Java|同步电路|时钟频率/i,
    handshake: /TLS\s*1\.[012]|TLS\s*0[- ]RTT|session resumption|pre[- ]shared|thread[- ]local|线程局部|双向认证|会话恢复|加密套件|重放攻击/i,
    httpcache: /HTTP\/3|QUIC|CDN.{0,5}调度算法|缓存投毒/i,
    normalform: /函数依赖注入|程序依赖|物理量纲|设计范式|编程范式/i, joincost: /网络连接|连接顺序.{0,5}电路|硬件连接|数据库连接池|门电路|软件安装/i,
    writelog: /文件系统日志|硬链接|inode|预写日志文件格式/i,
    container: /电容器|盛水|物流|气体|液体|化学|气密|酒精|塑料|玻璃|压强|气缸|水槽|压力|储存|食物|水杯|铁制|密闭|摆放|运输|java |jvm|C\+\+|数据结构|容器类|集装箱|容器查询|CSS|仓库镜像|dockerfile|compose|图形界面|container ship|pressure vessel|gas |food /i,
    inode: /数据库|WAL|MySQL|postgres|符号链接的解析|索引节点故障/i,
    mesi: /CDN|分布式|网页|浏览器|Redis|数据库|web cache|DNS|http/i,
    capture: /闭包|摄像|捕获异常|正则表达式|regex|exception|closure/i,
    variance: /统计|协方差|相关系数|物理|广义相对论|协变导数|样本|tensor|covariant derivative/i,
    parsing: /英语|语言学|自然语言|句法树|linguistics|English grammar|natural language/i,
    garbage: /小区|塑料|生活垃圾|环保|废品|垃圾分类|社区|可回收|废物|recycling|municipal/i,
    tape: /停机问题|判定性|图灵测试|图灵机等价|halting problem|turing test/i,
    diagonal: /停车|空调|设备|运行维护|宕机|停机时间|停机维护|水泵|机组/,
    reduction: /(?:numpy|np\.|护理|医学|护士|语法|名词短语|participle|noun phrase|clinic|nurse|SVM|神经网络)/i,
    contours: /梯度|偏导|最速下降|方向导数|gradient|directional derivative/i,
    higher: /全纯函数|MapReduce|分布式|随堂地图|signal processing/i,
    rotations: /旋转矩阵|AVL.{0,5}定位|删除|delete|deletion|vehicle location/i,
    kmp: /通配符|模糊匹配|正则表达式|wildcard|fuzzy matching/i,
    subsets: /细胞|元胞|自动驾驶|去除空转移|最小化|词法分析器|minimi[sz]ation|cellular/i,
    nesting: /上下文无关语言的?泵引理|上下文无关泵引理|非上下文无关|pumping lemma for (?:context|CFL)/i,
    entropy: /信息熵|交叉熵|熵编码|条件熵|量子熵|joint entropy|shannon|machine learning/i,
    capillary: /血管|毛细血管|表面张力计|表面张力测量|表面张力造成的压强差|肥皂泡|肺泡|液滴|拉普拉斯压强|blood|soap bubble/i,
    contactheat: /热传导方程|导热方程|傅里叶定律|导热率测试|黑体|heat conduction equation/i,
    standing: /微波炉|电磁波|空气柱|开管|闭管|驻波比|standing wave ratio|organ pipe/i,
    doppler: /光学|相对论|光谱|红移|雷达|超声|医学|星系|light|stellar|medical|radar|relativistic/i,
    bernoulli: /微分|统计|概率|方程的解法|伯努利试验|differential|bernoulli trial/i,
    forceddrive: /电路|RLC|核磁|磁共振|共振结构|光学共振|情绪|社会|共鸣|MRI|resonant circuit/i,
    spinwork: /量子|光子|自旋|电子|quantum|spin operator/i,
    energytrack: /设计|游乐园推荐|门票|营销|人生|股价|股票|情绪|票价|theme park/i,
    equalarea: /逃逸|双曲线轨道|抛物线轨道|第二宇宙速度|hyperbolic orbit/i,
    turntable: /气旋|洋流|经纬度|地转偏向|天气系统|气象|傅科摆|ocean current/i,
    boxwell: /有限深|有限高|三维|二维|双势阱|三角势阱|(?<!in)finite square well|3D|2D|double well/i,
    tunneling: /含时薛定谔|氢原子|势阱|谐振子|三维|time.dependent|oscillator|hydrogen|particle in a box/i,
    packet: /光学波包|电磁波|信号处理|uncertainty of measurement/i,
    grating: /光栅化|光栅图像|光栅扫描|光栅显示|光栅渲染|晶格衍射|布拉格|双缝/,
    twoslit: /量子测量|路径信息|电子双缝|单光子|which.path|single photon|electron double/i,
    lightclock: /引力|黑洞|广义相对论|gravitational/i,
    simultaneity: /事务|并发|同时性偏差|语言学|因果推断|数据库/,
    field: /[两二多2]个?(?:相同|异号|同号)?点电荷|电势(?!差)|高斯面|electric potential|two point charges/i,
    gaussball: /感应电势|电势能|电势差|电极电势|氧化还原|化学电势|引力|磁通量|磁场高斯|gauss.{0,9}magnet|electrode potential/i,
    rlcprobe: /并联|parallel|瞬态|transient/i, currentprobe: /RLC|RC\s*电路|电感|电容|交流电路|capacitor/i,
    market: /(?:软件|用户|产品|业务|客户|系统|项目|功能|版本|变更管理|研发|产品经理).{0,8}需求量?(?:的)?(?:变动|变更)|需求变动管理|requirements? (?:change|management)/i,
    temperature: /情绪|情感|体温|气象|水温|水的温度|沸腾|热力学|温度传感器|测温|温度计|室温|天气|mood|weather/i,
    attention: /不集中|专注力|注意力缺陷|心理学|人脑|注意力训练|psychology|attention deficit/i,
    descent: /识字率|升学率|学习率统计|学习效率|(?:学员|课程|学生)的?学习率|学习率(?:调度|衰减)|learning rate (?:schedule|decay)/i,
    secant: /协变导数|covariant derivative|偏导数|高阶导数|二阶导数|方向导数|金融|证券|期权|期货|衍生品|financial|partial derivative|higher[- ]order|derivative works?|derivatives? (?:trading|market|contracts?|securities)|derivative of (?:a |the )?constant/i,
    riemann: /反常积分|广义积分|多重积分|二重积分|improper integral/i,
    complex: /重[复複]数|恢复数|反复数|奇复数|单复数|名词|复数(?:形式|后缀|变形|结尾|名词|的?[加减除]法)|复数相[加减除]|英语复数|plural|(?:add|subtract|divide) complex numbers?/i,
    eigen: /特征值分解算法|图像识别特征值/,
    epsilon: /数列极限|概率极限|极限运动|极限挑战|极限值测试|单侧极限|极限环|穷举|极限速度|无穷远|极限载荷|极限是什么运动|limit of a sequence/i,
    series: /交错|绝对收敛|幂级数|傅里叶|泰勒|渐近展开|power series|fourier|taylor|诗歌/i,
    movinglimit: /反向传播|计算图|条件概率|链式法则.*概率|probability|backpropagation|conditional/i,
    leverage: /非线性回归|多元线性回归|广义线性回归|逻辑回归|残差网络|nonlinear regression|multiple linear/i,
    testtail: /(?:双侧|正态|配对|卡方|方差分析|t 检验|t检验|回归|多重检验|置信区间|two.sided|chi.square|t.test|paired)/i,
    causal: /语音混杂|鱼龙混杂|人员混杂|人群混杂|混杂信号|混杂系统|混杂气体/,
    expectation: /连续随机变量|多维随机变量|正态分布|随机变量变换|随机变量的分布函数|联合随机变量|连续型随机变量|continuous random variable|negative binomial/i,
    steady: /隐马尔可夫|蒙特卡罗|连续时间|马尔可夫链采样|hidden markov|continuous.time/i,
    mapping: /射击|单射频|光学|双射频|发射|射线/,
    domino: /强归纳|结构归纳|structural induction|strong induction/i,
    conic: /轨道|行星|天体|开普勒|卫星|离心率分布|orbital|planetary/i,
    eulerwalk: /图像匹配|图像着色|地图着色|最大匹配分词|欧拉路径算法复杂度|字符串匹配|图案匹配|颜色匹配|image matching/i,
    modulo: /椭圆曲线|加密|解密|密码|RSA|逆元|大整数分解|密码学|哈希攻击|discrete log|cryptograph/i,
    sequence: /调和级数|傅里叶|级数收敛|斐波那契|等比数列|等差数列|递归|子序列|有穷数列|马尔可夫|arithmetic progression|fibonacci/i,
    gibbs: /吉布斯自由能|吉布斯采样|吉布斯分布|gibbs sampl/i,
    pulsewidth: /快速傅里叶|离散傅里叶|短时傅里叶|逆傅里叶|傅里叶变换红外|fast fourier|inverse fourier|discrete fourier|short.time fourier/i,
    oriented: /social determinants|determinants of|非线性变换|三阶行列式|四阶行列式|nonlinear transformation|同余变换/i,
    coordinates: /函数基底|记账本位|数据库|医学|坐标变换矩阵相机|极坐标|polar coordinate/i,
    residual: /希尔伯特空间|Hilbert space|投影仪|摄影|透视投影|投影机|地图投影|线性回归|偏最小二乘|perspective|map projection|least squares regression/i,
    singular: /截断奇异值求解器|推荐系统|语义分析/,
    recursion: /递归域名|递归查询|递归下降(?:分析|解析)|recursive (?:descent|query|dns)/i,
    slopes: /二阶|高阶|偏微分|非线性|可分离变量|伯努利|second.order|partial differential|nonlinear/i,
    damping: /受迫|强迫|外力|双摆|非线性|强迫振动|driven|forced oscillation|nonlinear/i,
    gradient: /策略梯度|高阶偏导|[二三四五六七八九0-9]阶偏导|混合偏导|梯度下降|梯度消失|梯度爆炸|神经网络|损失函数|反向传播|色彩梯度|温度梯度|梯度优化|gradient descent|vanishing|exploding/i,
    multiplier: /不等式约束|KKT|对偶问题|inequality/i,
    orderarea: /极坐标|球坐标|奇异积分|反常积分|polar coordinate/i,
    circulation: /KL 散度|相对熵|JS 散度|信息散度|梯度散度|曲面积分|三维旋度|格林函数|格林童话|Kullback|green function/i,
    decision: /决策树剪枝|博弈树|游戏决策树|运筹决策|剪枝算法|decision tree pruning/i,
    tokenizer: /共现(?:矩阵|向量)|词频向量|n.gram|词向量.{0,5}(?:上下文|相似度)|令牌|鉴权|认证|密钥|授权|余额|价格|身份|编译器|词法分析|中间代码|access token|auth token|token bucket|bearer token|security token|refresh token|login token|crypto|payment|topological embedding|graph embedding/i,
    realtime: /中断连接|网络中断|服务中断|中断程序|中断比赛|通信中断|请求中断|中断语句|突然中断|会议中断|进程中断/,
    dnscache: /DNSSEC|DNS over HTTPS|域名劫持|漏洞|DNS隧道|污染/i,
    rowjoin: /线程|字符串|join a|join the|join us|array.join|full outer|right join|右连接/i, bplus: /全表范围扫描|空间索引/,
    snapshot: /幻读|可串行化|serializable|dirty read/i,
    addressmap: /网页表|页表格|物理地址转换器|网络地址转换|network address translation/i,
    eviction: /LRU[- ]?K|cache simulator|redis/i,
    parity: /身份证|银行卡|ISBN|条形码|海明码|汉明码|hamming code/i,
    iproute: /字典树|字符串|KMP|trie|word prefix/i,
    congestion: /交通|堵车|道路|城市|traffic jam|road congestion|豪车|马拉松/i,
    tcpwindow: /算法题|字符串|双指针|拥塞窗口|congestion window/i,
    scheduling: /工作进程|发展进程|历史进程|进程表|进程间通信|磁盘调度|网球|循环赛|round.robin tournament|实时调度/i,
    interleave: /体育竞态|线程池|数据库|事务隔离/,
    cache: /浏览器|清理|HTTP|Redis|KV\s*cache|DNS|CDN|缓存一致性|cache coherence|web cache|browser cache|cache invalidation/i,
    pipeline: /工业|工厂|工人|装配|工作流|装箱|生产线|生产流水|流水线生产|构建|部署|CI\b|CD\b|软件|报表|build pipeline/i,
    deadlock: /谈判|外交|政治僵局|谈判僵局|negotiations?/i,
    latchclock: /触发器(?:管理|语法)|工作流|自动化|数据库|SQL|音乐|游戏|技能|Excel|database trigger/i,
    floating: /浮点(?:向量|矩阵)乘法|浮点除法/, ripple: /超前进位|carry.lookahead/i,
    dijkstra: /多源最短|全源最短|Floyd|Bellman[- ]Ford|负环|多对最短/i,
    spanning: /prime|prim and proper|怀表|画质/i,
    binding: /时钟|鼠标指针|引用文献|参考文献|文献引用|指针表/i,
    closure: /闭包性|代数闭包|拓扑闭包|传递闭包|集合的闭包|闭包公理|algebraic closure|transitive closure|road closures?|set closure/i,
    bst: /二叉树的?(?:遍历|前序|先序|后序|层序)|平衡二叉树|红黑树|完全二叉树|binary tree traversal|balanced binary tree/i,
    heap: /堆内存|堆区|堆排序|堆栈|heap memory|heap sort/i,
    probing: /密码|加密|一致性哈希|加盐|哈希签名|散列签名|cryptograph|consistent hashing/i,
    lifo: /栈上数组|栈上越界|工作进程|技术栈|调度队列|客栈|快递|排队论/i,
    linked: /(?:反转|翻转|逆置|删除).{0,6}链表|循环链表|双向链表|链表.{0,8}(?:反转|逆序|判环|删除|删节点|找环)|(?:revers(?:e|ing)|delet(?:e|ing)|remov(?:e|ing)).{0,24}linked list|linked list.{0,10}(?:deletion|reversal)|(?:doubly|circular) linked/i,
    balancing: /动平衡|飞机|飞行配平|天平|氧化还原|离子方程|电子守恒|(?:甲烷|氨气|氧化铁|二氧化碳|高锰酸钾|盐酸)|\b(?:CH4|CO2|NH3|HCl|KMnO4|NaCl)\b|redox/i,
    titration: /弱酸|弱碱|多元酸|氧化还原|络合|配位滴定|沉淀滴定|weak (?:acid|base)|redox titration/i,
    firstorder: /药物|药代|核素|原子核|放射性|游戏|同位素|衰变|radioactiv|isotope|drug|half.life (?:game|[12])/i,
    bayes: /贝叶斯(?:更新|推断|推理)|朴素贝叶斯|贝叶斯(?:优化|网络|回归|分类器)|na[iï]ve bayes|bayes(?:ian)? (?:network|optimisation|optimization|classifier)/i,
    division: /二分裂|原核|细菌分裂|无丝分裂|binary fission/i,
    frontier: /(?:个人|人生|择业|上大学|恋爱|跳槽|我买).{0,12}机会成本|机会成本.{0,10}(?:择业|谈恋爱|上大学|跳槽)/,
    seasons: /四季(?:服饰|穿搭|服装|豆|酒店|歌|春|如春|的诗|奶青|海棠|青|轮胎)|(?:维瓦尔第|古诗|诗歌|散文|童谣|作文|描写|歌曲|小提琴).{0,8}四季|vivaldi|four seasons (?:hotel|concerto)|seasons of .*(?:show|series)/i,
    voyage: /麦哲伦(?:星云|星系|望远镜|探测器)|magellan(?:ic| telescope| spacecraft)/i,
    pressure: /速率分布|分子速率|气体分子|量子气体|大气压强|压强.{0,6}(?:天气|气象)|(?:固体|气体|气压|轮胎|理想气体|接触面|气球|密闭气缸).{0,5}压强|压强.{0,6}(?:受力面积|接触面积)|压强\s*[=＝]\s*F/i,
    force: /滚动摩擦|流体摩擦|金融摩擦|贸易摩擦|frictionless|rolling friction/i,
    stationary: /投资|策略交易|金融|碰撞|角动量|动量定理|物理|市场|economics|finance/i,
    newtonroot: /辩证|二分法(?:的)?谬误|生物分类|牛顿(?:迭代|法).{0,5}(?:最优|优化|极值|最小|驻点)|Newton.{0,20}optimiza/i,
    linearopt: /(?:非|整?数)线性规划|(?:non[- ]?|integer )linear program/i,
    collision: /角动量|动量矩|动量(?:法|优化|因子|交易|算子)|动量定理.{0,5}变力|光子动量|(?:梯度|投资|金融|量子).{0,8}动量|(?:financial|market|angular|story) momentum/i,
    spring: /阻尼振动|受迫振动|双摆|弹簧秤|弹簧测力计/, circular: /非匀速|变速圆周|竖直圆周|vertical circle/i,
    lever: /高杠杆点|杠杆的?(?:率|资金|交易|融资|倍数|效应|投资|收购|基金)|(?:财务|金融|股票|经营|去|加|降|资本|债务|融资)杠杆|杠杆炒股/,
    pulley: /滑轮组|动滑轮|滑轮鞋|滑轮滑|滑轮运动|复合滑轮|movable pulley|pulley system/i, incline: /斜面图|斜面设计|建筑斜面|斜面培养基/,
    wave: /电磁波|地震波/, sound: /超声波|次声波/,
    lens: /凹透镜(?!和凸透镜)|球差|色差|aberration/i,
    actionpath: /量子|基态|微扰|ground.state|quantum/i,
    recommender: /推荐系统设置|手机系统推荐|好友推荐信/,
    nms: /网络管理系统|network management|医学影像报告/i,
    elliptic: /密码|加密|签名|离散对数|cryptograph|private key|ecdsa/i,
    bezout: /辗转相除|最大公约数|裴蜀|数论|整数线性组合|gcd|number theory/i,
    finiteelement: /软件安装|软件下载|显卡配置|有限元素集合|非线性有限元|有限元仿真软件|nonlinear finite element|install FEM/i,
    condensation: /超流量|超流畅|超流行|超流程|商务英语|BEC考试/i,
    edgestates: /登录|服务器|配置文件|私钥|客户端|免密|shell|端口|ssh key|remote login/i,
    softmatter: /显示器|电视|显示屏|液晶屏|液晶面板|坏点|维修|液晶电视|胶体金|显示技术|liquid crystal display/i,
    doubling: /声学|音乐|电路|硬盘|cpu|内存|倍频器|超声|acoustic|circuit/i,
    chamber: /游戏加速器|下载加速器|光子嫩肤|双光子显微|two.photon microscop/i,
    domains: /霍尔传感器|经济|统计滞后|控制系统|磁滞比较器|施密特|hysteresis comparator/i,
    meissner: /超导量子比特|超导量子计算|约瑟夫森|superconducting qubit|josephson/i,
    fieldmode: /凝聚态二次量子化|quantization of (?:data|image|neural|weights)|图片量化/i,
    vertex: /费曼学习|费曼技巧|Feynman technique|规范场论圈图/i,
    running: /统计物理|伊辛|临界指数|QED|电磁耦合|ising model|critical exponents/i,
    reaction: /化学反应|标准模板|标准模型训练|粒子特效|baryon number violation/i,
    higgs: /衰变.{0,5}双光子|不变质量|质量谱|双光子|invariant mass|diphoton/i,
    spectrumshift: /拉普拉斯|薛定谔|位运算|自伴算子|有界自伴|密度算子|量子算子|self.adjoint|Schrodinger|bitwise/i,
    branchbound: /混合整数|非线性整数|分支限界法解背包|mixed.integer|nonlinear integer/i,
    infinitesimal: /双曲函数|双数词|心理|算法模型/,
    persistence: /音乐|生物序列|同调性治疗|人际同调|同调音乐/,
    characters: /用户群|微信群|傅里叶分解|多项式因式/,
    spinors: /二重覆盖旅游|保险|无线网络|信号覆盖/,
    universal: /政治|压力|累积|积分学|面积|体积|通用属性/,
    quantifiers: /语法|语文|汉语|中文|英语|名词搭配|正则表达式|量词短语|数量词|计量词|regular expression|grammar|linguistic/i,
    ordinal: /英语|汉语|英文|序数词|有序数列|ordinal numbers? in english|ordinal number words/i,
    naturality: /编程|Haskell|C\+\+|仿函数|programming/i,
    motion: /inverse kinematics|robot|arm kinematics|运动学逆解/i,
    alignment: /局部(?:序列)?比对|多序列比对|multiple sequence alignment|local sequence alignment/i,
    canary: /构建工具安装|CD播放器/,
    adapt: /微调(?:颜色|亮度|相机|位置)|物联网|无线通信|无线电|低功耗广域网|lora(?:wan| gateway| radio)|调整图片|tool use in animals/i,
    modules: /化学|人际依赖|酒精依赖|毒瘾|生理依赖/,
    reachability: /检测模型|模型检测精度|木马模型/,
    challenge: /挑战赛|题库挑战/,
    plasma: /血浆|等离子(?:体)?(?:电视|屏幕|显示器)|blood plasma|plasma (?:TV|screen|display|donation|proteins?)|plasma membrane/i,
    longrun: /拉斯维加斯|摩纳哥|赌场|蒙特卡洛树|马尔可夫链蒙特卡|monte carlo (?:tree|casino|rally|restaurant|hotel)|markov chain monte carlo/i,
    lagrange: /小说|电影|电视剧|书评|导演|三体问题的作者|novel|netflix/i,
    lastscatter: /招商银行|信用卡|merchant[s]? bank/i,
    hrtrack: /企业|恒星播放器|恒星音乐|电影|游戏|巨星演唱会|star wars|celebrity/i,
    expanding: /引力红移|多普勒红移|局部红移|黑洞|哈勃望远镜|gravitational redshift|Hubble (?:space|telescope)/i,
    junction: /双极型|三极管|双极结|BJT|bipolar|发射极|基极|集电极|隧道二极管|击穿电压|雪崩/i,
    bandflow: /能带走|能带来|能带上|能带进|能带动|谁能带|可以带|怎么能带/, bragg: /倒格子游戏|倒格子的游戏|布拉格旅行|捷克旅游/,
    daughter: /半衰期游戏|药物|半条命|学习率衰变|drug half.life|decay chain of command/i,
    hydrogen: /光谱|跃迁|谱线|能级分裂|emission|spectrum|spectra|transition/i,
    bloch: /多量子比特|双量子比特|两量子比特|量子纠缠|双比特|two.qubit|entangled/i,
    occupation: /费米子?凝聚|费米悖论|费米估算|费米能级钉扎|玻色.{0,4}爱因斯坦凝聚|Fermi paradox|Fermi problem/i,
    partitionz: /麦克斯韦|速度分布|速率分布|神经网络|受限玻尔兹曼机|Maxwell.Boltzmann|Boltzmann machine|grand canonical|巨正则/i,
    blackhole: /经费|资金|财政|预算|吞金|时间黑洞|电影|游戏|软件|漏洞|网络黑洞|路由|黑洞效应|black hole routing|movie|budget/i,
    hologram: /宽带办理|运营商|资费|跳线选购|光纤猫|光纤入户|光纤套餐|宽带套餐|光纤熔接|optical fiber internet/i,
};
const econ = /经济|市场|价格|需求曲线|供求|供需|均衡价|弹性系数|供给|economics?|microeconomics|demand curve/i;
const ai = /机器学习|深度学习|生成模型|大模型|神经网络|自然语言处理|人工智能|注意力机制|梯度|\b(?:LLM|AI|GPT|logits?|softmax|transformers?)\b|machine learning/i;
const language = /英语|德语|法语|语法|语文|写作|名词|词法|单词|外语|grammar|vocabulary/i;
const software = /软件(?:工程|项目|功能|开发)|项目管理|产品经理|需求管理|需求分析|产品设计|产品研发|用户研究|产品需求|项目需求|software (?:engineering|requirements?|project)|product requirements?/i;
// NFKC 会把 x³ 折成 x3。先留下乘方，只剥离两端的提问套话。
const trimQuestion = (s) => s
    .replace(/^(?:请(?:你)?(?:给我)?|能不能|能否)?(?:讲讲|解释一下|解释下|说说|介绍一下|什么是|帮我理解|我想学(?:一下)?)\s*/u, '')
    .replace(/^(?:please\s+)?(?:what (?:is|are)|explain|teach me|help me understand)\s+/i, '')
    .replace(/(?:是怎么回事|怎么回事|是什么意思|是什么|\s+please)?[?？!！。]*$/i, '').trim() || s;
export const normalizeTopic = (s) => trimQuestion(s?.replace(/(10|[xe])([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/gi, '$1^$2').normalize('NFKC').replace(/傅立叶/g, '傅里叶').replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim() ?? '');
// 条件常在上一句或插话里。普通板书建议也用同一组条件。
export const supports = /简支梁|支反力|支座反力|两端支承|(?:两|双|2)个?支座|铰支.{0,15}滚支|simply[- ]supported|support reactions?|two supports/i;
export const powerTransfer = (s) => /功角|无穷大母线|内电(?:势|动势)|infinite bus|power[- ]angle|internal (?:emf|voltage)/i.test(s)
    && !/点电荷|高斯面|静电学|point charges?|gaussian surface|electrostatics/i.test(s);
export const irqBoundary = /指令(?:的)?(?:边界|结束|执行完)|拍末|拍起|拍轴|第\s*\d+\s*拍|instruction boundar|end of (?:an? |the )?instruction|clock cycles?/i;
export const sendAllowance = (s) => /零窗|(?:rwnd|(?:滑动|接收|通告)窗口)\s*(?:=|为|是|of|is)?\s*(?:零|0\b)|zero[- ]window/i.test(s)
    || /TCP.{0,20}(?:流量控制.{0,15}拥塞控制|拥塞控制.{0,15}流量控制|双窗口|flow and congestion control)/i.test(s)
    || /rwnd|接收(?:端|方)?(?:通告|窗口)|receiv(?:e|er) window|advertised window/i.test(s) && /cwnd|拥塞窗口|在途|未确认|congestion window|in[- ]flight|outstanding/i.test(s);
const packetTiming = (s) => /包头|包尾|整包|(?:首|末|第一个|最后一?个?)比特|(?:first|last) bit/i.test(s)
    && /链路|发送端|接收端|分组|比特|packet|link|transmi/i.test(s) && /到|离开|发完|抵达|收齐|arriv|leav|reach|sent|deliver/i.test(s);
/** 单链路传播速度固定。先移去明确不计的耗时，再看实际要计入的部分。 */
export function singleLink(text) {
    const actual = text.replace(/(?:忽略|不计|不考虑|没有|无|ignoring|ignore|without|no )\s*(?:排队|处理|协议|额外|首部|开销|重传|时延|延迟|时间|和|与|、|queu(?:e?ing|e)|processing|delays?|retries|overhead|and|\s)+/gi, '');
    if (/存储转发|路由器转发|(?:多|[两二三四]|[2-9]|\d{2,})\s*(?:跳|条链路|段链路)|排队|处理(?:耗时|时延|延迟|时间)|重传|速率不同|不对称|store.and.forward|(?:two|multiple|\d+) links|multi.hop|queu(?:e?ing|e)|processing delay|asymmetric|different rates/i.test(actual))
        return false;
    const units = text.replace(/每秒(?:走|传播|行进|传输)?\s*([\d.,×x*^e+ -]+(?:km|m|千米|米))/gi, '$1/s');
    for (const [, n, exponent, unit] of units.matchAll(/(\d+(?:\.\d+)?)\s*(?:(?:[×x*]\s*10\s*\^|e)\s*([+-]?\d+))?\s*(km|m|千米|米)\s*(?:\/\s*(?:s|秒)|每秒)/gi)) {
        if (Number(n + 'e' + (exponent ?? 0)) * (/km|千米/i.test(unit) ? 1000 : 1) !== 2e8)
            return false;
    }
    return true;
}
const notSquare = /立方|三次函数|反比例|绝对值函数|\bcos(?:ine)?(?:x\b|\b)|x\s*\^\s*\{?(?!2\b)[\da-z-]/i;
const otherCurve = /指数函数|对数函数|根号|\b(?:sin|tan|ln|log|exp|sqrt)(?:x\b|\b)|\be\s*\^|√/i;
// 「三角函数、导数」是两项课题。「三角函数的导数」两张演示都讲不了。
function trigTask(text) {
    return text.split(/[、;；]/).some(part => /三角函数|正弦|余弦|正切函数|trigonometr|sine/i.test(part)
        && /导数|积分|求导|泰勒|平移|伸缩|derivative|integral|taylor/i.test(part));
}
export function applicable(name, text, context, named = false) {
    if (different[name]?.test(text) || otherExample[name]?.test(context))
        return false;
    switch (name) {
        case 'aberration': return !imagingTask(context).imaging && !imagingTask(context).aperture;
        case 'lens': return !imagingTask(context).pair || imagingTask(context).imaging;
        case 'field':
        case 'gaussball':
        case 'rlcprobe': return !powerTransfer(context);
        case 'realtime': return !irqBoundary.test(context) && !/中断响应时序|中断请求与响应|interrupt timing/i.test(context);
        case 'irq': return irqBoundary.test(context) || !/实时调度|任务截止|响应时间分析|\b(?:ms|milliseconds?|scheduling)\b/i.test(context);
        case 'roundtrip': return !irqBoundary.test(context) && !sendAllowance(context) && singleLink(context);
        case 'tcpwindow':
        case 'congestion': return !sendAllowance(context);
        case 'container': return !/物流|盛放|仓储|餐具/.test(context) || /虚拟机|操作系统|Docker|Linux|容器隔离/i.test(text);
        case 'malus': return !/政治|舆论|选举/.test(context) || /光学|光强|偏振片|optics/i.test(text);
        case 'capnet': return !/^cap$|^explain cap please$/i.test(text) || /\bCAP\b|分布式|distributed/.test(context);
        case 'sine': return !trigTask(text);
        case 'secant':
        case 'riemann':
        case 'transform':
            return !trigTask(text) && !otherCurve.test(context) && !notSquare.test(context);
        case 'taylor': return !otherCurve.test(context) && !/x\s*\^|正弦|正切函数|立方函数/i.test(context);
        case 'elasticity': return !software.test(context) || /价格弹性|需求曲线|price elasticity/i.test(text);
        case 'market': return /需求曲线|供求|供需|均衡价|quantity demanded|demand curve|shift in demand/i.test(text)
            || (!software.test(context) && (named || econ.test(context) || /需求量/.test(text)));
        case 'titration':
        case 'balancing':
        case 'linked': return !different[name].test(context);
        case 'temperature': return !different.temperature.test(context) || /softmax|logits?/i.test(text);
        case 'attention': return !different.attention.test(context) || /transformer|自注意力|self[- ]attention/i.test(text);
        case 'complex': return !language.test(context) || /复平面|乘法|相乘|虚数|complex numbers?/i.test(text);
        case 'lever': return !supports.test(context) && (!/金融|财务|会计|证券|资本市场|企业管理|银行业|投资组合|banking|finance/.test(context) || /支点|力臂|力矩/.test(text));
        case 'seasons': return !/音乐|小提琴|文学|作文|唐诗|乐曲|意大利作曲|vivaldi/i.test(context) || /地轴|昼长|直射点/.test(text);
        case 'firstorder': return !/药理|放射性|核物理|同位素|游戏/.test(context);
        case 'pressure': return !/大气|理想气体|气体定律|固体压强/.test(context) || /液体|水下|静水/.test(text);
        case 'force': return !/斜面/.test(text) || /水平/.test(text);
        case 'circular': return !/带电粒子|质子|磁场|卫星/.test(text);
        case 'spring': return !/单摆/.test(text) || /弹簧/.test(text);
        case 'collision': return !ai.test(context) || /碰撞|动量守恒/.test(text);
        case 'attachment': return !/介词短语.{0,4}背诵/.test(text);
        default: return true;
    }
}
/** inputs 从当前一句排到课题，context 只消歧，不单凭整门课召回。 */
export function selectModels(inputs, context = [], unit) {
    const texts = inputs.map(normalizeTopic).filter(Boolean);
    if (texts.length && aboutTerms(texts[0]))
        return [];
    const fallback = normalizeTopic(unit);
    const scope = [...texts, fallback, ...context.map(normalizeTopic)].join(' ');
    const names = new Set();
    // 本段明确在讲弱酸滴定，就别因单元叫「滴定」又给出强酸模型。
    const excluded = new Set();
    for (const [i, text] of [...texts, fallback].entries()) {
        if (i === texts.length && names.size)
            break;
        if (!text || aboutTerms(text))
            continue;
        const local = new Map();
        const add = (name, at = text.length) => {
            if (at < 0 || local.has(name) || excluded.has(name))
                return;
            if (applicable(name, text, scope))
                local.set(name, at);
            else
                excluded.add(name);
        };
        // 上下文只替一个意思明确的短标题消歧，不能再把另一个学科的同名实验带回来。
        const preferred = contextualTopic(text, scope);
        if (preferred)
            add(preferred, 0);
        else
            for (const [name, pattern] of candidates(text))
                add(name, text.search(pattern));
        if (packetTiming(text))
            add('roundtrip');
        // 没有学科背景时，「温度」「注意力」「弹性」都可能在说另一件事。
        if (ai.test(scope)) {
            if (/温度|\btemperature\b/i.test(text))
                add('temperature');
            if (/注意力|\battention\b/i.test(text))
                add('attention');
        }
        if (econ.test(scope) && /需求的?弹性/.test(text))
            add('elasticity');
        if (econ.test(scope) && /需求量/.test(text) && !/弹性/.test(text))
            add('market');
        if (/液体|水下|静水|水深|流体静力/.test(scope) && /压力|深度|水深/.test(text) && !/工作|心理|情绪/.test(text))
            add('pressure');
        if (/^(?:momentum|linear momentum)$/i.test(text))
            add('collision');
        // 同一句里有几个明确课题时按提到的顺序。只靠上下文推断的排在后面。
        for (const [name] of [...local].sort((a, b) => a[1] - b[1])) {
            names.add(name);
            if (names.size === 3)
                return [...names];
        }
    }
    return [...names];
}
export const matches = (...topics) => selectModels(topics);
export const modelFor = (text) => matches(text)[0];
export function omittedModel(title, steps, opening, context = []) {
    if (steps.some(({ do: a }) => a && ['physics', 'tune', 'plane', 'plot', 'table', 'bars', 'derive', 'circuit', 'ray', 'molecule', 'exam', 'clip', 'page', 'picture'].includes(a.type)))
        return;
    const speech = steps.map(({ say }) => say).join(' ');
    if (/模型.{0,10}(?:不适用|不支持|范围外)|超出.{0,8}模型|outside (?:this|the) model/i.test(speech))
        return;
    // 一句澄清可以直接说。中途的流程图，只在说的内容确实涉及该现象时提醒。
    const boxes = steps.some(({ do: a }) => a?.type === 'diagram' || a?.type === 'scene');
    if (!boxes && !opening && steps.length < 2)
        return;
    return selectModels([title, boxes ? speech : undefined, opening], boxes ? context : [...context, speech])[0];
}
/** 有现成的实验能演，这一段却没用上：请导师看看讲变化的那一步该不该演出来。 */
export const labHint = (model) => `a working model of this can move in front of them: {"type":"physics","id":"demo","model":"${model}"} with the actual parameters. If the conditions fit, show it at the line that explains the change instead of only boxes or words. If they do not fit, say which assumption differs and use an accurate alternative`;
//# sourceMappingURL=choose.js.map