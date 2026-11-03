import { applyFilmTone, applyGrain, applyVignette } from './film.js'
import { hexOf } from './palette.js'
import { buildDepthLayers } from './depthLayers.js'

/**
 * 高解析輸出。
 * 版面比例參照真實的 Polaroid 600：影像近正方形，下方留一條厚白邊。
 */
export const POLAROID = {
  width: 1200,
  height: 1500,
  pad: 60, // 左右與上方白邊
  get image() {
    return this.width - this.pad * 2 // 1080
  },
  get captionTop() {
    return this.pad + this.image // 1140
  },
}

/**
 * 產生最終的寶麗來照片。
 *
 * @param {AuraRenderer} renderer 已經吃過 mask 的 renderer
 * @param {HTMLVideoElement|HTMLCanvasElement|HTMLImageElement} source 要凍結的來源
 * @param {object} aura buildAura() 的結果
 * @param {object} opts
 * @returns {{ canvas: HTMLCanvasElement, layers: object|null }}
 *   layers 是給結果頁做傾斜視差的分層影像，畫面裡沒有人時為 null。
 */
export function renderPolaroid(renderer, source, aura, opts = {}) {
  // 注意：預覽是鏡像的（自拍直覺），但輸出預設不鏡像——
  // 否則畫面裡的文字、衣服圖案左右都是反的。呼叫端傳 false 即可。
  const { mirror = false, time = 0, showCaption = true } = opts
  const S = POLAROID.image

  // 先在乾淨的離屏 canvas 上做高解析影像
  const photo = document.createElement('canvas')
  photo.width = photo.height = S
  const pctx = photo.getContext('2d')

  renderer.render(pctx, source, S, { mirror, time, intensity: 1.05 })

  applyFilmTone(pctx, S, S)
  applyGrain(pctx, S, S, { opacity: 0.2, scale: 1.35 })
  applyVignette(pctx, S, S, { strength: 0.5, inner: 0.42 })

  // 分層要在加相框之前、用同一張已上完底片質感的影像來拆，
  // 這樣三層疊回去跟存下來的照片是同一個色調，傾斜時不會「換了一張圖」。
  const layers = buildDepthLayers(photo, renderer)

  // 再把影像放進相框
  const out = document.createElement('canvas')
  out.width = POLAROID.width
  out.height = POLAROID.height
  const ctx = out.getContext('2d')

  drawFrameBackground(ctx)
  ctx.drawImage(photo, POLAROID.pad, POLAROID.pad)

  // 影像邊緣的內陰影，讓照片看起來是嵌進相框裡的
  ctx.save()
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'
  ctx.lineWidth = 2
  ctx.strokeRect(POLAROID.pad - 1, POLAROID.pad - 1, S + 2, S + 2)
  ctx.restore()

  if (showCaption) drawCaption(ctx, aura)

  return { canvas: out, layers }
}

function drawFrameBackground(ctx) {
  const { width, height } = POLAROID
  // 不是純白——真實相紙偏暖，而且會有輕微的不均勻
  const g = ctx.createLinearGradient(0, 0, width, height)
  g.addColorStop(0, '#fdfcf8')
  g.addColorStop(0.5, '#f8f6f0')
  g.addColorStop(1, '#f2efe6')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)

  const glare = ctx.createRadialGradient(
    width * 0.25,
    height * 0.08,
    0,
    width * 0.25,
    height * 0.08,
    width * 0.9,
  )
  glare.addColorStop(0, 'rgba(255,255,255,0.6)')
  glare.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glare
  ctx.fillRect(0, 0, width, height)
}

function drawCaption(ctx, aura) {
  const { pad, captionTop, width } = POLAROID
  const { reading } = aura
  const left = pad + 6
  let y = captionTop + 78

  ctx.save()
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = '#2a2333'
  ctx.font =
    '600 52px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif'
  ctx.fillText(reading.title, left, y)

  y += 52
  ctx.fillStyle = '#6f6880'
  ctx.font = '400 30px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif'
  ctx.fillText(reading.subtitle, left, y)

  // 三個色點，對應頭頂 / 兩側 / 核心
  y += 62
  const dots = [aura.top, aura.left, aura.right, aura.core]
  dots.forEach((c, i) => {
    const x = left + 4 + i * 52
    ctx.beginPath()
    ctx.arc(x, y, 17, 0, Math.PI * 2)
    ctx.fillStyle = hexOf(c.rgb)
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.08)'
    ctx.lineWidth = 2
    ctx.stroke()
  })

  // 右下角日期
  ctx.textAlign = 'right'
  ctx.fillStyle = '#9a94a8'
  ctx.font = '400 26px "Courier New", ui-monospace, monospace'
  ctx.fillText(formatStamp(), width - pad - 6, y + 10)

  ctx.restore()
}

function formatStamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`
}

/** canvas → Blob，統一走 PNG 保留光暈的漸層品質。 */
export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('產生圖片失敗'))),
      type,
      quality,
    )
  })
}
