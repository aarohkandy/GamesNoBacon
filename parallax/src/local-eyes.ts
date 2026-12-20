import { EyeCue, type Eyes } from './iris'
import type { Landmark } from './tracking'

type Message = { type:'ready'|'unavailable' } | { type:'eyes'; time:number; eyes?:Eyes }

export class LocalEyes {
  readonly cue = new EyeCue()
  private worker?: Worker
  private busy = false
  private available = false
  private sent = -Infinity
  private invalidBefore = -Infinity
  private anchor?: Landmark[]
  private failed = false
  private enabled = true

  get active() { return this.enabled }
  get unavailable() { return this.failed }

  toggle() {
    this.stop()
    this.enabled = !this.enabled
  }

  stop() {
    this.reset()
    this.worker?.terminate()
    this.worker = undefined
    this.busy = this.available = this.failed = false
    this.sent = -Infinity
  }

  reset() {
    this.cue.clear(true)
    this.anchor = undefined
    this.invalidBefore = performance.now()
  }

  private launch() {
    const fail = () => { this.stop(); this.failed = true }
    try {
      const worker = new Worker(new URL('./eyes.worker.ts', import.meta.url), {type:'module'})
      this.worker = worker
      worker.onerror = event => { event.preventDefault(); if(this.worker===worker)fail() }
      worker.onmessageerror = () => { if(this.worker===worker)fail() }
      worker.onmessage = ({data}: MessageEvent<Message>) => {
        if (this.worker !== worker) return
        if (data.type === 'unavailable') return fail()
        if (data.type === 'ready') this.available = true
        if (data.type !== 'eyes' || data.time !== this.sent) return
        this.busy = false
        if (data.time <= this.invalidBefore) return
        this.cue.observe(data.eyes,data.time,performance.now(),this.anchor)
      }
    } catch { fail() }
  }

  frame(video: HTMLVideoElement, pose: Landmark[] | undefined, slow: boolean) {
    if (!this.enabled || this.failed) return
    if (!pose || document.hidden || !document.hasFocus()) { this.reset(); return }
    this.anchor = pose
    if (!this.worker) this.launch()
    const now = performance.now()
    if (!this.available || this.busy || video.readyState < 2 || now-this.sent < (slow ? 214 : 102)) return
    const worker = this.worker
    if (!worker) return
    this.busy = true
    this.sent = now
    createImageBitmap(video).then(image => {
      if (this.worker !== worker || now <= this.invalidBefore) {
        image.close()
        if (this.worker === worker) this.busy = false
        return
      }
      worker.postMessage({ image, time: now },[image])
    }).catch(() => { if (this.worker === worker) this.busy = false })
  }
}
