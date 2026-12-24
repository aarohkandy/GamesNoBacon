// A local engine layer made from the station's existing turbine and air bed.
// Position, pitch and gain follow the actual skiff rather than a loop timer.
export function createFlypastAudio(ctx, output, bed) {
  let path=null
  function release(now) {
    if(!path)return
    const {level, source}=path
    level.gain.setTargetAtTime(0,now,.055)
    source.stop(now+.3)
    path=null
  }
  return function update(signal) {
    const now=ctx.currentTime
    if(!signal || !(signal.distance<28) || !Number.isFinite(signal.speed+signal.pan)){
      release(now)
      return
    }
    const {distance,pan,speed}=signal
    if(!path){
      const source=ctx.createBufferSource(), position=ctx.createStereoPanner()
      const filter=ctx.createBiquadFilter(), level=ctx.createGain()
      source.buffer=bed
      source.loop=true
      filter.Q.value=.85
      level.gain.value=0
      source.connect(filter).connect(level).connect(position).connect(output)
      source.onended=()=>{
        for(const node of [source,filter,level,position])node.disconnect()
      }
      source.start(now)
      path={source,filter,level,position,distance,now:now-.04}
    }
    if(now-path.now<.025)return
    const radial=Math.min(18,Math.max(-18,(path.distance-distance)/(now-path.now)))
    const power=Math.min(1,Math.max(0,speed*.11))
    const nearby=1/(1+.024*distance*distance)
    path.position.pan.setTargetAtTime(Math.max(-.92,Math.min(.92,pan)),now,.06)
    path.source.playbackRate.setTargetAtTime(1.18+.62*power+.016*radial,now,.085)
    path.filter.frequency.setTargetAtTime(490+1850*nearby+280*power,now,.05)
    path.level.gain.setTargetAtTime((.20+.19*power)*nearby,now,.075)
    path.now=now
    path.distance=distance
  }
}
