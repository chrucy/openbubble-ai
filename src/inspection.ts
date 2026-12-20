export type Point = { x: number; y: number }
export type Box = [number, number, number, number]
export type Kind = '长度' | '直径' | '半径'
export interface Dimension {
  kind: Kind
  count: number
  nominal: number
  upper: number | null
  lower: number | null
}
export interface Detection extends Dimension {
  raw: string
  box: Box
}
export interface Item extends Detection {
  uid: string
  center: Point
  tip: Point
  measured: (number | null)[]
  edited: boolean
}
export interface Recognition {
  model: string
  elapsed: number
  items: Detection[]
  missed: number
}
export type Engine = { local: boolean; model: string; ready: boolean; host?: string }
export type Result = '合格' | '超差' | '待测' | '待核'
export const round = (n: number) => Math.round(n * 1e6) / 1e6
export const valid = (n: number) => Number.isFinite(n) && Math.abs(n) < 1e6 && round(n) === n
export function judge(d: Dimension, measure: number | null): Result {
  if (d.upper === null || d.lower === null || d.upper < d.lower) return '待核'
  if (measure === null) return '待测'
  return measure >= round(d.nominal + d.lower) && measure <= round(d.nominal + d.upper) ? '合格' : '超差'
}
export function resultFor(item: Item): Result {
  const results = item.measured.map((v) => judge(item, v))
  return results.includes('超差')
    ? '超差'
    : results.includes('待核')
      ? '待核'
      : results.includes('待测')
        ? '待测'
        : '合格'
}
export const fmt = (v: number, digits = 2) =>
  Number(v.toFixed(6)).toLocaleString('en-US', {
    useGrouping: false,
    minimumFractionDigits: digits,
    maximumFractionDigits: 6,
  })
export const signed = (v: number) => (v > 0 ? '+' : '') + fmt(v)
export function sizeText(d: Dimension) {
  return (
    (d.count > 1 ? d.count + '×' : '') + { 长度: '', 直径: 'Ø', 半径: 'R' }[d.kind] + fmt(d.nominal, 0)
  )
}
export function tolerance(d: Dimension) {
  if (d.lower === null || d.upper === null) return '未标公差'
  if (d.lower === -d.upper) return '±' + fmt(d.upper)
  return signed(d.upper) + ' / ' + signed(d.lower)
}
export function inputValue(raw: string) {
  const s = raw.trim().replace(/^[−–]/, '-')
  if (!s) return null
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s) && valid(Number(s)) ? Number(s) : NaN
}
