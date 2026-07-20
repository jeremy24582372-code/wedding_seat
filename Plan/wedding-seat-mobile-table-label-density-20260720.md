# 手機全景桌名列緊湊化任務

## 目標

依 `@mobile-designer` 規範，將 760px 以下座位圖的桌名列拆成 44px 觸控層與約 28px 可見層，修正按下「全景」降至 30% 後白色名稱區塊過高的問題，同時保留桌次選取、拖曳、改名與桌面版行為。

## 邊界

- 僅調整 `width <= 760px`；761px 以上與短橫向桌面模式保持原樣。
- 不修改全景演算法、縮放範圍、桌次座標、資料 schema、IndexedDB 或 npm 相依套件。
- 保留 44x44px 螢幕空間觸控目標；一般桌名可見層固定約 28px，改名輸入時可暫時展開至 44px。
- 保留工作樹內既有且無關的未提交變更。

## Checklist

- [x] 確認根因與 `check:mobile-workspace`／lint 基線通過。
- [x] 加入 44px 觸控層／28px 可見層的回歸契約。
- [x] 實作桌名可見層與手機專用狀態樣式。
- [x] 驗證全景、選取、拖曳、改名、鎖定與 760px／761px 邊界。
- [x] 執行 focused gates、lint、build 與差異審查。

## Review

- Status: Complete
- RED: 新增桌名可見層契約後，`check:mobile-workspace` 因缺少 `floor-plan__drag-handle-visual` 如預期失敗。
- GREEN: `check:mobile-workspace`、`check:phase5-dnd-refactor`、`check:phase5-desktop-ux`、`check:phase4-designer-ux`、`check:canvas-layer-order` 與 lint 均為 exit code 0。
- Geometry: 30%、65%、200% 的回歸契約皆解析為 44px 觸控層與 28px 一般可見層；改名輸入保留 44px／16px Safari 安全尺寸。
- Build: 標準 `npm run build` 被已知沙箱 `spawn EPERM` 擋在設定載入前；`vite build --configLoader native` 成功轉換 171 個模組並完成 production bundle。
- Browser QA: 本機瀏覽器依既有安全偏好拒絕 `127.0.0.1:4182`，未改用其他瀏覽器繞過；實機 iPhone Safari smoke 保留為發布前邊界。
- Review: 無阻塞性發現；變更未修改全景、資料、桌次事件或 761px 以上樣式，且保留工作樹既有的場地物件選取樣式與其他未提交內容。

