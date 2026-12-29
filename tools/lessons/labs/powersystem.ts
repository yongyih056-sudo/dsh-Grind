import type { Example } from './cases.js'

export const examples:Record<string,Example>={
  gridbalance:{
    lecture:[
      ['区内负荷 90 MW，损耗 3 MW，1 号机发 55 MW。联络线上只写着 8 MW，先别决定往哪边加。','Demand is 90 MW, losses 3 MW, unit 1 generates 55 MW. The tie is marked 8 MW, without an arrow.','loss','need'],
      ['若从区外受入 8 MW，2 号机只需发 30 MW。若向外送 8 MW，它就要发 46 MW。','An 8 MW import leaves 30 MW for unit 2. An 8 MW export raises that requirement to 46 MW.','tie','need'],
      ['现在确认是外送。试调在 38 MW 时，右边还差一截，正好是外送的 8 MW。','Now the tie is confirmed as an export. A trial of 38 MW leaves an 8 MW gap.','end','trial',{direction:1}],
      ['把 2 号机调到 46 MW。55 + 46 和 90 + 3 + 8 同为 101 MW。','Set unit 2 to 46 MW. Both 55 + 46 and 90 + 3 + 8 give 101 MW.','end','trial',{second:46}],
    ],
  },
  powerangle:{
    lecture:[
      ['内电势和母线电压都取 1 pu，电抗 0.5 pu，基准 100 MVA。功角为 30° 时，正弦是 0.5，送出 1 pu，也就是 100 MW。','With both voltages at 1 pu, reactance 0.5 pu and a 100 MVA base, a 30° angle exports 1 pu or 100 MW.','end','power'],
      ['换成 −30°，正弦变号。现在有功从母线流回来。','At −30° the sine changes sign. Real power now flows back from the bus.','end','angle',{angle:-30}],
      ['反过来，已知送出 100 MW。只找 0° 到 180°，先扫到峰顶，左边碰到 30°。','Now specify a 100 MW export. Scan from 0° toward 180°. By the peak we have crossed 30°.','half','solutions',{inverse:1,target:100}],
      ['继续向右，到 150° 又碰到一次。两个角互补，正弦值相同。','Keep going. The second crossing is at 150°. Supplementary angles have the same sine.','end','solutions'],
    ],
  },
  inertiaresponse:{
    lecture:[
      ['系统原来平衡在 50 Hz。负荷瞬时增加 20 MW，转速没法突变，这一刻仍是 50 Hz。','The system was balanced at 50 Hz. Demand rises by 20 MW. Rotor speed cannot jump, so frequency starts at 50 Hz.','step','hz'],
      ['机械输入暂时不变。基准 1000 MVA，惯性常数 5 s，起始斜率算出 −0.1 Hz/s。','Mechanical input stays fixed. A 1000 MVA base and inertia constant of 5 s give an initial slope of −0.1 Hz/s.','half','slope'],
      ['沿切线走 0.1 s，频率降到约 49.99 Hz。这个点只能说明开头，最低点还要看后续调节。','Follow the tangent for 0.1 s to about 49.99 Hz. The later nadir depends on controls we have not specified.','end','hz'],
      ['只把惯性常数减半。同样的缺口，斜率变成 −0.2 Hz/s，0.1 s 时约为 49.98 Hz。','Halve inertia without changing the deficit. The slope doubles to −0.2 Hz/s, giving about 49.98 Hz at 0.1 s.','end','hz',{inertia:2.5}],
    ],
  },
}
