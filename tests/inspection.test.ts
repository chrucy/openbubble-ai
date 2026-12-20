import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extract, parseDimension } from '../server/parse'
import { judge, inputValue, resultFor, tolerance, type Item } from '../src/inspection'
import { arrow } from '../src/geometry'

test('normalizes dimensional symbols and multiple holes', () => {
  assert.deepEqual(parseDimension('4× Φ10 ±0.05 mm'), {
    kind: '直径',
    count: 4,
    nominal: 10,
    lower: -0.05,
    upper: 0.05,
  })
  assert.deepEqual(parseDimension('R14 +0.2/-0.1'), {
    kind: '半径',
    count: 1,
    nominal: 14,
    lower: -0.1,
    upper: 0.2,
  })
  assert.equal(tolerance(parseDimension('25 +0.05/0')!), '+0.05 / 0.00')
  assert.equal(tolerance(parseDimension('10 ±.005')!), '±0.005')
})
test('rejects title blocks, unsupported units and reversed intervals', () => {
  for (const raw of [
    'OB – 104',
    '45°',
    'M6',
    'AL 6061',
    '1:2',
    '2.4in',
    '-20',
    '0×Ø10',
    '25 -0.1/+0.2',
    '10+0.2',
    'Ø10 +-0.5',
  ]) {
    assert.equal(parseDimension(raw), null, raw)
  }
})
test('rejects malformed boxes, deduplicates anchors and orders dimensions', () => {
  const a = { raw: '10 ±0.1', box: [0.1, 0.202, 0.2, 0.23] }
  const b = { raw: '16 ±0.1', box: [0.65, 0.2, 0.73, 0.23] }
  const c = { raw: 'Ø6 ±0.05', box: [0.4, 0.1, 0.53, 0.13] }
  const labels = [
    { raw: '6', box: [0.1, 0.003, 0.12, 0.03] },
    b,
    a,
    a,
    c,
    { ...a, box: [0.7, 0.2, 0.6, 0.1] },
  ]
  const { items, missed } = extract(labels)
  assert.deepEqual(
    items.map((i) => i.nominal),
    [6, 10, 16],
  )
  assert.equal(missed, 1)
})
test('inclusive tolerance boundaries, absent inputs and numeric precision', () => {
  const d = parseDimension('0.3 ±0.1')!
  assert.equal(judge(d, 0.2), '合格')
  assert.equal(judge(d, 0.4), '合格')
  assert.equal(judge(d, 0.199999), '超差')
  assert.equal(judge(d, 0.400001), '超差')
  assert.equal(judge(d, null), '待测')
  assert.equal(judge(parseDimension('Ø10')!, 10), '待核')
  assert.equal(inputValue('  '), null)
  assert.equal(inputValue('0'), 0)
  assert.equal(inputValue('−0.03'), -0.03)
  for (const s of ['1e5', '2.0000001', '±0.1', 'NaN', '+', '2mm']) assert.ok(Number.isNaN(inputValue(s)))
})
test('one failed measurement fails the group; an incomplete group cannot pass', () => {
  const it = { ...parseDimension('4× Ø10 ±0.05')!, measured: [10, 10.01, 10.02, null] } as Item
  assert.equal(resultFor(it), '待测')
  assert.equal(resultFor({ ...it, measured: [10, 9.99, 10.01, 10.05] }), '合格')
  assert.equal(resultFor({ ...it, measured: [10, 10, 10.07, null] }), '超差')
})
test('normalized drawing geometry scales with the image', () => {
  const it = { tip: { x: 0.5, y: 0.5 }, center: { x: 0.2, y: 0.36 } } as Item
  const a = arrow(it, { w: 1200, h: 800 })
  const b = arrow(it, { w: 2400, h: 1600 })
  assert.equal(a.r * 2, b.r)
  assert.equal(a.back.x * 2, b.back.x)
  assert.equal(a.triangle[2].y * 2, b.triangle[2].y)
})
