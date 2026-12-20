import { z } from 'zod'
import { valid, type Detection, type Dimension } from '../src/inspection'

const coordinate = z.number().min(0).max(1)
const label = z.object({
  raw: z.string().trim().min(1).max(80),
  box: z
    .tuple([coordinate, coordinate, coordinate, coordinate])
    .refine(([x, y, r, b]) => r > x && b > y),
})
const labels = z.array(z.unknown()).max(100)

// Parse only explicit values. Never invent tolerances from a title block or the model.
export function parseDimension(text: string): Dimension | null {
  const source = text
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/[ø⌀Φφ]/g, 'Ø')
    .replace(/[−–﹣]/g, '-')
    .replace(/\+\/-/g, '±')
    .replace(/mm$/i, '')
    .replace(/,/g, '.')
  const parts = /^(?:(\d{1,2})[xX×*])?([ØRr]?)(\d+(?:\.\d+)?|\.\d+)(.*)$/.exec(source)
  if (!parts) return null
  const count = Number(parts[1] || 1),
    nominal = Number(parts[3])
  const kind = parts[2] === 'Ø' ? '直径' : parts[2] ? '半径' : '长度'
  if (!count || count > 24 || !valid(nominal) || nominal <= 0) return null
  let lower = null,
    upper = null
  if (parts[4]) {
    const both = /^±(\d*\.?\d+)$/.exec(parts[4])
    const pair = /^([+-]\d*\.?\d+|0(?:\.0+)?)\/?([+-]\d*\.?\d+|0(?:\.0+)?)$/.exec(parts[4])
    if (both) {
      upper = Number(both[1])
      lower = -upper
    } else if (pair && (parts[4].includes('/') || /[+-].+[+-]/.test(parts[4]))) {
      upper = Number(pair[1])
      lower = Number(pair[2])
    } else return null
    if (!valid(lower) || !valid(upper) || lower > upper || nominal + lower < 0) return null
  }
  return { count, kind, nominal, upper, lower }
}

export function extract(input: unknown) {
  const items: Detection[] = []
  let missed = 0
  for (const val of labels.parse(input)) {
    const candidate = label.safeParse(val)
    if (!candidate.success) {
      missed++
      continue
    }
    const { raw, box } = candidate.data
    const feature = parseDimension(raw)
    if (!feature) {
      if (/[±Ø⌀φΦ]|^R\d/i.test(raw)) missed++
      continue
    }
    if (
      feature.upper === null &&
      /^\d$/.test(raw) &&
      (box[0] < 0.04 || box[1] < 0.04 || box[2] > 0.96 || box[3] > 0.96)
    )
      continue
    if (items.some((it) => it.box.every((v, k) => Math.abs(v - box[k]) < 0.005))) continue
    items.push({ raw, box, ...feature })
  }
  // Order by horizontal bands, then by x within each band.
  items.sort((a, b) => a.box[1] - b.box[1])
  const ordered: Detection[] = []
  for (let start = 0; start < items.length;) {
    let end = start + 1
    const first = items[start].box
    while (end < items.length && items[end].box[1] < first[1] + (first[3] - first[1]) * 0.8) end++
    ordered.push(...items.slice(start, end).sort((a, b) => a.box[0] - b.box[0]))
    start = end
  }
  return { items: ordered, missed }
}
