# Local-first MVP Release Gate Scratch

## Verdict

Approved for desktop public MVP testing.

## Evidence

- `npm run check:qa` passed with escalation for known Vite/Rolldown sandbox `spawn EPERM`; production build completed.
- `npm run check:portable-snapshot` passed.
- `npm run check:phase6-conflicts` passed.
- `git diff --check` passed; only LF/CRLF warnings.
- Production preview smoke passed at `http://127.0.0.1:5191/wedding_seat/`:
  - Created activity `Phase7 Release 799519`.
  - Added guest `Phase7 Guest 799519`.
  - Reload kept current activity and guest.
  - Dashboard showed local data notice, conflict check, backup and import backup actions.
  - Visible body text did not include Firebase or Google Sheets write-back wording.
  - Console error/warning count: 0.
- Production preview PID 56600 was stopped; HTTP probe confirmed 5191 refused connection afterward.
- `rg` over `dist` and public runtime sources found no Firebase status, Firebase env, databaseURL, or Sheets write-back strings.

## P0 / P1 / P2

- P0: none found.
- P1: none found.
- P2:
  - Vite production bundle remains larger than 500 kB after minification; not a release blocker for this MVP.
  - Mobile/tablet support remains explicitly out of scope.
  - Cloudflare Pages deployment is Post-MVP and not completed in this local release gate.
  - Activity metadata editing can be refined later; current create/import flows preserve and display basic metadata.