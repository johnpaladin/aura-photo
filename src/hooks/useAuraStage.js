import { useCallback, useEffect, useRef, useState } from 'react'
import { AuraRenderer, drawCover } from '../lib/auraRenderer.js'
import { PersonMaskReader, loadSegmenter } from '../lib/segmenter.js'
import { applyFilmTone, applyGrain, applyVignette } from '../lib/film.js'

// 分割跑 ~22fps，畫面仍以 60fps 重繪。
// 光暈的漸層是隨時間流動的，所以即使 mask 沒更新，畫面依然是活的——
// 這是讓中階手機也順的關鍵：貴的東西少做，便宜的東西照常做。
const SEG_INTERVAL_MS = 45

// 推論前先把來源降採樣成正方形。兩個理由，缺一不可：
//
//  1. 對齊：畫面是置中裁切成正方形的，若直接餵 16:9 原始影像，
//     mask 會是 16:9 卻被當成正方形取樣，光暈會水平錯位。
//  2. 效能：MediaPipe 的 mask 輸出尺寸等於輸入尺寸，而 getAsFloat32Array()
//     是一次 GPU→CPU 回讀。1280x720 是每幀 3.7MB，256x256 只有 262KB，
//     差 14 倍——這在手機上是順跑與掉幀的差別。
const SEG_SIZE = 256

/**
 * 綁住 requestAnimationFrame 主迴圈：來源 → 分割 → 光暈 → canvas。
 */
export function useAuraStage({ sourceRef, canvasRef, aura, active, mirror = true, size = 640, staticSource = false }) {
  const [modelState, setModelState] = useState('loading') // loading | ready | error
  const [modelError, setModelError] = useState(null)
  const [hasSubject, setHasSubject] = useState(false)

  const rendererRef = useRef(null)
  const auraRef = useRef(aura)
  const mirrorRef = useRef(mirror)

  if (!rendererRef.current) rendererRef.current = new AuraRenderer()
  auraRef.current = aura
  mirrorRef.current = mirror

  useEffect(() => {
    rendererRef.current.setAura(aura)
  }, [aura])

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let raf = 0
    let segmenter = null
    const reader = new PersonMaskReader()
    let lastSeg = 0
    let stamp = 0
    let segCount = 0
    let frame = 0

    const ctx = canvasRef.current?.getContext('2d', { alpha: false })

    const segCanvas = document.createElement('canvas')
    segCanvas.width = segCanvas.height = SEG_SIZE
    const segCtx = segCanvas.getContext('2d', { alpha: false })

    const loop = (now) => {
      if (cancelled) return
      raf = requestAnimationFrame(loop)

      const src = sourceRef.current
      const renderer = rendererRef.current
      if (!ctx || !isSourceReady(src) || !auraRef.current) return

      if (segmenter && now - lastSeg >= SEG_INTERVAL_MS && !(staticSource && segCount > 14)) {
        lastSeg = now
        // MediaPipe 要求 timestamp 嚴格遞增
        stamp = Math.max(stamp + 1, Math.round(now))
        let result = null
        try {
          // 用與畫面完全相同的置中裁切，mask 才會對齊
          drawCover(segCtx, src, SEG_SIZE)
          result = segmenter.segmentForVideo(segCanvas, stamp)
          const mask = reader.read(result)
          if (mask) {
            // 靜態照片不需要漸進平滑，直接收斂
            renderer.updateMask(mask, staticSource ? 1 : 0.35)
            segCount++
            if (segCount === 3) setHasSubject(true)
          }
        } catch {
          // 單幀失敗（例如來源尚未解碼完成）直接跳過，不要中斷迴圈
        } finally {
          result?.close?.()
        }
      }

      renderer.render(ctx, src, size, {
        mirror: mirrorRef.current,
        time: now,
        intensity: 1,
      })

      // 即時預覽也上一層淡底片質感，讓拍照前後的落差不要太大
      frame++
      applyFilmTone(ctx, size, size, { warmth: 0.05, lift: 0.04 })
      applyGrain(ctx, size, size, { opacity: 0.1, scale: 1.6, offset: frame })
      applyVignette(ctx, size, size, { strength: 0.42, inner: 0.5 })
    }

    loadSegmenter()
      .then((s) => {
        if (cancelled) return
        segmenter = s
        setModelState('ready')
      })
      .catch((err) => {
        if (cancelled) return
        setModelError(err)
        setModelState('error')
      })

    raf = requestAnimationFrame(loop)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [active, canvasRef, sourceRef, size, staticSource])

  const capture = useCallback(() => rendererRef.current, [])

  return { modelState, modelError, hasSubject, renderer: rendererRef.current, capture }
}

function isSourceReady(src) {
  if (!src) return false
  if (src instanceof HTMLVideoElement) return src.readyState >= 2 && src.videoWidth > 0
  if (src instanceof HTMLImageElement) return src.complete && src.naturalWidth > 0
  return src.width > 0
}
