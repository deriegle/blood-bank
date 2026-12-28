// Sample a shaded biconcave disc in projection, then print the depth buffer
// as a single-ink halftone. Keep the dot pitch independent of pixel density.
export function printCells(canvas) {
  const ctx = canvas.getContext('2d')
  const scale = Math.min(3, (canvas.clientWidth * devicePixelRatio) / 500)
  const dotScale = Math.max(1, 400 / canvas.clientWidth)
  canvas.width = Math.round(500 * scale)
  canvas.height = Math.round(360 * scale)
  ctx.scale(scale, scale)
  ctx.fillStyle = '#e82e1a'

  function cell(cx, cy, radius, tilt, roll, pitch) {
    pitch *= dotScale
    const span = Math.ceil(radius * 2.4)
    const zBuffer = new Float32Array(span * span).fill(-Infinity)
    const shades = new Float32Array(span * span)
    const c = Math.cos(tilt),
      s = Math.sin(tilt),
      a = Math.cos(roll),
      b = Math.sin(roll)
    const steps = Math.ceil(radius * 3)
    // Revolve the thickness profile around the local vertical axis.
    for (let j = 0; j <= steps; j++) {
      const t = (Math.PI * j) / steps
      const r = Math.sin(t),
        w = Math.cos(t)
      const h = 0.093 + 0.85 * r ** 2 - 0.35 * r ** 4
      const z = w * h
      const derivative = -r * h + w * w * (1.7 * r - 1.4 * r ** 3)
      const magnitude = Math.hypot(derivative, w)
      const radial = -derivative / magnitude
      const top = w / magnitude
      const samples = Math.ceil(r * steps * Math.PI) + 1
      for (let i = 0; i < samples; i++) {
        const angle = (i * 2 * Math.PI) / samples
        const x = Math.cos(angle),
          y = Math.sin(angle)
        const dy = y * r * c - z * s
        const depth = y * r * s + z * c
        const px = Math.round((a * x * r - b * dy) * radius + span / 2)
        const py = Math.round((b * x * r + a * dy) * radius + span / 2)
        const index = py * span + px
        if (zBuffer[index] > depth) continue
        zBuffer[index] = depth
        const ny = radial * y * c - top * s
        if (radial * y * s + top * c < 0) continue
        const light =
          -0.44 * (a * radial * x - b * ny) -
          0.77 * (b * radial * x + a * ny) +
          0.45 * (radial * y * s + top * c)
        shades[index] = 0.87 - 0.51 * light + 0.29 * (1 - r)
      }
    }
    ctx.beginPath()
    for (let row = 0; row * pitch < span; row++) {
      for (let col = 0; col * pitch < span; col++) {
        const y = row * pitch,
          x = (col + (row % 2) / 2) * pitch
        const index = Math.round(y) * span + Math.round(x)
        if (!shades[index]) continue
        const size = pitch * Math.min(0.62, 0.59 * shades[index])
        const u = cx + x - span / 2,
          v = cy + y - span / 2
        ctx.moveTo(u + size, v)
        ctx.arc(u, v, size, 0, 2 * Math.PI)
      }
    }
    ctx.fill()
  }
  cell(246, 178, 159, 0.92, -0.63, 3.45)
  cell(67, 66, 49, 1.29, 0.55, 2.55)
  cell(423, 294, 66, 0.76, 0.45, 2.65)
}
