import 'dotenv/config'
import express from 'express'
import sharp from 'sharp'
import { engine, recognize } from './recognize'
import { resolve } from 'node:path'

const app = express()
const port = Number(process.env.PORT || 4187)
app.disable('x-powered-by')
app.use((req, res, next) => {
  const hosts = ['localhost:' + port, '127.0.0.1:' + port]
  if (
    !hosts.includes(req.get('host') || '') ||
    (req.get('origin') && !hosts.includes(req.get('origin')!.replace(/^http:\/\//, '')))
  ) {
    res.sendStatus(403)
    return
  }
  res.set('X-Content-Type-Options', 'nosniff')
  next()
})
app.get('/api/config', (_req, res) => {
  res.set('Cache-Control', 'no-store').json(engine())
})
let busy = false
app.post(
  '/api/recognize',
  express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '16mb' }),
  async (req, res) => {
    if (busy) {
      res.status(429).json({ error: '本地已有识别任务，请稍后重试。' })
      return
    }
    const config = engine()
    if (!config.ready) {
      res
        .status(503)
        .json({
          error: config.local
            ? '本地模型尚未安装，请执行 npm run setup:local。'
            : '请先在 .env 中配置视觉模型。',
        })
      return
    }
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      res.status(400).json({ error: '请上传 PNG、JPEG 或 WebP 图片。' })
      return
    }
    if (!config.local && req.get('X-Confirm-Remote') !== config.host) {
      res.status(400).json({ error: '接口地址已变更，请刷新并确认。' })
      return
    }
    busy = true
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 150_000)
    res.once('close', () => controller.abort())
    try {
      let input: Buffer
      try {
        const source = sharp(req.body, { limitInputPixels: 32_000_000 })
        const metadata = await source.metadata()
        if (!['png', 'jpeg', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1)
          throw new Error()
        input = await source
          .autoOrient()
          .resize({ width: 3400, height: 3400, fit: 'inside', withoutEnlargement: true })
          .flatten({ background: 'white' })
          .png()
          .toBuffer()
      } catch {
        res.status(400).json({ error: '图片损坏、尺寸过大或格式不支持。' })
        return
      }
      res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' })
      const send = (event: object) => {
        if (!res.destroyed) res.write(JSON.stringify(event) + '\n')
      }
      try {
        const result = await recognize(input, (stage) => send({ stage }), controller.signal)
        send({ result })
      } catch (e) {
        send({
          error: controller.signal.aborted
            ? '识别超时，请缩小图片重试。'
            : e instanceof Error && /[\u4e00-\u9fa5]/.test(e.message)
              ? e.message
              : '连接模型失败，请检查本机网络或模型配置。',
        })
      }
      res.end()
    } finally {
      clearTimeout(timer)
      busy = false
    }
  },
)
app.use('/api', ((err, _req, res, _next) => {
  const large = err.status === 413
  res.status(large ? 413 : 400).json({ error: large ? '图纸不能超过 16 MB。' : '请求无效。' })
}) as express.ErrorRequestHandler)
app.use('/api', (_req, res) => {
  res.sendStatus(404)
})
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
} else {
  app.use(express.static(resolve('dist')))
}
app.listen(port, '127.0.0.1', () =>
  console.log('微图智检 Lite  http://127.0.0.1:' + port + '  ' + engine().model),
)
