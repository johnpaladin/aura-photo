import { useState } from 'react'
import { hexOf } from '../lib/palette.js'
import { saveImage } from '../lib/share.js'
import { isIOS } from '../lib/env.js'

export default function ResultView({ aura, result, onRetake }) {
  const [hint, setHint] = useState('')
  const { reading } = aura

  const handleSave = async () => {
    const { method } = await saveImage(result.blob, `aura-${Date.now()}.jpg`)
    if (method === 'longpress') setHint('若沒有自動下載，長按上方照片即可儲存')
    else if (method === 'download') setHint('已儲存到你的下載資料夾')
    else setHint('')
  }

  return (
    <div className="relative z-10 mx-auto w-full max-w-md px-5 py-8">
      <img
        src={result.url}
        alt="你的氣場照"
        className="mx-auto w-full max-w-sm rounded-lg shadow-2xl"
        style={{ boxShadow: `0 25px 70px -15px ${hexOf(aura.top.rgb)}66` }}
      />

      {isIOS && <p className="mt-3 text-center text-xs text-white/35">長按照片可直接儲存</p>}

      <section className="mt-8 rounded-3xl border border-white/12 bg-white/6 p-6 backdrop-blur">
        <p className="mb-1 text-xs tracking-[0.3em] text-white/40">氣場解讀</p>
        <h2 className="text-2xl font-semibold">{reading.title}</h2>
        <p className="mt-1 text-sm text-white/55">{reading.subtitle}</p>

        <div className="my-5 space-y-3">
          {reading.bands.map((band, i) => (
            <div key={i} className="flex items-center gap-3">
              <span
                className="h-9 w-9 shrink-0 rounded-full"
                style={{
                  background: hexOf(band.chakra.rgb),
                  boxShadow: `0 0 18px ${hexOf(band.chakra.rgb)}88`,
                }}
              />
              <div className="min-w-0">
                <p className="text-sm text-white/85">
                  {band.chakra.name} · {band.chakra.keyword}
                </p>
                <p className="truncate text-xs text-white/45">{band.label}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t border-white/10 pt-4 text-sm leading-relaxed text-white/70">
          {reading.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <p className="text-white/50">{reading.coreNote}</p>
        </div>
      </section>

      <div className="safe-bottom mt-6 space-y-3">
        <button
          type="button"
          onClick={handleSave}
          className="w-full rounded-2xl py-4 text-base font-semibold text-[#12091f] shadow-xl"
          style={{
            backgroundImage: `linear-gradient(110deg, ${hexOf(aura.top.rgb)}, ${hexOf(aura.core.rgb)})`,
          }}
        >
          儲存 / 分享
        </button>
        {hint && <p className="text-center text-xs text-white/45">{hint}</p>}
        <button
          type="button"
          onClick={onRetake}
          className="w-full rounded-2xl border border-white/15 bg-white/5 py-4 text-base text-white/80 transition hover:bg-white/10"
        >
          再拍一張
        </button>
      </div>

      <p className="mt-8 text-center text-[11px] leading-relaxed text-white/25">
        本 App 純屬娛樂與視覺創作，不具任何醫學或心理診斷意義。
      </p>
    </div>
  )
}
