import { hexOf } from '../lib/palette.js'

/** 背景氛圍光。有色盤時跟著色盤走，沒有時用預設的紫。 */
export default function Backdrop({ aura }) {
  const a = aura?.top?.rgb ?? [140, 90, 240]
  const b = aura?.left?.rgb ?? [60, 180, 200]
  const c = aura?.core?.rgb ?? [255, 150, 80]

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div
        className="animate-drift absolute -top-40 left-1/2 h-[60vh] w-[90vw] -translate-x-1/2 rounded-full blur-[110px]"
        style={{ background: hexOf(a), opacity: 0.35 }}
      />
      <div
        className="animate-drift absolute top-1/3 -left-24 h-[45vh] w-[70vw] rounded-full blur-[120px]"
        style={{ background: hexOf(b), opacity: 0.22, animationDelay: '3s' }}
      />
      <div
        className="animate-drift absolute -right-20 bottom-0 h-[45vh] w-[70vw] rounded-full blur-[120px]"
        style={{ background: hexOf(c), opacity: 0.2, animationDelay: '6s' }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#0a0612]" />
    </div>
  )
}
