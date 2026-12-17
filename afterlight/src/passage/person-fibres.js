import * as T from 'three'

export function seeded(n) {
  return () => {
    n = Math.imul(n, 1664525) + 1013904223 | 0
    return (n >>> 0) / 4294967296
  }
}

const {sin,cos,max,min,PI} = Math
const {smoothstep,lerp} = T.MathUtils

// Each strip contains individual root-to-tip fibres. Varying the start,
// finish and curvature leaves soft broken edges even on a close reverse shot.
// Densest at the roots, then finer groups, loose ends and tight silver curls.
function filaments() {
  const rnd=seeded(71614)
  const w=128, h=256, pixels=new Uint8Array(w*4*h*4)
  for(let band=0;band<4;band++){
    const threads=[151,85,24,98][band]
    for(let i=0;i<threads;i++){
      const u=.12+.76*rnd(), group=Math.floor(u*6)
      const start=rnd()*.089, end=.748+.251*rnd()
      const bend=5.3+3.4*rnd(), drift=rnd()*.138-.069
      const phase=rnd()*2*PI, width=.71+rnd()*(band===2?.6:1.25)
      const tone=.192+.63*rnd()**1.7+.16*cos(13*u+3)
      for(let y=Math.ceil(start*h);y<end*h;y++){
        const v=y/h
        const loose=sin(v*PI)
        const wave=.037*sin(bend*v+phase)+drift*v
        const ridge=.024*cos(v*9.8+group*1.1)
        const spread=.86+.19*loose-.14*smoothstep(v,.52,1)
        const center=.5+(u-.5)*spread+(wave+ridge)*loose
          +.054*sin(v*(band===3?20.1:11.3)+group*.26)
        const x=center*w
        const opacity=smoothstep(v,start,start+.039)*(1-smoothstep(v,end-.157,end))
        const sheen=max(0,sin(v*13+phase*.45+2.3*u))**6
        const value=min(1,max(.065,tone*(.72+.22*sin(v*9.7+u*5.6)+.35*sheen)+.055*rnd()))
        for(let j=max(3,Math.floor(x-width));j<=min(w-4,Math.ceil(x+width));j++){
          const cover=max(0,1-Math.abs(x-j)/width)*opacity
          if(!cover)continue
          const k=4*(y*w*4+band*w+j)
          const t=lerp(pixels[k]/255,value,Math.sqrt(cover))*255
          pixels[k]=pixels[k+1]=pixels[k+2]=t
          pixels[k+3]+=Math.floor((255-pixels[k+3])*cover)
        }
      }
    }
  }
  return pixels
}

let atlas

// A groom is rigid in head space, so a single draw follows the skull bone.
// Guide curves have varying cross sections. The ribbon follows each curve
// using the scalp normal, keeping the wet highlights continuous at bends.
export function groom(head,look,low) {
  const p=[], n=[], c=[], uv=[], indices=[]
  const rng=seeded(look.older?739:look.fitter?115:look.skipper?407:281)
  const color=new T.Color(look.hair), light=new T.Color(look.shine)
  const tangent=new T.Vector3(), radial=new T.Vector3(), side=new T.Vector3()
  const normal=new T.Vector3(), previous=new T.Vector3(), temp=new T.Vector3()

  function lock(path,band=0,steps=low?7:12,strength=1,twist=0) {
    const curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>new T.Vector3(x,y,z)),false,'catmullrom',.5)
    const tint=color.clone().lerp(light,.08+.52*rng()**2)
    const warmth=(1.19+.68*rng())*strength
    const phase=rng()*2*PI
    const flip=rng()<.5
    const start=p.length/3
    const line=curve.getPoints(steps)
    for(let i=0;i<=steps;i++){
      const center=line[i], t=i/steps
      const h=t*(path.length-1), j=min(path.length-2,Math.floor(h))
      const radius=lerp(path[j][3],path[j+1][3],h-j)
      tangent.subVectors(line[min(steps,i+1)],line[max(0,i-1)]).normalize()
      radial.set(center.x*1.25,max(-.028,center.y-1.605),center.z-.004).normalize()
      side.crossVectors(tangent,radial)
      if(side.lengthSq()<.0001)side.set(1,0,0)
      side.normalize()
      if(twist)side.applyAxisAngle(tangent,twist*sin(phase+5*t))
      if(i&&previous.dot(side)<0)side.negate()
      previous.copy(side)
      normal.crossVectors(side,tangent).normalize()
      if(normal.dot(radial)<0)normal.negate()
      normal.lerp(radial,.53).normalize()
      const shade=warmth*(.71+.28*sin(t*PI)+.14*cos(phase+t*8.1))
      for(const k of [-1,1]){
        temp.copy(center).addScaledVector(side,k*radius)
        // A damp strand follows the round of the head even where its
        // ribbon turns over at a part. Cap the lift with a soft falloff.
        if(temp.y>1.61) {
          const lift=look.older?1.124:1.081
          const distance=Math.hypot(temp.x/.091,(temp.y-1.604)/.111,(temp.z-.006)/.111)
          if(distance>lift) {
            const q=1-(1-lift/distance)*smoothstep(temp.y,1.61,1.669)*.88
            temp.set(temp.x*q,1.604+(temp.y-1.604)*q,.006+(temp.z-.006)*q)
          }
        }
        p.push(temp.x,temp.y-1.495,temp.z-.018)
        temp.copy(normal).addScaledVector(side,k*.235).normalize()
        n.push(temp.x,temp.y,temp.z)
        c.push(tint.r*shade,tint.g*shade,tint.b*shade)
        uv.push((band+.5+(flip?-k:k)*.491)*.25,.002+t*.996)
      }
      if(i){
        const a=start+2*(i-1)
        temp.crossVectors(side,tangent)
        if(temp.dot(normal)>=0)indices.push(a,a+1,a+2,a+1,a+3,a+2)
        else indices.push(a,a+2,a+1,a+1,a+2,a+3)
      }
    }
  }

  function finish() {
    const geo=new T.BufferGeometry()
    geo.setIndex(indices)
    for(const [key,data] of Object.entries({position:p,normal:n,color:c,uv})){
      geo.setAttribute(key,new T.Float32BufferAttribute(data,key==='uv'?2:3))
    }
    geo.computeBoundingSphere()
    atlas??=filaments()
    const map=new T.DataTexture(atlas,512,256)
    map.magFilter=T.LinearFilter
    map.minFilter=T.LinearMipmapLinearFilter
    map.generateMipmaps=true
    map.anisotropy=low?2:4
    map.needsUpdate=true
    const mat=new T.MeshStandardMaterial({
      map,vertexColors:true,roughness:look.older?.76:.696,metalness:0,
      // Write the surviving strands into the focus buffer. Without depth,
      // the background lens blur leaks across the silhouette of the hair.
      side:T.DoubleSide,alphaTest:.095,transparent:true,depthWrite:true,forceSinglePass:true,
    })
    const mesh=new T.Mesh(geo,mat)
    mesh.name='Hair / combed fibres'
    head.add(mesh)
    return ()=>{
      mesh.removeFromParent()
      map.dispose()
      mat.dispose()
      geo.dispose()
    }
  }
  return {lock,rng,low,finish}
}
