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
  reset(){
    this.last=this.pendingUntil=-Infinity
    this.sign=this.turns=0
  }
  observe(now:number, hand:{x:number,y:number,pinch:boolean}|null, center:number, width:number, nose:number){
    if(!hand || hand.pinch || hand.y>nose || !(width>.04) || now<this.cooldown){
      this.last=-Infinity
      return
    }
    const x=(hand.x-center)/width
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
