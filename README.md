# Pocket Mayor — 3D 模擬市長

使用 **Three.js + TypeScript + Vite** 打造的瀏覽器 3D 城市建設模擬遊戲，支援純靜態部署至 **GitHub Pages**。

## 線上遊玩 / GitHub Pages 部署

本專案已內建 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)，推送到 `main` 分支時會自動執行單元測試、打包並部署至 GitHub Pages。

> 首次部署請在 GitHub Repository 的 **Settings → Pages → Source** 選擇 **GitHub Actions**。

## 功能特色

- **3D 低多邊形城鎮場景**：日照軟陰影、道路自動拼接（直路／轉角／T 字／十字路口）、住宅／商業／工業區 Lv.1–Lv.3 建築演進、發電廠、水塔與公園。
- **電力、水源與地價模擬**：BFS 連通性計算、工業污染半徑、公園宜居度加成，並支援「標準 / 電力 / 水源 / 宜居」四種資訊圖層切換。
- **RCI 需求與月度預算**：動態平衡住宅、商業與工業需求，每月自動結算稅收與設施維護費。
- **動畫車流與音效**：使用 `THREE.InstancedMesh` 驅動道路車流，並內建 Web Audio API 合成音效（可一鍵靜音）。
- **本地自動存檔**：自動儲存至 `localStorage`，支援 `.json` 存檔匯出與匯入。

## 操作說明

| 操作 | 說明 |
| :--- | :--- |
| 左鍵點擊／拖曳 | 鋪設道路、劃分分區、建造設施或拆除 |
| 右鍵拖曳 / `E` | 旋轉鏡頭視角 |
| 中鍵拖曳 / `WASD` / 方向鍵 | 平移鏡頭 |
| 滾輪 | 縮放鏡頭 |
| `1`–`7` / `Q` / `B` | 快速切換工具 |
| `Space` | 暫停／恢復模擬 |
| `R` | 重設鏡頭視角 |

## 本地開發

```bash
npm install
npm run dev
```

執行模擬核心測試與生產打包：

```bash
npm test
npm run build
```
