// The character of each location comes from its own acoustic sources. Only
// small mono buffers are synthesized, on demand, after explicit sound opt-in.
export const sampleRate=24000
const tau=Math.PI*2
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
function seed(key){
  let n=key
  return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0; return n/2147483648-1}
}

function signal(length,fn){
  const samples=new Float32Array(Math.ceil(length*sampleRate))
  let peak=0
  for(let i=0;i<samples.length;i++){
    const t=i/sampleRate
    samples[i]=fn(t)*smooth(t/.005)*smooth((length-t)/.085)
    peak=Math.max(peak,Math.abs(samples[i]))
  }
  for(let i=0;i<samples.length;i++)samples[i]*=.75/Math.max(.01,peak)
  return samples
}

// Modal synthesis for a cast bell. Close pairs of modes produce an audible
// beat. Damping varies between the low hum and the short clapper harmonics.
function bell(hz){
  const spectrum=[[.5,.23,.74],[1,.44,.91],[1.185,.36,1.48],[1.51,.23,1.45],
    [2.003,.4,1.38],[2.69,.14,3.1],[3.01,.13,3.6],[4.04,.1,5.6],[5.27,.09,7]]
  const r=seed(794)
  // Damped two-pole resonators keep the first chime cheap on the render
  // thread. Each harmonic needs just two multiplies and two state values.
  const modes=[]
  for(const [ratio,weight,loss] of spectrum){
    for(const drift of [0,.67]){
      const phase=tau*(hz+drift)*ratio/sampleRate
      const e=Math.exp(-loss/sampleRate)
      modes.push({a:2*e*Math.cos(phase),b:e*e,x:0,y:-Math.sin(phase)*weight*(drift ? .36 : 1)/e})
    }
  }
  return signal(4.65,t=>{
    let v=0
    for(const m of modes){
      const next=m.a*m.x-m.b*m.y
      v+=m.x
      m.y=m.x
      m.x=next
    }
    return v+.12*r()*Math.exp(-47*t)
  })
}

function horn(){
  const r=seed(913)
  let phase=0,air=0
  return signal(4.1,t=>{
    air+=.13*(r()-air)
    phase+=tau*(103.8+.17*Math.sin(t*7.2)+.14*air-2.8*Math.exp(-t*9))/sampleRate
    const envelope=smooth(t/.42)*smooth((3-t)/.53)
    const tail=smooth(t/.54)*smooth((4.1-t)/1.8)
    return envelope*(Math.sin(phase)+.37*Math.sin(2*phase)+.07*Math.sin(4*phase)+.062*air)+
      tail*(.36*Math.sin(phase*1.504)+.09*Math.sin(phase*2.004))
  })
}

function bird(gull){
  let phase=0
  const r=seed(gull?33:62)
  const calls=gull?[[.02,.46,944,355],[.57,.39,827,315],[1.08,.23,933,200]]:
    [[.02,.119,2670,1202],[.21,.112,2257,1190],[.382,.133,2120,1480],[.579,.204,2870,355]]
  return signal(1.43,t=>{
    for(const [start,duration,f,shift] of calls){
      const v=(t-start)/duration
      if(v<0||v>1)continue
      const swoop=gull?Math.sin(v*3.86):Math.sin(.48+v*4.3)
      const flutter=Math.sin(173*t)*.075+Math.sin(278*t)*.011
      phase+=tau*(f+shift*(swoop+flutter)+r()*8)/sampleRate
      const voice=Math.sin(phase)+.19*Math.sin(phase*2)+.052*Math.sin(phase*3)
      return voice*Math.sin(Math.PI*v)**1.65*(gull ? .76+.16*r():.81+.11*Math.sin(220*t))
    }
    return 0
  })
}

function monitor(){
  const r=seed(83)
  return signal(2.5,t=>{
    let value=0
    for(const offset of [0,.202,.784,.98,1.57,1.76]){
      const u=t-offset
      if(u<0)continue
      value+=Math.sin(Math.PI*clamp(u/.19))**2*(.86*Math.sin(tau*u*(93-161*u))+.015*r())
    }
    return value
  })
}

const sources={
  bell:()=>bell(293.66), stop:()=>bell(684), horn,
  sparrow:()=>bird(false),gull:()=>bird(true),monitor
}

export function fieldSample(id){return sources[id]()}

export function landmarkMix(id,p) {
  if(!p)return null
  let x,z,inside,type='monitor',air='monitor'
  if(id==='quad'){
    x=-45
    z=-70
    type='bell'
    air=p.z< -80?'gull':'sparrow'
    inside=Math.abs(p.x)<19 && Math.abs(p.z+15)<5.95
  }else if(id==='bay'){
    x=-42
    z=-129
    type='horn'
    air='gull'
    inside=p.y<2.5&&Math.abs(p.z+110)<5.38&&Math.abs(p.x)<14.6
  }else if(id==='ridge'){
    x=-36
    z=14
    type='horn'
    air='stop'
    inside=p.y>2.5 && p.x>30 && p.z< -3 && p.z> -11
  }else{
    x=0
    z=-66
    inside=p.z< -56&&p.z> -75
  }
  const dx=x-p.x,dz=z-p.z,distance=Math.hypot(dx,dz)
  const pan=(Math.cos(p.yaw)*dx-Math.sin(p.yaw)*dz)/Math.max(distance,1)
  return {inside,air,type,pan:pan*.89,level:(inside ? .26 : 1)*(.094/(1+.024*distance))}
}

export function localAudio(ctx,out,id){
  const samples=new Map()
  let next=0,phrase=0
  function play(kind,amount,pan,speed=1,delay=0){
    if(!samples.has(kind)){
      const data=fieldSample(kind)
      const buffer=ctx.createBuffer(1,data.length,sampleRate)
      buffer.getChannelData(0).set(data)
      samples.set(kind,buffer)
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain(),position=ctx.createStereoPanner()
    source.buffer=samples.get(kind)
    source.playbackRate.value=speed
    gain.gain.value=amount
    position.pan.value=pan
    source.connect(gain).connect(position).connect(out)
    source.onended=()=>{source.disconnect();gain.disconnect();position.disconnect()}
    source.start(ctx.currentTime+delay)
  }
  function update(state){
    const p=state.listener
    if(!p || state.phase!=='live' || state.device?.remaining>0)return
    const mix=landmarkMix(id,p)
    const t=ctx.currentTime
    if(!next)next=t+1.37
    if(t<next)return
    const distant=phrase%3===1
    if(id!=='cape' && !mix.inside && !distant){
      const level=mix.air==='sparrow' ? .021 : mix.air==='gull' ? .024 : .032
      play(mix.air,level,Math.sin(phrase*1.3+.4)*.78,.9+.18*Math.random())
    }else if(id!=='cape'||mix.inside)play(mix.type,mix.level,mix.pan)
    phrase++
    next=t+6.7+8.6*Math.random()
  }
  function recover(index,count){
    const notes=[0,4,7,9,12,16,14,7]
    const tune=2**(notes[index%notes.length]/12)
    const sound=id==='quad'?'bell':id==='cape'?'monitor':'stop'
    play(sound,.105,0,tune)
    if(count===16){
      for(const [i,semitone] of [0,4,7,12].entries())play('bell',.117,(i-1.5)*.26,2**(semitone/12),.33+i*.31)
    }
  }
  return {update,recover}
}
