import { chromium } from 'playwright'
import { existsSync } from 'node:fs'

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export async function launch() {
  const mac = process.platform === 'darwin'
  return chromium.launch({
    executablePath: existsSync(chrome) ? chrome : undefined,
    args: [
      '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling',
      ...(mac && !process.env.SOFTWARE_GL ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])
    ]
  })
}

export async function device(page) {
  return page.evaluate(() => {
    const gl = document.getElementById('game').getContext('webgl2')
    const debug = gl?.getExtension('WEBGL_debug_renderer_info')
    return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'Unknown WebGL renderer'
  })
}
