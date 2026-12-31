// Keep Three.js, texture generation and shader compilation off the UI thread.
// The main thread requests at most one frame at a time.
let canvas
let render
self.onmessage = async ({ data }) => {
  try {
    if (!render) {
      canvas = new OffscreenCanvas(data.width, data.height)
      const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
      if (!gl) return self.postMessage(null)
      canvas.addEventListener('webglcontextlost', () => self.postMessage(null), { once: true })
      const { centrifuge } = await import('./scene.js')
      render = centrifuge(canvas, gl)
    }
    render(data)
    const frame = canvas.transferToImageBitmap()
    self.postMessage(frame, [frame])
  } catch {
    self.postMessage(null)
  }
}
