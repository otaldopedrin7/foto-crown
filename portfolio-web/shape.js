// Curva toroidal amostrada em anéis perpendiculares à tangente.
const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const still = matchMedia('(prefers-reduced-motion: reduce)')
const palette = [[132, 198, 255], [85, 230, 189], [255, 135, 91], [164, 150, 255]]
const tau = 2 * Math.PI
const mesh = []
let width, height, spin = 0, tilt = 0, color = 0, animation, visible = true, lastFrame = -100

function center(t) {
  const r = 1.26 + .56 * Math.cos(3 * t)
  return [r * Math.cos(2 * t), r * Math.sin(2 * t), .67 * Math.sin(3 * t)]
}
function unit(v) { return v.map(n => n / Math.hypot(...v)) }
function cross([x, y, z], [a, b, c]) { return [y*c-z*b, z*a-x*c, x*b-y*a] }
for (let ring = 0; ring < 145; ring++) {
  const t = ring / 145 * tau
  const c = center(t)
  const tangent = unit(center(t + .001).map((n, i) => n - c[i]))
  const a = unit(cross(tangent, [0, 0, 1]))
  const b = cross(tangent, a)
  const points = []
  for (let i = 0; i < 48; i++) {
    const p = tau * i / 48
    points.push(c.map((n, k) => n + .45 * (a[k] * Math.cos(p) + b[k] * Math.sin(p))))
  }
  mesh.push(points)
}

function render(ms = 0) {
  if (!visible) return
  if (ms && ms - lastFrame < 32) {
    animation = requestAnimationFrame(render)
    return
  }
  lastFrame = ms
  const angle = .35 + ms * .00014 + spin
  const a = Math.cos(angle), b = Math.sin(angle)
  const c = Math.cos(.7 + tilt), d = Math.sin(.7 + tilt)
  const scale = Math.min(width / 5.2, height / 5.15)
  ctx.clearRect(0, 0, width, height)
  const projected = mesh.map(ring => ring.map(([x, y, z]) => {
    const X = x*a + z*b, Z = z*a - x*b
    const Y = y*c - Z*d, depth = y*d + Z*c
    const s = scale * 7 / (7 - depth)
    return [width/2 + X*s, height/2 + Y*s, depth]
  }))
  ctx.lineWidth = .8
  for (const ring of projected) {
    const depth = ring[0][2]
    ctx.strokeStyle = 'rgba(' + palette[color] + ',' + (.41 + depth*.14) + ')'
    ctx.beginPath()
    ring.forEach(([x,y]) => ctx.lineTo(x,y))
    ctx.closePath()
    ctx.stroke()
  }
  if (!still.matches) animation = requestAnimationFrame(render)
}
function resize() {
  width = canvas.clientWidth
  height = canvas.clientHeight
  const ratio = Math.min(devicePixelRatio, 2)
  canvas.width = width * ratio
  canvas.height = height * ratio
  ctx.setTransform(ratio,0,0,ratio,0,0)
  cancelAnimationFrame(animation)
  render()
}
new ResizeObserver(resize).observe(canvas)
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting
  cancelAnimationFrame(animation)
  if (visible) render()
}).observe(canvas)
still.addEventListener('change', resize)
canvas.onpointermove = e => {
  if (still.matches) return
  spin = e.offsetX / width - .5
  tilt = e.offsetY / height - .5
}
for (const article of document.querySelectorAll('article')) {
  article.onpointerenter = () => { color = 1 + Number(article.dataset.theme); if (still.matches) render() }
  article.onpointerleave = () => { color = 0; if (still.matches) render() }
}
