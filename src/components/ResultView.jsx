import { useState } from 'react'
import { hexOf } from '../lib/palette.js'
import { saveImage } from '../lib/share.js'
import { isIOS } from '../lib/env.js'

/** 色盤在這裡第一次揭曉——前面所有畫面都刻意不透露顏色。 */
export default function ResultView({ aura, result, onRetake }) {
  const [hint, setHint] = useState('')
  const { reading } = aura

  const handleSave = async () => {
    const { method } = await saveImage(result.blob, `aura-${Date.now()}.jpg`)
    if (method === 'longpress') setHint('若沒有自動下載，長按上方照片即可儲存')
    else if (method === 'download') setHint('已儲存到下載資料夾')
    else setHint('')
  }

  return (
    <div className="animate-rise relative z-10 mx-auto w-full max-w-sm px-8 py-12">
      <img
        src={result.url}
        alt="你的氣場照"
        className="mx-auto w-full rounded-sm"
        style={{ boxShadow: `0 30px 90px -30px ${hexOf(aura.top.rgb)}55` }}
      />

      {isIOS && (
        <p className="mt-4 text-center text-[10px] font-light tracking-[0.2em] text-white/25">
          長按照片可儲存
        </p>
      )}

      <section className="mt-16">
        <p className="text-center text-[10px] font-light tracking-[0.45em] text-white/30">
          氣場解讀
        </p>
        <h2 className="mt-5 text-center text-3xl font-extralight tracking-[0.1em] text-white/95">
          {reading.title}
        </h2>
        <p className="mt-3 text-center text-xs font-light tracking-[0.15em] text-white/40">
          {reading.subtitle}
        </p>

        <div className="hairline mt-12" />

        {/* 顏色 × 方位。同一個脈輪在不同方位意義不同，所以四段都是獨立文案 */}
        <div className="mt-12 space-y-10">
          {reading.zones.map((zone) => (
            <div key={zone.key}>
              <div className="flex items-center gap-3">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    background: hexOf(zone.chakra.rgb),
                    boxShadow: `0 0 12px 2px ${hexOf(zone.chakra.rgb)}aa`,
                  }}
                />
                <p className="text-[11px] font-light tracking-[0.25em] text-white/55">
                  {zone.label} · {zone.chakra.name}
                </p>
              </div>
              <p className="mt-1 pl-[18px] text-[10px] font-light tracking-[0.1em] text-white/25">
                {zone.meaning}
              </p>
              <p className="mt-4 pl-[18px] text-sm leading-loose font-light text-white/65">
                {zone.text}
              </p>
            </div>
          ))}
        </div>

        <div className="hairline mt-12" />

        <div className="mt-12 space-y-6 text-sm leading-loose font-light text-white/50">
          {reading.notes.map((note, i) => (
            <p key={i}>{note}</p>
          ))}
        </div>

        {/* 拍攝當下：唯一不由生日決定的一段。只在真的偵測到臉時出現。 */}
        {result.moment && (
          <>
            <div className="hairline mt-12" />
            <div className="mt-12">
              <p className="text-[10px] font-light tracking-[0.35em] text-white/30">拍攝當下</p>
              <p className="mt-4 text-xl font-extralight tracking-[0.15em] text-white/85">
                {result.moment.label}
              </p>
              <p className="mt-4 text-sm leading-loose font-light text-white/55">
                {result.moment.text}
              </p>
              <p className="mt-4 text-[10px] leading-loose font-light text-white/25">
                這一段來自你按下快門時的表情，是整張照片裡唯一不由生日決定的部分。
              </p>
            </div>
          </>
        )}
      </section>

      <div className="safe-bottom mt-20 flex flex-col items-center gap-8">
        <button
          type="button"
          onClick={handleSave}
          className="w-full rounded-full border border-white/25 py-4 text-sm font-light tracking-[0.3em] text-white/90 transition duration-500 hover:border-white/45 hover:bg-white/5"
        >
          儲存
        </button>
        {hint && (
          <p className="-mt-4 text-center text-[10px] font-light tracking-wide text-white/35">
            {hint}
          </p>
        )}
        <button
          type="button"
          onClick={onRetake}
          className="text-xs font-light tracking-[0.2em] text-white/35 transition hover:text-white/60"
        >
          再拍一張
        </button>
      </div>

      <p className="mt-20 text-center text-[10px] leading-loose font-light text-white/20">
        色彩對應採用 Christopher Hills《Nuclear Evolution》(1977) 的彩虹脈輪模型，
        方位解讀沿用 AuraCam 慣例。此配色為 20 世紀西方的再創造，非古代傳統。
        <br />
        本 App 純屬娛樂與視覺創作，不具醫學或心理診斷意義。
      </p>
    </div>
  )
}
