import { variants, type Problem } from './problem.js'

export function networks():Problem[]{
  const list:Problem[]=[]
  for(const k of variants){
    const distance=k==='C'?1000:2000,rate=k==='B'?20:10
    const send=12/rate,delay=distance/200,arrival=send+delay
    list.push({
      id:'NET-1-'+k,model:'roundtrip',p:{request:1500,rate,distance,reply:0},
      label:[`链路时延 · ${distance} km，${rate} Mb/s`,`Link · ${distance} km at ${rate} Mb/s`],
      title:['包尾离开、包头到达、整包到齐，分别是什么时候？','When does the tail leave? When do head and tail arrive?'],
      setup:[`单程 ${distance} km，${rate} Mb/s，1500 B。传播速度 2×10⁸ m/s。`,`One empty link. ${distance} km, ${rate} Mb/s, 1500 B, 2×10⁸ m/s. Ignore other delays.`],
      lecture:[
        [`先盯发送端的方块。1500 B 是 12,000 bit，以 ${rate} Mb/s 发送，包尾在 ${send} ms 离开。`,
          `Watch the square. Sending 12,000 bits at ${rate} Mb/s takes ${send} ms. That is when the tail leaves.`,'sent','elapsed'],
        [`圆点是包头。它从一开始就在路上，走 ${distance} km 要 ${delay} ms。`,
          `The circle left first. It takes ${delay} ms to travel ${distance} km.`,'bit','elapsed'],
        [`包尾也要走 ${delay} ms，整包在 ${arrival} ms 到齐。`+(k==='B'?'速率翻倍，只省掉 0.6 ms 的发送时间。':k==='C'?'路程减半，发送时间仍是 1.2 ms。':'到这里单程就结束了。'),
          `The tail travels for ${delay} ms too. The whole packet arrives at ${arrival} ms. `+(k==='B'?'Doubling the bit rate saves just 0.6 ms.':k==='C'?'Half the distance still takes 1.2 ms to serialize.':'Stop here for one-way delivery.'),'reply','elapsed'],
      ],
    })
  }
  for(const k of variants){
    const w=k==='B'?2:4,lost=k==='C'
    list.push({
      id:'NET-2-'+k,model:'tcpwindow',p:{window:w,bytes:100,loss:lost?2:0},
      label:[lost?'重复 ACK 和空位':`固定窗口 · ${w} 段`,lost?'Duplicate ACKs':`Window · ${w} segments`],
      title:lost?['段 1、3、4 都到了，能再发到第 6 段吗？','Segments 1, 3 and 4 arrived. Can segment 6 go out?']:
        ['第一次确认前能发到哪？ACK 101 又放行了哪一段？','How far can we send before and after ACK 101?'],
      setup:[`从字节 1 起，8 段各 100 B。窗口 ${w} 段，`+(lost?'第 2 段丢一次。':'不丢包。'),
        `8 segments of 100 B from byte 1. Fill the fixed ${w}-segment window, then process cumulative ACKs. `+(lost?'Lose segment 2 once. Buffer out-of-order arrivals.':'No loss.')],
      lecture:[
        [`首批发到第 ${w} 段就得等。蓝框里还没有哪一段得到确认。`,`Send up to segment ${w} and wait. No segment inside the blue outline has been confirmed yet.`,'burst','sent'],
        [`ACK 101 表示字节 1 到 100 已收齐。窗口右边只多了第 ${w+1} 段。`,`ACK 101 covers bytes 1–100. Only segment ${w+1} has just entered the window.`,'firstAck','ack'],
        ...(lost?[['第 3、4 段先缓存，两次都回 ACK 101。窗口还停在 2 到 5，只能新发第 5 段。','Buffer 3 and 4. Both repeat ACK 101. The window still spans 2–5, leaving room for 5 alone.','batch','dup'] as Problem['lecture'][number]]:[]),
      ],
    })
  }
  for(const k of variants){
    const rwnd=k==='A'?4:k==='B'?10:0,flight=rwnd?3:0,cap=Math.min(8,rwnd),more=cap-flight
    const limit=rwnd<8?'rwnd':'cwnd'
    list.push({
      id:'NET-3-'+k,model:'flightcap',p:{rwnd,cwnd:8,flight,bytes:0},
      label:[rwnd?`双窗口 · rwnd 为 ${rwnd}`:'零窗口',rwnd?`Two caps · rwnd ${rwnd}`:'Zero window'],
      title:['还能发几个整段？哪个窗口先卡住？','How many new full segments fit? Which limit binds?'],
      setup:[`接收窗口 ${rwnd} 段，拥塞窗口 8 段，已发未确认 ${flight} 段。`,
        `The advertised window is ${rwnd} MSS, the congestion window 8 MSS, and ${flight} MSS are outstanding. Only ordinary new data counts.`],
      ...(rwnd?{ask:['标出还能新发的整段数。','Mark the number of additional full segments.'] as [string,string]}:{}),
      lecture:rwnd?[
        [`较短的一行是 ${limit}，上限 ${cap} 段。在途的 ${flight} 段已经算在里面，只剩 ${more} 个空位。`,
          `The shorter bar is ${limit}. Its ${cap} slots include ${flight} already in flight, leaving ${more}.`,'end','full'],
        [`把在途量增加到 ${cap} 段，窗口大小没变，但空位用完了。`,`Fill all ${cap} slots. Both limits stay put, yet there is no space left.`,'end','free',{flight:cap}],
      ]:[
        ['接收窗口已经关了。即使拥塞窗口还有 8 段，普通新数据也只能发 0 段。','The receiver advertises zero. Its limit blocks new data even with 8 MSS of congestion window.','end','full'],
        ['这只能说明接收方现在不给空间。网络是否拥塞还要看别的证据，零窗口探测另算。','The receiver has no space on offer. Congestion needs other evidence. Zero-window probes are separate.','end','limit'],
      ],
    })
  }
  return list
}

export function signals():Problem[]{
  const list:Problem[]=[]
  for(const k of variants){
    const ms=k==='B'?1:2,height=k==='C'?-3:3,width=ms/1000,f=1/width
    list.push({
      id:'SIG-1-'+k,model:'pulsewidth',p:{width,height,sides:1},
      label:[`矩形脉冲 · ${ms} ms，${height} V`,`Pulse · ${ms} ms, ${height} V`],
      title:['首个正零点量到的是半宽还是全宽？','Does the first positive null measure the full width?'],
      setup:[`脉冲以 0 为中心，宽 ${ms} ms，高 ${height} V。区间外是 0。`,
        `Centered ${height} V pulse of width ${ms} ms, zero outside. Use the continuous Fourier transform in Hz. Find DC, first null and main-lobe width.`],
      lecture:[
        [`零频处直接算带符号的面积。${height} V 乘 ${width} s，得到 ${height*width} V·s。`,`At zero frequency use signed area. ${height} V times ${width} s gives ${height*width} V·s.`,'dc','dc'],
        [`把频率调到 ${f} Hz。脉冲里刚好装下 1 周，正负面积抵消，遇到第 1 个正零点。`,`At ${f} Hz one cycle fits inside the pulse. The positive and negative areas cancel at the first positive null.`,'first','first'],
        [`左边还有一个 −${f} Hz 的零点。从左端量到右端，主瓣全宽是 ${2*f} Hz。`+(height<0?'电压翻转没有挪动这两个点。':''),
          `Its mirror lies at −${f} Hz. The full distance between them is ${2*f} Hz.`+(height<0?' Inverting the voltage leaves both nulls in place.':''),'first','value'],
      ],
    })
  }
  for(const k of variants){
    const edge=k==='C',rate=k==='B'?1200:1000
    list.push({
      id:'SIG-2-'+k,model:'aliaspair',p:{fa:edge?500:100,fb:edge?500:900,rate,peak:1,wave:edge?1:0},
      label:[edge?'奈奎斯特边界':`采样率 ${rate} Hz`,edge?'Nyquist boundary':`Sampling at ${rate} Hz`],
      title:edge?['每次都采到 0，就能说原波为 0 吗？','Do zero samples prove the signal is zero?']:['两条不同的波，每次都会采到一样的值吗？','Do these different waves agree at every sample?'],
      setup:[(edge?'500 Hz 正弦与余弦':'100 Hz、900 Hz 余弦')+`，峰值 1 V，从 0 起按 ${rate} Hz 采样。`,
        (edge?'A 500 Hz sine and cosine':'Cosines at 100 and 900 Hz')+` with 1 V peaks, zero phase, uniform samples from time zero at ${rate} Hz.`],
      lecture:edge?[
        ['连续的正弦波还在上下摆。可每次采样，它的相位正好是 π 的整数倍，所以读数全是 0。','The sine still oscillates between samples. Every sample lands at an integer multiple of π, so each is zero.','two','a'],
        ['只把正弦换成余弦，读数就变成 1、−1 交替。卡在两倍频率时，起始相位很关键。','For a cosine the samples alternate between 1 and −1. At exactly twice the frequency, phase matters.','end','match'],
      ]:k==='A'?[
        ['看 n 为 1 的竖线。两条曲线走过的路不同，读数却同为约 0.809 V。','At sample 1 the waves have taken different routes to about 0.809 V.','one','b'],
        [`每个整数 n 都有 $\\cos(2\\pi n-0.2\\pi n)=\\cos(0.2\\pi n)$。所以相同的是全部样点，波形本身仍然不同。`,
          `For every integer n, $\\cos(2\\pi n-0.2\\pi n)=\\cos(0.2\\pi n)$. The samples agree everywhere even though the waves differ.`,'end','match'],
      ]:[
        ['刚开始同为 1 V，但在 n 为 1 的竖线上，100 Hz 约为 0.866 V，900 Hz 正好是 0 V。','Both start at 1 V. At sample 1 the 100 Hz cosine is about 0.866 V and the 900 Hz cosine is exactly zero.','one','b'],
        ['采样率现在是 1200 Hz。只用这一个不同的样点，就能否定“每次都一样”。','At 1200 samples per second, this single mismatch rules out identical sequences.','end','match'],
      ],
    })
  }
  for(const k of variants){
    const cut=k==='A'?150:k==='B'?350:300
    list.push({
      id:'SIG-3-'+k,model:'tonefilter',p:{fa:100,a:2,fb:300,b:1,cut,known:0},
      label:[`低通 · 截止 ${cut} Hz`,`Low-pass · ${cut} Hz`],
      title:['哪几条谱线能留下？有多高？','Which spectral lines remain, at what amplitudes?'],
      setup:[`100 Hz 的余弦峰值 2 V，300 Hz 的峰值 1 V。低于 ${cut} Hz 全过，高于它全挡。`,
        `Zero-phase cosines at 100 Hz (2 V) and 300 Hz (1 V). In steady state the gain is 1 below ${cut} Hz and 0 above it.`],
      lecture:[
        ['先对照 100 Hz 这条线。它低于截止频率，增益为 1，输出峰值仍是 2 V。','Follow the 100 Hz line. Below cutoff the gain is 1, so the peak stays at 2 V.','start','outA'],
        ...(k==='C'?[
          ['300 Hz 正压在边界上。“低于”和“高于”都没规定相等时怎么算，先保留这个问号。','At exactly 300 Hz neither strict inequality applies. Leave its gain open.','middle','outB'],
          ['补充条件给出正负 300 Hz 的增益都是 0.5。原来 1 V 的分量只剩 0.5 V。','The gain at both ±300 Hz is now specified as 0.5. The 1 V component becomes 0.5 V.','end','outB',{known:1,edge:.5}],
        ]:k==='A'?[
          ['300 Hz 高于 150 Hz，输出里这一项变成 0。下方只剩每秒 100 周的起伏。','300 Hz lies above 150 Hz, so that term vanishes. Only the 100 Hz cosine remains.','end','outB'],
        ]:[
          ['300 Hz 也低于 350 Hz。两条都原样通过，输出和输入重合。','300 Hz is also below 350 Hz. Both pass unchanged. The output overlaps the input.','end','outB'],
        ]) as Problem['lecture'],
      ],
    })
  }
  return list
}
