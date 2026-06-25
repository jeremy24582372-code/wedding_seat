# 自訂桌型畫布編輯器任務（2026-06-24）

## Scope
- 依 @designer 規則維持桌面座位圖工作介面，不做行銷式改版。
- 不使用子查詢/子代理。
- 新增每桌 optional `customShape`，讓 `custom` 桌可在座位圖桌卡上拖曳角點調整桌型。
- 不改 Google Sheets 匯入欄位、不改正式 wedding floor design export。

## Checklist
- [x] 新增 customShape 正規化、預設形狀與角點操作工具。
- [x] `buildTableGeometry()` 支援 `customShape` 並保留 invalid fallback。
- [x] `updateTableSettings()` 與 `seatingIntegrity` 保留合法形狀、清理非法形狀。
- [x] `TableZone` 加入自訂桌角點編輯模式，鎖定桌不可編輯。
- [x] `AutoSeatCanvasPreview` 使用同一套 custom shape geometry。
- [x] 新增 focused smoke 並接入 `check:qa`。
- [ ] 執行指定 gate 與 browser smoke。

## Review
- 待驗證後補上執行結果與任何已知限制。