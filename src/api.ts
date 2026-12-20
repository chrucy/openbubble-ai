import type { Engine, Recognition } from './inspection'

export async function runVision(
  image: Blob,
  engine: Engine,
  onProgress: (stage: string) => void,
  signal: AbortSignal,
): Promise<Recognition> {
  const res = await fetch('/api/recognize', {
    method: 'POST',
    signal,
    body: image,
    headers: engine.local ? {} : { 'X-Confirm-Remote': engine.host! },
  })
  if (!res.ok) throw new Error((await res.json()).error || '识别失败，请重试。')
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    pending += value
    const lines = pending.split('\n')
    pending = lines.pop()!
    for (const line of lines) {
      const event = JSON.parse(line)
      if (event.stage) onProgress(event.stage)
      if (event.error) throw new Error(event.error)
      if (event.result) return event.result
    }
  }
  throw new Error('识别连接中断，请重试。')
}

export async function loadImage(blob: Blob) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type))
    throw new Error('请选择 PNG、JPG 或 WebP 图片。')
  if (blob.size > 16 * 1024 * 1024) throw new Error('请选择 16 MB 以内的图片。')
  const image = new Image()
  image.src = URL.createObjectURL(blob)
  try {
    await image.decode()
  } catch {
    URL.revokeObjectURL(image.src)
    throw new Error('无法读取图片，请检查文件。')
  }
  const { naturalHeight: h, naturalWidth: w } = image
  if (w * h > 32_000_000 || Math.min(h, w) < 80) {
    URL.revokeObjectURL(image.src)
    throw new Error('图片短边需至少 80 像素，总像素不超过 3200 万。')
  }
  return image
}
export function download(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.download = filename
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
