const brass = 0xc18d52, iron = 0x3b4848, cream = 0xf0dfbc
const mix = (a,b,t) => a + (b - a) * t

// Narrow wall-hugging runs of insulated cable. A shallow catenary makes the
// slack visible even when the server's shadows are disabled for low graphics.
function wire(f, x1, y1, x2, y2, sag, depth = .082, width = .021) {
  const n = Math.max(4, Math.ceil(Math.abs(x2-x1)*1.5))
  const point = (i, offset) => {
    const t = i / n
    return f.p(mix(x1,x2,t),mix(y1,y2,t) - 4 * sag * t * (1 - t) + offset,depth)
  }
  for (let i = 0; i < n; i++) {
    f.quad('flat',iron,point(i,0),point(i+1,0),point(i+1,width),point(i,width))
  }
}

function lantern(f, x, y, loc) {
  f.solid(x,y + .13,.071,.148,.23,.145,iron,'metal')
  f.solid(x,y + .18,.235,.053,.053,.431,iron,'metal')
  f.solid(x,y - .026,.421,.17,.27,.163,0xf5d199,'glow')
  for (const s of [-1,1]) {
    f.solid(x,y + .134*s-.024,.421,.204,.045,.214,iron,'metal')
    f.solid(x + s*.091,y - .024,.512,.021,.235,.023,iron,'metal')
  }
  f.solid(x,y + .146,.421,.29,.051,.269,0x35666c,'metal')
  f.solid(x,y - .192,.421,.117,.043,.111,brass,'metal')
  f.face(x,y-.16,.018,1.61,1.57,0xefbc7e,'lightPool',loc.light)
}

function flowerBox(f, u, y, v, pattern) {
  const terra = pattern % 2 === 0 ? 0xbe6a49 : 0xcd8a56
  f.solid(u,y,v,.84,.17,.209,terra,'stone')
  f.solid(u,y + .073,v,.902,.057,.245,0xe4aa78,'stone')
  f.top(u,y + .104,v,.83,.18,0x554438)
  for (let k = 0; k < 7; k++) {
    const t = k / 6, x = u - .355 + t*.71
    const a = (k * 3.83 + pattern) % 6.28
    const h = y + .19 + .07 * Math.cos(a*.81)
    const d = v + .047*Math.sin(a)
    for (const side of [-1,1]) {
      const l = f.p(x-.02,y+.088,d), r = f.p(x+.02,y+.088,d)
      const tip = f.p(x+side*.118,h+.04,d+.07)
      const mid = f.p(x + side * .054,h + .035,d+.024)
      const color = k%2 ? 0x648042 : 0x43634c
      if (side > 0) f.quad('flat',color,l,r,tip,mid)
      else f.quad('flat',color,l,r,mid,tip)
    }
    if (k%2 === 0) {
      // The sill is at eye level in the Quay. Give the flower heads a
      // stem and folded petals that catch the sun at different angles.
      const red = pattern % 3 === 0 ? 0xf4b648 : 0xc92758
      const tip=x+.055*Math.cos(a)
      f.quad('flat',0x566336,f.p(x,y+.1,d),f.p(x+.009,y+.1,d),f.p(tip+.009,h+.046,d+.046),f.p(tip,h+.046,d+.046))
      const petal=(r,t,p) => f.p(tip+r*Math.cos(t),h+.045+r*Math.sin(t),d+p)
      for (let i=0;i<5;i++) {
        const t=a+i*Math.PI*.4
        f.quad('flat',i%3 ? red : 0xef6c62,petal(0,0,.054),petal(.047,t-.71,.06),
          petal(.063,t,.084),petal(.048,t+.68,.065))
      }
    }
  }
}

export function facadeDetails(loc, low) {
  function wall(f, span, h, pattern, clear) {
    const bays = Math.max(1, Math.ceil(span / 4.4))
    for (let i = 0; i < bays; i++) {
      const u = (i+.5)*span / bays - span / 2
      if (!low) f.face(u,h-.706,.01,span/bays,.79,0xffffff,'weather',loc.drip)
    }
    if (low || span < 4 || !clear(f, 0, 3.24)) return
    const l = -span*.5+.23, r = span*.5-.23
    const y = 3.32 + pattern*.034
    if (pattern !== 3) {
      wire(f,l,y,r,y+.07,.175 + pattern * .017,.086,.027)
      if (pattern % 2) wire(f,l,y-.055,r,y+.019,.227,.09,.018)
      f.solid(l,y,.063,.178,.221,.122,0x7c7b6f,'metal')
      f.solid(r,y+.07,.071,.178,.177,.137,iron,'metal')
      f.face(l,y,.13,.101,.063,brass)
      f.solid(l,y-.514,.066,.029,.971,.031,iron,'metal')
      f.solid(l,y-.984,.087,.227,.298,.16,0x97998e,'metal')
      for (let i = 0; i < 3; i++) f.face(l,y-.93-.033*i,.176,.14,.015,iron)
    }
    if (pattern % 3 === 1 && clear(f, l+.23, 2.74)) lantern(f,l + .225,2.78,loc)
  }

  function window(f,u,y,w,h,balcony) {
    const [x,,z] = f.p(u,y,0)
    const pattern = Math.floor(Math.abs(Math.sin(x*2.73 + z*4.7 + y)*5823)) % 23
    const sill = y - h / 2
    if (!low) {
      f.face(u,sill - .45,.012,w + .31,.66,0xffffff,'weather',loc.drip)
      if (pattern % 3 === 0) {
        // A half-lowered woven blind leaves the glazing visible below it.
        const height = h * (.21 + .038 * (pattern % 7))
        const top = y + h / 2
        f.face(u,top-height/2,.052,w-.069,height,0xbfae85,'timber')
        for (let i = .04; i < height; i += .067) f.face(u,top-i,.056,w-.068,.009,0x80795f)
        f.face(u,top-height,.061,w-.051,.037,iron)
      }
      if (pattern===4 || pattern===9 || pattern===20 || pattern===13) flowerBox(f,u,sill+.033,.166,pattern)
    }
    if (!balcony) return
    for (const side of [-1,1]) {
      const u1 = u+side*.778
      f.solid(u1,sill-.285,.169,.105,.221,.316,cream,'stone')
      f.solid(u1,sill-.219,.31,.148,.078,.634,cream,'stone')
    }
    if (low) return
    if (pattern % 4 === 0) {
      // A striped towel over the handrail, with a folded return on the inside.
      const tint = [0x477c91,0xd98863,0x85a7a4][pattern%3]
      f.solid(u-.31,sill+.448,.807,.52,.545,.033,tint,'plaster')
      f.solid(u-.31,sill+.719,.765,.526,.023,.112,tint,'plaster')
      for (const d of [0,.043]) f.face(u-.31,sill+.242 + d,.827,.517,.018,cream)
    } else if (pattern % 3 !== 1) {
      flowerBox(f,u+.173,sill+.329,.861,pattern)
    }
  }

  function door(f,u,n,withShade) {
    f.face(u,1.235,.122,.373,.095,brass,'metal')
    f.face(u,1.233,.125,.303,.026,iron)
    for (const y of [.46,1.91]) f.face(u-.511,y,.127,.139,.076,iron)
    f.face(u,.183,.12,1.08,.089,brass,'metal')
    if (low) return
    if (!withShade && n % 2 === 0) {
      // Fanlights and voussoirs break up the rectangular openings.
      const p = (a,r,v) => f.p(u + Math.cos(a)*r,2.64 + Math.sin(a)*r*.69,v)
      for (let i = 0; i < 9; i++) {
        const a = i*Math.PI/9, b = (i+1)*Math.PI/9
        const origin = f.p(u,2.64,.026)
        f.quad('stone', i%2 === 0 ? 0xdac6a4 : cream, p(a,.698,.066),p(a,.844,.066),p(b,.844,.066),p(b,.698,.066))
        f.quad('metal',0x3d6367,origin,p(a,.698,.03),p(b,.698,.03),p(b,.698,.03))
        f.quad('flat',brass,p(a,.091,.058),p(a,.698,.058),p(a+.039,.698,.058),p(a+.039,.091,.058))
      }
    } else if (!withShade) lantern(f,u,2.934,loc)
  }

  function gate(frame) {
    const arch = frame(0,21.5)
    for (const x of [-1.825,1.825]) {
      lantern(arch,x,5.131,loc)
      arch.solid(x,5.506,.073,.034,.416,.043,iron,'metal')
    }
    wire(arch,-4,5.73,-1.825,5.715,.101)
    wire(arch,-1.825,5.715,1.825,5.715,.158)
    wire(arch,1.825,5.715,4,5.73,.101)
    for (let i = -1; i <= 1; i++) arch.face(i*2.65,5.608,.015,2.642,.847,0xffffff,'weather',loc.drip)
    const obs = frame(-.575,-24,0,-1)
    for (let i = 0; i < 11; i++) {
      const u = (i-5)*.971
      obs.face(u,.416,.017,.969,.411,0xffffff,'graphics',loc.sandTile)
      obs.face(u,2.62,.012,.97,.65,0xffffff,'weather',loc.drip)
      obs.face(u,1.13,.013,.97,1,0xffffff,'weather',loc.erosion)
    }
    obs.solid(0,.646,.056,10.85,.084,.115,0xc69969,'stone')
    obs.solid(0,2.93,.061,10.85,.095,.147,cream,'stone')
    for (const side of [-1,1]) {
      const u = side*5.21
      obs.solid(u,1.46,.073,.343,2.92,.167,0xe4c99f,'stone')
      obs.solid(u,2.828,.094,.427,.144,.206,cream,'stone')
      obs.solid(u,.238,.094,.427,.447,.206,cream,'stone')
      lantern(obs,side*1.68,2.494,loc)
      obs.solid(side*1.68,2.76,.057,.035,.267,.044,iron,'metal')
    }
  }

  function roof(f,w,d,h,tone) {
    if (low || Math.min(w,d) < 4.25 || tone === 0) return
    const x = -w * .22, z = d*.198
    f.solid(x,h+.106,z,1.67,.212,1.214,0xb2a993,'stone')
    f.solid(x,h+.241,z,1.75,.076,1.298,0x687271,'metal')
    for (let i = -1; i <= 1; i++) f.top(x+i*.55,h+.284,z,.519,1.187,0x618695,'metal')
    for (const side of [-1,1]) f.solid(x+side*.275,h+.299,z,.031,.059,1.26,iron,'metal')
  }

  return { wall, window, door, gate, roof }
}
