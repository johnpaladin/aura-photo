import { rgbaOf } from './palette.js'

/**
 * 氣場渲染管線。
 *
 * 三個關鍵設計，直接決定成品品質與手機效能：
 *
 * 1. 不摳圖。真實 AuraCam 6000 是雙重曝光，彩色光是「疊在人身上」的，
 *    不是墊在背後。所以我們永遠畫完整畫面，mask 只用來生成光暈的形狀。
 *    好處是髮絲邊緣自然發光，而且 mask 精度差一點根本看不出來。
 *
 * 2. 低解析度算光，高解析度畫人。光暈只在 128×128 的離屏 canvas 上模糊，
 *    再放大貼回主畫面。放大時的雙線性插值等於免費的額外平滑——
 *    效果更柔，而且比在 720p 上跑 blur 快一個數量級。
 *
 * 3. mask 做時間平滑（EMA）。逐幀分割的邊界每幀都在跳，
 *    不平滑的話光環會肉眼可見地頻閃，質感直接掉一個檔次。
 */

const M = 128 // 光暈計算解析度

function makeCanvas(size) {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  return c
}

export class AuraRenderer {
  constructor() {
    this.smooth = new Float32Array(M * M)
    this.hasMask = false

    this.silCanvas = makeCanvas(M)
    this.silCtx = this.silCanvas.getContext('2d', { willReadFrequently: false })
    this.colorCanvas = makeCanvas(M)
    this.colorCtx = this.colorCanvas.getContext('2d')
    this.innerCanvas = makeCanvas(M)
    this.innerCtx = this.innerCanvas.getContext('2d')
    this.outerCanvas = makeCanvas(M)
    this.outerCtx = this.outerCanvas.getContext('2d')

    this.silImage = this.silCtx.createImageData(M, M)

    // 測光用的極小 canvas。16x16 只有 256 個像素，readback 成本可忽略
    this.meterCanvas = makeCanvas(16)
    this.meterCtx = this.meterCanvas.getContext('2d', { alpha: false, willReadFrequently: true })
    this.sceneLum = 128
    this.meterTick = 0

    // 人物位置統計，同樣做平滑，讓光暈跟著人移動但不抖
    this.stats = { cx: M / 2, cy: M / 2, topY: M * 0.25, spread: M * 0.3 }
    this.aura = null

    // 臉部錨點與表情。抓不到臉時為 null，drawColorField 會退回 mask 質心定位。
    this.face = null
    this.expr = { joy: 0, tension: 0, alert: 0, open: 0, calm: 0 }
  }

  setAura(aura) {
    this.aura = aura
  }

  /** @param {{anchors: object|null, expression: object, valid: boolean}} face */
  setFace(face) {
    this.face = face?.anchors ?? null
    if (face?.expression) this.expr = face.expression
  }

  /**
   * 把新的分割結果混進平滑後的 mask。
   * alpha 越小越穩定但越遲鈍；0.35 在「跟得上動作」與「不閃」之間是好平衡。
   */
  updateMask(mask, alpha = 0.35) {
    if (!mask) return
    const { data, width, height, inverted } = mask
    const smooth = this.smooth
    const inv = 1 - alpha

    for (let y = 0; y < M; y++) {
      const sy = Math.min(height - 1, ((y * height) / M) | 0)
      const rowSrc = sy * width
      const rowDst = y * M
      for (let x = 0; x < M; x++) {
        const sx = Math.min(width - 1, ((x * width) / M) | 0)
        let v = data[rowSrc + sx]
        if (inverted) v = 1 - v
        const i = rowDst + x
        smooth[i] = this.hasMask ? smooth[i] * inv + v * alpha : v
      }
    }
    this.hasMask = true
    this.computeStats()
  }

  /** 由平滑後的 mask 找出人物中心與頭頂位置。 */
  computeStats() {
    const smooth = this.smooth
    let mass = 0
    let sx = 0
    let sy = 0
    let topY = M
    let found = false

    for (let y = 0; y < M; y++) {
      let rowMass = 0
      const row = y * M
      for (let x = 0; x < M; x++) {
        const v = smooth[row + x]
        if (v > 0.45) {
          rowMass += v
          mass += v
          sx += x * v
          sy += y * v
        }
      }
      // 需要一整排都有足夠質量才算頭頂，避免雜訊拉高
      if (!found && rowMass > M * 0.035) {
        topY = y
        found = true
      }
    }

    if (mass < 40) return // 畫面裡沒人，維持上一次的位置

    const cx = sx / mass
    const cy = sy / mass
    const spread = Math.max(M * 0.18, Math.sqrt(mass) * 0.75)
    const k = 0.12 // 位置的平滑係數，比 mask 更慢，避免光暈甩動

    const s = this.stats
    s.cx += (cx - s.cx) * k
    s.cy += (cy - s.cy) * k
    s.topY += (topY - s.topY) * k
    s.spread += (spread - s.spread) * k
  }

  /** 把平滑後的 mask 畫成剪影（白色，alpha = 信心度）。 */
  drawSilhouette() {
    const px = this.silImage.data
    const smooth = this.smooth
    for (let i = 0; i < M * M; i++) {
      const a = smooth[i]
      const o = i * 4
      px[o] = 255
      px[o + 1] = 255
      px[o + 2] = 255
      px[o + 3] = a > 0.02 ? Math.min(255, a * 255) : 0
    }
    this.silCtx.putImageData(this.silImage, 0, 0)
  }

  /**
   * 畫出彩色能量場。
   * 位置全部相對於人物中心與頭頂，所以光會跟著人走。
   * time 只影響流動與亮度，不影響選色——色盤是由生日決定的。
   */
  drawColorField(time) {
    const ctx = this.colorCtx
    const { top, left, right, core } = this.aura
    const e = this.expr

    // 表情不改變色盤（那是生日決定的），只改變光的「行為」：
    // 範圍大小、哪一區主導、脈動快慢。
    const expand = 1 + e.joy * 0.28 - e.tension * 0.22
    const speed = 1 + e.tension * 0.9 + e.open * 0.5 - e.calm * 0.55
    const amp = 0.16 + e.open * 0.22
    const gainTop = 1 + e.alert * 0.55 - e.calm * 0.15
    const gainSide = 1 + e.joy * 0.3 - e.calm * 0.2
    const gainCore = 1 + e.tension * 0.45 + e.joy * 0.18

    const t = time * 0.00035 * speed
    const wob = (phase, a) => Math.sin(t + phase) * a
    const pulse = (phase) => 1 - amp + Math.sin(t * 1.7 + phase) * amp

    ctx.clearRect(0, 0, M, M)
    ctx.globalCompositeOperation = 'lighter'

    const blob = (x, y, r, rgb, strength) => {
      const rr = Math.max(4, r * expand)
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr)
      g.addColorStop(0, rgbaOf(rgb, 0.95 * strength))
      g.addColorStop(0.45, rgbaOf(rgb, 0.5 * strength))
      g.addColorStop(1, rgbaOf(rgb, 0))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, M, M)
    }

    if (this.face) {
      // 有臉：把每一區錨到真正的解剖位置，而不是用質心猜
      const f = this.face
      const fw = Math.max(M * 0.12, f.faceW * M)
      // 沿著眼睛連線的方向擺左右兩區，歪頭時整片光會跟著轉
      const sx = Math.cos(f.roll)
      const sy = Math.sin(f.roll)
      const px = (p) => p.x * M
      const py = (p) => p.y * M
      // 左右兩區錨在頸肩高度而非眼睛高度。錨在眼睛時，緊裁切的人像
      // 會因為眼睛位置很高，讓兩側的光溢進頭頂區、把頂輪的顏色蓋掉。
      const sideX = px(f.throat)
      const sideY = py(f.throat)

      blob(px(f.crown) + wob(0, 3), py(f.crown) + wob(1.1, 3), fw * 1.95, top.rgb, pulse(0) * gainTop)
      blob(sideX - sx * fw * 1.35 + wob(2.2, 4), sideY - sy * fw * 1.35 + wob(0.6, 3), fw * 1.45, left.rgb, pulse(1.4) * gainSide)
      blob(sideX + sx * fw * 1.35 + wob(4.0, 4), sideY + sy * fw * 1.35 + wob(3.1, 3), fw * 1.45, right.rgb, pulse(2.8) * gainSide)
      blob(px(f.heart), py(f.heart), fw * 1.35, core.rgb, pulse(4.2) * 0.9 * gainCore)
    } else {
      // 沒抓到臉（轉頭、遮擋、上傳的非人像）：退回原本的 mask 質心定位
      const { cx, cy, topY, spread } = this.stats
      blob(cx + wob(0, 5), topY - spread * 0.42 + wob(1.1, 4), spread * 2.0, top.rgb, pulse(0) * gainTop)
      blob(cx - spread * 1.05 + wob(2.2, 6), cy + wob(0.6, 5), spread * 1.5, left.rgb, pulse(1.4) * gainSide)
      blob(cx + spread * 1.05 + wob(4.0, 6), cy + wob(3.1, 5), spread * 1.5, right.rgb, pulse(2.8) * gainSide)
      blob(cx, cy + spread * 0.25, spread * 1.0, core.rgb, pulse(4.2) * 0.9 * gainCore)
    }

    ctx.globalCompositeOperation = 'source-over'
  }

  /**
   * 組出兩層光暈：
   *   inner — 貼身的鋒利邊緣光，負責髮絲與肩線的發光感
   *   outer — 大範圍擴散的能量場，負責整體氛圍
   */
  buildGlow(time) {
    if (!this.aura || !this.hasMask) return

    this.drawSilhouette()
    this.drawColorField(time)

    this.composeLayer(this.innerCtx, {
      blur: 7,
      dilate: 1.04,
      erodeAlpha: 0.82,
      erodeScale: 0.965,
      erodeBlur: 5,
    })
    this.composeLayer(this.outerCtx, {
      blur: 22,
      dilate: 1.18,
      // 挖得比 inner 更保守，但仍需夠強——實測若低於 0.65，
      // 臉部亮度會被拉高 5 成以上，膚色高光直接過曝
      erodeAlpha: 0.68,
      erodeScale: 0.99,
      erodeBlur: 16,
    })
  }

  composeLayer(ctx, { blur, dilate, erodeAlpha, erodeScale, erodeBlur }) {
    ctx.clearRect(0, 0, M, M)
    ctx.globalCompositeOperation = 'source-over'

    // 放大一點再模糊 = 膨脹，讓光溢出輪廓之外
    ctx.filter = `blur(${blur}px)`
    drawScaled(ctx, this.silCanvas, dilate)
    ctx.filter = 'none'

    // 用剪影本身挖掉中央，光才會是「環」而不是把臉整片糊掉
    ctx.globalCompositeOperation = 'destination-out'
    ctx.globalAlpha = erodeAlpha
    ctx.filter = `blur(${erodeBlur}px)`
    drawScaled(ctx, this.silCanvas, erodeScale)
    ctx.filter = 'none'
    ctx.globalAlpha = 1

    // 把形狀染上顏色
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(this.colorCanvas, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
  }

  /**
   * 把一幀畫到目標 context。
   * size 是正方形邊長；即時預覽與高解析輸出走的是同一條路徑，
   * 差別只在 size 與後續的顆粒 / 邊框處理。
   */
  render(ctx, video, size, { mirror = true, time = 0, intensity = 1, exposure = null } = {}) {
    ctx.save()
    ctx.clearRect(0, 0, size, size)

    // 1. 完整畫面（不摳圖）
    ctx.save()
    if (mirror) {
      ctx.translate(size, 0)
      ctx.scale(-1, 1)
    }
    drawCover(ctx, video, size)
    ctx.restore()

    if (!this.aura || !this.hasMask) {
      ctx.restore()
      return
    }

    // 2. 壓暗基礎曝光，替光暈讓出空間。
    //
    // screen 混合是 1-(1-a)(1-b)：底圖越亮，能加上去的光越少。
    // 實測不壓曝光時，亮背景（220）的光環強度只有暗背景（40）的六分之一——
    // 對著白牆或窗邊自拍等於拍不出東西。
    //
    // 壓暗同時也更接近真實：AuraCam 是雙重曝光，基礎曝光本來就被壓過，
    // 所以真實氣場照都偏暗調。後續 applyFilmTone 會把黑位提回來。
    const ev = exposure ?? this.measureExposure(video)
    if (ev < 1) {
      const v = Math.round(255 * ev)
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = `rgb(${v}, ${v}, ${v})`
      ctx.fillRect(0, 0, size, size)
      ctx.globalCompositeOperation = 'source-over'
    }

    this.buildGlow(time)

    // 3. 光暈以 screen 疊加。mask 是在未鏡像的空間算的，
    //    所以要套用跟影像完全一樣的鏡像變換才會對齊。
    ctx.save()
    if (mirror) {
      ctx.translate(size, 0)
      ctx.scale(-1, 1)
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.9 * intensity
    ctx.drawImage(this.outerCanvas, 0, 0, size, size)
    ctx.globalAlpha = 0.85 * intensity
    ctx.drawImage(this.innerCanvas, 0, 0, size, size)
    ctx.restore()

    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.restore()
  }
}

/**
 * 自動曝光。
 *
 * 固定壓暗解決不了問題：暗場景會被壓爛，亮場景又壓得不夠。
 * 這裡量測畫面平均亮度後動態決定要讓出多少空間——
 * 暗場景幾乎不動（0.97），大逆光才壓到 0.62。
 */
AuraRenderer.prototype.measureExposure = function (source) {
  // 每 12 幀量一次就夠。光線變化遠比 60fps 慢，而 getImageData 是同步回讀。
  if (this.meterTick++ % 12 === 0) {
    drawCover(this.meterCtx, source, 16)
    const d = this.meterCtx.getImageData(0, 0, 16, 16).data
    let sum = 0
    for (let i = 0; i < d.length; i += 4) {
      sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    }
    const lum = sum / (d.length / 4)
    // 平滑，避免有人走過或燈閃一下就整個畫面跳一階曝光
    this.sceneLum += (lum - this.sceneLum) * 0.25
  }

  const t = Math.min(1, Math.max(0, (this.sceneLum - 90) / 110))
  return 0.97 - t * 0.35
}

function drawScaled(ctx, src, scale) {
  const size = ctx.canvas.width
  const w = size * scale
  const off = (size - w) / 2
  ctx.drawImage(src, off, off, w, w)
}

/**
 * 把任意比例的影像置中裁切成正方形（等同 CSS object-fit: cover）。
 *
 * 注意屬性順序：<img> 的 .width 是「渲染後的 CSS 寬度」，不是原始尺寸。
 * 來源元素在 DOM 裡是被縮到 1px 隱藏的，讀 .width 只會拿到 1，
 * 整張圖會變成左上角一個像素被拉滿畫面。一定要優先讀 naturalWidth。
 */
export function drawCover(ctx, source, size) {
  const sw = source.videoWidth || source.naturalWidth || source.width
  const sh = source.videoHeight || source.naturalHeight || source.height
  if (!sw || !sh) return
  const side = Math.min(sw, sh)
  const sx = (sw - side) / 2
  const sy = (sh - side) / 2
  ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size)
}
