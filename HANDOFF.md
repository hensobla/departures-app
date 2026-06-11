# Handoff — warmup-preferences branch merged and deployed

**Updated:** 2026-06-10
**Branch:** `main` (synced with `origin/main` at `cef023a`)
**Session length:** long — two sessions stitched together via context summary

## Current goal

The large `warmup-preferences` feature branch is now merged and deploying. No active feature work is in flight. The natural next steps are: (1) decide what to build next, or (2) polish any rough edges that surface once the deploy is live on the iPhone.

## State right now

- `main` is at `cef023a` ("Merge branch 'warmup-preferences'"), pushed, CI deploying to GitHub Pages.
- Working tree is clean, no uncommitted changes.
- Branch `warmup-preferences` has been deleted.
- `tips.csv` still has two entries with em-dashes and "he's" — mentioned to user last session as a follow-up requiring Numbers.app; Claude can't fix it directly.

## What was done this session

- **Onboarding illustrations added** — Five SVGs (`public/onboarding-1.svg` through `public/onboarding-5.svg`) added from user-provided files (originally loose in project root, now in `public/`). Root copies deleted.
- **Onboarding component reworked** (`src/App.jsx` ~lines 4328–4390) — Removed `card p-6` wrapper so text sits bare on the app background. Removed old inline decorations (mini progress chart on welcome screen, step-block diagram on flow screen). Each screen's illustration renders from `${import.meta.env.BASE_URL}onboarding-N.svg`.
- **SVG layout: fills remaining vh** — Text section has natural height; image zone uses `flex-1 min-h-0` with `display:flex; align-items:center; justify-content:center`; img uses `width:100%; height:100%; objectFit:contain`. Verified all 5 screens: `scroll: false`, image heights 378–590px depending on text length. Nothing can overflow the viewport.
- **Committed, merged, pushed** — Three commits on `warmup-preferences` (`0079474`, `57e6753`, `b1ef114`) plus merge commit `cef023a` on main.

## Key decisions and why

| Decision | Rationale | Alternatives rejected |
|---|---|---|
| SVGs in `public/` not `src/` | Public assets are served at the base URL without hashing; no import needed; Vite convention for images referenced by URL | Importing via `src/` would hash filenames (fine) but requires an import statement per file |
| `${import.meta.env.BASE_URL}onboarding-N.svg` for src | Resolves to `/` in dev and `/departures-app/` in production without any hardcoding | Hardcoded `/departures-app/` path would break dev |
| Image zone as `flex-1 min-h-0` sibling (not inside scroll container) | User requirement: SVG fills all available vh with no scrolling; text takes its natural height, image gets the rest | Previous approach (SVG at bottom of scrollable content) worked but allowed scroll when SVG was tall |
| Kept ratings list + GoalCard above the SVG on their respective screens | These are functional/interactive UI that users need to act on, not decorations | Putting GoalCard below SVG would feel like an afterthought |
| Removed old inline welcome/flow decorations | New SVGs are full illustrations for those screens; the old mini chart and step-block diagram are redundant | Could have kept both, but it was cluttered and the SVGs supersede them |

## Files touched

- **Created:** `public/onboarding-1.svg` through `public/onboarding-5.svg` — illustration for each onboarding screen
- **Modified:** `src/App.jsx` — onboarding component restructured (lines ~4328–4390)
- **Deleted from root (untracked):** `onboarding-1.png` through `onboarding-5.png`, `onboarding-1.svg` through `onboarding-5.svg` — original loose files, now properly housed in `public/`

## Git state

```
On branch main
Your branch is up to date with 'origin/main'.

nothing to commit, working tree clean
```

Recent commits:
```
cef023a Merge branch 'warmup-preferences'
b1ef114 Onboarding SVGs: update to latest versions of screens 1 and 4
57e6753 Onboarding: SVG fills all remaining vh, no scroll
0079474 Onboarding: illustrated screens with per-step SVGs
6010f7d Welcome back: custom start time; remove Home inactivity tile
d0c8c51 Welcome-back screen: choice, pace, and road-back preview chart
7934658 Recovery mode: paced multi-session climb back after time away
8f82e2a Rehearsal duration gets a seconds wheel (0/15/30/45) everywhere
```

## Immediate next steps

1. **Verify the deploy** — After CI finishes, force-close the installed iPhone PWA and reopen to confirm the illustrated onboarding, recovery mode, and all warmup-preferences changes look right on device. Command: `gh run watch $(gh run list --limit 1 --json databaseId -q '.[0].databaseId') --exit-status`
2. **Fix tips.csv em-dashes** — Two tips entries still have em-dashes and "he's". Edit `src/tips.numbers` in Numbers.app, then run `npm run tips:export` to regenerate `src/tips.csv`. Commit both files.
3. **Start next feature on a new branch** — `git checkout -b feature-name` per project convention before touching any code.

## Open questions / blockers

- No blockers. User hasn't indicated what the next feature is.

## Gotchas for the next session

- **`tips.csv` regeneration** — `src/tips.numbers` is the source of truth. Editing `tips.csv` directly works for one dev cycle but gets overwritten when `predev`/`prebuild` runs the export script. Always edit `.numbers` and run `npm run tips:export`.
- **Onboarding only shows once per device** — The onboarding view fires when `!storageGet('onboardingDismissed') && hist.length === 0`. To test it in dev, open the app, click the ⓘ icon (top-left of Home) to re-open it via `showOnboarding()`. For the first-run dual-card variant (with "Current best" GoalCard), you'd need to clear `onboardingDismissed` from localStorage.
- **SVG illustration sizing** — `objectFit: contain` is used so landscape images don't distort. For the portrait screen 4 (`onboarding-4.svg`, 1024×1536 viewBox), this means the image is width-constrained, with some empty space above/below on wider screens. This is intentional.
- **`App.jsx` is intentionally monolithic** (~4500 lines). Don't split it unless asked.
- **Recovery mode derives entirely from history markers** — `activeRecovery(sorted)` walks `interpretedAs`/`recoveryPace` fields on session records. There's no separate storage key for "is in recovery mode."
