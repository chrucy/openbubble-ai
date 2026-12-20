// Integration check of the published teaching drawing via the same UI as an end user.
// Requires a running local server. Never call a paid/external provider from this test.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import sharp from 'sharp'

const base = process.env.APP_URL ?? 'http://127.0.0.1:4187'
const address = new URL(base)
assert.ok(['127.0.0.1', 'localhost'].includes(address.hostname))
const engine = (await (await fetch(base + '/api/config')).json()) as { local: boolean; ready: boolean }
assert.ok(engine.local && engine.ready, 'Verification requires a configured local model')
const out = '.local/verified'
await mkdir(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
page.setDefaultTimeout(12000)
const errors: string[] = []
page.on('pageerror', (err) => {
  errors.push(err.message)
  console.error(err)
})
page.on('console', (m) => {
  if (m.type() === 'error') console.error(m.text())
})
async function download(name: string, filename: string) {
  const dl = page.waitForEvent('download', { timeout: 30000 })
  await page.getByRole('button', { name, exact: true }).click()
  const file = await dl
  await file.saveAs(out + '/' + filename)
  console.log('Downloaded', file.suggestedFilename())
}
async function checkReport(path: string, simulation: boolean) {
  const book = new ExcelJS.Workbook()
  await book.xlsx.readFile(path)
  assert.deepEqual(
    book.worksheets.map((s) => s.name),
    ['检验报告', '气泡图', '标注复核'],
  )
  const [report, drawing, log] = book.worksheets
  assert.equal(drawing.getImages().length, 1)
  assert.equal(report.getCell('B6').result, 12)
  assert.equal(report.getCell('F6').result, simulation ? 1 : 0)
  assert.equal(report.getCell('D6').result, simulation ? 11 : 0)
  assert.equal(report.getCell('H6').result, simulation ? 0 : 12)
  assert.equal(report.getCell('J10').result, simulation ? '超差' : '待测')
  assert.equal(report.getCell('G9').result, 119.8)
  assert.equal(report.getCell('H9').result, 120.2)
  assert.equal(report.getCell('B2').text.includes('模拟'), simulation)
  const nominal = [120, 92, 16, 40, 84, 68, 10, 10, 10, 10, 14, 24]
  const tolerance = [0.2, 0.1, 0.1, 0.02, 0.15, 0.05, 0.05, 0.05, 0.05, 0.05, 0.2, 0.1]
  for (const [j, n] of nominal.entries()) {
    const r = 9 + j
    assert.equal(report.getCell('D' + r).value, n)
    assert.equal(report.getCell('E' + r).value, -tolerance[j])
    assert.equal(report.getCell('F' + r).value, tolerance[j])
    assert.equal(report.getCell('B' + r).value, j < 6 ? j + 1 : j < 10 ? 7 : j - 2)
    assert.ok(report.getCell('J' + r).formula.includes('I' + r))
    assert.equal(report.getCell('I' + r).value !== null, simulation)
  }
  assert.ok(log.getCell('C12').text.includes('Ø10'))
  console.log(
    'Verified',
    path,
    '9 balloons, 12 measurements, embedded drawing, formulas and review rows',
  )
}
const byTitle = (s: string) => page.getByTitle(s, { exact: true })
try {
  await page.goto(base)
  await page.locator('tbody tr').nth(8).waitFor()
  await page.locator('input[type=file]').setInputFiles('public/OB-104.png')
  await page.getByText('等待识别图纸').waitFor()
  await page.screenshot({ path: out + '/before.png' })
  const response = page.waitForResponse('**/api/recognize', { timeout: 160000 })
  await page.getByRole('button', { name: 'AI 智能识别' }).click()
  const res = await response
  assert.equal(res.status(), 200)
  await page.locator('tbody tr').nth(8).waitFor({ timeout: 160000 })
  assert.match(await page.locator('.info-bar').innerText(), /AI 识别/)
  console.log(
    'Inference',
    await page.locator('.info-bar').innerText(),
    await page.locator('.nominal').allTextContents(),
  )
  assert.equal(await page.locator('svg .bubble').count(), 9)
  await page.locator('.toast').waitFor({ state: 'hidden' })
  await page.screenshot({ path: out + '/recognized.png' })
  await download('导出气泡图', 'balloons.png')
  const png = await sharp(out + '/balloons.png').metadata()
  assert.deepEqual([png.width, png.height], [2520, 1680])
  await download('导出 Excel 报告', 'inspection.xlsx')
  await checkReport(out + '/inspection.xlsx', false)
  // Return to the sample, then recompute so demo values never stand in for inference.
  await byTitle('切换图纸').click()
  await page.getByText('打开示例原图').click()
  await page.locator('dialog').getByText('切换图纸', { exact: true }).last().click()
  await page.getByText('等待识别图纸').waitFor()
  await page.getByRole('button', { name: 'AI 智能识别' }).click()
  await page.locator('tbody tr').nth(8).waitFor({ timeout: 160000 })
  await byTitle('更多操作').click()
  await page.getByText('填入模拟实测值').click()
  await page.locator('.simulated').waitFor()
  await page.locator('.toast').waitFor({ state: 'hidden' })
  await page.screenshot({ path: out + '/simulation.png' })
  await download('导出 Excel 报告', 'simulation.xlsx')
  await checkReport(out + '/simulation.xlsx', true)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
