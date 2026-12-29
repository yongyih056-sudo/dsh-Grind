import { variants, type Problem } from './problem.js'

export function embedded():Problem[]{
  const list:Problem[]=[]
  for(const k of variants){
    const high=k==='A',unknown=k==='C',wire=unknown?0:high?1:2
    const wiring=high?'引脚接阳极，阴极侧接地。':'阳极侧接 VDD，阴极侧接引脚。'
    const connection=high?'The pin drives the anode side and the cathode returns to ground.':'VDD feeds the anode side and the pin drives the cathode side.'
    const lecture:Problem['lecture']=[]
    if(unknown)lecture.push(
      ['只知道写进了 1。先确认引脚是否启用推挽、有没有复用、两端怎么接，以及电源和限流条件。','The latch alone is insufficient. Check pin mode, function, both connections, supply and current limiting.','end','possible'],
      ['补充条件是推挽已启用，无复用，供电足够，有串联电阻。引脚现在被拉到 VDD。','Now assume enabled push-pull, no alternate function, a sufficient supply and series resistor. The pin is at VDD.','pin','pin',{mode:1,load:1}])
    else lecture.push(['写入 1，推挽输出的上管导通。引脚电位来到 VDD。','Writing 1 turns on the upper switch. The pin reaches VDD.','pin','pin'])
    if(high)lecture.push(
      ['沿着整条支路看，一边接 VDD，另一边接地，正向电流能经过限流电阻和 LED，所以灯亮。','VDD drives current through the resistor and the forward-biased LED to ground. The LED lights.','end','led'],
      ['保持接线不变，改写 0。支路两端都接地，没有电流，灯熄灭。','Keep the wiring and write 0. Both ends are at ground. No current flows and the LED goes dark.','end','led',{bit:0}])
    else lecture.push(
      ['阳极侧接同一个 VDD，阴极侧接引脚。现在整条支路两端电位相同，没有电流，灯灭。','VDD feeds the anode side and the pin drives the cathode side. Equal potentials across the branch leave the LED off.','end','led',{wire:2}],
      ['只把输出写成 0，引脚就能把电流引向地。这种接法是低电平点亮。','Write just 0. The pin now sinks current to ground. This wiring lights the LED at a low level.','end','led',{bit:0}])
    list.push({
      id:'EMB-1-'+k,model:'gpio',p:{bit:1,mode:unknown?0:1,wire,load:unknown?0:1},
      label:[unknown?'只知道锁存位':high?'引脚接阳极':'引脚接阴极',unknown?'Only the latch is known':high?'Source current':'Sink current'],
      title:['GPIO 写 1，LED 会亮吗？','Does writing 1 to GPIO light the LED?'],
      setup:unknown?['只有一条已知条件，输出锁存位为 1。','Only the output latch bit is known to be 1. What else do we need?']:
        ['理想推挽，串联限流电阻，供电足够。'+wiring,'Ideal push-pull, sufficient supply and series resistor. '+connection],
      lecture,
    })
  }
  for(const k of variants){
    const compare=k==='B'?750:250,top=k==='C'?1999:999,ticks=top+1,rate=1e6/ticks,duty=100*compare/ticks
    list.push({
      id:'EMB-2-'+k,model:'pwm',p:{compare,top,clock:1},
      label:[k==='A'?'PWM · 0 到 999':k==='B'?'PWM · 改比较值':'PWM · 改上限',
        k==='A'?'PWM · 0 to 999':k==='B'?'PWM · Change compare':'PWM · Change top'],
      title:k==='A'?['高电平持续多久？占整个周期的多少？','How long is the high pulse? What fraction of a cycle is it?']:
        k==='B'?['比较值从 250 变成 750，频率也变吗？','Does changing compare from 250 to 750 change frequency?']:
        ['上限从 999 改到 1999，高电平时间和占空比都变吗？','A higher top. Do pulse duration and duty both change?'],
      setup:[`计数时钟 1 MHz，从 0 数到 ${top} 再回 0。计数值小于 ${compare} 时为高。`,
        `A 1 MHz timer counts from 0 through ${top} then wraps. High only below ${compare}. Find the period, frequency and duty cycle.`],
      ...(k==='A'?{ask:['一轮有多少拍？把标记放到你的数上。','Mark the tick count for one full cycle.'] as [string,string]}:{}),
      lecture:[
        [`1 MHz 表示每拍 1 μs。0 和 ${top} 都占一拍，所以一轮是 ${ticks} μs，频率 ${rate} Hz。`,
          `Each tick takes 1 μs. Both 0 and ${top} count. That makes a ${ticks} μs cycle at ${rate} Hz.`,'end','period'],
        [`退到 ${compare-1}，这是最后一格高电平。从 0 开始数，共有 ${compare} 格。`,
          `Go back to ${compare-1}, the last high tick. Counting from zero gives ${compare} high ticks.`,'before','count'],
        [`等于 ${compare} 时已经变低。${compare} 除以 ${ticks}，高电平占 ${duty}%。`,
          `The output is low at ${compare}. Divide ${compare} by ${ticks} to get ${duty}% high time.`,'edge','level'],
        [k==='C'?'回到 0 再看。高电平仍是 250 μs，周期翻倍，所以占比从 25% 降到 12.5%。':
          k==='B'?'数到 999 仍照常回到 0。上限没动，频率还是 1000 Hz，变的是高电平的时长。':'数到 999 再过一拍就回到 0，下一轮从这里开始。',
          k==='C'?'High time is still 250 μs. Doubling the period cuts duty from 25% to 12.5%.':
            k==='B'?'The counter still wraps after 999. The pulse gets wider while frequency stays at 1000 Hz.':'After 999 the next tick begins at zero. A new cycle starts here.','end','duty'],
      ],
    })
  }
  for(const k of variants){
    const masked=k==='C',back=k==='B'
    const lecture:Problem['lecture']=[
      ['第 2 拍末，请求到达。指令还没执行完，CPU 先把请求记成挂起。','At the end of tick 2 the request becomes pending. The current instruction is still running.','request','pending'],
    ]
    if(masked)lecture.push(
      ['第 4 拍末虽然到了指令边界，屏蔽还没解除，请求继续等。','Tick 4 ends at an instruction boundary. The mask is still on, so the request waits.','boundary','mask'],
      ['第 8 拍末既解除屏蔽，又遇到指令边界，此时才响应。','At the end of tick 8 the mask clears at a boundary. The CPU accepts the request here.','accept','accept'],
      ['边界右边才是处理程序占用的时间，所以从第 9 拍开始执行。','The handler runs to the right of this boundary. Its first tick is 9.','first','first'])
    else lecture.push(
      ['直到第 4 拍末，指令才执行完。请求还在等，且未被屏蔽，于是就在这条边界上响应。','The instruction ends at tick 4. The pending request is unmasked, so the CPU accepts it here.','accept','accept'],
      ['响应是这条线，实际执行要占用线右边的第 5 拍。','Acceptance is the boundary. Handler execution occupies tick 5 to its right.','first','first'])
    if(back)lecture.push(
      ['处理程序依次占用第 5、6、7 拍，第 7 拍末返回。','The handler takes ticks 5, 6 and 7. It returns at the end of tick 7.','return','return'],
      ['忽略进出开销，主程序下一条指令从第 8 拍开始。','With zero return overhead the next main instruction starts in tick 8.','resume','resume'])
    list.push({
      id:'EMB-3-'+k,model:'irq',p:{request:2,boundary:4,service:back?3:0,next:masked?8:0,unmask:masked?8:0},
      label:[masked?'解除中断屏蔽':back?'处理完何时返回':'请求和响应',masked?'Unmask at boundary':back?'Return from interrupt':'Request and entry'],
      title:back?['处理程序占 3 拍，主程序下一条指令从第几拍开始？','The handler takes three ticks. When does main resume?']:
        ['请求在第 2 拍末到，处理程序从哪一拍开始？','Request at tick 2 end. Which tick runs the handler?'],
      setup:['指令到第 4 拍末结束，挂起请求只在指令末响应，无进出开销。'+(masked?'第 8 拍末解除屏蔽并立即生效，恰逢下一条指令结束。':'已使能，未屏蔽。'),
        'One enabled pending source, no nesting or overhead. Service only at instruction ends. Current instruction ends at tick 4. '+
        (masked?'Unmask at the next boundary, end of tick 8, before testing the request.':'Unmasked throughout.')],
      lecture,
    })
  }
  return list
}
