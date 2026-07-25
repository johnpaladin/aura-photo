import { hexOf } from '../lib/palette.js'

/**
 * 背景氛圍光。
 *
 * 注意 aura 只在「已經揭曉」之後才會傳進來——在輸入生日的階段刻意保持中性，
 * 否則背景會跟著生日變色，等於提前把色盤劇透掉。
 */
export default function Backdrop({ aura }) {
  const a = aura?.top?.rgb ?? [124, 108, 176]
  const b = aura?.left?.rgb ?? [86, 132, 158]
  const c = aura?.core?.rgb ?? [176, 128, 132]

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div
        className="animate-drift absolute -top-1/4 left-1/2 h-[75vh] w-[120vw] -translate-x-1/2 rounded-full blur-[150px]"
        style={{ background: hexOf(a), opacity: 0.26 }}
      />
      <div
        className="animate-drift absolute top-1/4 -left-1/3 h-[60vh] w-[90vw] rounded-full blur-[160px]"
        style={{ background: hexOf(b), opacity: 0.16, animationDelay: '7s' }}
      />
      <div
        className="animate-drift absolute -right-1/4 -bottom-1/4 h-[60vh] w-[90vw] rounded-full blur-[160px]"
        style={{ background: hexOf(c), opacity: 0.14, animationDelay: '14s' }}
      />
      {/* 四周壓暗，讓視線自然收在中間 */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,#0a0612_100%)]" />
    </div>
  )
}
