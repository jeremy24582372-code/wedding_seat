# Wedding Seat Mobile Layer Order Controls

## Status

Complete under `@mobile-designer` with command and rendered-browser evidence.

## Scope

- [x] Confirm the Safari overlap root cause.
- [x] Approve the single-row four-action design.
- [x] Add a failing mobile workspace regression contract.
- [x] Rename the panel heading to `圖層順序`.
- [x] Keep all four 44×44px sorting actions visible with 8px spacing at widths up to 760px.
- [x] Keep layer rows content-sized so the scrollable list never compresses 44px touch targets.
- [x] Verify focused gates, lint, build, 375/390/430/760/761px geometry, and one reorder interaction.

## Constraints

- Preserve the existing layer state and callbacks.
- Preserve the desktop experience above 760px.
- Preserve existing design tokens and add no dependencies.

## Review

- TDD RED: the first focused run failed on the missing `圖層順序` heading; the strengthened row-sizing contract then failed on missing `grid-auto-rows: max-content`.
- TDD GREEN: `check:mobile-workspace` and `check:canvas-layer-order` passed after the minimal JSX/CSS changes.
- Root cause: the 440px-high grid list compressed ten automatic tracks to about 40.4px, so 44px action buttons overflowed each row. Mobile rows now use content-sized tracks and the list scrolls vertically.
- Browser geometry: 375, 390, 430, and 760px reported 44×44px buttons, 8px minimum gaps, all buttons inside 53.3px rows, and no horizontal page overflow. At 761px, the mobile media query was false and desktop 28px controls remained intact.
- Interaction: clicking `將 9桌 下移一層` changed display order from `10桌, 9桌, 8桌` to `10桌, 8桌, 9桌`.
- Browser health: local URL and title matched, DOM was nonblank, no Vite/Next overlay appeared, and console error/warn logs were empty.
- Final commands: `check:mobile-workspace`, `check:canvas-layer-order`, `lint`, `build`, and `git diff --check` all exited 0; build retained only the existing chunk-size warning.
- Remaining boundary: Codex in-app Browser verified Chromium rendering; final real-device iPhone Safari smoke remains external.
