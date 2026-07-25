import { useRef, useState } from 'react'

/**
 * 入口：只收生日，不透露任何色彩。
 *
 * 刻意不做色盤預覽——顏色要留到拍完照才揭曉，那一刻的驚喜是這個 App 的重點。
 * 連背景光都保持中性（見 Backdrop）。
 */
export default function BirthdayGate({ support, onStart, onUpload }) {
  const [birthdate, setBirthdate] = useState('')
  const fileRef = useRef(null)
  const ready = Boolean(birthdate)

  const handleFile = (e) => {
    const file = e.target.files?.[0]
    if (file) onUpload(file, birthdate)
    e.target.value = ''
  }

  return (
    <div className="animate-rise relative z-10 mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-8 py-16">
      <header className="text-center">
        <p className="text-[10px] font-light tracking-[0.5em] text-white/30">AURA</p>
        <h1 className="mt-6 text-[2.75rem] leading-none font-extralight tracking-[0.12em] text-white/95">
          氣場攝影
        </h1>
        <p className="mt-6 text-sm leading-loose font-light text-white/40">
          拍下之後，
          <br />
          才會知道今天的光是什麼顏色。
        </p>
      </header>

      <div className="mt-20">
        <label
          htmlFor="birthdate"
          className="block text-center text-[10px] tracking-[0.35em] text-white/30"
        >
          你的生日
        </label>
        <input
          id="birthdate"
          type="date"
          value={birthdate}
          max={new Date().toISOString().slice(0, 10)}
          onChange={(e) => setBirthdate(e.target.value)}
          className="mt-5 w-full bg-transparent text-center text-xl font-light tracking-wide text-white/90 outline-none [color-scheme:dark]"
        />
        <div className="hairline mt-4" />
      </div>

      {!support.ok && (
        <p className="mt-10 text-center text-xs leading-loose font-light text-amber-200/60">
          {support.message}
        </p>
      )}

      <div className="safe-bottom mt-20 flex flex-col items-center gap-8">
        {support.ok && (
          <button
            type="button"
            disabled={!ready}
            onClick={() => onStart(birthdate)}
            className="w-full rounded-full border border-white/25 py-4 text-sm font-light tracking-[0.3em] text-white/90 transition duration-500 hover:border-white/45 hover:bg-white/5 disabled:border-white/10 disabled:text-white/20"
          >
            開始
          </button>
        )}

        <button
          type="button"
          disabled={!ready}
          onClick={() => fileRef.current?.click()}
          className="text-xs font-light tracking-[0.2em] text-white/35 underline-offset-8 transition hover:text-white/60 disabled:text-white/15"
        >
          改為上傳照片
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
