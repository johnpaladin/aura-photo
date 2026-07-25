import { makeRng } from './rng.js'

/**
 * 七脈輪色盤與解讀文案。
 *
 * 關於依據，需要說清楚：現在通用的「七脈輪 = 彩虹七色」並不是古代傳統，
 * 而是 20 世紀西方的再創造。梵文原典《Ṣaṭ-cakra-nirūpaṇa》(1577) 描述的顏色
 * 與彩虹完全不同（海底輪是黃色方形、心輪是煙灰色、喉輪是透明白）。
 * 紅橙黃綠藍靛紫的對應由 Christopher Hills《Nuclear Evolution》(1977) 確立，
 * 中間經過 Avalon《The Serpent Power》(1919) 與 Leadbeater《The Chakras》(1927)。
 *
 * 氣場攝影本身則出自 Guy Coggins 於 1970 年代發明的 AuraCam，
 * 原理是手部皮膚電反應（GSR）對應色彩後雙重曝光到寶麗來底片。
 *
 * 所以這裡採用的是「Hills 彩虹模型 + AuraCam 方位解讀慣例」這個
 * 內部自洽、文獻可查的現代體系——不是古代智慧，也沒有科學基礎。
 *
 * 方位慣例（這是文案變化的關鍵）：
 *   頭頂 = 當前心智焦點、正在走向哪裡
 *   左側 = 接收端，內在狀態、私下的自己
 *   右側 = 輸出端，對外呈現、別人看到的你
 *   中心 = 驅動核心、當下的能量底色
 *
 * 同一個顏色出現在不同方位，意義完全不同——7 脈輪 × 4 方位 = 28 段獨立文案，
 * 組合後有數百種結果，這樣不同人拿到的解讀才不會長得一樣。
 */
export const CHAKRAS = {
  root: {
    key: 'root',
    name: '海底輪',
    en: 'Root',
    index: 0,
    rgb: [240, 85, 95],
    keyword: '生命力',
    traits: '穩定、行動力、安全感',
    byZone: {
      top: '你最近想的都是很實際的事——錢、住的地方、身體狀況。這不是格局小，是你的系統在要求先站穩再說。',
      left: '內在有一塊一直在確認自己安不安全。你比表面上看起來更需要確定感。',
      right: '你給人的印象是扛得住事。別人會下意識把重的東西交到你手上。',
      core: '驅動你的是「不能倒」。這股力量很大，但也最容易讓你繃得太緊。',
    },
  },
  sacral: {
    key: 'sacral',
    name: '臍輪',
    en: 'Sacral',
    index: 1,
    rgb: [255, 138, 61],
    keyword: '感受',
    traits: '創造、情緒流動、熱度',
    byZone: {
      top: '你的注意力被感覺牽著走——想做的事、想見的人。理性排在後面，而現在這樣是對的。',
      left: '內在的情緒水位偏高。這不是不穩定，是你的感受本來就比別人濃。',
      right: '你對外散發的是溫度。人靠近你會鬆下來，即使你什麼都沒說。',
      core: '驅動你的是「想要」本身。慾望在你這裡不是問題，是燃料。',
    },
  },
  solar: {
    key: 'solar',
    name: '太陽輪',
    en: 'Solar Plexus',
    index: 2,
    rgb: [255, 197, 61],
    keyword: '意志',
    traits: '自信、決斷、個人力量',
    byZone: {
      top: '你正在盤算怎麼把事情推動起來。腦子裡是策略，不是煩惱——這是能動手的狀態。',
      left: '內在有個聲音在問「我夠不夠好」。它推著你前進，但別讓它當家。',
      right: '你對外是有稜角的存在感。有人被你吸引，也有人會被你壓到。',
      core: '驅動你的是想證明點什麼。這股力量很有效率，只是記得想清楚為誰而用。',
    },
  },
  heart: {
    key: 'heart',
    name: '心輪',
    en: 'Heart',
    index: 3,
    rgb: [63, 214, 140],
    keyword: '連結',
    traits: '同理、修復、開放',
    byZone: {
      top: '你在想的多半跟「人」有關——誰的狀態怎麼樣、關係要怎麼修。',
      left: '內在是柔軟的。你比自己願意承認的更容易被別人的情緒帶著跑。',
      right: '你對外是安全的。別人會把說不出口的話拿到你面前，通常你自己沒發現。',
      core: '驅動你的是想讓某個人好起來。慷慨，但要小心把自己耗空。',
    },
  },
  throat: {
    key: 'throat',
    name: '喉輪',
    en: 'Throat',
    index: 4,
    rgb: [56, 189, 248],
    keyword: '表達',
    traits: '真誠、溝通、界線',
    byZone: {
      top: '有些話正在你腦子裡成形。缺的不是想法，是說出口的時機。',
      left: '內在有沒說完的話。可能是壓著，也可能是還沒找到適合的說法。',
      right: '你對外的方式是清楚的。你講的話別人記得住，這比你以為的更有份量。',
      core: '驅動你的是想被正確理解。被誤解對你來說比被討厭還難受。',
    },
  },
  thirdEye: {
    key: 'thirdEye',
    name: '眉心輪',
    en: 'Third Eye',
    index: 5,
    rgb: [109, 116, 245],
    keyword: '洞察',
    traits: '直覺、想像、內在視野',
    byZone: {
      top: '你在看的是模式，不是單一事件。這種視角讓你比多數人早看到轉折。',
      left: '內在累積了很多沒說出口的觀察。你知道的比你表現出來的多。',
      right: '你對外給人一種「看得穿」的感覺。有人因此安心，也有人因此提防你。',
      core: '驅動你的是想弄懂。沒搞清楚的事，你會一直放不下。',
    },
  },
  crown: {
    key: 'crown',
    name: '頂輪',
    en: 'Crown',
    index: 6,
    rgb: [168, 85, 247],
    keyword: '覺知',
    traits: '靈性、開闊、超越',
    byZone: {
      top: '你的注意力在更大的問題上——意義、方向、為什麼要這樣過。細節現在對你沒吸引力。',
      left: '內在有一塊是抽離的。你人常常在場，但有一部分站在旁邊看著。',
      right: '你對外帶著一種有距離的清澈。不容易被捲進去，也因此不容易被看透。',
      core: '驅動你的不是目標，是意義。目標達成了卻沒有意義，你會空掉。',
    },
  },
}

// 頭頂偏冷色、中心偏暖色，是為了維持經典氣場照的視覺結構。
// 心輪的綠同時放進兩個池子——它在真實氣場照裡上下都很常見，
// 而且能把標題的可能組合從 9 種拉到 16 種，避免頭銜太快重複。
const UPPER = ['heart', 'throat', 'thirdEye', 'crown']
const MIDDLE = ['heart', 'throat', 'thirdEye', 'solar']
const WARM = ['root', 'sacral', 'solar', 'heart']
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

  const top = CHAKRAS[UPPER[rng.weighted([0.8, 1, 1.15, 1.35])]]

  // 左右分別代表內在狀態與對外表達，刻意讓兩者不同色才有層次
  const leftKey = MIDDLE[rng.weighted([1.4, 1, 1, 0.8])]
  const rightPool = ALL.filter((k) => k !== leftKey && k !== top.key)
  const rightKey = rng.pick(rightPool)

  const core = CHAKRAS[WARM[rng.weighted([0.8, 1.1, 1.3, 0.75])]]

  const left = CHAKRAS[leftKey]
  const right = CHAKRAS[rightKey]

  return {
    seed,
    top,
    left,
    right,
    core,
    // 給 UI 用的漸層（例如按鈕、背景光暈）
    css: `linear-gradient(135deg, ${hexOf(top.rgb)}, ${hexOf(left.rgb)}, ${hexOf(core.rgb)})`,
    // 混色後的中間調，拿來當背景氛圍色
    ambient: mixRgb(top.rgb, core.rgb, 0.45),
    reading: buildReading({ top, left, right, core }),
  }
}

const ZONES = [
  { key: 'top', label: '頭頂', meaning: '心智焦點與去向' },
  { key: 'left', label: '左側', meaning: '內在狀態' },
  { key: 'right', label: '右側', meaning: '對外呈現' },
  { key: 'core', label: '中心', meaning: '驅動核心' },
]

/**
 * 組出解讀卡文案。
 * 每一段都是「顏色 × 方位」查表得來，所以不同色盤不會拿到重複的句子。
 */
function buildReading({ top, left, right, core }) {
  const zones = [
    { ...ZONES[0], chakra: top, text: top.byZone.top },
    { ...ZONES[1], chakra: left, text: left.byZone.left },
    { ...ZONES[2], chakra: right, text: right.byZone.right },
    { ...ZONES[3], chakra: core, text: core.byZone.core },
  ]

  // 頭頂與中心同色時不要寫成「心輪 × 心輪」
  const same = top.key === core.key
  const title = same ? `${top.name} 全域` : `${top.name} × ${core.name}`
  const subtitle = same ? `整片氣場都是${top.keyword}` : `${top.keyword}與${core.keyword}`

  return {
    title,
    subtitle,
    headline: `主要能量：${title} — ${subtitle}`,
    zones,
    // 兩段關係性的觀察，讓解讀不只是四段各自獨立的描述
    notes: [verticalNote(top, core), lateralNote(left, right)],
  }
}

/**
 * 上下軸：頭頂（想的）與中心（要的）之間的距離。
 * 對應傳統體系裡「上位脈輪 / 下位脈輪是否整合」的說法。
 */
function verticalNote(top, core) {
  if (top.key === core.key) {
    return `頭頂與中心是同一個${top.name}——你想的和你要的完全重合。這種一致性罕見，專注力極強，代價是不容易看見其他可能性。`
  }
  const gap = top.index - core.index
  if (gap >= 5) {
    return `${top.name}在上、${core.name}在下，兩端距離很遠——你想的很高，驅動你的卻很本能。這種張力是你的動能來源，也是你最主要的內耗。`
  }
  if (gap >= 3) {
    return `${top.name}與${core.name}之間隔著一段距離。心裡想的和實際推著你走的不完全是同一件事，需要刻意搭橋，但落差不算大。`
  }
  return `${top.name}與${core.name}靠得很近——你想的跟你要的是同一件事。這種一致性通常會表現成很好的執行力。`
}

/** 左右軸：內在與外顯的落差。這是 AuraCam 解讀裡最常被提到的一組對照。 */
function lateralNote(left, right) {
  const gap = Math.abs(left.index - right.index)
  if (gap <= 1) {
    return `左右幾乎是同一個顏色——你的內在與外顯高度一致，別人看到的就是真的你。`
  }
  if (gap <= 3) {
    return `左右有一點落差。那是分寸，不是虛偽——你懂得在不同場合調整自己。`
  }
  return `左右差距明顯：內在是${left.name}，對外卻是${right.name}。你呈現出來的和你私下的狀態不是同一件事，長期下來會耗能。`
}
