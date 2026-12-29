import type { Example } from './cases.js'

export const examples:Record<string,Example>={
  threephase:{
    setup:['三相电压频率 50 Hz，峰值 100 V。正峰按 ABC 到来，A 在 0 ms 达正峰。','Balanced 50 Hz phase voltages peak at 100 V in ABC order. A peaks at 0 ms.'],
    ask:['在时间轴上标出 B 的第一个正峰。','Mark the first positive peak of B on the time axis.'],
    lecture:[
      ['50 Hz 对应 20 ms 一圈。B 正峰晚 120°，也就是 20 ms 的 1/3，约 6.67 ms。','A 50 Hz cycle takes 20 ms. B peaks 120° later, one third of 20 ms or about 6.67 ms.','peakB','peakB'],
      ['再隔 1/3 圈，约 13.33 ms 时轮到 C。','Another third of a turn puts C at about 13.33 ms.','peakC','peakC'],
      ['回到起点。B 和 C 同为 −50 V，单看这一刻分不清谁先到峰顶。','At the start B and C are both −50 V. That instant alone cannot reveal which one will peak first.','start','b'],
      ['只交换 B、C，起点没变。现在先到正峰的是 C。','Exchange B and C. The starting values stay put, but C now peaks first after A.','peakC','peakC',{reverse:1}],
    ],
  },
  rotatingfield:{
    lecture:[
      ['固定观察方向。左边每一相的箭头沿自己的轴，负电流让箭头反向。起点三个分量合起来向右。','Keep the viewing side fixed. Each arrow lies on its winding axis. Negative current reverses it. The three initially add to the right.','start','magnitude'],
      ['50 Hz 的 1/4 周期是 5 ms。合场从右转到上，两极电机的电角和机械角都走了 90°。','A quarter cycle at 50 Hz is 5 ms. The sum turns upward. On a two-pole motor both angles have advanced 90°.','quarter','electrical'],
      ['保留三根轴，只把 B、C 的电流对调。相同的 5 ms，合场转到下方。','Keep the axes fixed and exchange currents B and C. In the same 5 ms the field turns downward.','quarter','mechanical',{reverse:1}],
      ['换成 2 对磁极。电角仍走 −90°，右边标出的磁极只转了 −45°。','Use two pole pairs. The electrical displacement is still −90°, but the marked pole turns only −45°.','quarter','mechanical',{pairs:2}],
    ],
  },
  neutralwire:{
    lecture:[
      ['三相基波各 10 A，相隔 120°。把三支箭头首尾相接，终点回到起点，中性线基波为 0。','Three 10 A fundamentals spaced by 120° form a closed triangle. Their neutral current is zero.','fund','fund'],
      ['只把 A 缩成 6 A。终点落到起点左边，回源的基波为 4 A，方向是 180°。','Shorten only A to 6 A. The endpoint now lies 4 A left of the start, at 180°.','fund','angle',{ia:6}],
      ['恢复三相各 10 A，再给每相加 3 A 同相三次谐波。基波仍然抵消，三次谐波却叠成了 9 A。','Restore 10 A per phase and add a 3 A third harmonic in phase on each. The fundamentals still cancel, while the thirds add to 9 A.','end','rms',{ia:10,third:3}],
    ],
  },
}
