import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'

const asset = (p) => `${import.meta.env.BASE_URL}${p}`.replace(/([^:]\/)\/+/g, '$1')

let loading = null

/**
 * 建立（並快取）人物分割器。
 * 用的是 MediaPipe Tasks Vision 的 ImageSegmenter — 舊的
 * @mediapipe/selfie_segmentation 與 tfjs body-pix 都已停止維護。
 */
export function loadSegmenter() {
  if (!loading) {
    loading = (async () => {
      const vision = await FilesetResolver.forVisionTasks(asset('mediapipe/wasm'))
      try {
        return await create(vision, 'GPU')
      } catch {
        // 部分 Android / 舊 iOS 的 WebGL 走不通，退回 CPU 仍可跑
        return await create(vision, 'CPU')
      }
    })().catch((err) => {
      loading = null
      throw err
    })
  }
  return loading
}

function create(vision, delegate) {
  return ImageSegmenter.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: asset('models/selfie_segmenter.tflite'),
      delegate,
    },
    runningMode: 'VIDEO',
    outputCategoryMask: false,
    outputConfidenceMasks: true,
  })
}

/**
 * 把分割結果整理成「人物信心度」的 Float32Array。
 *
 * 模型依版本可能輸出 1 或 2 張 confidence mask，且哪一張是人物並不保證。
 * 這裡用一個很可靠的啟發式自動判斷：自拍畫面的正中央幾乎必然是人，
 * 四個角落幾乎必然是背景。首次判斷後就鎖定，避免逐幀跳動。
 */
export class PersonMaskReader {
  constructor() {
    this.maskIndex = null
    this.inverted = false
  }

  read(result) {
    const masks = result?.confidenceMasks
    if (!masks || masks.length === 0) return null

    if (this.maskIndex === null) {
      this.calibrate(masks)
    }
    const mask = masks[Math.min(this.maskIndex, masks.length - 1)]
    const data = mask.getAsFloat32Array()
    return {
      data,
      width: mask.width,
      height: mask.height,
      inverted: this.inverted,
    }
  }

  calibrate(masks) {
    let best = 0
    let bestScore = -Infinity
    let bestInverted = false

    for (let i = 0; i < masks.length; i++) {
      const m = masks[i]
      const d = m.getAsFloat32Array()
      const center = sampleRegion(d, m.width, m.height, 0.35, 0.25, 0.3, 0.5)
      const corners = sampleCorners(d, m.width, m.height)
      const contrast = center - corners
      if (Math.abs(contrast) > Math.abs(bestScore)) {
        bestScore = contrast
        best = i
        bestInverted = contrast < 0
      }
    }
    this.maskIndex = best
    this.inverted = bestInverted
  }
}

function sampleRegion(data, w, h, fx, fy, fw, fh) {
  const x0 = Math.floor(w * fx)
  const y0 = Math.floor(h * fy)
  const x1 = Math.min(w, Math.floor(w * (fx + fw)))
  const y1 = Math.min(h, Math.floor(h * (fy + fh)))
  let sum = 0
  let n = 0
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      sum += data[y * w + x]
      n++
    }
  }
  return n ? sum / n : 0
}

function sampleCorners(data, w, h) {
  const s = 0.12
  return (
    (sampleRegion(data, w, h, 0, 0, s, s) +
      sampleRegion(data, w, h, 1 - s, 0, s, s) +
      sampleRegion(data, w, h, 0, 1 - s, s, s) +
      sampleRegion(data, w, h, 1 - s, 1 - s, s, s)) /
    4
  )
}
