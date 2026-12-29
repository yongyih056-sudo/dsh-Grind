/** 提问里明确给出的对象或假设与这个实验不符。换普通板书，不改学生题目。 */
export const otherExample = {
    gridbalance: /无穷大母线|频率|惯性常数|机组组合优化|潮流计算|grid frequency|infinite bus|load flow/i,
    powerangle: /高斯面|点电荷|凸极机|双反应|salient.pole|point charge|gaussian surface/i,
    inertiaresponse: /单摆|电路|弹簧|RLC|傅里叶|音叉|振荡器|功角曲线|Fourier|oscillator|pendulum/i,
    threephase: /绕组|旋转磁场|三相.{0,15}电机|中性线|rotating magnetic|winding|neutral current/i,
    neutralwire: /绕组正轴|旋转磁场|基波磁场|电角.{0,12}机械角|rotating magnetic|三角形接法|三角形连接|星形三线|delta.connected|three.wire system/i,
    rotatingfield: /单相电机|直流电机|single.phase motor|DC motor/i,
    pwm: /中心对齐|上下计数|双向计数|向下计数|低电平有效|小于等于|center.aligned|down.count|active.low|phase.correct PWM/i,
    gpio: /开漏|开集|高阻态|open[- ]drain|tri[- ]state/i,
    aliaspair: /图像采样|降采样滤波|抗混叠滤波|调查抽样|统计抽样|采样保持电路|图形学|anti-alias(?:ing)? filter|image sampling/i,
    tonefilter: /非理想|高通|带通|RC\s*低通|巴特沃斯|切比雪夫|相位延迟|butterworth|non[- ]ideal|RC filter|phase delay/i,
    simplebeam: /悬臂|均布|分布荷载|分布载荷|三角形荷载|力偶|斜向载荷|(?:三|3)个?集中力|计入自重|考虑自重|cantilever|distributed (?:load|force)|applied (?:couple|moment)|three point loads/i,
    beam: /简支梁|simply[- ]supported beam/i,
    recursion: /斐波那契|斐波纳契|汉诺塔|快(?:速)?排序|快排|归并排序|二分查找|树的?遍历|fibonacci|towers? of hanoi|quick\s*sort|merge sort|binary search/i,
    linked: /双向的|换成双向|换成循环链|改成双向|倒转|就地逆序|\bdoubly\b/i,
    pressure: /(?:换成|改成|考虑|换作)(?:了)?(?:固体|气体)|(?:固体|气体)(?:呢|怎么办)|solid pressure/i,
    attention: /多头|掩码|因果注意力|multi[- ]?head|(?:causal|masked) (?:self[- ])?attention/i,
    titration: /醋酸|乙酸|碳酸|硫酸|磷酸|氨水|H2SO4|H3PO4|CH3COOH|acetic acid|sulf(?:uric|urous) acid/i,
    balancing: /过氧化氢|双氧水|氧化镁|氧化铜|碳酸|氯化|硫酸|燃烧镁|铁生锈|H2O2|Fe2O3|MgO|NaOH|CuO|H2SO4/i,
};
//# sourceMappingURL=topic-limits.js.map