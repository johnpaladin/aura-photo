/**
 * 環境偵測。
 *
 * 這支檔案存在的唯一理由：LINE / IG / Facebook 的內建瀏覽器在 iOS 上
 * 完全拿不到 getUserMedia。把連結貼到 LINE 群組後，一半的人點開會是黑畫面。
 * 所以要提早偵測、給引導、並提供上傳照片的退路。
 */

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || ''

export const isIOS =
  /iPad|iPhone|iPod/.test(ua) ||
  // iPadOS 13+ 會偽裝成 Mac，要靠觸控點數判斷
  (/Macintosh/.test(ua) && typeof document !== 'undefined' && navigator.maxTouchPoints > 1)

/** 找出常見的 App 內建瀏覽器。 */
export function detectInAppBrowser() {
  const patterns = [
    { re: /\bLine\//i, name: 'LINE' },
    { re: /Instagram/i, name: 'Instagram' },
    { re: /FBAN|FBAV|FB_IAB/i, name: 'Facebook' },
    { re: /MicroMessenger/i, name: '微信' },
    { re: /Twitter/i, name: 'X / Twitter' },
    { re: /TikTok|BytedanceWebview/i, name: 'TikTok' },
  ]
  for (const { re, name } of patterns) {
    if (re.test(ua)) return name
  }
  return null
}

/** 瀏覽器有沒有相機 API（http 非 localhost 會直接沒有）。 */
export const hasCameraApi =
  typeof navigator !== 'undefined' &&
  !!navigator.mediaDevices &&
  typeof navigator.mediaDevices.getUserMedia === 'function'

export const isSecureContextOk =
  typeof window === 'undefined' ||
  window.isSecureContext ||
  location.hostname === 'localhost' ||
  location.hostname === '127.0.0.1'

/**
 * 綜合判斷這台裝置能不能走「即時相機」流程。
 * 回傳 blocked 時，UI 應該直接引導使用者改用外部瀏覽器或上傳照片。
 */
export function getCameraSupport() {
  const inApp = detectInAppBrowser()
  if (inApp && isIOS) {
    return {
      ok: false,
      reason: 'in-app-ios',
      appName: inApp,
      message: `${inApp} 的內建瀏覽器無法使用相機。請點右上角選單，選擇「用 Safari 開啟」。`,
    }
  }
  if (!isSecureContextOk) {
    return {
      ok: false,
      reason: 'insecure',
      message: '相機需要 HTTPS 才能使用。請改用 https:// 的網址開啟。',
    }
  }
  if (!hasCameraApi) {
    return {
      ok: false,
      reason: 'unsupported',
      appName: inApp,
      message: inApp
        ? `${inApp} 的內建瀏覽器不支援相機。請改用系統瀏覽器開啟。`
        : '這個瀏覽器不支援相機功能，你仍然可以上傳一張照片。',
    }
  }
  return { ok: true, appName: inApp }
}

/** iOS Safari 的 <a download> 不可靠，優先用 Web Share。 */
export function canShareFiles() {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  )
}
