# 《神蝕：逆弒拉萊耶》(*PANTHEON ECLIPSE: R'lyeh Reckoning*)

> **Phase 0 Playable Vertical Slice (v0.7.0)** — Dark-Mythic 5×5 Spatial Altar Autobattler & Engine-Builder Roguelike for Steam (Solo Dev + AI Pipeline).

## 完整企劃與長遠規劃文件（Documentation）
| 文件 | 說明 |
| :--- | :--- |
| [**Master GDD v2.0 完整遊戲設計聖經**](./docs/GDD_MASTERPLAN.md) | 核心定位、世界觀與多結局、十大系統、6 專家平衡紅線、美術與 9 大畫面規範、留存飛輪、3 年商業與資料片規劃、Godot 4 C# 架構與版權合規 |
| [**本體 62 單位星階分佈與 18 大神職總表**](./docs/BASE_ROSTER_AND_TIERS.md) | 祭壇 Lv.1–5 嚴格分桶機率、希臘／北歐／埃及／深淵 62 單位清單、33 遺物刻印與 100% Lovecraft 公版稽核 |
| [**全週期開發與長線營運路線圖 (Phase 0–6)**](./docs/PRODUCTION_ROADMAP.md) | 從 Phase 0 原型驗證 → Godot 4 .NET 遷移 → Steam Next Fest 新品節 → v1.0 發售 → v1.1 創意工坊與兩部史詩資料片執行藍圖 |
| [**外部試玩與驗證 Gate 指南 (PLAYTEST)**](./docs/PLAYTEST.md) | 外部試玩版打包流程、8 題問卷清單、單局 JSON 匯出規格與 Gate 通過判準 |

## 專案特色
- **Q 版厚線條賽璐璐暗萌風格**：內建 **34 張 1:1 全幅地台立繪**（26 位可招募神明與神器＋8 位深淵／神話敵人）、**6 張 16:9 場景與星圖插畫**，以及全套自製賽璐璐 SVG UI 與 18 神職權能圖示（零系統 Emoji）。
- **星圖驅動戰役迴圈**：`標題畫面` → `3 種星使化身選擇` → `手繪立體遠征星圖（單擊進入主線神殿或闖入各域支線裂隙）` → `5×5 星界祭壇備戰` → `即時自動激戰` → `戰利品三選一` → `星圖推進新神域`。
- **5×5 星界祭壇與 `[R]` 90° 導流旋轉**：三種祭壇特殊神脈格（聖脈／深淵／壁壘）、空間箭頭連通增幅、雙向備戰席與自動三合一升星。
- **18 大神職防大雜燴架構（Anti-Soup）**：6 骨架神職 `[3/5/7]` ＋ 12 專精神職 `[2/4/6]`、T1 凡人嚴格單標籤、嚴格分桶商店機率與跨神系 10 組宿命彩蛋。
- **三層級道具系統**：全局遺物（不佔格）｜單位刻印裝備（單一戰鬥神明穿戴、售出退還）｜神器祭壇格（佔 1 格的四向發電機）。
- **即時激戰 ＋ `[SPACE]` 斷招干預**：黃道十二星座星象輪盤、頂部一體化深淵侵蝕調律條（清明／共鳴／狂化）、以及終戰拉萊耶沉睡者・克蘇魯 2.2 秒紅條預警斷招。

## 快速啟動（免外部 npm 依賴）
### 1. 本機開發伺服器（推薦）
```bash
npm start
# 或直接執行：node server.js
# 開啟瀏覽器訪問 http://127.0.0.1:8080/
```
*(若無 Node.js，亦可執行 `python -m http.server 8080` 開啟 http://127.0.0.1:8080/ )*

### 2. 產出可分享外部試玩 Build（自動隱藏開發沙盒＋標示試玩版）
```bash
npm run build:playtest
# 產出 dist/pantheon-eclipse-playtest/ 與 dist/pantheon-eclipse-playtest-v0.5.3.zip
```

## 自動化測試與平衡驗收
```bash
node tools/balance_sim.js
```
涵蓋所有 JSON Schema、34 張立繪與 6 張場景圖完整性、18 神職檢查、1,200 次商店嚴格分桶驗收與 900 場無頭蒙地卡羅流派戰鬥驗證。

## 常用快捷鍵
- `[R]` / 右鍵：旋轉選中神明導流方向 90°
- `[D]` 刷新商店 ｜ `[F]` 凍結商店 ｜ `[U]` 升級祭壇 ｜ `[1–5]` 購買商店格
- `[S]` / `Delete` 出售選中單位 ｜ `[ENTER]` 開啟激戰
- 戰鬥中：`[SPACE]` 施放星使干預／打斷 Boss 大招 ｜ `[X]` 切換 `1x / 2x / 3x` 倍速
