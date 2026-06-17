---
title: "桌次圖匯出排列模式切換"
date: 2026-06-17
status: completed
---

# 桌次圖匯出排列模式切換

## 目標

讓桌次圖預覽的桌距行為明確分成兩種模式：

- `保留原有桌距`：保留 source-position 幾何；間距數值只作為警示門檻。
- `依據設定調整`：使用 aligned-grid 幾何；間距數值會移動列印輸出桌心，但不改互動畫布位置。

預覽開啟時預設選取 `依據設定調整`，預設值為左右最小間距 `31 mm`、上下最小間距 `16 mm`、姓名字體大小 `140%`。

## Checklist

- [x] 在 `FloorDesignExportModal` 加入匯出排列模式狀態。
- [x] 將選取模式傳入預覽與匯出的 layout model。
- [x] 更新 modal 文案與控制項，對應兩個模式名稱。
- [x] 新增或更新 smoke checks，覆蓋模式切換與選取後的 layout 行為。
- [x] 將預覽預設選單調整為 `依據設定調整`、`31 / 16 / 140%`。
- [x] 調整模式 radio card 樣式，讓預設選單接近 QA 參考圖。
- [x] 執行聚焦 layout/export/UX 驗證。
- [x] 執行 lint/build，或記錄阻塞原因。

## Review

已在 `FloorDesignExportModal` 實作匯出排列模式切換，並依 QA 參考圖更新預覽預設選單。

### 行為

- `依據設定調整` 是預設模式，對應 `aligned-grid`。
- 預設左右最小間距為 `31 mm`，上下最小間距為 `16 mm`，姓名字體大小為 `140%`。
- `保留原有桌距` 對應 `source-position`，間距設定只作為警示門檻。
- `依據設定調整` 會將選取的左右/上下間距套用到列印桌心位置。
- 切換模式後，既有預覽會標記為過期、停用匯出，必須重新產生預覽。
- 預覽解析結果會顯示使用者可讀的模式名稱。
- 模式選單使用 radio card：選取狀態以淡紅背景、紅色邊框與實心 radio 呈現。

### 驗證

- `node scripts\check-floor-design-layout.mjs` passed.
- `node scripts\check-floor-design-export.mjs` passed.
- `node scripts\check-phase4-designer-ux.mjs` passed.
- `npm run lint` passed.
- `npm run build` 在沙盒中遇到已知 Vite/Rolldown `spawn EPERM`；升權後 `npm run build` 通過，只剩既有 chunk-size warning。
- 沙盒中的 `npm run check:qa` 跑到 production build 時遇到同一個 `spawn EPERM`；升權後 `npm run check:qa` 通過，只剩既有 chunk-size warning 與已知 RTDB live-concurrency note。
- Browser 驗證使用 5188 port 的隔離 Vite config/env 與 Firebase 本機模式。modal 開啟後預設為 `保留原有桌距` 且 signature 為 `mode:source-position`；切換到 `依據設定調整` 後 signature 變成 `mode:aligned-grid`；模式切換時匯出會先停用，重新產生預覽後才重新開放。

### 2026-06-17 預設選單調整驗證

- `node scripts\check-phase4-designer-ux.mjs` passed，並新增檢查預設 `layoutMode: LAYOUT_MODE_ALIGNED_GRID`、`31 / 16 / 1.4` 與自訂 radio 樣式。
- `node scripts\check-floor-design-layout.mjs` passed.
- `node scripts\check-floor-design-export.mjs` passed.
- `npm run lint` passed.
- `npm run build` 在沙盒中遇到已知 Vite/Rolldown `spawn EPERM`；依 `kb-lessons-043` 升權重跑後通過，只剩既有 chunk-size warning。
- 沙盒中的 `npm run check:qa` 已通過所有 phase 到 production build 前，production build 階段遇到同一個 `spawn EPERM`。嘗試升權重跑 `npm run check:qa` 時被系統用量限制拒絕，因此本輪沒有完整升權 QA 結果；已用前述 phase 通過結果加獨立升權 build 通過作為替代證據。
- Browser 實測嘗試用 build 後的 `dist` 靜態預覽驗證，但 in-app browser 安全策略拒絕開啟 `http://127.0.0.1:5190/`；未使用其它 browser 或 raw 方式繞過。
