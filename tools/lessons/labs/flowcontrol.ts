import type { Example } from './cases.js'

export const examples:Record<string,Example>={
  flightcap:{
    setup:['接收窗口是 4 段，拥塞窗口是 8 段，有 3 段已发出但没收到确认。每段一样长。','The receive window is 4 segments, the congestion window 8. Three full segments are outstanding.'],
    ask:['只考虑这两个窗口，此刻还能再发几个整段？','How many more full segments can the sender put in flight?'],
    lecture:[
      ['两个上限都要遵守。接收窗口更小，只能有 4 段同时在途。3 段已经占了位置，还能再发 1 段。','Both limits apply. The receive window caps the flight at four. Three positions are occupied, leaving one.','end','full'],
      ['接收窗口放宽到 10 段，现在拥塞窗口的 8 段先卡住。扣掉 3 段，还能再发 5 段。','Open the receive window to 10. The congestion window now caps flight at 8. Subtract 3 to leave 5.','end','limit',{rwnd:10}],
      ['让在途数据都被确认，再看接收方通告零窗口。普通新数据要等，但只凭这一点不能说网络拥塞。','Clear the flight and let the receiver advertise zero. Ordinary new data has to wait. That alone says nothing about network congestion.','end','full',{flight:0,rwnd:0}],
    ],
  },
}
