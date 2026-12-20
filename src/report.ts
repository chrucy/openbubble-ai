import ExcelJS from 'exceljs'
import { type Item, judge, round, sizeText, tolerance } from './inspection'

interface ReportInput {
  items: Item[]
  filename: string
  source: string
  simulated: boolean
  png: string
  aspect: number
}

const navy = '193357',
  muted = '526982',
  blue = '2357C1',
  pale = 'EAF1FA'
const fill = (rgb: string): ExcelJS.Fill => ({
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF' + rgb },
})
const font = (color: string, bold = false, size = 10): Partial<ExcelJS.Font> => ({
  name: 'Microsoft YaHei',
  size,
  bold,
  color: { argb: 'FF' + color },
})
function band(
  ws: ExcelJS.Worksheet,
  ref: string,
  value: ExcelJS.CellValue,
  bg: string,
  fg: string,
  sz = 10,
  bold = false,
  align: 'left' | 'center' | 'right' = 'left',
) {
  if (ref.includes(':')) ws.mergeCells(ref)
  const cell = ws.getCell(ref.split(':')[0])
  cell.value = value
  cell.fill = fill(bg)
  cell.font = font(fg, bold, sz)
  cell.alignment = {
    horizontal: align,
    vertical: 'middle',
    indent: align === 'center' ? 0 : 1,
    shrinkToFit: true,
  }
}
function skin(sheet: ExcelJS.Worksheet) {
  ;[3, 9, 19, 13, 13, 13, 14, 14, 15, 13, 3].forEach((w, i) => {
    sheet.getColumn(i + 1).width = w
  })
  sheet.properties.defaultRowHeight = 21
  sheet.getRow(2).height = 38
  sheet.getRow(3).height = 26
  sheet.views = [{ showGridLines: false, zoomScale: 95 }]
  sheet.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    horizontalCentered: true,
    margins: { top: 0.38, bottom: 0.4, left: 0.25, right: 0.25, header: 0.15, footer: 0.2 },
  }
  sheet.headerFooter.oddFooter = '&LOpenBubble AI    /    微图智检 Lite&R&P / &N'
}
const formula = (formula: string, result: number | string): ExcelJS.CellFormulaValue => ({
  formula,
  result,
})

export async function makeReport({ items, filename, source, simulated, png, aspect }: ReportInput) {
  if (!items.length) throw new Error('请先添加检验项目。')
  const book = new ExcelJS.Workbook()
  book.creator = 'OpenBubble AI'
  book.calcProperties.fullCalcOnLoad = true
  const sheet = book.addWorksheet('检验报告')
  skin(sheet)
  sheet.views = [{ state: 'frozen', ySplit: 8, showGridLines: false, zoomScale: 95 }]
  const rows = items.flatMap((item, i) =>
    item.measured.map((measure, j) => ({
      item,
      measure,
      no: i + 1,
      sub: j + 1,
      status: judge(item, measure),
    })),
  )
  const end = rows.length + 8
  const statuses = 'J9:J' + end
  const pass = rows.filter((r) => r.status === '合格').length,
    fail = rows.filter((r) => r.status === '超差').length
  band(sheet, 'B2:F2', '尺寸检验报告' + (simulated ? '  ·  模拟数据' : ''), navy, 'FFFFFF', 18, true)
  band(sheet, 'G2:J2', filename, navy, 'DAE7FF', 11, true, 'right')
  band(sheet, 'B3:F3', '图纸标注  /  ' + source, pale, muted)
  band(
    sheet,
    'G3:J3',
    '单位  mm     ·     ' + new Date().toLocaleDateString('sv-SE'),
    pale,
    muted,
    10,
    false,
    'right',
  )
  sheet.getRow(1).height = 9
  sheet.getRow(4).height = 8
  sheet.getRow(7).height = 9
  const blocks = [
    ['B', 'C', '测点总数', 'COUNT(B9:B' + end + ')', rows.length, navy],
    ['D', 'E', '合格', 'COUNTIF(' + statuses + ',"合格")', pass, '087955'],
    ['F', 'G', '超差', 'COUNTIF(' + statuses + ',"超差")', fail, 'BA4135'],
    ['H', 'J', '待测 / 待核', 'B6-D6-F6', rows.length - pass - fail, muted],
  ] as const
  sheet.getRow(6).height = 26
  for (const [from, to, name, expr, result, color] of blocks) {
    band(sheet, from + '5:' + to + '5', name, 'F4F7FB', muted, 10, false, 'center')
    band(sheet, from + '6:' + to + '6', formula(expr, result), 'F4F7FB', color, 14, true, 'center')
  }
  const headings = ['气泡号', '检验特征', '标准值', '下偏差', '上偏差', '下限', '上限', '实测值', '判定']
  sheet.getRow(8).height = 25
  headings.forEach((h, i) =>
    band(
      sheet,
      String.fromCharCode(66 + i) + '8',
      h,
      i === 7 ? blue : navy,
      'FFFFFF',
      10,
      true,
      'center',
    ),
  )
  rows.forEach(({ item, measure, no, sub, status }, idx) => {
    const r = idx + 9
    const limit = (col: string, v: number | null) =>
      formula(
        `IF(COUNT(D${r},${col}${r})=2,ROUND(D${r}+${col}${r},6),"")`,
        v === null ? '' : round(item.nominal + v),
      )
    const verdict = formula(
      `IF(OR(COUNT(G${r}:H${r})<>2,G${r}>H${r}),"待核",IF(ISBLANK(I${r}),"待测",IF(NOT(ISNUMBER(I${r})),"待核",IF(AND(I${r}>=G${r},I${r}<=H${r}),"合格","超差"))))`,
      status,
    )
    const values = [
      no,
      item.kind + (item.count > 1 ? '  ' + sub + '/' + item.count : ''),
      item.nominal,
      item.lower,
      item.upper,
      limit('E', item.lower),
      limit('F', item.upper),
      measure,
      verdict,
    ]
    values.forEach((value, i) => {
      const cell = sheet.getCell(r, i + 2)
      cell.value = value
      cell.fill = fill(i === 7 ? 'E8F2FF' : idx % 2 ? 'F4F7FB' : 'FFFFFF')
      cell.font = font(i === 7 ? blue : navy, i === 0 || i === 8)
      cell.alignment = { horizontal: 'center', vertical: 'middle' }
      if (i > 1 && i < 8) cell.numFmt = i === 3 || i === 4 ? '"+"0.00####;"-"0.00####;0.00' : '0.00####'
      if (i === 7)
        cell.dataValidation = {
          type: 'decimal',
          operator: 'between',
          formulae: [0, 999999.999999],
          allowBlank: true,
          showErrorMessage: true,
          errorStyle: 'stop',
          error: '请填写非负实测值。',
        }
    })
  })
  sheet.addConditionalFormatting({
    ref: statuses,
    rules: [
      ['合格', 'E0F6EC', '087955'],
      ['超差', 'FDE9E5', 'B43A30'],
      ['待核', 'FFF3D4', '885316'],
    ].map(([value, bg, fg], i) => ({
      type: 'expression',
      priority: i + 1,
      formulae: ['$J9="' + value + '"'],
      style: { font: font(fg, true), fill: fill(bg) },
    })),
  })
  sheet.getRow(end + 1).height = 8
  band(
    sheet,
    `B${end + 2}:J${end + 2}`,
    simulated
      ? '本表含模拟实测值，仅用于演示。请按气泡号在第二页核对尺寸和公差。'
      : '请按气泡号在第二页核对图纸。浅蓝列可填实测值，公差缺失时需人工核定。',
    pale,
    simulated ? '9D4916' : muted,
  )
  band(
    sheet,
    `B${end + 3}:J${end + 3}`,
    '检验员 ____________________                 复核人 ____________________                 日期 ____________________',
    'FFFFFF',
    muted,
  )
  sheet.pageSetup.printArea = 'A1:K' + (end + 3)
  sheet.pageSetup.printTitlesRow = '8:8'
  if (rows.length > 16) sheet.pageSetup.fitToHeight = 0

  const page = book.addWorksheet('气泡图')
  skin(page)
  band(page, 'B2:F2', '图纸气泡标注', navy, 'FFFFFF', 17, true)
  band(page, 'G2:J2', filename, navy, 'DAE7FF', 11, true, 'right')
  band(page, 'B3:J3', '气泡号对应检验报告首列。相同特征的多个测点共用一个编号。', pale, muted)
  const id = book.addImage({ base64: png, extension: 'png' })
  const width = Math.min(850, 550 * aspect),
    height = width / aspect
  page.addImage(id, {
    tl: { col: 1 + (850 - width) / 2 / 84, row: 3.4 },
    ext: { width, height },
    editAs: 'oneCell',
  })
  const next = Math.ceil(height / 28) + 5
  page.pageSetup.printArea = 'A1:K' + (next + 1)
  const log = book.addWorksheet('标注复核')
  skin(log)
  band(log, 'B2:F2', '标注复核记录', navy, 'FFFFFF', 17, true)
  band(log, 'G2:J2', filename, navy, 'DAE7FF', 11, true, 'right')
  band(log, 'B3:J3', '保留识别原文与导出时的标注内容，便于人工检查。', pale, muted)
  function logRow(r: number, values: string[]) {
    const refs = ['B' + r, 'C' + r + ':E' + r, 'F' + r + ':H' + r, 'I' + r + ':J' + r]
    refs.forEach((ref, i) =>
      band(
        log,
        ref,
        values[i],
        r === 5 ? navy : r % 2 ? pale : 'FFFFFF',
        r === 5 ? 'FFFFFF' : navy,
        10,
        r === 5,
        'center',
      ),
    )
  }
  logRow(5, ['气泡号', '识别原文', '导出标注', '来源'])
  items.forEach((item, i) =>
    logRow(i + 6, [
      String(i + 1),
      item.raw || '—',
      sizeText(item) + '  ' + tolerance(item),
      !item.raw ? '手动添加' : item.edited ? '人工修改' : 'AI 识别',
    ]),
  )
  log.pageSetup.printArea = 'A1:K' + (items.length + 6)
  if (items.length > 18) log.pageSetup.fitToHeight = 0
  return book.xlsx.writeBuffer()
}
