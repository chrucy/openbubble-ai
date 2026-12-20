import type { Point, Detection, Item, Box } from './inspection'

export interface Size {
  w: number
  h: number
}
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
export const norm = (p: Point, { w, h }: Size) => ({ x: p.x / w, y: p.y / h })
export const px = (p: Point, { w, h }: Size) => ({ x: p.x * w, y: p.y * h })
export const radius = ({ w, h }: Size) => Math.min(Math.max(w, h) * 0.0176, Math.min(w, h) * 0.036)

export function toCanvas(image: HTMLImageElement, maxSide: number) {
  const { naturalWidth: w, naturalHeight: h } = image
  const scale = maxSide / Math.max(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return ctx
}

function inkMap(image: HTMLImageElement) {
  const ctx = toCanvas(image, 900)
  const { width: w, height: h } = ctx.canvas
  const pixels = ctx.getImageData(0, 0, w, h).data
  // Integral image for constant-time ink sums in any proposed rectangular area.
  const width = w + 1
  const sum = new Float32Array(width * (h + 1))
  for (let y = 0; y < h; y++) {
    let run = 0
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4
      run += Math.max(0, (740 - pixels[k] - pixels[k + 1] - pixels[k + 2]) / 740)
      sum[(y + 1) * width + x + 1] = sum[y * width + x + 1] + run
    }
  }
  return (x: number, y: number, dx = 1, dy = 1) => {
    const l = clamp(Math.floor(x * w - dx), 0, w),
      t = clamp(Math.floor(y * h - dy), 0, h)
    const r = clamp(Math.ceil(x * w + dx), 0, w),
      b = clamp(Math.ceil(y * h + dy), 0, h)
    return sum[b * width + r] - sum[b * width + l] - sum[t * width + r] + sum[t * width + l]
  }
}

function boxPx([l, t, r, b]: Box, { w, h }: Size): Box {
  return [l * w, t * h, r * w, b * h]
}

// Check the label boxes, existing bubbles, and dark pixels under both the circle and leader.
export function place(detections: Detection[], image: HTMLImageElement, existing: Item[] = []): Item[] {
  const size = { w: image.naturalWidth, h: image.naturalHeight }
  const boxes = [...detections, ...existing].map((d) => boxPx(d.box, size))
  const occupied = existing.map((it) => px(it.center, size))
  const leaders = existing.map((it) => [px(it.center, size), px(it.tip, size)])
  const ink = inkMap(image)
  const { w, h } = size,
    r = radius(size)
  return detections.map((d, i) => {
    const [x1, y1, x2, y2] = boxes[i],
      tx = (x1 + x2) / 2,
      ty = (y1 + y2) / 2
    let best = Infinity,
      center = { x: tx, y: ty },
      tip = { x: tx, y: ty }
    const side = tx > w / 2 ? 1 : -1
    for (const sx of [side, -side, 0])
      for (const sy of [-1, 1, 0]) {
        if (!sx && !sy) continue
        for (const span of [2.2, 2.85, 3.45, 4.2]) {
          for (const offset of sx === 0 ? [0, -0.32, 0.32] : sy === 0 ? [0, -0.18, 0.18] : [0, 0.36]) {
            const a =
              tx +
              sx * (((x2 - x1) / 2) * (sy ? 1 - offset : 1) + (sy && offset ? 0 : r * 0.14)) +
              (sx === 0 ? offset * (x2 - x1) : 0)
            const b = ty + sy * ((y2 - y1) / 2 + r * 0.16) + (sy === 0 ? offset * (y2 - y1) : 0)
            const angle = sx && sy ? (offset ? 0.93 : 0.68) : Math.PI / 2
            const x = a + sx * r * span * (sy ? Math.cos(angle) : 1)
            const y = b + sy * r * span * Math.sin(angle) + (sy === 0 ? offset * span * r : 0)
            if (x < 1.13 * r || x > w - 1.13 * r || y < 1.13 * r || y > h - 1.13 * r) continue
            let score =
              Math.abs(span - 2.85) * 2 +
              (sx === 0 ? 1.3 : sy === 0 ? 0.48 : 0) +
              (sy > 0 ? 0.8 : 0) +
              (sx === side ? 0 : 0.27) +
              Math.abs(offset) * 1.2
            const axis = (p: Point, q: Point, x: number, y: number) =>
              (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)
            for (const [p, q] of leaders) {
              const t = { x: a, y: b },
                u = { x, y }
              if (
                axis(p, q, x, y) * axis(p, q, a, b) < 0 &&
                axis(t, u, p.x, p.y) * axis(t, u, q.x, q.y) < 0
              )
                score += 200
            }
            for (const p of occupied) {
              score += Math.max(0, 2.7 - Math.hypot(p.x - x, p.y - y) / r) * 200
            }
            for (const [l, t, rt, bt] of boxes) {
              const dist = Math.hypot(x - clamp(x, l, rt), y - clamp(y, t, bt))
              score += Math.max(0, 1.35 - dist / r) * 300
            }
            const radiusPx = (900 * r) / Math.max(w, h)
            score += ink(x / w, y / h, 1.23 * radiusPx, 1.23 * radiusPx) * 0.39
            score += ink(x / w, y / h, 0.99 * radiusPx, 0.99 * radiusPx) * 1.2
            score += ink(a / w, b / h, 3, 3) * 2
            for (let k = 0; k < 22; k++) {
              const u = a + ((x - a) * k) / 22,
                v = b + ((y - b) * k) / 22
              score += ink(u / w, v / h) * 1.6
              if (occupied.some((p) => Math.hypot(p.x - u, p.y - v) < r * 1.2)) score += 30
              if (boxes.some(([l, t, rt, bt]) => u > l && u < rt && v > t && v < bt)) score += 40
            }
            if (score < best) {
              best = score
              center = { x, y }
              tip = { x: a, y: b }
            }
          }
        }
      }
    occupied.push(center)
    leaders.push([center, tip])
    return {
      ...d,
      uid: crypto.randomUUID(),
      center: norm(center, size),
      tip: norm(tip, size),
      measured: Array(d.count).fill(null),
      edited: false,
    }
  })
}

export function arrow(item: Item, size: Size) {
  const c = px(item.center, size),
    p = px(item.tip, size),
    r = radius(size)
  const angle = Math.atan2(p.y - c.y, p.x - c.x)
  const ux = Math.cos(angle),
    uy = Math.sin(angle)
  const back = { x: p.x - ux * r * 0.6, y: p.y - uy * r * 0.6 }
  const wing = r * 0.21
  return {
    c,
    p,
    r,
    back,
    visible: Math.hypot(c.x - p.x, c.y - p.y) > r * 1.4,
    triangle: [
      p,
      { x: back.x + wing * uy, y: back.y - wing * ux },
      { x: back.x - wing * uy, y: back.y + wing * ux },
    ],
  }
}
export const blue = '#1c56e9'
export function annotated(image: HTMLImageElement, items: Item[]) {
  const ctx = toCanvas(image, clamp(Math.max(image.naturalWidth, image.naturalHeight), 1600, 4200))
  const size = { w: ctx.canvas.width, h: ctx.canvas.height }
  ctx.strokeStyle = blue
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  items.forEach((item, i) => {
    const { c, r, back, visible, triangle } = arrow(item, size)
    ctx.lineWidth = r * 0.108
    ctx.fillStyle = blue
    if (visible) {
      ctx.beginPath()
      ctx.moveTo(c.x, c.y)
      ctx.lineTo(back.x, back.y)
      ctx.stroke()
      ctx.beginPath()
      triangle.forEach((q) => ctx.lineTo(q.x, q.y))
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = blue
    ctx.font = 'bold ' + (i >= 99 ? 0.78 : 1.06) * r + 'px Arial'
    ctx.fillText(String(i + 1), c.x, c.y + r * 0.065)
  })
  return ctx.canvas
}
