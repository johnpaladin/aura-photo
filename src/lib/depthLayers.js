/**
 * 把一張已完成的氣場照拆成「背景 / 人物 / 前景光」三層，給結果頁做視差用。
 *
 * 為什麼可以這樣拆：分割 mask 本來就在 renderer 裡，拍照當下就是現成的深度線索——
 * 人永遠比背景近。不需要深度模型，只要兩層之間有相對位移，大腦就會自己補出立體感。
 *
 * 兩個細節決定效果好不好：
 *
 * 1. 背景要補洞。背景層若直接用原圖，傾斜時人物邊緣會露出「第二個自己」的殘影。
 *    這裡把人物挖掉，再用 push-pull 金字塔把周圍顏色推進洞裡。
 *    補出來的是一團糊，但它只在人物邊緣露出幾個像素，又剛好被光暈蓋住，看不出來。
 *
 * 2. 人物層要羽化。mask 硬切會在邊緣出現一圈銳利剪紙感，立體錯覺立刻破功。
 */
export function buildDepthLayers(photo, renderer) {
  if (!renderer?.hasMask) return null

  const S = photo.width
  const k = S / 1080 // 所有像素參數以 1080 為基準等比縮放

  // 人物 mask 放大到輸出尺寸。silCanvas 是 128px，放大時的雙線性插值本身就是羽化
  const mask = canvas(S)
  const mctx = mask.getContext('2d')
  mctx.imageSmoothingEnabled = true
  mctx.imageSmoothingQuality = 'high'
  mctx.filter = `blur(${2 * k}px)`
  mctx.drawImage(renderer.silCanvas, 0, 0, S, S)
  mctx.filter = 'none'

  // ---- 人物層 ----
  const subject = canvas(S)
  const sctx = subject.getContext('2d')
  sctx.drawImage(photo, 0, 0)
  sctx.globalCompositeOperation = 'destination-in'
  sctx.drawImage(mask, 0, 0)

  // ---- 背景層（挖洞 + 補洞）----
  const bg = canvas(S)
  const bctx = bg.getContext('2d')
  bctx.drawImage(photo, 0, 0)
  // 挖洞用的 mask 要「實心」。分割的信心度通常只有 0.7–0.9，直接拿來挖只會挖掉一半，
  // 傾斜時背景上會留著一個半透明的自己。疊畫幾次把 alpha 推到接近 1（1-(1-a)^n），
  // 並且挖得比人物大一圈，避免邊緣的膚色殘留在背景上。
  const hole = canvas(S)
  const hctx = hole.getContext('2d')
  hctx.filter = `blur(${8 * k}px)`
  for (let i = 0; i < 4; i++) drawScaledAround(hctx, mask, 1.05, renderer, S)
  hctx.filter = 'none'

  bctx.globalCompositeOperation = 'destination-out'
  bctx.drawImage(hole, 0, 0)
  bctx.drawImage(hole, 0, 0)

  // 補洞在 1/4 解析度做就夠：補進去的本來就該是一團柔和的周圍色，
  // 而且只會在人物邊緣露出幾個像素。270² 的 push-pull 在手機上約數毫秒。
  const F = Math.round(S / 4)
  const small = canvas(F)
  const smctx = small.getContext('2d', { willReadFrequently: true })
  smctx.drawImage(bg, 0, 0, F, F)
  const img = smctx.getImageData(0, 0, F, F)
  pushPullFill(img)
  smctx.putImageData(img, 0, 0)

  // destination-over：只填進仍然透明（或半透明）的洞，洞外維持原本的清晰影像
  bctx.globalCompositeOperation = 'destination-over'
  bctx.imageSmoothingEnabled = true
  bctx.imageSmoothingQuality = 'high'
  bctx.drawImage(small, 0, 0, S, S)
  bctx.globalCompositeOperation = 'source-over'

  // ---- 前景光層 ----
  // 只取外圈的擴散光，以低透明度浮在人物前面。它幾乎不改變畫面亮度，
  // 但位移量最大——光「飄在你和照片之間」是整個錯覺裡最有氣場感的一層。
  const glow = canvas(S)
  const gctx = glow.getContext('2d')
  gctx.imageSmoothingEnabled = true
  gctx.imageSmoothingQuality = 'high'
  gctx.drawImage(renderer.outerCanvas, 0, 0, S, S)

  return { background: bg, subject, glow }
}

function canvas(size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return c
}

/** 以人物中心為原點放大 mask（膨脹），而不是以畫面中心——人不一定站在正中間。 */
function drawScaledAround(ctx, src, scale, renderer, S) {
  const M = renderer.silCanvas.width
  const cx = (renderer.stats.cx / M) * S
  const cy = (renderer.stats.cy / M) * S
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)
  ctx.translate(-cx, -cy)
  ctx.drawImage(src, 0, 0)
  ctx.restore()
}

/**
 * Push-pull 補洞：把 alpha 當權重，逐級縮小（push）再逐級放大回填（pull）。
 *
 * 不用 canvas 的 blur 疊幾層來做，是因為 canvas 是 8-bit 預乘 alpha——
 * 洞中央的 alpha 只剩個位數時顏色精度全毀，放大回來會出現一圈圈等高線般的暗環。
 * 這裡全程用浮點數，洞再大都是平滑的漸層。原地改寫 imageData，結果完全不透明。
 */
function pushPullFill(imageData) {
  const { width: W, height: H, data } = imageData

  // 第 0 級：預乘 alpha 的浮點影像
  const levels = []
  let cur = { w: W, h: H, px: new Float32Array(W * H * 4) }
  for (let i = 0; i < W * H; i++) {
    const a = data[i * 4 + 3] / 255
    cur.px[i * 4] = (data[i * 4] / 255) * a
    cur.px[i * 4 + 1] = (data[i * 4 + 1] / 255) * a
    cur.px[i * 4 + 2] = (data[i * 4 + 2] / 255) * a
    cur.px[i * 4 + 3] = a
  }
  levels.push(cur)

  // push：2×2 平均，直到 1×1
  while (cur.w > 1 || cur.h > 1) {
    const w = Math.ceil(cur.w / 2)
    const h = Math.ceil(cur.h / 2)
    const px = new Float32Array(w * h * 4)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let n = 0
        const o = (y * w + x) * 4
        for (let dy = 0; dy < 2; dy++) {
          const sy = y * 2 + dy
          if (sy >= cur.h) continue
          for (let dx = 0; dx < 2; dx++) {
            const sx = x * 2 + dx
            if (sx >= cur.w) continue
            const so = (sy * cur.w + sx) * 4
            px[o] += cur.px[so]
            px[o + 1] += cur.px[so + 1]
            px[o + 2] += cur.px[so + 2]
            px[o + 3] += cur.px[so + 3]
            n++
          }
        }
        px[o] /= n
        px[o + 1] /= n
        px[o + 2] /= n
        px[o + 3] /= n
      }
    }
    cur = { w, h, px }
    levels.push(cur)
  }

  // 最頂層正規化成不透明（整張都是洞時退回中性灰）
  const top = levels[levels.length - 1].px
  if (top[3] > 1e-6) {
    top[0] /= top[3]
    top[1] /= top[3]
    top[2] /= top[3]
  } else {
    top[0] = top[1] = top[2] = 0.2
  }
  top[3] = 1

  // pull：把上一級雙線性放大，墊在這一級「下面」（premultiplied over）
  for (let l = levels.length - 2; l >= 0; l--) {
    const fine = levels[l]
    const coarse = levels[l + 1]
    for (let y = 0; y < fine.h; y++) {
      const cy = Math.min(coarse.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5))
      const y0 = Math.floor(cy)
      const y1 = Math.min(coarse.h - 1, y0 + 1)
      const fy = cy - y0
      for (let x = 0; x < fine.w; x++) {
        const cx = Math.min(coarse.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5))
        const x0 = Math.floor(cx)
        const x1 = Math.min(coarse.w - 1, x0 + 1)
        const fx = cx - x0
        const o = (y * fine.w + x) * 4
        const keep = 1 - fine.px[o + 3]
        if (keep <= 0) continue
        const a = (y0 * coarse.w + x0) * 4
        const b = (y0 * coarse.w + x1) * 4
        const c = (y1 * coarse.w + x0) * 4
        const d = (y1 * coarse.w + x1) * 4
        for (let ch = 0; ch < 4; ch++) {
          const top2 = coarse.px[a + ch] * (1 - fx) + coarse.px[b + ch] * fx
          const bot = coarse.px[c + ch] * (1 - fx) + coarse.px[d + ch] * fx
          fine.px[o + ch] += keep * (top2 * (1 - fy) + bot * fy)
        }
      }
    }
  }

  // 寫回（反預乘）
  const px = levels[0].px
  for (let i = 0; i < W * H; i++) {
    const a = px[i * 4 + 3] || 1
    data[i * 4] = (px[i * 4] / a) * 255
    data[i * 4 + 1] = (px[i * 4 + 1] / a) * 255
    data[i * 4 + 2] = (px[i * 4 + 2] / a) * 255
    data[i * 4 + 3] = 255
  }
}
