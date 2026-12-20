const tire=0x15181a, rubber=0x0f151b, slate=0x344047, aluminum=0x93a0a6, chrome=0xc7d1d2
const tau=2*Math.PI

// The tire is compressed against the road. Recessed spokes, two sidewall
// ribs and the separate rim catch different strengths of the street lamps.
export function wheel(f,mx,low){
  const y=.403,steps=low?16:32
  const point=(r,i,z)=>f.p(mx+r*Math.cos(i/steps*tau),Math.max(.005,y+r*Math.sin(i/steps*tau)),z)
  function ring(r,s,a,b,tint,material='steel',begin=0,end=steps){
    for(let j=begin;j<end;j++)f.quad(material,tint,point(r,j,a),point(s,j,b),point(s,j+1,b),point(r,j+1,a))
  }
  // A black wheel well behind the tire. Stop the arch below its axle so
  // the bottom of the rubber is visible from a crouch.
  ring(.004,.463,.006,.006,0x060c10,'steel',-1,steps/2+1)
  ring(.434,.464,.059,.075,slate,'trim',-1,steps/2+1)
  ring(.464,.481,.075,.063,rubber,'trim',-1,steps/2+1)
  ring(.481,.504,.063,.002,0x36424b,'trim',-1,steps/2+1)
  ring(.417,.417,.037,-.214,tire)
  ring(.376,.417,.094,.037,tire)
  ring(.322,.376,.103,.094,0x282b2b)
  ring(.283,.322,.088,.103,tire)
  ring(.252,.283,.079,.088,rubber)
  if(!low){
    ring(.377,.387,.099,.092,rubber)
    ring(.296,.306,.099,.103,0x393a3e)
    for(let k=0;k<steps;k++){
      const i=k+.25,j=k+.374
      f.quad('steel',0x2e3739,point(.371,i,.105),point(.406,i+.051,.068),point(.406,j+.051,.068),point(.371,j,.105))
    }
  }
  ring(.241,.258,.112,.092,chrome,'trim')
  ring(.228,.241,.112,.112,aluminum,'trim')
  ring(.206,.228,.039,.112,slate,'trim')
  ring(.004,.206,.042,.039,tire)
  ring(.046,.113,.112,.09,aluminum,'trim')
  ring(.112,.123,.09,.055,slate,'trim')
  ring(.002,.046,.119,.112,slate,'trim')
  for(let i=0;i<5;i++){
    const a=i*tau/5+.14
    const x=r=>mx+r*Math.cos(a),t=r=>y+r*Math.sin(a)
    for(const s of [-1,1]){
      f.beam(x(.101),t(.101),mx+.225*Math.cos(a+s*.234),y+.225*Math.sin(a+s*.234),.081,.032,.054,aluminum,'trim')
      if(!low)f.beam(x(.118),t(.118),mx+.223*Math.cos(a+s*.235),y+.223*Math.sin(a+s*.235),.106,.012,.008,chrome,'trim')
    }
    const b=a+Math.PI/5
    const bx=mx+.075*Math.cos(b),by=y+.075*Math.sin(b)
    f.box(bx,by,.106,.032,.029,.021,rubber,'trim')
    f.box(bx,by,.119,.019,.02,.011,chrome,'trim')
  }
}

export function badge(f,u,v,z,r,color,material='trim',n=12) {
  const pt=(a,d,vz)=>f.p(u+d*Math.cos(a*tau/n),v+d*Math.sin(a*tau/n),vz)
  for(let k=0;k<n;k++){
    f.quad(material,color,pt(k,r,z-.016),pt(k+1,r,z-.016),pt(k+1,r,z),pt(k,r,z))
    const center=f.p(u,v,z)
    f.quad(material,color,pt(k,r,z),pt(k+1,r,z),center,center)
  }
}
