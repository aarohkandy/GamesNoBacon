import * as T from 'three'

// The origin is the passenger's eye. Negative Z points through the windscreen.
// Bake cabin bounce into the vertex colours for an instrument panel that stays
// legible even when a canopy, bridge or station wall moves between us and the sun.
function casting() {
  const vertices=[],colors=[],indices=[]
  const color=new T.Color(),n=new T.Vector3(),edge=new T.Vector3()
  const key=new T.Vector3(-.4,.85,.31).normalize()
  function quad(a,b,c,d,tint,lit=false) {
    n.crossVectors(n.subVectors(b,a),edge.subVectors(d,a)).normalize()
    const shade=lit?1.58:.45+.46*Math.max(0,n.y)+.56*Math.max(0,n.dot(key))
    color.setHex(tint).multiplyScalar(shade)
    const i=vertices.length/3
    for(const p of [a,b,c,d]) {
      vertices.push(p.x,p.y,p.z)
      const glint=lit?1:.85+Math.min(.22,Math.max(0,p.y+.71)*.22)
      colors.push(color.r*glint,color.g*glint,color.b*glint)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  const beam=(ax,ay,az,bx,by,bz,width,depth,tint,lit=false)=>{
    const a=new T.Vector3(ax,ay,az),b=new T.Vector3(bx,by,bz)
    const line=b.clone().sub(a).normalize()
    const x=new T.Vector3(-line.y,line.x,0)
    if(x.lengthSq()<.0001)x.set(1,0,0)
    x.normalize()
    const z=line.clone().cross(x)
    function ring(at){
      return [[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>at.clone()
        .addScaledVector(x,.5*width*i).addScaledVector(z,.5*depth*j))
    }
    const u=ring(a),v=ring(b)
    for(let i=0;i<4;i++) {
      const j=(i+1)%4
      quad(u[i],u[j],v[j],v[i],tint,lit)
    }
    quad(u[3],u[2],u[1],u[0],tint,lit)
    quad(v[0],v[1],v[2],v[3],tint,lit)
  }
  function box(x,y,z,w,h,d,c,lit=false) {
    beam(x-w*.5,y,z,x+w*.5,y,z,h,d,c,lit)
  }
  function finish() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setIndex(indices)
    const m=new T.MeshBasicMaterial({vertexColors:true,fog:false})
    const result=new T.Mesh(g,m)
    result.name='Cabin / instrument binnacle and seals'
    return result
  }
  return {beam,box,finish}
}

export function cabinFrame(id) {
  const {beam,box,finish}=casting()
  const rail=id==='ridge',plane=id==='bay'
  const rubber=0x101316, slate=0x263240, grille=0x16202a
  const enamel=rail?0x2f5360:plane?0x5a493b:0x39485b
  const band=rail?0xcd6c2e:plane?0xbc8b48:0xd78528
  const dial=rail?0xff9d39:plane?0xffecaf:0x69ccff
  const rim=rail?0xbda584:plane?0xb2a78e:0xaebccc
  const depth=rail?-.93:plane?-.94:-.943
  const upper=rail?.692:plane?.748:.688
  const bottom=-.627
  for(const s of [-1,1]){
    const x0=(rail?1.17:plane?1.22:1.16)*s
    const x1=(rail?1.09:plane?1.03:.972)*s
    // Radiused main hoop and its side observation light.
    const posts=[
      [x0,bottom,-.961],[x0+s*.012,-.55,-.967],
      [x1+s*.042,.44,depth],[x1,.532,depth],
      [x1-s*.095,.623,depth],[x1-s*.221,upper,depth]
    ]
    for(let i=1;i<posts.length;i++){
      const [ax,ay,az]=posts[i-1],[bx,by,bz]=posts[i]
      const width=i===2?.077:.099
      beam(ax,ay,az,bx,by,bz,width,.072,rubber)
      beam(ax+s*.007,ay,az+.023,bx+s*.007,by,bz+.023,width*.6,.072,enamel)
      beam(ax-s*.036,ay,az+.022,bx-s*.036,by,bz+.022,.009,.046,rim)
      beam(ax+s*.031,ay,az+.037,bx+s*.031,by,bz+.037,.012,.032,slate)
    }
    for(let i=0;i<10;i++){
      const q=(i+.24)/10
      const x=x0+s*.012+(x1+s*.042-(x0+s*.012))*q
      box(x,-.55+q*.99,-.907+q*(depth+.967),.014,.014,.005,rim)
    }
    beam(x0,bottom,-.954,1.265*s,.03,1.23,.128,.15,slate)
    beam(x1,.595,depth,1.24*s,.851,1.23,.087,.087,slate)
    beam(1.26*s,-.472,.43,1.247*s,.802,.36,.1,.104,enamel)
    beam(x0,bottom,-.954,1.251*s,bottom,.52,.047,.073,rim)
    // Floating overhead lights are recessed behind the lip of the headliner.
    beam(.58*s,upper,-.911,.884*s,upper-.018,-.91,.042,.052,grille)
    beam(.59*s,upper-.024,-.9,.85*s,upper-.043,-.91,.008,.012,band,true)
    // Side recesses, hinged switch guards, vent blades and a window latch.
    box(s*.858,bottom-.075,-.9,.551,.271,.189,slate)
    box(s*.862,bottom-.052,-.797,.54,.207,.052,grille)
    box(s*.874,bottom+.049,-.803,.544,.019,.093,enamel)
    for(let j=0;j<12;j++)box(s*(.718+.024*j),bottom-.061,-.764,.009,.123,.028,rubber)
    for(let j=0;j<6;j++){
      const x=s*(.699+j*.057)
      box(x,bottom+.061,-.808,.039,.018,.064,rubber)
      box(x,bottom+.075,-.801,.026,.016,.024,j===1?dial:j===5?band:slate,j===1)
    }
    box(x0,bottom+.207,-.875,.146,.093,.151,slate)
    box(x0-s*.028,bottom+.213,-.795,.077,.047,.046,rubber)
    box(x0-s*.028,bottom+.221,-.767,.087,.017,.031,rim)
    if(rail){
      // Parked wiper cams and linked arms.
      const a=s*.926
      box(a,-.605,-.932,.071,.065,.041,grille)
      beam(a,-.586,-.963,a-s*.271,-.555,-.963,.014,.017,rubber)
      beam(a-s*.638,-.58,-.967,a+s*.105,-.508,-.967,.011,.014,rubber)
      beam(a-s*.278,-.546,-.962,a-s*.065,-.572,-.962,.009,.011,slate)
    }
    if(!rail&&!plane) {
      beam(.81*s,-.642,-.949,1.15*s,-.391,-.945,.086,.064,enamel)
      beam(.84*s,-.58,-.911,1.03*s,-.441,-.903,.015,.014,dial,true)
    }
  }
  box(0,upper+.061,depth,2.18,.184,.124,slate)
  box(0,upper-.029,depth+.027,1.974,.022,.075,rubber)
  box(0,upper+.014,depth+.044,1.912,.018,.06,enamel)
  box(0,bottom-.218,-.885,2.365,.492,.23,grille)
  box(0,bottom-.026,-.913,2.371,.063,.139,slate)
  box(0,bottom+.003,-.94,2.306,.022,.074,enamel)
  box(0,bottom+.012,-.961,2.242,.017,.037,rubber)
  box(0,bottom-.026,-.886,1.556,.014,.033,rim)
  // A shallow central glare shield shades a recessed instrument strip.
  const pitch=bottom+.111
  box(0,pitch-.127,-.938,1.028,.22,.114,slate)
  box(0,pitch-.048,-.943,1.116,.084,.124,rubber)
  box(0,pitch,-.943,1.09,.017,.147,enamel)
  box(0,pitch+.014,-.94,1.04,.008,.076,slate)
  for(const s of [-1,1]) {
    beam(.488*s,pitch+.004,-.924,.592*s,bottom-.023,-.832,.061,.102,slate)
    box(.48*s,pitch-.042,-.873,.018,.068,.019,band)
  }
  return {frame:finish(),panelY:pitch-.052}
}
