import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import type { Capture } from './inference-protocol'
import { readEyes } from './iris'

// Isolate face inference from hands and pose. If the model cannot initialize,
// body control continues at its normal cadence.
const localFetch = globalThis.fetch.bind(globalThis)
globalThis.fetch = async (input, init) => {
  const request = new Request(input,init)
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith('/vision/')) {
    throw Error('Only local vision assets can be read')
  }
  return localFetch(request,{ redirect:'error' })
}

async function start() {
  const vision = await FilesetResolver.forVisionTasks('/vision/wasm',true)
  const faces = await FaceLandmarker.createFromOptions(vision,{
    baseOptions: { modelAssetPath:'/vision/face_landmarker.task', delegate:'CPU' },
    runningMode:'VIDEO', numFaces:2, outputFaceBlendshapes:false, outputFacialTransformationMatrixes:false,
  })
  self.onmessage = ({data:{image,time}}: MessageEvent<Capture>) => {
    try {
      const points = faces.detectForVideo(image,time).faceLandmarks
      const eyes = readEyes(points,image.width,image.height)
      self.postMessage({type:'eyes',eyes,time})
    } catch {
      self.postMessage({type:'unavailable'})
    } finally { image.close() }
  }
  self.postMessage({type:'ready'})
}
start().catch(()=>self.postMessage({type:'unavailable'}))
