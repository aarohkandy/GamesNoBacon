import * as THREE from 'three'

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
  f.top(u,.037,front+reach*.5,span+Math.min(.39,span*.14),reach,0xffffff,'weather',loc.contact)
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
  f.top(mark,.038,.29,Math.min(3.15,w*.63),.93,0xeddfc2,'weather',loc.wash)
}

// Dirt, moss, soot, wet and painted lettering for the walls and the quay, on an atlas of their own.
export function grimeAtlas() {
  const el = document.createElement('canvas')
  el.width = el.height = 1024
  const g = el.getContext('2d')
  const loc = {}
  let seed = 90211
  const rnd = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  function tile(key, x, y, w, h, draw) {
    g.save()
    g.translate(x, y)
    g.beginPath()
    g.rect(2, 2, w - 4, h - 4)
    g.clip()
    draw(w, h)
    g.restore()
    const l = (x + 3) / 1024, r = (x + w - 3) / 1024, t = 1 - (y + 3) / 1024, b = 1 - (y + h - 3) / 1024
    loc[key] = [l, b, r, b, r, t, l, t]
  }
  const dot = (color, x, y, rx, ry = rx, turn = 0) => {
    g.fillStyle = color
    g.beginPath()
    g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2)
    g.fill()
  }
  const rgba = (r, gr, b, a) => 'rgba(' + r + ',' + gr + ',' + b + ',' + a.toFixed(3) + ')'
  // Ragged left and right ends, so neighbouring strips do not show their seam.
  const feather = (w, h) => {
    const fade = g.createLinearGradient(0, 0, w, 0)
    for (const [t, a] of [[0, 0], [.07, 1], [.93, 1], [1, 0]]) fade.addColorStop(t, rgba(0, 0, 0, a))
    g.globalCompositeOperation = 'destination-in'
    g.fillStyle = fade
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'source-over'
  }
  tile('splash', 0, 0, 512, 256, (w, h) => {
    const base = g.createLinearGradient(0, h, 0, 0)
    for (const [t, a] of [[0, .8], [.14, .55], [.35, .2], [.7, .03], [1, 0]]) base.addColorStop(t, rgba(30, 26, 20, a))
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) {
      const y = h - Math.pow(rnd(), 2.6) * h
      dot(i % 6 ? rgba(32, 27, 19, .5) : rgba(128, 112, 84, .35), rnd() * w, y, .7 + rnd() * 2.6, .7 + rnd() * 1.8)
    }
    feather(w, h)
  })
  tile('moss', 512, 0, 512, 256, (w, h) => {
    for (let clump = 0; clump < 46; clump++) {
      const cx = 30 + rnd() * (w - 60), cy = h - Math.pow(rnd(), 2) * h * .62, size = 8 + rnd() * 30
      for (let i = 0; i < size * 7; i++) {
        const a = rnd() * 6.283, r = Math.pow(rnd(), .7) * size
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * .55
        dot(rgba(34 + rnd() * 34, 48 + rnd() * 40, 18 + rnd() * 14, .35 + rnd() * .45), x, y, .8 + rnd() * 2)
      }
    }
    feather(w, h)
  })
  tile('soot', 0, 256, 256, 256, (w, h) => {
    const top = g.createLinearGradient(0, 0, 0, h)
    for (const [t, a] of [[0, .7], [.25, .42], [.65, .1], [1, 0]]) top.addColorStop(t, rgba(12, 12, 14, a))
    g.fillStyle = top
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, len = 20 + Math.pow(rnd(), 2) * 200
      g.fillStyle = rgba(10, 10, 12, .05 + rnd() * .12)
      g.fillRect(x, 0, 1 + rnd() * 6, len)
    }
    feather(w, h)
  })
  tile('streak', 256, 256, 256, 256, (w, h) => {
    for (let i = 0; i < 120; i++) {
      const x = w * (.5 + (rnd() - .5) * (rnd() + .2) * .75), len = 30 + Math.pow(rnd(), 2) * (h - 40)
      const rusty = i % 4 === 0
      for (let y = 0; y < len; y += 5) {
        const fade = 1 - y / len
        g.fillStyle = rusty ? rgba(96, 52, 24, .2 * fade) : rgba(24, 22, 18, .14 * fade)
        g.fillRect(x + Math.sin(y * .05 + i) * 1.6, y, (1 + (i % 5)) * (1 - y / h * .5), 5)
      }
    }
  })
  tile('damp', 512, 256, 256, 256, (w, h) => {
    for (let i = 0; i < 620; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (.34 + .12 * Math.sin(a * 3) + .05 * Math.sin(a * 7)) * w
      dot(rgba(22, 24, 20, .045), w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 5 + rnd() * 17)
    }
    for (let i = 0; i < 150; i++) {
      const a = rnd() * 6.283, r = (.3 + rnd() * .15) * w
      dot(rgba(196, 188, 164, .16), w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1 + rnd() * 3)
    }
  })
  // Standing water: a dark, soft-edged sheet with a paler meniscus here and there.
  tile('puddle', 768, 256, 256, 256, (w, h) => {
    for (let i = 0; i < 130; i++) {
      const a = rnd() * 6.283, r = Math.pow(rnd(), .6) * (.3 + .1 * Math.sin(a * 2 + 1) + .05 * Math.sin(a * 5)) * w
      dot(rgba(20, 24, 26, .2), w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 8 + rnd() * 26, 7 + rnd() * 22)
    }
  })
  const lettering = (key, x, y, w, h, words, size, ground) => tile(key, x, y, w, h, () => {
    if (ground) {
      g.fillStyle = ground
      g.fillRect(8, 8, w - 16, h - 16)
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = 'bold ' + size + 'px "Times New Roman", Georgia, serif'
    // Painted letter by letter, none quite upright or the same weight.
    words.forEach((word, row) => {
      const total = g.measureText(word).width, scale = Math.min(1, (w - 40) / total)
      let at = w / 2 - total * scale / 2
      for (const letter of word) {
        const step = g.measureText(letter).width * scale
        g.save()
        g.translate(at + step / 2, h * (row + 1) / (words.length + 1) + (rnd() - .5) * 4)
        g.rotate((rnd() - .5) * .035)
        g.scale(scale, 1)
        g.fillStyle = rgba(214 + rnd() * 18, 204 + rnd() * 16, 178, .78 + rnd() * .2)
        g.fillText(letter, 0, 0)
        g.restore()
        at += step
      }
    })
    // Flaked away where the weather gets at it, along the courses of the brick.
    g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < w * h / 150; i++) dot(rgba(0, 0, 0, .35 + rnd() * .65), rnd() * w, rnd() * h, .6 + Math.pow(rnd(), 3) * 9, .6 + rnd() * 3)
    for (let row = 6; row < h; row += 13) {
      g.fillStyle = rgba(0, 0, 0, .45)
      g.fillRect(0, row, w, 1.6)
    }
    g.globalCompositeOperation = 'source-over'
  })
  lettering('bonded', 0, 512, 1024, 192, ['H.M.  BONDED  WAREHOUSE  No. 3'], 82, 'rgba(34,32,28,.5)')
  lettering('dock', 0, 704, 1024, 160, ['SOLIS  HARBOUR  BOARD'], 92, null)
  tile('straw', 0, 864, 256, 160, (w, h) => {
    for (let i = 0; i < 520; i++) {
      const x = w / 2 + (rnd() - .5) * rnd() * w * 1.3, y = h / 2 + (rnd() - .5) * rnd() * h * 1.5, a = rnd() * 3.142, len = 5 + rnd() * 17
      g.strokeStyle = rgba(150 + rnd() * 60, 124 + rnd() * 50, 66 + rnd() * 30, .5 + rnd() * .5)
      g.lineWidth = .7 + rnd() * 1.2
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len * .6)
      g.stroke()
    }
  })
  tile('dung', 256, 864, 256, 160, (w, h) => {
    for (let i = 0; i < 46; i++) {
      const x = w / 2 + (rnd() - .5) * rnd() * w, y = h / 2 + (rnd() - .5) * rnd() * h
      dot(rgba(48 + rnd() * 30, 36 + rnd() * 22, 16, .9), x, y, 4 + rnd() * 11, 3 + rnd() * 8, rnd() * 3)
    }
    for (let i = 0; i < 90; i++) {
      g.fillStyle = rgba(128, 104, 56, .55)
      g.fillRect(w / 2 + (rnd() - .5) * w * .8, h / 2 + (rnd() - .5) * h * .8, 2 + rnd() * 8, 1.2)
    }
  })
  tile('paper', 512, 864, 256, 160, (w, h) => {
    for (let i = 0; i < 7; i++) {
      g.save()
      g.translate(30 + rnd() * (w - 60), 30 + rnd() * (h - 60))
      g.rotate(rnd() * 6.283)
      g.fillStyle = rgba(168 + rnd() * 30, 158 + rnd() * 28, 132, .95)
      const s = 8 + rnd() * 16
      g.beginPath()
      g.moveTo(-s, -s * .6)
      g.lineTo(s * .8, -s * .7)
      g.lineTo(s, s * .4)
      g.lineTo(-s * .7, s * .66)
      g.fill()
      g.fillStyle = rgba(40, 34, 28, .5)
      for (let line = -s * .4; line < s * .4; line += 3.4) g.fillRect(-s * .6, line, s * (.7 + rnd() * .6), 1)
      g.restore()
    }
  })
  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, loc }
}
