import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Trash2, Check } from 'lucide-react'
import { fmt, inputValue, judge, round, type Item, type Kind } from './inspection'

export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current!.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section className="dialog-content">
        <div className="dialog-heading">
          <h2>{title}</h2>
          <button onClick={close} title="关闭">
            <X size={19} />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}

const display = (n: number | null) => (n === null ? '' : String(n))

export function Editor({
  item,
  no,
  adding,
  close,
  save,
  remove,
}: {
  item: Item
  no: number
  adding: boolean
  close: () => void
  save: (item: Item) => void
  remove: () => void
}) {
  const [kind, setKind] = useState<Kind>(item.kind)
  const [count, setCount] = useState(item.count)
  const [n, setN] = useState(adding ? '' : display(item.nominal))
  const [u, setU] = useState(display(item.upper))
  const [l, setL] = useState(display(item.lower))
  const [m, setM] = useState(item.measured.map(display))
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const nominal = inputValue(n),
    upper = inputValue(u),
    lower = inputValue(l)
  const measured = Array.from({ length: count }, (_, i) => inputValue(m[i] || ''))
  const missing = upper === null && lower === null
  const validRange =
    nominal !== null &&
    nominal > 0 &&
    lower !== null &&
    upper !== null &&
    upper >= lower &&
    nominal + lower >= 0
  const label = (v: string, set: (s: string) => void, name: string, placeholder: string) => (
    <label>
      {name}
      <input
        aria-label={name}
        value={v}
        placeholder={placeholder}
        inputMode="decimal"
        onChange={(e) => set(e.target.value)}
      />
    </label>
  )
  return (
    <Modal title={(adding ? '添加气泡 ' : '编辑气泡 ') + String(no).padStart(2, '0')} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (deleting) {
            remove()
            return
          }
          if (!nominal || nominal <= 0) {
            setError('标准值需为正数，最多 6 位小数。')
            return
          }
          if (!missing && !validRange) {
            setError('请同时填写上下偏差，确保上偏差不小于下偏差且尺寸下限非负。')
            return
          }
          if (measured.some((v) => v !== null && (!Number.isFinite(v) || v < 0))) {
            setError('实测值需为非负数，最多 6 位小数。')
            return
          }
          const edited =
            item.edited ||
            nominal !== item.nominal ||
            kind !== item.kind ||
            count !== item.count ||
            upper !== item.upper ||
            lower !== item.lower
          save({ ...item, kind, nominal, count, upper, lower, measured, edited })
        }}
      >
        {deleting ? (
          <p>确定删除这组标注和实测值吗？后续气泡会按顺序重新编号。</p>
        ) : (
          <>
            <div className="ref-line">
              <span>{item.raw ? 'AI 识别原文' : '手动标注'}</span>
              <strong>{item.raw}</strong>
              <span>单位 mm</span>
            </div>
            <div className="form-row">
              <label>
                特征
                <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                  <option>长度</option>
                  <option>直径</option>
                  <option>半径</option>
                </select>
              </label>
              <label>
                测点数量
                <select
                  aria-label="测点数量"
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-row">
              {label(n, setN, '标准值', '必填')}
              {label(l, setL, '下偏差', '例 -0.05')}
              {label(u, setU, '上偏差', '例 +0.05')}
            </div>
            <div className="range-line">
              {validRange
                ? '允许范围   ' +
                  fmt(round(nominal + lower)) +
                  ' – ' +
                  fmt(round(nominal + upper)) +
                  ' mm'
                : '未标注公差时可同时留空，判定为待核。'}
            </div>
            <div className="measure-set">
              {measured.map((v, i) => {
                const status =
                  validRange && v !== null && Number.isFinite(v) && v >= 0
                    ? judge({ nominal, kind, count, lower, upper }, v)
                    : ''
                return (
                  <label key={i}>
                    实测值{count > 1 ? ' ' + (i + 1) : ''}
                    <span className={'status ' + status}>{status}</span>
                    <input
                      inputMode="decimal"
                      placeholder="未测"
                      value={m[i] || ''}
                      onChange={(e) => {
                        const values = m.slice()
                        values[i] = e.target.value
                        setM(values)
                      }}
                    />
                  </label>
                )
              })}
            </div>
            {error && <p className="error-text">{error}</p>}
          </>
        )}
        <footer className="actions">
          {!adding && !deleting && (
            <button type="button" className="delete" onClick={() => setDeleting(true)}>
              <Trash2 size={16} />
              删除
            </button>
          )}
          <button
            className="secondary"
            type="button"
            onClick={() => (deleting ? setDeleting(false) : close())}
          >
            取消
          </button>
          <button className={deleting ? 'danger' : 'primary'} type="submit">
            {!deleting && <Check size={16} />}
            {deleting ? '确认删除' : '保存'}
          </button>
        </footer>
      </form>
    </Modal>
  )
}
