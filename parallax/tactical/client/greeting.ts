// A deliberate wave has three alternating lateral sweeps with the wrist above
// the nose. Accumulate travel in shoulder widths so this also works seated.
export class Greeting {
  private start = 0
  private last = -Infinity
  private pivot = 0
  private turns = 0
  private sign = 0
  private cooldown = -Infinity
  private pendingUntil = -Infinity
  private movingUntil = -Infinity
  private probeAt = -Infinity
  private probeX = 0
  private probeY = 0
  private raised = false
  private seen = -Infinity
  get waving() { return this.raised || this.last<this.movingUntil }
  reset(){
    this.last=this.pendingUntil=this.movingUntil=this.probeAt=this.seen=-Infinity
    this.raised=false
    this.sign=this.turns=0
  }
  observe(now:number, hand:{x:number,y:number,pinch:boolean}|null, center:number, width:number, nose:number, releaseY:number){
    if(hand)this.seen=now
    if(!hand || hand.pinch || hand.y>nose || !(width>.04)){
      // Keep the brake through a brief occlusion and the downward pass
      // across the normal walk band. A fresh lift is responsive again.
      if(hand ? hand.pinch || hand.y>=releaseY : now-this.seen>285)this.raised=false
      this.last=this.movingUntil=this.probeAt=-Infinity
      return
    }
    if(now<this.cooldown || this.raised){
      this.last=-Infinity
      return
    }
    const x=(hand.x-center)/width
    // A straight lift starts running immediately. A quick sideways sweep
    // brakes early, then releases if the player simply settles into a run.
    const dx=Math.abs(x-this.probeX)
    const across=dx>.17 && dx*width>Math.abs(hand.y-this.probeY)*1.12
    const recent=now>this.probeAt && now-this.probeAt<=205
    if(recent && across)this.movingUntil=now+270
    const follow = !recent||across ? 1 : 1-Math.exp(-(now-this.probeAt)/170)
    this.probeAt=now
    this.probeX+=(x-this.probeX)*follow
    this.probeY+=(hand.y-this.probeY)*follow
    if(now-this.last>205 || now<=this.last || now-this.start>1350){
      this.start=now
      this.pivot=x
      this.sign=this.turns=0
    }
    this.last=now
    const delta=x-this.pivot
    const direction=Math.sign(delta)
    if(direction===this.sign){
      this.pivot=x
    }else if(Math.abs(delta)>.28){
      this.sign=direction
      this.pivot=x
      this.turns++
      if(this.turns>=3 && now-this.start>=235){
        this.raised=true
        this.pendingUntil=now+190
        this.cooldown=now+2800
        this.last=-Infinity
      }
    }
  }
  consume(now:number){
    const ready=now<this.pendingUntil
    this.pendingUntil=-Infinity
    return ready
  }
}
