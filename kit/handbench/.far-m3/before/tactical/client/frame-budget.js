// The tracking worker measures inference latency separately. Also watch the
// visible frame stream for sustained GPU contention, including Retina displays.
// A single slow shader, tab switch or range transition does not change quality.
export function createMotionBudget() {
  let reduced=false, debt=0, headroom=0
  return function update(intervalMs, active) {
    if(!active){
      debt=headroom=0
      return reduced=false
    }
    if(!(intervalMs>0) || intervalMs>400)return reduced
    if(!reduced){
      debt=Math.max(0,debt+(intervalMs>38?Math.min(intervalMs,85):-intervalMs*1.5))
      if(debt>=650){reduced=true;headroom=debt=0}
    }else{
      headroom=Math.max(0,headroom+(intervalMs<22?intervalMs:-intervalMs*3))
      if(headroom>=6000){reduced=false;headroom=0}
    }
    return reduced
  }
}
