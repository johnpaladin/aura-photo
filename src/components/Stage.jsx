import { useCallback, useEffect, useRef, useState } from 'react'
import { useCamera } from '../hooks/useCamera.js'
import { useAuraStage } from '../hooks/useAuraStage.js'
import { canvasToBlob, renderPolaroid } from '../lib/polaroid.js'
import { hexOf } from '../lib/palette.js'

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

  const { modelState, hasSubject, renderer } = useAuraStage({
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
      // 輸出不鏡像——否則畫面裡的文字、衣服圖案會左右相反
      const canvas = renderPolaroid(renderer, src, aura, {
        mirror: false,
        time: performance.now(),
      })
      // JPEG 而非 PNG：實測 2.8MB → 307KB，而底片顆粒本來就會蓋掉壓縮痕跡，
      // 肉眼看不出差別。分享到 LINE / IG 時這 9 倍差距很有感。
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92)
      onResult({ blob, url: URL.createObjectURL(blob) })
    } finally {
      setBusy(false)
    }
  }, [aura, busy, onResult, renderer])

  const loading = modelState === 'loading' || (isCamera && camera.state === 'starting')

  return (
    <div className="relative z-10 mx-auto flex min-h-full w-full max-w-md flex-col px-5 py-6">
      <div className="mb-5 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="rounded-full border border-white/15 px-4 py-2 text-sm text-white/70 transition hover:bg-white/10"
        >
          ← 返回
        </button>
        <div className="flex gap-1.5">
          {[aura.top, aura.left, aura.right, aura.core].map((c, i) => (
            <span
              key={i}
              className="h-3 w-3 rounded-full"
              style={{ background: hexOf(c.rgb), boxShadow: `0 0 10px ${hexOf(c.rgb)}` }}
            />
          ))}
        </div>
      </div>

      <div className="relative aspect-square w-full overflow-hidden rounded-[2rem] border border-white/12 bg-black shadow-2xl">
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
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 backdrop-blur-sm">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white/80" />
            <p className="text-sm text-white/60">
              {modelState === 'loading' ? '載入氣場模型…' : '開啟相機…'}
            </p>
          </div>
        )}

        {camera.state === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 px-8 text-center">
            <p className="font-medium text-white">{camera.error?.title}</p>
            <p className="text-sm text-white/60">{camera.error?.message}</p>
            <button
              type="button"
              onClick={camera.start}
              className="mt-3 rounded-full border border-white/25 px-5 py-2 text-sm"
            >
              再試一次
            </button>
          </div>
        )}

        {modelState === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 px-8 text-center">
            <p className="font-medium text-white">模型載入失敗</p>
            <p className="text-sm text-white/60">請確認網路連線後重新整理頁面。</p>
          </div>
        )}
      </div>

      <p className="mt-4 h-5 text-center text-xs text-white/40">
        {active && modelState === 'ready' && !hasSubject
          ? '把臉移到畫面中央，光會自己找上來'
          : '準備好就按下快門'}
      </p>

      <div className="safe-bottom mt-auto flex justify-center pt-6">
        <button
          type="button"
          onClick={handleCapture}
          disabled={!active || modelState !== 'ready' || busy}
          aria-label="拍照"
          className="group relative h-20 w-20 rounded-full border-4 border-white/80 transition active:scale-95 disabled:opacity-30"
        >
          <span
            className="absolute inset-1.5 rounded-full transition group-active:inset-3"
            style={{
              backgroundImage: `linear-gradient(135deg, ${hexOf(aura.top.rgb)}, ${hexOf(aura.core.rgb)})`,
            }}
          />
        </button>
      </div>
    </div>
  )
}
