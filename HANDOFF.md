# Handoff — Aesthetic exploration on `aesthetics` branch

**Updated:** 2026-06-11
**Branch:** `aesthetics` (created this session, branched off `main` at `17ab604`)

## Current goal

User wanted to "play with aesthetics" of the Home screen — felt the production look was too dense / business-dashboard-like. We explored several directions, none committed to as the new default. The exploratory variants are kept reachable through a dev-tool toggle so the user can keep deciding without losing the experiments.

## State right now

`Default` home is the production look from `main` — visually unchanged from before the branch. Two exploratory home variants (`Journey`, `Pet`) live alongside it, selectable from **Settings → Developer tools → Home variant**. A small unrelated SVG-recolor change ships at the same time: onboarding artwork now retints via theme.

All work is committed and live on `main` (the user invoked `/handoff commit push merge`, which the last step of this session is carrying out — see Git state below for outcome).

## What was done this session

- **Home aesthetic explorations** (all in `src/App.jsx`):
  - First pass dissolved card chrome on Home → user said "lacking structure"
  - Second pass added Swiss-grid hairlines + eyebrows → user said hairlines unnecessary, buttons too quiet, "might not be the right direction"
  - Pivoted to content-first thinking: proposed milestones / narrative / journey / pet-identity directions
  - Built **Journey variant** with a Start-Now-Goal horizontal bar, then on user feedback replaced it with a **long meandering "hand-drawn trail" (`JourneyTrail`)** — every past session is a colored pebble along the path, latest is a haloed clay dot, projected sessions are hollow rings, goal sits at the far end
  - Built **Pet variant** — pet name in italic serif as the page anchor, `DAY N · BEST Xh Ym` below, big time below that, chart hidden behind a "View progress" link
  - **`Swiss` option removed** at the user's request — the leftover variant code lives in the file but isn't reachable from the toggle
  - **Default home restored** as the production look
- **`homeVariant` setting** added with `'default' | 'journey' | 'pet'` values
  - State + localStorage persistence in the App-level settings effects (`src/App.jsx` near `chartAnimSpeed`)
  - 3-way segmented control rendered in `TestProfilesView` (Settings → Developer tools)
- **Onboarding SVGs auto-retint with theme** — `<img>` swapped for a `<div>` using `mask-image: url(onboarding-N.svg)` + `background: var(--ink)`. Light mode paints them near-black (`#1F1915`); dark mode paints them cream (`#F0E8DC`). No SVG edits required.
- **`LastSevenDaysStrip` refactored** from a self-wrapping card button into a pure dots-row primitive. Each Home variant now wraps it differently (Default re-adds the full card + eyebrow + "View calendar" pill).

## Key decisions and why

| Decision | Rationale | Alternatives rejected |
|---|---|---|
| Keep Journey + Pet reachable via dev toggle, not commit to either | User said "I'm not ready to commit to any of these ideas" | Pick one and merge it; revert all aesthetic work |
| Trail uses `path.getTotalLength()` + `getPointAtLength()` in `useLayoutEffect` | Bezier dot-placement math is hairy by hand; SVG DOM API handles it cleanly | Pre-computed sample points along the path; Rough.js library |
| Dot radius scales with `pastCount` (60 sessions → r=2.25, 20 → r=3, ≤20 → r=4) | A 60-session trail otherwise crowds the dots into a continuous line | Subsample to last N sessions, breaks the "all sessions visible" feel the user asked for |
| `--ink` instead of a fixed dark/light hex for onboarding SVG recolor | `--ink` is already theme-aware in `index.css` — no extra CSS needed | Two separate vars; CSS `prefers-color-scheme` rules in JSX inline styles (doesn't work — inline styles can't carry media queries) |
| `JourneyPath` (horizontal bar) component kept in the file | User might want to A/B it against the trail | Delete it; user has to ask for re-implementation if they want it back |

## Approaches that didn't work

- **Swiss grid layout with hairlines and small-caps eyebrows** — felt institutional/cold to the user. Hairlines explicitly disliked. Lesson for next exploration: this app's earthy palette doesn't pair with strict Swiss rigor.
- **Text-link "VIEW ALL →" / "CALENDAR →" actions on Swiss** — user said "almost unnoticeable." Fix that landed: clay color + chevron icon makes a quiet text link visible without it becoming a pill button.
- **Card-dissolution pass (no chrome, no labels)** — too much structure removed. The page felt formless. Showed that the original card chrome was carrying real structural weight.

## Files touched

- **Modified:** `src/App.jsx` (584-line diff, +477/-110) — Home variants, JourneyTrail, Pet block, dev-tool toggle, onboarding mask, LastSevenDaysStrip refactor
- **Modified:** `public/onboarding-1.svg` — small SVG editor-induced path edit (no visual change; happened while the user opened the file in their editor)
- **Untracked:** `public/onboarding-1.af~lock~` — Affinity Designer lock file, should be ignored, do NOT commit

## Git state (at handoff start, before commit/push/merge)

```
On branch aesthetics
Changes not staged for commit:
	modified:   public/onboarding-1.svg
	modified:   src/App.jsx

Untracked files:
	public/onboarding-1.af~lock~
```

User invoked `/handoff commit push merge`. After writing this file, the next steps in this session are:
1. Commit `src/App.jsx` and `public/onboarding-1.svg` on `aesthetics` (skip the `.af~lock~` editor lock)
2. Merge `aesthetics` into `main` with `--no-ff` per CLAUDE.md workflow
3. Push `origin/main`
4. Watch the GH Action deploy

## Immediate next steps

If this session is being resumed before the user has made up their mind on a direction:

1. **Ask which variant they want to explore next** (or whether to revisit Default). Don't assume — the explicit message was "I'm not ready to commit to any of these ideas."
2. Open Settings → Developer tools → Home variant in the running dev server (port 5179) and toggle through to remind yourself what each one looks like.
3. The Journey trail (`JourneyTrail` in `src/App.jsx`, defined just above the `Home` component) is the most polished of the experiments. If the next iteration is on a trail concept, the open questions noted in the conversation are:
   - Path direction (currently bottom-left → top-right; could go top-down)
   - True hand-drawn jitter (would need `feTurbulence` on both the path and the dots so they stay aligned)
   - First-session marker (no distinct "you started here" treatment yet)
   - Whether the redundant "View progress →" link below the tappable trail should go away

## Open questions

- Which variant (if any) the user wants to commit to as the new default.
- Whether the Pet variant's pet-name anchor should be centered (current — feels poetic) or left-aligned (would match the rest of the app's grid).
- Whether the trail's final segment should remain nearly-horizontal (feels "the road ahead is straightforward") or climb more steeply to the goal pebble.

## Gotchas for the next session

- **Console errors during hot reloads are stale.** The `<Home>` component logs React error boundaries during multi-step edits when the file is briefly in a broken JSX state. Always reload and re-check after a clean save before believing the page is broken. Look at the actual rendered DOM via `preview_eval` rather than trusting the console buffer.
- **`SEED_HISTORY` data shifted between session screenshots** — the user opened the app at different "demo states" so session number went from 61 → 18 partway through. Both are correct; don't chase data anomalies that are actually just preset switches.
- **`public/onboarding-1.af~lock~`** is an Affinity Designer auto-save lock and must NEVER be committed. If you see it in `git status`, leave it alone.
- **The onboarding-1.svg has a tiny path edit** that the user's editor produced incidentally. The visual is unchanged; the change is structural (a `ZM` was added to merge two sub-paths). Safe to commit.
- **`LastSevenDaysStrip` no longer self-wraps** — if you reuse it elsewhere, you need to add your own tap target + label. The Default variant of Home re-creates the original card + Calendar pill wrap inline.
- **`JourneyPath` component is dead code** — kept as a backup horizontal-bar visualization in case the user wants to A/B against the trail. Don't refactor it away without checking.
- **A stored `homeVariant: 'swiss'` from before the rename** is gracefully handled — the load validator only accepts `['default','journey','pet']`, so old `'swiss'` values silently fall through to `'default'`.
