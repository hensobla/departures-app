import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, CartesianGrid, Tooltip, ReferenceLine } from 'recharts';
import {
  Play, Pause, SkipForward, X, Volume2, VolumeX, Shuffle,
  ChevronLeft, RotateCcw, Check, Download, Upload, Clock, ChevronRight,
  Pencil, Trash2, Plus, Target, TrendingUp, TrendingDown, Info,
  DoorOpen, Heart, Share, MoreVertical, Settings as SettingsIcon,
  Bell, BellOff, Gauge, Calendar as CalendarIcon,
  Sun, Moon, Monitor, List, SlidersHorizontal
} from 'lucide-react';
import tipsCsv from './tips.csv?raw';

/* =====================================================================
   SEED DATA — 17 sessions (1-16 from spreadsheet 1/19–3/6, 17 from app)
   Ratings sourced from user's spreadsheet (column M).
   ===================================================================== */
const SEED_HISTORY = [
  { number: 1,  date: '2026-01-19', warmUps: [0, 35, 5, 25, 10, 40],         rehearsalSeconds: 240,  notes: '', rating: 1 },
  { number: 2,  date: '2026-01-20', warmUps: [15, 0, 25, 45, 30, 10, 5],     rehearsalSeconds: 270,  notes: '', rating: 1 },
  { number: 3,  date: '2026-01-21', warmUps: [10, 45, 0, 20, 35, 0],         rehearsalSeconds: 300,  notes: '', rating: 1 },
  { number: 4,  date: '2026-01-26', warmUps: [50, 0, 45, 5, 30, 10, 20],     rehearsalSeconds: 240,  notes: '', rating: 4 },
  { number: 5,  date: '2026-01-28', warmUps: [45, 25, 0, 15, 30, 5],         rehearsalSeconds: 330,  notes: '', rating: 1 },
  { number: 6,  date: '2026-01-28', warmUps: [15, 10, 30, 45, 5, 50, 10],    rehearsalSeconds: 360,  notes: '', rating: 1 },
  { number: 7,  date: '2026-01-29', warmUps: [45, 5, 25, 10, 15, 0],         rehearsalSeconds: 330,  notes: '', rating: 1 },
  { number: 8,  date: '2026-01-29', warmUps: [15, 10, 25, 45, 5, 45],        rehearsalSeconds: 390,  notes: '', rating: 1 },
  { number: 9,  date: '2026-01-30', warmUps: [40, 30, 5, 50, 25, 30, 10],    rehearsalSeconds: 330,  notes: '', rating: 3 },
  { number: 10, date: '2026-02-11', warmUps: [30, 5, 35, 15, 45, 20],        rehearsalSeconds: 420,  notes: '', rating: 4 },
  { number: 11, date: '2026-02-12', warmUps: [40, 30, 5, 50, 25, 30, 10],    rehearsalSeconds: 330,  notes: '', rating: 1 },
  { number: 12, date: '2026-02-13', warmUps: [40, 30, 5, 50],                rehearsalSeconds: 330,  notes: '', rating: 1 },
  { number: 13, date: '2026-02-26', warmUps: [5, 35, 15, 45, 20],            rehearsalSeconds: 420,  notes: '', rating: 1 },
  { number: 14, date: '2026-02-27', warmUps: [30, 5, 50, 25, 30, 10],        rehearsalSeconds: 300,  notes: '', rating: 1 },
  { number: 15, date: '2026-02-28', warmUps: [5, 35, 15, 45, 20],            rehearsalSeconds: 510,  notes: '', rating: 1 },
  { number: 16, date: '2026-03-06', warmUps: [5, 35, 15, 45, 20],            rehearsalSeconds: 510,  notes: '', rating: 1 },
  { number: 17, date: '2026-04-17', warmUps: [],                             rehearsalSeconds: 900,  notes: 'barking when he heard neighbors. used Furbo treat to get him to stop', rating: 2 },
];

const DEFAULT_GOAL_SECONDS = 3600; // 1 hour

// Feature flag. Notifications still need polish (background reliability on
// iOS, silent-switch handling, PWA install gate). Until that lands, hide the
// settings UI and force the runtime "enabled" value to false so no chimes
// or system notifications fire — the underlying code paths stay in place
// and the persisted user preference is preserved for when we flip this on.
const NOTIFICATIONS_FEATURE_ENABLED = false;

/* =====================================================================
   SESSION TIPS — short prompts shown during a running session. The
   library lives in `src/tips.csv` so it can be edited in any spreadsheet
   app (Numbers, Excel, Google Sheets) without touching code. The CSV is
   imported as a raw string at build time and parsed once on load.
   Two columns: `category`, `text`. The header row is required. Rotation
   advances on each phase change; the order is shuffled fresh per session
   so the sequence varies, and a tip won't repeat until the library wraps.
   ===================================================================== */
function parseTipsCsv(input) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const text = String(input || '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') { inQuotes = false; }
      else { cell += c; }
      continue;
    }
    if (c === '"') { inQuotes = true; continue; }
    if (c === ',') { row.push(cell); cell = ''; continue; }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
      continue;
    }
    cell += c;
  }
  if (cell !== '' || row.length > 0) { row.push(cell); if (row.some(v => v !== '')) rows.push(row); }
  // Drop the header row if present.
  if (rows.length && rows[0][0]?.trim().toLowerCase() === 'category') rows.shift();
  return rows
    .map(([category, t]) => ({ category: (category ?? '').trim(), text: (t ?? '').trim() }))
    .filter(r => r.text !== '');
}

const TIPS = parseTipsCsv(tipsCsv);

function shuffledTips() {
  const arr = TIPS.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* =====================================================================
   TEST PROFILES — swappable preset histories for development/testing.
   Surfaced via the Settings "Test profiles" card. Loading a profile
   replaces the user's history (after a confirm dialog); the previous
   value is preserved by storageSetWithBackup at history.backup.
   ===================================================================== */

// Generates a realistic ~5-month progression: 60 sessions ending today,
// with a mix of step-ups, shake-ups, fair days, and bad days. The
// underlying "target" follows a logistic curve so the chart starts near
// 30s, crosses the 1h goal around session 40, and plateaus around
// 75 min. Shake-ups and bad days dip the actual recorded duration off
// the target; the user's peak (and goal-progress %) keeps climbing.
function generateLotsOfData() {
  const sessions = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const SESSIONS = 60;
  const SPAN_DAYS = 150; // ~5 months
  // Logistic params: f(i) = L / (1 + exp(-k * (i - midpoint)))
  // L=4500 (75min ceiling), k=0.15, midpoint=30. Crosses goal (3600) at i≈40.
  const L = 4500;
  const K = 0.15;
  const MID = 30;

  for (let i = 0; i < SESSIONS; i++) {
    const daysAgo = Math.round((SESSIONS - 1 - i) * (SPAN_DAYS / SESSIONS));
    const date = new Date(today);
    date.setDate(today.getDate() - daysAgo);

    const targetRaw = L / (1 + Math.exp(-K * (i - MID)));
    const target = Math.max(30, Math.round(targetRaw / 15) * 15);

    // Deterministic pseudo-random — same i always gives same outcome.
    const seed = (i * 7919 + 31) % 100;
    let recordDur, rating;

    if (i > 8 && seed < 10) {
      // Shake-up — deliberately shorter, still rated well.
      recordDur = Math.max(15, Math.round(target * 0.55 / 15) * 15);
      rating = 1;
    } else if (i > 8 && seed < 17) {
      // Bad day — shorter and rated 4.
      recordDur = Math.max(15, Math.round(target * 0.45 / 15) * 15);
      rating = 4;
    } else if (i > 8 && seed < 25) {
      // Fair day — slightly under target, rated 3.
      recordDur = Math.max(15, Math.round(target * 0.85 / 15) * 15);
      rating = 3;
    } else {
      // Good progression — at target.
      recordDur = target;
      rating = (seed % 5 === 0) ? 1 : 2;
    }

    sessions.push({
      number: i + 1,
      date: ymdLocal(date),
      warmUps: i < 20 ? [10, 5, 15] : [15, 30, 10, 25, 5],
      rehearsalSeconds: recordDur,
      notes: '',
      rating,
    });
  }
  return sessions;
}

const TEST_PROFILES = [
  {
    id: 'lots',
    label: 'Lots of data',
    desc: '~60 sessions over the last 5 months. Includes shake-ups, fair days, bad days, and crosses the goal.',
    generate: generateLotsOfData,
  },
  {
    id: 'demo',
    label: 'Default demo',
    desc: 'The original 17-session example that ships with the app.',
    generate: () => SEED_HISTORY.map(s => ({ ...s })),
  },
  {
    id: 'empty',
    label: 'No data',
    desc: 'Empty history. Useful for testing the new-user state and onboarding.',
    generate: () => [],
  },
];

// Allowed range for the warm-up count picker on the Setup screen.
const WARMUP_MIN = 5;
const WARMUP_MAX = 10;

// Bounds for the warm-up preferences. Both dropdowns run in 30s steps;
// max warm-up time tops out at 3min (generation pools still max out at
// 2min — the cap is a ceiling, and it also bounds the chip-edit wheel)
// and null = auto. Settle default matches the original fixed 1min.
const WARMUP_MAX_TIME_CAP = 180;
const SETTLE_MIN = 30;
const SETTLE_MAX = 300;
const DEFAULT_SETTLE_SECONDS = 60;

/* Rating metadata — matches trainer's rating table exactly */
const RATINGS = [
  { num: 1, label: 'Great', desc: 'No barking',                              color: 'var(--sage)' },
  { num: 2, label: 'Good',  desc: 'Barked for less than 1/4 rehearsal time', color: 'var(--gold)' },
  { num: 3, label: 'Fair',  desc: 'Barked for less than 1/2 rehearsal time', color: 'var(--amber)' },
  { num: 4, label: 'Bad',   desc: 'Continuous barking',                      color: 'var(--brick)' },
];
const ratingMeta = (n) => RATINGS.find(r => r.num === n) || null;
const ratingColor = (n) => ratingMeta(n)?.color || null;
const isAcceptable = (rating) => rating === null || rating === undefined || rating === 1 || rating === 2;

/* =====================================================================
   HELPERS
   ===================================================================== */
function formatTime(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function formatTimeLong(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function parseMMSS(str) {
  const cleaned = String(str || '').trim();
  if (!cleaned) return null;
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').map(v => parseInt(v, 10));
    if (parts.some(isNaN)) return null;
    if (parts.length === 3) {
      const [h, m, s] = parts;
      return h * 3600 + m * 60 + s;
    }
    if (parts.length === 2) {
      const [m, s] = parts;
      return m * 60 + s;
    }
    return null;
  }
  const n = parseInt(cleaned, 10);
  if (isNaN(n)) return null;
  return n * 60;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Local-date YYYY-MM-DD (matches how history.date is stored, which is the
// browser's local day, not UTC). Using toISOString here would shift across
// midnight in any timezone west of UTC.
function ymdLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Whole-day diff between two YYYY-MM-DD strings (parsed as local midnight),
// tolerant of full ISO timestamps via slice(0,10). Returns ymdB - ymdA, so
// passing (lastSession, today) gives a positive "days since".
function daysBetweenYmd(ymdA, ymdB) {
  if (!ymdA || !ymdB) return 0;
  const parse = (s) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  return Math.round((parse(ymdB) - parse(ymdA)) / 86400000);
}

// Set of YYYY-MM-DD strings for any day with at least one session.
function buildSessionDaySet(history) {
  const set = new Set();
  if (!history) return set;
  for (const s of history) {
    if (s.date) set.add(s.date);
  }
  return set;
}

// Warm-up duration pools sized to the rehearsal length. Short rehearsals
// (<5 min) keep all warm-ups sub-30s — a 45s warm-up ahead of a 1-min
// rehearsal is disproportionate. Long rehearsals (>40 min) stretch up to
// 2 min, since at that scale the dog handles brief disconnects easily and
// the build-up needs more contrast to feel different from the main event.
function warmUpPools(rehearsalSeconds, maxSeconds = null) {
  let pools;
  if (rehearsalSeconds < 300) {
    pools = { shortVals: [5, 10], longVals: [15, 20, 25] };
  } else if (rehearsalSeconds > 2400) {
    pools = { shortVals: [15, 20, 30, 40, 50], longVals: [60, 75, 90, 105, 120] };
  } else {
    pools = { shortVals: [5, 10, 15, 20], longVals: [25, 30, 35, 40, 45, 50, 55] };
  }
  if (typeof maxSeconds !== 'number' || maxSeconds <= 0) return pools;
  // User-set cap: drop values above it. A pool emptied by the cap falls
  // back to whatever survives overall, so generation always has values.
  const surviving = [...pools.shortVals, ...pools.longVals].filter(v => v <= maxSeconds);
  if (surviving.length === 0) surviving.push(Math.max(5, maxSeconds));
  const shortVals = pools.shortVals.filter(v => v <= maxSeconds);
  const longVals = pools.longVals.filter(v => v <= maxSeconds);
  return {
    shortVals: shortVals.length ? shortVals : surviving,
    longVals: longVals.length ? longVals : surviving,
  };
}

function pickWarmUpValue(rehearsalSeconds, maxSeconds = null) {
  const { shortVals, longVals } = warmUpPools(rehearsalSeconds, maxSeconds);
  const pool = Math.random() < 0.4 ? shortVals : longVals;
  return pool[Math.floor(Math.random() * pool.length)];
}

function generateWarmUps(count, rehearsalSeconds = 600, maxSeconds = null) {
  // Default to a small randomized count so the first session feels fresh
  // each time. Callers (e.g. Shuffle) pass an explicit count to preserve
  // the user's chosen length.
  const total = typeof count === 'number'
    ? Math.max(1, count)
    : 5 + Math.floor(Math.random() * 3);
  const { shortVals, longVals } = warmUpPools(rehearsalSeconds, maxSeconds);
  const result = [0];
  for (let i = 0; i < total - 1; i++) {
    const pool = Math.random() < 0.4 ? shortVals : longVals;
    result.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  // For >40min rehearsals, ensure the warm-up mix actually contains both
  // sub-1min and 1+ min values rather than ending up homogeneous by chance.
  // Skipped when a user cap keeps the pool below 1 min — no long values exist.
  if (rehearsalSeconds > 2400 && total >= 3 && (typeof maxSeconds !== 'number' || maxSeconds >= 60)) {
    const hasLong = result.slice(1).some(v => v >= 60);
    const hasShort = result.slice(1).some(v => v > 0 && v < 60);
    if (!hasLong) {
      const idx = result.findIndex((v, i) => i > 0 && v > 0 && v < 60);
      if (idx >= 0) result[idx] = longVals[Math.floor(Math.random() * longVals.length)];
    } else if (!hasShort) {
      const idx = result.findIndex((v, i) => i > 0 && v >= 60);
      if (idx >= 0) result[idx] = shortVals[Math.floor(Math.random() * shortVals.length)];
    }
  }
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// Pass rehearsalSeconds = null for a warm-ups-only run (pre-departure
// routine): settles go between warm-ups but not after the last one, and
// there is no rehearsal phase — the user leaves for real instead.
function buildPhases(warmUps, rehearsalSeconds, settleSeconds = DEFAULT_SETTLE_SECONDS) {
  const phases = [];
  const warmUpsOnly = rehearsalSeconds == null;
  warmUps.forEach((duration, i) => {
    phases.push({ type: 'warmup', idx: i + 1, total: warmUps.length,
                  durationSeconds: duration, label: `Warm-up ${i + 1} of ${warmUps.length}` });
    if (!warmUpsOnly || i < warmUps.length - 1) {
      phases.push({ type: 'settle', durationSeconds: settleSeconds, label: 'Settle' });
    }
  });
  if (!warmUpsOnly) {
    phases.push({ type: 'rehearsal', durationSeconds: rehearsalSeconds, label: 'Rehearsal' });
  }
  return phases;
}

function phaseCue(phase) {
  if (phase.type === 'warmup') {
    return phase.durationSeconds === 0
      ? 'Step outside, then come right back in'
      : 'Step outside';
  }
  if (phase.type === 'settle') return 'Back inside, be with your pet';
  if (phase.type === 'rehearsal') return 'Leave for the full rehearsal';
  return '';
}

/* Round a duration sensibly based on magnitude */
function roundDuration(seconds) {
  if (seconds < 300) return Math.round(seconds / 15) * 15;      // <5min: 15s steps
  if (seconds < 1200) return Math.round(seconds / 30) * 30;     // 5-20min: 30s steps
  return Math.round(seconds / 60) * 60;                          // 20min+: 1min steps
}

/* ---- Next-rehearsal suggestion ---- */
const GROWTH_MULTIPLIERS = { slow: 0.5, typical: 1.0, fast: 1.5 };

// Recovery-mode pace, chosen by the user on the welcome-back screen.
// Replaces (not stacks with) growthIntensity while a recovery is active —
// the in-context choice is honored literally, no double scaling.
const RECOVERY_PACE_MULTIPLIERS = { gentle: 0.5, typical: 1.0, quick: 1.5 };
const paceFromGrowth = (g) => (g === 'slow' ? 'gentle' : g === 'fast' ? 'quick' : 'typical');
const isRecoveryMarked = (s) =>
  s.interpretedAs === 'inactivity-recovery' || s.interpretedAs === 'recovery';

// Demonstrated peak (DP), in seconds: the longest session the dog has
// successfully completed at Great or Good. Walks history forward, bumping
// the peak on each Great/Good and dropping it when the user has explicitly
// marked a Fair/Bad session as a regression (interpretedAs === 'regression').
// In the regression case, peak drops to the highest Great/Good *strictly
// shorter* than the regressed session (or 0 if none exists).
//
// DP only changes via Great/Good (raises) or via an explicit regression
// marking by the user (lowers). A Fair/Bad without that marking leaves DP
// untouched — the algorithm interprets it as an off day, not lost capacity.
function demonstratedPeak(sorted) {
  let peak = 0;
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    if (s.rating === 1 || s.rating === 2) {
      if (s.rehearsalSeconds > peak) peak = s.rehearsalSeconds;
    } else if ((s.rating === 3 || s.rating === 4) && s.interpretedAs === 'regression') {
      const cutoff = s.rehearsalSeconds;
      let newPeak = 0;
      for (let j = 0; j < i; j++) {
        const t = sorted[j];
        if ((t.rating === 1 || t.rating === 2)
            && t.rehearsalSeconds < cutoff
            && t.rehearsalSeconds > newPeak) {
          newPeak = t.rehearsalSeconds;
        }
      }
      peak = newPeak;
    }
  }
  return peak;
}

// Recovery mode: active iff the most recent session is recovery-marked AND
// no session in the trailing marked run was rated Great/Good at or above
// the demonstrated peak (such a session re-demonstrates the old best and
// ends the recovery). Derived entirely from history — no separate storage.
// Pace = the latest marked session that carries one; 'typical' otherwise
// (which gracefully upgrades pre-existing histories from the old one-shot
// bridge flow, whose sessions carry 'inactivity-recovery' but no pace).
function activeRecovery(sorted) {
  if (!sorted.length || !isRecoveryMarked(sorted[sorted.length - 1])) return null;
  const peak = demonstratedPeak(sorted);
  if (peak <= 0) return null;
  let pace = null;
  for (let i = sorted.length - 1; i >= 0 && isRecoveryMarked(sorted[i]); i--) {
    const s = sorted[i];
    if ((s.rating === 1 || s.rating === 2) && s.rehearsalSeconds >= peak) return null;
    if (pace === null && s.recoveryPace) pace = s.recoveryPace;
  }
  return { pace: pace || 'typical', peak };
}

// Increment ladder used by the step-up branch. Magnitude scales with basis
// so progression doesn't crawl once the dog is comfortable at longer
// sessions. Rating-1 (Great) gets a moderate bump, rating-2 (Good) gets a
// smaller one, unrated falls back to a conservative default.
function stepUpIncrement(basis, rating) {
  if (rating === 1) {
    if (basis < 300) return 30;          // <5min   → +30s
    if (basis < 600) return 60;          // <10min  → +1m
    if (basis < 1200) return 120;        // <20min  → +2m
    if (basis < 1800) return 180;        // <30min  → +3m
    if (basis < 2400) return 300;        // <40min  → +5m
    if (basis < 3600) return 480;        // <60min  → +8m
    return 600;                          // ≥60min  → +10m
  }
  if (rating === 2) {
    // <5min uses 30s steps regardless of rating: smaller increments below
    // that floor would frequently round to zero after growth-intensity
    // scaling, and 30s is the minimum jump that still feels like progress.
    if (basis < 300) return 30;
    if (basis < 600) return 30;
    if (basis < 1200) return 60;
    if (basis < 1800) return 90;
    if (basis < 2400) return 120;
    if (basis < 3600) return 180;
    return 240;
  }
  // Unrated (seed data): conservative default
  if (basis < 600) return 30;
  if (basis < 1200) return 60;
  if (basis < 2400) return 120;
  return 240;
}

function computeNextRehearsal(history, opts = {}) {
  const { forceShakeUp = false, growthIntensity = 'typical' } = opts;
  const growthMult = GROWTH_MULTIPLIERS[growthIntensity] ?? 1.0;

  if (!history || history.length === 0) {
    return { seconds: 300, reason: 'Start with 5 minutes.', kind: 'fresh' };
  }
  const sorted = [...history].sort((a, b) => a.number - b.number);
  const last = sorted[sorted.length - 1];
  const lastSecs = last.rehearsalSeconds;
  const peakSecs = demonstratedPeak(sorted);

  // Manual shake-up takes priority
  if (forceShakeUp) {
    const recent = sorted.slice(-4);
    const avg = recent.reduce((sum, s) => sum + s.rehearsalSeconds, 0) / recent.length;
    return {
      seconds: Math.max(60, roundDuration(avg * 0.6)),
      reason: 'Shorter rehearsal to keep it unpredictable.',
      kind: 'shake-up',
    };
  }

  // Inactivity: a week or more away. The user chooses how to restart on
  // the Setup screen: ease back in (tiered reduction below, default) or
  // pick up where they left off (the `alternative`). Reduction is tiered
  // by gap length — a short break warrants a small dip, a long one a
  // deeper one (the pet may have genuinely lost capacity). Requires an
  // established peak; otherwise we have no anchor to scale against and
  // fall through to normal logic. Choosing ease-back marks the session
  // `interpretedAs: 'inactivity-recovery'`, anchoring the recovery-mode
  // branch below; another long gap re-enters this choice.
  const todayYmd = ymdLocal(new Date());
  const lastYmd = last.date ? last.date.slice(0, 10) : todayYmd;
  const daysSince = daysBetweenYmd(lastYmd, todayYmd);
  if (daysSince >= 7 && peakSecs > 0) {
    const factor = daysSince >= 30 ? 0.35 : daysSince >= 14 ? 0.5 : 0.6;
    const seconds = Math.max(60, roundDuration(peakSecs * factor));
    return {
      seconds,
      reason: `${daysSince} days since your last session. You choose how to restart.`,
      kind: 'inactivity',
      daysSince,
      currentPeak: peakSecs,
      alternative: {
        seconds: lastSecs,
        reason: 'Pick up where you left off.',
        kind: 'repeat',
      },
    };
  }

  // Recovery mode: an ease-back is in progress (see activeRecovery). Climb
  // back toward the old peak from the LAST session — never max(last, peak),
  // which is exactly the snap-back this branch exists to prevent — using
  // the normal increment ladder scaled by the user's chosen recovery pace
  // instead of growthIntensity. The climb caps at the old peak; completing
  // that capped session at Great/Good re-demonstrates the best and exits
  // recovery naturally. Fair repeats, Bad steps back, and verify-peak
  // (below) is unreachable while recovering: Fair/Bad below the old peak
  // is expected mid-rebuild, not evidence of regression.
  const recovery = activeRecovery(sorted);
  if (recovery) {
    if (last.rating === 4) {
      return {
        seconds: Math.max(60, roundDuration(lastSecs * 0.6)),
        reason: 'Step back after a rough session, then keep climbing.',
        kind: 'step-back',
      };
    }
    if (last.rating === 3) {
      return {
        seconds: lastSecs,
        reason: 'Repeat this length before climbing again.',
        kind: 'repeat',
      };
    }
    const inc = stepUpIncrement(lastSecs, last.rating);
    const climb = (mult) => {
      const scaled = Math.max(15, Math.round((inc * mult) / 15) * 15);
      return Math.min(peakSecs, Math.max(60, lastSecs + scaled));
    };
    const seconds = climb(RECOVERY_PACE_MULTIPLIERS[recovery.pace] ?? 1.0);
    return {
      seconds,
      reason: seconds >= peakSecs
        ? `Back to your best (${formatTime(peakSecs)}).`
        : `Climbing back toward your best (${formatTime(peakSecs)}).`,
      kind: 'recovery',
      currentPeak: peakSecs,
      pace: recovery.pace,
      paceOptions: {
        gentle: climb(RECOVERY_PACE_MULTIPLIERS.gentle),
        typical: climb(RECOVERY_PACE_MULTIPLIERS.typical),
        quick: climb(RECOVERY_PACE_MULTIPLIERS.quick),
      },
    };
  }

  // Verify-peak scenario: last session was Fair/Bad strictly *below* the
  // demonstrated peak, and the user hasn't yet marked it as a regression.
  // The algorithm can't tell from one data point whether this is a fluke
  // or a real loss of capacity, so the default is to re-attempt the peak
  // (Option 2 — DP unchanged), with the recalibration alternative (Option
  // 1 — step back from the failed length, drop DP) returned alongside so
  // the Setup screen can offer the choice.
  const isBelowPeakFailure =
    (last.rating === 3 || last.rating === 4) &&
    peakSecs > 0 &&
    last.rehearsalSeconds < peakSecs &&
    last.interpretedAs !== 'regression';

  if (isBelowPeakFailure) {
    const altSeconds = last.rating === 4
      ? Math.max(60, roundDuration(lastSecs * 0.6))
      : Math.max(60, lastSecs); // Fair: repeat
    const altKind = last.rating === 4 ? 'step-back' : 'repeat';
    const altReason = last.rating === 4
      ? 'Step back from this length and recalibrate.'
      : 'Repeat this length and recalibrate.';
    // Peak if the user picks Option 1 (recalibrate). Same calculation
    // demonstratedPeak would do once the last session is marked as a
    // regression — pre-computed here so the Setup UI can preview the
    // effect ("Your peak lowers to X").
    const altNewPeak = (() => {
      let p = 0;
      for (let i = 0; i < sorted.length - 1; i++) {
        const t = sorted[i];
        if ((t.rating === 1 || t.rating === 2)
            && t.rehearsalSeconds < lastSecs
            && t.rehearsalSeconds > p) {
          p = t.rehearsalSeconds;
        }
      }
      return p;
    })();
    return {
      seconds: peakSecs,
      reason: `Last session was below your best. Try ${formatTime(peakSecs)} again.`,
      kind: 'verify-peak',
      currentPeak: peakSecs,
      alternative: {
        seconds: altSeconds,
        reason: altReason,
        kind: altKind,
        newPeak: altNewPeak,
      },
    };
  }

  // Bad (rated 4): step back firmly. Reaches here only when failed
  // session was at-or-above DP, or there's no DP yet.
  if (last.rating === 4) {
    return {
      seconds: Math.max(60, roundDuration(lastSecs * 0.6)),
      reason: 'Step back after a rough session.',
      kind: 'step-back',
    };
  }
  // Fair (rated 3): repeat the same length until it goes better.
  if (last.rating === 3) {
    return {
      seconds: lastSecs,
      reason: 'Repeat to build confidence before increasing.',
      kind: 'repeat',
    };
  }

  // Auto shake-up: if last 3 sessions all acceptable (1/2/unrated) AND all
  // increasing, throw in a shorter one for unpredictability. Recovery-marked
  // sessions don't count toward the trigger: a recovery climb is increasing
  // by design, and firing a shake-up the moment the pet re-reaches its best
  // would undo the rebuild it just finished.
  if (sorted.length >= 4) {
    const r3 = sorted.slice(-3);
    const allIncreasing =
      r3[1].rehearsalSeconds >= r3[0].rehearsalSeconds &&
      r3[2].rehearsalSeconds >= r3[1].rehearsalSeconds;
    const allAcceptable = r3.every(s => isAcceptable(s.rating));
    const noneRecovery = !r3.some(isRecoveryMarked);
    if (allIncreasing && allAcceptable && noneRecovery) {
      const avg = r3.reduce((sum, s) => sum + s.rehearsalSeconds, 0) / 3;
      return {
        seconds: Math.max(60, roundDuration(avg * 0.65)),
        reason: 'Mix in a shorter one to keep it unpredictable.',
        kind: 'shake-up',
      };
    }
  }

  // Step-up branch (last is Great/Good or unrated). Use DP as the basis
  // when DP exceeds the most recent session — the dog has already
  // demonstrated longer, so a shorter most-recent session shouldn't reset
  // progression. Otherwise (no DP, or last >= DP), step from the most
  // recent session.
  const usedPeakBasis = peakSecs > lastSecs;
  const basis = usedPeakBasis ? peakSecs : lastSecs;
  const increment = stepUpIncrement(basis, last.rating);

  // Scale by growth intensity, then quantise to 15s so durations stay "clean".
  const scaled = Math.max(15, Math.round((increment * growthMult) / 15) * 15);

  const ratingLabel = last.rating === 1 ? 'Great' : last.rating === 2 ? 'Good' : null;
  const reason = usedPeakBasis
    ? `Stepping up from your best (${formatTime(peakSecs)}).`
    : (ratingLabel ? `Small step up after ${ratingLabel}.` : 'Small step up.');

  return { seconds: Math.max(60, basis + scaled), reason, kind: 'step-up' };
}

/* ---- Goal heuristics ----
   Simulate forward using the real computeNextRehearsal() so the chart and
   estimate show what the algorithm actually recommends (including step-backs
   after Bad ratings, repeats after Fair, and periodic shake-ups) — not a
   generalised linear step-up. We assume "Great" (rating 1) for synthetic
   future sessions, which yields an optimistic-but-realistic trajectory.
*/
function simulateProjection(history, goalSeconds, maxSteps = Infinity, opts = {}) {
  const { growthIntensity = 'typical' } = opts;
  if (!history || history.length === 0) return [];
  const sorted = [...history].sort((a, b) => a.number - b.number);
  const current = sorted[sorted.length - 1].rehearsalSeconds;
  if (current >= goalSeconds) return [];

  const out = [];
  let simHistory = sorted;
  let lastNum = sorted[sorted.length - 1].number;
  const HARD_CAP = 500;

  while (out.length < maxSteps && out.length < HARD_CAP) {
    const last = simHistory[simHistory.length - 1];
    if (last.rehearsalSeconds >= goalSeconds) break;
    const next = computeNextRehearsal(simHistory, { growthIntensity });
    lastNum += 1;
    out.push({ number: lastNum, seconds: next.seconds, kind: next.kind, reason: next.reason });
    simHistory = [
      ...simHistory,
      {
        number: lastNum,
        rehearsalSeconds: next.seconds,
        rating: 1,
        warmUps: [],
        date: new Date().toISOString(),
        // Mark simulated recovery sessions so the projection walks the
        // real multi-session climb back to peak, not a one-step jump.
        ...(next.kind === 'inactivity'
          ? { interpretedAs: 'inactivity-recovery', recoveryPace: paceFromGrowth(growthIntensity) }
          : next.kind === 'recovery'
            ? { interpretedAs: 'recovery', recoveryPace: next.pace }
            : {}),
      },
    ];
  }
  return out;
}

// "Current" for goal-progress purposes is the longest acceptable
// (Great/Good/unrated) rehearsal the user has ever completed — not
// necessarily their most recent session. This way the headline % reflects
// what they've actually achieved and doesn't drop on shake-ups or Bad
// sessions. Falls back to the longest session of any rating if no
// acceptable sessions exist yet (so a brand-new user with only a Fair-
// rated session still sees a non-zero bar).
function peakAcceptableSeconds(history) {
  if (!history || history.length === 0) return 0;
  const acceptable = history.filter(s => isAcceptable(s.rating));
  const pool = acceptable.length > 0 ? acceptable : history;
  return pool.reduce((max, s) => Math.max(max, s.rehearsalSeconds || 0), 0);
}

function estimateSessionsToGoal(history, goalSeconds, opts = {}) {
  if (!history || history.length === 0) return null;
  if (peakAcceptableSeconds(history) >= goalSeconds) return 0;
  const proj = simulateProjection(history, goalSeconds, Infinity, opts);
  if (!proj.length) return null;
  const last = proj[proj.length - 1];
  if (last.seconds < goalSeconds) return null; // capped out, unreachable
  return proj.length;
}

function computeGoalProgress(history, goalSeconds, opts = {}) {
  if (!history || history.length === 0) {
    return { current: 0, percent: 0, estimate: null, trend: 'no-data' };
  }
  const current = peakAcceptableSeconds(history);
  const percent = Math.min(100, Math.round((current / goalSeconds) * 100));

  if (current >= goalSeconds) {
    return { current, percent: 100, estimate: 0, trend: 'reached' };
  }

  const progressSessions = history.filter(s => isAcceptable(s.rating));
  if (progressSessions.length < 3) {
    return { current, percent, estimate: null, trend: 'no-data' };
  }

  const estimate = estimateSessionsToGoal(history, goalSeconds, opts);
  return { current, percent, estimate, trend: 'increasing' };
}

function estimateText({ trend, estimate }) {
  if (trend === 'no-data') return 'A few more rated sessions and an estimate will appear.';
  if (trend === 'reached') return 'Goal reached. Set a higher one if you like.';
  if (trend === 'increasing') {
    if (estimate === null) return '';
    if (estimate === 1) return 'About 1 more session to reach your goal.';
    return `About ${estimate} more sessions to reach your goal.`;
  }
  return '';
}

/* ---- storage (localStorage) ----
 * Reads are tolerant: corrupt JSON or missing keys return null.
 * Writes that fail (quota, security policy, etc.) dispatch a
 * 'app-storage-error' window event so the App can surface a toast — the
 * old behavior was to swallow the error, which let users keep working
 * thinking their state was saved when it wasn't.
 */
function storageGet(key) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; }
  catch { return null; }
}
function storageSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.error('storage.set failed', key, e);
    try {
      window.dispatchEvent(new CustomEvent('app-storage-error', { detail: { key, error: String(e) } }));
    } catch {}
    return false;
  }
}
// Critical-data variant: copies the previous value to `${key}.backup` first,
// so a buggy update or a bad write can be rolled back from the prior known
// good value. Use for history; settings/active are non-critical and can use
// plain storageSet.
function storageSetWithBackup(key, value) {
  try {
    const prev = localStorage.getItem(key);
    if (prev != null) {
      // If this fails (quota), surface the error and abort — we don't want
      // to write the new value while losing the recovery target.
      localStorage.setItem(`${key}.backup`, prev);
    }
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.error('storage.setWithBackup failed', key, e);
    try {
      window.dispatchEvent(new CustomEvent('app-storage-error', { detail: { key, error: String(e) } }));
    } catch {}
    return false;
  }
}
function storageDelete(key) {
  try { localStorage.removeItem(key); } catch {}
}

/* ---- notifications ---- */
function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}
function getNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}
async function requestNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}
function fireSystemNotification(title, body) {
  if (!notificationsSupported()) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, { body, icon: '/departures-app/icon-192.png' });
    return true;
  } catch (e) {
    console.error('notification failed', e);
    return false;
  }
}

// Unified alerting. Fires a system notification when the document is hidden
// now OR was hidden at any point during the just-ended phase (the iOS-PWA
// case where JS suspends in the background and only catches up to the
// phase end after the user reopens the app — at that point we still want a
// real notification, not just a chime they may already have missed). Plays
// the chime as well whenever the app is currently visible so the user gets
// an immediate audible cue too. Falls back to the chime if system
// notifications aren't available.
function firePhaseEndAlert({ notificationsEnabled, volume, title, body, wasHidden = false }) {
  if (!notificationsEnabled) return;
  const volMult = Math.max(0, Math.min(100, volume)) / 100;
  const isVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
  const shouldNotify = !isVisible || wasHidden;
  let notifFired = false;
  if (shouldNotify) {
    notifFired = fireSystemNotification(title, body);
  }
  // Chime when visible (so the user hears something immediately) or when the
  // notification couldn't fire (so they always get *some* signal).
  if (isVisible || !notifFired) {
    playAlarm(volMult);
  }
}

/* ---- alarm ----
 * Plays a 3-note chime through an HTMLAudioElement (not Web Audio).
 * Web Audio on iOS is always treated as "ambient" audio and is silenced by
 * the ringer/silent switch. An <audio> element fed by a generated WAV blob is
 * treated as media playback in an installed PWA on iOS, giving us a much
 * better chance of playing through silent mode.
 */
function playAlarm(volume = 1) {
  const v = Math.max(0, Math.min(1, volume));
  if (v === 0) return;
  try {
    const wav = buildChimeWav(v);
    const blob = new Blob([wav], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'auto';
    audio.playsInline = true;
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.src = url;
    const cleanup = () => { try { URL.revokeObjectURL(url); } catch {} };
    audio.addEventListener('ended', cleanup, { once: true });
    audio.addEventListener('error', cleanup, { once: true });
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch((e) => { console.error('audio play failed', e); cleanup(); });
    }
  } catch (e) { console.error('alarm failed', e); }
}

/* Build a 16-bit PCM mono WAV ArrayBuffer for the 3-note chime. */
function buildChimeWav(volume) {
  const sampleRate = 44100;
  const totalDur = 1.25; // seconds
  const n = Math.floor(sampleRate * totalDur);
  const bytesPerSample = 2;
  const headerSize = 44;
  const buf = new ArrayBuffer(headerSize + n * bytesPerSample);
  const view = new DataView(buf);

  const writeStr = (offset, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + n * bytesPerSample, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);     // fmt chunk size
  view.setUint16(20, 1, true);      // PCM
  view.setUint16(22, 1, true);      // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true); // byte rate
  view.setUint16(32, bytesPerSample, true);              // block align
  view.setUint16(34, 16, true);                          // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, n * bytesPerSample, true);

  const tones = [
    { freq: 784,  start: 0.00, dur: 0.55 },
    { freq: 988,  start: 0.16, dur: 0.55 },
    { freq: 1175, start: 0.32, dur: 0.85 },
  ];
  const baseVol = 0.22;

  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (const tone of tones) {
      const lt = t - tone.start;
      if (lt < 0 || lt > tone.dur) continue;
      // 20ms linear attack, then exponential decay to ~0 over the rest.
      let env;
      if (lt < 0.02) {
        env = lt / 0.02;
      } else {
        const decayT = lt - 0.02;
        const decayDur = Math.max(0.001, tone.dur - 0.02);
        env = Math.pow(0.0001, decayT / decayDur);
      }
      sample += Math.sin(2 * Math.PI * tone.freq * t) * baseVol * env;
    }
    sample *= volume;
    if (sample > 1) sample = 1;
    else if (sample < -1) sample = -1;
    view.setInt16(headerSize + i * bytesPerSample, Math.round(sample * 0x7FFF), true);
  }

  return buf;
}

/* Build a long, near-silent looping WAV used to keep the JS engine alive on
 * iOS when the PWA is backgrounded. iOS suspends backgrounded PWAs almost
 * immediately, but apps that are actively playing audio get extended
 * background runtime. The signal is a 30 Hz sine at ~0.025% amplitude —
 * below speaker reproduction and human hearing thresholds, but non-zero so
 * iOS classifies the session as "playback" rather than "ambient". */
function buildKeepaliveWav() {
  const sampleRate = 22050;
  const dur = 30; // 30s loop — fewer loop boundaries = fewer chances of glitching
  const n = Math.floor(sampleRate * dur);
  const headerSize = 44;
  const buf = new ArrayBuffer(headerSize + n * 2);
  const view = new DataView(buf);

  const writeStr = (offset, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + n * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, n * 2, true);

  for (let i = 0; i < n; i++) {
    const sample = Math.round(Math.sin(2 * Math.PI * 30 * i / sampleRate) * 8);
    view.setInt16(headerSize + i * 2, sample, true);
  }
  return buf;
}

/* Plays a near-silent looping audio clip while `active` is true, so iOS
 * keeps the PWA's JS alive in the background and our phase-end timers
 * can still fire while the user is in another app. */
function useAudioKeepalive(active) {
  const stateRef = useRef(null);

  // Lazy-init the audio element + blob URL on first activation.
  const ensureAudio = () => {
    if (stateRef.current) return stateRef.current;
    const buf = buildKeepaliveWav();
    const blob = new Blob([buf], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.src = url;
    audio.loop = true;
    audio.preload = 'auto';
    audio.playsInline = true;
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.volume = 0.5;
    stateRef.current = { audio, url };
    return stateRef.current;
  };

  useEffect(() => {
    if (!active) return;
    const { audio } = ensureAudio();
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch((e) => console.warn('keepalive play failed:', e));
    }
    return () => {
      if (stateRef.current) {
        try { stateRef.current.audio.pause(); } catch {}
      }
    };
  }, [active]);

  // Free the blob URL on unmount. (The element itself can be GC'd.)
  useEffect(() => {
    return () => {
      if (stateRef.current) {
        try { stateRef.current.audio.pause(); } catch {}
        try { URL.revokeObjectURL(stateRef.current.url); } catch {}
        stateRef.current = null;
      }
    };
  }, []);
}

function useWakeLock(active) {
  const lockRef = useRef(null);
  useEffect(() => {
    let cancelled = false;
    async function acquire() {
      if (!('wakeLock' in navigator)) return;
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) { lock.release().catch(() => {}); return; }
        lockRef.current = lock;
      } catch {}
    }
    function onVisible() {
      if (active && document.visibilityState === 'visible' && !lockRef.current) acquire();
    }
    if (active) {
      acquire();
      document.addEventListener('visibilitychange', onVisible);
    }
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (lockRef.current) {
        lockRef.current.release().catch(() => {});
        lockRef.current = null;
      }
    };
  }, [active]);
}

/* =====================================================================
   RATING SELECTOR
   ===================================================================== */
function RatingSelector({ value, onChange, allowNone = false }) {
  const selected = ratingMeta(value);
  return (
    <div>
      <div className="grid grid-cols-4 gap-2">
        {RATINGS.map(r => {
          const isSelected = value === r.num;
          return (
            <button
              key={r.num}
              onClick={() => onChange(r.num)}
              className="rating-btn"
              style={{
                borderColor: isSelected ? r.color : 'var(--line)',
                background: isSelected ? r.color + '20' : 'var(--surface)',
                borderWidth: isSelected ? '2px' : '1.5px',
              }}
            >
              <div
                className="serif tabular"
                style={{ fontSize: 24, fontWeight: 500, color: r.color, lineHeight: 1 }}
              >
                {r.num}
              </div>
              <div className="text-xs mt-1" style={{ color: isSelected ? r.color : 'var(--ink-soft)', fontWeight: isSelected ? 500 : 400 }}>
                {r.label}
              </div>
            </button>
          );
        })}
      </div>
      <div
        className="serif italic text-sm mt-3 min-h-[20px]"
        style={{ color: selected ? selected.color : 'var(--ink-muted)' }}
      >
        {selected ? selected.desc : 'Tap to rate this rehearsal.'}
      </div>
      {allowNone && value !== null && value !== undefined && (
        <button
          onClick={() => onChange(null)}
          className="btn-ghost text-xs mt-1 underline"
        >
          Clear rating
        </button>
      )}
    </div>
  );
}

/* =====================================================================
   CONFIRM DIALOG
   ===================================================================== */
function ConfirmDialog({ dialog }) {
  if (!dialog) return null;
  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-6"
      style={{ background: 'rgba(31, 25, 21, 0.55)', backdropFilter: 'blur(4px)' }}
      onClick={dialog.onCancel}
    >
      <div className="modal-card card p-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
        <div className="serif text-2xl mb-2" style={{ fontWeight: 500 }}>{dialog.title}</div>
        {dialog.message && (
          <div className="text-sm mb-6 leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            {dialog.message}
          </div>
        )}
        <div className="flex gap-2">
          <button onClick={dialog.onCancel} className="btn-secondary flex-1 py-3 rounded-full">
            {dialog.cancelLabel || 'Cancel'}
          </button>
          <button
            onClick={dialog.onConfirm}
            className={`flex-1 py-3 rounded-full ${dialog.destructive ? 'btn-destructive' : 'btn-primary'}`}
          >
            {dialog.confirmLabel || 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   TOP BAR
   ===================================================================== */
function TopBar({ left, right, title }) {
  return (
    <div className="flex items-center justify-between px-5 pt-5 pb-2">
      {/* min-w-10 keeps the slots at 40px when they hold an icon button but
          lets them grow to fit a pill (e.g. CalendarView's Today button). */}
      <div className="min-w-10 h-10 flex items-center justify-start">{left}</div>
      <div className="serif text-sm tracking-wide" style={{ color: 'var(--ink-muted)' }}>{title}</div>
      <div className="min-w-10 h-10 flex items-center justify-end">{right}</div>
    </div>
  );
}

/* =====================================================================
   CALENDAR — last-7-days strip + full-month view
   ===================================================================== */
const DAY_ABBREVS_3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_ABBREVS_1 = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function CheckDot({ done, size = 16 }) {
  if (done) {
    return (
      <div
        style={{
          width: size, height: size, borderRadius: 999,
          background: 'var(--check-bg)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >
        <Check size={Math.round(size * 0.65)} strokeWidth={3} style={{ color: 'var(--on-clay)' }} />
      </div>
    );
  }
  return (
    <div
      style={{
        width: size, height: size, borderRadius: 999,
        border: '1px dashed var(--line)',
      }}
    />
  );
}

// Pure visual: 7-day labeled-dots row. Wrapping (tap target, label,
// surrounding chrome) is the caller's responsibility.
function LastSevenDaysStrip({ history, dotSize = 22 }) {
  const sessionDays = buildSessionDaySet(history);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = ymdLocal(today);

  // Oldest → today (left → right). Rightmost cell is always "today".
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push(d);
  }

  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((d) => {
        const iso = ymdLocal(d);
        const completed = sessionDays.has(iso);
        const isToday = iso === todayIso;
        const labelColor = isToday ? 'var(--clay)' : 'var(--ink-muted)';
        return (
          <div key={iso} className="flex flex-col items-center gap-2 py-1">
            <div className="text-xs" style={{ color: labelColor, fontWeight: isToday ? 500 : 400 }}>
              {DAY_ABBREVS_3[d.getDay()]}
            </div>
            <CheckDot done={completed} size={dotSize} />
          </div>
        );
      })}
    </div>
  );
}

function CalendarView({ history, onBack }) {
  const sessionDays = buildSessionDaySet(history);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayIso = ymdLocal(today);

  // `cursor` is the first-of-month for the month currently displayed.
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const cursorYear = cursor.getFullYear();
  const cursorMonth = cursor.getMonth();
  const monthName = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  const firstDay = new Date(cursorYear, cursorMonth, 1);
  const lastDay = new Date(cursorYear, cursorMonth + 1, 0);
  const startWeekday = firstDay.getDay(); // 0 (Sun) .. 6 (Sat)
  const numDays = lastDay.getDate();

  // Build flat array of cells: leading nulls for previous-month padding,
  // then the days, then trailing nulls so the grid is a full multiple of 7.
  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= numDays; d++) cells.push(new Date(cursorYear, cursorMonth, d));
  while (cells.length % 7 !== 0) cells.push(null);

  const goPrev = () => setCursor(new Date(cursorYear, cursorMonth - 1, 1));
  const goNext = () => setCursor(new Date(cursorYear, cursorMonth + 1, 1));
  const goToday = () => setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
  // Don't let the user page into the future further than the current month.
  const isCurrentOrFutureMonth =
    cursorYear > today.getFullYear() ||
    (cursorYear === today.getFullYear() && cursorMonth >= today.getMonth());
  const isCurrentMonth =
    cursorYear === today.getFullYear() && cursorMonth === today.getMonth();

  // Horizontal swipe to change month. Threshold + horizontal-dominance check
  // so vertical page scrolls and chevron taps both still work normally.
  const swipeStart = useRef(null);
  const onTouchStart = (e) => {
    if (e.touches.length !== 1) { swipeStart.current = null; return; }
    const t = e.touches[0];
    swipeStart.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const SWIPE_DISTANCE = 60;        // min horizontal travel
    const HORIZONTAL_DOMINANCE = 1.5; // |dx| must beat |dy| by this factor
    if (Math.abs(dx) < SWIPE_DISTANCE) return;
    if (Math.abs(dx) < Math.abs(dy) * HORIZONTAL_DOMINANCE) return;
    if (dx < 0) {
      // swipe left → next month
      if (!isCurrentOrFutureMonth) goNext();
    } else {
      // swipe right → previous month
      goPrev();
    }
  };

  // Count completed days in this month to show as a small footer stat.
  let monthCompletedCount = 0;
  for (let d = 1; d <= numDays; d++) {
    if (sessionDays.has(ymdLocal(new Date(cursorYear, cursorMonth, d)))) monthCompletedCount++;
  }

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title="CALENDAR"
        left={<button onClick={onBack} className="btn-ghost p-2" aria-label="Back"><ChevronLeft size={22} /></button>}
        right={
          !isCurrentMonth ? (
            <button
              onClick={goToday}
              className="btn-secondary text-xs px-2.5 py-1 rounded-full"
              aria-label="Jump to current month"
            >
              Today
            </button>
          ) : null
        }
      />
      <div className="flex-1 min-h-0 px-5 pb-6 overflow-y-auto scrollbar-thin">
        <div
          className="card p-4 mb-3"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          style={{ touchAction: 'pan-y' }}
        >
          <div className="flex items-center justify-between mb-3">
            <button onClick={goPrev} className="btn-ghost p-2" aria-label="Previous month">
              <ChevronLeft size={20} />
            </button>
            <div className="serif text-lg" style={{ fontWeight: 500 }}>{monthName}</div>
            <button
              onClick={goNext}
              className="btn-ghost p-2"
              aria-label="Next month"
              disabled={isCurrentOrFutureMonth}
              style={{ opacity: isCurrentOrFutureMonth ? 0.3 : 1 }}
            >
              <ChevronRight size={20} />
            </button>
          </div>

          {/* Day-of-week header */}
          <div className="grid grid-cols-7 gap-1 mb-1">
            {DAY_ABBREVS_1.map((l, i) => (
              <div
                key={i}
                className="text-center text-xs tracking-wider uppercase py-1"
                style={{ color: 'var(--ink-muted)' }}
              >
                {l}
              </div>
            ))}
          </div>

          {/* Date grid */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={`pad-${i}`} />;
              const iso = ymdLocal(d);
              const completed = sessionDays.has(iso);
              const isToday = iso === todayIso;
              const isFuture = d.getTime() > today.getTime();
              return (
                <div
                  key={iso}
                  className="flex flex-col items-center gap-1 py-1.5 rounded-lg"
                  style={{
                    background: isToday ? 'rgba(184, 86, 58, 0.08)' : 'transparent',
                    border: isToday ? '1px solid var(--clay)' : '1px solid transparent',
                    opacity: isFuture && !isToday ? 0.45 : 1,
                  }}
                >
                  <div
                    className="serif tabular text-sm"
                    style={{
                      color: isToday ? 'var(--clay)' : 'var(--ink)',
                      fontWeight: isToday ? 500 : 400,
                    }}
                  >
                    {d.getDate()}
                  </div>
                  <CheckDot done={completed} size={14} />
                </div>
              );
            })}
          </div>
        </div>

        <div className="text-xs px-2" style={{ color: 'var(--ink-muted)' }}>
          {monthCompletedCount} day{monthCompletedCount === 1 ? '' : 's'} with a session this month.
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   HOME
   ===================================================================== */
const HOME_KIND_META = {
  'step-up':           { Icon: TrendingUp,   label: 'step up',         color: 'var(--sage)' },
  'step-back':         { Icon: TrendingDown, label: 'step back',       color: 'var(--amber)' },
  'shake-up':          { Icon: Shuffle,      label: 'shake-up',        color: 'var(--gold)' },
  'repeat':            { Icon: RotateCcw,    label: 'repeat',          color: 'var(--amber)' },
  'verify-peak':       { Icon: Target,       label: 'verify best',     color: 'var(--clay)' },
  'fresh':             { Icon: Play,         label: 'first session',   color: 'var(--ink-muted)' },
  'inactivity':        { Icon: CalendarIcon, label: 'welcome back',    color: 'var(--brick)' },
  'recovery':          { Icon: CalendarIcon, label: 'recovery',        color: 'var(--amber)' },
};

// Speed presets exposed via the dev tool below the chart on the home tile.
const CHART_ANIM_OPTIONS = [
  { id: 'off',    label: 'Off' },
  { id: 'slow',   label: 'Slow' },
  { id: 'medium', label: 'Medium' },
  { id: 'fast',   label: 'Fast' },
];

// A long, meandering "hand-drawn" trail that fills most of the Home screen.
// Every past session is a colored pebble along the trail; the latest session
// is the focal point (clay with a soft halo); projected sessions are hollow
// pebbles beyond it; the goal pebble waits at the very end. The solid clay
// stroke fills from the start up to "now"; the rest of the trail is dashed
// and faint — the road still to come.
function JourneyTrail({ history, projectionRows }) {
  const pathRef = useRef(null);
  const [layout, setLayout] = useState({ points: [], completedLen: 0, totalLen: 0 });

  const sorted = [...(history || [])].sort((a, b) => a.number - b.number);
  const pastCount = sorted.length;
  const projCount = projectionRows.length;
  // +1 reserves the very end of the trail for the goal pebble.
  const dotsAlongPath = pastCount + projCount + 1;

  // Tuned-by-eye control points. The curve climbs from bottom-left to
  // top-right, switching direction three times so a long history has
  // breathing room between dots.
  const pathD = 'M 28 388 C 220 408 296 322 180 268 C 68 218 40 168 232 122 C 304 102 32 68 196 36 L 290 18';

  useLayoutEffect(() => {
    if (!pathRef.current || dotsAlongPath < 1) return;
    const len = pathRef.current.getTotalLength();
    const pts = [];
    for (let i = 0; i < dotsAlongPath; i++) {
      const t = dotsAlongPath === 1 ? 0.5 : i / (dotsAlongPath - 1);
      const p = pathRef.current.getPointAtLength(t * len);
      pts.push({ x: p.x, y: p.y });
    }
    const completedT = pastCount > 0 ? (pastCount - 1) / (dotsAlongPath - 1) : 0;
    setLayout({ points: pts, completedLen: completedT * len, totalLen: len });
  }, [dotsAlongPath, pastCount]);

  // Pebble sizes scale down when there's a long history so the trail
  // doesn't visually crowd. Latest pebble stays large — it's the focus.
  const baseDotR = pastCount > 40 ? 2.25 : pastCount > 20 ? 3 : 4;
  const projR    = pastCount > 40 ? 2    : 2.5;
  const latestR  = 6;
  const haloR    = 14;

  return (
    <svg
      viewBox="0 0 320 410"
      className="w-full"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Your training journey"
    >
      {/* Background trail: the whole path, dashed and faint. */}
      <path
        ref={pathRef}
        d={pathD}
        fill="none"
        stroke="var(--clay)"
        strokeOpacity="0.22"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="3 6"
      />
      {/* Foreground: solid clay only up to where the user is now. */}
      {layout.totalLen > 0 && layout.completedLen > 0 && (
        <path
          d={pathD}
          fill="none"
          stroke="var(--clay)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={`${layout.completedLen} ${layout.totalLen}`}
        />
      )}

      {/* Pebbles. Past → rating color, latest → haloed clay, projected →
          hollow ring, goal → larger hollow ring with a faint inner dot. */}
      {layout.points.map((p, i) => {
        const isGoal      = i === dotsAlongPath - 1;
        const isLatest    = i === pastCount - 1 && pastCount > 0;
        const isProjected = i >= pastCount && !isGoal;

        if (isGoal) {
          return (
            <g key={`g-${i}`}>
              <circle cx={p.x} cy={p.y} r={8} fill="var(--bg)" stroke="var(--clay)" strokeWidth="1.75" />
              <circle cx={p.x} cy={p.y} r={2.5} fill="var(--clay)" opacity="0.55" />
            </g>
          );
        }
        if (isLatest) {
          return (
            <g key={`g-${i}`}>
              <circle cx={p.x} cy={p.y} r={haloR} fill="var(--clay)" opacity="0.16" />
              <circle cx={p.x} cy={p.y} r={latestR} fill="var(--clay)" />
            </g>
          );
        }
        if (isProjected) {
          return (
            <circle
              key={`p-${i}`}
              cx={p.x} cy={p.y} r={projR}
              fill="var(--bg)" stroke="var(--clay)" strokeOpacity="0.42" strokeWidth="1"
            />
          );
        }
        // Past
        const session = sorted[i];
        const color = ratingColor(session?.rating) || 'var(--clay)';
        return <circle key={`s-${i}`} cx={p.x} cy={p.y} r={baseDotR} fill={color} />;
      })}
    </svg>
  );
}

// Horizontal Start → Now → Goal path. Kept around for the dev toggle in
// case we want to A/B against the meandering trail.
function JourneyPath({ startSeconds, nowSeconds, goalSeconds }) {
  const W = 320, H = 70;
  const padX = 24;
  const lineY = 38;
  const usableW = W - padX * 2;

  const span = Math.max(1, goalSeconds - startSeconds);
  const rawPct = (nowSeconds - startSeconds) / span;
  const nowPct = Math.min(1, Math.max(0, rawPct));
  const nowX = padX + nowPct * usableW;

  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Journey from start to goal">
        {/* Whole track */}
        <line x1={padX} y1={lineY} x2={W - padX} y2={lineY} stroke="var(--line)" strokeWidth="1.5" strokeLinecap="round" />
        {/* Filled portion: where you are vs where you started */}
        <line x1={padX} y1={lineY} x2={nowX} y2={lineY} stroke="var(--clay)" strokeWidth="1.5" strokeLinecap="round" />
        {/* Start pebble */}
        <circle cx={padX} cy={lineY} r="3.5" fill="var(--clay-deep)" />
        {/* Now pebble — focal point */}
        <circle cx={nowX} cy={lineY} r="11" fill="var(--clay)" opacity="0.18" />
        <circle cx={nowX} cy={lineY} r="6" fill="var(--clay)" />
        {/* Goal pebble — hollow, awaiting */}
        <circle cx={W - padX} cy={lineY} r="5" fill="var(--bg)" stroke="var(--clay)" strokeWidth="1.5" />
      </svg>
      <div className="grid grid-cols-3 mt-2 px-1">
        <div className="text-left">
          <div className="text-[10px] tracking-[0.18em] uppercase" style={{ color: 'var(--ink-muted)' }}>Start</div>
          <div className="serif tabular text-sm mt-0.5" style={{ color: 'var(--ink-soft)' }}>{formatTimeLong(startSeconds)}</div>
        </div>
        <div className="text-center">
          <div className="text-[10px] tracking-[0.18em] uppercase" style={{ color: 'var(--clay)', fontWeight: 500 }}>Now</div>
          <div className="serif tabular text-sm mt-0.5" style={{ color: 'var(--clay)', fontWeight: 500 }}>{formatTimeLong(nowSeconds)}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] tracking-[0.18em] uppercase" style={{ color: 'var(--ink-muted)' }}>Goal</div>
          <div className="serif tabular text-sm mt-0.5" style={{ color: 'var(--ink-soft)' }}>{formatTimeLong(goalSeconds)}</div>
        </div>
      </div>
    </div>
  );
}

function Home({ nextRehearsalSeconds, nextNumber, suggestion, history, goalSeconds, goalProgress,
                onStart, onStartWarmUps, onHistory, onShowOnboarding, onSettings, onCalendar, growthIntensity = 'typical',
                resumable, onResume, onDiscardActive,
                showGoalReachedRec, onUpdateGoal, onDismissGoalReached,
                chartAnimSpeed = 'fast',
                homeVariant = 'default',
                petName = '' }) {
  const hasHistory = history && history.length > 0;
  const projection = hasHistory && (homeVariant === 'default' || homeVariant === 'journey')
    ? simulateProjection(history, goalSeconds, homeVariant === 'journey' ? 6 : 5, { growthIntensity })
    : [];
  const kindMeta = HOME_KIND_META[suggestion?.kind] || HOME_KIND_META['step-up'];
  const KindIcon = kindMeta.Icon;

  // Shared progression numbers (Journey + Pet variants both lean on these).
  const sortedAsc = hasHistory ? [...history].sort((a, b) => a.number - b.number) : [];
  const firstSession = sortedAsc[0];
  const startSeconds = firstSession?.rehearsalSeconds ?? 0;
  const peakSeconds = hasHistory ? peakAcceptableSeconds(sortedAsc) : 0;
  // Day count = days since first session + 1, so the first day reads "Day 1".
  const dayCount = firstSession
    ? Math.max(
        1,
        Math.floor(
          (new Date(`${ymdLocal(new Date())}T00:00:00`).getTime()
            - new Date(`${firstSession.date}T00:00:00`).getTime()) / 86400000
        ) + 1
      )
    : 1;
  const petLabel = (petName?.trim() || 'Your dog');

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title="DEPARTURE TRAINING"
        left={
          <button onClick={onShowOnboarding} className="btn-ghost p-2" aria-label="How this works">
            <Info size={20} />
          </button>
        }
        right={
          <button onClick={onSettings} className="btn-ghost p-2" aria-label="Settings">
            <SettingsIcon size={20} />
          </button>
        }
      />
      <div className="flex-1 min-h-0 flex flex-col px-6 pt-4 overflow-y-auto scrollbar-thin">

        {/* ============================== PET (D) ============================== */}
        {homeVariant === 'pet' ? (
          <>
            <div className="text-center mb-8">
              <div className="serif italic text-5xl leading-none" style={{ color: 'var(--ink)', fontWeight: 500 }}>
                {petLabel}
              </div>
              {hasHistory ? (
                <div className="mt-3 text-[10px] tracking-[0.22em] uppercase" style={{ color: 'var(--ink-muted)' }}>
                  Day {dayCount}
                  <span className="mx-2" style={{ opacity: 0.5 }}>·</span>
                  Best {formatTimeLong(peakSeconds)}
                </div>
              ) : (
                <div className="mt-3 text-[10px] tracking-[0.22em] uppercase" style={{ color: 'var(--ink-muted)' }}>
                  Just getting started
                </div>
              )}
            </div>

            <div className="text-center mb-8">
              <div
                className="serif text-7xl leading-none tabular"
                style={{ fontWeight: 500, color: 'var(--clay)' }}
              >
                {formatTimeLong(nextRehearsalSeconds)}
              </div>
              <div className="mt-3 text-[10px] tracking-[0.22em] uppercase" style={{ color: 'var(--ink-muted)' }}>
                Next rehearsal · Session {nextNumber}
              </div>
              {suggestion?.reason && (
                <div className="mt-3 serif italic text-sm" style={{ color: 'var(--ink-soft)' }}>
                  {suggestion.reason}
                </div>
              )}
            </div>
          </>
        ) : homeVariant === 'default' ? (
          /* Default: original hero — eyebrow, big time, kind icon + colored
             label + italic reason. Matches what main has shipped. */
          <div className="mb-5">
            <div className="text-xs tracking-widest uppercase mb-1" style={{ color: 'var(--ink-muted)' }}>
              Next rehearsal · Session {nextNumber}
            </div>
            <div
              className="serif text-7xl leading-none tabular"
              style={{ fontWeight: 500, color: 'var(--clay)' }}
            >
              {formatTimeLong(nextRehearsalSeconds)}
            </div>
            <div className="mt-2 flex items-start gap-1.5 text-xs leading-snug" style={{ color: 'var(--ink-soft)' }}>
              <KindIcon size={12} style={{ color: kindMeta.color, marginTop: 3, flexShrink: 0 }} />
              <div>
                <span className="uppercase tracking-wider whitespace-nowrap" style={{ color: kindMeta.color, fontWeight: 500 }}>
                  {kindMeta.label}
                </span>
                <span style={{ color: 'var(--ink-muted)' }}>{' · '}</span>
                <span className="serif italic">{suggestion?.reason}</span>
              </div>
            </div>
          </div>
        ) : (
          /* Journey: cleaner eyebrow row above the giant time. */
          <div className="mb-7">
            <div className="flex items-baseline justify-between mb-3">
              <div className="text-[10px] tracking-[0.18em] uppercase" style={{ color: 'var(--ink-muted)' }}>
                Next rehearsal
              </div>
              <div className="text-[10px] tracking-[0.18em] uppercase tabular" style={{ color: 'var(--ink-muted)' }}>
                Session {nextNumber}
              </div>
            </div>
            <div
              className="serif text-7xl leading-none tabular"
              style={{ fontWeight: 500, color: 'var(--clay)' }}
            >
              {formatTimeLong(nextRehearsalSeconds)}
            </div>
            {suggestion?.reason && (
              <div className="mt-3 serif italic text-sm" style={{ color: 'var(--ink-soft)' }}>
                {suggestion.reason}
              </div>
            )}
          </div>
        )}

        {/* Goal-reached recommendation. Shows when the user has hit their
            current goal (peak acceptable session ≥ goalSeconds) and they
            haven't dismissed for this particular goal value. Dismissal is
            keyed on goalSeconds so a future goal can re-trigger it. */}
        {showGoalReachedRec && (
          <div
            className="card p-4 mb-4"
            style={{ borderColor: 'var(--check-bg)' }}
          >
            <div className="flex items-start gap-3 mb-3">
              <div
                className="rounded-full flex items-center justify-center shrink-0"
                style={{ width: 32, height: 32, background: 'var(--check-bg)' }}
              >
                <Check size={18} strokeWidth={3} style={{ color: 'var(--on-clay)' }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm mb-1" style={{ color: 'var(--ink)', fontWeight: 500 }}>
                  You've reached your goal of {formatTimeLong(goalSeconds)}.
                </div>
                <div className="text-xs leading-snug" style={{ color: 'var(--ink-soft)' }}>
                  Set a new goal to keep building, or dismiss this if you're happy here.
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={onUpdateGoal}
                className="btn-primary flex-1 py-2 rounded-full text-sm"
              >
                Update goal
              </button>
              <button
                onClick={onDismissGoalReached}
                className="btn-secondary px-4 py-2 rounded-full text-sm"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* ============================== DEFAULT (production look) ========== */}
        {homeVariant === 'default' && (
          hasHistory ? (
            <div className="card p-4 mb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
                  Sessions
                </div>
                <button
                  type="button"
                  onClick={onHistory}
                  aria-label="View performance"
                  className="btn-secondary text-xs px-2.5 py-1 rounded-full"
                >
                  View performance →
                </button>
              </div>
              <ProgressionChart
                history={history}
                goalSeconds={goalSeconds}
                projection={projection}
                compact
                height={110}
                historyTake={3}
                animationSpeed={chartAnimSpeed}
              />
              <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--line)' }}>
                <div className="flex items-center gap-1.5 text-xs mb-2" style={{ color: 'var(--ink-muted)' }}>
                  <Target size={11} />
                  <span className="tracking-widest uppercase">Goal {formatTimeLong(goalSeconds)}</span>
                </div>
                <div className="flex items-center gap-2 mb-2">
                  <div className="progress-track flex-1">
                    <div className="progress-fill" style={{ width: `${goalProgress.percent}%` }} />
                  </div>
                  <div className="serif tabular text-xs" style={{ color: 'var(--ink-soft)', minWidth: 32, textAlign: 'right' }}>
                    {goalProgress.percent}%
                  </div>
                </div>
                <div className="serif italic text-sm" style={{ color: 'var(--ink-soft)' }}>
                  {estimateText(goalProgress)}
                </div>
              </div>
            </div>
          ) : (
            /* No history yet: goal card stands alone */
            <div className="card p-4 mb-4">
              <div className="flex items-center gap-1.5 text-xs mb-2" style={{ color: 'var(--ink-muted)' }}>
                <Target size={11} />
                <span className="tracking-widest uppercase">Goal {formatTimeLong(goalSeconds)}</span>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <div className="progress-track flex-1">
                  <div className="progress-fill" style={{ width: `${goalProgress.percent}%` }} />
                </div>
                <div className="serif tabular text-xs" style={{ color: 'var(--ink-soft)', minWidth: 32, textAlign: 'right' }}>
                  {goalProgress.percent}%
                </div>
              </div>
              <div className="serif italic text-sm" style={{ color: 'var(--ink-soft)' }}>
                {estimateText(goalProgress)}
              </div>
            </div>
          )
        )}

        {/* ============================== JOURNEY (C) ========================== */}
        {homeVariant === 'journey' && (
          hasHistory ? (
            <button
              type="button"
              onClick={onHistory}
              aria-label="View performance"
              className="w-full text-left mb-4 -mx-2"
            >
              <JourneyTrail history={history} projectionRows={projection} />
              <div className="serif italic text-sm mt-3 px-3" style={{ color: 'var(--ink-soft)' }}>
                {estimateText(goalProgress)}
              </div>
              <div className="mt-2 text-xs flex items-center gap-0.5 px-3" style={{ color: 'var(--clay)', fontWeight: 500 }}>
                View progress <ChevronRight size={13} />
              </div>
            </button>
          ) : (
            <div className="mb-7">
              <div className="text-[10px] tracking-[0.18em] uppercase mb-3" style={{ color: 'var(--ink-muted)' }}>
                Goal {formatTimeLong(goalSeconds)}
              </div>
              <div className="progress-track mb-3">
                <div className="progress-fill" style={{ width: `${goalProgress.percent}%` }} />
              </div>
              <div className="serif italic text-sm" style={{ color: 'var(--ink-soft)' }}>
                {estimateText(goalProgress)}
              </div>
            </div>
          )
        )}

        {/* 7-day strip wrapping varies by variant.
            Default: full card with eyebrow + Calendar pill (matches main).
            Journey/Pet: bare dots, whole row tappable. */}
        {homeVariant === 'default' ? (
          <button
            type="button"
            onClick={onCalendar}
            className="card p-3 mb-4 w-full text-left transition-colors hover:border-[color:var(--ink-muted)]"
            aria-label="Open full calendar"
          >
            <div className="flex items-center justify-between mb-2 px-1">
              <div className="text-xs tracking-widest uppercase flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
                <CalendarIcon size={11} />
                <span>Last 7 days</span>
              </div>
              <span className="btn-secondary text-xs px-2.5 py-1 rounded-full" aria-hidden="true">
                View calendar →
              </span>
            </div>
            <LastSevenDaysStrip history={history} dotSize={20} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onCalendar}
            className="w-full mb-2"
            aria-label="Open full calendar"
          >
            <LastSevenDaysStrip history={history} />
          </button>
        )}

        {/* Pet variant: small "View progress" link tucked below the strip
            since the chart isn't surfaced on the page. */}
        {homeVariant === 'pet' && hasHistory && (
          <div className="text-center mt-3">
            <button
              type="button"
              onClick={onHistory}
              className="text-xs inline-flex items-center gap-0.5"
              style={{ color: 'var(--clay)', fontWeight: 500 }}
            >
              View progress <ChevronRight size={13} />
            </button>
          </div>
        )}

        {resumable && (
          <div className="card p-4 mb-4" style={{ borderColor: 'var(--amber)', background: 'var(--bg-amber-tint)' }}>
            <div className="flex items-start gap-3">
              <Clock size={18} style={{ color: 'var(--amber)', marginTop: 2 }} />
              <div className="flex-1">
                <div className="text-sm font-medium mb-1">Session in progress</div>
                <div className="text-xs mb-3" style={{ color: 'var(--ink-soft)' }}>
                  {resumable.warmUpsOnly ? 'Warm-ups' : `Session #${resumable.number}`} · phase {resumable.currentPhaseIndex + 1} of {resumable.phases.length}
                </div>
                <div className="flex gap-2">
                  <button onClick={onResume} className="btn-primary px-4 py-2 rounded-full text-sm">Resume</button>
                  <button onClick={onDiscardActive} className="btn-secondary px-4 py-2 rounded-full text-sm">Discard</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Start button pinned to bottom via mt-auto */}
        <div className="mt-auto shrink-0 pb-6 pt-4">
          <button onClick={onStart} className="btn-primary w-full py-5 rounded-full text-lg">
            Start session
          </button>
          <button
            onClick={onStartWarmUps}
            className="btn-ghost w-full mt-2 py-2.5 text-sm flex items-center justify-center gap-1"
          >
            Just some warm-ups <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   TIME WHEELS — branded duration entry backed by native <select> pickers.
   The numerals keep the app's serif styling; tapping one opens the
   system picker (a wheel on iOS) instead of the keyboard.
   ===================================================================== */

// "45s", "1m", "1m 30s" — compact label for seconds-scale durations.
function secondsLabel(v) {
  if (v < 60) return `${v}s`;
  const m = Math.floor(v / 60), s = v % 60;
  return s ? `${m}m ${s}s` : `${m}m`;
}

// Default: 5s steps up to 2min, 15s steps beyond — fine control where
// warm-ups actually live without a 120-item wheel. Pass `step` for a fixed
// increment. The current value is always included so off-step values
// still display.
function secondsOptions(min, max, value, step = null) {
  const opts = [];
  for (let v = min; v <= max; v += step ?? (v < 120 ? 5 : 15)) opts.push(v);
  if (typeof value === 'number' && !opts.includes(value)) {
    opts.push(value);
    opts.sort((a, b) => a - b);
  }
  return opts;
}

function SecondsWheel({ value, onChange, min = 0, max = 600, step = null, allowAuto = false, className = '', style, ariaLabel }) {
  return (
    <select
      value={allowAuto && value == null ? 'auto' : String(value)}
      onChange={e => onChange(e.target.value === 'auto' ? null : parseInt(e.target.value, 10))}
      className={className}
      style={style}
      aria-label={ariaLabel}
    >
      {allowAuto && <option value="auto">Auto</option>}
      {secondsOptions(min, max, value, step).map(v => (
        <option key={v} value={String(v)}>{secondsLabel(v)}</option>
      ))}
    </select>
  );
}

const DURATION_WHEEL_SIZES = {
  lg: { box: 'serif tabular text-5xl py-3 px-2 rounded-xl', width: '5rem',   unit: 'serif text-2xl', gap: 'ml-2' },
  md: { box: 'serif tabular text-3xl py-2 px-2 rounded-xl', width: '4.25rem', unit: 'serif text-xl',  gap: 'ml-1' },
  sm: { box: 'serif tabular text-2xl py-1 px-1 rounded-lg', width: '3.25rem', unit: 'serif text-base', gap: 'ml-1' },
};

// Seconds are quarter-minute only; finer than that isn't meaningful for
// a rehearsal. Off-grid stored values still display via inclusion.
const DURATION_SECONDS_CHOICES = [0, 15, 30, 45];

// Hours + minutes + seconds entry, sized to match the text fields it replaced.
function DurationWheels({ seconds, onChange, size = 'md' }) {
  const s = DURATION_WHEEL_SIZES[size];
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const sec = seconds % 60;
  const secOpts = DURATION_SECONDS_CHOICES.includes(sec)
    ? DURATION_SECONDS_CHOICES
    : [...DURATION_SECONDS_CHOICES, sec].sort((a, b) => a - b);
  return (
    <div className="flex items-baseline gap-1 flex-wrap">
      <select
        value={h}
        onChange={e => onChange(parseInt(e.target.value, 10) * 3600 + m * 60 + sec)}
        aria-label="Hours"
        className={`input-text wheel-select ${s.box}`}
        style={{ fontWeight: 500, width: s.width }}
      >
        {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{i}</option>)}
      </select>
      <span className={s.unit} style={{ color: 'var(--ink-muted)' }}>h</span>
      <select
        value={m}
        onChange={e => onChange(h * 3600 + parseInt(e.target.value, 10) * 60 + sec)}
        aria-label="Minutes"
        className={`input-text wheel-select ${s.box} ${s.gap}`}
        style={{ fontWeight: 500, width: s.width }}
      >
        {Array.from({ length: 60 }, (_, i) => <option key={i} value={i}>{i}</option>)}
      </select>
      <span className={s.unit} style={{ color: 'var(--ink-muted)' }}>m</span>
      <select
        value={sec}
        onChange={e => onChange(h * 3600 + m * 60 + parseInt(e.target.value, 10))}
        aria-label="Seconds"
        className={`input-text wheel-select ${s.box} ${s.gap}`}
        style={{ fontWeight: 500, width: s.width }}
      >
        {secOpts.map(v => <option key={v} value={v}>{v}</option>)}
      </select>
      <span className={s.unit} style={{ color: 'var(--ink-muted)' }}>s</span>
    </div>
  );
}

// A warm-up pill whose number opens the system picker. Pass onRemove to
// show a × (Edit Session needs it; Setup resizes via the count preference).
function WarmUpPill({ value, onChange, onRemove, max = 600 }) {
  return (
    <span className={`pill relative inline-flex items-center py-2 tabular text-sm ${onRemove ? 'gap-1.5 pl-4 pr-2.5' : 'px-4'}`}>
      {secondsLabel(value)}
      <SecondsWheel value={value} onChange={onChange} min={0} max={max} className="wheel-overlay" ariaLabel="Warm-up duration" />
      {onRemove && (
        <button onClick={onRemove} className="btn-ghost relative z-10 p-2 -m-1.5" aria-label="Remove warm-up">
          <X size={14} />
        </button>
      )}
    </span>
  );
}

/* =====================================================================
   PACE SELECTOR — gentle/typical/quick pills for recovery mode. Scales
   the climb back to the old peak after time away (replaces growth
   intensity while a recovery is active).
   ===================================================================== */
const PACE_CAPTIONS = {
  gentle: 'Smaller steps on the way back.',
  typical: 'Steady steps on the way back.',
  quick: 'Bigger steps on the way back.',
};

function PaceSelector({ value, onChange }) {
  return (
    <div>
      <div className="flex items-center gap-2">
        {['gentle', 'typical', 'quick'].map(p => (
          <button
            key={p}
            onClick={() => onChange(p)}
            className="pill px-3.5 py-1.5 text-xs capitalize"
            style={value === p
              ? { borderColor: 'var(--clay)', color: 'var(--clay)', fontWeight: 600 }
              : { color: 'var(--ink-soft)' }}
            aria-pressed={value === p}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="text-xs mt-1.5" style={{ color: 'var(--ink-muted)' }}>
        {PACE_CAPTIONS[value] || ''}
      </div>
    </div>
  );
}

/* =====================================================================
   WELCOME BACK — intermediary screen between Home and Setup after 7+
   days away. The user chooses ease-back vs pick-up here; ease-back adds
   the pace choice and a live preview chart of the projected climb back
   to the old best. "Next" carries the choice into the normal Setup
   screen via App's pendingRecovery state.
   ===================================================================== */
function WelcomeBack({ suggestion, history, growthIntensity = 'typical', onBack, onNext }) {
  const [easeBack, setEaseBack] = useState(true);
  const [pace, setPace] = useState(paceFromGrowth(growthIntensity));
  // Where the recovery starts. Pre-filled with the gap-tiered suggestion
  // but freely editable; the preview below recomputes live.
  const [startSeconds, setStartSeconds] = useState(suggestion.seconds);
  const startsBelowPeak = startSeconds < suggestion.currentPeak;

  // Hypothetical projection for the preview: the ease-back session (assumed
  // Great) anchors a recovery, then simulateProjection walks the climb at
  // the chosen pace. Target is the old best, so the simulation stops there.
  const sorted = [...history].sort((a, b) => a.number - b.number);
  const lastNum = sorted.length ? sorted[sorted.length - 1].number : 0;
  const anchor = {
    number: lastNum + 1,
    date: ymdLocal(new Date()),
    warmUps: [],
    notes: '',
    rehearsalSeconds: startSeconds,
    rating: 1,
    interpretedAs: 'inactivity-recovery',
    recoveryPace: pace,
  };
  const climb = simulateProjection([...sorted, anchor], suggestion.currentPeak, Infinity, { growthIntensity });
  const preview = [
    { number: anchor.number, seconds: startSeconds, kind: 'inactivity', reason: '' },
    ...climb,
  ];

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title="WELCOME BACK"
        left={<button onClick={onBack} className="btn-ghost p-2"><ChevronLeft size={22} /></button>}
      />
      <div className="flex-1 min-h-0 px-6 pb-24 overflow-y-auto">
        <div className="text-sm leading-snug mb-4" style={{ color: 'var(--ink)' }}>
          It has been {suggestion.daysSince} days since your last session. How would you like to restart?
        </div>
        <div className="space-y-2">
          <button
            onClick={() => setEaseBack(true)}
            className="card w-full text-left p-3 transition-all"
            style={{
              borderColor: easeBack ? 'var(--clay)' : 'var(--line)',
              borderWidth: easeBack ? 2 : 1,
              padding: easeBack ? '11px' : '12px',
            }}
            aria-pressed={easeBack}
          >
            <div className="flex items-center gap-2 mb-1">
              <CalendarIcon size={14} style={{ color: 'var(--brick)' }} />
              <span className="text-sm" style={{ color: 'var(--ink)', fontWeight: 500 }}>
                Ease back in ({formatTime(suggestion.seconds)})
              </span>
            </div>
            <div className="text-xs leading-snug" style={{ color: 'var(--ink-soft)' }}>
              Start shorter to rebuild confidence, then climb back to your best ({formatTime(suggestion.currentPeak)}).
            </div>
          </button>
          <button
            onClick={() => setEaseBack(false)}
            className="card w-full text-left p-3 transition-all"
            style={{
              borderColor: !easeBack ? 'var(--clay)' : 'var(--line)',
              borderWidth: !easeBack ? 2 : 1,
              padding: !easeBack ? '11px' : '12px',
            }}
            aria-pressed={!easeBack}
          >
            <div className="flex items-center gap-2 mb-1">
              <RotateCcw size={14} style={{ color: 'var(--amber)' }} />
              <span className="text-sm" style={{ color: 'var(--ink)', fontWeight: 500 }}>
                Pick up where you left off ({formatTime(suggestion.alternative.seconds)})
              </span>
            </div>
            <div className="text-xs leading-snug" style={{ color: 'var(--ink-soft)' }}>
              Repeat your last rehearsal and continue as usual. Your best stays at {formatTime(suggestion.currentPeak)}.
            </div>
          </button>
        </div>
        {easeBack && (
          <div className="fade-up">
            <div className="mt-5 mb-5">
              <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>
                Start at
              </div>
              <DurationWheels seconds={startSeconds} onChange={setStartSeconds} size="md" />
              <div className="text-xs mt-1.5" style={{ color: 'var(--ink-muted)' }}>
                Suggested {formatTime(suggestion.seconds)} after {suggestion.daysSince} days away. Set any starting time you like.
              </div>
            </div>
            <div className="mb-5">
              <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>
                Recovery pace
              </div>
              <PaceSelector value={pace} onChange={setPace} />
            </div>
            <div className="card p-4">
              <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>
                The road back
              </div>
              <ProgressionChart
                history={history}
                goalSeconds={suggestion.currentPeak}
                projection={preview}
                compact
                height={170}
                historyTake={3}
                showTitle={false}
                animationSpeed="fast"
              />
              <div className="text-xs mt-2" style={{ color: 'var(--ink-soft)' }}>
                {startsBelowPeak
                  ? `About ${preview.length} sessions back to your best (${formatTime(suggestion.currentPeak)}), if each one goes well. The dashed line marks your best.`
                  : `That start is at or above your best (${formatTime(suggestion.currentPeak)}), so there is no climb to preview.`}
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="px-6 pb-6 pt-4" style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}>
        <button
          onClick={() => onNext(easeBack ? 'ease' : 'pickup', pace, easeBack ? startSeconds : suggestion.alternative.seconds)}
          className="btn-primary w-full py-4 rounded-full text-base"
        >
          Next
        </button>
      </div>
    </div>
  );
}

/* =====================================================================
   SETUP
   ===================================================================== */
function Setup({ nextNumber, suggestion, onBack, onStart, shakeUpSuggestion,
                 warmUpMaxSeconds, warmUpCountPref, settleSeconds,
                 onWarmUpMaxChange, onWarmUpCountPrefChange, onSettleChange,
                 warmUpsOnly = false, petName = '', growthIntensity = 'typical',
                 recoveryChoice = null, initialRecoveryPace = null }) {
  // Suggestions come off roundDuration's 15s grid, so the wheels (h/m
  // plus quarter-minute seconds) represent them exactly.
  const [goalSeconds, setGoalSeconds] = useState(suggestion.seconds);
  const [currentSuggestion, setCurrentSuggestion] = useState(suggestion);
  const [warmUps, setWarmUps] = useState(() => generateWarmUps(warmUpCountPref ?? undefined, suggestion.seconds, warmUpMaxSeconds));
  const [notes, setNotes] = useState('');
  const [showWarmUpPrefs, setShowWarmUpPrefs] = useState(false);
  // Tracks whether the user has chosen the "recalibrate" branch on the
  // verify-peak dialog. When true, starting the session will mark the
  // prior failed session as a regression (which lowers DP).
  const [recalibrate, setRecalibrate] = useState(false);
  const isVerifyPeak = suggestion.kind === 'verify-peak' && suggestion.alternative;
  // Recovery pace scales the climb back to the old peak. The welcome-back
  // screen (before Setup) supplies initialRecoveryPace for the ease-back
  // flow; mid-recovery the suggestion carries the pace in effect.
  const isRecoveryClimb = suggestion.kind === 'recovery';
  const [recoveryPace, setRecoveryPace] = useState(
    initialRecoveryPace || suggestion.pace || paceFromGrowth(growthIntensity)
  );

  const choosePeakOption = () => {
    setGoalSeconds(suggestion.seconds);
    setCurrentSuggestion(suggestion);
    setRecalibrate(false);
  };
  const chooseRecalibrateOption = () => {
    setGoalSeconds(suggestion.alternative.seconds);
    setCurrentSuggestion({
      seconds: suggestion.alternative.seconds,
      reason: suggestion.alternative.reason,
      kind: suggestion.alternative.kind,
    });
    setRecalibrate(true);
  };

  // Mid-recovery the suggestion precomputes the climb at every pace, so
  // switching pace updates the pre-filled duration without re-deriving
  // algorithm math here.
  const changePace = (p) => {
    setRecoveryPace(p);
    if (isRecoveryClimb && suggestion.paceOptions) {
      setGoalSeconds(suggestion.paceOptions[p]);
    }
  };

  const goalValid = goalSeconds > 0;

  const changeWarmUp = (idx, v) => setWarmUps(w => w.map((x, i) => (i === idx ? v : x)));
  const addWarmUp = () => setWarmUps(w => (w.length >= WARMUP_MAX ? w : [...w, 0]));

  // Resize the warm-up list to exactly `n`. Truncates from the tail when
  // shrinking; appends randomized values (sized to current rehearsal length)
  // when growing.
  const setWarmUpCount = (n) => {
    const target = Math.max(WARMUP_MIN, Math.min(WARMUP_MAX, n));
    const sizeRef = goalSeconds || suggestion.seconds;
    setWarmUps(prev => {
      if (prev.length === target) return prev;
      if (prev.length > target) return prev.slice(0, target);
      const next = [...prev];
      while (next.length < target) {
        next.push(pickWarmUpValue(sizeRef, warmUpMaxSeconds));
      }
      return next;
    });
  };

  // Preference changes persist (via the onWarmUp*Change props) and take
  // effect on the current draft immediately: a new max regenerates the
  // list at its current length; a new count resizes it.
  const changeWarmUpMax = (max) => {
    onWarmUpMaxChange(max);
    setWarmUps(prev => generateWarmUps(prev.length, goalSeconds || suggestion.seconds, max));
  };
  const changeWarmUpCountPref = (n) => {
    onWarmUpCountPrefChange(n);
    if (typeof n === 'number') setWarmUpCount(n);
  };

  // Icon + accent color for suggestion kind
  const kindMeta = {
    'step-up':           { Icon: TrendingUp,   color: 'var(--sage)' },
    'step-back':         { Icon: TrendingDown, color: 'var(--amber)' },
    'shake-up':          { Icon: Shuffle,      color: 'var(--gold)' },
    'repeat':            { Icon: RotateCcw,    color: 'var(--amber)' },
    'verify-peak':       { Icon: Target,       color: 'var(--clay)' },
    'fresh':             { Icon: Play,         color: 'var(--ink-muted)' },
    'inactivity':        { Icon: CalendarIcon, color: 'var(--brick)' },
    'recovery':          { Icon: CalendarIcon, color: 'var(--amber)' },
  }[currentSuggestion.kind] || { Icon: TrendingUp, color: 'var(--ink-muted)' };
  const { Icon: KindIcon, color: kindColor } = kindMeta;

  const applyShakeUp = () => {
    if (!shakeUpSuggestion) return;
    setGoalSeconds(shakeUpSuggestion.seconds);
    setCurrentSuggestion(shakeUpSuggestion);
  };

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title={warmUpsOnly ? 'WARM-UPS' : `SESSION ${nextNumber}`}
        left={<button onClick={onBack} className="btn-ghost p-2"><ChevronLeft size={22} /></button>}
      />
      <div className="flex-1 min-h-0 px-6 pb-24 overflow-y-auto">
        {warmUpsOnly && (
          <div className="mb-6 text-sm leading-snug" style={{ color: 'var(--ink-soft)' }}>
            A pre-departure routine: run your warm-ups, then leave for real.
            Nothing is timed after the last warm-up and nothing is saved to your performance record.
          </div>
        )}
        {!warmUpsOnly && isVerifyPeak && (
          <div className="mb-6">
            <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--clay)', fontWeight: 500 }}>
              Below your best
            </div>
            <div className="text-sm leading-snug mb-3" style={{ color: 'var(--ink)' }}>
              Last session was below your best session ({formatTime(suggestion.currentPeak)}). How should we calculate this one?
            </div>
            <div className="space-y-2">
              <button
                onClick={choosePeakOption}
                className="card w-full text-left p-3 transition-all"
                style={{
                  borderColor: !recalibrate ? 'var(--clay)' : 'var(--line)',
                  borderWidth: !recalibrate ? 2 : 1,
                  padding: !recalibrate ? '11px' : '12px',
                }}
                aria-pressed={!recalibrate}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Target size={14} style={{ color: 'var(--clay)' }} />
                  <span className="text-sm" style={{ color: 'var(--ink)', fontWeight: 500 }}>
                    Try your best again ({formatTime(suggestion.seconds)})
                  </span>
                </div>
                <div className="text-xs leading-snug" style={{ color: 'var(--ink-soft)' }}>
                  Treats it as an off day. Your best stays at {formatTime(suggestion.currentPeak)}.
                </div>
              </button>
              <button
                onClick={chooseRecalibrateOption}
                className="card w-full text-left p-3 transition-all"
                style={{
                  borderColor: recalibrate ? 'var(--clay)' : 'var(--line)',
                  borderWidth: recalibrate ? 2 : 1,
                  padding: recalibrate ? '11px' : '12px',
                }}
                aria-pressed={recalibrate}
              >
                <div className="flex items-center gap-2 mb-1">
                  <TrendingDown size={14} style={{ color: 'var(--amber)' }} />
                  <span className="text-sm" style={{ color: 'var(--ink)', fontWeight: 500 }}>
                    Step back ({formatTime(suggestion.alternative.seconds)})
                  </span>
                </div>
                <div className="text-xs leading-snug" style={{ color: 'var(--ink-soft)' }}>
                  Treats it as a real change in capacity. Your best lowers to {suggestion.alternative.newPeak > 0 ? formatTime(suggestion.alternative.newPeak) : 'none'}.
                </div>
              </button>
            </div>
          </div>
        )}
        {!warmUpsOnly && <div className="mb-8">
          <div className="text-xs tracking-widest uppercase mb-3" style={{ color: 'var(--ink-muted)' }}>Rehearsal goal</div>
          <DurationWheels seconds={goalSeconds} onChange={setGoalSeconds} size="lg" />
          {isRecoveryClimb && (
            <div className="mt-3">
              <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>
                Recovery pace
              </div>
              <PaceSelector value={recoveryPace} onChange={changePace} />
            </div>
          )}
          {!isVerifyPeak && (
            <div className="flex items-start gap-1.5 mt-2">
              <KindIcon size={12} style={{ color: kindColor, marginTop: 3, flexShrink: 0 }} />
              <div className="text-xs" style={{ color: 'var(--ink-soft)' }}>
                <span>Suggested <span className="tabular mono">{formatTime(currentSuggestion.seconds)}</span> · <span className="serif italic">{currentSuggestion.reason}</span></span>
              </div>
            </div>
          )}
          {currentSuggestion.kind !== 'shake-up' && shakeUpSuggestion && (
            <button
              onClick={applyShakeUp}
              className="btn-secondary mt-3 px-3 py-2 rounded-full text-xs flex items-center gap-1.5"
            >
              <Shuffle size={12} /> Try a shake-up ({formatTime(shakeUpSuggestion.seconds)})
            </button>
          )}
        </div>}

        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <label className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
              Warm-ups <span className="tabular tracking-normal">({warmUps.length})</span>
            </label>
            <div className="flex items-center gap-4">
              <button onClick={() => setWarmUps(generateWarmUps(warmUps.length, goalSeconds || suggestion.seconds, warmUpMaxSeconds))} className="btn-ghost text-xs flex items-center gap-1.5 py-1">
                <Shuffle size={14} /> Shuffle
              </button>
              <button
                onClick={() => setShowWarmUpPrefs(s => !s)}
                className="btn-ghost p-1.5"
                aria-label="Warm-up preferences"
                aria-expanded={showWarmUpPrefs}
                style={{ color: showWarmUpPrefs ? 'var(--clay)' : undefined }}
              >
                <SlidersHorizontal size={16} />
              </button>
            </div>
          </div>
          {showWarmUpPrefs && (
            <div className="card p-0 mb-3 fade-up">
              <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid var(--line)' }}>
                <span className="text-sm" style={{ color: 'var(--ink)' }}>Max warm-up time</span>
                <SecondsWheel
                  value={warmUpMaxSeconds} onChange={changeWarmUpMax}
                  min={30} max={WARMUP_MAX_TIME_CAP} step={30} allowAuto
                  className="input-text tabular text-sm py-1 pl-2 pr-1 rounded-md"
                  ariaLabel="Max warm-up time"
                />
              </div>
              <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid var(--line)' }}>
                <span className="text-sm" style={{ color: 'var(--ink)' }}>Settle between warm-ups</span>
                <SecondsWheel
                  value={settleSeconds} onChange={onSettleChange}
                  min={SETTLE_MIN} max={SETTLE_MAX} step={30}
                  className="input-text tabular text-sm py-1 pl-2 pr-1 rounded-md"
                  ariaLabel="Settle time between warm-ups"
                />
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-sm" style={{ color: 'var(--ink)' }}>Number of warm-ups</span>
                <select
                  value={warmUpCountPref == null ? 'auto' : String(warmUpCountPref)}
                  onChange={e => changeWarmUpCountPref(e.target.value === 'auto' ? null : parseInt(e.target.value, 10))}
                  className="input-text tabular text-sm py-1 pl-2 pr-1 rounded-md"
                  aria-label="Number of warm-ups"
                >
                  <option value="auto">Auto</option>
                  {Array.from({ length: WARMUP_MAX - WARMUP_MIN + 1 }, (_, i) => WARMUP_MIN + i).map(n => (
                    <option key={n} value={String(n)}>{n}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {warmUps.map((v, i) => (
              <WarmUpPill key={i} value={v} onChange={n => changeWarmUp(i, n)} max={warmUpMaxSeconds ?? 600} />
            ))}
            <button onClick={addWarmUp} className="pill px-4 py-2 text-sm flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
              <Plus size={14} /> add
            </button>
          </div>
          <div className="text-xs mt-2" style={{ color: 'var(--ink-muted)' }}>
            Tap a time to edit. Between each warm-up is a {secondsLabel(settleSeconds)} settle with your pet.
          </div>
        </div>

        {!warmUpsOnly && <div className="mb-8">
          <div className="text-xs tracking-widest uppercase mb-3" style={{ color: 'var(--ink-muted)' }}>
            Notes <span className="lowercase tracking-normal" style={{ opacity: 0.6 }}>(optional)</span>
          </div>
          <textarea
            value={notes} onChange={e => setNotes(e.target.value)}
            rows={3} placeholder={`How's ${petName || 'your pet'} doing today?`}
            className="input-text w-full p-3 rounded-xl text-sm resize-none"
          />
        </div>}
      </div>
      <div className="px-6 pb-6 pt-4" style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}>
        <button
          disabled={(!warmUpsOnly && !goalValid) || warmUps.length === 0}
          onClick={() => onStart(warmUpsOnly
            ? { number: nextNumber, warmUps, rehearsalSeconds: 0, settleSeconds, notes, warmUpsOnly: true }
            : { number: nextNumber, warmUps, rehearsalSeconds: goalSeconds, settleSeconds, notes, interpretLastAsRegression: recalibrate, suggestionKind: suggestion.kind,
                recoveryChoice: recoveryChoice ?? undefined, recoveryPace })}
          className="btn-primary w-full py-4 rounded-full text-base"
        >
          {warmUpsOnly ? 'Begin warm-ups' : 'Begin session'}
        </button>
      </div>
    </div>
  );
}

/* =====================================================================
   SESSION (running timer)
   ===================================================================== */
function SessionView({ session, soundEnabled, toggleSound, volume = 100, onUpdate, onAbort, onComplete, askConfirm }) {
  const [now, setNow] = useState(Date.now());
  // Overlay that lists all phases of the current session. Conditional
  // render below the hooks so the timer/keepalive/wake-lock continue
  // running uninterrupted while the overview is open.
  const [showingOverview, setShowingOverview] = useState(false);
  useWakeLock(session.phaseState === 'running');

  // Shuffled tip rotation. The queue is built once per SessionView mount
  // (i.e. once per session) so the order varies session to session, and we
  // step through it linearly so a tip doesn't repeat until the library wraps.
  // If src/tips.csv is empty or unparseable, the queue is empty and the tip
  // slot is omitted entirely.
  const tipQueueRef = useRef(null);
  if (tipQueueRef.current === null) tipQueueRef.current = shuffledTips();
  const tipQueue = tipQueueRef.current;
  const currentTip = tipQueue.length > 0
    ? tipQueue[session.currentPhaseIndex % tipQueue.length]
    : null;
  // Keep JS alive while a phase is running so phase-end notifications can
  // still fire when the user has switched to another app on iOS. Gated on
  // soundEnabled (the master notifications toggle) so users who don't want
  // alerts don't pay the (small) battery cost.
  useAudioKeepalive(session.phaseState === 'running' && soundEnabled);

  const phase = session.phases[session.currentPhaseIndex];
  const isLast = session.currentPhaseIndex >= session.phases.length - 1;
  const nextPhase = !isLast ? session.phases[session.currentPhaseIndex + 1] : null;

  // Capture the rehearsal end time while running so the "Ends at HH:MM"
  // label keeps its value across the pause fade-out (phaseEndTime is
  // cleared when pausing).
  const isRehearsal = phase.type === 'rehearsal';
  const rehearsalEndsAtRef = useRef(null);
  if (isRehearsal && session.phaseState === 'running' && session.phaseEndTime) {
    rehearsalEndsAtRef.current = session.phaseEndTime;
  }

  // Track whether the document was hidden at any point during the current
  // running segment, so that when JS resumes after an iOS background-suspend
  // we can still fire a real system notification rather than just a (now
  // delayed) chime. Reset whenever a new running segment begins.
  const phaseWasHiddenRef = useRef(false);
  useEffect(() => {
    if (session.phaseState === 'running') {
      phaseWasHiddenRef.current =
        typeof document !== 'undefined' && document.visibilityState === 'hidden';
    }
  }, [session.phaseState, session.currentPhaseIndex, session.phaseEndTime]);
  useEffect(() => {
    const handler = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        phaseWasHiddenRef.current = true;
      }
    };
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, []);

  const alertPhaseEnd = (completedPhase, upcomingPhase) => {
    const phaseName = completedPhase?.type === 'warmup' ? 'Warm-up'
      : completedPhase?.type === 'rehearsal' ? 'Rehearsal'
      : completedPhase?.type === 'settle' ? 'Settle'
      : 'Phase';
    const body = upcomingPhase
      ? `Next: ${upcomingPhase.type === 'warmup' ? 'warm-up' : upcomingPhase.type}.`
      : 'Session complete.';
    firePhaseEndAlert({
      notificationsEnabled: soundEnabled,
      volume,
      title: `${phaseName} complete`,
      body,
      wasHidden: phaseWasHiddenRef.current,
    });
  };

  useEffect(() => {
    if (session.phaseState !== 'running') return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [session.phaseState]);

  useEffect(() => {
    if (session.phaseState !== 'running') return;
    if (now >= session.phaseEndTime) {
      alertPhaseEnd(phase, nextPhase);
      onUpdate({ ...session, phaseState: 'complete', phaseEndTime: null });
    }
  }, [now, session, soundEnabled, onUpdate]);

  let remaining;
  if (session.phaseState === 'waiting') remaining = phase.durationSeconds;
  // Cap at the phase duration so a stale `now` (e.g. on the first render
  // after Start, before the setInterval has ticked) can't briefly display a
  // value larger than the phase length.
  else if (session.phaseState === 'running') remaining = Math.min(phase.durationSeconds, Math.max(0, (session.phaseEndTime - now) / 1000));
  else if (session.phaseState === 'paused') remaining = session.pausedRemaining;
  else remaining = 0;

  const startTimer = () => {
    const dur = session.phaseState === 'paused' ? session.pausedRemaining : phase.durationSeconds;
    if (dur <= 0) {
      alertPhaseEnd(phase, nextPhase);
      onUpdate({ ...session, phaseState: 'complete', phaseEndTime: null, pausedRemaining: null });
      return;
    }
    // Sync `now` to the same instant we set phaseEndTime against, so the
    // first render after this update shows exactly `dur` (no flash of a
    // slightly-larger number from a stale `now`).
    const t = Date.now();
    setNow(t);
    onUpdate({ ...session, phaseState: 'running',
               phaseEndTime: t + dur * 1000, pausedRemaining: null });
  };

  const pauseTimer = () => {
    const rem = Math.max(0, (session.phaseEndTime - Date.now()) / 1000);
    onUpdate({ ...session, phaseState: 'paused', phaseEndTime: null, pausedRemaining: rem });
  };

  const nextPhaseAction = () => {
    if (isLast) { onComplete(); return; }
    onUpdate({ ...session, currentPhaseIndex: session.currentPhaseIndex + 1,
               phaseState: 'waiting', phaseEndTime: null, pausedRemaining: null });
  };

  const skipPhase = async () => {
    const ok = await askConfirm({
      title: 'Skip this phase?',
      message: phase.type === 'rehearsal'
        ? 'The rehearsal will be marked incomplete.'
        : `${phase.label} will be skipped and counted as incomplete.`,
      confirmLabel: 'Skip', destructive: true,
    });
    if (!ok) return;
    if (isLast) {
      onComplete(true);
    } else {
      onUpdate({ ...session, currentPhaseIndex: session.currentPhaseIndex + 1,
                 phaseState: 'waiting', phaseEndTime: null, pausedRemaining: null });
    }
  };

  const abort = async () => {
    const ok = await askConfirm({
      title: 'Abort session?', message: 'This session will not be saved to history.',
      confirmLabel: 'Abort', destructive: true,
    });
    if (ok) onAbort();
  };

  const cueAccent = phase.type === 'rehearsal' ? 'var(--clay)'
                  : phase.type === 'settle' ? 'var(--sage)'
                  : 'var(--ink)';

  if (showingOverview) {
    return (
      <SessionOverview
        session={session}
        remaining={remaining}
        nextPhase={nextPhase}
        isLast={isLast}
        onAdvance={() => {
          setShowingOverview(false);
          nextPhaseAction();
        }}
        onClose={() => setShowingOverview(false)}
      />
    );
  }

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title={session.warmUpsOnly ? 'WARM-UPS' : `SESSION ${session.number}`}
        left={<button onClick={abort} className="btn-ghost p-2" aria-label="Abort session"><X size={22} /></button>}
        right={
          <div className="flex items-center">
            {NOTIFICATIONS_FEATURE_ENABLED && (
              <button onClick={toggleSound} className="btn-ghost p-2" aria-label={soundEnabled ? 'Mute' : 'Unmute'}>
                {soundEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
              </button>
            )}
            <button
              onClick={() => setShowingOverview(true)}
              className="btn-ghost p-2"
              aria-label="Session overview"
            >
              <List size={22} />
            </button>
          </div>
        }
      />
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="text-xs tracking-widest uppercase mb-4" style={{ color: 'var(--ink-muted)' }}>
          {phase.label}
        </div>
        <div
          className="serif italic text-2xl mb-8"
          style={{ color: cueAccent, maxWidth: '280px', lineHeight: 1.3 }}
        >
          {session.phaseState === 'complete'
            ? (isLast
                ? (session.warmUpsOnly ? 'All warmed up, head out when ready' : 'Done, welcome back')
                : 'Time up, come on in')
            : phaseCue(phase)}
        </div>
        <div
          className="serif tabular mb-2"
          style={{
            fontSize: 'clamp(96px, 26vw, 176px)',
            fontWeight: 500, lineHeight: 0.95, letterSpacing: '-0.03em',
            color: session.phaseState === 'complete' ? 'var(--sage)' : 'var(--ink)',
          }}
        >
          {formatTime(remaining)}
        </div>
        {isRehearsal && (session.phaseState === 'running' || session.phaseState === 'paused') ? (
          <div
            className="text-xs tracking-widest uppercase mb-12 transition-opacity duration-500"
            style={{
              color: 'var(--ink-muted)',
              opacity: session.phaseState === 'running' ? 1 : 0,
            }}
          >
            {rehearsalEndsAtRef.current
              ? `Ends at ${new Date(rehearsalEndsAtRef.current).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
              : ' '}
          </div>
        ) : (
          <div className="text-xs tracking-widest uppercase mb-12" style={{ color: 'var(--ink-muted)' }}>
            {session.phaseState === 'running' ? 'Running' :
             session.phaseState === 'paused' ? 'Paused' :
             session.phaseState === 'complete' ? 'Complete' : 'Ready'}
          </div>
        )}
        <div className="w-full max-w-xs space-y-3">
          {session.phaseState === 'waiting' && (
            <button onClick={startTimer} className="btn-primary w-full py-4 rounded-full flex items-center justify-center gap-2">
              <Play size={18} fill="currentColor" /> Start {formatTime(phase.durationSeconds)} timer
            </button>
          )}
          {session.phaseState === 'running' && (
            <button onClick={pauseTimer} className="btn-secondary w-full py-4 rounded-full flex items-center justify-center gap-2">
              <Pause size={18} /> Pause
            </button>
          )}
          {session.phaseState === 'paused' && (
            <button onClick={startTimer} className="btn-primary w-full py-4 rounded-full flex items-center justify-center gap-2">
              <Play size={18} fill="currentColor" /> Resume
            </button>
          )}
          {session.phaseState === 'complete' && (
            <button onClick={nextPhaseAction} className="btn-primary w-full py-4 rounded-full flex items-center justify-center gap-2">
              {isLast ? <><Check size={18} /> {session.warmUpsOnly ? 'Finish warm-ups' : 'Finish session'}</>
                      : <>Next: {nextPhase.label} <ChevronRight size={18} /></>}
            </button>
          )}
          {session.phaseState !== 'complete' && (
            <button onClick={skipPhase} className="btn-ghost w-full py-3 text-sm flex items-center justify-center gap-1.5">
              <SkipForward size={14} /> Skip this phase
            </button>
          )}
        </div>
      </div>
      {currentTip && (
        <div
          key={session.currentPhaseIndex}
          className="fade-up px-8 pt-2 text-center"
          style={{ color: 'var(--ink-muted)', fontSize: '12px', lineHeight: 1.5, maxWidth: '420px', alignSelf: 'center' }}
        >
          <span className="serif italic">{currentTip.text}</span>
        </div>
      )}
      <div className="px-6 pb-8 pt-4 flex items-center justify-center gap-1.5 flex-wrap">
        {session.phases.map((p, i) => (
          <div
            key={i}
            className={`dot ${i === session.currentPhaseIndex ? 'dot-current' : ''} ${i < session.currentPhaseIndex ? 'dot-done' : ''}`}
            style={p.type === 'rehearsal' ? { width: i === session.currentPhaseIndex ? 28 : 14, height: 10, borderRadius: 5 } : undefined}
            title={`${p.label} · ${formatTime(p.durationSeconds)}`}
          />
        ))}
      </div>
    </div>
  );
}

/* =====================================================================
   SESSION OVERVIEW — full list of warm-ups / settles / rehearsal for the
   active session. Rendered as a replacement view inside SessionView, NOT
   as a separate route, so the timer / audio keepalive / wake lock at the
   top of SessionView keep running uninterrupted while it's open.
   ===================================================================== */
function SessionOverview({ session, remaining, nextPhase, isLast, onAdvance, onClose }) {
  const { phases, currentPhaseIndex, phaseState } = session;
  const phaseJustCompleted = phaseState === 'complete';

  const phaseIcon = (type) => {
    if (type === 'warmup') return DoorOpen;
    if (type === 'rehearsal') return Clock;
    return Heart; // settle
  };
  const phaseAccent = (type) => {
    if (type === 'warmup') return 'var(--clay)';
    if (type === 'rehearsal') return 'var(--clay-deep)';
    return 'var(--sage)'; // settle
  };

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title={`SESSION ${session.number}`}
        right={
          <button onClick={onClose} className="btn-ghost p-2" aria-label="Close overview">
            <X size={22} />
          </button>
        }
      />
      <div className="flex-1 min-h-0 px-5 pb-6 overflow-y-auto scrollbar-thin">
        <div className="text-xs tracking-widest uppercase mb-3 mt-1 px-1" style={{ color: 'var(--ink-muted)' }}>
          {phases.length} steps
        </div>
        <ol className="card list-none p-0 overflow-hidden">
          {phases.map((p, i) => {
            const Icon = phaseIcon(p.type);
            const accent = phaseAccent(p.type);
            const isDone = i < currentPhaseIndex || (i === currentPhaseIndex && phaseState === 'complete');
            const isActive = i === currentPhaseIndex && phaseState !== 'complete';
            const isJustCompleted = phaseJustCompleted && i === currentPhaseIndex;
            const isRehearsal = p.type === 'rehearsal';

            // Display duration: countdown for the active phase (running or
            // paused both reflect time-left from `remaining`), full phase
            // length otherwise.
            const displaySeconds =
              isActive && (phaseState === 'running' || phaseState === 'paused')
                ? remaining
                : p.durationSeconds;

            return (
              <li
                key={i}
                className={`flex items-center gap-3 transition-all ${isJustCompleted ? 'pulse-row-bg' : ''}`}
                style={{
                  padding: isRehearsal ? '18px 14px' : '11px 14px',
                  opacity: isDone && !isJustCompleted ? 0.45 : 1,
                  borderTop: i === 0 ? 'none' : '1px solid var(--line)',
                  borderLeft: isActive ? '3px solid var(--clay)' : '3px solid transparent',
                  background: isJustCompleted
                    ? undefined // handled by .pulse-row-bg
                    : isRehearsal ? 'color-mix(in srgb, var(--clay-deep) 5%, transparent)'
                    : isActive ? 'color-mix(in srgb, var(--clay) 6%, transparent)'
                    : undefined,
                }}
              >
                <div
                  className="flex items-center justify-center rounded-full shrink-0"
                  style={{
                    width: isRehearsal ? 36 : 26,
                    height: isRehearsal ? 36 : 26,
                    background: isDone && !isJustCompleted ? 'var(--bg-warm)' : `color-mix(in srgb, ${accent} 15%, transparent)`,
                    color: accent,
                  }}
                >
                  {isDone && !isJustCompleted ? (
                    <Check size={isRehearsal ? 18 : 12} />
                  ) : (
                    <Icon size={isRehearsal ? 20 : 14} />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div
                    className="leading-tight"
                    style={{
                      color: 'var(--ink)',
                      fontWeight: isActive || isJustCompleted || isRehearsal ? 500 : 400,
                      fontSize: isRehearsal ? 19 : 14,
                      fontStyle: isRehearsal ? 'italic' : 'normal',
                      fontFamily: isRehearsal ? 'var(--font-serif, serif)' : undefined,
                    }}
                  >
                    {p.label}
                  </div>
                  {isActive && (
                    <div className="text-xs uppercase tracking-widest mt-0.5" style={{ color: accent, fontWeight: 500 }}>
                      {phaseState === 'running' ? 'Running' :
                       phaseState === 'paused' ? 'Paused' : 'Ready'}
                    </div>
                  )}
                  {isJustCompleted && (
                    <div className="text-xs uppercase tracking-widest mt-0.5" style={{ color: 'var(--sage)', fontWeight: 500 }}>
                      Complete
                    </div>
                  )}
                </div>
                {isJustCompleted ? (
                  <button
                    onClick={onAdvance}
                    className="btn-primary text-xs flex items-center gap-1 shrink-0"
                    style={{ padding: '7px 12px', borderRadius: 999 }}
                  >
                    Next Step <ChevronRight size={12} />
                  </button>
                ) : (
                  <div
                    className={`serif tabular shrink-0 ${isActive && phaseState === 'running' ? 'pulse' : ''}`}
                    style={{
                      fontSize: isRehearsal ? 24 : 16,
                      fontWeight: isActive || isRehearsal ? 500 : 400,
                      color: isDone ? 'var(--ink-muted)' : isActive ? accent : isRehearsal ? 'var(--clay-deep)' : 'var(--ink)',
                    }}
                  >
                    {formatTime(displaySeconds)}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/* =====================================================================
   SUMMARY (rating required)
   ===================================================================== */
function Summary({ session, onSave, onDiscard }) {
  const [rating, setRating] = useState(null);
  const [notes, setNotes] = useState(session.notes || '');
  const completedWarmUps = session.completedPhases.filter(p => p.type === 'warmup' && p.completed).length;
  const rehearsalDone = session.completedPhases.find(p => p.type === 'rehearsal')?.completed ?? false;

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar title="SESSION COMPLETE" />
      <div className="flex-1 px-6 pb-6 flex flex-col">
        <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mt-4 mb-4" style={{ background: 'var(--sage)', color: 'var(--surface)' }}>
          <Check size={26} strokeWidth={2.5} />
        </div>
        <div className="serif text-4xl text-center mb-1" style={{ fontWeight: 500 }}>Session {session.number}</div>
        <div className="serif italic text-center text-base mb-6" style={{ color: 'var(--ink-soft)' }}>Nice work.</div>

        <div className="card p-4 mb-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs tracking-widest uppercase mb-1" style={{ color: 'var(--ink-muted)' }}>Warm-ups</div>
              <div className="serif tabular text-2xl">{completedWarmUps}<span style={{ color: 'var(--ink-muted)', fontSize: '0.6em' }}> / {session.warmUps.length}</span></div>
            </div>
            <div>
              <div className="text-xs tracking-widest uppercase mb-1" style={{ color: 'var(--ink-muted)' }}>Rehearsal</div>
              <div className="serif tabular text-2xl" style={{ color: rehearsalDone ? 'var(--ink)' : 'var(--ink-muted)' }}>
                {formatTime(session.rehearsalSeconds)}
              </div>
            </div>
          </div>
          {!rehearsalDone && <div className="text-xs mt-3" style={{ color: 'var(--amber)' }}>Rehearsal was not completed.</div>}
        </div>

        <div className="mb-6">
          <div className="text-xs tracking-widest uppercase mb-3" style={{ color: 'var(--ink-muted)' }}>
            How did it go? <span className="lowercase tracking-normal" style={{ color: 'var(--clay)' }}>*</span>
          </div>
          <RatingSelector value={rating} onChange={setRating} />
        </div>

        <div className="mb-6">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>Notes</div>
          <textarea
            value={notes} onChange={e => setNotes(e.target.value)}
            rows={3} placeholder="Anything to remember?"
            className="input-text w-full p-3 rounded-xl text-sm resize-none"
          />
        </div>

        <div className="flex-1" />
        <button
          onClick={() => onSave({ rating, notes })}
          disabled={!rating}
          className="btn-primary w-full py-4 rounded-full mb-2"
        >
          {rating ? 'Save to history' : 'Pick a rating to save'}
        </button>
        <button onClick={onDiscard} className="btn-ghost py-3 text-sm">Discard this session</button>
      </div>
    </div>
  );
}

/* =====================================================================
   EDIT SESSION
   ===================================================================== */
function EditSession({ session, isNew = false, onBack, onSave, onDelete, askConfirm }) {
  const [date, setDate] = useState(session.date || '');
  // Kept in raw seconds so an untouched duration round-trips exactly;
  // the wheels only quantize (to the quarter-minute grid) the field the
  // user actually changes.
  const [durSeconds, setDurSeconds] = useState(session.rehearsalSeconds);
  const [warmUps, setWarmUps] = useState([...session.warmUps]);
  const [notes, setNotes] = useState(session.notes || '');
  const [rating, setRating] = useState(session.rating ?? null);

  const valid = durSeconds > 0;

  const changeWarmUp = (idx, v) => setWarmUps(w => w.map((x, i) => (i === idx ? v : x)));
  const removeWarmUp = (idx) => setWarmUps(w => w.filter((_, i) => i !== idx));
  const addWarmUp = () => setWarmUps(w => [...w, 0]);

  const handleSave = () => {
    if (!valid) return;
    onSave({
      number: session.number, date: date || null,
      rehearsalSeconds: durSeconds, warmUps, notes, rating,
      // Carry the markers through so editing a session doesn't silently
      // strip its regression/recovery interpretation.
      ...(session.interpretedAs ? { interpretedAs: session.interpretedAs } : {}),
      ...(session.recoveryPace ? { recoveryPace: session.recoveryPace } : {}),
    });
  };

  const handleDelete = async () => {
    const ok = await askConfirm({
      title: `Delete session ${session.number}?`,
      message: 'This will permanently remove it from your history.',
      confirmLabel: 'Delete', destructive: true,
    });
    if (ok) onDelete();
  };

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title={`${isNew ? 'ADD' : 'EDIT'} SESSION ${session.number}`}
        left={<button onClick={onBack} className="btn-ghost p-2"><ChevronLeft size={22} /></button>}
      />
      <div className="flex-1 min-h-0 px-6 pb-24 overflow-y-auto">
        <div className="mb-6">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>Session number</div>
          <div
            className="serif tabular text-3xl py-2 px-4 rounded-xl"
            style={{ fontWeight: 500, color: 'var(--ink-muted)', background: 'var(--bg-warm)', border: '1px solid var(--line)' }}
            aria-label={`Session number ${session.number}`}
          >
            {session.number}
          </div>
        </div>

        <div className="mb-6">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>Date</div>
          <input
            type="date" value={date}
            onChange={e => setDate(e.target.value)}
            className="input-text py-3 px-4 rounded-xl w-full text-base"
          />
          {!date && <div className="text-xs mt-2" style={{ color: 'var(--ink-muted)' }}>No date set</div>}
        </div>

        <div className="mb-6">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>Rehearsal duration</div>
          <DurationWheels seconds={durSeconds} onChange={setDurSeconds} size="md" />
        </div>

        <div className="mb-6">
          <div className="text-xs tracking-widest uppercase mb-3" style={{ color: 'var(--ink-muted)' }}>
            Warm-ups ({warmUps.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {warmUps.map((v, i) => (
              <WarmUpPill key={i} value={v} onChange={n => changeWarmUp(i, n)} onRemove={() => removeWarmUp(i)} />
            ))}
            <button onClick={addWarmUp} className="pill px-4 py-2 text-sm flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
              <Plus size={14} /> add
            </button>
          </div>
        </div>

        <div className="mb-6">
          <div className="text-xs tracking-widest uppercase mb-3" style={{ color: 'var(--ink-muted)' }}>Rating</div>
          <RatingSelector value={rating} onChange={setRating} allowNone={true} />
        </div>

        <div className="mb-6">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>Notes</div>
          <textarea
            value={notes} onChange={e => setNotes(e.target.value)}
            rows={3}
            className="input-text w-full p-3 rounded-xl text-sm resize-none"
          />
        </div>

        {!isNew && (
          <button
            onClick={handleDelete}
            className="btn-destructive w-full py-3 rounded-full text-sm flex items-center justify-center gap-2 mt-8"
          >
            <Trash2 size={16} /> Delete this session
          </button>
        )}
      </div>

      <div className="px-6 pb-6 pt-4" style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}>
        <button disabled={!valid} onClick={handleSave} className="btn-primary w-full py-4 rounded-full text-base">
          {isNew ? 'Add session' : 'Save changes'}
        </button>
      </div>
    </div>
  );
}

/* =====================================================================
   GOAL CARD
   ===================================================================== */
function GoalCard({ goalSeconds, onChange, askConfirm, label = 'Rehearsal goal', icon: Icon = Target }) {
  const [editing, setEditing] = useState(false);
  const [draftSeconds, setDraftSeconds] = useState(goalSeconds);

  const startEdit = () => {
    setDraftSeconds(goalSeconds);
    setEditing(true);
  };
  const save = async () => {
    if (draftSeconds <= 0) {
      await askConfirm({
        title: 'Invalid goal',
        message: 'Enter a positive duration.',
        confirmLabel: 'OK', cancelLabel: ' ',
      });
      return;
    }
    onChange(draftSeconds);
    setEditing(false);
  };
  const cancel = () => { setEditing(false); };

  return (
    <div className="card p-4 mb-3 flex items-center gap-3">
      <Icon size={20} style={{ color: 'var(--clay)' }} />
      <div className="flex-1 min-w-0">
        <div className="text-xs tracking-widest uppercase mb-1" style={{ color: 'var(--ink-muted)' }}>
          {label}
        </div>
        {editing ? (
          <DurationWheels seconds={draftSeconds} onChange={setDraftSeconds} size="sm" />
        ) : (
          <div className="serif tabular text-2xl" style={{ fontWeight: 500 }}>
            {formatTimeLong(goalSeconds)}
          </div>
        )}
      </div>
      {editing ? (
        <div className="flex items-center gap-2">
          <button
            onClick={cancel}
            className="btn-ghost rounded-full flex items-center justify-center"
            style={{ width: 40, height: 40, border: '1px solid var(--line)' }}
            aria-label="Cancel"
          >
            <X size={22} />
          </button>
          <button
            onClick={save}
            className="rounded-full flex items-center justify-center"
            style={{ width: 40, height: 40, background: 'var(--clay)', color: 'var(--surface)' }}
            aria-label="Save goal"
          >
            <Check size={22} />
          </button>
        </div>
      ) : (
        <button onClick={startEdit} className="btn-ghost p-2"><Pencil size={16} /></button>
      )}
    </div>
  );
}

/* =====================================================================
   PEAK + GOAL CARD — History header. Shows the pet's current best and
   the (editable) goal as the two ends of one progress bar, so the
   relationship between them is the visualization itself.
   ===================================================================== */
function PeakGoalCard({ history, goalSeconds, onChange, askConfirm, petName = '' }) {
  const [editing, setEditing] = useState(false);
  const [draftSeconds, setDraftSeconds] = useState(goalSeconds);
  const peak = peakAcceptableSeconds(history);
  const percent = goalSeconds > 0 ? Math.min(100, Math.round((peak / goalSeconds) * 100)) : 0;
  const reached = peak >= goalSeconds && goalSeconds > 0;

  const startEdit = () => {
    setDraftSeconds(goalSeconds);
    setEditing(true);
  };
  const save = async () => {
    if (draftSeconds <= 0) {
      await askConfirm({
        title: 'Invalid goal',
        message: 'Enter a positive duration.',
        confirmLabel: 'OK', cancelLabel: ' ',
      });
      return;
    }
    onChange(draftSeconds);
    setEditing(false);
  };

  return (
    <div className="card p-4 mb-3">
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="text-xs tracking-widest uppercase mb-1 flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
            <TrendingUp size={12} style={{ color: 'var(--clay)' }} /> Current best
          </div>
          <div className="serif tabular text-2xl" style={{ fontWeight: 500, color: 'var(--clay)' }}>
            {peak > 0 ? formatTimeLong(peak) : '—'}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs tracking-widest uppercase mb-1 flex items-center gap-1.5 justify-end" style={{ color: 'var(--ink-muted)' }}>
            <Target size={12} /> Goal
          </div>
          {!editing && (
            <button onClick={startEdit} className="flex items-baseline gap-1.5 group" aria-label="Edit goal">
              <span className="serif tabular text-2xl" style={{ fontWeight: 500 }}>{formatTimeLong(goalSeconds)}</span>
              <Pencil size={13} style={{ color: 'var(--ink-muted)' }} />
            </button>
          )}
        </div>
      </div>
      {editing ? (
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <DurationWheels seconds={draftSeconds} onChange={setDraftSeconds} size="sm" />
          <div className="flex items-center gap-2">
            <button
              onClick={() => setEditing(false)}
              className="btn-ghost rounded-full flex items-center justify-center"
              style={{ width: 38, height: 38, border: '1px solid var(--line)' }}
              aria-label="Cancel"
            >
              <X size={20} />
            </button>
            <button
              onClick={save}
              className="rounded-full flex items-center justify-center"
              style={{ width: 38, height: 38, background: 'var(--clay)', color: 'var(--surface)' }}
              aria-label="Save goal"
            >
              <Check size={20} />
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${percent}%`, background: reached ? 'var(--sage)' : 'var(--clay)' }} />
          </div>
          <div className="text-xs mt-1.5" style={{ color: 'var(--ink-soft)' }}>
            {reached
              ? 'Best has reached the goal. Set a higher one if you like.'
              : peak > 0
                ? `${petName || 'Your pet'}'s best is ${percent}% of the way to the goal.`
                : 'Rate a session Great or Good to set a best.'}
          </div>
        </>
      )}
    </div>
  );
}

/* =====================================================================
   HISTORY
   ===================================================================== */
const CHART_RANGES = [
  { id: 'all',    label: 'All time', take: Infinity, projectN: 0 },
  { id: '30',     label: 'Last 30',  take: 30,       projectN: 0 },
  { id: '7',      label: 'Last 7',   take: 7,        projectN: 0 },
  { id: 'next10', label: 'Next 10',  take: 3,        projectN: 10 },
];

const KIND_LABEL = {
  'step-up':           'step up',
  'step-back':         'step back',
  'shake-up':          'shake-up',
  'repeat':            'repeat',
  'verify-peak':       'verify best',
  'fresh':             'start',
  'inactivity':        'welcome back',
  'recovery':          'recovery',
};

/**
 * Shared chart showing historical rehearsal durations and (optionally) a
 * dashed projection of upcoming sessions from simulateProjection().
 *
 * Props:
 *   history:       Array of session records.
 *   goalSeconds:   Number — goal reference line.
 *   projection:    Array of { number, seconds, kind } projected points (or []).
 *   compact:       If true, hides range selector + legend and uses smaller
 *                  padding. Home uses this.
 *   height:        Chart height in px.
 *   historyTake:   When compact, how many trailing history points to show.
 *   showTitle:     Whether to render the "Rehearsal progression" label.
 */
// Animation speed presets for the compact home chart. Per-point delay is
// duration/N, so total play time stays constant regardless of how many
// history+projection points are in the dataset.
const CHART_ANIM_DURATIONS = { off: 0, slow: 2400, medium: 1200, fast: 500 };

function ProgressionChart({
  history,
  goalSeconds,
  projection: projectionProp = [],
  compact = false,
  height = 200,
  historyTake = 3,
  showTitle = true,
  growthIntensity = 'typical',
  animationSpeed = 'off',
}) {
  const [chartRange, setChartRange] = useState('all');
  const animDuration = CHART_ANIM_DURATIONS[animationSpeed] ?? 0;
  const animationEnabled = animDuration > 0;

  const ascending = [...history].sort((a, b) => a.number - b.number);
  let sliced;
  let projection;
  if (compact) {
    sliced = ascending.slice(-historyTake);
    projection = projectionProp;
  } else {
    const range = CHART_RANGES.find(r => r.id === chartRange);
    const take = range?.take ?? Infinity;
    sliced = take === Infinity ? ascending : ascending.slice(-take);
    // For ranges that opt in to a forward projection (e.g. "Next 10"),
    // simulate the next N sessions inline using the same growth model the
    // Home tile uses. simulateProjection caps at the goal so projection
    // never overshoots.
    projection = range?.projectN
      ? simulateProjection(history, goalSeconds, range.projectN, { growthIntensity })
      : [];
  }

  const historyRows = sliced.map(s => ({
    session: s.number,
    minutes: Math.round((s.rehearsalSeconds / 60) * 10) / 10,
    rating: s.rating ?? null,
    projMinutes: null,
    kind: null,
  }));

  const projectionRows = projection.map(p => ({
    session: p.number,
    minutes: null,
    rating: null,
    projMinutes: Math.round((p.seconds / 60) * 10) / 10,
    kind: p.kind,
  }));

  // Bridge: duplicate last history point's value into projMinutes so the
  // dashed line visually connects from the real last session to the first
  // projected one. We flag it so the tooltip hides the duplicate entry.
  const chartData = [...historyRows, ...projectionRows];
  if (historyRows.length && projectionRows.length) {
    const bridgeIdx = historyRows.length - 1;
    chartData[bridgeIdx] = {
      ...chartData[bridgeIdx],
      projMinutes: chartData[bridgeIdx].minutes,
      _bridge: true,
    };
  }


  const goalMinutes = goalSeconds / 60;
  const allMinutes = [
    ...historyRows.map(d => d.minutes),
    ...projectionRows.map(d => d.projMinutes),
  ];
  const dataMax = allMinutes.length ? Math.max(...allMinutes) : 0;
  const yMax = Math.max(goalMinutes, dataMax) * 1.1 + 1;

  // ---------- ANIMATION ----------
  // revealedCount = how many points are "fully shown" (faded in + at final
  // position). Effect below steps it from 0 → N over animDuration so each
  // dot's CSS transition fires when its index becomes < revealedCount.
  // animKey forces the underlying Recharts <Line> components to remount,
  // which restarts their built-in stroke-draw animation in sync.
  const totalPoints = chartData.length;
  const perPointDelay = animationEnabled && totalPoints > 0
    ? animDuration / totalPoints
    : 0;
  const [revealedCount, setRevealedCount] = useState(animationEnabled ? 0 : Infinity);
  const [animKey, setAnimKey] = useState(0);
  // Restart whenever speed changes. useLayoutEffect for the reset so the
  // dots commit to opacity:0 BEFORE the browser paints — otherwise the
  // first paint after a speed change shows them at opacity:1 (the previous
  // animation's end state), and the CSS transition would then run
  // *backwards* from visible to hidden before the actual reveal sequence.
  useLayoutEffect(() => { setAnimKey(k => k + 1); }, [animationSpeed]);
  useLayoutEffect(() => {
    if (!animationEnabled || totalPoints === 0) {
      setRevealedCount(Infinity);
      return;
    }
    setRevealedCount(0);
  }, [animKey, totalPoints, animationEnabled]);
  // Schedule the per-point timeouts in a regular effect so they don't block
  // paint. The pre-paint useLayoutEffect above has already committed
  // revealedCount=0, so the user sees an empty chart first, then the
  // staggered fade-ins happen here.
  useEffect(() => {
    if (!animationEnabled || totalPoints === 0) return;
    const timeouts = [];
    for (let i = 1; i <= totalPoints; i++) {
      timeouts.push(setTimeout(() => setRevealedCount(i), perPointDelay * i));
    }
    return () => timeouts.forEach(clearTimeout);
  }, [animKey, totalPoints, animDuration, animationEnabled]);

  // Per-dot transition duration. Slightly longer than the per-point step so
  // each dot's fade overlaps a touch with the next reveal — feels smoother
  // than crisp 100% non-overlapping fades.
  const dotTransitionMs = animationEnabled ? Math.max(120, perPointDelay * 1.4) : 0;
  // Helper: returns the inline style props for a dot's wrapping <g> based
  // on whether it's been revealed yet.
  const dotAnimStyle = (index) => {
    if (!animationEnabled) return undefined;
    const revealed = index < revealedCount;
    return {
      opacity: revealed ? 1 : 0,
      transform: revealed ? 'translate(0px, 0px)' : 'translate(0px, 8px)',
      transition: `opacity ${dotTransitionMs}ms ease-out, transform ${dotTransitionMs}ms ease-out`,
    };
  };


  const renderHistoryDot = (props) => {
    const { cx, cy, payload, index } = props;
    if (payload?.minutes == null) return <g key={index} />;
    const color = ratingColor(payload.rating) || 'var(--clay)';
    return (
      <g key={index} style={dotAnimStyle(index)}>
        <circle cx={cx} cy={cy} r={compact ? 3 : 3.5} fill={color} stroke="none" />
      </g>
    );
  };

  const renderProjDot = (props) => {
    const { cx, cy, payload, index } = props;
    if (payload?.projMinutes == null) return <g key={index} />;
    // Skip the bridge so we don't paint a hollow circle on top of the
    // history's rating-colored dot.
    if (payload._bridge) return <g key={index} />;
    return (
      <g key={index} style={dotAnimStyle(index)}>
        <circle
          cx={cx}
          cy={cy}
          r={compact ? 3 : 3.5}
          fill="var(--surface)"
          stroke="var(--clay)"
          strokeOpacity={0.6}
          strokeWidth={1.5}
        />
      </g>
    );
  };

  const tooltipContent = ({ active, payload, label }) => {
    if (!active || !payload || !payload.length) return null;
    const entries = payload.filter(p => p.value != null);
    if (!entries.length) return null;

    // Bridge: prefer the history entry over the duplicate projection entry.
    const bridge = entries[0]?.payload?._bridge;
    const filtered = bridge ? entries.filter(e => e.dataKey === 'minutes') : entries;
    const e = filtered[0] ?? entries[0];
    const p = e.payload;
    const isProj = e.dataKey === 'projMinutes';

    let detail;
    if (isProj) {
      const kindLabel = KIND_LABEL[p.kind];
      detail = kindLabel
        ? `${e.value} min · projected (${kindLabel})`
        : `${e.value} min · projected`;
    } else {
      const r = p.rating;
      const rLabel = r ? ` · ${ratingMeta(r)?.label}` : '';
      detail = `${e.value} min${rLabel}`;
    }

    return (
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 8,
          padding: '6px 10px',
          fontSize: 12,
          fontFamily: 'IBM Plex Sans',
        }}
      >
        <div style={{ color: 'var(--ink-muted)', fontSize: 11, marginBottom: 2 }}>
          Session #{label}
        </div>
        <div style={{ color: isProj ? 'var(--ink-muted)' : 'var(--ink)' }}>{detail}</div>
      </div>
    );
  };

  const lastHistorySession = historyRows.length
    ? historyRows[historyRows.length - 1].session
    : null;

  return (
    <div className={compact ? '' : 'card p-4 mb-5'}>
      {!compact && showTitle && (
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
            Rehearsal progression
          </div>
        </div>
      )}
      {!compact && (
        <div className="flex items-center gap-1 mb-3 p-1 rounded-full" style={{ background: 'var(--bg-warm)' }}>
          {CHART_RANGES.map(t => {
            const active = chartRange === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setChartRange(t.id)}
                className="flex-1 px-1.5 py-1.5 rounded-full transition-all whitespace-nowrap"
                style={{
                  // Fluid font size so all four tabs fit on narrow phones.
                  // Clamps to 10px at the smallest, 12px (text-xs) at normal widths.
                  fontSize: 'clamp(10px, 2.7vw, 12px)',
                  background: active ? 'var(--surface)' : 'transparent',
                  color: active ? 'var(--ink)' : 'var(--ink-muted)',
                  fontWeight: active ? 500 : 400,
                  border: active ? '1px solid var(--line)' : '1px solid transparent',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      )}
      <div
        style={{
          width: '100%',
          height,
          // Allow vertical page scroll to pass through the chart, but let
          // Recharts capture horizontal touch movement for scrubbing.
          touchAction: 'pan-y',
        }}
      >
        <ResponsiveContainer>
          <LineChart
            data={chartData}
            margin={compact ? { top: 10, right: 10, left: 10, bottom: 4 } : { top: 8, right: 12, left: -24, bottom: 0 }}
          >
            {!compact && <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" vertical={false} />}
            <XAxis
              dataKey="session"
              hide={compact}
              tick={{ fontSize: 10, fill: 'var(--ink-muted)' }}
              axisLine={{ stroke: 'var(--line)' }}
              tickLine={false}
              tickFormatter={(n) => `#${n}`}
              minTickGap={chartRange === '7' ? 0 : 16}
              interval="preserveStartEnd"
              padding={{ left: 8, right: 8 }}
            />
            <YAxis
              hide={compact}
              width={compact ? 0 : undefined}
              tick={{ fontSize: 10, fill: 'var(--ink-muted)' }}
              axisLine={false}
              tickLine={false}
              unit="m"
              domain={[0, yMax]}
            />
            {/* Custom cursor: clay-tinted vertical line so the scrub position
                reads clearly on either light or dark surface. Recharts'
                default is a generic gray that gets lost against the grid. */}
            <Tooltip
              content={tooltipContent}
              cursor={{ stroke: 'var(--clay)', strokeOpacity: 0.45, strokeWidth: 1, strokeDasharray: '3 3' }}
            />
            <ReferenceLine
              y={goalMinutes}
              stroke="var(--sage)"
              strokeOpacity={compact ? 0.45 : 1}
              strokeDasharray="4 4"
              strokeWidth={compact ? 1 : 1.5}
              label={
                compact
                  ? undefined
                  : {
                      value: `Goal ${formatTimeLong(goalSeconds)}`,
                      position: 'insideTopRight',
                      fill: 'var(--sage)',
                      fontSize: 10,
                      fontFamily: 'IBM Plex Sans',
                    }
              }
            />
            {projectionRows.length > 0 && lastHistorySession != null && (
              <ReferenceLine
                x={lastHistorySession}
                stroke="var(--line)"
                strokeOpacity={compact ? 0.55 : 1}
                strokeWidth={1}
                strokeDasharray="2 3"
              />
            )}
            {/* Projection first so history dots layer on top at the
                bridge index. The trend line is rendered statically (no
                draw animation); only the dots animate, via the custom
                renderers. */}
            <Line
              type="monotone"
              dataKey="projMinutes"
              stroke="var(--clay)"
              strokeOpacity={0.5}
              strokeWidth={1.5}
              strokeDasharray="4 4"
              dot={renderProjDot}
              activeDot={{ r: compact ? 7 : 7, fill: 'var(--surface)', stroke: 'var(--clay)', strokeWidth: 1.75 }}
              isAnimationActive={false}
              connectNulls={false}
            />
            <Line
              type="monotone"
              dataKey="minutes"
              stroke="var(--clay)"
              strokeWidth={1.5}
              dot={renderHistoryDot}
              activeDot={{ r: compact ? 7 : 7, strokeWidth: 1.5 }}
              isAnimationActive={false}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {!compact && (
        <div className="flex flex-wrap gap-3 mt-3 text-xs" style={{ color: 'var(--ink-muted)' }}>
          {RATINGS.map(r => (
            <div key={r.num} className="flex items-center gap-1.5">
              <div style={{ width: 8, height: 8, borderRadius: 999, background: r.color }} />
              <span>{r.num} {r.label}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <div style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--clay)' }} />
            <span>Unrated</span>
          </div>
          {projectionRows.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span style={{ width: 12, height: 0, borderTop: '1.5px dashed #B8563A', opacity: 0.6 }} />
              <span>Projected</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HistoryView({ history, goalSeconds, growthIntensity = 'typical',
                       onChangeGoal, askConfirm, petName = '',
                       onBack, onEdit, onAdd, onExport, onImport }) {
  const fileInputRef = useRef(null);
  const sorted = [...history].sort((a, b) => b.number - a.number);

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title="PERFORMANCE"
        left={<button onClick={onBack} className="btn-ghost p-2"><ChevronLeft size={22} /></button>}
      />
      <div className="flex-1 min-h-0 px-5 pb-6 overflow-y-auto scrollbar-thin">

        <PeakGoalCard history={history} goalSeconds={goalSeconds} onChange={onChangeGoal} askConfirm={askConfirm} petName={petName} />

        {history.length > 0 && (
          <ProgressionChart
            history={history}
            goalSeconds={goalSeconds}
            growthIntensity={growthIntensity}
          />
        )}

        <div className="flex items-center justify-between mb-2 px-1">
          <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
            {history.length} sessions
          </div>
          <button
            onClick={onAdd}
            className="btn-ghost text-xs flex items-center gap-1 py-1 px-2 rounded-full"
            style={{ color: 'var(--clay)' }}
            aria-label="Add session"
          >
            <Plus size={14} /> Add session
          </button>
        </div>
        <div className="space-y-2">
          {sorted.map((s, idx) => {
            const originalIdx = history.findIndex(h => h === s);
            const rc = ratingColor(s.rating);
            return (
              <button
                key={`${s.number}-${idx}`}
                type="button"
                onClick={() => onEdit(s, originalIdx)}
                aria-label={`Edit session ${s.number}`}
                className="card p-4 flex items-center w-full text-left hover:border-[color:var(--ink-muted)] transition-colors"
                style={{ borderLeft: rc ? `4px solid ${rc}` : undefined }}
              >
                <div className="serif tabular text-3xl w-14" style={{ fontWeight: 500 }}>{s.number}</div>
                <div className="flex-1 min-w-0 px-2">
                  <div className="text-sm mb-0.5 flex items-center gap-2">
                    {formatDate(s.date)}
                    {s.rating && (
                      <span
                        className="text-xs px-1.5 py-0.5 rounded-full"
                        style={{ background: `color-mix(in srgb, ${rc} 13%, transparent)`, color: rc, fontWeight: 500 }}
                      >
                        {ratingMeta(s.rating).label}
                      </span>
                    )}
                  </div>
                  <div className="text-xs truncate" style={{ color: 'var(--ink-muted)' }}>
                    {s.warmUps.length} warm-ups · {s.warmUps.map(w => `${w}s`).join(', ')}
                  </div>
                  {s.notes && (
                    <div className="text-xs italic mt-1 truncate" style={{ color: 'var(--ink-soft)' }}>
                      "{s.notes}"
                    </div>
                  )}
                </div>
                <div className="serif tabular text-xl pr-2" style={{ color: 'var(--clay)' }}>
                  {formatTime(s.rehearsalSeconds)}
                </div>
                <span className="btn-ghost p-2" aria-hidden="true">
                  <Pencil size={16} />
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex gap-2">
          <button onClick={onExport} className="btn-secondary flex-1 py-3 rounded-full text-sm flex items-center justify-center gap-2">
            <Download size={16} /> Export JSON
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="btn-secondary flex-1 py-3 rounded-full text-sm flex items-center justify-center gap-2">
            <Upload size={16} /> Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file" accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={e => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }}
          />
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
   SETTINGS
   ===================================================================== */
const GROWTH_OPTIONS = [
  {
    id: 'slow',
    emoji: '🐢',
    label: 'Slow',
    sub: 'Smaller steps, easier wins',
    desc: "Each step up adds about half as much time as typical. Good if your pet is still new to practice, or you want to feel extra-confident before each increase.",
  },
  {
    id: 'typical',
    emoji: '🚶',
    label: 'Typical',
    sub: 'Balanced pace',
    desc: "The default progression. Increments scale with your current duration: 30 s at short sessions, a few minutes once you're past 20 min.",
  },
  {
    id: 'fast',
    emoji: '🚀',
    label: 'Fast',
    sub: 'Bigger jumps between sessions',
    desc: "About 1.5× the typical increment. Use if your pet is consistently rating Great and progress feels slower than it should.",
  },
];

const THEME_OPTIONS = [
  { id: 'system', label: 'System', Icon: Monitor },
  { id: 'light',  label: 'Light',  Icon: Sun },
  { id: 'dark',   label: 'Dark',   Icon: Moon },
];

function SettingsView({
  volume, notificationsEnabled, growthIntensity, themeMode, notifPermission,
  petName, onPetNameChange,
  warmUpMaxSeconds, warmUpCountPref, settleSeconds,
  onWarmUpMaxChange, onWarmUpCountPrefChange, onSettleChange,
  onVolumeChange, onNotificationsChange, onGrowthIntensityChange, onThemeModeChange,
  onPreviewSound, onTestNotification, onOpenTestProfiles, onBack,
}) {
  const disabled = !notificationsEnabled;

  // Permission hint only matters when notifications are on
  let permNote = null;
  if (notificationsEnabled) {
    if (notifPermission === 'denied') {
      permNote = "System notifications are blocked. To get alerts when the app isn't open, enable notifications for this site in your browser or iOS settings.";
    } else if (notifPermission === 'default') {
      permNote = "Grant notification permission to get system alerts when the app isn't in the foreground.";
    } else if (notifPermission === 'unsupported') {
      permNote = "This browser can't show system notifications. Chimes will still play when the app is open. (On iPhone, install this app to your home screen and open it there for system alerts.)";
    }
  }

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title="SETTINGS"
        left={<button onClick={onBack} className="btn-ghost p-2" aria-label="Back"><ChevronLeft size={22} /></button>}
      />
      <div className="flex-1 min-h-0 px-5 pb-6 overflow-y-auto scrollbar-thin">

        {/* Pet name. Personalizes copy across the app; when empty the
            copy falls back to neutral phrasing ("your pet"). */}
        <div className="card p-4 mb-4">
          <div className="flex items-center gap-2 mb-3">
            <Heart size={16} style={{ color: 'var(--ink-muted)' }} />
            <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
              Your pet
            </div>
          </div>
          <div className="text-sm mb-2" style={{ color: 'var(--ink)' }}>Name</div>
          <input
            type="text"
            value={petName}
            onChange={e => onPetNameChange(e.target.value)}
            placeholder="e.g. Biscuit"
            maxLength={30}
            aria-label="Pet name"
            className="input-text w-full py-2.5 px-3 rounded-xl text-sm"
          />
          <div className="text-xs mt-2" style={{ color: 'var(--ink-muted)' }}>
            Used to personalize the app. Leave blank and the app says "your pet" instead.
          </div>
        </div>

        {/* Warm-up preferences. Same state as the panel on the session
            start screen; both write through to the persisted settings. */}
        <div className="card p-4 mb-4">
          <div className="flex items-center gap-2 mb-1">
            <SlidersHorizontal size={16} style={{ color: 'var(--ink-muted)' }} />
            <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
              Warm-ups
            </div>
          </div>
          <div className="text-xs mb-2" style={{ color: 'var(--ink-muted)' }}>
            Defaults for every session. Also editable from the session start screen.
          </div>
          <div className="flex items-center justify-between py-2.5" style={{ borderBottom: '1px solid var(--line)' }}>
            <span className="text-sm" style={{ color: 'var(--ink)' }}>Max warm-up time</span>
            <SecondsWheel
              value={warmUpMaxSeconds} onChange={onWarmUpMaxChange}
              min={30} max={WARMUP_MAX_TIME_CAP} step={30} allowAuto
              className="input-text tabular text-sm py-1 pl-2 pr-1 rounded-md"
              ariaLabel="Max warm-up time"
            />
          </div>
          <div className="flex items-center justify-between py-2.5" style={{ borderBottom: '1px solid var(--line)' }}>
            <span className="text-sm" style={{ color: 'var(--ink)' }}>Settle between warm-ups</span>
            <SecondsWheel
              value={settleSeconds} onChange={onSettleChange}
              min={SETTLE_MIN} max={SETTLE_MAX} step={30}
              className="input-text tabular text-sm py-1 pl-2 pr-1 rounded-md"
              ariaLabel="Settle time between warm-ups"
            />
          </div>
          <div className="flex items-center justify-between pt-2.5">
            <span className="text-sm" style={{ color: 'var(--ink)' }}>Number of warm-ups</span>
            <select
              value={warmUpCountPref == null ? 'auto' : String(warmUpCountPref)}
              onChange={e => onWarmUpCountPrefChange(e.target.value === 'auto' ? null : parseInt(e.target.value, 10))}
              className="input-text tabular text-sm py-1 pl-2 pr-1 rounded-md"
              aria-label="Number of warm-ups"
            >
              <option value="auto">Auto</option>
              {Array.from({ length: WARMUP_MAX - WARMUP_MIN + 1 }, (_, i) => WARMUP_MIN + i).map(n => (
                <option key={n} value={String(n)}>{n}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Notifications + Audio (merged). Gated on the feature flag — the
            entire card is hidden until the notification experience is
            polished enough to ship to users. */}
        {NOTIFICATIONS_FEATURE_ENABLED && (
        <div className="card p-4 mb-4">
          <div className="flex items-center gap-2 mb-3">
            {notificationsEnabled ? <Bell size={16} style={{ color: 'var(--ink-muted)' }} /> : <BellOff size={16} style={{ color: 'var(--ink-muted)' }} />}
            <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
              Notifications
            </div>
          </div>

          {/* Master toggle */}
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm" style={{ color: 'var(--ink)' }}>Phase-end alerts</div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                Chime when the app is open; system notification when it isn't.
              </div>
            </div>
            <button
              role="switch"
              aria-checked={notificationsEnabled}
              onClick={() => onNotificationsChange(!notificationsEnabled)}
              className="relative rounded-full transition-colors flex-shrink-0 ml-3"
              style={{
                width: 44,
                height: 24,
                background: notificationsEnabled ? 'var(--clay)' : 'var(--line)',
              }}
            >
              <span
                className="absolute top-0.5 bg-white rounded-full transition-transform"
                style={{
                  width: 20,
                  height: 20,
                  left: 2,
                  transform: notificationsEnabled ? 'translateX(20px)' : 'translateX(0)',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
                }}
              />
            </button>
          </div>

          {permNote && (
            <div
              className="text-xs mt-3 px-3 py-2 rounded-lg"
              style={{
                background: 'var(--bg-warm)',
                color: 'var(--ink-soft)',
                border: '1px solid var(--line)',
              }}
            >
              {permNote}
            </div>
          )}

          {/* Divider */}
          <div className="my-4" style={{ borderTop: '1px solid var(--line)' }} />

          {/* Volume (coupled to master toggle) */}
          <div style={{ opacity: disabled ? 0.4 : 1, pointerEvents: disabled ? 'none' : 'auto' }}>
            <div className="flex items-center gap-2 mb-2">
              {volume > 0 && !disabled ? <Volume2 size={14} style={{ color: 'var(--ink-muted)' }} /> : <VolumeX size={14} style={{ color: 'var(--ink-muted)' }} />}
              <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
                Volume
              </div>
              <div className="serif tabular text-xs ml-auto" style={{ color: 'var(--ink-soft)' }}>{volume}%</div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={volume}
              onChange={(e) => onVolumeChange(parseInt(e.target.value, 10))}
              className="w-full"
              style={{ accentColor: 'var(--clay)' }}
              aria-label="Volume"
              disabled={disabled}
            />
            <div className="flex gap-2 mt-2 flex-wrap">
              <button
                onClick={onPreviewSound}
                className="btn-ghost text-xs"
                style={{ color: 'var(--ink-soft)' }}
                disabled={disabled}
              >
                Play test tone
              </button>
              <button
                onClick={onTestNotification}
                className="btn-ghost text-xs"
                style={{ color: 'var(--ink-soft)' }}
                disabled={disabled}
              >
                Test notification
              </button>
            </div>
          </div>
        </div>
        )}

        {/* Appearance — light/dark/system */}
        <div className="card p-4 mb-4">
          <div className="flex items-center gap-2 mb-3">
            <Sun size={16} style={{ color: 'var(--ink-muted)' }} />
            <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
              Appearance
            </div>
          </div>
          <div className="text-xs mb-3" style={{ color: 'var(--ink-muted)' }}>
            System follows your phone's light/dark setting. Light or Dark forces one regardless of system.
          </div>
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map(opt => {
              const active = themeMode === opt.id;
              const Icon = opt.Icon;
              return (
                <button
                  key={opt.id}
                  onClick={() => onThemeModeChange(opt.id)}
                  className="rounded-xl py-3 px-2 transition-all flex flex-col items-center gap-1.5"
                  style={{
                    background: active ? 'var(--bg-warm)' : 'transparent',
                    border: active ? '1.5px solid var(--clay)' : '1.5px solid var(--line)',
                    color: active ? 'var(--ink)' : 'var(--ink-soft)',
                  }}
                  aria-pressed={active}
                >
                  <Icon size={18} />
                  <div className="text-xs" style={{ fontWeight: active ? 500 : 400 }}>
                    {opt.label}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Growth Intensity */}
        <div className="card p-4 mb-4">
          <div className="flex items-center gap-2 mb-3">
            <Gauge size={16} style={{ color: 'var(--ink-muted)' }} />
            <div className="text-xs tracking-widest uppercase" style={{ color: 'var(--ink-muted)' }}>
              Growth intensity
            </div>
          </div>
          <div className="text-xs mb-3" style={{ color: 'var(--ink-muted)' }}>
            How aggressively the next-rehearsal algorithm increases duration after a good session.
          </div>
          <div className="space-y-2">
            {GROWTH_OPTIONS.map(opt => {
              const active = growthIntensity === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onGrowthIntensityChange(opt.id)}
                  className="w-full text-left rounded-xl p-3 transition-all"
                  style={{
                    background: active ? 'var(--bg-warm)' : 'transparent',
                    border: active ? '1.5px solid var(--clay)' : '1.5px solid var(--line)',
                  }}
                >
                  <div className="flex items-baseline justify-between mb-0.5">
                    <div className="flex items-center gap-2">
                      <span style={{ fontSize: 18, lineHeight: 1 }}>{opt.emoji}</span>
                      <div className="text-sm" style={{ color: 'var(--ink)', fontWeight: active ? 500 : 400 }}>
                        {opt.label}
                      </div>
                    </div>
                    <div className="text-xs" style={{ color: active ? 'var(--clay)' : 'var(--ink-muted)' }}>
                      {opt.sub}
                    </div>
                  </div>
                  <div className="text-xs leading-snug" style={{ color: 'var(--ink-soft)' }}>
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quiet entry to the developer / advanced sub-page. Lives at the
            bottom so it doesn't compete with the main settings, but is
            still findable for testing. */}
        <button
          onClick={onOpenTestProfiles}
          className="btn-ghost text-xs w-full py-3 mt-2 flex items-center justify-center gap-1"
          style={{ color: 'var(--ink-muted)' }}
        >
          Developer tools
          <ChevronRight size={12} />
        </button>

      </div>
    </div>
  );
}

/* =====================================================================
   ALGORITHM INSPECTOR — Settings → Developer tools → Algorithm.
   Read-only window into computeNextRehearsal + simulateProjection.
   The "scratch" history is initialised from the real history but kept
   in local state, so editing here never touches localStorage. Useful
   for reasoning about edge cases (Fair below peak, Bad with no peak,
   etc.) without manually injecting test data.
   ===================================================================== */
function AlgorithmInspector({ history, growthIntensity, goalSeconds, onBack }) {
  const initialFromHistory = () =>
    [...history]
      .sort((a, b) => a.number - b.number)
      .map(s => ({
        rehearsalSeconds: s.rehearsalSeconds,
        rating: s.rating ?? null,
        ...(s.interpretedAs ? { interpretedAs: s.interpretedAs } : {}),
        ...(s.recoveryPace ? { recoveryPace: s.recoveryPace } : {}),
      }));

  const [scratch, setScratch] = useState(initialFromHistory);

  const fullScratch = scratch.map((s, i) => ({
    number: i + 1,
    date: ymdLocal(new Date()),
    warmUps: [],
    notes: '',
    rehearsalSeconds: s.rehearsalSeconds,
    rating: s.rating,
    ...(s.interpretedAs ? { interpretedAs: s.interpretedAs } : {}),
    ...(s.recoveryPace ? { recoveryPace: s.recoveryPace } : {}),
  }));

  const peak = scratch.length > 0 ? demonstratedPeak(fullScratch) : 0;
  const next = computeNextRehearsal(fullScratch, { growthIntensity });
  const projection = simulateProjection(fullScratch, goalSeconds, 10, { growthIntensity });
  const last = fullScratch[fullScratch.length - 1] || null;

  // Find the (latest) session whose rating is Great/Good and whose
  // rehearsalSeconds equals the peak — useful for "set by #N" annotation.
  let peakSession = null;
  if (peak > 0) {
    for (let i = fullScratch.length - 1; i >= 0; i--) {
      const s = fullScratch[i];
      if ((s.rating === 1 || s.rating === 2) && s.rehearsalSeconds === peak) {
        peakSession = s;
        break;
      }
    }
  }

  const updateRow = (i, patch) =>
    setScratch(prev => prev.map((row, idx) => idx === i ? { ...row, ...patch } : row));
  const removeRow = (i) => setScratch(prev => prev.filter((_, idx) => idx !== i));
  const addRow = () => setScratch(prev => [...prev, { rehearsalSeconds: 300, rating: 1 }]);
  const resetToReal = () => setScratch(initialFromHistory());
  const clearAll = () => setScratch([]);

  const kindColor = (k) =>
    k === 'shake-up' ? 'var(--clay)'
    : k === 'step-back' ? 'var(--brick)'
    : k === 'repeat' ? 'var(--amber)'
    : k === 'verify-peak' ? 'var(--clay)'
    : k === 'inactivity' ? 'var(--brick)'
    : k === 'recovery' ? 'var(--amber)'
    : 'var(--ink-muted)';
  const kindText = (k) => KIND_LABEL[k] || k;

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title="ALGORITHM"
        left={<button onClick={onBack} className="btn-ghost p-2" aria-label="Back"><ChevronLeft size={22} /></button>}
      />
      <div className="flex-1 min-h-0 px-5 pb-6 overflow-y-auto scrollbar-thin">
        {/* Current state */}
        <div className="card p-4 mb-3">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>State</div>
          <div className="text-sm flex items-baseline gap-2 flex-wrap" style={{ color: 'var(--ink)' }}>
            <span style={{ color: 'var(--ink-muted)' }}>Best</span>
            <span className="serif tabular">{peak > 0 ? formatTime(peak) : '—'}</span>
            {peakSession && (
              <span className="text-xs italic" style={{ color: 'var(--ink-soft)' }}>
                set by #{peakSession.number} ({ratingMeta(peakSession.rating)?.label})
              </span>
            )}
          </div>
          {last && (
            <div className="text-sm flex items-baseline gap-2 flex-wrap mt-1" style={{ color: 'var(--ink)' }}>
              <span style={{ color: 'var(--ink-muted)' }}>Last</span>
              <span className="serif tabular">{formatTime(last.rehearsalSeconds)}</span>
              <span className="text-xs italic" style={{ color: 'var(--ink-soft)' }}>
                #{last.number} ({ratingMeta(last.rating)?.label || 'Unrated'})
              </span>
            </div>
          )}
        </div>

        {/* Next */}
        <div className="card p-4 mb-3">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>Next session</div>
          <div className="flex items-baseline gap-3">
            <div className="serif tabular" style={{ fontSize: 30, color: 'var(--ink)', fontWeight: 500, lineHeight: 1 }}>
              {formatTime(next.seconds)}
            </div>
            <div className="text-xs uppercase tracking-widest" style={{ color: kindColor(next.kind), fontWeight: 500 }}>
              {kindText(next.kind)}
            </div>
          </div>
          <div className="text-xs italic mt-2 leading-snug" style={{ color: 'var(--ink-soft)' }}>
            {next.reason}
          </div>
          {next.alternative && (
            <div className="mt-3 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
              <div className="text-xs tracking-widest uppercase mb-1" style={{ color: 'var(--ink-muted)' }}>
                Alternative (recalibrate)
              </div>
              <div className="flex items-baseline gap-2">
                <span className="serif tabular text-base" style={{ color: 'var(--ink)' }}>{formatTime(next.alternative.seconds)}</span>
                <span className="text-xs uppercase tracking-wider" style={{ color: kindColor(next.alternative.kind), fontWeight: 500 }}>
                  {kindText(next.alternative.kind)}
                </span>
                <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  → best {next.alternative.newPeak > 0 ? formatTime(next.alternative.newPeak) : 'none'}
                </span>
              </div>
              <div className="text-xs italic mt-1 leading-snug" style={{ color: 'var(--ink-soft)' }}>{next.alternative.reason}</div>
            </div>
          )}
        </div>

        {/* Projection */}
        <div className="card p-4 mb-4">
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--ink-muted)' }}>Projection (next 10)</div>
          {projection.length === 0 ? (
            <div className="text-xs italic" style={{ color: 'var(--ink-muted)' }}>
              {scratch.length === 0 ? 'No history.' : 'Goal already reached.'}
            </div>
          ) : (
            <div className="space-y-2">
              {projection.map(p => (
                <div key={p.number} className="text-xs leading-snug">
                  <div className="flex items-baseline gap-2">
                    <span className="tabular" style={{ color: 'var(--ink-muted)', minWidth: 24 }}>#{p.number}</span>
                    <span className="serif tabular" style={{ color: 'var(--ink)', minWidth: 50 }}>{formatTime(p.seconds)}</span>
                    <span className="uppercase tracking-wider" style={{ color: kindColor(p.kind), fontSize: 9, fontWeight: 500 }}>
                      {kindText(p.kind)}
                    </span>
                  </div>
                  <div className="italic mt-0.5 ml-7" style={{ color: 'var(--ink-soft)' }}>{p.reason}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Editor */}
        <div className="text-xs tracking-widest uppercase mb-2 px-1" style={{ color: 'var(--ink-muted)' }}>
          Scratch history ({scratch.length})
        </div>
        <div className="card p-3 mb-3">
          {scratch.length === 0 && (
            <div className="text-xs italic py-3 text-center" style={{ color: 'var(--ink-muted)' }}>No sessions.</div>
          )}
          {scratch.map((s, i) => (
            <ScratchRow
              key={i}
              index={i}
              row={s}
              onUpdate={(patch) => updateRow(i, patch)}
              onRemove={() => removeRow(i)}
            />
          ))}
          <button
            onClick={addRow}
            className="btn-ghost text-xs w-full py-2 flex items-center justify-center gap-1 mt-1"
            style={{ color: 'var(--ink-muted)' }}
          >
            <Plus size={12} /> Add session
          </button>
        </div>

        <div className="flex gap-2">
          <button
            onClick={resetToReal}
            className="btn-ghost flex-1 text-xs py-2.5 rounded-full"
            style={{ border: '1px solid var(--line)' }}
          >
            Reset to real
          </button>
          <button
            onClick={clearAll}
            className="btn-ghost flex-1 text-xs py-2.5 rounded-full"
            style={{ color: 'var(--brick)', border: '1px solid var(--line)' }}
          >
            Clear all
          </button>
        </div>
      </div>
    </div>
  );
}

function ScratchRow({ index, row, onUpdate, onRemove }) {
  // Local string state for the duration input so the user can type freely
  // (incl. partial values like "1:") without the parent's formatTime
  // pre-empting the input. Commits on blur or Enter.
  const [text, setText] = useState(formatTime(row.rehearsalSeconds));
  useEffect(() => { setText(formatTime(row.rehearsalSeconds)); }, [row.rehearsalSeconds]);

  const commit = () => {
    const parsed = parseMMSS(text);
    if (parsed !== null && parsed > 0) {
      onUpdate({ rehearsalSeconds: parsed });
      setText(formatTime(parsed));
    } else {
      setText(formatTime(row.rehearsalSeconds));
    }
  };

  const isFairOrBad = row.rating === 3 || row.rating === 4;
  const isRegression = row.interpretedAs === 'regression';

  return (
    <div className="mb-1.5">
      <div className="flex items-center gap-2">
        <span className="text-xs tabular" style={{ color: 'var(--ink-muted)', minWidth: 22 }}>#{index + 1}</span>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
          className="input-text px-2 py-1.5 rounded text-sm tabular"
          style={{ width: 64 }}
          inputMode="numeric"
        />
        <select
          value={row.rating ?? ''}
          onChange={(e) => onUpdate({ rating: e.target.value === '' ? null : Number(e.target.value) })}
          className="input-text px-2 py-1.5 rounded text-sm flex-1"
        >
          <option value="">Unrated</option>
          <option value="1">Great</option>
          <option value="2">Good</option>
          <option value="3">Fair</option>
          <option value="4">Bad</option>
        </select>
        <button onClick={onRemove} className="btn-ghost p-1.5" aria-label="Remove">
          <X size={14} />
        </button>
      </div>
      {isFairOrBad && (
        <button
          onClick={() => onUpdate({ interpretedAs: isRegression ? undefined : 'regression' })}
          className="ml-7 mt-1 text-xs px-2 py-0.5 rounded-full transition-all"
          style={{
            color: isRegression ? 'var(--clay)' : 'var(--ink-muted)',
            border: `1px solid ${isRegression ? 'var(--clay)' : 'var(--line)'}`,
            fontWeight: isRegression ? 500 : 400,
          }}
          aria-pressed={isRegression}
        >
          {isRegression ? '✓ marked as regression' : 'mark as regression'}
        </button>
      )}
    </div>
  );
}

const HOME_VARIANT_OPTIONS = [
  { id: 'default', label: 'Default' },
  { id: 'journey', label: 'Journey' },
  { id: 'pet',     label: 'Pet' },
];

function TestProfilesView({ onLoadProfile, chartAnimSpeed, onChartAnimSpeedChange,
                            homeVariant, onHomeVariantChange,
                            onOpenInspector, onBack }) {
  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title="DEVELOPER TOOLS"
        left={<button onClick={onBack} className="btn-ghost p-2" aria-label="Back"><ChevronLeft size={22} /></button>}
      />
      <div className="flex-1 min-h-0 px-5 pb-6 overflow-y-auto scrollbar-thin">
        {/* Warning banner — clay-bordered to read as "be careful". */}
        <div
          className="card p-4 mb-4"
          style={{
            borderColor: 'var(--clay)',
            borderStyle: 'dashed',
            background: 'color-mix(in srgb, var(--clay) 8%, transparent)',
          }}
          role="alert"
        >
          <div className="text-xs tracking-widest uppercase mb-2" style={{ color: 'var(--clay)', fontWeight: 500 }}>
            Heads up
          </div>
          <div className="text-sm leading-snug" style={{ color: 'var(--ink)' }}>
            These options replace your training history. Use carefully.
          </div>
          <div className="text-xs leading-snug mt-2" style={{ color: 'var(--ink-soft)' }}>
            Your current data is preserved at <span className="mono">history.backup</span> in device storage before each swap, but recovering it requires opening the browser console.
          </div>
        </div>

        <div className="text-xs tracking-widest uppercase mb-2 px-1" style={{ color: 'var(--ink-muted)' }}>
          Presets
        </div>
        <div className="space-y-2 mb-6">
          {TEST_PROFILES.map(p => (
            <button
              key={p.id}
              onClick={() => onLoadProfile(p.id)}
              className="card w-full text-left p-4 transition-all"
            >
              <div className="text-sm" style={{ color: 'var(--ink)', fontWeight: 500 }}>
                {p.label}
              </div>
              <div className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--ink-muted)' }}>
                {p.desc}
              </div>
            </button>
          ))}
        </div>

        {/* Home aesthetic A/B — live toggle so we can compare layouts. */}
        <div className="text-xs tracking-widest uppercase mb-2 px-1" style={{ color: 'var(--ink-muted)' }}>
          Home variant
        </div>
        <div className="card p-3 mb-6">
          <div className="flex items-center gap-1 p-1 rounded-full" style={{ background: 'var(--bg-warm)' }}>
            {HOME_VARIANT_OPTIONS.map(opt => {
              const active = homeVariant === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onHomeVariantChange(opt.id)}
                  className="flex-1 text-xs px-2 py-1.5 rounded-full transition-all whitespace-nowrap"
                  style={{
                    background: active ? 'var(--surface)' : 'transparent',
                    color: active ? 'var(--ink)' : 'var(--ink-muted)',
                    fontWeight: active ? 500 : 400,
                    border: active ? '1px solid var(--line)' : '1px solid transparent',
                  }}
                  aria-pressed={active}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="text-xs mt-2 leading-snug" style={{ color: 'var(--ink-muted)' }}>
            Default is the production look. Journey replaces the chart with a hand-drawn trail of every session. Pet anchors the page on the pet's name and milestones.
          </div>
        </div>

        {/* Chart animation speed — affects the dot reveal on the home
            Sessions tile. Saved with the rest of settings. */}
        <div className="text-xs tracking-widest uppercase mb-2 px-1" style={{ color: 'var(--ink-muted)' }}>
          Chart animation
        </div>
        <div className="card p-3">
          <div className="flex items-center gap-1 p-1 rounded-full" style={{ background: 'var(--bg-warm)' }}>
            {CHART_ANIM_OPTIONS.map(opt => {
              const active = chartAnimSpeed === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => onChartAnimSpeedChange(opt.id)}
                  className="flex-1 text-xs px-2 py-1.5 rounded-full transition-all whitespace-nowrap"
                  style={{
                    background: active ? 'var(--surface)' : 'transparent',
                    color: active ? 'var(--ink)' : 'var(--ink-muted)',
                    fontWeight: active ? 500 : 400,
                    border: active ? '1px solid var(--line)' : '1px solid transparent',
                  }}
                  aria-pressed={active}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Algorithm inspector — read-only window into the projection
            algorithm with a scratch-history editor for trying hypotheticals
            without touching real data. */}
        <button
          onClick={onOpenInspector}
          className="card w-full text-left p-4 mt-6 transition-all flex items-center justify-between"
        >
          <div>
            <div className="text-sm" style={{ color: 'var(--ink)', fontWeight: 500 }}>
              Algorithm inspector
            </div>
            <div className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--ink-muted)' }}>
              See your best, next session, and the next 10 projected. Edit a scratch history to test scenarios.
            </div>
          </div>
          <ChevronRight size={16} style={{ color: 'var(--ink-muted)', flexShrink: 0, marginLeft: 12 }} />
        </button>
      </div>
    </div>
  );
}

/* =====================================================================
   ONBOARDING
   ===================================================================== */
function Onboarding({ onClose, goalSeconds, onChangeGoal, askConfirm, showInitialBest = false }) {
  const [step, setStep] = useState(0);
  // Captured on the goal step when the user is doing first-run onboarding
  // (no history yet). Becomes a synthetic Great-rated session #1 on close so
  // the algorithm has a starting demonstrated best to build from.
  const [initialBestSeconds, setInitialBestSeconds] = useState(60);

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

  const screens = [
    {
      key: 'welcome',
      title: 'A calm goodbye, one rehearsal at a time.',
      body:
        "This app helps you guide your pet through separation anxiety with short, low-stress practice departures. You'll work in small steps, watch the wins add up, and end up with a pet who's okay being home alone.",
    },
    {
      key: 'flow',
      title: 'Step out, come back, breathe, repeat.',
      body:
        "A session is a short series of mini-departures. For each warm-up you actually step out the door for a few seconds, then come back and spend about a minute hanging out calmly with your pet. After the warm-ups comes one longer rehearsal: same idea, just a bigger goodbye. The app paces it; you focus on staying neutral.",
    },
    {
      key: 'rating',
      title: 'Be honest. The rating shapes what comes next.',
      body:
        "After each rehearsal, pick a rating based on how much your pet barked. Great or Good means you're ready to push a little further next time. Fair or Bad means today was too much. Ease back, no guilt.",
      ratings: true,
    },
    {
      key: 'goal',
      title: showInitialBest
        ? 'Where you are, and where you want to go.'
        : 'Pick a duration to build toward.',
      body: showInitialBest
        ? "Two numbers shape your sessions: how long your pet can already stay home calmly today, and how long you ultimately want them to be okay alone. An hour is a good starting goal. You can change either anytime by tapping the i in the top corner of the home screen to revisit this guide."
        : "Your goal is how long you ultimately want your pet to be okay alone. An hour is a good starting target. You can change this any time from the Performance screen. Tap the i in the top corner of the home screen anytime to revisit this guide.",
    },
  ];

  if (!isStandalone) {
    screens.push({
      key: 'install',
      title: 'Make it feel like an app.',
      body: isIOS ? (
        <>In Safari, tap the Share <Share size={14} className="inline align-text-bottom mx-0.5" /> button at the bottom of the screen, then choose Add to Home Screen. You'll get a real app icon and a full-screen experience.</>
      ) : (
        <>Tap your browser's menu <MoreVertical size={14} className="inline align-text-bottom mx-0.5" />, then choose Install app or Add to Home Screen. You'll get a real app icon and a full-screen experience.</>
      ),
    });
  }

  const isLast = step === screens.length - 1;
  const isFirst = step === 0;
  const screen = screens[step];
  const next = () => (
    isLast
      ? onClose(showInitialBest ? initialBestSeconds : 0)
      : setStep(step + 1)
  );
  const back = () => { if (!isFirst) setStep(step - 1); };

  return (
    <div className="fade-up flex flex-col flex-1 min-h-0">
      <TopBar
        title=""
        left={
          !isFirst ? (
            <button onClick={back} className="btn-ghost text-sm px-2 py-2" aria-label="Back">
              Back
            </button>
          ) : null
        }
        right={
          <button onClick={onClose} className="btn-ghost text-sm px-2 py-2" aria-label="Skip onboarding">
            Skip
          </button>
        }
      />
      <div className="flex-1 min-h-0 flex flex-col fade-up" key={screen.key}>
        <div className="px-6 pt-2">
          <div className="serif text-3xl mb-4 leading-tight" style={{ fontWeight: 500 }}>
            {screen.title}
          </div>
          <div className="text-base leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            {screen.body}
          </div>
          {screen.ratings && (
            <div className="mt-5 flex flex-col gap-2.5">
              {RATINGS.map(r => (
                <div key={r.num} className="flex items-baseline gap-3 text-sm">
                  <div
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: r.color, transform: 'translateY(2px)' }}
                  />
                  <div className="serif" style={{ fontWeight: 500, minWidth: 50 }}>{r.label}</div>
                  <div style={{ color: 'var(--ink-muted)' }}>{r.desc}</div>
                </div>
              ))}
            </div>
          )}
          {screen.key === 'goal' && (
            <div className="mt-6">
              {showInitialBest && (
                <GoalCard
                  goalSeconds={initialBestSeconds}
                  onChange={setInitialBestSeconds}
                  askConfirm={askConfirm}
                  label="Current best"
                  icon={TrendingUp}
                />
              )}
              <GoalCard
                goalSeconds={goalSeconds}
                onChange={onChangeGoal}
                askConfirm={askConfirm}
              />
            </div>
          )}
        </div>
        <div className="flex-1 min-h-0 px-6 py-3" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {/* SVGs are loaded as a CSS mask so the artwork is painted in
              var(--ink) — themes do the rest: dark ink in light mode,
              cream ink in dark mode. */}
          <div
            aria-hidden="true"
            style={{
              width: '100%',
              height: '100%',
              background: 'var(--ink)',
              maskImage:        `url(${import.meta.env.BASE_URL}onboarding-${step + 1}.svg)`,
              WebkitMaskImage:  `url(${import.meta.env.BASE_URL}onboarding-${step + 1}.svg)`,
              maskRepeat:       'no-repeat',
              WebkitMaskRepeat: 'no-repeat',
              maskPosition:       'center',
              WebkitMaskPosition: 'center',
              maskSize:        'contain',
              WebkitMaskSize:  'contain',
            }}
          />
        </div>
      </div>
      <div className="px-6 pt-4">
        <button onClick={next} className="btn-primary w-full py-4 rounded-full">
          {isLast ? 'Begin' : 'Next'}
        </button>
      </div>
      <div className="px-6 pb-8 pt-4 flex items-center justify-center gap-1.5">
        {screens.map((_, i) => (
          <div
            key={i}
            className={`dot ${i === step ? 'dot-current' : ''} ${i < step ? 'dot-done' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}

/* =====================================================================
   APP
   ===================================================================== */
export default function App() {
  const [view, setView] = useState('home');
  const [history, setHistory] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  // notificationsEnabledRaw is the user's persisted preference. The
  // effective value (notificationsEnabled) gates on the feature flag so
  // alerts can't fire while the experience is still being polished. We
  // keep the raw state around so the user's choice survives the toggle
  // being re-enabled in a future build.
  const [notificationsEnabledRaw, setNotificationsEnabled] = useState(true);
  const notificationsEnabled = NOTIFICATIONS_FEATURE_ENABLED && notificationsEnabledRaw;
  const [volume, setVolume] = useState(80);
  const [growthIntensity, setGrowthIntensity] = useState('typical');
  // Warm-up generation preferences. null = auto (size-aware pools / random
  // 5–7 count). Set from the preferences panel on the Setup screen.
  const [warmUpMaxSeconds, setWarmUpMaxSeconds] = useState(null);
  const [warmUpCountPref, setWarmUpCountPref] = useState(null);
  const [settleSeconds, setSettleSeconds] = useState(DEFAULT_SETTLE_SECONDS);
  const [petName, setPetName] = useState('');
  // 'system' = follow OS preference (default); 'light'/'dark' = forced.
  const [themeMode, setThemeMode] = useState('system');
  // Default to 'fast' so the reveal feels snappy on the home tile; users
  // can override (or switch to 'off') via Settings → Developer tools.
  const [chartAnimSpeed, setChartAnimSpeed] = useState('fast');
  // Home aesthetic. 'default' = the production look (cards, eyebrows, pill
  // CTAs). 'journey' and 'pet' are exploratory layouts kept reachable via
  // Settings → Developer tools while we settle on a direction.
  const [homeVariant, setHomeVariant] = useState('default');
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());
  const [goalSeconds, setGoalSeconds] = useState(DEFAULT_GOAL_SECONDS);
  // Persisted as the goalSeconds value for which the goal-reached
  // recommendation has been dismissed. Re-shows automatically when the
  // user changes the goal and reaches the new one, since the stored
  // value won't match the new goalSeconds.
  const [goalReachedDismissedFor, setGoalReachedDismissedFor] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  // Surfaces storageSet failures (quota / security / private mode etc.).
  // Without this banner the user could keep working under the impression
  // their last change had persisted when in reality the write was dropped.
  const [storageError, setStorageError] = useState(null);
  useEffect(() => {
    const handler = (e) => setStorageError(e?.detail || { key: 'unknown' });
    window.addEventListener('app-storage-error', handler);
    return () => window.removeEventListener('app-storage-error', handler);
  }, []);

  const askConfirm = useCallback((opts) => {
    return new Promise(resolve => {
      setConfirmDialog({
        ...opts,
        onConfirm: () => { setConfirmDialog(null); resolve(true); },
        onCancel:  () => { setConfirmDialog(null); resolve(false); },
      });
    });
  }, []);

  useEffect(() => {
    // Seed-data policy:
    //   - Truly new device (no `hasInitialized` flag, no history) → seed.
    //   - Existing user upgrading (no flag, but real history present)
    //     → don't reseed; just set the flag so we never seed-overwrite.
    //   - Anyone who has seen the flag already → trust whatever's in
    //     storage, even if empty (means they've intentionally cleared
    //     history); never reseed under their feet.
    const hasInitialized = !!storageGet('hasInitialized');
    let hist = storageGet('history');
    if (!hasInitialized) {
      if (Array.isArray(hist) && hist.length > 0) {
        // Existing user — migrate. Keep their data.
        storageSet('hasInitialized', true);
      } else {
        // First run on this device.
        hist = SEED_HISTORY;
        storageSetWithBackup('history', hist);
        storageSet('hasInitialized', true);
      }
    } else if (!Array.isArray(hist)) {
      // Initialized before but `history` is missing/corrupt. Don't seed —
      // present an empty list and let the user recover via Import.
      hist = [];
    }
    setHistory(hist);

    const active = storageGet('active');
    if (active && active.phases) {
      if (active.phaseState === 'running' && active.phaseEndTime && Date.now() >= active.phaseEndTime) {
        active.phaseState = 'complete';
        active.phaseEndTime = null;
      }
      setActiveSession(active);
    }

    const settings = storageGet('settings');
    if (settings) {
      // Back-compat: old `soundEnabled` key maps to new `notificationsEnabled`
      if (typeof settings.notificationsEnabled === 'boolean') {
        setNotificationsEnabled(settings.notificationsEnabled);
      } else if (typeof settings.soundEnabled === 'boolean') {
        setNotificationsEnabled(settings.soundEnabled);
      }
      if (typeof settings.volume === 'number') {
        setVolume(Math.max(0, Math.min(100, Math.round(settings.volume))));
      }
      if (['slow', 'typical', 'fast'].includes(settings.growthIntensity)) {
        setGrowthIntensity(settings.growthIntensity);
      }
      if (typeof settings.goalSeconds === 'number' && settings.goalSeconds > 0) {
        setGoalSeconds(settings.goalSeconds);
      }
      if (['system', 'light', 'dark'].includes(settings.themeMode)) {
        setThemeMode(settings.themeMode);
      }
      if (['off', 'slow', 'medium', 'fast'].includes(settings.chartAnimSpeed)) {
        setChartAnimSpeed(settings.chartAnimSpeed);
      }
      if (['default', 'journey', 'pet'].includes(settings.homeVariant)) {
        setHomeVariant(settings.homeVariant);
      }
      if (typeof settings.warmUpMaxSeconds === 'number'
          && settings.warmUpMaxSeconds >= 5 && settings.warmUpMaxSeconds <= WARMUP_MAX_TIME_CAP) {
        setWarmUpMaxSeconds(settings.warmUpMaxSeconds);
      }
      if (typeof settings.warmUpCount === 'number'
          && settings.warmUpCount >= WARMUP_MIN && settings.warmUpCount <= WARMUP_MAX) {
        setWarmUpCountPref(settings.warmUpCount);
      }
      if (typeof settings.settleSeconds === 'number'
          && settings.settleSeconds >= SETTLE_MIN && settings.settleSeconds <= SETTLE_MAX) {
        setSettleSeconds(settings.settleSeconds);
      }
      if (typeof settings.petName === 'string') {
        setPetName(settings.petName.slice(0, 30));
      }
    }

    if (!storageGet('onboardingDismissed') && hist.length === 0) {
      setView('onboarding');
    }

    const dismissedFor = storageGet('goalReachedDismissedFor');
    if (typeof dismissedFor === 'number') setGoalReachedDismissedFor(dismissedFor);

    setLoaded(true);
  }, []);

  const dismissOnboarding = (initialBestSeconds = 0) => {
    // First-run only: seed a synthetic Great-rated session #1 with the
    // user's reported "current best" so the algorithm has a starting
    // demonstrated best to build from. Skipped if the user has any
    // history already (re-opened onboarding via the i icon).
    if (initialBestSeconds > 0 && (history?.length || 0) === 0) {
      const baseline = {
        number: 1,
        date: ymdLocal(new Date()),
        warmUps: [],
        rehearsalSeconds: initialBestSeconds,
        notes: 'Starting baseline',
        rating: 1,
      };
      setHistory([baseline]);
      storageSetWithBackup('history', [baseline]);
    }
    storageSet('onboardingDismissed', true);
    setView('home');
  };
  const showOnboarding = () => setView('onboarding');

  useEffect(() => {
    if (!loaded) return;
    storageSet('settings', {
      // Persist the raw user preference, not the feature-flag-gated value,
      // so flipping the flag on later restores their original choice.
      notificationsEnabled: notificationsEnabledRaw,
      volume,
      growthIntensity,
      goalSeconds,
      themeMode,
      chartAnimSpeed,
      homeVariant,
      warmUpMaxSeconds,
      warmUpCount: warmUpCountPref,
      settleSeconds,
      petName,
    });
  }, [notificationsEnabledRaw, volume, growthIntensity, goalSeconds, themeMode, chartAnimSpeed, homeVariant, warmUpMaxSeconds, warmUpCountPref, settleSeconds, petName, loaded]);

  // Apply themeMode to <html data-theme>. CSS does the rest:
  //   - 'system' → no attribute → :root + prefers-color-scheme media query
  //   - 'light'  → data-theme="light" → light vars (overrides media query)
  //   - 'dark'   → data-theme="dark"  → dark vars (overrides media query)
  useEffect(() => {
    const html = document.documentElement;
    if (themeMode === 'system') html.removeAttribute('data-theme');
    else html.setAttribute('data-theme', themeMode);
  }, [themeMode]);

  const nextNumber = history ? (history.length ? Math.max(...history.map(s => s.number)) + 1 : 1) : 1;
  const goalProgress = computeGoalProgress(history || [], goalSeconds, { growthIntensity });
  const autoSuggestion = computeNextRehearsal(history || [], { growthIntensity });
  // Always have a shake-up fallback available if the auto-suggestion isn't already one
  const shakeUpSuggestion = autoSuggestion.kind === 'shake-up'
    ? null
    : computeNextRehearsal(history || [], { forceShakeUp: true, growthIntensity });

  const handleNotificationsChange = async (enabled) => {
    setNotificationsEnabled(enabled);
    if (enabled && notificationsSupported() && Notification.permission === 'default') {
      const result = await requestNotificationPermission();
      setNotifPermission(result);
    } else {
      setNotifPermission(getNotificationPermission());
    }
  };

  const handleTestNotification = async () => {
    if (!notificationsSupported()) {
      alert("This browser can't show system notifications. On iPhone, install this app to your home screen and open it there.");
      return;
    }
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await requestNotificationPermission();
      setNotifPermission(perm);
    }
    if (perm === 'granted') {
      fireSystemNotification('Test notification', 'This is what a phase-end alert looks like.');
    } else if (perm === 'denied') {
      alert('Notifications are blocked. Enable them for this site in your browser or iOS settings.');
    }
  };

  const handleLoadProfile = async (id) => {
    const profile = TEST_PROFILES.find(p => p.id === id);
    if (!profile) return;
    const ok = await askConfirm({
      title: `Load "${profile.label}"?`,
      message: `This replaces your current history (${(history || []).length} sessions). Your previous data is preserved at history.backup in device storage and can be restored from the browser console if needed.`,
      confirmLabel: 'Load preset',
      destructive: true,
    });
    if (!ok) return;
    const data = profile.generate();
    setHistory(data);
    storageSetWithBackup('history', data);
    // Wipe any active session — the resume banner would refer to a number
    // that may not exist in the new dataset.
    setActiveSession(null);
    storageDelete('active');
    setView('home');
  };

  // Welcome-back flow: after 7+ days away the Start CTA routes through an
  // intermediary choice screen. Its outcome (ease vs pick-up + pace) lives
  // here transiently so Setup can pre-fill, then clears on Begin/back.
  const [pendingRecovery, setPendingRecovery] = useState(null);
  const handleStartSetup = () => {
    setPendingRecovery(null);
    setView(autoSuggestion.kind === 'inactivity' ? 'welcome-back' : 'setup');
  };

  const handleBeginSession = (draft) => {
    // If the user picked "recalibrate" on the verify-peak dialog, mark
    // the prior failed session as a regression. demonstratedPeak() reads
    // this flag and lowers DP accordingly. Done here (on Start) rather
    // than the moment the user taps the option, so backing out of Setup
    // before starting doesn't accidentally lower DP.
    if (draft.interpretLastAsRegression && history.length > 0) {
      const sortedHist = [...history].sort((a, b) => a.number - b.number);
      const lastIdx = sortedHist.length - 1;
      const updatedLast = { ...sortedHist[lastIdx], interpretedAs: 'regression' };
      const updatedHistory = [...sortedHist.slice(0, lastIdx), updatedLast];
      setHistory(updatedHistory);
      storageSetWithBackup('history', updatedHistory);
    }
    // Recovery marking. Choosing ease-back on the welcome-back screen
    // (strictly below peak — bumping the wheel to or past peak means no
    // recovery is needed) anchors recovery mode. While recovery is active,
    // every further session at or below peak is marked 'recovery' so the
    // climb persists across repeats, step-backs, and the exact-peak
    // attempt (<=, so a Bad rating at peak continues recovery instead of
    // snapping back to max(last, peak) progression). Picking "pick up
    // where you left off" marks nothing, which cancels any prior recovery
    // by contiguity — deliberately: it asserts no capacity was lost.
    const sortedForPeak = [...history].sort((a, b) => a.number - b.number);
    const peakNow = demonstratedPeak(sortedForPeak);
    const recoveryNow = activeRecovery(sortedForPeak);
    let recoveryMark = null;
    if (!draft.warmUpsOnly && peakNow > 0) {
      if (draft.recoveryChoice === 'ease') {
        if (draft.rehearsalSeconds < peakNow) {
          recoveryMark = { interpretedAs: 'inactivity-recovery', recoveryPace: draft.recoveryPace || 'typical' };
        }
      } else if (draft.recoveryChoice === 'pickup') {
        // Explicit no-mark: pick-up asserts no capacity was lost, which
        // also cancels any prior recovery by contiguity.
      } else if (recoveryNow && draft.rehearsalSeconds <= peakNow) {
        recoveryMark = { interpretedAs: 'recovery', recoveryPace: draft.recoveryPace || recoveryNow.pace };
      }
    }
    setPendingRecovery(null);
    const phases = buildPhases(draft.warmUps, draft.warmUpsOnly ? null : draft.rehearsalSeconds, draft.settleSeconds);
    const session = {
      number: draft.number,
      warmUps: draft.warmUps,
      rehearsalSeconds: draft.rehearsalSeconds,
      notes: draft.notes,
      phases,
      currentPhaseIndex: 0,
      phaseState: 'waiting',
      phaseEndTime: null,
      pausedRemaining: null,
      completedPhases: [],
      createdAt: Date.now(),
      ...(recoveryMark || {}),
      ...(draft.warmUpsOnly ? { warmUpsOnly: true } : {}),
    };
    setActiveSession(session);
    storageSet('active', session);
    setView('session');
  };

  const handleSessionUpdate = (updated) => {
    const prev = activeSession;
    let next = updated;
    if (prev && prev.phaseState !== 'complete' && updated.phaseState === 'complete') {
      const phase = updated.phases[updated.currentPhaseIndex];
      next = {
        ...updated,
        completedPhases: [...updated.completedPhases, { type: phase.type, idx: phase.idx, completed: true }],
      };
    }
    setActiveSession(next);
    storageSet('active', next);
  };

  const handleAbort = () => {
    storageDelete('active');
    setActiveSession(null);
    setView('home');
  };

  const handleComplete = (skippedFinal = false) => {
    // Warm-ups-only runs are a pre-departure routine, not training data:
    // no summary, no history record — straight back home.
    if (activeSession.warmUpsOnly) {
      storageDelete('active');
      setActiveSession(null);
      setView('home');
      return;
    }
    if (!skippedFinal) {
      const phase = activeSession.phases[activeSession.currentPhaseIndex];
      const alreadyLogged = activeSession.completedPhases.some(
        p => p.type === phase.type && p.idx === phase.idx && p.completed
      );
      if (!alreadyLogged) {
        const finalSession = {
          ...activeSession,
          completedPhases: [...activeSession.completedPhases, { type: phase.type, idx: phase.idx, completed: true }],
        };
        setActiveSession(finalSession);
      }
    }
    setView('summary');
  };

  const handleSaveToHistory = ({ rating, notes }) => {
    // Local YYYY-MM-DD — toISOString() would shift west-of-UTC users into
    // the next day during evenings, breaking the calendar "today" lookup.
    const today = ymdLocal(new Date());
    const record = {
      number: activeSession.number,
      date: today,
      warmUps: activeSession.warmUps,
      rehearsalSeconds: activeSession.rehearsalSeconds,
      notes,
      rating,
      ...(activeSession.interpretedAs ? { interpretedAs: activeSession.interpretedAs } : {}),
      ...(activeSession.recoveryPace ? { recoveryPace: activeSession.recoveryPace } : {}),
    };
    const newHistory = [...history, record];
    setHistory(newHistory);
    storageSetWithBackup('history', newHistory);
    storageDelete('active');
    setActiveSession(null);
    setView('home');
  };

  const handleDiscardSession = async () => {
    const ok = await askConfirm({
      title: 'Discard this session?',
      message: 'It will not be saved to history.',
      confirmLabel: 'Discard', destructive: true,
    });
    if (!ok) return;
    storageDelete('active');
    setActiveSession(null);
    setView('home');
  };

  const handleResume = () => setView('session');

  const handleDiscardActive = async () => {
    const ok = await askConfirm({
      title: 'Discard in-progress session?',
      message: 'The session will be deleted and not saved.',
      confirmLabel: 'Discard', destructive: true,
    });
    if (!ok) return;
    storageDelete('active');
    setActiveSession(null);
  };

  const handleExport = () => {
    const data = { version: 3, exportedAt: new Date().toISOString(), history, goalSeconds };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `departure-training-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const imported = Array.isArray(data) ? data : data.history;
      const importedGoal = !Array.isArray(data) && typeof data.goalSeconds === 'number' ? data.goalSeconds : null;
      if (!Array.isArray(imported)) throw new Error('Invalid file format');
      const valid = imported.every(s =>
        typeof s.number === 'number' &&
        Array.isArray(s.warmUps) &&
        typeof s.rehearsalSeconds === 'number'
      );
      if (!valid) throw new Error('Invalid session entries');
      const ok = await askConfirm({
        title: 'Replace history?',
        message: `Replace current history (${history.length} sessions) with imported (${imported.length})?`,
        confirmLabel: 'Replace', destructive: true,
      });
      if (!ok) return;
      setHistory(imported);
      storageSetWithBackup('history', imported);
      if (importedGoal && importedGoal > 0) setGoalSeconds(importedGoal);
    } catch (e) {
      askConfirm({
        title: 'Import failed', message: e.message,
        confirmLabel: 'OK', cancelLabel: ' ',
      });
    }
  };

  const handleEditFromHistory = (session, index) => {
    setEditTarget({ session, originalNumber: session.number, index, isNew: false });
    setView('edit');
  };

  const handleAddSessionFromHistory = () => {
    const blank = {
      number: nextNumber,
      date: ymdLocal(new Date()), // local YYYY-MM-DD; not UTC
      rehearsalSeconds: 60,
      warmUps: [],
      notes: '',
      rating: null,
    };
    setEditTarget({ session: blank, isNew: true });
    setView('edit');
  };

  const handleSaveEdit = (updated) => {
    const entry = {
      number: updated.number,
      date: updated.date,
      rehearsalSeconds: updated.rehearsalSeconds,
      warmUps: updated.warmUps,
      notes: updated.notes,
      rating: updated.rating ?? null,
      ...(updated.interpretedAs ? { interpretedAs: updated.interpretedAs } : {}),
      ...(updated.recoveryPace ? { recoveryPace: updated.recoveryPace } : {}),
    };
    let newHistory;
    if (editTarget.isNew) {
      newHistory = [...history, entry].sort((a, b) => a.number - b.number);
    } else {
      newHistory = [...history];
      newHistory[editTarget.index] = entry;
      newHistory.sort((a, b) => a.number - b.number);
    }
    setHistory(newHistory);
    storageSetWithBackup('history', newHistory);
    setEditTarget(null);
    setView('history');
  };

  const handleDeleteEdit = () => {
    const newHistory = history.filter((_, i) => i !== editTarget.index);
    setHistory(newHistory);
    storageSetWithBackup('history', newHistory);
    setEditTarget(null);
    setView('history');
  };

  const handleChangeGoal = (newGoalSeconds) => {
    setGoalSeconds(newGoalSeconds);
  };

  // Recommendation logic for the "you've reached your goal" tile.
  // Visible when the user has reached the current goal AND hasn't
  // dismissed for this exact goalSeconds value. Picking a new goal in
  // the editor naturally re-arms it because the stored value no longer
  // matches the new goalSeconds.
  const showGoalReachedRec =
    goalProgress.trend === 'reached' && goalReachedDismissedFor !== goalSeconds;

  const handleDismissGoalReached = () => {
    setGoalReachedDismissedFor(goalSeconds);
    storageSet('goalReachedDismissedFor', goalSeconds);
  };

  const handleUpdateGoalFromHome = () => {
    // Send the user to History where the goal editor lives.
    setView('history');
  };

  return (
    <div className="app-root">
      {storageError && (
        <div
          role="alert"
          className="px-5 py-2 text-xs flex items-center gap-2"
          style={{ background: 'var(--clay)', color: 'var(--on-clay)' }}
        >
          <span className="flex-1 leading-snug">
            Couldn't save to this device. Your last change may not persist. Export your data from Performance to be safe.
          </span>
          <button
            onClick={() => setStorageError(null)}
            className="btn-ghost text-xs underline"
            style={{ color: 'var(--on-clay)' }}
            aria-label="Dismiss storage error"
          >
            Dismiss
          </button>
        </div>
      )}
      <div className="max-w-md mx-auto w-full flex-1 flex flex-col min-h-0">
        {!loaded ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="serif italic text-xl" style={{ color: 'var(--ink-muted)' }}>Loading…</div>
          </div>
        ) : view === 'onboarding' ? (
          <Onboarding
            onClose={dismissOnboarding}
            goalSeconds={goalSeconds}
            onChangeGoal={handleChangeGoal}
            askConfirm={askConfirm}
            showInitialBest={(history?.length || 0) === 0}
          />
        ) : view === 'home' ? (
          <Home
            nextRehearsalSeconds={autoSuggestion.seconds}
            nextNumber={nextNumber}
            suggestion={autoSuggestion}
            history={history}
            goalSeconds={goalSeconds}
            goalProgress={goalProgress}
            onStart={handleStartSetup}
            onStartWarmUps={() => setView('setup-warmups')}
            onHistory={() => setView('history')}
            onShowOnboarding={showOnboarding}
            onSettings={() => setView('settings')}
            onCalendar={() => setView('calendar')}
            growthIntensity={growthIntensity}
            resumable={activeSession}
            onResume={handleResume}
            onDiscardActive={handleDiscardActive}
            showGoalReachedRec={showGoalReachedRec}
            onUpdateGoal={handleUpdateGoalFromHome}
            onDismissGoalReached={handleDismissGoalReached}
            chartAnimSpeed={chartAnimSpeed}
            homeVariant={homeVariant}
            petName={petName}
          />
        ) : view === 'settings' ? (
          <SettingsView
            volume={volume}
            notificationsEnabled={notificationsEnabled}
            growthIntensity={growthIntensity}
            themeMode={themeMode}
            notifPermission={notifPermission}
            petName={petName}
            onPetNameChange={setPetName}
            warmUpMaxSeconds={warmUpMaxSeconds}
            warmUpCountPref={warmUpCountPref}
            settleSeconds={settleSeconds}
            onWarmUpMaxChange={setWarmUpMaxSeconds}
            onWarmUpCountPrefChange={setWarmUpCountPref}
            onSettleChange={setSettleSeconds}
            onVolumeChange={setVolume}
            onNotificationsChange={handleNotificationsChange}
            onGrowthIntensityChange={setGrowthIntensity}
            onThemeModeChange={setThemeMode}
            onPreviewSound={() => playAlarm(volume / 100)}
            onTestNotification={handleTestNotification}
            onOpenTestProfiles={() => setView('settings-profiles')}
            onBack={() => setView('home')}
          />
        ) : view === 'settings-profiles' ? (
          <TestProfilesView
            onLoadProfile={handleLoadProfile}
            chartAnimSpeed={chartAnimSpeed}
            onChartAnimSpeedChange={setChartAnimSpeed}
            homeVariant={homeVariant}
            onHomeVariantChange={setHomeVariant}
            onOpenInspector={() => setView('inspector')}
            onBack={() => setView('settings')}
          />
        ) : view === 'inspector' ? (
          <AlgorithmInspector
            history={history}
            growthIntensity={growthIntensity}
            goalSeconds={goalSeconds}
            onBack={() => setView('settings-profiles')}
          />
        ) : view === 'welcome-back' ? (
          <WelcomeBack
            suggestion={autoSuggestion}
            history={history}
            growthIntensity={growthIntensity}
            onBack={() => setView('home')}
            onNext={(choice, pace, seconds) => {
              setPendingRecovery({ choice, pace, seconds });
              setView('setup');
            }}
          />
        ) : view === 'setup' ? (
          <Setup
            nextNumber={nextNumber}
            suggestion={
              // After the welcome-back screen, Setup gets a suggestion that
              // reflects the choice already made there.
              pendingRecovery && autoSuggestion.kind === 'inactivity'
                ? (pendingRecovery.choice === 'ease'
                    ? { ...autoSuggestion, seconds: pendingRecovery.seconds ?? autoSuggestion.seconds, reason: 'Easing back in after time away.', alternative: undefined }
                    : { seconds: autoSuggestion.alternative.seconds, reason: 'Pick up where you left off.', kind: 'repeat' })
                : autoSuggestion
            }
            recoveryChoice={pendingRecovery?.choice ?? null}
            initialRecoveryPace={pendingRecovery?.pace ?? null}
            shakeUpSuggestion={shakeUpSuggestion}
            petName={petName}
            growthIntensity={growthIntensity}
            warmUpMaxSeconds={warmUpMaxSeconds}
            warmUpCountPref={warmUpCountPref}
            settleSeconds={settleSeconds}
            onWarmUpMaxChange={setWarmUpMaxSeconds}
            onWarmUpCountPrefChange={setWarmUpCountPref}
            onSettleChange={setSettleSeconds}
            onBack={() => {
              if (pendingRecovery) {
                setPendingRecovery(null);
                setView('welcome-back');
              } else {
                setView('home');
              }
            }}
            onStart={handleBeginSession}
          />
        ) : view === 'setup-warmups' ? (
          <Setup
            warmUpsOnly
            nextNumber={nextNumber}
            suggestion={autoSuggestion}
            shakeUpSuggestion={null}
            warmUpMaxSeconds={warmUpMaxSeconds}
            warmUpCountPref={warmUpCountPref}
            settleSeconds={settleSeconds}
            onWarmUpMaxChange={setWarmUpMaxSeconds}
            onWarmUpCountPrefChange={setWarmUpCountPref}
            onSettleChange={setSettleSeconds}
            onBack={() => setView('home')}
            onStart={handleBeginSession}
          />
        ) : view === 'session' && activeSession ? (
          <SessionView
            session={activeSession}
            soundEnabled={notificationsEnabled}
            toggleSound={() => setNotificationsEnabled(s => !s)}
            volume={volume}
            onUpdate={handleSessionUpdate}
            onAbort={handleAbort}
            onComplete={handleComplete}
            askConfirm={askConfirm}
          />
        ) : view === 'summary' && activeSession ? (
          <Summary
            session={activeSession}
            onSave={handleSaveToHistory}
            onDiscard={handleDiscardSession}
          />
        ) : view === 'calendar' ? (
          <CalendarView
            history={history}
            onBack={() => setView('home')}
          />
        ) : view === 'history' ? (
          <HistoryView
            history={history}
            goalSeconds={goalSeconds}
            growthIntensity={growthIntensity}
            onChangeGoal={handleChangeGoal}
            askConfirm={askConfirm}
            petName={petName}
            onBack={() => setView('home')}
            onEdit={handleEditFromHistory}
            onAdd={handleAddSessionFromHistory}
            onExport={handleExport}
            onImport={handleImport}
          />
        ) : view === 'edit' && editTarget ? (
          <EditSession
            session={editTarget.session}
            isNew={!!editTarget.isNew}
            onBack={() => { setEditTarget(null); setView('history'); }}
            onSave={handleSaveEdit}
            onDelete={handleDeleteEdit}
            askConfirm={askConfirm}
          />
        ) : null}
      </div>
      <ConfirmDialog dialog={confirmDialog} />
    </div>
  );
}
