import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision'

const asset = (p) => `${import.meta.env.BASE_URL}${p}`.replace(/([^:]\/)\/+/g, '$1')

let loading = null

/**
 * FaceLandmarker：478 個 3D 特徵點 + 52 個 ARKit 標準表情係數 + 頭部姿態矩陣。
 *
 * 用途刻意限定在兩件事：
 *   1. 把光暈錨到真正的頭頂 / 喉嚨 / 胸口，而不是用 mask 質心去猜。
 *   2. 讀取「當下表情」來調變光的行為（強度、範圍、脈動快慢）。
 *
 * 明確不做的事：不從臉部骨架推論性格。臉部結構與族裔高度相關，
 * 那種映射會機械性地依族裔給出不同的性格判定，而且「電腦分析了我的臉」
 * 帶來的假權威感遠高於「我的生日是紫色」。表情是自願、可改變、當下的訊號，
 * 骨架不是。
 */
export function loadFaceTracker() {
  if (!loading) {
    loading = (async () => {
      const vision = await FilesetResolver.forVisionTasks(asset('mediapipe/wasm'))
      try {
        return await create(vision, 'GPU')
      } catch {
        return await create(vision, 'CPU')
      }
    })().catch((err) => {
      loading = null
      throw err
    })
  }
  return loading
}

function create(vision, delegate) {
  return FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: asset('models/face_landmarker.task'), delegate },
    runningMode: 'VIDEO',
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: false,
    numFaces: 1,
  })
}

// MediaPipe FaceMesh 的標準索引
const IDX = {
  foreheadTop: 10,
  chin: 152,
  browCenter: 168, // 兩眉之間，眉心輪的位置
  cheekRight: 234,
  cheekLeft: 454,
  eyeOuterRight: 33,
  eyeOuterLeft: 263,
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)

/**
 * 把 FaceLandmarker 的原始輸出整理成渲染要用的錨點與表情狀態。
 * 座標一律回傳 [0,1] 正規化值，由 renderer 自行換算解析度。
 */
export class FaceReader {
  constructor() {
    // 表情係數逐幀跳動很大，一律做 EMA。眨眼特別需要——
    // 不平滑的話一次眨眼就會被誤判成「閉眼靜心」。
    this.expr = { joy: 0, tension: 0, alert: 0, open: 0, calm: 0 }
    this.anchors = null
    this.missCount = 0
  }

  /**
   * @param {object} result FaceLandmarker 的輸出
   * @param {number} [snap] 傳 1 代表直接收斂，不做時間平滑。
   *   靜態照片用——來源不會變，沒有理由等 EMA 慢慢爬，
   *   而且上傳流程只跑少數幾次偵測，漸進收斂會讀到偏低的表情強度。
   */
  read(result, snap) {
    const marks = result?.faceLandmarks?.[0]
    if (!marks) {
      // 短暫抓不到臉（轉頭、遮擋）不要立刻丟棄錨點，否則光暈會閃跳
      if (++this.missCount > 12) this.anchors = null
      this.decay()
      return { anchors: this.anchors, expression: this.expr, valid: false }
    }
    this.missCount = 0

    const p = (i) => marks[i]
    const forehead = p(IDX.foreheadTop)
    const chin = p(IDX.chin)
    const faceH = Math.hypot(chin.x - forehead.x, chin.y - forehead.y)
    const cheekL = p(IDX.cheekLeft)
    const cheekR = p(IDX.cheekRight)
    const faceW = Math.hypot(cheekL.x - cheekR.x, cheekL.y - cheekR.y)

    // 臉是往哪個方向「站」的——用下巴到額頭的向量，才能正確處理歪頭
    const ux = (forehead.x - chin.x) / (faceH || 1)
    const uy = (forehead.y - chin.y) / (faceH || 1)

    const along = (from, t) => ({ x: from.x + ux * faceH * t, y: from.y + uy * faceH * t })

    const eyeL = p(IDX.eyeOuterLeft)
    const eyeR = p(IDX.eyeOuterRight)

    // 頭頂往上推，光才會落在髮際之上而不是壓在額頭上。
    // 但緊裁切的人像（頭頂貼齊畫面邊緣）會把錨點推到畫面外，
    // 頂輪的光就整片被裁掉——限幅到略微出界即可，仍保有「在頭之上」的感覺。
    const rawCrown = along(forehead, 0.42)
    const crown = { x: rawCrown.x, y: Math.max(rawCrown.y, -0.02) }

    const next = {
      crown,
      brow: p(IDX.browCenter),
      // 喉嚨與胸口從下巴往下延伸
      throat: along(chin, -0.42),
      heart: along(chin, -1.15),
      eyeMid: { x: (eyeL.x + eyeR.x) / 2, y: (eyeL.y + eyeR.y) / 2 },
      faceW,
      faceH,
      roll: Math.atan2(eyeL.y - eyeR.y, eyeL.x - eyeR.x),
    }

    // 錨點也要平滑，否則 landmark 的微抖會讓整片光跟著顫
    this.anchors = this.anchors && !snap ? lerpAnchors(this.anchors, next, 0.35) : next

    const bs = result.faceBlendshapes?.[0]?.categories
    if (bs) this.updateExpression(bs, snap)

    return { anchors: this.anchors, expression: this.expr, valid: true }
  }

  updateExpression(categories, snap) {
    const g = {}
    for (const c of categories) g[c.categoryName] = c.score
    const avg = (a, b) => ((g[a] || 0) + (g[b] || 0)) / 2

    const joy = avg('mouthSmileLeft', 'mouthSmileRight')

    // 實測陷阱：真心笑的時候 browDown 也會衝到 0.78（眼輪匝肌一起收縮），
    // 直接拿 browDown 當「緊繃」會把大笑判成皺眉。要先扣掉笑帶來的部分。
    const brow = avg('browDownLeft', 'browDownRight')
    const tension = clamp01(brow - joy * 0.85)

    const target = {
      joy,
      tension,
      alert: avg('eyeWideLeft', 'eyeWideRight'),
      open: g.jawOpen || 0,
      calm: avg('eyeBlinkLeft', 'eyeBlinkRight'),
    }

    for (const k in this.expr) {
      // calm 用更慢的係數：眨眼是 100~150ms 的瞬間動作，
      // 平滑得夠慢才不會被當成「閉眼靜心」
      const a = snap ? 1 : k === 'calm' ? 0.06 : 0.22
      this.expr[k] += (target[k] - this.expr[k]) * a
    }
  }

  /** 抓不到臉時讓表情緩緩歸零，而不是硬切。 */
  decay() {
    for (const k in this.expr) this.expr[k] *= 0.94
  }
}

function lerpAnchors(a, b, t) {
  const lp = (p, q) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
  return {
    crown: lp(a.crown, b.crown),
    brow: lp(a.brow, b.brow),
    throat: lp(a.throat, b.throat),
    heart: lp(a.heart, b.heart),
    eyeMid: lp(a.eyeMid, b.eyeMid),
    faceW: a.faceW + (b.faceW - a.faceW) * t,
    faceH: a.faceH + (b.faceH - a.faceH) * t,
    roll: a.roll + (b.roll - a.roll) * t,
  }
}

/**
 * 把表情狀態歸納成一個「當下」描述。
 * 只描述表情，不描述長相——這是刻意的界線。
 */
export function describeMoment(expr) {
  const ranked = [
    { key: 'joy', v: expr.joy, label: '舒展', text: '按下快門的瞬間你是鬆的。光因此往外擴，邊緣柔軟，整片場域偏暖。' },
    { key: 'tension', v: expr.tension, label: '聚攏', text: '拍照當下你的注意力是收緊的。光跟著收束、脈動變快，能量集中在中心。' },
    { key: 'alert', v: expr.alert, label: '警醒', text: '你的眼睛是張開的、在接收。光往上聚，頭頂的區域比平常明亮。' },
    { key: 'open', v: expr.open, label: '外放', text: '你正在說話或大笑。光的脈動幅度變大，整片場域比平常活躍。' },
    { key: 'calm', v: expr.calm, label: '沉靜', text: '你把眼睛闔上了。光的流動慢下來，邊界變得模糊而安靜。' },
  ].sort((a, b) => b.v - a.v)

  const top = ranked[0]
  if (top.v < 0.22) {
    return {
      label: '平穩',
      text: '拍照當下你的表情是中性的。光維持在本命的節奏，沒有被當下的情緒推開或收緊。',
      strength: 0,
    }
  }
  return { label: top.label, text: top.text, strength: top.v }
}
