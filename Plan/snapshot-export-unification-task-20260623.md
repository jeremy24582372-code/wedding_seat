# Snapshot Export Unification Task - 2026-06-23

## Scope

- Use the `.agents/agents.md` `@engineer` role constraints.
- Keep the portable snapshot schema unchanged.
- Merge the visible export actions `匯出完整快照` and `匯出加密快照` into one `匯出完整快照` action.
- After clicking `匯出完整快照`, ask whether the user wants password encryption.
- Use a distinct encrypted snapshot extension so import can decide whether to request a password from the file name.

## Risks

- Backup/export copy is asserted by multiple source-smoke scripts.
- `useExport()` must keep passing `currentEvent` into `buildPortableSnapshot()`.
- Last-backup reminder must update for both plain and encrypted snapshot downloads.
- Existing dirty worktree changes are user-owned and must not be reverted.

## Verification Gates

- Focused source-contract checks for activity backup, designer UX, entry UX, and local persistence.
- Portable snapshot utility smoke.
- Lint and production build when feasible.
- Rendered desktop interaction check for the export choice dialog when verification is requested.

## Progress

- [x] Read KB bootstrap, project context, `@engineer` role, and export-related lessons.
- [x] Located snapshot export UI and hook paths.
- [x] Implement unified export choice.
- [x] Update encrypted export filename to use `.encrypted` instead of sharing the plain `.json` extension.
- [x] Route complete snapshot import through extension-driven password prompting.
- [x] Update copy and smoke contracts.
- [ ] Run final verification gates. Skipped per user request on 2026-06-23.

## Review

- `匯出完整快照` now asks whether to export plain JSON or an encrypted snapshot.
- Plain exports keep the normal `.json` file name.
- Encrypted exports use the `.encrypted` suffix.
- `匯入完整快照` accepts `.json` and `.encrypted`; only `.encrypted` prompts for the password before parsing.
- Final test/build/browser verification was intentionally skipped because the user said not to verify further.


