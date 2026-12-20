import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  CircleHelp,
  FileImage,
  Upload,
  Sparkles,
  ScanLine,
  LoaderCircle,
  Check,
  Cpu,
  Cloud,
  X,
  RefreshCw,
  Image as ImageIcon,
  Focus,
  MousePointer2,
  FileSpreadsheet,
} from 'lucide-react'
import Canvas from './Canvas'
import Table from './Table'
import { Editor, Modal } from './Editor'
import { annotated, place } from './geometry'
import { loadImage, download, runVision } from './api'
import { round, type Engine, type Item, type Point, type Recognition } from './inspection'
import sampleResult from './sample.json'

type Drawing = { image: HTMLImageElement; blob: Blob; name: string; sample: boolean }
type Snapshot = { items: Item[]; source: string; simulated: boolean; edited: boolean }
const empty: Snapshot = { items: [], source: '未识别', simulated: false, edited: false }
type Confirm = { title: string; body: string; action: string; run: () => void }
export default function App() {
  const [drawing, setDrawing] = useState<Drawing>()
  const [engine, setEngine] = useState<Engine>()
  const [selected, select] = useState('')
  const [state, setState] = useState<Snapshot>(empty)
  const past = useRef<Snapshot[]>([]),
    future = useRef<Snapshot[]>([])
  const [help, setHelp] = useState(false)
  const [menu, setMenu] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>()
  const [edit, setEdit] = useState<{ item: Item; adding: boolean }>()
  const [toast, setToast] = useState('')
  const [working, setWorking] = useState('')
  const [exporting, setExporting] = useState(false)
  const [drop, setDrop] = useState(false)
  const [startupError, setStartupError] = useState('')
  const task = useRef<AbortController | null>(null)
  const request = useRef(0)
  const timer = useRef<number>(0)
  const input = useRef<HTMLInputElement>(null)
  const { items, simulated, source } = state
  const busy = !!working
  const notify = (s: string) => {
    setToast(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 4300)
  }
  function commit(next: Snapshot) {
    past.current = [...past.current.slice(-39), state]
    future.current = []
    setState(next)
  }
  function change(rows: Item[], simulation = simulated) {
    commit({
      ...state,
      items: rows,
      edited: true,
      simulated: simulation && rows.some((it) => it.measured.some((v) => v !== null)),
      source: rows.length ? (rows.some((i) => i.raw) ? state.source : '手动标注') : '未识别',
    })
  }
  function undo() {
    if (!past.current.length || busy) return
    future.current.push(state)
    setState(past.current.pop()!)
    select('')
  }
  function redo() {
    if (!future.current.length || busy) return
    past.current.push(state)
    setState(future.current.pop()!)
    select('')
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        document.querySelector('dialog[open]') ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)
      )
        return
      if (e.key === 'Escape') setMenu(false)
      if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        e.shiftKey ? redo() : undo()
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  async function openDrawing(file?: File, restore = false) {
    const id = ++request.current
    try {
      const blob: Blob = file ? file : await (await fetch('/OB-104.png')).blob()
      const image = await loadImage(blob)
      if (id !== request.current) {
        URL.revokeObjectURL(image.src)
        return
      }
      const rows = restore ? place((sampleResult as Recognition).items, image) : []
      setDrawing({ image, blob, name: file?.name || '轴承法兰 OB-104.png', sample: !file })
      past.current = []
      future.current = []
      setState(restore ? { ...empty, items: rows, source: '示例识别结果' } : empty)
      select(restore ? rows[0]?.uid || '' : '')
      setStartupError('')
    } catch (e) {
      const msg = (e as Error).message
      if (!drawing) setStartupError(msg)
      notify(msg)
    }
  }
  useEffect(() => {
    fetch('/api/config')
      .then((r) => r.json())
      .then(setEngine)
      .catch(() => notify('识别服务未连接，请检查终端。'))
    void openDrawing(undefined, true)
  }, [])
  useEffect(
    () => () => {
      if (drawing) URL.revokeObjectURL(drawing.image.src)
    },
    [drawing],
  )
  useEffect(() => {
    if (!state.edited || !items.length) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [state.edited, items.length])
  function switchDrawing(file?: File, restore = false) {
    setMenu(false)
    if (busy || exporting) return
    const run = () => void openDrawing(file, restore)
    if (state.edited || (!drawing?.sample && items.length)) {
      setConfirm({
        title: '切换图纸',
        body: '当前标注与实测值只保存在本页，切换后将清空。请先导出需要保留的结果。',
        action: '切换图纸',
        run,
      })
    } else run()
  }
  async function analyze() {
    if (!drawing || !engine || busy) return
    const controller = new AbortController()
    task.current = controller
    setWorking('正在读取图纸')
    setToast('')
    try {
      const result = await runVision(drawing.blob, engine, setWorking, controller.signal)
      if (controller.signal.aborted) return
      const rows = place(result.items, drawing.image)
      commit({
        ...empty,
        items: rows,
        source: 'AI 识别 · ' + (result.elapsed / 1000).toFixed(1) + ' 秒',
      })
      select(rows[0].uid)
      notify(
        '已识别 ' +
          rows.length +
          ' 组尺寸' +
          (result.missed ? '，另有 ' + result.missed + ' 处需人工检查' : '') +
          '，请对照图纸复核。',
      )
    } catch (e) {
      notify(controller.signal.aborted ? '已取消识别，原标注保持不变。' : (e as Error).message)
    } finally {
      task.current = null
      setWorking('')
    }
  }
  function start() {
    if (!engine?.ready) {
      setHelp(true)
      return
    }
    if (!engine.local || (state.edited && items.length)) {
      setConfirm({
        title: '开始识别',
        body:
          (!engine.local ? '图纸将发送到 ' + engine.host + ' 进行识别。' : '') +
          (items.length ? '成功后会替换当前标注和实测值，可使用撤销恢复。' : ''),
        action: '继续识别',
        run: analyze,
      })
    } else void analyze()
  }
  function manual(tip: Point) {
    if (!drawing) return
    const [item] = place(
      [
        {
          raw: '',
          box: [tip.x, tip.y, tip.x, tip.y],
          kind: '长度',
          count: 1,
          nominal: 0,
          upper: null,
          lower: null,
        },
      ],
      drawing.image,
      items,
    )
    setEdit({ item: { ...item, tip }, adding: true })
  }
  function modify(id: string) {
    const item = items.find((it) => it.uid === id)
    if (item && !busy) {
      select(id)
      setEdit({ item, adding: false })
    }
  }
  function measure(id: string, value: number | null) {
    change(items.map((it) => (it.uid === id ? { ...it, measured: [value] } : it)))
  }
  function simulate() {
    const run = () => {
      const bad = items.findIndex((it, i) => i > 0 && it.upper !== null)
      change(
        items.map((it, i) => ({
          ...it,
          measured: it.measured.map((_, j) =>
            it.upper === null || it.lower === null
              ? null
              : round(
                  it.nominal +
                    (i === bad
                      ? it.upper + 0.03
                      : it.lower + (it.upper - it.lower) * (0.4 + ((i + j) % 4) / 10)),
                ),
          ),
        })),
        true,
      )
      notify('已填入模拟值，仅用于演示判定。')
    }
    if (items.some((it) => it.measured.some((v) => v !== null)))
      setConfirm({
        title: '填入模拟值',
        body: '所有已录入的实测值将被模拟数据替换。',
        action: '替换',
        run,
      })
    else run()
  }
  async function output(excel: boolean) {
    if (!drawing || exporting || !items.length) return
    const { image, name } = drawing
    const base = name.replace(/\.[^.]+$/, '')
    setExporting(true)
    try {
      const canvas = annotated(image, items)
      if (excel) {
        const { makeReport } = await import('./report')
        const bytes = await makeReport({
          filename: name,
          items,
          png: canvas.toDataURL('image/png'),
          aspect: canvas.width / canvas.height,
          simulated,
          source:
            source === '示例识别结果'
              ? sampleResult.model + ' · 示例识别'
              : source.startsWith('AI')
                ? engine!.model + ' · ' + source
                : source,
        })
        download(
          new Blob([bytes], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
          base + '-检验报告' + (simulated ? '-模拟' : '') + '.xlsx',
        )
      } else {
        const file = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail())))
        download(file, base + '-气泡图.png')
      }
      notify(excel ? '已生成 Excel 报告，含检验表、气泡图和复核记录。' : '已生成气泡图。')
    } catch (e) {
      console.error(e)
      notify('导出失败，请重试或检查浏览器下载设置。')
    } finally {
      setExporting(false)
    }
  }
  return (
    <main
      onDragOver={(e) => {
        e.preventDefault()
        if (!busy && !exporting) setDrop(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrop(false)
        if (e.dataTransfer.files[0]) switchDrawing(e.dataTransfer.files[0])
      }}
    >
      <header>
        <div className="brand">
          <img src="/logo.svg" width="36" height="36" alt="" />
          <h1>微图智检</h1>
          <span>Lite</span>
        </div>
        <div className="file">
          <button onClick={() => setMenu(!menu)} title="切换图纸" disabled={busy || exporting}>
            <FileImage size={17} />
            <span>{drawing?.name || '图纸工作台'}</span>
            {drawing?.sample && <small>示例</small>}
            <ChevronDown size={15} />
          </button>
          {menu && (
            <>
              <div className="scrim" onClick={() => setMenu(false)} />
              <div className="popup">
                <button onClick={() => switchDrawing()}>
                  <ImageIcon size={17} />
                  打开示例原图
                </button>
                <button onClick={() => switchDrawing(undefined, true)}>
                  <RefreshCw size={16} />
                  恢复示例识别结果
                </button>
                <a href="/OB-104.png" download>
                  <FileImage size={16} />
                  下载示例原图
                </a>
              </div>
            </>
          )}
        </div>
        <div className="header-actions">
          <button className="help" title="使用帮助" onClick={() => setHelp(true)}>
            <CircleHelp size={19} />
          </button>
          <button
            className="secondary"
            disabled={busy || exporting}
            onClick={() => input.current?.click()}
          >
            <Upload size={16} />
            导入图纸
          </button>
          <input
            type="file"
            hidden
            ref={input}
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) switchDrawing(file)
            }}
          />
          <button className="primary" disabled={!drawing || busy || exporting} onClick={start}>
            {busy ? <LoaderCircle size={18} className="spin" /> : <Sparkles size={17} />}
            {busy ? '识别中…' : 'AI 智能识别'}
          </button>
        </div>
      </header>
      {drawing ? (
        <div className="workbench">
          <div className="board">
            <Canvas
              image={drawing.image}
              items={items}
              selected={selected}
              onSelect={select}
              onMove={change}
              onAdd={manual}
              onEdit={modify}
              onUndo={undo}
              onRedo={redo}
              canUndo={!!past.current.length && !busy}
              canRedo={!!future.current.length && !busy}
              busy={working}
              cancel={() => task.current?.abort()}
            />
            <div className="info-bar">
              <button onClick={() => setHelp(true)} title="识别设置与使用说明">
                <i className={engine?.ready ? 'online' : ''} />
                {engine?.local ? <Cpu size={15} /> : <Cloud size={15} />}
                {engine?.ready
                  ? (engine.local ? '本地模型' : '远程模型') + ' · ' + engine.model
                  : '模型未就绪'}
              </button>
              <i className="line" />
              <span>{busy ? '识别中' : source}</span>
              <div className="pixels">
                {drawing.image.naturalWidth} × {drawing.image.naturalHeight} px
              </div>
            </div>
          </div>
          <div className="inspector" inert={busy}>
            <Table
              items={items}
              selected={selected}
              choose={select}
              edit={modify}
              measure={measure}
              notify={notify}
              source={source}
              imageExport={() => output(false)}
              excelExport={() => output(true)}
              exporting={exporting}
              busy={busy}
              sample={drawing.sample}
              simulated={simulated}
              fill={simulate}
              clear={() =>
                change(
                  items.map((it) => ({ ...it, measured: it.measured.map(() => null) })),
                  false,
                )
              }
            />
          </div>
        </div>
      ) : (
        <div className="empty">{startupError || '正在加载图纸…'}</div>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <button title="关闭提示" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {drop && (
        <div className="drop">
          <Upload size={32} />
          松开以导入图纸
        </div>
      )}
      {help && (
        <Modal title="使用微图智检 Lite" close={() => setHelp(false)}>
          <div className="guide">
            <p>
              <ScanLine />
              <span>
                <strong>识别图纸</strong>
                初始画面展示样图上次的真实识别结果。选择「打开示例原图」或导入一张 PNG、JPG、WebP（至多
                16 MB），点击「AI 智能识别」重新计算。
              </span>
            </p>
            <p>
              <Focus />
              <span>
                <strong>检查标注</strong>
                适用于横排毫米尺寸。请逐项核对漏识别、符号与公差。滚轮缩放，拖动气泡移位，选中后可拖动箭头端点。误操作可撤销。
              </span>
            </p>
            <p>
              <MousePointer2 />
              <span>
                <strong>录入实测值</strong>
                点击标准值或铅笔修改项目。输入实测值并按回车。多孔项目可逐孔录入。示例图可从检验项目右上角的「···」填入模拟值。
              </span>
            </p>
            <p>
              <FileSpreadsheet />
              <span>
                <strong>保存结果</strong>下载 PNG 或导出带判定公式的
                Excel。刷新页面会清空更改。教学演示结果需经人工复核。
              </span>
            </p>
          </div>
          <div className="model-info">
            {engine?.ready
              ? engine.local
                ? '本机运行 ' + engine.model + '，图片留在本机内存中。'
                : '当前使用 ' + engine.host + ' 的 ' + engine.model + '，识别时会发送图纸。'
              : '识别服务未就绪。请执行 npm run setup:local，或在 .env 中设置视觉接口并重启服务。'}
          </div>
        </Modal>
      )}
      {confirm && (
        <Modal title={confirm.title} close={() => setConfirm(undefined)}>
          <p>{confirm.body}</p>
          <footer className="actions">
            <button className="secondary" onClick={() => setConfirm(undefined)}>
              取消
            </button>
            <button
              className="primary"
              onClick={() => {
                setConfirm(undefined)
                confirm.run()
              }}
            >
              <Check size={17} />
              {confirm.action}
            </button>
          </footer>
        </Modal>
      )}
      {edit && (
        <Editor
          item={edit.item}
          adding={edit.adding}
          no={edit.adding ? items.length + 1 : items.indexOf(edit.item) + 1}
          close={() => setEdit(undefined)}
          save={(item) => {
            change(edit.adding ? [...items, item] : items.map((it) => (it.uid === item.uid ? item : it)))
            select(item.uid)
            setEdit(undefined)
          }}
          remove={() => {
            change(items.filter((it) => it.uid !== edit.item.uid))
            select('')
            setEdit(undefined)
          }}
        />
      )}
    </main>
  )
}
