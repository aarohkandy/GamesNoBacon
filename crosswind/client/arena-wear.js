// Four small opacity masks share a single unused cell of the sign atlas.
// These are rendered by the existing transparent weathering batch. They also
// retain grounding when dynamic sun shadows are disabled on slower devices.
export function wearMasks(g,loc,tile) {
  let seed=748210
  const rnd=() => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const w=236,h=108
  function mask(x,y,draw) {
    g.save()
    g.translate(x,y)
    g.beginPath()
    g.rect(0,0,w,h)
    g.clip()
    draw()
    g.restore()
  }
  function fade(x,y,x1,y1,strength) {
    const shadow=g.createLinearGradient(x,y,x1,y1)
    for (const [t,d] of [[0,1],[.08,.78],[.28,.39],[.61,.115],[1,0]]) {
      shadow.addColorStop(t,'rgba(34,30,26,'+strength*d+')')
    }
    g.fillStyle=shadow
    g.fillRect(0,0,w,h)
  }
  tile('wearMask',() => {
    mask(4,4,() => {
      fade(0,0,0,h,.62)
      // Fine silty deposits accumulate against the line of shelter.
      for (let i=0;i<640;i++) {
        g.fillStyle=i%4?'rgba(57,41,30,.14)':'rgba(188,152,109,.16)'
        g.fillRect(rnd()*w,rnd()**2.7*h*.91,1+rnd()*1.9,.6+rnd()*1.9)
      }
      const feather=g.createLinearGradient(0,0,w,0)
      feather.addColorStop(0,'transparent')
      feather.addColorStop(.082,'white')
      feather.addColorStop(.918,'white')
      feather.addColorStop(1,'transparent')
      g.globalCompositeOperation='destination-in'
      g.fillStyle=feather
      g.fillRect(0,0,w,h)
    })
    mask(256,4,() => {
      fade(0,0,0,h*.36,.65)
      fade(0,h,0,h*.79,.45)
      fade(0,0,w*.21,0,.6)
      fade(w,0,w*.80,0,.59)
    })
    mask(4,128,() => {
      // Salt begins at the chipped paint line. Longer streaks sit beneath a
      // brighter exposed edge, with sparse scratches across the intact panel.
      for (let i=0;i<560;i++) {
        const side=rnd()<.5
        const x=side?rnd()**4*w*.31:w-rnd()**4*w*.31
        const y=rnd()*h
        g.fillStyle=i%3?'rgba(47,36,30,.36)':'rgba(210,193,154,.54)'
        g.fillRect(x,y,.35+rnd()*1.65,rnd()*2.6+.4)
      }
      for (let j=0;j<100;j++) {
        const x=rnd()*w, y=rnd()<.5?rnd()**2*8:h-rnd()**2*9
        g.fillStyle=j%3?'rgba(68,40,20,.47)':'rgba(234,212,161,.62)'
        g.fillRect(x,y,.55+rnd()*8.5,rnd()*1.72+.5)
        if (j%4===0) g.fillRect(x,y,.84,3+rnd()*16)
      }
      for (let j=0;j<12;j++) {
        const x=rnd()*w, y=rnd()*h
        g.strokeStyle=j%2?'rgba(238,222,186,.39)':'rgba(43,36,29,.4)'
        g.lineWidth=.35+rnd()*.63
        g.beginPath()
        g.moveTo(x,y)
        g.lineTo(x+2+rnd()*16,y-3+rnd()*6)
        g.stroke()
      }
    })
    mask(256,128,() => {
      // Uneven traces left by foot traffic, rust bleed and receding wash.
      for (let i=0;i<85;i++) {
        const t=rnd()*Math.PI*2, r=rnd()*.64
        const x=w*(.5+.5*r*Math.cos(t)), y=h*(.5+.5*r*Math.sin(t))
        g.fillStyle=i%4?'rgba(76,59,41,.041)':'rgba(139,107,65,.058)'
        g.beginPath()
        g.ellipse(x,y,5+rnd()*28,3+rnd()*13,.3*(rnd()-.5),0,Math.PI*2)
        g.fill()
      }
      for (let i=0;i<250;i++) {
        g.fillStyle=i%3?'rgba(76,61,49,.16)':'rgba(211,191,160,.23)'
        g.fillRect(w*(.09+.82*rnd()),h*(.08+.84*rnd()),.55+rnd()*2,.46+rnd()*1.45)
      }
    })
  })
  const [left,,,,,top]=loc.wearMask
  /** @type {[string,number,number][]} */
  const cells=[['contact',4,4],['recess',256,4],['chipped',4,128],['wash',256,128]]
  for (const [key,x,y] of cells) {
    // Sample just inside the painted area to guard its edges at lower mips.
    const l=left+(x+.8)/2048, r=l+(w-1.6)/2048
    const t=top-(y+.8)/2048, b=t-(h-1.6)/2048
    loc[key]=[l,b,r,b,r,t,l,t]
  }
}

export function contact(f,loc,u,span,front,reach) {
  // Atlas v increases towards the inner edge of a horizontal face. Keep
  // the strongest part of the shadow close to the bearing surface.
  f.top(u,.021,front+reach*.5,span+Math.min(.39,span*.14),reach,0xffffff,'weather',loc.contact)
}

export function wallWear(f,loc,w,kind,low) {
  const depth=kind==='cargo' ? .035 : kind==='house' ? .027 : .017
  const reach=kind==='house' ? .62 : kind==='cargo' ? .46 : .41
  contact(f,loc,0,w,depth,reach)
  if (kind==='cargo') return
  // Reverse the vertical mask so the darker strip hugs the bottom course.
  const [l,b,r,,,,,t]=loc.contact
  f.face(0,.167,depth+.007,w,.322,0xfff6db,'weather',[l,t,r,t,r,b,l,b])
  if (low || w<2.9) return
  const [x,,z]=f.p(0,0,0)
  const shift=Math.sin(x*1.37+z*.68)
  const mark=shift*w*.27
  f.top(mark,.022,.29,Math.min(3.15,w*.63),.93,0xeddfc2,'weather',loc.wash)
}
