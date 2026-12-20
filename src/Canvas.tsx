import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import {
  MousePointer2,
  Hand,
  CirclePlus,
  Undo2,
  Redo2,
  Minus,
  Plus,
  Maximize,
  Eye,
  EyeOff,
  ScanLine,
} from 'lucide-react'
import type { Item, Point } from './inspection'
import { arrow, blue, clamp, norm, px } from './geometry'

interface Props {
  image: HTMLImageElement
  items: Item[]
  selected: string
  onSelect: (uid: string) => void
  onMove: (items: Item[]) => void
  onAdd: (tip: Point) => void
  onEdit: (uid: string) => void
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
  busy: string
  cancel: () => void
}
type Mode = 'select' | 'pan' | 'add'
type Gesture = { start: Point; origin: Point; uid?: string; field?: 'center' | 'tip'; moved?: boolean }

export default function Canvas({
  image,
  items,
  selected,
  onSelect,
  onMove,
  onAdd,
  onEdit,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  busy,
  cancel,
}: Props) {
  const [scale, setScale] = useState(1)
  const [mode, setMode] = useState<Mode>('select')
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [visible, show] = useState(true)
  const [viewport, setViewport] = useState({ w: 1, h: 1 })
  const [preview, setPreview] = useState<Item[] | null>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const drag = useRef<Gesture | null>(null)
  const space = useRef(false)
  const svg = useRef<SVGSVGElement>(null)
  const size = { w: image.naturalWidth, h: image.naturalHeight }
  const fit = Math.min(
    (viewport.w - (viewport.w < 650 ? 26 : 76)) / size.w,
    (viewport.h - (viewport.h < 490 ? 36 : 76)) / size.h,
  )
  const ratio = Math.max(0.001, fit * scale)
  function fitView() {
    setScale(1)
    setPan({ x: 0, y: 0 })
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setViewport({ w: entry.contentRect.width, h: entry.contentRect.height }),
    )
    observer.observe(wrap.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!busy) {
      show(true)
      setMode('select')
      fitView()
    }
  }, [busy, image])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        document.querySelector('dialog[open]') ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)
      )
        return
      if (e.key === 'Escape') {
        setMode('select')
        setPreview(null)
        drag.current = null
        onSelect('')
      }
      if (e.code === 'Space' && (e.target as HTMLElement).tagName !== 'BUTTON') {
        e.preventDefault()
        space.current = true
      }
      if (e.key.toLowerCase() === 'v') setMode('select')
      if (e.key.toLowerCase() === 'h') setMode('pan')
    }
    const up = () => {
      space.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', up)
    }
  }, [onSelect])
  function limitPan(p: Point, s = scale) {
    const x = Math.max(0, (viewport.w + size.w * fit * s) / 2 - 95)
    const y = Math.max(0, (viewport.h + size.h * fit * s) / 2 - 95)
    return { x: clamp(p.x, -x, x), y: clamp(p.y, -y, y) }
  }
  function zoom(target: number, about = { x: 0, y: 0 }) {
    const s = clamp(target, 0.5, 5)
    setPan(
      limitPan(
        { x: about.x + ((pan.x - about.x) * s) / scale, y: about.y + ((pan.y - about.y) * s) / scale },
        s,
      ),
    )
    setScale(s)
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (busy || e.button === 2 || !e.isPrimary) return
    const start = { x: e.clientX, y: e.clientY }
    const target = (e.target as Element).closest<SVGGElement>('[data-uid]')
    if (mode !== 'pan' && !space.current && e.button !== 1) {
      if (mode === 'add') {
        const rect = svg.current!.getBoundingClientRect()
        const tip = { x: (start.x - rect.left) / rect.width, y: (start.y - rect.top) / rect.height }
        if (tip.x < 0 || tip.x > 1 || tip.y < 0 || tip.y > 1) return
        onAdd(tip)
        setMode('select')
        return
      }
      if (target) {
        const item = items.find((i) => i.uid === target.dataset.uid)!
        onSelect(item.uid)
        if (e.detail === 2) {
          onEdit(item.uid)
          return
        }
        const field = (e.target as Element).hasAttribute('data-tip') ? 'tip' : 'center'
        drag.current = { start, origin: px(item[field], size), uid: item.uid, field }
        e.currentTarget.setPointerCapture(e.pointerId)
        return
      }
      onSelect('')
    }
    drag.current = { start, origin: pan }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = drag.current
    if (!g || !e.isPrimary) return
    const dx = e.clientX - g.start.x,
      dy = e.clientY - g.start.y
    if (Math.hypot(dx, dy) < 2 && !g.moved) return
    g.moved = true
    if (!g.uid) {
      setPan(limitPan({ x: g.origin.x + dx, y: g.origin.y + dy }))
      return
    }
    setPreview(
      items.map((item) => {
        if (item.uid !== g.uid) return item
        const margin = g.field === 'center' ? arrow(item, size).r * 1.1 : 0
        return {
          ...item,
          [g.field!]: norm(
            {
              x: clamp(g.origin.x + dx / ratio, margin, size.w - margin),
              y: clamp(g.origin.y + dy / ratio, margin, size.h - margin),
            },
            size,
          ),
        }
      }),
    )
  }
  function finish(save: boolean) {
    if (save && preview && drag.current?.uid) onMove(preview)
    drag.current = null
    setPreview(null)
  }
  return (
    <div className="workspace">
      <div className="tools">
        <div className="tools-group">
          <button
            title="选择 (V)"
            className={mode === 'select' ? 'active' : ''}
            onClick={() => setMode('select')}
          >
            <MousePointer2 size={18} />
          </button>
          <button
            title="平移 (H)"
            className={mode === 'pan' ? 'active' : ''}
            onClick={() => setMode('pan')}
          >
            <Hand size={18} />
          </button>
          <i />
          <button
            title="添加气泡"
            className={mode === 'add' ? 'active icon-text' : 'icon-text'}
            onClick={() => {
              show(true)
              setMode(mode === 'add' ? 'select' : 'add')
            }}
          >
            <CirclePlus size={18} />
            <span>添加气泡</span>
          </button>
          <i />
          <button title="撤销" disabled={!canUndo} onClick={onUndo}>
            <Undo2 size={18} />
          </button>
          <button title="重做" disabled={!canRedo} onClick={onRedo}>
            <Redo2 size={18} />
          </button>
          <i />
          <button
            title={visible ? '隐藏气泡' : '显示气泡'}
            onClick={() => {
              show(!visible)
              setMode('select')
            }}
          >
            {visible ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
        </div>
        <div className="tools-group zoom">
          <button title="缩小" disabled={scale <= 0.5} onClick={() => zoom(scale / 1.2)}>
            <Minus size={17} />
          </button>
          <button className="zoom-number" title="重置缩放" onClick={fitView}>
            {Math.round(scale * 100)}%
          </button>
          <button title="放大" disabled={scale >= 5} onClick={() => zoom(scale * 1.2)}>
            <Plus size={17} />
          </button>
          <i />
          <button title="适合窗口" onClick={fitView}>
            <Maximize size={17} />
          </button>
        </div>
      </div>
      <div
        ref={wrap}
        className={'stage ' + mode}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={() => finish(true)}
        onPointerCancel={() => finish(false)}
        onWheel={(e) => {
          if (busy || e.ctrlKey) return
          const area = wrap.current!.getBoundingClientRect()
          zoom(scale * Math.exp(clamp(-e.deltaY * 0.0025, -0.2, 0.2)), {
            x: e.clientX - area.left - viewport.w / 2,
            y: e.clientY - area.top - viewport.h / 2,
          })
        }}
      >
        <div
          className="paper"
          style={{
            width: size.w * ratio,
            height: size.h * ratio,
            transform: 'translate(' + pan.x + 'px,' + pan.y + 'px)',
          }}
        >
          <img src={image.src} alt="当前机械图纸" draggable={false} />
          <svg viewBox={'0 0 ' + size.w + ' ' + size.h} ref={svg} aria-label="图纸气泡">
            {visible &&
              !busy &&
              (preview || items).map((it, i) => {
                const { c, p, r, visible: leader, back, triangle } = arrow(it, size)
                const active = selected === it.uid
                return (
                  <g
                    key={it.uid}
                    className="bubble"
                    data-uid={it.uid}
                    role="button"
                    aria-label={'气泡 ' + (i + 1)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onEdit(it.uid)
                      if (e.key === ' ') onSelect(it.uid)
                    }}
                  >
                    <title>{i + 1 + ' · ' + (it.raw || '手动标注')}</title>
                    {leader && (
                      <>
                        <line
                          x1={c.x}
                          y1={c.y}
                          x2={back.x}
                          y2={back.y}
                          stroke={blue}
                          strokeWidth={r * 0.105}
                        />
                        <polygon fill={blue} points={triangle.map((q) => q.x + ',' + q.y).join(' ')} />
                      </>
                    )}
                    {active && <circle cx={c.x} cy={c.y} r={1.38 * r} fill={blue} opacity=".14" />}
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={r}
                      fill={active ? blue : 'white'}
                      stroke={blue}
                      strokeWidth={r * 0.12}
                    />
                    <text
                      x={c.x}
                      y={c.y + 0.37 * r}
                      fontSize={r * (i >= 99 ? 0.78 : 1.06)}
                      fontWeight={700}
                      textAnchor="middle"
                      fill={active ? 'white' : blue}
                    >
                      {i + 1}
                    </text>
                    {active && (
                      <circle
                        data-tip
                        cx={p.x}
                        cy={p.y}
                        r={0.28 * r}
                        fill="white"
                        stroke={blue}
                        strokeWidth={r * 0.1}
                      />
                    )}
                  </g>
                )
              })}
          </svg>
          {busy && <div className="scanner" />}
        </div>
        {mode === 'add' && <div className="hint">点击图上的尺寸，放置箭头 · Esc 取消</div>}
        {!visible && (
          <button className="hint" onPointerDown={(e) => e.stopPropagation()} onClick={() => show(true)}>
            已隐藏气泡 · 点击显示
          </button>
        )}
        {busy && (
          <div className="progress">
            <ScanLine size={21} />
            {busy}
            <button onClick={cancel}>取消</button>
          </div>
        )}
      </div>
    </div>
  )
}
