import { variants, type Problem } from './problem.js'
import type { Step } from '../../../../src/model/lecture/types.js'

// 光路只画单镜与实物。第二片的带符号物距和圆孔的面积交给原有表格及数值校验。
function pair(d:number,zh:boolean):Step[]{
  const u=d-15,parallel=u===10,virtual=u<0
  const v=parallel?'∞':virtual?'10/3':'20',x=parallel?'∞':virtual?'40/3':'55'
  const m=parallel?'—':virtual?'−1/3':'0.5'
  return [
    {say:zh?`以第一片为 0，向右为正，长度都用 cm。第二片在 ${d}，减去 15，得到第二片的物距 ${u} cm。`:
      `Take lens 1 as zero and right as positive, in cm. Subtract 15 from the spacing ${d}. The object distance for lens 2 is ${u} cm.`,
      do:{type:'table',id:'handoff',label:'x₁=0, x₂=d  (cm)',rows:[
        ['d','v₁','u₂','f₂','v₂','x','m₁','M'],
        [String(d),'15',String(u),'10','…','…','−0.5','…'],
      ]}},
    {say:zh?virtual?'负号有原因。光在到达预定的会聚点前，就被第二片折射了。这个点对第二片是虚物。':
      parallel?'中间像落在第二片的前焦面上。同一点发出的光经第二片后平行射出。':
      '中间像在第二片左边 20 cm，正好是它的 2 倍焦距。':
      virtual?'Lens 2 intercepts the converging rays before they meet. Their intended meeting point is a virtual object for it.':
      parallel?'The intermediate image lies in the front focal plane of lens 2. Rays from one point emerge parallel.':
      'The intermediate image lies 20 cm to the left of lens 2, twice its focal length.',
      do:{type:'light',target:'handoff',row:1,col:3}},
    {say:zh?parallel?'右侧没有有限像面。移动光屏也找不到清晰像，最后的横向放大率在这里没有定义。':
      virtual?'第二片的像距是 10/3 cm。再加上镜间距 10 cm，终像在第一片右边约 13.33 cm，可以用屏接到。':
      '像在第二片右边 20 cm。从第一片量起就是 35 加 20，终像在 55 cm 处，可以用屏接到。':
      parallel?'There is no finite screen position for a sharp image and no finite transverse magnification.':
      virtual?'The second image distance is 10/3 cm. Add 10 cm to locate a real image about 13.33 cm from lens 1.':
      'The image is 20 cm beyond lens 2. Add the 35 cm separation for a real image at 55 cm from lens 1.',
      do:{type:'fill',target:'handoff',row:1,col:5,values:[v,x,'−0.5',m]}},
    {say:zh?parallel?'第一片确实能在两镜之间成像。问题问的是经过第二片以后，屏还能不能接到像。':
      virtual?'第二片的放大率为正 2/3，乘上第一片的 −0.5。终像倒立，高度为原来的 1/3。':
      '第二片再倒转一次，放大率为 −1。乘上第一片的 −0.5，终像正立，高度为原来的一半。':
      parallel?'The first image exists between the lenses. The screen is on the far side of the second lens.':
      virtual?'Multiply positive 2/3 by −0.5. The final image is inverted and one third as tall.':
      'A second inversion contributes −1. Multiply by −0.5 for an upright image half as tall.',
      do:{type:'light',target:'handoff',row:1,col:parallel?5:8}},
  ]
}

export function optics():Problem[]{
  const list:Problem[]=[]
  for(const k of variants){
    const distance=k==='A'?30:k==='B'?10:5
    list.push({
      id:'OPT-1-'+k,model:'lens',p:{distance,focal:10},
      label:[`单镜 · 物距 ${distance} cm`,`One lens · object at ${distance} cm`],
      title:['光屏能接到清晰像吗？像有多大，朝哪边？','Can a screen catch the image? Which way up, and how large?'],
      setup:[`薄凸透镜焦距 10 cm，物体在左 ${distance} cm。光从左向右，取近轴。`,`Paraxial rays travel right. A thin converging lens has focal length 10 cm. The object is ${distance} cm to the left.`],
      lecture:distance<10?[
        ['两条出射实线向右越走越远。只有向左反向延长的虚线在镜前 10 cm 相交。','The solid rays diverge to the right. Their backward extensions meet 10 cm in front of the lens.',undefined,'image'],
        ['像距为 −10 cm，放大率是 2。看到的是正立、两倍高的虚像，右边的屏接不到。','Image distance is −10 cm. The virtual image is upright and twice as tall, beyond reach of a screen.',undefined,'magnification'],
      ]:distance===10?[
        ['物体正好放在前焦面上。跟着同一点发出的两条光线走，过镜后它们平行。','The object is at the front focus. Rays from the same point emerge parallel.',undefined,'image'],
        ['屏移得再远，两条线也不会在有限距离相交。这里没有有限的像距和放大率。','No finite screen position brings those rays together. There is no finite image distance or magnification.',undefined,'magnification'],
      ]:[
        ['顺着两条实线，它们在镜后 15 cm 相交。光真的走到这里，屏放在这里能接到实像。','The rays cross 15 cm behind the lens. A screen there intercepts the real image.',undefined,'image'],
        ['交点落到主轴下方。像距 15 除以物距 30，再带负号，放大率为 −0.5，倒立且只有一半高。','The tip is below the axis. The signed ratio is −15 over 30, or −0.5. The image is inverted and half as tall.',undefined,'magnification'],
      ],
    })
  }
  for(const k of variants){
    const d=k==='A'?35:k==='B'?25:10
    list.push({
      id:'OPT-2-'+k,model:'lens',p:{distance:30,focal:10},
      label:[`双镜 · 相距 ${d} cm`,`Two lenses · ${d} cm apart`],
      title:[d===10?'光还没会聚就碰到第二片，物距该取什么符号？':d===25?'第一片已经成像，第二片右边能接到吗？':'怎样把第一片的像交给第二片？',
        'Where is the final image? How big and which way up?'],
      setup:[`同轴薄凸透镜各为 10 cm 焦距，相距 ${d} cm。物在第一片左 30 cm。下图只看第一片。`,
        `Two coaxial thin lenses, both 10 cm focal length, ${d} cm apart. Object 30 cm left of lens 1. Diagram shows lens 1 alone.`],
      lecture:[['先单独看第一片。没有第二片时，光会在第一片右边 15 cm 处会聚，放大率为 −0.5。',
        'Isolate lens 1. Without lens 2 the rays would converge 15 cm to its right with magnification −0.5.',undefined,'image']],
      finish:zh=>pair(d,zh),
    })
  }
  for(const k of variants){
    const D=k==='B'?4:8,focal=k==='C'?15:10,v=focal===10?15:30
    const ratio=D*D/64,area=D*D/4+'π'
    list.push({
      id:'OPT-3-'+k,model:'lens',p:{distance:30,focal},
      label:[k==='B'?'只缩孔径':k==='C'?'只换焦距':'圆孔面积与像面',k==='B'?'Halve the aperture':k==='C'?'Change focal length':'Aperture and focus'],
      title:['像面位置和总通光量分别由什么决定？','What happens to the image plane and total flux?'],
      setup:[`物距 30 cm。原焦距 10 cm、孔径 8 mm。现在焦距 ${focal} cm、孔径 ${D} mm。只看近轴光。`,
        `Object 30 cm away. Original focal length 10 cm, aperture 8 mm. Now ${focal} cm and ${D} mm. Uniform illumination, same irradiance and transmission. Ignore diffraction and clipping.`],
      lecture:[[`先看单镜成像。用物距 30 cm 和焦距 ${focal} cm，像面在镜右 ${v} cm。`+(k==='C'?'原来是 15 cm。':'孔径不进入这个像距公式。'),
        `For an object at 30 cm and focal length ${focal} cm, the image lies ${v} cm to the right. `+(k==='C'?'It was 15 cm before.':'The diameter does not enter this formula.'),undefined,'image']],
      finish:zh=>[
        {say:zh?`再看贴镜圆孔，直径 ${D} mm，半径 ${D/2} mm。面积是 ${area} mm²。`:
          `The stop diameter is ${D} mm. Its radius is ${D/2} mm, so the area is ${area} mm².`,
          do:{type:'table',id:'stop',label:zh?'圆孔':'Circular aperture',rows:[
            ['D₀ mm','D mm','A mm²','A/A₀','v cm'],['8',String(D),area,String(ratio),String(v)],
          ]}},
        {say:zh?'均匀照满、入口照度和透过率不变，没有别的遮挡。'+(D===4?'孔径减半，总通光量只剩 1/4。':'孔径没变，总通光量不变。')+'这里比较的是总量。':
          'With equal uniform illumination and unchanged transmission, '+(D===4?'halving the diameter leaves one quarter of the flux.':'flux is unchanged.')+' This compares total flux rather than image-plane irradiance.',
          do:{type:'light',target:'stop',row:1,col:4}},
      ],
    })
  }
  return list
}
