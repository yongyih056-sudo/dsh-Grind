import type { Example, Pair } from './cases.js'

export const subject:Pair=['CAD 与工程设计','CAD and engineering design']
export const examples:Record<string,Example>={
  holeoffset:{
    setup:['两板都宽 80 mm，左边固定。甲孔心距右边 10 mm，乙孔心距左边 70 mm。','Both plates are 80 mm wide with fixed left edges. Upper hole 10 mm from the right, lower 70 mm from the left.'],
    ask:['把两板都拉宽到 120 mm。甲孔心会落到横尺哪里？','Widen both plates to 120 mm. Mark the new x of the upper hole.'],
    lecture:[
      ['先别看它们起初对不对齐，找找甲锁住的是哪一段。','Which span stays fixed on the upper plate as it widens?',undefined,'rightX'],
      ['回到原宽。甲从右边往回量 10，换成从左边量就是 80 减 10。两个孔都在 70 毫米处。','Back at 80 mm, step 10 mm left from the right edge. Both centres are 70 mm from the left.','start','leftX'],
      ['把右边向右拖 20 毫米。甲的右距还得是 10，孔心只好跟着走。乙锁的是左距。','Move the right edge 20 mm. The upper hole follows to keep its 10 mm gap. The lower hole uses the left edge.','half','shift'],
      ['宽到 120 毫米，甲在 110，乙还在 70。原来对齐的两个孔，现在横向差了 40 毫米。','At 120 mm wide, the centres read 110 and 70. The holes are now 40 mm apart horizontally.','end','gap'],
      ['再把板宽改回 80 毫米。两孔又对齐了，能据此说它们锁的是同一边吗？','Return to 80 mm. They line up again. Does that mean the same edge controls both holes?','end','gap',{initial:120,width:80}],
    ],
  },
  boredepth:{
    setup:['两块 12 mm 厚的板都从顶面垂直切孔。甲固定切深 12 mm，平底。乙选贯穿全部。','Two 12 mm plates have vertical cuts. Left, a flat cut 12 mm deep. Right, a through-all cut.'],
    ask:['固定顶面，向下加厚到 16 mm。沿轴剖开，甲还剩多少底厚？','Thicken both to 16 mm with the tops fixed. How much stock remains under the left hole?'],
    lecture:[
      ['只看上面的圆，能分出谁有底吗？沿圆心的剖切线往下看。','Can the circles alone tell you which hole has a floor? Follow the section lines down through the centres.',undefined,'floor'],
      ['回到板厚 12 毫米。甲刚好切到下表面，乙也贯穿。两个开口此时看起来一样。','At 12 mm the fixed cut just reaches the underside. Both openings look identical.','start','state'],
      ['顶面不动，底面往下移。甲切到 12 毫米就停，乙始终切到新的下表面。','Move only the undersides. The left cut stops 12 mm below the top. The right cut keeps reaching the new underside.','half','through'],
      ['加厚到 16 毫米，甲底下多出 4 毫米材料。乙的开口下面没有孔底。','At 16 mm the left hole has a 4 mm floor. The right hole opens through the underside.','end','floor'],
      ['换回 12 毫米厚，甲只切 8 毫米。看斜线部分，8 加 4 正好是整块板的厚度。','Now cut only 8 mm into a 12 mm plate. The cut and the hatched 4 mm floor add up to the full thickness.','end','cut',{thickness:12,depth:8}],
    ],
  },
  sketchlock:{
    setup:['矩形草图宽 80 mm、高 40 mm，四边始终水平或竖直。尺寸已锁，左下角此刻在原点。','The 80 × 40 mm rectangle stays axis-aligned. Its size is fixed. Its lower-left corner starts at the origin.'],
    ask:['还没有添加位置约束。整个框能沿几个独立方向平移？','With no position constraint, how many independent translations remain?'],
    lecture:[
      ['标好了长和宽。先向右拖，再向上拖。盯着左下角，看看边长有没有跟着变。','The width and height are set. Drag right, then up. Watch the lower-left corner and both dimensions.',undefined,'dof'],
      ['单独试一次横移。左下角从原点出发，横坐标变了，宽仍是 80 毫米。起初在原点就等于锁在原点吗？','Try the horizontal part alone. The x coordinate changes but the width stays 80 mm. Did starting at the origin pin the corner there?','across','x'],
      ['让左下角留在 x 轴，再做同一个动作。向右能走 20 毫米，向上那段被拦住了。轴只锁住纵坐标。','Put the corner on the x-axis. Repeat the same drag. It goes 20 mm right but cannot rise. Only y is fixed.','end','y',{lock:1}],
      ['让角点与原点重合。横向和竖向都受阻，虚线框只是手想拖到的位置。','Pin the corner to the origin. Neither translation gets through. The dashed outline shows the requested position.','end','blocked',{lock:2}],
      ['取消位置约束，长宽仍然不改。现在两段都能走。试着换一个拖动方向，再切换三种条件。','Remove the position constraint without changing the dimensions. Both moves work again. Try a different drag and switch among the three constraints.','end','dof',{lock:0}],
    ],
  },
}
