import { variants, type Problem } from './problem.js'

export function mechanics():Problem[]{
  const list:Problem[]=[]
  for(const k of variants){
    const x=k==='A'?2:k==='B'?3:4,left=2*(6-x),right=2*x
    list.push({
      id:'MEC-1-'+k,model:'simplebeam',p:{span:6,load:12,a:x,second:0,diagram:0},
      label:[`支反力 · ${x} m`,`Reactions · ${x} m`],
      title:k==='C'?['绕 B 取矩，A 的力臂是 2、4 还是 6 m？','About B, is the arm of the reaction at A 2, 4 or 6 m?']:
        ['这 12 kN 能由两边平分吗？','Will both supports carry the same share of 12 kN?'],
      setup:[`A 铰支，B 滚支，相距 6 m。距 A ${x} m 处向下压 12 kN，不计自重。`,
        `A horizontal weightless 6 m beam with pin A and roller B carries 12 kN downward ${x} m from A. Find both reactions.`],
      ask:['先标出你估计的 A 支反力。','Mark your estimate of the upward reaction at A.'],
      lecture:[
        [`看 B 到两个力各有多远。载荷离 B 只有 ${6-x} m，A 的支反力却隔着整段 6 m。`,
          `Look from B. The load acts ${6-x} m away, but A acts a full 6 m away.`,'load','left'],
        [`绕 B 取矩，A 的力乘 6 要等于 12 乘 ${6-x}。所以 A 向上 ${left} kN。`,
          `Balance moments about B. Divide 12 times ${6-x} by 6 to get ${left} kN upward at A.`,'left','left'],
        [`再绕 A 算，B 承担 ${right} kN。加起来正好 12 kN。`+(k==='B'?'这次载荷在正中间，所以两边相等。':'离载荷近的支座承担得更多。'),
          `Taking moments about A gives ${right} kN at B. The two add up to 12 kN. `+(k==='B'?'The load is centered.':'The nearer support carries more.'),'right','right'],
      ],
    })
  }
  for(const diagram of [1,2])for(const k of variants){
    const shear=diagram===1,two=k==='C',x=k==='B'?3.15:2
    const a=k==='B'?5.7:8,b=k==='B'?6.3:4,m=k==='B'?17.955:16
    const label=shear?'剪力':'弯矩',en=shear?'Shear':'Moment'
    const lecture:Problem['lecture']=shear?two?[
      ['两个 6 kN 的力左右对称，A、B 各托住 6 kN。越过 2 m，剪力从 6 跳到 0。','By symmetry each support carries 6 kN. Just past 2 m the first load drops shear from 6 to 0 kN.','load','after'],
      ['在 2 m 和 4 m 之间没有新力。到 4 m 再减 6 kN，剪力变成 −6 kN。','Shear stays level across the gap. The second load at 4 m drops shear to −6 kN.','second','after'],
      ['最右端加上 B 向上的 6 kN。这条线回到 0，和整根梁竖直方向平衡一致。','At B add 6 kN upward. Shear returns to zero, consistent with vertical equilibrium.','right','after'],
    ]:[
      [`绕 B 取矩可得 A 向上 ${a} kN。载荷左边只有它，剪力就是 ${a} kN。`,`Moments about B give ${a} kN at A. That is the shear just before the load.`,'load','before'],
      [`越过 ${x} m，左边突然多了向下的 12 kN。剪力立刻从 ${a} 跳到 −${b} kN。`,`Cross ${x} m. Adding a downward 12 kN takes shear directly from ${a} to −${b} kN.`,'load','after'],
      [`直到 B 才有下一股力。加上它向上的 ${b} kN，剪力正好归零。`,`Only support B remains. Its upward force of ${b} kN brings shear back to zero.`,'right','after'],
    ]:two?[
      ['从 A 往右，剪力是 6 kN。积到 2 m，弯矩就升到 12 kN·m。','Shear is 6 kN from A to 2 m. The area under it brings the moment to 12 kN·m.','load','moment'],
      ['走到跨中，弯矩仍是 12 kN·m。两股力之间剪力为 0，弯矩图在这里是平的。','The same moment holds at midspan. Between loads, zero shear means a horizontal moment graph.','middle','moment'],
      ['过 4 m 才开始下降。所以从 2 m 到 4 m，连同两个端点，处处都是最大值。','The moment starts falling only past 4 m. Every section from 2 through 4 m is a maximum.','second','where'],
    ]:[
      [`集中力左侧的剪力是 ${a} kN，右侧是 −${b} kN。剪力就是弯矩图的斜率，所以这里从上升转为下降。`,
        `Shear changes from ${a} to −${b} kN. It is the slope of the moment graph, which changes here from rising to falling.`,'load','moment'],
      [`最大值只在 ${x} m。用 A 的 ${a} kN 乘这段力臂，得到 ${m} kN·m。`,
        `Only the section at ${x} m is highest. Multiply ${a} kN by ${x} m to get ${m} kN·m.`,'load','peak'],
    ]
    list.push({
      id:`MEC-${diagram+1}-${k}`,model:'simplebeam',p:{span:6,a:x,load:two?6:12,second:two?6:0,b:4,diagram},
      label:[label+(two?' · 双载荷':` · ${x} m`),en+(two?' · Two loads':` · ${x} m`)],
      title:shear?['从左往右，剪力在哪跳？怎样回到 0？','Where does shear jump, and how does it return to zero?']:
        ['最大弯矩一定只在一个点吗？','Is there just one section of maximum bending moment?'],
      setup:['6 m 简支梁，忽略自重。'+(two?'2、4 m 各压 6 kN。':`${x} m 处压 12 kN。`)+(shear?'左侧向上为正。':'下挠为正。'),
        'A weightless, simply supported 6 m beam. '+(two?'6 kN downward at both 2 and 4 m.':`12 kN downward at ${x} m.`)+(shear?' Upward left-side sum is positive.':' Sagging is positive.')],
      lecture,
    })
  }
  return list
}

export function design():Problem[]{
  const list:Problem[]=[]
  for(const [lock,k] of variants.entries()){
    const constraint=['未锁位置','左下角在 x 轴上','左下角锁在原点'][lock]!
    const named=['Size only','Corner on x-axis','Corner at origin'][lock]!
    list.push({
      id:'CAD-1-'+k,model:'sketchlock',p:{width:80,height:40,dx:20,dy:15,lock},
      label:[constraint,named],
      title:['尺寸已经固定，还能把整个框往哪儿拖？','Which translations are still possible?'],
      setup:[`80 × 40 mm，边保持水平或竖直。${constraint}。试着右移 20 mm、上移 15 mm。`,
        `Fixed 80 × 40 mm closed rectangle, axis-aligned. ${named}. Try 20 mm right and 15 mm up.`],
      ask:['整框还剩几个平移自由度？','How many independent translations remain?'],
      lecture:[
        [k==='C'?'虚线框画的是手想拖到的位置。角点必须留在原点，实线框停住了。':'顺着左下角看。框向右走了 20 mm，宽和高都没变。',
          k==='C'?'The dashed outline is the attempted move. The corner stays pinned, so the real outline cannot move.':'Follow the lower-left corner. It travels 20 mm right without resizing.','end','dof'],
        [k==='A'?'向上还能单独走 15 mm。横纵两次都能动，剩 2 个平移自由度。':k==='B'?'左下角的纵坐标必须为 0。向上走不通，只能沿 x 轴走，剩 1 个自由度。':'横纵两个坐标都锁住，剩 0 个平移自由度。松开位置约束才会动。',
          k==='A'?'The 15 mm rise works independently. Both translations remain, so there are 2 degrees of freedom.':k==='B'?'The corner must keep y at zero. Only horizontal motion remains, so there is 1 degree of freedom.':'Both coordinates are fixed. There are 0 remaining translations. Release the position constraint to move.','end','blocked'],
      ],
    })
  }
  for(const k of variants){
    const width=k==='A'?80:120,both=k==='C'
    list.push({
      id:'CAD-2-'+k,model:'holeoffset',p:{initial:80,width,left:70,right:10},
      label:both?['两孔错开多少','Two reference edges']:[`距右边 10 mm · 宽 ${width}`,`Right offset · width ${width}`],
      title:both?['孔心起初对齐，加宽后还对得上吗？','Will the holes stay aligned as the plates widen?']:
        ['孔心距右边 10 mm，从左边读是多少？','The center is 10 mm from the right. What is x from the left?'],
      setup:[`固定左边，原宽 80 mm。甲锁右距 10 mm。`+(both?'乙锁左距 70 mm。两板加宽到 120 mm。':k==='A'?'看上方甲板。':'甲加宽到 120 mm，乙只作对照。'),
        `Fix the left edge at zero. Start at 80 mm wide. The upper center is tied 10 mm from the right. `+(both?'The lower center stays 70 mm from the left. Widen both to 120 mm.':k==='A'?'Use the upper plate.':'Widen to 120 mm. How far does the upper center shift?')],
      ...(k==='A'?{}:{ask:['把甲孔心改宽后的位置标在尺上。','Mark the x of the upper hole after widening.'] as [string,string]}),
      lecture:k==='A'?[
        ['右边在 80 mm，往左量 10 mm，孔心在 70 mm。图里的 10 mm 是右距。','The right edge is at 80 mm. Measure 10 mm back to reach x at 70 mm.','end','rightX'],
        ['试着只动右边。只要这 10 mm 不变，孔心就会跟着右边走。','Move just the right edge. The fixed 10 mm gap makes the center follow.','end','span'],
      ]:[
        ['右边移到 120 mm，往回量 10 mm，甲孔心就在 110 mm。','The right edge moves to 120 mm. Step back 10 mm to find the upper center at 110 mm.','end','rightX'],
        [both?'乙始终距左边 70 mm，所以两孔横向隔了 40 mm。':'原来孔心在 70 mm。右边向右走了 40 mm，孔心也走了 40 mm。',
          both?'The lower center stays 70 mm from the left. The two centers are 40 mm apart horizontally.':'Originally at 70 mm, the center follows the right edge by exactly 40 mm.','end',both?'gap':'shift'],
        ['把板宽调回 80 mm。位置又重合了，起作用的尺寸约束却仍然不同。','Return to 80 mm. The holes line up again despite being driven by different dimensions.','end','gap',{initial:120,width:80}],
      ],
    })
  }
  for(const k of variants){
    const initial=12,thickness=k==='A'?12:16,depth=k==='A'?8:12
    list.push({
      id:'CAD-3-'+k,model:'boredepth',p:{initial,thickness,depth},
      label:k==='A'?['孔底余厚','Material left']:k==='B'?['贯穿全部','Through all']:['加厚后谁有底','Fixed or through'],
      title:k==='A'?['从顶面切下去，孔底还剩多少材料？','How much material is left beneath the cut?']:
        k==='B'?['板加厚了，贯穿孔会长出底吗？','Will thickening the plate close a through-all hole?']:
        ['起初都是通孔，加厚后谁还有底？','Both holes go through at first. Which gains a floor?'],
      setup:[k==='A'?'甲板厚 12 mm，从顶面垂直切深 8 mm，平底。乙是贯穿对照。':
        '顶面固定，板厚从 12 变 16 mm。甲固定切深 12 mm，乙贯穿全部。'+(k==='B'?'先看乙。':''),
        k==='A'?'Left plate 12 mm thick. Cut 8 mm straight down to a flat floor. Right plate is a through-all comparison.':
        'Keep the top fixed. Increase thickness from 12 to 16 mm. Fixed 12 mm cut on the left, through all on the right.'],
      ...(k==='B'?{}:{ask:['标出甲孔底的余厚。贯穿就选 0。','Mark the floor thickness on the left. Use zero for an opening.'] as [string,string]}),
      lecture:k==='A'?[
        ['沿中心剖开看，深 8 mm 的孔还没碰到底面。板厚 12 mm，底下还剩 4 mm。','The section shows an 8 mm cut in 12 mm stock. That leaves 4 mm below the floor.','end','floor'],
        ['右边贯穿孔从顶到底都开着。俯视都画成圆，沿轴剖开才看出区别。','The right bore stays open. Both look circular from above. The axial section shows the difference.','end','through'],
      ]:k==='B'?[
        ['看乙最下面的开口。贯穿全部会一直切到另一面，板厚 12 mm 时就没有孔底。','Look at the lower opening on the right. Through all reaches the far face from the start.','start','through'],
        ['板加到 16 mm，切除范围也延到 16 mm。出口跟着底面下移，仍没有孔底。','At 16 mm thickness the cut reaches 16 mm. Its exit follows the bottom face and remains open.','end','exit'],
      ]:[
        ['甲只切 12 mm。板厚 16 mm 时，它底下留下 4 mm。乙的切除跟着板厚走，仍然贯穿。','Left stops at 12 mm, leaving 4 mm in the 16 mm plate. Right follows the thickness and stays open.','end','floor'],
        ['退回到 12 mm。两个孔这时都通，单看这一帧没法分辨它们用的切除条件。','Back at 12 mm both are open. This view alone cannot distinguish the cut rules.','start','state'],
        ['再加厚一次，盯住甲固定的孔底。顶面没动，新增材料全在它下方。','Thicken again. The top face stays put, so the new stock appears below the fixed cut on the left.','end','floor'],
      ],
    })
  }
  return list
}
