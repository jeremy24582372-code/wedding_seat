# Agent Creator Update Task

## Scope

Update `.agents/agents.md` and `.agents/context.md` so project agents match the current Wedding Seating Helper state: public Local-first runtime, IndexedDB primary persistence, Google Sheets import-only flow, Cloudflare Pages production, and legacy Firebase treated as non-public/private integration code.

## Checklist

- [x] Read KB bootstrap and Wedding Seating project notes.
- [x] Load `agent-creator` skill instructions.
- [x] Inspect current project structure, package scripts, deployment files, and existing `.agents` files.
- [x] Replace stale Firebase-first context with concise current architecture context.
- [x] Keep `agents.md` role-only and move project facts into `context.md`.
- [x] Run verification commands.
- [x] Record review result.

## Review

- `agents.md` defines only role behavior and constraints: `@pm`, `@engineer`, `@designer`, `@release`, and `@qa`.
- `context.md` is now the authoritative project context for agents and records Local-first IndexedDB persistence, Google Sheets import-only behavior, Cloudflare Pages deployment, restore-grade backups, and legacy Firebase boundaries.
- Structural checks passed: `agents.md` is 91 lines, `context.md` is 154 lines, and old Firebase-first / PasswordGate / GitHub Pages-as-primary architecture statements no longer appear as active rules.
- `git diff --check -- .agents/agents.md .agents/context.md .agents/agent-creator-update-task.md` passed with only line-ending warnings about future CRLF normalization.
