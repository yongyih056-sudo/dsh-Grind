import type { Step } from '../../../../src/model/lecture/types.js'
import { beamState } from '../../../../src/model/lecture/labs/statics.js'
import { pwm } from '../../../../src/model/lecture/labs/embedded-pwm.js'
import { anglePower, swing } from '../../../../src/model/lecture/labs/powersystem.js'
import { flight } from '../../../../src/model/lecture/labs/computer.js'
import { pulse } from '../../../../src/model/lecture/labs/spectrum.js'
import type { Problem } from './problem.js'

const t=String.raw
const n=(v:number)=>Number(v.toPrecision(8))
type Row=[string,string,string]

/** 只写决定答案的那次换算。数字从画面使用的同一组条件读取，普通板书负责保留推导。 */
export function working(q:Problem,zh:boolean):Step|undefined {
  const p=q.p
  const derive=(cn:string,en:string,...rows:Row[]):Step=>({
    say:zh?cn:en,
    do:{type:'derive',id:'work',lines:rows.map(([tex,a,b])=>({tex,why:zh?a:b}))},
  })
  switch(q.model) {
    case 'simplebeam':{
      const a=beamState(p,0)
      if(!p.diagram)return derive('换一个支点验算。反力的力臂都是整跨，载荷的力臂才跟着位置变。',
        'Check about the opposite support. Both reaction arms span the beam. Only the load arm changes.',
        [t`R_A=\frac{${p.load}\times ${p.span!-p.a!}}{${p.span}}=${n(a.A)}\ \mathrm{kN}`,'绕 B 取矩','Moments about B'],
        [t`R_B=\frac{${p.load}\times ${p.a}}{${p.span}}=${n(a.B)}\ \mathrm{kN}`,'绕 A 取矩','Moments about A'],
        [t`R_A+R_B=${n(a.A+a.B)}\ \mathrm{kN}`,'核对竖直平衡','Vertical balance'])
      if(p.diagram===1){
        const r:Row[]=[
          [t`V(0^+)=R_A=${n(a.A)}\ \mathrm{kN}`,'走过 A','After support A'],
          [t`V(${p.a}^+)=${n(a.A)}-${p.load}=${n(a.A-p.load!)}\ \mathrm{kN}`,'载荷 1 向下','Load 1 acts down'],
        ]
        if(p.second)r.push([t`V(${p.b}^+)=0-${p.second}=-${n(a.B)}\ \mathrm{kN}`,'载荷 2 向下','Load 2 acts down'])
        return derive('从左往右记下每一次跳跃。两个集中力之间没有新增竖向力，剪力就保持不变。',
          'Track every jump from left to right. Between point forces the shear remains constant.',...r,
          [t`V(${p.span}^+)=-${n(a.B)}+${n(a.B)}=0`,'走过 B','After support B'])
      }
      return derive('核对最大值时，先用力臂求高度，再看两侧斜率有没有变号。',
        'Check the height with a moment arm, then check the change in slope.',
        [t`M(${p.a})=${n(a.A)}\times ${p.a}=${n(a.peak)}\ \mathrm{kN{\cdot}m}`,'载荷 1 处','At load 1'],
        p.second?[t`V=0\quad(${p.a}<x<${p.b})`,'中间斜率为 0','Flat between loads']:
          [t`V:\ +${n(a.A)}\to -${n(a.B)}\ \mathrm{kN}`,'从升到降','Rises, then falls'],
        [p.second?t`${p.a}\,\mathrm m\le x\le ${p.b}\,\mathrm m`:t`x=${p.a}\ \mathrm m`,'取最大值的位置','Location of maximum'])
    }
    case 'roundtrip':{
      const a=flight(p,0)
      return derive('把两段时间接起来。最后一个比特要等前面的比特发完，再走完整条链路。',
        'The last bit waits to be sent, then travels the entire link.',
        [t`\frac{8\times ${p.request}}{${p.rate}\times10^6}\,\mathrm{s}=${n(a.send)}\ \mathrm{ms}`,'发完','Serialization'],
        [t`\frac{${p.distance}\times10^3}{2\times10^8}\,\mathrm{s}=${n(a.delay)}\ \mathrm{ms}`,'传播','Propagation'],
        [t`${n(a.send)}+${n(a.delay)}=${n(a.arrival)}\ \mathrm{ms}`,'整包到达','Packet complete'])
    }
    case 'pulsewidth':{
      const a=pulse(p,0),f=a.zero!
      return derive('高度决定带符号的面积。只要脉冲高度非零，零点的位置就只看宽度。',
        'The height affects signed area. For a nonzero pulse, only duration sets these nulls.',
        [t`X(0)=${p.height}\times ${p.width}=${n(a.dc)}\ \mathrm{V\,s}`,'零频','DC'],
        [t`f_1=1/T=${n(f)}\ \mathrm{Hz}`,'第一个正零点','First positive null'],
        [t`f_1-(-f_1)=${n(2*f)}\ \mathrm{Hz}`,'主瓣全宽','Full lobe width'])
    }
    case 'pwm':{
      const a=pwm(p,0)
      return derive('计数上限决定多久回到 0，比较值决定其中有几拍为高。把两个数分开读。',
        'Top determines the wrap. Compare sets the number of high ticks within the cycle.',
        [t`T=(${p.top}+1)\times 1\,\mu\mathrm s=${a.period/1000}\ \mathrm{ms}`,'0 也占一拍','Count zero too'],
        [t`f=1/T=${a.hz}\ \mathrm{Hz}`,'每秒循环次数','Cycles per second'],
        [t`D=\frac{${a.high}}{${a.ticks}}=${a.duty}\%`,'高电平占比','High duty'])
    }
    case 'rotatingfield':{
      const angle=p.reverse?-90:90
      return derive('同样过了 5 ms，先看相电流走了多少电角，再除以极对数。',
        'Over 5 ms, find the electrical change first. Then divide by pole pairs.',
        [t`\Delta\theta_e=${p.reverse?'-':''}360^\circ\times50\times0.005=${angle}^\circ`,'电角','Electrical'],
        [t`\Delta\theta_m=\frac{${angle}^\circ}{${p.pairs}}=${angle/p.pairs!}^\circ`,'机械角','Mechanical'],
        [t`|n_s|=\frac{60\times50}{${p.pairs}}=${3000/p.pairs!}\ \mathrm{r/min}`,'转速大小','Speed'])
    }
    case 'powerangle':{
      const peak=anglePower(p,0).maxMW
      if(p.inverse)return derive('同一条水平线会和曲线交两次。两个角加起来是 180°。',
        'The horizontal line crosses twice. The angles sum to 180°.',
        [t`\sin\delta=\frac{${p.target}}{${n(peak)}}=\frac12`,'目标除以峰值','Target over peak'],
        [t`\delta\in\{30^\circ,150^\circ\}`,'区间内的全部解','All roots in the interval'])
      const a=anglePower(p,p.angle!)
      return derive('先算标幺值，再乘一次三相共同基准。最后用正负号看方向。',
        'Calculate per unit first. Apply the common three-phase base once and use the sign for direction.',
        [t`P_\mathrm{pu}=\frac{1\times1}{0.5}\sin(${p.angle}^\circ)=${n(a.pu)}`,'标幺值','Per unit'],
        [t`P=${n(a.pu)}\times ${p.base}=${n(a.mw)}\ \mathrm{MW}`,a.mw>0?'送出':'受入',a.mw>0?'Export':'Import'])
    }
    case 'inertiaresponse':{
      const a=swing(p,.1)
      return derive('把负荷的变化先换成机械输入减电气输出。这个差的符号决定曲线向哪边走。',
        'Subtract electrical output from mechanical input. The sign determines the initial direction.',
        [t`P_m-P_e=${-p.step!}\ \mathrm{MW}`,'初始功率差','Initial imbalance'],
        [t`\dot f(0^+)=\frac{50\times(${-p.step!})}{2\times ${p.inertia}\times ${p.base}}=${n(a.slope)}\ \mathrm{Hz/s}`,'初始斜率','Initial slope'],
        [t`f(0.1)\approx 50${a.slope>=0?'+':''}${n(a.slope)}\times0.1=${n(a.f)}\ \mathrm{Hz}`,'沿切线估算','Tangent estimate'])
    }
  }
}
