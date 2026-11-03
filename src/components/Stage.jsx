import { useCallback, useEffect, useRef, useState } from 'react'
import { useCamera } from '../hooks/useCamera.js'
import { useAuraStage } from '../hooks/useAuraStage.js'
import { canvasToBlob, renderPolaroid } from '../lib/polaroid.js'

const PREVIEW_SIZE = 640

export default function Stage({ aura, mode, imageSrc, onResult, onBack }) {
  const isCamera = mode === 'camera'
  const videoRef = useRef(null)
  const imgRef = useRef(null)
  const canvasRef = useRef(null)
  const sourceRef = useRef(null)
  const [imgReady, setImgReady] = useState(false)
  const [busy, setBusy] = useState(false)

  const camera = useCamera(videoRef)

  useEffect(() => {
    if (isCamera) camera.start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCamera])

  // 上傳模式的來源是 <img>，相機模式是 <video>
  useEffect(() => {
    sourceRef.current = isCamera ? videoRef.current : imgRef.current
  }, [isCamera, imgReady, camera.state])

  const active = isCamera ? camera.state === 'ready' : imgReady

  const { modelState, hasSubject, renderer, readMoment } = useAuraStage({
    sourceRef,
    canvasRef,
    aura,
    active,
    mirror: isCamera, // 自拍預覽鏡像才符合直覺；上傳的照片不動
    size: PREVIEW_SIZE,
    staticSource: !isCamera,
  })

  const handleCapture = useCallback(async () => {
    const src = sourceRef.current
    if (!src || busy) return
    setBusy(true)
    try {
      // 表情要在凍結前先讀，這才是「按下快門那一刻」的狀態
      const moment = readMoment()
      // 輸出不鏡像——否則畫面裡的文字、衣服圖案會左右相反
      const { canvas, layers } = renderPolaroid(renderer, src, aura, {
        mirror: false,
        time: performance.now(),
      })
      // JPEG 而非 PNG：實測 2.8MB → 307KB，而底片顆粒本來就會蓋掉壓縮痕跡，
      // 肉眼看不出差別。分享到 LINE / IG 時這 9 倍差距很有感。
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92)
      onResult({ blob, url: URL.createObjectURL(blob), moment, layers })
    } finally {
      setBusy(false)
    }
  }, [aura, busy, onResult, readMoment, renderer])

  const loading = modelState === 'loading' || (isCamera && camera.state === 'starting')

  return (
    <div className="animate-rise relative z-10 mx-auto flex min-h-dvh w-full max-w-sm flex-col px-6 py-8">
      <button
        type="button"
        onClick={onBack}
        className="self-start text-xs font-light tracking-[0.25em] text-white/30 transition hover:text-white/60"
      >
        返回
      </button>

      {/* 柔角方框而非圓形：輸出是方的，取景框要跟成品一致才不會所見非所得 */}
      <div className="relative mt-8 aspect-square w-full overflow-hidden rounded-[2.5rem] bg-black/60">
        <canvas
          ref={canvasRef}
          width={PREVIEW_SIZE}
          height={PREVIEW_SIZE}
          className="h-full w-full"
        />

        {/* 來源元素本身不顯示，只當作繪圖的輸入 */}
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="pointer-events-none absolute h-px w-px opacity-0"
        />
        {!isCamera && imageSrc && (
          <img
            ref={imgRef}
            src={imageSrc}
            alt=""
            onLoad={() => setImgReady(true)}
            className="pointer-events-none absolute h-px w-px opacity-0"
          />
        )}

        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-[#0a0612]/80">
            <div className="h-6 w-6 animate-spin rounded-full border border-white/10 border-t-white/50" />
            <p className="text-[10px] font-light tracking-[0.3em] text-white/35">
              {modelState === 'loading' ? '載入中' : '開啟相機'}
            </p>
          </div>
        )}

        {camera.state === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0a0612]/90 px-12 text-center">
            <p className="text-sm font-light text-white/85">{camera.error?.title}</p>
            <p className="text-xs leading-loose font-light text-white/40">
              {camera.error?.message}
            </p>
            <button
              type="button"
              onClick={camera.start}
              className="mt-2 text-xs font-light tracking-[0.25em] text-white/60"
            >
              再試一次
            </button>
          </div>
        )}

        {modelState === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0a0612]/90 px-12 text-center">
            <p className="text-sm font-light text-white/85">模型載入失敗</p>
            <p className="text-xs leading-loose font-light text-white/40">
              請確認網路連線後重新整理。
            </p>
          </div>
        )}
      </div>

      <p className="mt-10 h-4 text-center text-[10px] font-light tracking-[0.25em] text-white/25">
        {active && modelState === 'ready' && !hasSubject ? '把臉移到中央' : ''}
      </p>

      <div className="safe-bottom mt-auto flex justify-center pt-10">
        <button
          type="button"
          onClick={handleCapture}
          disabled={!active || modelState !== 'ready' || busy}
          aria-label="拍照"
          className="group relative h-16 w-16 rounded-full border border-white/40 transition duration-500 hover:border-white/70 disabled:border-white/12"
        >
          <span className="absolute inset-[5px] rounded-full bg-white/85 transition duration-300 group-active:inset-[9px] group-disabled:bg-white/15" />
        </button>
      </div>
    </div>
  )
}
