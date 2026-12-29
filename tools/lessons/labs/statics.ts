import type { Example } from './cases.js'
export const examples:Record<string,Example>={
  simplebeam:{
    setup:['跨度 6 m，忽略自重。先把 12 kN 的载荷放在离 A 2 m 处。','A simply supported beam spans 6 m. A 12 kN load acts 2 m from A. Ignore self-weight.'],
    ask:['两端会平分吗？在刻度上标出 A 向上托了多少。','Is it an even split? Mark the upward reaction at A.'],
    lecture:[
      ['绕 B 取矩。载荷离 B 有 4 m，A 离 B 有 6 m，所以 A 托起 12 × 4 ÷ 6 = 8 kN。','Take moments about B. The load has a 4 m arm and A a 6 m arm, so A carries 12 × 4 ÷ 6 = 8 kN.','load','left'],
      ['从左切到载荷前，只算到向上的 8 kN。切过载荷，多了向下的 12 kN，剪力跳到 −4 kN。','Cut just before the load. You have 8 kN upwards. Include the load and shear jumps by −12 kN to −4 kN.','load','after',{diagram:1}],
      ['走到 B，余下的 4 kN 由它向上托，剪力正好回到 0。','At B the remaining 4 kN acts upwards. Shear returns to zero.','right','after'],
      ['剪力从正变负，弯矩从上升转为下降。峰顶在 2 m 处，高度是 8 × 2 = 16 kN·m。','The sign of shear flips. Moment changes from rising to falling, peaking at 2 m with 8 × 2 = 16 kN·m.','load','moment',{diagram:2}],
      ['把 12 kN 分成两份，分别放在 2 m 和 4 m 处。两力之间的剪力是 0，弯矩的峰顶就成了一段平线。','Split the load into two equal forces at 2 m and 4 m. Shear is zero between them, so the peak becomes a plateau.','middle','peak',{load:6,second:6}],
    ],
  },
}
