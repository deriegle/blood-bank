// A biconcave surface of revolution. Depth-sort the mesh once on each home visit.
export function drawCell(canvas) {
  const ctx = canvas.getContext('2d')
  const { sin, cos, PI } = Math
  ctx.scale(3, 3)
  ctx.translate(280, 209)
  ctx.rotate(-0.39)
  const faces = []
  const compact = canvas.clientWidth < 300
  const rows = compact ? 28 : 52,
    spokes = compact ? 40 : 84
  function point(i, j) {
    const t = (i * PI) / rows,
      a = (j * 2 * PI) / spokes
    const r = sin(t),
      x = r * cos(a),
      z = r * sin(a)
    const h = -cos(t) * (0.115 + 0.585 * r * r)
    const tilt = 0.64
    const y = h * cos(tilt) + z * sin(tilt)
    const depth = z * cos(tilt) - h * sin(tilt)
    const scale = 202 / (1 - depth * 0.1)
    return { x: x * scale, y: y * scale, depth }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < spokes; j++) {
      const points = [point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j)]
      faces.push({ points, depth: points.reduce((sum, p) => sum + p.depth, 0) / 4 })
    }
  }
  faces.sort((a, b) => a.depth - b.depth)
  ctx.lineJoin = 'round'
  for (const { points, depth } of faces) {
    const [a, b, c] = points
    const light = Math.min(1, Math.max(0.03, 0.42 + depth * 0.27 - a.x / 820 - a.y / 315))
    const rim = Math.max(
      0,
      1 - Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) / 60,
    )
    ctx.beginPath()
    for (const p of points) ctx.lineTo(p.x, p.y)
    ctx.closePath()
    ctx.fillStyle = `rgb(${28 + light * 108 + rim * 85} 4 ${10 + 12 * light})`
    ctx.fill()
    ctx.strokeStyle = `rgb(${122 + light * 143 + rim * 62} ${7 + light * 39 + rim * 33} ${14 + light * 36 + rim * 24})`
    ctx.lineWidth = (compact ? 1.9 : 0.67) + 0.54 * light
    ctx.stroke()
  }
}
