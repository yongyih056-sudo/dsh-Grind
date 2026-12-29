import { variants, type Problem } from './problem.js'

export function electrical():Problem[]{
  const list:Problem[]=[]
  for(const k of variants){
    const hz=k==='B'?60:50,reverse=k==='C'?1:0,order=reverse?'ACB':'ABC'
    const first=order[1],last=order[2],dt=1000/(3*hz)
    list.push({
      id:'EE-1-'+k,model:'threephase',p:{hz,reverse,peak:100},
      label:[`相电压 · ${order}，${hz} Hz`,`Phases · ${order}, ${hz} Hz`],
      title:['A 达正峰时，B 和 C 一样高。接下来谁先到顶？','B and C start level. Which peaks next, and when?'],
      setup:[`${hz} Hz 对称三相，峰值 100 V，正峰依次 ${order}。A 在 0 ms 达峰。`,
        `Balanced ${hz} Hz voltages with 100 V peaks in order ${order}. A peaks at time zero. Find both other voltages now and their next peak times.`],
      lecture:[
        ['在 0 ms，B、C 距正峰的相角都是 120°，一前一后。余弦都等于 −0.5，所以同为 −50 V。',
          'At zero, B and C are 120° on either side of the peak. Both cosines are −0.5, so each voltage is −50 V.','start','b'],
        [`看 ${first} 这一条。一个周期分 3 份，经过约 ${dt.toFixed(4)} ms，它先升到 100 V。`,
          `Follow ${first}. One third of a period is about ${dt.toFixed(4)} ms. It reaches 100 V first.`,'peak'+first,'peak'+first],
        [`再过同样长的时间，${last} 在约 ${(2*dt).toFixed(4)} ms 达峰。`+(reverse?'第一帧电压相同，得看谁在上升才能分清顺序。':hz===60?'相差仍是 120°，60 Hz 的周期却更短。':'从 A 到这里刚好走了 2/3 个周期。'),
          `One more third brings ${last} to its peak at about ${(2*dt).toFixed(4)} ms. `+(reverse?'A snapshot alone cannot distinguish the order.':'The interval is fixed in angle, not in milliseconds.'),'peak'+last,'peak'+last],
      ],
    })
  }
  for(const k of variants){
    const ia=k==='B'?6:10,third=k==='C'?3:0
    const phase=`${ia} A∠0°、10 A∠−120°、10 A∠120°`
    const lecture:Problem['lecture']=[]
    if(third)lecture.push(
      ['补上条件后，三相基波各为 10 A，互差 120°。它们接成闭合三角形，基波没有余量。',
        'Now specify balanced 10 A RMS fundamentals 120° apart. The triangle closes, leaving no fundamental in the neutral.','fund','fund'],
      ['每相另有同相的 3 A 三次谐波。三支箭头往同一方向接，回线里就有 9 A。','Each phase also carries an in-phase 3 A RMS third harmonic. All three add in the same direction, giving 9 A in the neutral.','end','third'],
      ['只去掉三次谐波。三只表仍然相等，中性线却从 9 A 变成 0 A。','Remove only the harmonics. The three meters still agree, but the neutral falls from 9 A to 0 A.','end','rms',{third:0}])
    else lecture.push(
      ['先把 A 和 B 首尾相接。箭头有方向，不能把两支的长度直接加起来。','Join A and B head to tail. Their directions matter as much as their lengths.','b','b'],
      ia===6?['接上 C，末端还在起点左边 4 A。B、C 的水平分量一共向左 10 A，A 只抵掉 6 A。','Add C. B and C contribute 10 A to the left, A cancels only 6 A. The endpoint stays 4 A left of the origin.','fund','fund']:
        ['接上 C，箭头正好回到起点。上、下分量抵消，B、C 的水平分量也刚好抵掉 A。','C closes the triangle. Vertical components cancel and the horizontal parts of B and C cancel A.','fund','fund'],
      ia===6?['按回源为正的约定，中性线电流是 4 A，相角 180°。','With return to source positive, neutral current is 4 A RMS at 180°.','end','angle']:
        ['没有其他频率成分，中性线就是 0 A。零相量没有方向，不能给它指定 0°。','There are no other components. Neutral current is 0 A. A zero phasor has no phase angle.','end','rms'])
    list.push({
      id:'EE-2-'+k,model:'neutralwire',p:{ia,ib:10,ic:10,third},
      label:[third?'三只表的读数':ia===6?'A 相减为 6 A':'中性线电流',third?'Equal meter readings':ia===6?'Phase A falls to 6 A':'Neutral current'],
      title:third?['三只表一样，中性线就一定没电流吗？','Do equal readings guarantee zero neutral current?']:
        ['按回源方向算，中性线电流多大、相角多少？','What are the magnitude and phase of the return current?'],
      setup:third?['星形四线制，三只真有效值表读数相等。','A four-wire wye circuit. All three true RMS meters agree.']:
        [`星形四线制，只有基波。流向负载的有效值相量依次为 ${phase}。`,
          `Four-wire wye. Only fundamentals. RMS phasors toward the load are ${ia} A at 0°, 10 A at −120° and 10 A at 120°.`],
      ...(third?{missing:['表只给了有效值。还要知道各相的相角，以及每个频率的电流分量。','RMS readings omit phase angles and harmonic content. We need both.'] as [string,string]}:{}),
      lecture,
    })
  }
  for(const k of variants){
    const pairs=k==='C'?2:1,reverse=k==='A'?0:1,order=reverse?'ACB':'ABC'
    list.push({
      id:'EE-3-'+k,model:'rotatingfield',p:{hz:50,pairs,reverse},
      label:[`${2*pairs} 极 · ${order}`,`${2*pairs} poles · ${order}`],
      title:pairs===2?['对调两相后，5 ms 内电角和机械角一样吗？','After a phase swap, how far does the field turn in 5 ms?']:
        ['从同一端看，5 ms 后磁场转向哪里？','From this same end, where does the field point after 5 ms?'],
      setup:[`50 Hz，${2*pairs} 极，${order}。逆时针为正。绕组轴取 0°、120°、240° 电角，A 在 0 ms 达峰。`,
        `50 Hz, ${2*pairs} poles, ${order}. View from the same end. Positive winding axes at 0°, 120°, 240° electrical, counterclockwise. A peaks at zero.`],
      lecture:[
        ['把单相峰值当成 1，按正负沿各自绕组轴相加。0 ms 的合场向右，长度为 1.5。','Normalize each phase peak to 1. Sum signed components on the winding axes. At 0 ms the field points right with magnitude 1.5.','start','magnitude'],
        [reverse?'5 ms 是 1/4 周期。交换 B、C 后，合场顺时针走了 90° 电角，记为 −90°。':'5 ms 是 1/4 周期。B 的分量为正，C 的为负。合场逆时针转到正上方，电角为 90°。',
          reverse?'5 ms is one quarter cycle. Swapping B and C reverses rotation, so the electrical change is −90°.':'After a quarter cycle, B is positive and C negative. The field turns counterclockwise through 90° and points up.','quarter','electrical'],
        [pairs===2?'4 极有 2 对极。电角除以 2，实际只转了 −45°，同步转速大小是 1500 r/min。':
          `2 极只有 1 对极，机械角也是 ${reverse?'−':''}90°。磁场每秒转 50 圈，转速大小 3000 r/min。`,
          pairs===2?'Four poles give two pole pairs. Divide the electrical angle by two for −45° mechanical. Speed is 1500 rpm.':
          `One pole pair gives the same ${reverse?'−':''}90° mechanical change. The field turns 50 times per second, or 3000 rpm.`,'quarter','mechanical'],
      ],
    })
  }
  return list
}

export function power():Problem[]{
  const list:Problem[]=[]
  for(const k of variants){
    const loss=k==='A'?0:3,tie=k==='C'?8:0
    const local=90+loss,need=local-55
    list.push({
      id:'PS-1-'+k,model:'gridbalance',p:{demand:90,loss,first:55,second:0,tie,direction:0},
      label:[tie?'交换功率没写方向':loss?'计入网损':'两台机组',tie?'Unsigned exchange':loss?'Include losses':'Two generators'],
      title:tie?['联络线只写 8 MW，2 号机出力能定吗？','Is an unsigned 8 MW exchange enough to determine unit 2?']:['2 号机还要发多少？怎样核对？','What must unit 2 generate? How can we check?'],
      setup:[`稳态、无储能。负荷 90 MW，1 号机发 55 MW，损耗 ${loss} MW。`+(tie?'交换 8 MW，方向未知。':'与外区无交换。'),
        `Two generators, steady state, no storage. Load 90 MW, unit 1 at 55 MW, losses ${loss} MW. `+(tie?'Exchange 8 MW in an unspecified direction.':'No external exchange.')],
      lecture:tie?[
        ['负荷和损耗合起来要 93 MW。先看区内，扣掉 1 号机还差 38 MW。','Demand plus losses totals 93 MW. Subtract unit 1 to leave 38 MW before interchange.','loss','need'],
        ['如果受入 8 MW，2 号机只需 30 MW。如果向外送 8 MW，它就要发 46 MW。题目还缺方向。','An 8 MW import leaves unit 2 with 30 MW to supply. An 8 MW export raises that to 46 MW. Which direction?','tie','need'],
        ['补充条件说是外送。把 2 号机调到 46 MW，两边同为 101 MW，正好平衡。','The tie is now confirmed as export. Set unit 2 to 46 MW. Both sides total 101 MW.','end','trial',{direction:1,second:46}],
      ]:[
        [loss?'上面这条除了负荷还要补上网损，共需 93 MW。先把 2 号机试调到 0，缺口就能直接读出来。':'无网损，负荷要 90 MW。先把 2 号机试调到 0，看 1 号机单独发电时还差多少。',
          `With unit 2 temporarily set to zero, compare the 55 MW supply against ${local} MW of demand plus losses.`,'loss','need'],
        [`把 2 号机调到 ${need} MW。55 加 ${need} 等于 ${local}，两条的右端刚好对齐。`,
          `Set unit 2 to ${need} MW. Added to 55 MW this gives ${local} MW, so the bars align.`,'end','trial',{second:need}],
      ],
    })
  }
  for(const k of variants){
    const inverse=k==='C',angle=k==='B'?-30:30,sign=angle<0?'−':''
    list.push({
      id:'PS-2-'+k,model:'powerangle',p:{emf:1,bus:1,reactance:.5,base:100,inverse:inverse?1:0,...(inverse?{target:100}:{angle})},
      label:inverse?['从有功反求功角','Find all angles']:[`功角 ${angle}°`,`Angle ${angle}°`],
      title:inverse?['送出 100 MW，0° 到 180° 之间有几个解？','How many angles between 0° and 180° export 100 MW?']:
        [`功角为 ${angle}°。多少有功，流向哪边？`,`At ${angle}°, how much power flows, and in which direction?`],
      setup:['内电势与无穷大母线各 1 pu，纯电抗 0.5 pu。共用 100 MVA 基准，送出为正。',
        'Internal and infinite-bus voltages 1 pu each, pure reactance 0.5 pu, 100 MVA base. Internal angle minus bus angle. Export is positive.'],
      lecture:inverse?[
        ['功率上限是 200 MW，目标线在一半高。先扫到 90°，上升段交在 30°。','The peak is 200 MW. Scan to 90°. The horizontal line at half height intersects the rising side at 30°.','half','solutions'],
        ['继续扫右半边，又找到 150°。两个角互补，正弦相同，只取反正弦会少一个解。','Continue past the peak. The other crossing is 150°. Supplementary angles share a sine, so inverse sine alone misses one.','end','solutions'],
      ]:[
        ['电压幅值相乘再除以电抗，得到 2 pu。曲线的正峰就是 200 MW。','The voltage product divided by the reactance gives a peak of 2 pu, or 200 MW.','start','max'],
        [`${angle}° 的正弦是 ${sign}0.5。乘 2 得 ${sign}1 pu，换算成 ${sign}100 MW。`+(angle<0?'负号表示从母线受入。':'正号表示送向母线。'),
          `The sine is ${sign}0.5. Multiply by 2 for ${sign}1 pu, or ${sign}100 MW. `+(angle<0?'The generator imports.':'Power goes to the bus.'),'end','power'],
      ],
    })
  }
  for(const k of variants){
    const less=k==='B',missing=k==='C',inertia=missing?2.5:5,step=less?-20:20
    const slope=less?'+0.1':missing?'−0.2':'−0.1',value=less?'50.01':missing?'49.98':'49.99'
    list.push({
      id:'PS-3-'+k,model:'inertiaresponse',p:{step,base:1000,nominal:50,inertia},
      label:[less?'减载 20 MW':missing?'惯量还未知':'加负荷 20 MW',less?'Shed 20 MW':missing?'Missing inertia':'Add 20 MW'],
      title:missing?['刚开始掉得多快？最低点和稳态值能一起求吗？','Can we find the initial slope, nadir and steady frequency?']:
        ['负荷突然变了，频率也会跳吗？0.1 s 后呢？','Does frequency jump? Estimate it at 0.1 s.'],
      setup:[`单区域在 50 Hz 平衡，机械输入暂不变，负荷突然${less?'减少':'增加'} 20 MW。`+(missing?'':'基准 1000 MVA，惯性常数 5 s。'),
        `Balanced single area at 50 Hz. Demand ${less?'falls':'rises'} by 20 MW with mechanical power fixed. Ignore damping and loss changes. `+(missing?'':'No governor action. Base 1000 MVA, H = 5 s.')],
      ...(missing?{missing:['要算斜率，还缺共同基准和惯性常数 H。要算最低点或稳态，还得知道之后怎样调节。','The initial slope needs the common base and inertia H. The nadir and steady state also require the later response.'] as [string,string]}:{}),
      lecture:[
        [(missing?'补上 1000 MVA 基准，H 为 2.5 s，前 0.1 s 不调节。':'')+'转速不能瞬间改变，所以突变这一刻仍是 50 Hz。',
          (missing?'Now take 1000 MVA, H of 2.5 s and no control for 0.1 s. ':'')+'Rotor speed cannot jump. Frequency at the step is still 50 Hz.','step','hz'],
        [`机械输入比负荷${less?'多':'少'} 20 MW。把这笔功率差代入摆动方程，起始斜率是 ${slope} Hz/s。`,
          `Use the ${less?'+':'−'}20 MW imbalance in the swing equation. The initial slope is ${slope} Hz/s.`,'half','slope'],
        [`沿起始切线推到 0.1 s，约为 ${value} Hz。这里没有给出之后的调节过程，不能把端点当成稳态。`,
          `Follow the initial tangent to 0.1 s for about ${value} Hz. This endpoint cannot establish a steady value or an extremum.`,'end','hz'],
      ],
    })
  }
  return list
}
