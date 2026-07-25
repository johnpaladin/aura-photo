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

const MODEL_DEST = resolve(root, 'public/models/selfie_segmenter.tflite')
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite'

async function copyWasm() {
  if (!existsSync(WASM_SRC)) {
    console.warn('[prepare-assets] 找不到 @mediapipe/tasks-vision，請先 npm install。')
    return
  }
  await mkdir(dirname(WASM_DEST), { recursive: true })
  await cp(WASM_SRC, WASM_DEST, { recursive: true })
  console.log('[prepare-assets] wasm 已複製到 public/mediapipe/wasm')
}

async function fetchModel() {
  if (existsSync(MODEL_DEST)) {
    const { size } = await stat(MODEL_DEST)
    if (size > 100_000) {
      console.log('[prepare-assets] 模型已存在，略過下載')
      return
    }
  }
  await mkdir(dirname(MODEL_DEST), { recursive: true })
  console.log('[prepare-assets] 下載 selfie_segmenter.tflite ...')
  const res = await fetch(MODEL_URL)
  if (!res.ok) throw new Error(`下載模型失敗：HTTP ${res.status}`)
  await writeFile(MODEL_DEST, Buffer.from(await res.arrayBuffer()))
  console.log('[prepare-assets] 模型下載完成')
}

try {
  await copyWasm()
  await fetchModel()
} catch (err) {
  // 不要讓資產準備失敗直接炸掉 install，給出清楚訊息即可
  console.error('[prepare-assets] 失敗：', err.message)
  console.error('[prepare-assets] 可稍後手動執行 `npm run prepare:assets` 重試。')
}
