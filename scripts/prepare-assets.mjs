/**
 * 把 MediaPipe 需要的 wasm 與模型檔複製 / 下載到 public/ 底下。
 *
 * 為什麼不用官方 CDN（jsdelivr）？
 *  1. CDN 掛掉或被網路環境擋掉時，整個 App 直接失效。
 *  2. 自帶檔案後首次載入可被 GitHub Pages 的 CDN 快取，速度更穩。
 * 代價是 repo 會多約 12MB 的靜態檔（wasm + 250KB 模型）。
 */
import { existsSync } from 'node:fs'
import { cp, mkdir, stat, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const WASM_SRC = resolve(root, 'node_modules/@mediapipe/tasks-vision/wasm')
const WASM_DEST = resolve(root, 'public/mediapipe/wasm')

const MODELS = [
  {
    dest: resolve(root, 'public/models/selfie_segmenter.tflite'),
    url: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
    minBytes: 100_000,
    name: 'selfie_segmenter.tflite',
  },
  {
    dest: resolve(root, 'public/models/face_landmarker.task'),
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task',
    minBytes: 2_000_000,
    name: 'face_landmarker.task',
  },
]

async function copyWasm() {
  if (!existsSync(WASM_SRC)) {
    console.warn('[prepare-assets] 找不到 @mediapipe/tasks-vision，請先 npm install。')
    return
  }
  await mkdir(dirname(WASM_DEST), { recursive: true })
  await cp(WASM_SRC, WASM_DEST, { recursive: true })
  console.log('[prepare-assets] wasm 已複製到 public/mediapipe/wasm')
}

async function fetchModel({ dest, url, minBytes, name }) {
  if (existsSync(dest)) {
    const { size } = await stat(dest)
    if (size > minBytes) {
      console.log(`[prepare-assets] ${name} 已存在，略過下載`)
      return
    }
  }
  await mkdir(dirname(dest), { recursive: true })
  console.log(`[prepare-assets] 下載 ${name} ...`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`下載 ${name} 失敗：HTTP ${res.status}`)
  await writeFile(dest, Buffer.from(await res.arrayBuffer()))
  console.log(`[prepare-assets] ${name} 下載完成`)
}

try {
  await copyWasm()
  for (const model of MODELS) await fetchModel(model)
} catch (err) {
  // 不要讓資產準備失敗直接炸掉 install，給出清楚訊息即可
  console.error('[prepare-assets] 失敗：', err.message)
  console.error('[prepare-assets] 可稍後手動執行 `npm run prepare:assets` 重試。')
}
