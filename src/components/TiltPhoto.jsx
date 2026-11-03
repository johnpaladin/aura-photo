import { useEffect, useRef } from 'react'
import { POLAROID } from '../lib/polaroid.js'
import { useTilt } from '../hooks/useTilt.js'

/**
 * 會隨觀看角度改變的氣場照。
 *
 * 錯覺來自「窗戶」：相框是螢幕所在的平面，照片內容在相框後方。
 * 從不同角度看窗戶，越遠的東西相對窗框位移越大——
 *
 *   背景      在最後面，位移最大，方向跟視線一致
 *   人物      略在相框後面，位移小
 *   前景光    浮在相框前面，往反方向位移
 *
 * 三層的位移量不同，大腦就會自動把它們排出前後距離。再加上相框本身微微轉動、
 * 陰影往反方向偏、表面反光跟著角度滑動，三種線索互相印證，立體感才會穩。
 *
 * 底下仍然是存檔用的那張平面 <img>（分層蓋在上面但不吃事件），
 * 所以 iOS 長按照片存圖照常可用。
 */

// 位移量（佔照片寬度的 %）。正值 = 跟視線同向 = 在相框後面
const DEPTH = { background: 4.2, subject: 1.4, glow: -3.2 }
const OVERSCAN = 1.1 // 分層放大一點，位移時邊緣才不會露出空白
const CARD_ROTATE = 6 // 相框本身最多轉幾度

// 照片在相框裡的位置（%）
const WIN = {
  left: (POLAROID.pad / POLAROID.width) * 100,
  top: (POLAROID.pad / POLAROID.height) * 100,
  width: (POLAROID.image / POLAROID.width) * 100,
  height: (POLAROID.image / POLAROID.height) * 100,
}

const prefersReducedMotion =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function TiltPhoto({ url, layers, glowColor }) {
  const rootRef = useRef(null)
  const cardRef = useRef(null)
  const sheenRef = useRef(null)
  const layerRefs = {
    background: useRef(null),
    subject: useRef(null),
    glow: useRef(null),
  }

  const enabled = !prefersReducedMotion

  // 分層是 canvas 元素本身，直接掛進 DOM，省掉一次編碼成圖檔
  useEffect(() => {
    if (!layers) return
    for (const key of Object.keys(layerRefs)) {
      const host = layerRefs[key].current
      const c = layers[key]
      if (!host || !c) continue
      c.className = 'block h-full w-full'
      host.replaceChildren(c)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers])

  const { source, needsPermission, enable } = useTilt(
    rootRef,
    (x, y) => {
      const card = cardRef.current
      if (!card) return

      card.style.transform = `rotateY(${x * CARD_ROTATE}deg) rotateX(${y * CARD_ROTATE}deg)`
      // 光源固定在上方，相框轉動時投影往反方向跑
      card.style.boxShadow = `${-x * 18}px ${30 + y * 14}px 90px -30px ${glowColor}66`

      for (const key of Object.keys(DEPTH)) {
        const el = layerRefs[key].current
        if (!el) continue
        const d = DEPTH[key]
        el.style.transform = `translate3d(${-x * d}%, ${y * d}%, 0) scale(${OVERSCAN})`
      }

      // 反光帶：角度越斜越亮，位置跟著滑過整張相紙
      const sheen = sheenRef.current
      if (sheen) {
        sheen.style.backgroundPosition = `${50 + x * 40}% ${50 - y * 40}%`
        sheen.style.opacity = String(0.25 + Math.min(1, Math.hypot(x, y)) * 0.5)
      }
    },
    { enabled },
  )

  return (
    <div ref={rootRef} className="relative" style={{ perspective: '900px' }}>
      <div
        ref={cardRef}
        onClick={needsPermission ? enable : undefined}
        className="relative overflow-hidden rounded-sm will-change-transform"
        style={{ boxShadow: `0 30px 90px -30px ${glowColor}66` }}
      >
        <img src={url} alt="你的氣場照" className="block w-full" />

        {layers && enabled && (
          <div
            className="pointer-events-none absolute overflow-hidden"
            style={{
              left: `${WIN.left}%`,
              top: `${WIN.top}%`,
              width: `${WIN.width}%`,
              height: `${WIN.height}%`,
            }}
          >
            <div ref={layerRefs.background} className="absolute inset-0 will-change-transform" />
            <div ref={layerRefs.subject} className="absolute inset-0 will-change-transform" />
            <div
              ref={layerRefs.glow}
              className="absolute inset-0 opacity-40 mix-blend-screen will-change-transform"
            />
            {/* 照片嵌在相框裡的內緣陰影，強化「相框在前、照片在後」 */}
            <div className="absolute inset-0 shadow-[inset_0_0_18px_rgba(0,0,0,0.45)]" />
          </div>
        )}

        {enabled && (
          <div
            ref={sheenRef}
            className="pointer-events-none absolute inset-0 mix-blend-soft-light"
            style={{
              opacity: 0.25,
              backgroundImage:
                'linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.75) 46%, rgba(255,240,255,0.35) 52%, transparent 66%)',
              backgroundSize: '250% 250%',
              backgroundPosition: '50% 50%',
            }}
          />
        )}
      </div>

      {enabled && layers && (
        <p className="mt-4 h-3 text-center text-[10px] font-light tracking-[0.2em] text-white/25">
          {needsPermission ? '輕觸照片，開啟立體' : source === 'orientation' ? '轉動手機，換個角度看' : ''}
        </p>
      )}
    </div>
  )
}
