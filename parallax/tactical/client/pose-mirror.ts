import type { Landmark, TrackingFrame } from '../../src/tracking'
import type { Eyes } from '../../src/iris'
import type { MotionSample } from './motion-control'

const trunk = [[11,12,24,23,11],[11,13,15],[12,14,16],[23,25,27,29,31,27],[24,26,28,30,32,28]]
const fingers = [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]]
const visible = (p: Landmark) => p && (p.visibility ?? 1) > .44 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1

// Draw into a transparent overlay only. The camera preview remains the muted
// local video. No video pixels are painted to, read from or saved by this layer.
export class PoseMirror {
  private readonly layer = document.createElement('canvas')
  private readonly ctx = this.layer.getContext('2d')
  private drawn = false
  constructor(video: HTMLVideoElement) {
    this.layer.setAttribute('aria-hidden','true')
    Object.assign(this.layer.style, { position:'absolute', inset:'0', width:'100%', height:'100%',
      objectFit:'contain', pointerEvents:'none' })
    video.after(this.layer)
  }

  clear() {
    if (this.drawn) this.ctx?.clearRect(0,0,this.layer.width,this.layer.height)
    this.drawn = false
  }

  paint(frame: TrackingFrame, pose: Landmark[], sample: MotionSample, eyes?: Eyes) {
    const ctx = this.ctx
    const w = frame.sourceWidth || 960, h = frame.sourceHeight || 720
    if (!ctx) return
    this.clear()
    if (w !== this.layer.width || h !== this.layer.height) {
      this.layer.width=w
      this.layer.height=h
    }
    this.drawn = true
    const unit = Math.max(.8,w/760)
    const dot = (p:Landmark,r:number,fill:string) => {
      if (!visible(p)) return
      ctx.fillStyle=fill
      ctx.beginPath()
      ctx.arc((1-p.x)*w,p.y*h,r*unit,0,2*Math.PI)
      ctx.fill()
    }
    const lines = (points:Landmark[], paths:number[][], color:string, thickness:number) => {
      ctx.beginPath()
      ctx.lineCap = ctx.lineJoin = 'round'
      for (const path of paths) {
        let started=false
        for (const i of path) {
          const p=points[i]
          if (!visible(p)) { started=false; continue }
          if (started) ctx.lineTo((1-p.x)*w,p.y*h)
          else ctx.moveTo((1-p.x)*w,p.y*h)
          started=true
        }
      }
      ctx.lineWidth=(thickness+2)*unit
      ctx.strokeStyle='#00132366'
      ctx.stroke()
      ctx.lineWidth=thickness*unit
      ctx.strokeStyle=color
      ctx.stroke()
    }
    const active = sample.status==='locked'
    const color = !active?'#ffeeacac':'#7fffe5a0'
    lines(pose,trunk,color,2.4)
    for (const i of [11,12,13,14,15,16,23,24,25,26,27,28,31,32]) dot(pose[i],4.1,color)
    if (!active) return
    for (const hand of frame.hands) {
      if (!visible(hand[0]) || ![15,16].some(i=>visible(pose[i]) &&
          Math.hypot(pose[i].x-hand[0].x,pose[i].y-hand[0].y)<.11)) continue
      lines(hand,fingers,'#fcffffdd',2.5)
      for (const i of [4,8,12,16,20]) dot(hand[i],i<=8?4:2.8,i<=8?'#ffbb61':'#cffff6')
    }
    if (eyes) {
      for (const eye of [eyes.left, eyes.right]) {
        dot(eye,5.2,'#041625ad')
        dot(eye,3.4,'#90fff2')
      }
    }
  }
}
