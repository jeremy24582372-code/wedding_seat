# Phase 6 @engineer：衝突檢查與自動排座保留強化

## 狀態

完成。

## 目標

保留既有 preview-first auto-seat，新增公開版最需要的衝突檢查，避免在活動交付前漏掉資料與座位問題。

## 本 Phase 實作範圍

- [x] 新增 pure utility：`src/utils/seatingConflicts.js`。
- [x] 檢查未安排賓客。
- [x] 檢查重複安排。
- [x] 檢查桌位超過容量與 10-seat hard limit。
- [x] 檢查空桌。
- [x] 檢查主桌尚未安排賓客。
- [x] 檢查 same-table 群組被拆或部分未安排。
- [x] 檢查 locked assignment 中未入座的鎖定賓客。
- [x] 將特殊餐食 / 備註作為 notice 提醒。
- [x] 總覽頁新增「衝突檢查」摘要與前 6 個問題列表。
- [x] 保留 auto-seat preview-first 與 fingerprint protection，不改核心自動排座流程。
- [x] 新增 `scripts/check-phase6-conflicts.mjs` 並納入 `check:qa`。

## 驗收結果

- [x] `npm run check:phase6-conflicts`：通過。
- [x] `npm run check:phase1-data-integrity`：通過。
- [x] `npm run check:phase3-auto-seat-groups`：通過。
- [x] `npm run lint`：通過。
- [x] `npm run check:qa`：sandbox 內所有 Node gates 與 lint 通過，production build 因已知 Vite/Rolldown `spawn EPERM` 失敗；依 KB lesson 043 使用 escalated `npm run check:qa` 重跑後通過，包含 production build。
- [x] `git diff --check`：通過；僅有 Windows LF/CRLF 提醒。

## 決策

- `seatingConflicts` 是 pure utility，讓 QA 與未來 UI 可以直接驗證，不依賴 React render。
- 本 Phase 只做摘要與問題列表，不做點擊定位到座位圖；定位互動可作為後續 enhancement。
- 主桌檢查採「主桌空置」作為 warning，不要求主桌必須坐滿，避免婚宴實務上可接受的空位被誤判成 blocker。
- 特殊餐食列為 notice，不阻斷 release。
- 本 Phase 不新增 npm dependency。

## Review

Phase 6 通過。衝突檢查已覆蓋本計畫列出的公開版 MVP 風險類型，且 auto-seat preview-first 行為由既有與新增 gate 保護。