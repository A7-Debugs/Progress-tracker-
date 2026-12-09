import { HABITS, HABIT_BY_ID, LEVELS } from './habits';
import { AWARENESS_DAYS, estimateMaintenance, type MaintenanceEstimate } from './nutrition';
import { addDaysStr, daysBetween, evaluateWeek, habitPeriod, modeOn, pastWeeks, weekStartOf, type LifeContext, type PeriodEval } from './engine';
import type { Level, Mode, Phase, WeekPlan } from './types';

export type ProgressionStatus = 'insufficient' | 'level-up' | 'hold' | 'deload' | 'stabilise' | 'rebuild' | 'drop-level';

export interface Criterion {
  label: string;
  current: string;
  target: string;
  met: boolean;
}

export interface ProgressionRec {
  status: ProgressionStatus;
  headline: string;
  reasons: string[];
  nextPhase: Phase;
  nextLevel: Level;
  criteria: Criterion[];
  /** What would change if the recommendation is applied. */
  changes: string[];
}

const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x)}%`);
const adh = (w: PeriodEval) => (w.habitAdherence === null ? null : w.habitAdherence * 100);

/** A week counts as evidence only if at least 4 of its days were logged and fewer than 3 were sick days. */
const valid = (w: PeriodEval) => w.loggedDays >= 4 && w.metrics.sickDays < 3 && w.habitAdherence !== null;

export const LEVEL_UP_RULES = {
  weeks: 3,
  eachWeekMin: 80,
  meanMin: 85,
  recoveryMin: 60,
};

export const DELOAD_RULES = {
  twoWeeksBelow: 60,
  oneWeekBelow: 45,
  recoveryTwoWeeksBelow: 45,
  stabiliseWeeks: 2,
  stabiliseMin: 75,
};

export function levelChanges(from: Level, to: Level): string[] {
  const out: string[] = [];
  const target = LEVELS.find((l) => l.level === to)!;
  out.push(`Level ${to} — ${target.name}: ${target.summary}`);
  for (const h of HABITS) {
    if (h.id === 'calories') continue; // unlocked by protein consistency, not level
    if (h.unlock === to && to > from) out.push(`New habit: ${h.name} (${h.minLabel} minimum)`);
    const a = h.targets[from];
    const b = h.targets[to];
    if (h.unlock <= Math.min(from, to) && (a.perWeek !== b.perWeek || a.min !== b.min)) {
      out.push(`${h.name}: ${a.perWeek}x→${b.perWeek}x/week${a.min !== b.min ? `, minimum ${a.min}→${b.min}` : ''}`);
    }
  }
  return out;
}

export function recommendProgression(ctx: LifeContext): ProgressionRec {
  const { profile } = ctx;
  const weeks = pastWeeks(ctx, 6).filter(valid); // newest first
  const level = profile.level;

  if (weeks.length < 2) {
    return {
      status: 'insufficient',
      headline: 'Insufficient data — keep logging',
      reasons: [`Progression decisions need at least 2 completed weeks with 4+ logged days. You have ${weeks.length}.`],
      nextPhase: profile.phase,
      nextLevel: level,
      criteria: [],
      changes: [],
    };
  }

  const [w1, w2] = weeks;
  const since = (date: string) => weeks.filter((w) => w.start >= weekStartOf(date));

  // --- Deload → Stabilise -----------------------------------------------------------------
  if (profile.phase === 'deload') {
    const deloadWeeks = since(profile.phaseSince);
    if (deloadWeeks.length === 0) {
      return {
        status: 'deload',
        headline: 'Deload in progress — Minimum Mode this week',
        reasons: ['Run the minimum version of each habit. The only goal is to keep the chain alive.'],
        nextPhase: 'deload',
        nextLevel: level,
        criteria: [],
        changes: [],
      };
    }
    if ((adh(w1) ?? 0) < 50 && level > 1) {
      return {
        status: 'drop-level',
        headline: `Drop to Level ${level - 1} and rebuild`,
        reasons: [`Even in Minimum Mode adherence was ${pct(adh(w1))}. The load is too high for your current life — this is a system problem, not a discipline problem.`],
        nextPhase: 'stabilise',
        nextLevel: (level - 1) as Level,
        criteria: [],
        changes: levelChanges(level, (level - 1) as Level),
      };
    }
    return {
      status: 'stabilise',
      headline: 'Deload done — stabilise at Normal Mode',
      reasons: [`Deload week adherence ${pct(adh(w1))}. Return to Normal Mode at the same level; no increases for ${DELOAD_RULES.stabiliseWeeks} weeks.`],
      nextPhase: 'stabilise',
      nextLevel: level,
      criteria: [],
      changes: ['Mode → Normal', 'Targets unchanged'],
    };
  }

  // --- Stabilise → Rebuild -----------------------------------------------------------------
  if (profile.phase === 'stabilise') {
    const st = since(profile.phaseSince);
    const good = st.slice(0, DELOAD_RULES.stabiliseWeeks).filter((w) => (adh(w) ?? 0) >= DELOAD_RULES.stabiliseMin);
    const criteria: Criterion[] = [
      {
        label: `${DELOAD_RULES.stabiliseWeeks} weeks ≥ ${DELOAD_RULES.stabiliseMin}% adherence since stabilising`,
        current: `${good.length}/${DELOAD_RULES.stabiliseWeeks}`,
        target: `${DELOAD_RULES.stabiliseWeeks}`,
        met: good.length >= DELOAD_RULES.stabiliseWeeks,
      },
    ];
    if (good.length >= DELOAD_RULES.stabiliseWeeks) {
      return {
        status: 'rebuild',
        headline: 'Stable again — resume normal progression',
        reasons: ['Two solid weeks after the deload. Level-up rules apply again from now.'],
        nextPhase: 'build',
        nextLevel: level,
        criteria,
        changes: ['Phase → Build (level-up rules re-enabled)'],
      };
    }
    if (st.length > 0 && (adh(w1) ?? 0) < DELOAD_RULES.twoWeeksBelow) {
      return {
        status: 'deload',
        headline: 'Still struggling — deload again',
        reasons: [`Adherence ${pct(adh(w1))} while stabilising. Something in the environment is making this hard; check the friction analysis.`],
        nextPhase: 'deload',
        nextLevel: level,
        criteria,
        changes: ['Next week → Minimum Mode'],
      };
    }
    return {
      status: 'stabilise',
      headline: 'Stabilising — hold everything steady',
      reasons: ['Keep targets and mode unchanged until two consecutive solid weeks.'],
      nextPhase: 'stabilise',
      nextLevel: level,
      criteria,
      changes: [],
    };
  }

  // --- Build ---------------------------------------------------------------------------------
  const a1 = adh(w1) ?? 0;
  const a2 = adh(w2) ?? 0;
  const r1 = w1.domains.recovery.score;
  const r2 = w2.domains.recovery.score;
  const deloadReasons: string[] = [];
  if (a1 < DELOAD_RULES.twoWeeksBelow && a2 < DELOAD_RULES.twoWeeksBelow)
    deloadReasons.push(`Adherence below ${DELOAD_RULES.twoWeeksBelow}% two weeks running (${pct(a2)} → ${pct(a1)}).`);
  if (a1 < DELOAD_RULES.oneWeekBelow) deloadReasons.push(`Last week's adherence dropped to ${pct(a1)}.`);
  if (r1 !== null && r2 !== null && r1 < DELOAD_RULES.recoveryTwoWeeksBelow && r2 < DELOAD_RULES.recoveryTwoWeeksBelow)
    deloadReasons.push(`Recovery score below ${DELOAD_RULES.recoveryTwoWeeksBelow} two weeks running — pushing now risks burnout.`);
  if (deloadReasons.length) {
    return {
      status: 'deload',
      headline: 'Deload → stabilise → rebuild',
      reasons: [...deloadReasons, 'Missed days are data: the load currently exceeds your capacity. Shrink the system for one week.'],
      nextPhase: 'deload',
      nextLevel: level,
      criteria: [],
      changes: ['Next week → Minimum Mode (smallest version of each habit)', 'Then 2 weeks of Normal Mode before any increase'],
    };
  }

  const weeksAtLevel = weeks.filter((w) => w.start >= weekStartOf(addDaysStr(profile.levelSince, 6))).length;
  const last3 = weeks.slice(0, LEVEL_UP_RULES.weeks);
  const mean3 = last3.length ? last3.reduce((a, w) => a + (adh(w) ?? 0), 0) / last3.length : 0;
  const minWeek = last3.length ? Math.min(...last3.map((w) => adh(w) ?? 0)) : 0;
  const minRecovery = last3.length ? Math.min(...last3.map((w) => w.domains.recovery.score ?? -1)) : -1;
  const criteria: Criterion[] = [
    { label: 'Full weeks at this level', current: `${weeksAtLevel}`, target: `${LEVEL_UP_RULES.weeks}`, met: weeksAtLevel >= LEVEL_UP_RULES.weeks },
    { label: `3-week mean adherence`, current: pct(mean3), target: `${LEVEL_UP_RULES.meanMin}%`, met: last3.length >= 3 && mean3 >= LEVEL_UP_RULES.meanMin },
    { label: 'No week below', current: pct(minWeek), target: `${LEVEL_UP_RULES.eachWeekMin}%`, met: last3.length >= 3 && minWeek >= LEVEL_UP_RULES.eachWeekMin },
    { label: 'Recovery every week ≥', current: minRecovery < 0 ? 'no sleep data' : `${minRecovery}`, target: `${LEVEL_UP_RULES.recoveryMin}`, met: minRecovery >= LEVEL_UP_RULES.recoveryMin },
  ];

  if (level < 6 && criteria.every((c) => c.met)) {
    const next = (level + 1) as Level;
    return {
      status: 'level-up',
      headline: `Ready for Level ${next} — ${LEVELS[next - 1].name}`,
      reasons: ['The data says your capacity has grown: 3+ weeks of high adherence with healthy recovery.'],
      nextPhase: 'build',
      nextLevel: next,
      criteria,
      changes: levelChanges(level, next),
    };
  }

  return {
    status: 'hold',
    headline: level === 6 ? 'Maintain — Elite means durable' : `Hold Level ${level} — keep compounding`,
    reasons: [
      level === 6
        ? 'No further habits are added at Level 6. Protect recovery and keep standards steady.'
        : 'Not enough evidence yet to add load. Doing well is not a reason to add more — sustained evidence is.',
    ],
    nextPhase: 'build',
    nextLevel: level,
    criteria,
    changes: [],
  };
}

// ---------------------------------------------------------------------------
// Weekly mode selection
// ---------------------------------------------------------------------------

export interface ModeRec {
  mode: Mode;
  reasons: string[];
}

export function recommendMode(ctx: LifeContext, plan: Partial<WeekPlan> | undefined, phase: Phase): ModeRec {
  const last = pastWeeks(ctx, 2);
  const w1 = last[0];
  const reasons: string[] = [];

  if (phase === 'deload') return { mode: 'minimum', reasons: ['Deload phase: Minimum Mode by design.'] };

  const strong: string[] = [];
  const soft: string[] = [];
  if (plan?.expectedWorkHours != null && plan.expectedWorkHours >= 55) strong.push(`${plan.expectedWorkHours}h work week expected`);
  if (plan?.expectedStress != null && plan.expectedStress >= 4) strong.push(`expected stress ${plan.expectedStress}/5`);
  if (w1?.metrics.avgSleep != null && w1.metrics.avgSleep < 6.5) strong.push(`last week's sleep averaged ${w1.metrics.avgSleep.toFixed(1)}h`);
  if (plan?.financialPressure != null && plan.financialPressure >= 4) soft.push(`financial pressure ${plan.financialPressure}/5`);
  if (plan?.socialCommitments != null && plan.socialCommitments >= 4) soft.push(`${plan.socialCommitments} evenings committed`);
  if (w1?.metrics.avgStress != null && w1.metrics.avgStress >= 3.8) soft.push(`last week's stress averaged ${w1.metrics.avgStress.toFixed(1)}/5`);
  if (plan?.expectedWorkHours != null && plan.expectedWorkHours >= 50 && plan.expectedWorkHours < 55) soft.push(`${plan.expectedWorkHours}h work week`);
  if (plan?.importantEvents && plan.importantEvents.trim().length > 0) soft.push(`upcoming: ${plan.importantEvents.trim()}`);

  if (strong.length >= 1 || soft.length >= 2) {
    return { mode: 'minimum', reasons: [...strong, ...soft].map((r) => `Minimum Mode because: ${r}.`) };
  }

  const recentModes = last.map((w) => ctx.planByWeek.get(w.start)?.mode);
  const adherence = w1?.habitAdherence ?? 0;
  const hpReady =
    phase === 'build' &&
    w1 !== undefined &&
    adherence >= 0.85 &&
    (w1.metrics.avgSleep ?? 0) >= 7.3 &&
    (w1.metrics.avgEnergy ?? 0) >= 3.8 &&
    (w1.metrics.avgStress ?? 5) <= 2.5 &&
    (plan?.expectedWorkHours == null || plan.expectedWorkHours <= 45) &&
    (plan?.expectedStress == null || plan.expectedStress <= 2);

  if (hpReady && recentModes[0] === 'high' && recentModes[1] === 'high') {
    return { mode: 'normal', reasons: ['Two Optimal weeks in a row — take a planned Normal week before pushing again.'] };
  }
  if (hpReady) {
    return {
      mode: 'high',
      reasons: [
        `Last week: ${Math.round(adherence * 100)}% adherence, ${w1!.metrics.avgSleep!.toFixed(1)}h sleep, energy ${w1!.metrics.avgEnergy!.toFixed(1)}/5, low stress, light week ahead.`,
        'Optimal Mode adds one scheduled day to training/study/nutrition habits. Minimums still count.',
      ],
    };
  }
  if (soft.length === 1) reasons.push(`Watch: ${soft[0]}.`);
  reasons.push('Standard week: Normal Mode.');
  return { mode: 'normal', reasons };
}

// ---------------------------------------------------------------------------
// Calorie tracking unlock (earned by protein consistency, not by level)
// ---------------------------------------------------------------------------

export const CALORIE_UNLOCK = { c30: 0.85, checkpoints: 4 }; // 30-day protein ≥ 85% at today, −7, −14, −21 days

export interface CalorieUnlockStatus {
  unlocked: boolean;
  eligible: boolean;
  checks: { date: string; c30: number | null }[];
  reason: string;
}

export function calorieUnlockStatus(ctx: LifeContext): CalorieUnlockStatus {
  const protein = HABIT_BY_ID.get('protein')!;
  const checks = Array.from({ length: CALORIE_UNLOCK.checkpoints }, (_, i) => {
    const date = addDaysStr(ctx.today, -7 * i);
    const start = addDaysStr(date, -29);
    const c30 = start >= ctx.firstDate ? habitPeriod(ctx, protein, start, date).adherence : null;
    return { date, c30 };
  });
  if (ctx.profile.calorie?.unlockedAt) return { unlocked: true, eligible: false, checks, reason: 'Unlocked' };
  const passed = checks.filter((c) => c.c30 !== null && c.c30 >= CALORIE_UNLOCK.c30).length;
  const history = daysBetween(ctx.firstDate, ctx.today) + 1;
  if (ctx.profile.phase === 'deload' || modeOn(ctx, ctx.today) === 'minimum')
    return { unlocked: false, eligible: false, checks, reason: 'Not during a deload or Minimum Mode week — protect the foundation first.' };
  if (passed === checks.length)
    return { unlocked: false, eligible: true, checks, reason: 'Protein has been ≥ 85% (30-day) for 3 straight weeks. Calorie awareness is ready.' };
  const needDays = 30 + 7 * (CALORIE_UNLOCK.checkpoints - 1);
  return {
    unlocked: false,
    eligible: false,
    checks,
    reason:
      history < needDays
        ? `Needs ${needDays} days of history (have ${history}) and 30-day protein ≥ 85% at 4 weekly checkpoints (${passed}/4 so far).`
        : `30-day protein must be ≥ 85% at 4 weekly checkpoints in a row (${passed}/4 now).`,
  };
}

export type CalorieStage = 'locked' | 'awareness' | 'ready-to-set' | 'target';

export interface CalorieStatus {
  stage: CalorieStage;
  daysSinceUnlock: number;
  estimate: MaintenanceEstimate | null;
}

export function calorieStatus(ctx: LifeContext): CalorieStatus {
  const c = ctx.profile.calorie;
  if (!c?.unlockedAt) return { stage: 'locked', daysSinceUnlock: 0, estimate: null };
  const daysSinceUnlock = daysBetween(c.unlockedAt, ctx.today);
  const winStart = addDaysStr(ctx.today, -27) > c.unlockedAt ? addDaysStr(ctx.today, -27) : c.unlockedAt;
  const estimate = estimateMaintenance(ctx.nutrition, ctx.bodyweight, winStart, ctx.today);
  if (c.target) return { stage: 'target', daysSinceUnlock, estimate };
  if (daysSinceUnlock >= AWARENESS_DAYS && estimate.ok) return { stage: 'ready-to-set', daysSinceUnlock, estimate };
  return { stage: 'awareness', daysSinceUnlock, estimate };
}

// ---------------------------------------------------------------------------
// Level-up outlook: one plain answer to "will I level up, and when?"
// ---------------------------------------------------------------------------

export interface WeekCheck {
  start: string;
  adherence: number | null;
  recovery: number | null;
  ok: boolean;
  why: string | null;
}

export interface LevelUpOutlook {
  nextLevel: Level | null;
  status: 'ready' | 'possible' | 'blocked' | 'max' | 'not-building';
  /** The last 3 qualifying weeks (newest first). */
  weeks: WeekCheck[];
  /** This week so far. */
  current: { adherence: number | null; recovery: number | null; logged: number };
  /** Complete weeks still needed before a level-up is possible, and the average they must hit. */
  weeksNeeded: number;
  neededAvg: number | null;
  /** Sunday review when the level-up would be offered, if those weeks go to plan. */
  earliestReview: string | null;
  summary: string;
}

const checkWeek = (w: PeriodEval): WeekCheck => {
  const a = adh(w);
  const r = w.domains.recovery.score;
  const lowA = a === null || a < LEVEL_UP_RULES.eachWeekMin;
  const lowR = r === null || r < LEVEL_UP_RULES.recoveryMin;
  return {
    start: w.start,
    adherence: a === null ? null : Math.round(a),
    recovery: r,
    ok: !lowA && !lowR,
    why: lowA ? `habits ${a === null ? '—' : Math.round(a)}% (needs ${LEVEL_UP_RULES.eachWeekMin}%)` : lowR ? `recovery ${r ?? '—'} (needs ${LEVEL_UP_RULES.recoveryMin})` : null,
  };
};

/**
 * Level-up needs the last 3 completed weeks (4+ days logged, not mostly sick) to each be ≥ 80% habits and ≥ 60
 * recovery, averaging ≥ 85%. This finds the fewest new weeks that could make that true and what they must average.
 */
export function levelUpOutlook(ctx: LifeContext): LevelUpOutlook {
  const level = ctx.profile.level;
  const thisWeek = evaluateWeek(ctx, weekStartOf(ctx.today));
  const current = { adherence: adh(thisWeek) === null ? null : Math.round(adh(thisWeek)!), recovery: thisWeek.domains.recovery.score, logged: thisWeek.loggedDays };
  const weeks = pastWeeks(ctx, 8).filter(valid).slice(0, LEVEL_UP_RULES.weeks).map(checkWeek);
  if (level >= 6) return { nextLevel: null, status: 'max', weeks, current, weeksNeeded: 0, neededAvg: null, earliestReview: null, summary: 'Level 6 is the top. Keep standards steady.' };
  const next = (level + 1) as Level;
  if (ctx.profile.phase !== 'build')
    return { nextLevel: next, status: 'not-building', weeks, current, weeksNeeded: 0, neededAvg: null, earliestReview: null, summary: `You're in a ${ctx.profile.phase} phase — level-ups resume once it's back to Build.` };

  // Try 0, 1, 2, 3 new weeks: the window is n new weeks + the newest (3 − n) known weeks.
  for (let n = 0; n <= LEVEL_UP_RULES.weeks; n++) {
    const known = weeks.slice(0, LEVEL_UP_RULES.weeks - n);
    if (known.length < LEVEL_UP_RULES.weeks - n) continue;
    if (!known.every((w) => w.ok)) continue;
    const knownSum = known.reduce((a, w) => a + (w.adherence ?? 0), 0);
    const need = n ? Math.max(LEVEL_UP_RULES.eachWeekMin, Math.ceil((LEVEL_UP_RULES.meanMin * LEVEL_UP_RULES.weeks - knownSum) / n)) : null;
    if (n === 0 && knownSum / LEVEL_UP_RULES.weeks < LEVEL_UP_RULES.meanMin) continue;
    if (need !== null && need > 100) continue;
    // The current week is the first new week; the review that offers the level-up is the Sunday ending week n.
    const review = n === 0 ? null : addDaysStr(weekStartOf(ctx.today), 7 * n - 1);
    const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return {
      nextLevel: next,
      status: n === 0 ? 'ready' : 'possible',
      weeks,
      current,
      weeksNeeded: n,
      neededAvg: need,
      earliestReview: review,
      summary:
        n === 0
          ? `Ready: your last 3 weeks qualify. Accept Level ${next} in the Sunday review.`
          : `Possible on ${fmt(review!)}: ${n === 1 ? 'this week needs' : `this week and the next ${n === 2 ? 'one' : 'two'} need`} ${need}%+ habits with recovery ${LEVEL_UP_RULES.recoveryMin}+${n === 1 ? '' : ' each'}.`,
    };
  }
  return { nextLevel: next, status: 'blocked', weeks, current, weeksNeeded: 3, neededAvg: LEVEL_UP_RULES.meanMin, earliestReview: null, summary: 'Needs 3 fresh qualifying weeks.' };
}
