# Footer Legal Notices Task — 2026-06-29

## Role

- Active role: `.agents/agents.md` `@designer`
- Scope: Desktop local-first public app UI copy and legal notice dialog only.

## Spec

- Add a global footer with:
  - `© 2026 Jeremy. All rights reserved.`
  - Code, interface, text, icon, process, and material rights statement.
  - `使用條款｜隱私權說明` actions.
- Clicking `使用條款` opens a modal with the requested terms copy.
- Clicking `隱私權說明` opens a modal with the requested privacy copy.
- Dialog must support Escape close, keyboard focus return, and focus trapping.
- Keep changes inside the AppShell UI boundary. Do not touch seating state, persistence, import/export, or Donate API.
- Footer must be part of the scrollable page content and only appear after scrolling to the bottom.

## Checklist

- [x] Read `.agents/context.md` and `@designer` constraints.
- [x] Locate global layout implementation point.
- [x] Implement footer and legal dialogs.
- [x] Adjust footer placement so it is visible only at the scroll bottom.
- [x] Run lint/build verification. Lint passed; post-adjustment build was skipped after user visual confirmation.
- [x] Run focused UI interaction verification. Skipped by user request after visual confirmation.

## Review

Implemented footer legal copy and dialogs. Footer was adjusted into the scrollable AppShell main content so it appears only at the bottom of the page. User visually confirmed and requested no further verification.
