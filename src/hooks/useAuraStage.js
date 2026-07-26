import { useCallback, useEffect, useRef, useState } from 'react'
import { AuraRenderer, drawCover } from '../lib/auraRenderer.js'
import { PersonMaskReader, loadSegmenter } from '../lib/segmenter.js'
import { FaceReader, describeMoment, loadFaceTracker } from '../lib/faceTracker.js'
import { applyFilmTone, applyGrain, applyVignette } from '../lib/film.js'

// 分割跑 ~22fps，畫面仍以 60fps 重繪。
// 光暈的漸層是隨時間流動的，所以即使 mask 沒更新，畫面依然是活的——
// 這是讓中階手機也順的關鍵：貴的東西少做，便宜的東西照常做。
const SEG_INTERVAL_MS = 45

// 臉部偵測實測 11.3ms/幀，是分割（0.8ms）的十四倍，每幀跑會直接毀掉幀率。
// 節流到 10fps 就夠——表情變化的時間尺度是數百毫秒，而錨點與表情係數
// 都在 faceTracker 裡做過 EMA，中間的幀會平順地補上。
const FACE_INTERVAL_MS = 100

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
  const hasFaceRef = useRef(false)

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
    let faceTracker = null
    const reader = new PersonMaskReader()
    const faceReader = new FaceReader()
    let lastSeg = 0
    let lastFace = 0
    let stamp = 0
    let faceStamp = 0
    let segCount = 0
    let faceCount = 0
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

      const wantSeg =
        segmenter && now - lastSeg >= SEG_INTERVAL_MS && !(staticSource && segCount > 14)
      const wantFace =
        faceTracker && now - lastFace >= FACE_INTERVAL_MS && !(staticSource && faceCount > 6)

      // 兩個模型共用同一張置中裁切的降採樣圖，一幀最多只畫一次
      if (wantSeg || wantFace) drawCover(segCtx, src, SEG_SIZE)

      if (wantSeg) {
        lastSeg = now
        // MediaPipe 要求 timestamp 嚴格遞增
        stamp = Math.max(stamp + 1, Math.round(now))
        let result = null
        try {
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

      if (wantFace) {
        lastFace = now
        faceStamp = Math.max(faceStamp + 1, Math.round(now))
        try {
          // 靜態照片直接收斂，不等 EMA 慢慢爬
          const raw = faceTracker.detectForVideo(segCanvas, faceStamp)
          const face = faceReader.read(raw, staticSource ? 1 : undefined)
          renderer.setFace(face)
          faceCount++
          if (face.valid) hasFaceRef.current = true
        } catch {
          // 同上，單幀失敗不中斷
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

    // 臉部模型 3.6MB，比分割模型大十五倍。獨立載入、不擋首屏——
    // 使用者會先看到光暈（用 mask 質心定位），模型好了才無縫接手精準錨點。
    // 失敗也只是降級，不影響主要功能。
    loadFaceTracker()
      .then((f) => {
        if (!cancelled) faceTracker = f
      })
      .catch(() => {})

    raf = requestAnimationFrame(loop)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
  }, [active, canvasRef, sourceRef, size, staticSource])

  /**
   * 讀取「拍攝當下」的表情描述。只有真的偵測到臉才回傳，
   * 否則解讀卡不該憑空多出一段當下狀態。
   */
  const readMoment = useCallback(
    () => (hasFaceRef.current ? describeMoment(rendererRef.current.expr) : null),
    [],
  )

  return { modelState, modelError, hasSubject, renderer: rendererRef.current, readMoment }
}

function isSourceReady(src) {
  if (!src) return false
  if (src instanceof HTMLVideoElement) return src.readyState >= 2 && src.videoWidth > 0
  if (src instanceof HTMLImageElement) return src.complete && src.naturalWidth > 0
  return src.width > 0
}
