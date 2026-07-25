import { makeRng } from './rng.js'

/**
 * 七脈輪色盤。每個顏色都帶一組繁中的解讀文案，
 * 拍完照後的「氣場解讀卡」會直接從這裡組出來。
 */
export const CHAKRAS = {
  root: {
    key: 'root',
    name: '海底輪',
    en: 'Root',
    rgb: [240, 85, 95],
    keyword: '生命力',
    traits: '穩定、行動力、安全感',
    reading: '你的能量扎得很深，是那種真的會把事情做完的人。近期特別需要「腳踏實地」的節奏。',
  },
  sacral: {
    key: 'sacral',
    name: '臍輪',
    en: 'Sacral',
    rgb: [255, 138, 61],
    keyword: '熱情',
    traits: '創造、感受力、流動',
    reading: '情緒與創造力正在活躍期。你的靈感來得快，但也需要出口，別悶著。',
  },
  solar: {
    key: 'solar',
    name: '太陽輪',
    en: 'Solar Plexus',
    rgb: [255, 197, 61],
    keyword: '意志',
    traits: '自信、決斷、個人力量',
    reading: '自我意識明亮而集中。你正處在能替自己做決定的狀態，適合推進卡住的事。',
  },
  heart: {
    key: 'heart',
    name: '心輪',
    en: 'Heart',
    rgb: [63, 214, 140],
    keyword: '療癒',
    traits: 'connection、同理、修復',
    reading: '你的場域是溫和而開放的，容易讓人靠近。也代表你最近在給出很多——記得留一些給自己。',
  },
  throat: {
    key: 'throat',
    name: '喉輪',
    en: 'Throat',
    rgb: [56, 189, 248],
    keyword: '表達',
    traits: '真誠、溝通、清晰',
    reading: '有話正在成形。這是適合把想法說出口、把界線講清楚的時期。',
  },
  thirdEye: {
    key: 'thirdEye',
    name: '眉心輪',
    en: 'Third Eye',
    rgb: [109, 116, 245],
    keyword: '直覺',
    traits: '洞察、想像、內在視野',
    reading: '你對細節與氛圍的感知比多數人敏銳。相信那個「說不上來但就是知道」的判斷。',
  },
  crown: {
    key: 'crown',
    name: '頂輪',
    en: 'Crown',
    rgb: [168, 85, 247],
    keyword: '覺知',
    traits: '靈性、開闊、超越',
    reading: '你的注意力正往更大的問題移動。適合思考方向，而不是糾結細節。',
  },
}

const UPPER = ['throat', 'thirdEye', 'crown']
const MIDDLE = ['heart', 'throat', 'thirdEye', 'solar']
const WARM = ['root', 'sacral', 'solar']
const ALL = Object.keys(CHAKRAS)

export const rgbaOf = (rgb, a = 1) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`
export const hexOf = (rgb) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** 在兩個 rgb 之間插值，用來讓相鄰色帶自然過渡。 */
function mixRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/**
 * 由生日產生氣場色盤。
 *
 * 設計決策：色盤「只」由生日決定，同一個人永遠拿到同一組顏色。
 * 時間戳不參與選色，只在 auraRenderer 影響光的流動與亮度——
 * 這樣既保有「這就是我的氣場」的命定感，畫面又是活的。
 */
export function buildAura(birthdate) {
  const seed = String(birthdate || '').trim() || 'anonymous'
  const rng = makeRng('aura::' + seed)

  const top = CHAKRAS[UPPER[rng.weighted([1, 1.15, 1.35])]]

  // 左右分別代表內在狀態與對外表達，刻意讓兩者不同色才有層次
  const leftKey = MIDDLE[rng.weighted([1.4, 1, 1, 0.8])]
  const rightPool = ALL.filter((k) => k !== leftKey && k !== top.key)
  const rightKey = rng.pick(rightPool)

  const core = CHAKRAS[WARM[rng.weighted([0.8, 1.1, 1.3])]]

  const left = CHAKRAS[leftKey]
  const right = CHAKRAS[rightKey]

  // 主導能量：出現在頭頂與核心的兩股，是解讀卡的主軸
  const dominant = top
  const secondary = left.key === top.key ? right : left

  return {
    seed,
    top,
    left,
    right,
    core,
    dominant,
    secondary,
    // 給 UI 用的漸層（例如按鈕、背景光暈）
    css: `linear-gradient(135deg, ${hexOf(top.rgb)}, ${hexOf(left.rgb)}, ${hexOf(core.rgb)})`,
    // 混色後的中間調，拿來當背景氛圍色
    ambient: mixRgb(top.rgb, core.rgb, 0.45),
    reading: buildReading({ dominant, secondary, core }),
  }
}

/** 組出解讀卡文案。 */
function buildReading({ dominant, secondary, core }) {
  const title = `${dominant.name} × ${secondary.name}`
  const subtitle = `${dominant.keyword}與${secondary.keyword}`
  return {
    title,
    subtitle,
    headline: `主要能量：${title} — ${subtitle}`,
    paragraphs: [dominant.reading, secondary.reading],
    coreNote: `核心底色偏${core.name}（${core.traits}），代表你行動時的驅動來源。`,
    bands: [
      { label: '頭頂 · 心智與未來', chakra: dominant },
      { label: '兩側 · 內在與表達', chakra: secondary },
      { label: '中心 · 驅動核心', chakra: core },
    ],
  }
}
