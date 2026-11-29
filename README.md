# 🧱 Pocket Mayor — 3D 黏土小市長

使用 **Three.js + TypeScript + Vite** 打造的 **3D 黏土風模擬市長遊戲（Claymorphism City Builder）**，專為國小學童與親子共玩設計，支援純靜態部署至 **GitHub Pages**。

🌐 **立即線上遊玩**：[https://lucifer0427.github.io/pocket-mayor/](https://lucifer0427.github.io/pocket-mayor/)

---

## ✨ 遊戲特色

### 🎨 3D 手工黏土模型風格
- **圓潤黏土幾何與手作質感**：採用 `RoundedBoxGeometry`、馬卡龍暖粉彩色盤與程序化黏土微粒凹凸貼圖（Bump Map），搭配 `RoomEnvironment` 攝影棚柔光與雙層黏土模型底座。
- **會動的黏土小鎮**：Q 彈果凍建造／點擊動畫、3 顆交疊球狀黏土樹林、流動波紋河流、飄浮黏土雲、玩具小車車流、煙囪白煙與完成任務時的彩色黏土彩球特效。
- **日夜循環與柔和發光**：支援「自動／☀️ 白天／🌇 黃昏／🌙 夜晚」切換，整合 `UnrealBloomPass` 讓夜間建築窗戶、商店霓虹與路燈散發溫暖光暈。

### 🎮 專為國小學童設計的經營樂趣
- **🎯 小市長任務卡（6 階段引導）**：從歡迎新鄰居、綠意小鎮、跨河造橋到打造終極地標，循序漸進學習城市規劃並賺取金幣獎勵。
- **⭐ 市長榮譽貼紙簿（8 枚收集）**：解鎖小小建築師、造橋大師、綠能小尖兵、公園設計師、愛心好市長、摩天大樓夢、遊樂園明星、幸福滿分王。
- **🎪 趣味二選一事件**：定期觸發馬戲團、超級大晴天、河邊小鴨、小小科學展、星空煙火晚會，練習零用錢與市民開心度的取捨。
- **⚡ 環保與服務覆蓋**：體驗「燃煤發電廠（便宜但有灰塵）vs 太陽能廠（乾淨零污染）」取捨，並規劃小公園、小診所、快樂學校、消防警局與會旋轉發光的 **🎡 七彩摩天輪**。
- **🐷 市政小豬撲滿**：三段式簡單稅率（😊 佛心 6% / 👍 標準 9% / 💰 存錢 12%），金幣不足時可領取撲滿補助金，無挫敗感設計。
- **💾 本地自動存檔**：自動儲存至 `localStorage`，並支援 `.json` 存檔匯出與匯入。

---

## 🕹️ 操作說明

| 操作 | 說明 |
| :--- | :--- |
| 左鍵點擊／拖曳 | 鋪設道路／橋樑、劃分分區、建造設施或清理 |
| 右鍵拖曳 / `E` | 旋轉 3D 鏡頭視角 |
| 中鍵拖曳 / `WASD` / 方向鍵 | 平移鏡頭 |
| 滾輪 / 雙指捏合 | 放大／縮小鏡頭（支援手機／平板雙指操作） |
| `1`–`0` / `Q` / `F` / `M` / `B` | 快速切換建造工具 |
| `Space` | 暫停／繼續時間 |
| `R` | 鏡頭回到小鎮中心 |

---

## 🗂️ 專案架構

```text
src/
├── sim/                    # 純 TypeScript 模擬核心（無 Three.js 依賴）
│   ├── CityGrid.ts         # 32×32 地圖格點、道路四向拼接與座標轉換
│   ├── TerrainGenerator.ts # 河流、樹林與小山丘地形生成
│   ├── PowerWaterGraph.ts  # BFS 水電連通、污染與公共服務覆蓋計算
│   ├── QuestAndEvents.ts   # 6 項主線任務、8 枚貼紙與 5 種趣味事件
│   ├── Simulation.ts       # 成長模擬、稅率、小豬撲滿與小助手提示
│   └── SaveManager.ts      # v3 本地自動存檔與 JSON 匯出／匯入
├── render/                 # Three.js 3D 黏土渲染層
│   ├── TextureFactory.ts   # 黏土凹凸貼圖、草地與流動水面紋理
│   ├── AssetFactory.ts     # 圓角黏土建築、橋樑與七彩摩天輪
│   ├── EnvironmentRenderer.ts # 雕塑地形、球狀樹林、雲朵、路燈與彩球粒子
│   ├── VehicleRenderer.ts  # InstancedMesh 玩具車車流
│   ├── CameraRig.ts        # 平滑阻尼攝影機控制
│   └── CityRenderer.ts     # 攝影棚柔光、日夜 Bloom、Q 彈動畫與觸控手勢
├── audio/SoundFX.ts        # Web Audio API 合成木琴與彈跳音效
└── ui/HudController.ts     # Claymorphism 童趣介面、任務卡與貼紙簿
```

---

## 🛠️ 本地開發與部署

```bash
# 安裝依賴
npm install

# 啟動開發伺服器
npm run dev

# 執行模擬核心單元測試 (Vitest)
npm test

# 生產環境型別檢查與打包
npm run build
```

本專案透過 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 設定 CI/CD，推送至 `main` 分支時會自動執行測試、打包並部署至 GitHub Pages。

---

## 📄 授權條款

本專案採用 [MIT License](LICENSE) 授權。
