import type { Example } from './cases.js'
export const examples:Record<string,Example>={
  aliaspair:{
    setup:['两条余弦波从 1 V 开始，A 为 100 Hz，B 为 900 Hz。每 1 ms 采 1 次，起点记作第 0 点。','Two cosines start at 1 V. A is 100 Hz, B is 900 Hz. Sample every 1 ms, starting at n = 0.'],
    ask:['1 ms 时，A 已走过 0.1 圈。在下面标出 B 的样值。','At 1 ms, A has turned 0.1 cycles. Mark the sample of B below.'],
    lecture:[
      ['B 走过 0.9 圈，相当于反向 0.1 圈。余弦看横坐标，两边都取到约 0.809 V。','B goes 0.9 turns, equivalent to going back 0.1 turns. Cosine reads the horizontal projection, so both give about 0.809 V.','one','b'],
      ['看第 n 点。两条波走过的圈数加起来正好是 n，所以每次都取到相同的余弦值。','At sample n the cycles add up to n full turns. That makes the cosines equal at every sample.','end','match'],
      ['只把采样率改成 1200 Hz。第 1 点提前到约 0.833 ms，A 走了 1/12 圈，B 走了 3/4 圈。现在两个点分开了。','Change only the sample rate to 1200 Hz. At sample 1, about 0.833 ms, A has turned 1/12 of a cycle and B 3/4. The points separate.','one','a',{rate:1200}],
    ],
  },
  tonefilter:{
    lecture:[
      ['输入含 100 Hz 和 300 Hz 两项，峰值分别为 2 V 和 1 V。截止线在 150 Hz，只有左边的 100 Hz 能通过。','The 100 Hz and 300 Hz tones have peaks of 2 V and 1 V. With a 150 Hz cutoff only 100 Hz passes.','quarter','outA'],
      ['把线移到 350 Hz。两项都通过，实线和虚线重合。','Move the line to 350 Hz. Both tones pass and the solid wave follows the dashed wave.','end','outB',{cut:350}],
      ['移回 300 Hz。题目只说小于时通过、大于时挡住。恰好相等的这个点，增益还得问清楚。','Move back to 300 Hz. The strict inequalities cover both sides but leave the gain exactly at cutoff open.','middle','outB',{cut:300}],
      ['现在补上条件，截止点增益是 0.5。300 Hz 这项的峰值从 1 V 变为 0.5 V，频率不变。','Now specify a gain of 0.5 at cutoff. The 300 Hz peak drops from 1 V to 0.5 V without changing frequency.','end','atB',{known:1,edge:.5}],
    ],
  },
}
