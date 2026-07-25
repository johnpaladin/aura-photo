# Aura Photo — 氣場攝影

即時相機 + 人物分割 + 氣場光暈，一鍵產出寶麗來風格的氣場照與解讀卡。
純前端、無後端，可直接部署到 GitHub Pages。

## 快速開始

```bash
npm install
```

```bash
npm run dev
```

`npm install` 的 postinstall 會自動把 MediaPipe 的 wasm 複製到 `public/mediapipe/`，
並下載分割模型到 `public/models/`（約 250KB）。這兩個目錄不進版控。

## 部署到 GitHub Pages

1. 把專案推上 GitHub。
2. Repo → **Settings → Pages → Source** 選 **GitHub Actions**。
3. push 到 `main` 即會自動建置部署。

網址會是 `https://<你的帳號>.github.io/<repo 名稱>/`。
`base` 由 workflow 自動帶入 repo 名稱，改名 repo 也不會壞。

> 使用者端不需要 Node.js — 建置產物是純靜態檔案，瀏覽器直接執行。

## 三個關鍵設計

**1. 不摳圖。**
真實的 AuraCam 6000 是雙重曝光，彩色光是疊在人身上的，不是墊在背後。
所以永遠畫完整畫面，分割 mask 只用來生成光暈的形狀。
好處是髮絲邊緣自然發光，而且 mask 精度差一點根本看不出來——
避開了「頭髮摳不乾淨」這個去背路線必然會撞上的牆。

**2. 低解析度算光，高解析度畫人。**
光暈只在 128×128 的離屏 canvas 上模糊，再放大貼回主畫面。
放大時的雙線性插值等於免費的額外平滑，效果更柔，
而且比在 720p 上跑 `filter: blur()` 快一個數量級。

**3. mask 做時間平滑（EMA）。**
逐幀分割的邊界每幀都在跳，不平滑的話光環會肉眼可見地頻閃。

另外，推論前會先把畫面**置中裁切並降採樣到 256×256**。
除了省運算，更重要的是對齊：顯示用的是置中裁切的正方形，
若直接餵 16:9 原始影像，mask 會被當成正方形取樣而水平錯位。

## 色彩邏輯

色盤**只由生日決定** — 同一個人永遠拿到同一組顏色，才有「這是我的氣場」的說服力。
時間戳不參與選色，只影響光的流動與亮度，讓畫面是活的。

| 區域 | 意義 | 取色範圍 |
| --- | --- | --- |
| 頭頂弧線 | 心智與未來 | 喉輪 / 眉心輪 / 頂輪 |
| 左右兩側 | 內在狀態與對外表達 | 全脈輪，左右必不同色 |
| 中心核心 | 驅動來源 | 海底輪 / 臍輪 / 太陽輪 |

## 相容性

| 狀況 | 處理方式 |
| --- | --- |
| LINE / IG / FB 內建瀏覽器（iOS） | 偵測後提示改用 Safari，並提供上傳照片 |
| 相機權限被拒 / 無相機 | 顯示原因並提供上傳照片 |
| 非 HTTPS | 明確提示需要 HTTPS |
| iOS 存圖 | 優先走 Web Share API，退回下載，再退回長按提示 |
| WebGL 不可用 | 分割自動退回 CPU 推論 |

## 結構

```
src/
├── lib/
│   ├── auraRenderer.js  核心渲染管線（mask → 光暈 → 合成）
│   ├── segmenter.js     MediaPipe 包裝 + mask 方向自動校正
│   ├── palette.js       生日 → 脈輪色盤 + 解讀文案
│   ├── polaroid.js      高解析輸出 + 相框 + 解讀卡
│   ├── film.js          顆粒 / 暈影 / 底片色調
│   ├── env.js           內建瀏覽器與相機能力偵測
│   └── share.js         跨平台存圖
├── hooks/
│   ├── useCamera.js     getUserMedia 生命週期
│   └── useAuraStage.js  requestAnimationFrame 主迴圈
└── components/
```

---

本專案純屬娛樂與視覺創作，不具任何醫學或心理診斷意義。
