# Handoff — Session overview feature shipped; CLAUDE.md docs update pending

**Updated:** 2026-05-07
**Branch:** `main` (synced with `origin/main`)
**Session length:** moderate — one feature built + several iterative tweaks + tooling setup

## Current goal

The active feature work — an in-session phase overview at the top-right of `<SessionView>` — is **done, merged, and deployed** (commit `9e95400`). This session is now in housekeeping mode: a CLAUDE.md refresh is staged but uncommitted, and a global `/handoff` slash command replaced a project-scoped one. No active feature task is in flight.

## State right now

- `main` is at `9e95400`, pushed, deployed (live at <https://hensobla.github.io/departures-app/>).
- Working tree has **one uncommitted file**: `CLAUDE.md` (29 lines changed, mostly +16/-13 in the structural map, pitfalls list, and "Most-recent state" section to reflect the new SessionOverview component).
- The `/handoff` slash command exists only as a **global user-level skill** at `~/.claude/skills/handoff/SKILL.md`. The previous project-scoped version at `.claude/skills/handoff/SKILL.md` was deleted earlier in the session. `.claude/` is gitignored, so neither version travels with the repo.
- No active branches besides `main`. All feature branches (`session-overview`, `algorithm-update`, `session-tips`) have been merged and deleted.

## What was done this session

1. **Built `<SessionOverview>` component** ([src/App.jsx](src/App.jsx) ~lines 2019–2153). Top-right list icon in `<SessionView>` toggles it. Single bordered card with thin-line separators showing all warm-ups, settles, and rehearsal. Active row highlighted with live countdown. Done rows greyed with check. Rehearsal stands out (italic serif, larger font, clay-deep tint).
2. **Inline "Next Step ›" pill** on the just-completed row. Replaces the duration display. Tapping it both advances the phase AND closes the overview in one tap (via the `onAdvance` prop wired from `<SessionView>`).
3. **`pulse-row-bg` keyframe** added to [src/index.css](src/index.css) (lines 156–164). Gently cycles background between 5% and 18% clay tint, applied to the just-completed row to draw attention.
4. **Fixed pause-state countdown bug** in SessionOverview — the active row's `displaySeconds` was gated only on `running`, so paused state fell through to `p.durationSeconds` (full phase length). Now uses `remaining` for both `running` AND `paused`. ([src/App.jsx:2057–2062](src/App.jsx)).
5. **Removed the cue text pulse** on standard `<SessionView>`. The `phaseCue()` line (e.g., "Step outside") no longer fades in/out during the waiting state — sits steady now ([src/App.jsx:1939](src/App.jsx)).
6. **Merged all of the above** to `main` as commit `9e95400`. Deploy ✓ (build 20s + deploy 10s).
7. **Slash-command setup** — tried project-scoped `/handoff` at `.claude/commands/handoff.md`, then `.claude/skills/handoff/SKILL.md`. Both failed (file-watcher issues + a Claude Code agent gave incorrect frontmatter advice). User created a global one at `~/.claude/skills/handoff/SKILL.md` instead and asked me to remove the project version.
8. **Refreshed CLAUDE.md** (uncommitted) — bumped structural-map line numbers (everything past `<SessionView>` shifted ~134 lines), added a `<SessionOverview>` row, added pitfall #9 about the paused-state countdown bug, updated "Most-recent state" with the new commit hash and the SessionOverview bullet at the top.

## Key decisions and why

| Decision | Rationale | Alternatives rejected |
|---|---|---|
| Advance button lives **inline on the just-completed row** (replacing the duration) rather than as a sticky bottom CTA | User explicitly asked for "contextual to the step the user is currently on" and "smaller to properly accommodate the space" — inline is the most contextual interpretation and lets the row's pulse animation tie the eye directly to the action | Sticky full-width bottom CTA (original first cut) — too heavy; user explicitly rejected |
| Button label is **always "Next Step ›"** | User asked for it explicitly when the timer finishes — wanted consistency over phase-specific labels like "Settle ›" / "Finish" | Phase-specific labels (initial implementation) — user explicitly changed this |
| Rehearsal row uses **clay-deep background tint with NO left border** | User said the left border was "too similar to the active state" — needed a different differentiation strategy. Used italic serif label + larger font (19px label / 24px duration) + clay-deep tint + bigger icon circle (36×36) instead | 3px clay-deep left border (initial) — user rejected as too similar to active state's clay border |
| Pause-state countdown uses `remaining` | Functional correctness — the previous gate (only `running`) meant the overview showed the wrong number while paused | None — straightforward bug |
| Cue text pulse removed entirely (no flag) | User said it was distracting. No conditional override considered — simple removal | Toggle in dev tools (overkill) |
| Global `/handoff` skill, not project-scoped | User decided after the project-scoped one had multiple setup issues (directory file-watcher quirks, file-format confusion). Wanted it available across all projects, not just this one | Project `.claude/skills/handoff/SKILL.md` (deleted this session) |

## Approaches that didn't work

- **Custom slash command at `.claude/commands/handoff.md`** — Claude Code's file watcher doesn't pick up newly-created `.claude/` subdirectories until restart, and even after restart this format wasn't recognized cleanly. Moved to skill format.
- **Adding `name:` to skill frontmatter** based on agent advice — per the actual Claude Code docs, `name:` is optional and defaults to the directory name. The advice was a hallucination; the real fix was using the skill format at `.claude/skills/<name>/SKILL.md` and restarting.
- **Trying to drive the `Skip this phase` button programmatically via `osascript`-driven preview** mid-session — the preview server dropped between actions. Switched to injecting an active session directly into `localStorage` with a known `pausedRemaining` value to verify the pause fix cleanly.

## Files touched

- **Modified:** [src/App.jsx](src/App.jsx) — `<SessionView>` got the overview button + cue-pulse removed; `<SessionOverview>` component added/iterated; advance handler wired
- **Modified:** [src/index.css](src/index.css) — added `pulse-row-bg` keyframe + class (lines 156–164)
- **Modified (uncommitted):** [CLAUDE.md](CLAUDE.md) — structural map, pitfall list, most-recent state
- **Created (gitignored):** `~/.claude/skills/handoff/SKILL.md` — global slash command (user-level, not project)
- **Deleted:** `.claude/skills/handoff/SKILL.md` and `.claude/commands/handoff.md` — earlier attempts at project-scoped handoff command, replaced by the global one

## Git state

```
On branch main
Your branch is up to date with 'origin/main'.

Changes not staged for commit:
	modified:   CLAUDE.md

no changes added to commit
```

```
 CLAUDE.md | 29 ++++++++++++++++-------------
 1 file changed, 16 insertions(+), 13 deletions(-)
```

Recent commits:

```
9e95400 Merge session-overview: in-session phase overview
ed0097f Session overview during sessions
2821bcf CLAUDE.md: refresh for tips, inspector, and demonstrated-best algorithm
b1407ba Merge algorithm-update: demonstrated-best progression model
ce41dd6 Algorithm: demonstrated-best progression with verify-best dialog
0a9af0a Merge session-tips: in-session tips + algorithm inspector
010980f Tips: make src/tips.numbers the source of truth
e4660da Algorithm inspector dev tool
289fcf2 Session tips: rotating prompts loaded from src/tips.csv
```

## Immediate next steps

1. **Decide whether to commit the CLAUDE.md refresh.** It's a docs-only update reflecting work already shipped — commit it directly to `main` (no branch needed) with a one-line message like "CLAUDE.md: refresh for in-session overview". Then `git push origin main` (will trigger a no-op Pages redeploy of identical content).
2. **Start the next feature on a new branch.** Per the project convention in CLAUDE.md, run `git checkout -b <feature-name>` before touching code.
3. **(Optional)** Force-close the installed iPhone PWA and reopen to verify the session-overview feature looks right on the actual surface the user uses.

## Open questions / blockers

- None blocking. The user could plausibly want to commit CLAUDE.md as part of starting the next feature instead of as its own commit — small judgment call, defer to them.

## Gotchas for the next session

- **`.claude/` is gitignored.** Any slash commands, settings, or skills placed in `.claude/` won't be tracked. The `/handoff` command works because it lives at `~/.claude/skills/handoff/SKILL.md` (user-level), not in the project. If you ever need a project-scoped Claude Code skill that travels with the repo, either remove `.claude` from `.gitignore` or add an exception like `!.claude/skills/`.
- **`src/tips.numbers` is the source of truth for the tips library.** `src/tips.csv` is regenerated from it by `scripts/tips-export.sh` on `predev`/`prebuild`. Editing the CSV by hand will work for one dev cycle but get overwritten next time the script runs. On non-macOS the script is a silent no-op (CI builds use the committed CSV as-is).
- **The dev preview server occasionally drops** during long sessions (happened once mid-test). If `preview_eval`/`preview_screenshot` return "Server not found", call `preview_start` with `name: "vite-dev"` to restart it.
- **Per CLAUDE.md, `App.jsx` is intentionally monolithic** (~3,800 lines). Don't try to "modernize" by splitting it up unless explicitly asked. New components are appended; never extract into separate files preemptively.
- **The `/handoff` command (this one) only works on this machine** until someone configures their global `~/.claude/skills/handoff/` similarly. For a fresh dev pulling the repo, the session-continuity story is just `HANDOFF.md` + `CLAUDE.md` in the repo root.
