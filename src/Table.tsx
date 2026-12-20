import { useEffect, useRef, useState } from 'react'
import {
  CircleCheck,
  CircleX,
  Ellipsis,
  ImageDown,
  FileSpreadsheet,
  Pencil,
  ListChecks,
  ScanLine,
  Ruler,
  Clock3,
  LoaderCircle,
  CircleAlert,
} from 'lucide-react'
import { type Item, fmt, inputValue, resultFor, sizeText, tolerance, round } from './inspection'

function Measure({
  item,
  commit,
  edit,
  notify,
}: {
  item: Item
  commit: (value: number | null) => void
  edit: () => void
  notify: (msg: string) => void
}) {
  const val = item.measured[0]
  const [text, setText] = useState('')
  const [active, setActive] = useState(false)
  if (item.count > 1)
    return (
      <button className="measure many" title="分别录入各测点" onClick={edit}>
        {item.measured.filter((v) => v !== null).length} / {item.count}
        <Pencil size={12} />
      </button>
    )
  const formatted = val === null ? '' : fmt(val)
  return (
    <input
      className="measure"
      aria-label={'实测值 ' + sizeText(item)}
      value={active ? text : formatted}
      inputMode="decimal"
      placeholder="—"
      onFocus={(e) => {
        setText(formatted)
        setActive(true)
        e.target.select()
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (!active) return
        setActive(false)
        const value = inputValue(text)
        if (value !== null && (!Number.isFinite(value) || value < 0))
          notify('实测值须为非负数，最多 6 位小数。')
        else if (val !== value) commit(value)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur()
        }
        if (e.key === 'Escape') {
          const field = e.currentTarget
          setActive(false)
          setText(formatted)
          requestAnimationFrame(() => field.blur())
        }
      }}
    />
  )
}

interface Props {
  items: Item[]
  selected: string
  choose: (id: string) => void
  edit: (id: string) => void
  measure: (uid: string, value: number | null) => void
  notify: (msg: string) => void
  source: string
  imageExport: () => void
  excelExport: () => void
  exporting: boolean
  busy: boolean
  sample: boolean
  simulated: boolean
  fill: () => void
  clear: () => void
}
export default function Table({
  items,
  selected,
  choose,
  edit,
  measure,
  notify,
  source,
  imageExport,
  excelExport,
  exporting,
  busy,
  sample,
  simulated,
  fill,
  clear,
}: Props) {
  const [more, setMore] = useState(false)
  const active = useRef<HTMLTableRowElement>(null)
  const tableRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const line = active.current,
      area = tableRef.current
    if (!line || !area) return
    const box = line.getBoundingClientRect(),
      container = area.getBoundingClientRect()
    if (box.top < container.top + 42) area.scrollTop += box.top - container.top - 43
    if (box.bottom > container.bottom) area.scrollTop += box.bottom - container.bottom
  }, [selected])
  const states = items.map(resultFor)
  const counted = (s: string) => states.filter((v) => v === s).length
  const disabled = !items.length || busy || exporting
  const filled = items.some((it) => it.measured.some((v) => v !== null))
  return (
    <aside>
      <div className="table-title">
        <div className="title-main">
          <ListChecks size={20} />
          <h2>检验项目</h2>
          <b>{items.length} 组</b>
          {items.length > 0 && (
            <span className="point-count">{items.reduce((n, item) => n + item.count, 0)} 测点</span>
          )}
        </div>
        <span className="unit">单位 mm</span>
        <button className="more" title="更多操作" disabled={disabled} onClick={() => setMore(!more)}>
          <Ellipsis size={20} />
        </button>
        {more && (
          <>
            <div className="scrim" onClick={() => setMore(false)} />
            <div className="popup">
              {sample && (
                <button
                  onClick={() => {
                    setMore(false)
                    fill()
                  }}
                >
                  填入模拟实测值
                </button>
              )}
              <button
                disabled={!filled}
                onClick={() => {
                  setMore(false)
                  clear()
                }}
              >
                清空实测值
              </button>
              <button
                onClick={() => {
                  setMore(false)
                  notify('点击尺寸编辑公差，输入实测值后按回车键判定。')
                }}
              >
                录入说明
              </button>
            </div>
          </>
        )}
      </div>
      <div className="list-wrap" ref={tableRef}>
        <table>
          <thead>
            <tr>
              <th>编号</th>
              <th>标准值</th>
              <th>公差</th>
              <th>实测值</th>
              <th>判定</th>
              <th aria-label="编辑"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => {
              const status = states[i]
              return (
                <tr
                  key={item.uid}
                  ref={selected === item.uid ? active : null}
                  className={selected === item.uid ? 'selected' : ''}
                  onFocus={() => choose(item.uid)}
                  onClick={() => choose(item.uid)}
                >
                  <td>
                    <button aria-label={'定位气泡 ' + (i + 1)} className="number">
                      {i + 1}
                    </button>
                  </td>
                  <td>
                    <button className="nominal" onClick={() => edit(item.uid)} title="编辑尺寸">
                      {sizeText(item)}
                    </button>
                  </td>
                  <td>
                    <button
                      className="tol"
                      onClick={() => edit(item.uid)}
                      title={
                        item.upper === null
                          ? '请核对图纸'
                          : '允许范围 ' +
                            fmt(round(item.nominal + item.lower!)) +
                            ' 至 ' +
                            fmt(round(item.nominal + item.upper))
                      }
                    >
                      {tolerance(item)}
                    </button>
                  </td>
                  <td>
                    <Measure
                      item={item}
                      edit={() => edit(item.uid)}
                      commit={(v) => measure(item.uid, v)}
                      notify={notify}
                    />
                  </td>
                  <td>
                    <span className={'status ' + status}>{status}</span>
                  </td>
                  <td>
                    <button
                      className="edit"
                      title={'编辑气泡 ' + (i + 1)}
                      onClick={() => edit(item.uid)}
                    >
                      <Pencil size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!items.length && (
          <div className="empty">
            <ScanLine size={34} />
            <strong>等待识别图纸</strong>
            <span>
              点击「AI 智能识别」提取尺寸和公差
              <br />
              也可以在图纸上手动添加气泡
            </span>
          </div>
        )}
      </div>
      <div className="table-footer">
        {simulated && (
          <div className="simulated">
            <CircleAlert size={15} />
            含模拟实测值<button onClick={clear}>清空</button>
          </div>
        )}
        <div className="counts">
          <span>
            <CircleCheck size={16} color="#0c9b70" />
            合格 <b>{counted('合格')}</b>
          </span>
          <span>
            <CircleX size={16} color="#e4514e" />
            超差 <b>{counted('超差')}</b>
          </span>
          <span>
            <Clock3 size={16} />
            待测 <b>{counted('待测')}</b>
          </span>
          {counted('待核') > 0 && (
            <span>
              <CircleAlert size={16} />
              待核 <b>{counted('待核')}</b>
            </span>
          )}
        </div>
        <div className="exports">
          <button className="secondary" disabled={disabled} onClick={imageExport}>
            <ImageDown size={17} />
            导出气泡图
          </button>
          <button className="primary" disabled={disabled} onClick={excelExport}>
            {exporting ? <LoaderCircle size={18} className="spin" /> : <FileSpreadsheet size={18} />}导出
            Excel 报告
          </button>
        </div>
        <div className="mobile-source">
          <Ruler size={15} />
          {source}
        </div>
      </div>
    </aside>
  )
}
