/**
 * 底片質感：顆粒、暈影、色調。
 *
 * 顆粒用預先產生的雜訊磚重複貼，而不是逐幀跑 Math.random()——
 * 後者在 1080px 上是每幀上百萬次呼叫，手機必掛。
 */

let grainTile = null

function buildGrainTile(size = 256) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  const d = img.data
  for (let i = 0; i < size * size; i++) {
    // 高斯狀分布比均勻分布更像真的底片銀鹽顆粒
    const n = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 255
    const v = 128 + n
    const o = i * 4
    d[o] = d[o + 1] = d[o + 2] = v
    d[o + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}

export function getGrainTile() {
  if (!grainTile) grainTile = buildGrainTile(256)
  return grainTile
}

/** 以 overlay 疊上顆粒。offset 可讓即時預覽的顆粒每幀跳動，更像動態底片。 */
export function applyGrain(ctx, w, h, { opacity = 0.16, scale = 1, offset = 0 } = {}) {
  const tile = getGrainTile()
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = opacity
  const step = tile.width * scale
  const ox = -((offset * 37) % step)
  const oy = -((offset * 53) % step)
  for (let y = oy; y < h; y += step) {
    for (let x = ox; x < w; x += step) {
      ctx.drawImage(tile, x, y, step, step)
    }
  }
  ctx.restore()
}

/** 暗角。寶麗來鏡頭邊緣本來就會掉光，加了整體更像實體照片。 */
export function applyVignette(ctx, w, h, { strength = 0.55, inner = 0.45 } = {}) {
  const cx = w / 2
  const cy = h / 2
  const r = Math.hypot(cx, cy)
  const g = ctx.createRadialGradient(cx, cy, r * inner, cx, cy, r)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, `rgba(6,2,14,${strength})`)
  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

/** 整體上一層極淡的暖色，模擬過期底片的偏色。 */
export function applyFilmTone(ctx, w, h, { warmth = 0.06, lift = 0.05 } = {}) {
  ctx.save()
  ctx.globalCompositeOperation = 'soft-light'
  ctx.fillStyle = `rgba(255, 176, 92, ${warmth})`
  ctx.fillRect(0, 0, w, h)
  // 提黑位，讓暗部發灰——底片不會有純黑
  ctx.globalCompositeOperation = 'lighten'
  ctx.fillStyle = `rgba(38, 22, 58, ${lift})`
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}
