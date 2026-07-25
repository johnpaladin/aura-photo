import { useMemo, useRef, useState } from 'react'
import { buildAura, hexOf } from '../lib/palette.js'

/**
 * 入口：輸入生日 → 得到專屬色盤。
 *
 * 這裡刻意即時預覽色盤，讓使用者在開相機前就先看到「我的顏色」，
 * 建立那個「這是我的」的心理連結。
 */
export default function BirthdayGate({ support, onStart, onUpload }) {
  const [birthdate, setBirthdate] = useState('')
  const fileRef = useRef(null)

  const preview = useMemo(() => (birthdate ? buildAura(birthdate) : null), [birthdate])
  const ready = Boolean(birthdate)

  const handleFile = (e) => {
    const file = e.target.files?.[0]
    if (file) onUpload(file, birthdate)
    e.target.value = ''
  }

  return (
    <div className="relative z-10 mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-6 py-12">
      <header className="mb-10 text-center">
        <p className="mb-3 text-xs tracking-[0.35em] text-white/40">A U R A · P H O T O</p>
        <h1 className="text-4xl leading-tight font-semibold">氣場攝影</h1>
        <p className="mt-3 text-sm leading-relaxed text-white/55">
          輸入你的生日，取得專屬色盤。
          <br />
          然後看看今天的光是什麼顏色。
        </p>
      </header>

      <label className="mb-2 block text-sm text-white/70" htmlFor="birthdate">
        你的生日
      </label>
      <input
        id="birthdate"
        type="date"
        value={birthdate}
        max={new Date().toISOString().slice(0, 10)}
        onChange={(e) => setBirthdate(e.target.value)}
        className="w-full rounded-2xl border border-white/15 bg-white/8 px-4 py-4 text-lg text-white outline-none backdrop-blur transition focus:border-white/40 focus:bg-white/12"
      />
      <p className="mt-2 text-xs text-white/35">
        色盤只由生日決定，同一個人每次都會是同一組顏色。
      </p>

      {preview && (
        <div className="mt-8 rounded-3xl border border-white/12 bg-white/5 p-5 backdrop-blur">
          <p className="mb-4 text-xs tracking-widest text-white/45">你的色盤</p>
          <div className="mb-4 flex gap-2">
            {[preview.top, preview.left, preview.right, preview.core].map((c, i) => (
              <div key={i} className="flex-1">
                <div
                  className="h-14 rounded-xl shadow-lg"
                  style={{ background: hexOf(c.rgb), boxShadow: `0 8px 28px ${hexOf(c.rgb)}55` }}
                />
                <p className="mt-2 text-center text-[10px] text-white/50">{c.name}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-white/70">{preview.reading.headline}</p>
        </div>
      )}

      {!support.ok && (
        <div className="mt-6 rounded-2xl border border-amber-300/25 bg-amber-300/10 p-4 text-sm text-amber-100/90">
          {support.message}
        </div>
      )}

      <div className="safe-bottom mt-8 space-y-3">
        {support.ok && (
          <button
            type="button"
            disabled={!ready}
            onClick={() => onStart(birthdate)}
            className="animate-shimmer w-full rounded-2xl py-4 text-base font-semibold text-[#12091f] shadow-xl transition disabled:cursor-not-allowed disabled:opacity-35"
            style={{
              backgroundImage: preview
                ? `linear-gradient(110deg, ${hexOf(preview.top.rgb)}, ${hexOf(preview.core.rgb)}, ${hexOf(preview.left.rgb)}, ${hexOf(preview.top.rgb)})`
                : 'linear-gradient(110deg, #a855f7, #f59e0b, #34d399, #a855f7)',
            }}
          >
            開啟相機
          </button>
        )}

        <button
          type="button"
          disabled={!ready}
          onClick={() => fileRef.current?.click()}
          className="w-full rounded-2xl border border-white/15 bg-white/5 py-4 text-base text-white/80 transition hover:bg-white/10 disabled:opacity-35"
        >
          改為上傳一張照片
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFile}
        />
      </div>
    </div>
  )
}
