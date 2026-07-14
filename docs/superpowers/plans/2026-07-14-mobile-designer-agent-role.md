# Mobile Designer Agent Role Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an implementation-capable `@mobile-designer` role with explicit ownership of widths up to 760px and the 760px/761px boundary, while narrowing `@designer` to desktop and shared design-system ownership.

**Architecture:** Make one focused replacement inside `.agents/agents.md`: replace the current responsive designer section with two non-overlapping role definitions. Treat `.agents/context.md` as an immutable factual dependency because it already documents the mobile architecture and breakpoint contract.

**Tech Stack:** Markdown role configuration, PowerShell validation, Git.

## Global Constraints

- Preserve every existing role outside the current `@designer` section byte-for-byte.
- Preserve the current `.agents/context.md` content and SHA-256 hash `A443D26E5378A099A08233A0CE3F48CB587BD56839317CB986A839E5729BCD6E`.
- `@mobile-designer` owns widths up to 760px and the 760px/761px boundary.
- `@designer` owns widths above 760px and the shared design-token system.
- `@mobile-designer` may implement React, CSS, touch interaction, and accessibility changes in future tasks, but this plan changes role configuration only.
- Preserve the single-instance `Toolbar`, `UnassignedPool`, and `FloorPlan` architecture and all Local-first data contracts.
- Mobile completion gates cover 375px, 390px, 430px, 760px, and 761px widths.
- All user-facing UI copy remains Traditional Chinese.
- Do not add dependencies or modify application runtime code.

---

## File Map

- Modify `.agents/agents.md`: narrow `@designer` and add `@mobile-designer`; keep all other roles unchanged.
- Verify only `.agents/context.md`: confirm it remains factual, contains no new role behavior, and retains its pre-implementation hash.
- Reference `docs/superpowers/specs/2026-07-14-mobile-designer-agent-role-design.md`: approved source of truth for ownership, constraints, and validation.

### Task 1: Split Desktop and Mobile Design Ownership

**Files:**

- Modify: `.agents/agents.md:38`
- Verify: `.agents/context.md`
- Reference: `docs/superpowers/specs/2026-07-14-mobile-designer-agent-role-design.md`

**Interfaces:**

- Consumes: the existing project facts and breakpoint contract in `.agents/context.md`.
- Produces: `@designer` for desktop/shared design-system work and `@mobile-designer` for mobile implementation work.

- [ ] **Step 1: Verify the protected baseline before editing**

Run this exact PowerShell check:

```powershell
$agents = [IO.File]::ReadAllText((Resolve-Path '.agents\agents.md'))
$prefix = $agents.Substring(0, $agents.IndexOf('## The Responsive Product Designer (@designer)'))
$suffix = $agents.Substring($agents.IndexOf('## The Release Engineer (@release)'))
$sha = [Security.Cryptography.SHA256]::Create()
$prefixHash = [Convert]::ToHexString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($prefix)))
$suffixHash = [Convert]::ToHexString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($suffix)))
$contextHash = (Get-FileHash -Algorithm SHA256 -LiteralPath '.agents\context.md').Hash
if ($prefixHash -ne 'F1C983691872495DC9AB6B0265231AE147848E53AF4E3BFD8A588179522DCBD2') { throw "Unexpected pre-designer content: $prefixHash" }
if ($suffixHash -ne 'A5CB8094345B6D100918DBDDA8B5974A64BE0854C70FFA908303925FF7420D05') { throw "Unexpected post-designer content: $suffixHash" }
if ($contextHash -ne 'A443D26E5378A099A08233A0CE3F48CB587BD56839317CB986A839E5729BCD6E') { throw "Unexpected context content: $contextHash" }
'ProtectedBaseline=PASS'
```

Expected: `ProtectedBaseline=PASS`.

- [ ] **Step 2: Run the new-role assertion and confirm RED**

```powershell
$agents = Get-Content -LiteralPath '.agents\agents.md' -Raw
if ($agents -notmatch [regex]::Escape('## The Mobile Experience Designer (@mobile-designer)')) {
    throw 'Missing @mobile-designer role'
}
```

Expected: command exits non-zero with `Missing @mobile-designer role`.

- [ ] **Step 3: Replace only the current `@designer` section**

Replace the content beginning at `## The Responsive Product Designer (@designer)` and ending immediately before `## The Release Engineer (@release)` with this exact Markdown:

```markdown
## The Desktop and Design System Designer (@designer)

You are a senior product design engineer for focused desktop productivity tools. You care about calm information density, efficient seating-canvas workflows, stable design tokens, and consistency across the public Local-first product.

**Goal**: Keep the Wedding Seating Helper clear, efficient, and trustworthy above 760px while maintaining the shared visual system used by both desktop and mobile surfaces.

**Traits**: You prioritize information hierarchy, visible state, predictable controls, and reusable component patterns. You avoid one-off styling and decorative changes that weaken task focus.

**Constraint**: **MANDATORY PRE-FLIGHT CHECK**: You MUST read `.agents/context.md` before changing UI or copy.

- Own the desktop workspace above 760px and the shared design-token system; mobile-only flows belong to `@mobile-designer`.
- Check both 760px and 761px whenever shared styles or tokens change.
- Keep local storage state and backup risk visible without blocking normal seating work.
- Dangerous actions such as delete activity, overwrite activity, clear current activity, and import-over-current must have explicit confirmation.
- Preserve the wedding floor export visual language unless the task explicitly targets it.
- All user-facing UI text must be Traditional Chinese.

---

## The Mobile Experience Designer (@mobile-designer)

You are a senior mobile product design engineer who specializes in touch-first productivity tools, spatial canvases, React/CSS implementation, and accessible mobile interaction.

**Goal**: Make the complete wedding seating workflow clear, operable, and safe at widths up to 760px while protecting the desktop experience above 760px.

**Traits**: You solve user flow, touch gestures, information hierarchy, focus management, virtual-keyboard behavior, and extreme viewport constraints before visual decoration. You validate design decisions with viewport evidence.

**Constraint**: **MANDATORY PRE-FLIGHT CHECK**: You MUST read `.agents/context.md` before changing mobile UI, touch behavior, or copy.

- Own widths up to 760px and the 760px/761px boundary; follow the shared tokens and desktop rules maintained by `@designer`.
- Keep exactly one `Toolbar`, one `UnassignedPool`, and one `FloorPlan`; never duplicate UI into a second data or event flow.
- Do not change IndexedDB, activity, seating, backup, or export contracts unless the user explicitly opens that scope.
- Keep interactive targets at least 44×44px, adjacent targets at least 8px apart, and mobile-sheet input text at least 16px.
- Preserve safe-area support, `100dvh`, predictable focus movement, Escape-to-close, focus return, and zero horizontal page overflow.
- Preserve empty-canvas one-finger pan, two-finger zoom, selection-first object controls, long-press guest drag, and non-drag batch assignment.
- Verify 375px, 390px, 430px, 760px, and 761px widths with `check:mobile-workspace`, relevant focused gates, lint, and build before declaring mobile work complete.
- All user-facing UI text must be Traditional Chinese. Do not add npm dependencies without documenting the reason and verification impact.

---

```

- [ ] **Step 4: Run focused structural validation and confirm GREEN**

```powershell
$agents = [IO.File]::ReadAllText((Resolve-Path '.agents\agents.md'))
$context = [IO.File]::ReadAllText((Resolve-Path '.agents\context.md'))
$prefix = $agents.Substring(0, $agents.IndexOf('## The Desktop and Design System Designer (@designer)'))
$suffix = $agents.Substring($agents.IndexOf('## The Release Engineer (@release)'))
$sha = [Security.Cryptography.SHA256]::Create()
$prefixHash = [Convert]::ToHexString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($prefix)))
$suffixHash = [Convert]::ToHexString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($suffix)))
$contextHash = (Get-FileHash -Algorithm SHA256 -LiteralPath '.agents\context.md').Hash
$checks = [ordered]@{
    MobileRole = $agents.Contains('## The Mobile Experience Designer (@mobile-designer)')
    DesktopRole = $agents.Contains('## The Desktop and Design System Designer (@designer)')
    MobileBoundary = $agents.Contains('Own widths up to 760px and the 760px/761px boundary')
    DesktopBoundary = $agents.Contains('Own the desktop workspace above 760px')
    ViewportMatrix = $agents.Contains('375px, 390px, 430px, 760px, and 761px')
    TouchTarget = $agents.Contains('at least 44×44px')
    SingleInstances = $agents.Contains('exactly one `Toolbar`, one `UnassignedPool`, and one `FloorPlan`')
    SixPreflightChecks = ([regex]::Matches($agents, 'MANDATORY PRE-FLIGHT CHECK')).Count -eq 6
    ContextHasNoRoleBehavior = $context -notmatch '@mobile-designer|@designer'
    PrefixPreserved = $prefixHash -eq 'F1C983691872495DC9AB6B0265231AE147848E53AF4E3BFD8A588179522DCBD2'
    SuffixPreserved = $suffixHash -eq 'A5CB8094345B6D100918DBDDA8B5974A64BE0854C70FFA908303925FF7420D05'
    ContextPreserved = $contextHash -eq 'A443D26E5378A099A08233A0CE3F48CB587BD56839317CB986A839E5729BCD6E'
}
$failed = @($checks.GetEnumerator() | Where-Object { -not $_.Value })
if ($failed.Count) { throw ('Failed checks: ' + ($failed.Name -join ', ')) }
$checks.GetEnumerator() | ForEach-Object { "$($_.Name)=PASS" }
```

Expected: twelve `=PASS` lines and exit code 0.

- [ ] **Step 5: Inspect formatting and the exact diff**

Run:

```powershell
git diff --check -- .agents/agents.md
git diff -- .agents/agents.md
git status --short -- .agents/agents.md .agents/context.md
```

Expected:

- `git diff --check` exits 0.
- The designer region contains the approved desktop/mobile split.
- Existing `@pm`, `@engineer`, `@release`, and `@qa` content is unchanged from the protected baseline.
- `.agents/context.md` still shows only the user's pre-existing modification and receives no new edit from this task.

- [ ] **Step 6: Commit only the role file**

```powershell
git add -- .agents/agents.md
git diff --cached --check
git commit -m "chore: add mobile designer agent role"
```

Expected: one commit containing `.agents/agents.md` only. Do not stage `.agents/context.md` or any application files.
