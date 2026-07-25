import { canShareFiles, isIOS } from './env.js'

/**
 * 存圖 / 分享。
 *
 * iOS Safari 的 <a download> 對 blob URL 支援很不穩定，常常是直接開新分頁
 * 而不是下載。所以優先走 Web Share API（會叫出系統分享面板，
 * 裡面就有「儲存影像」），失敗才退回傳統下載，再退回長按提示。
 */
export async function saveImage(blob, filename = 'aura-photo.png') {
  const file = new File([blob], filename, { type: blob.type || 'image/png' })

  if (canShareFiles() && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: '我的氣場照' })
      return { method: 'share' }
    } catch (err) {
      // 使用者自己取消不算失敗，不要再彈下載
      if (err?.name === 'AbortError') return { method: 'cancelled' }
    }
  }

  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    return { method: isIOS ? 'longpress' : 'download' }
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}
