# 暖日雲端 POS（WarmPOS）

現代化、觸控優先（優先適配 iPad 橫向與桌面螢幕）的全功能雲端 POS 系統，整合 **九宮格滑動圖形鎖權限驗證**、**Firebase 即時同步 KDS 廚房看板**、**熱感應紙收據列印** 與 **LINE Messaging API / LIFF 生態系整合**。

## 預設測試圖形鎖路徑

九宮格節點編號（由左至右、由上至下）：

```text
0 — 1 — 2
|   |   |
3 — 4 — 5
|   |   |
6 — 7 — 8
```

- **店員權限（林小晴 · 點餐 / 掛單 / 結帳 / 查看當日訂單）**：`0-1-2-5-8`
- **店長權限（陳柏宇 · 全權限 / 退貨作廢 / 庫存改價 / 報表 / 圖形鎖管理）**：`0-3-6-7-8`

> 提示：圖形鎖畫面支援滑鼠拖曳、平板觸控滑動，以及鍵盤節點序列輸入（如 `01258`）。

## 系統路由

| 路由 | 功能說明 |
| :--- | :--- |
| `/` | 前台 POS 點餐、客製化規格、暫存掛單、結帳找零與 80mm 熱感應收據預覽 |
| `/kds` | 廚房即時出單看板（待製作 / 製作中 / 已完成、逾時提醒、提示音開關） |
| `/admin` | 店長營運後台（營收儀表板、作廢退貨回補庫存、商品與安全庫存管理、圖形鎖與稽核日誌、LINE Flex 預覽） |
| `/liff` | LINE LIFF 線上點餐入口（送出後直接進入 POS 與 KDS 待製作佇列） |
| `/api/line/send-receipt` | LINE Messaging API 電子收據 Flex Message 推播端點（支援 Mock / Live 模式） |
| `/api/line/notify-manager` | LINE 店長低庫存警報與打烊日報表推播端點 |
| `/api/liff/order` | LINE LIFF 線上點餐驗證端點 |

## 本地啟動方式

1. 確認已安裝 **Node.js 20+**。
2. 安裝相依套件並建立環境變數檔：

```bash
cp .env.example .env.local
npm install
npm run dev
```

3. 打開瀏覽器前往 `http://localhost:3000`。
   - 未填入 `.env.local` 金鑰時，系統自動啟用 **多視窗即時同步（BroadcastChannel + localStorage）** 與 **LINE Flex Message Mock 預覽模式**，可同時開啟 `/`、`/kds`、`/liff` 測試即時同步。

## Firebase / GitHub / Vercel 部署指南

1. **Firebase**：於 Firebase Console 建立專案與 Firestore Database，將 Web SDK 設定填入 `.env.local` 的 `NEXT_PUBLIC_FIREBASE_*` 欄位。
2. **GitHub**：將本專案推播至您的 GitHub Repository。
3. **Vercel**：於 Vercel 匯入該 GitHub Repository，並在 Environment Variables 填入 `.env.example` 中的 Firebase 與 LINE 憑證後即可部署上線。
