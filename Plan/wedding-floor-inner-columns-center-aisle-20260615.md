# 桌次圖內側直排靠近中央走道

日期：2026-06-15
狀態：完成

## 目標

- 讓 `12桌` 所在左內側直排與 `2桌` 所在右內側直排，等距往中央走道靠近。
- 中央走道固定比左右其他相鄰直排多 `8 mm`；例如左右間距設定 `25 mm` 時，中央走道為 `33 mm`。
- 保持置中的 `1桌`／`主桌` 水平位置不變。
- 不改桌子大小、上下位置、同一直排對齊或匯出共用 layout signature 契約。

## 實作方式

- 置中且位於一般桌列上方的 `1桌`／`主桌`，視為水平獨立錨點。
- 一般桌的水平直排排除該錨點後，再以頁面中央對稱計算間距。
- 左右其他相鄰直排使用滑桿設定值，中央兩條直排的距離固定額外增加 `8 mm`。
- 垂直間距仍由全部桌次共同計算。

## 驗證

- [x] `npm run check:floor-design-layout`
- [ ] `npm run check:floor-design-export`（既有 smoke 仍期待舊版 `19.5px / 9.4px / 5.6px` 標題字級）
- [ ] `npm run check:phase4-export-contract`（既有 smoke 仍期待已移除的 `WEDDING SEATING CHART`）
- [ ] `npm run check:floor-pdf-renderer`（既有 smoke 仍期待已移除的 `WEDDING SEATING CHART`）
- [x] `npm run check:floor-pdf-layout`
- [x] `npm run lint`
- [ ] `npm run build`（本次 `+8 mm` 修改依使用者指示不再驗證；沙箱內曾遇到已知 `spawn EPERM`）
- [ ] 桌機瀏覽器預覽確認（本機 Browser 無法連線 localhost；以 layout model 精確量測替代）

## Review

- 左右間距設定 `25 mm` 時，依完整桌位占用範圍計算，左右一般直排間距為 `25 mm`。
- `12桌` 直排至 `2桌` 直排的中央走道為 `33 mm`，固定多 `8 mm`。
- 兩條內側直排距頁面中央各 `22.96 mm`，保持左右對稱。
- 置中的 `1桌`／`主桌` 水平位置不變。
- 同一直排仍維持 X 軸對齊，桌子與座位點尺寸不變。
