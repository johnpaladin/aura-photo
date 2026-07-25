import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * 開前鏡頭並接到 <video>。
 *
 * iOS 的三個必要條件：video 要有 playsInline、muted、autoPlay，
 * 少一個就會黑屏或直接跳全螢幕播放器。這些在 JSX 那邊設。
 */
export function useCamera(videoRef) {
  const [state, setState] = useState('idle') // idle | starting | ready | error
  const [error, setError] = useState(null)
  const streamRef = useRef(null)
  // getUserMedia 是非同步的，中途若已被 stop（例如 StrictMode 的二次掛載），
  // 回來的串流必須立刻關掉，否則相機指示燈會一直亮著且永遠不會被回收
  const genRef = useRef(0)

  const stop = useCallback(() => {
    genRef.current++
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setState('idle')
  }, [videoRef])

  const start = useCallback(async () => {
    const gen = ++genRef.current
    setState('starting')
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      const video = videoRef.current
      if (gen !== genRef.current || !video) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream
      video.srcObject = stream
      await video.play()
      if (gen !== genRef.current) return
      setState('ready')
    } catch (err) {
      if (gen !== genRef.current) return
      setError(describeError(err))
      setState('error')
    }
  }, [videoRef])

  useEffect(() => stop, [stop])

  return { state, error, start, stop }
}

function describeError(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return {
        title: '相機權限被拒絕',
        message: '請到瀏覽器網址列旁的權限設定開啟相機，或改用下方的上傳照片。',
      }
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return { title: '找不到相機', message: '這台裝置沒有可用的相機，你可以改為上傳一張照片。' }
    case 'NotReadableError':
      return {
        title: '相機被其他程式占用',
        message: '請關閉其他正在使用相機的程式（視訊會議、相機 App）後再試一次。',
      }
    case 'OverconstrainedError':
      return { title: '相機不支援此設定', message: '請試著改用其他裝置，或上傳一張照片。' }
    default:
      return { title: '無法開啟相機', message: err?.message || '發生未知錯誤，請重新整理再試。' }
  }
}
