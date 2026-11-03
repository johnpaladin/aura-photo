import { useCallback, useEffect, useRef, useState } from 'react'
import { isIOS } from '../lib/env.js'

/**
 * 讀取「使用者從什麼角度在看螢幕」，輸出 x / y ∈ [-1, 1]。
 *
 *   x > 0：螢幕右緣往遠離你的方向轉（等同你的視線從左邊看過來）
 *   y > 0：螢幕上緣往遠離你的方向轉（等同你的視線從下方看上去）
 *
 * 來源優先序：陀螺儀 → 滑鼠位置（桌機）。兩者都沒有就只播開場的示範擺動。
 *
 * 幾個不做會很難用的細節：
 *
 * 1. 基準角會慢慢漂移歸零。沒有人是把手機平放著看的——每個人握持的角度都不同，
 *    而且會隨姿勢改變。若用絕對角度，躺著看的人畫面永遠歪在一邊。
 *    所以只看「相對於最近幾秒平均姿勢」的偏移，這也是 iOS 視差桌布的做法。
 *
 * 2. iOS 13+ 必須在使用者手勢內呼叫 requestPermission()，否則事件永遠不會來。
 *    needsPermission 為 true 時由呼叫端在 onClick 裡呼叫 enable()。
 *
 * 3. 不經過 React state。每幀都 setState 會讓整個結果頁 60fps 重繪，
 *    這裡直接把值丟給 onFrame，由呼叫端改 DOM 的 transform。
 */

const RANGE_DEG = 18 // 偏離基準這麼多度就算推到底
const BASELINE_FOLLOW = 0.004 // 每個事件基準角往目前角度靠近的比例（約 4 秒回正）
const SMOOTH = 0.12 // 每幀往目標值靠近的比例
const INTRO_MS = 2200 // 開場示範擺動的長度，讓人知道這張照片「會動」

const hasOrientationAPI = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window
// 新版 Chrome 也有 requestPermission（直接回 granted），只有 iOS 才真的需要使用者點一下
const needsIOSPermission =
  isIOS && hasOrientationAPI && typeof window.DeviceOrientationEvent.requestPermission === 'function'

export function useTilt(targetRef, onFrame, { enabled = true } = {}) {
  const [source, setSource] = useState('none') // none | orientation | pointer
  const [needsPermission, setNeedsPermission] = useState(needsIOSPermission)

  const target = useRef({ x: 0, y: 0 })
  const current = useRef({ x: 0, y: 0 })
  const baseline = useRef(null)
  const onFrameRef = useRef(onFrame)
  onFrameRef.current = onFrame

  const handleOrientation = useCallback((e) => {
    if (e.gamma == null || e.beta == null) return // 桌機 Chrome 會送一個全 null 的事件
    const [h, v] = toScreenAxes(e.beta, e.gamma)

    if (!baseline.current) baseline.current = { h, v }
    const b = baseline.current
    b.h += (h - b.h) * BASELINE_FOLLOW
    b.v += (v - b.v) * BASELINE_FOLLOW

    target.current.x = clamp((h - b.h) / RANGE_DEG)
    // 上緣往後倒 → beta 變小，所以取負號
    target.current.y = clamp(-(v - b.v) / RANGE_DEG)
    setSource((s) => (s === 'orientation' ? s : 'orientation'))
    setNeedsPermission(false) // 事件已經在來了，就不用再提示授權
  }, [])

  const enable = useCallback(async () => {
    if (!needsIOSPermission) return
    try {
      // 授權後原本掛著的 listener 就會開始收到事件，不用重掛
      await window.DeviceOrientationEvent.requestPermission()
    } catch {
      // 使用者拒絕或不在手勢內——安靜地退回無陀螺儀模式
    }
    setNeedsPermission(false)
  }, [])

  // 陀螺儀。就算 requestPermission 存在也先掛上：新版 Chrome 也有這個函式但不需要授權，
  // 事件照樣會來。真正需要授權的 iOS 在授權前只是收不到事件而已。
  useEffect(() => {
    if (!enabled || !hasOrientationAPI) return
    window.addEventListener('deviceorientation', handleOrientation)
    return () => window.removeEventListener('deviceorientation', handleOrientation)
  }, [enabled, handleOrientation])

  // 滑鼠（只認 mouse，觸控拖曳要留給頁面捲動）
  useEffect(() => {
    const el = targetRef.current
    if (!enabled || !el) return
    const move = (e) => {
      if (e.pointerType !== 'mouse' || source === 'orientation') return
      const r = el.getBoundingClientRect()
      target.current.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1)
      target.current.y = clamp(-(((e.clientY - r.top) / r.height) * 2 - 1))
      setSource((s) => (s === 'none' ? 'pointer' : s))
    }
    const leave = (e) => {
      if (e.pointerType !== 'mouse' || source === 'orientation') return
      target.current.x = target.current.y = 0
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [enabled, source, targetRef])

  // 動畫迴圈：平滑 + 開場示範擺動。數值收斂後停下來，不要一直燒電池。
  useEffect(() => {
    if (!enabled) return
    let raf = 0
    let idle = 0
    const start = performance.now()

    const tick = (now) => {
      const t = now - start
      const c = current.current
      const g = target.current

      // 開場畫一個小小的「∞」，振幅隨時間衰減
      let ix = 0
      let iy = 0
      if (t < INTRO_MS) {
        const p = t / INTRO_MS
        const env = Math.sin(Math.PI * p) * 0.75
        ix = Math.sin(p * Math.PI * 2) * env
        iy = Math.sin(p * Math.PI * 4) * env * 0.4
      }

      const nx = c.x + (g.x + ix - c.x) * SMOOTH
      const ny = c.y + (g.y + iy - c.y) * SMOOTH
      const moved = Math.abs(nx - c.x) + Math.abs(ny - c.y)
      c.x = nx
      c.y = ny
      onFrameRef.current?.(c.x, c.y)

      idle = moved < 0.0005 && t > INTRO_MS ? idle + 1 : 0
      raf = idle > 30 ? 0 : requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    // 有新輸入時把停下來的迴圈叫醒
    const wake = () => {
      if (!raf) {
        idle = 0
        raf = requestAnimationFrame(tick)
      }
    }
    const id = setInterval(() => {
      const c = current.current
      const g = target.current
      if (Math.abs(g.x - c.x) + Math.abs(g.y - c.y) > 0.002) wake()
    }, 50)

    return () => {
      cancelAnimationFrame(raf)
      clearInterval(id)
    }
  }, [enabled])

  return { source, needsPermission, enable }
}

/** 把裝置座標的 beta/gamma 轉成「螢幕的水平 / 垂直」軸，橫拿手機時才不會方向錯亂。 */
function toScreenAxes(beta, gamma) {
  const angle = (screen.orientation?.angle ?? window.orientation ?? 0) % 360
  switch ((angle + 360) % 360) {
    case 90:
      return [beta, -gamma]
    case 180:
      return [-gamma, -beta]
    case 270:
      return [-beta, gamma]
    default:
      return [gamma, beta]
  }
}

function clamp(v) {
  return Math.max(-1, Math.min(1, v))
}
