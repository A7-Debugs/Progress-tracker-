import { addDaysStr, dateRange, daysBetween, strengthTrend, type LifeContext } from './engine';
import { bodyweightOn, currentExpenditure } from './nutrition';
import type { BodyPhase, BodyStats, NutritionPhase } from './types';
import type { BodyweightLog } from '../types';

/**
 * Body-composition phases: suggested calories and macros for a cut, clean bulk, recomp or maintenance, worked out
 * from your body stats and activity, then corrected by what your weight actually does.
 *
 * Energy: Mifflin-St Jeor BMR (or Katch-McArdle when body fat is known) × 1.15 (rest of the day + digesting food)
 * + steps (~0.0005 kcal per kg per step) + training (net MET ≈ 4 for lifting). Once 4 weeks of food and weight data
 * exist, the measured burn (intake − weight change) is blended in at 70%: your data beats any formula.
 */

export const PHASE_LABEL: Record<BodyPhase, string> = { cut: 'Cut', recomp: 'Recomp', bulk: 'Clean bulk', maintain: 'Maintain' };

export interface PhaseRule {
  /** Calorie change vs maintenance (fraction), clamped to [minKcal, maxKcal]. */
  pct: number;
  minKcal: number;
  maxKcal: number;
  protein: { min: number; ideal: number }; // g per kg bodyweight
  fatPct: number; // share of calories
  fatMinPerKg: number;
  /** Target weekly bodyweight change, % of bodyweight. */
  rate: { low: number; aim: number; high: number };
  summary: string;
  bestFor: string;
  evidence: string;
}

export const PHASE_RULES: Record<BodyPhase, PhaseRule> = {
  cut: {
    pct: -0.2,
    minKcal: -750,
    maxKcal: -300,
    protein: { min: 2.0, ideal: 2.4 },
    fatPct: 0.25,
    fatMinPerKg: 0.6,
    rate: { low: -1.0, aim: -0.7, high: -0.4 },
    summary: 'Lose fat while keeping muscle: ~20% under maintenance, high protein, keep lifting heavy.',
    bestFor: 'Getting leaner before a bulk, or when body fat is the priority.',
    evidence: 'Losing 0.5–1% of bodyweight a week with 2.3–3.1 g/kg lean mass protein preserves muscle best (Helms et al. 2014; Garthe et al. 2011).',
  },
  recomp: {
    pct: -0.05,
    minKcal: -250,
    maxKcal: 0,
    protein: { min: 2.0, ideal: 2.4 },
    fatPct: 0.25,
    fatMinPerKg: 0.6,
    rate: { low: -0.25, aim: -0.1, high: 0.1 },
    summary: 'Build muscle and lose fat at the same time: around maintenance, very high protein, progressive training.',
    bestFor: 'Returning lifters, newer lifters and anyone not very lean — weight stays flat while strength rises and the waist shrinks.',
    evidence: 'Recomposition is well documented in trained and untrained people eating high protein near maintenance with resistance training (Barakat et al. 2020).',
  },
  bulk: {
    pct: 0.1,
    minKcal: 200,
    maxKcal: 400,
    protein: { min: 1.8, ideal: 2.2 },
    fatPct: 0.27,
    fatMinPerKg: 0.7,
    rate: { low: 0.1, aim: 0.3, high: 0.5 },
    summary: 'Gain muscle with minimal fat: a small surplus (~10%), steady 0.25–0.5% bodyweight gain a week.',
    bestFor: 'When you are reasonably lean and want size and strength.',
    evidence: 'Small surpluses gain similar muscle to large ones with far less fat (Iraki et al. 2019; Helms et al. 2023).',
  },
  maintain: {
    pct: 0,
    minKcal: 0,
    maxKcal: 0,
    protein: { min: 1.8, ideal: 2.0 },
    fatPct: 0.28,
    fatMinPerKg: 0.7,
    rate: { low: -0.2, aim: 0, high: 0.2 },
    summary: 'Hold your weight: a break between phases or a busy season.',
    bestFor: 'Diet breaks, stressful periods, or after reaching a goal.',
    evidence: '1.6–2.2 g/kg protein covers muscle maintenance and growth for most lifters (Morton et al. 2018).',
  },
};

const r5 = (x: number) => Math.round(x / 5) * 5;
const r10 = (x: number) => Math.round(x / 10) * 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function ageOn(body: BodyStats, date: string): number {
  return Number(date.slice(0, 4)) - body.birthYear;
}

export function bmr(body: BodyStats, weight: number, date: string): { kcal: number; method: string } {
  if (body.bodyFatPct != null && body.bodyFatPct > 3 && body.bodyFatPct < 60) {
    const lbm = weight * (1 - body.bodyFatPct / 100);
    return { kcal: Math.round(370 + 21.6 * lbm), method: `Katch-McArdle (lean mass ${lbm.toFixed(1)} kg)` };
  }
  const base = 10 * weight + 6.25 * body.heightCm - 5 * ageOn(body, date);
  return { kcal: Math.round(body.sex === 'male' ? base + 5 : base - 161), method: 'Mifflin-St Jeor (weight, height, age, sex)' };
}

export interface Activity {
  steps: number | null;
  sessionsPerWeek: number;
  minutesPerSession: number;
}

/** Last 28 days: average steps on days logged, training sessions per week and their average length. */
export function activityOf(ctx: LifeContext, today: string): Activity {
  const days = dateRange(addDaysStr(today, -27), today);
  const steps = mean(days.map((d) => ctx.byDate.get(d)?.steps).filter((x): x is number => x != null && x > 0));
  const sessions: number[] = [];
  for (const d of days) {
    const app = ctx.sessionMinutes.get(d);
    if (app?.length) sessions.push(Math.max(...app));
    else if ((ctx.byDate.get(d)?.trainingMinutes ?? 0) >= 20) sessions.push(ctx.byDate.get(d)!.trainingMinutes!);
  }
  return { steps: steps === null ? null : Math.round(steps), sessionsPerWeek: Math.round((sessions.length / 4) * 10) / 10, minutesPerSession: Math.round(mean(sessions) ?? 60) };
}

export interface Maintenance {
  kcal: number;
  formula: number;
  bmr: number;
  bmrMethod: string;
  stepsKcal: number;
  trainingKcal: number;
  measured: number | null;
  source: 'formula' | 'blended';
  weight: number;
  activity: Activity;
}

export function maintenanceFor(ctx: LifeContext, body: BodyStats, today: string): Maintenance | null {
  const weight = bodyweightOn(ctx.bodyweight, today);
  if (!weight) return null;
  const b = bmr(body, weight, today);
  const act = activityOf(ctx, today);
  const stepsKcal = Math.round((act.steps ?? 5000) * 0.0005 * weight);
  const trainingKcal = Math.round((4 * weight * (act.minutesPerSession / 60) * act.sessionsPerWeek) / 7);
  const formula = r10(b.kcal * 1.15 + stepsKcal + trainingKcal);
  const est = currentExpenditure(ctx.nutrition, ctx.bodyweight, today);
  const measured = est.ok && est.maintenance !== null ? est.maintenance : null;
  return {
    kcal: measured !== null ? r10(0.7 * measured + 0.3 * formula) : formula,
    formula,
    bmr: b.kcal,
    bmrMethod: b.method,
    stepsKcal,
    trainingKcal,
    measured,
    source: measured !== null ? 'blended' : 'formula',
    weight,
    activity: act,
  };
}

export interface Macros {
  kcal: number;
  protein: number;
  proteinIdeal: number;
  fat: number;
  carbs: number;
  delta: number;
  custom: boolean;
}

export function targetsFor(phase: BodyPhase, m: Maintenance, np?: Pick<NutritionPhase, 'kcalAdjust' | 'custom'> | null): Macros {
  const rule = PHASE_RULES[phase];
  const raw = m.kcal * rule.pct;
  const delta = phase === 'maintain' ? 0 : Math.round(Math.min(rule.maxKcal, Math.max(rule.minKcal, raw)));
  const protein = r5(m.weight * rule.protein.min);
  const proteinIdeal = r5(m.weight * rule.protein.ideal);
  if (np?.custom) {
    const c = np.custom;
    return { kcal: c.kcal, protein: c.protein, proteinIdeal: Math.max(c.protein, proteinIdeal), fat: c.fat, carbs: Math.max(0, r5((c.kcal - c.protein * 4 - c.fat * 9) / 4)), delta: c.kcal - m.kcal, custom: true };
  }
  const kcal = r10(m.kcal + delta + (np?.kcalAdjust ?? 0));
  const fat = r5(Math.max(rule.fatMinPerKg * m.weight, (kcal * rule.fatPct) / 9));
  const carbs = Math.max(0, r5((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, proteinIdeal, fat, carbs, delta: kcal - m.kcal, custom: false };
}

// ---------------------------------------------------------------------------
// Phase progress
// ---------------------------------------------------------------------------

/** Least-squares slope of weight (kg/day) through weigh-ins in a window. */
function slope(bw: BodyweightLog[], start: string, end: string): { perDay: number; n: number; span: number } | null {
  const pts = bw.filter((b) => b.weight !== null && b.date >= start && b.date <= end).map((b) => ({ x: daysBetween(start, b.date), y: b.weight! }));
  if (pts.length < 4) return null;
  const span = pts[pts.length - 1].x - pts[0].x;
  if (span < 10) return null;
  const mx = mean(pts.map((p) => p.x))!;
  const my = mean(pts.map((p) => p.y))!;
  const sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  if (sxx === 0) return null;
  return { perDay: pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx, n: pts.length, span };
}

/** 7-day average weight ending on a date (null without a weigh-in that week). */
export function avgWeightOn(bw: BodyweightLog[], d: string): number | null {
  const win = bw.filter((b) => b.weight !== null && b.date <= d && b.date > addDaysStr(d, -7)).map((b) => b.weight!);
  return win.length ? Math.round(mean(win)! * 10) / 10 : null;
}

export interface PhaseInsight {
  tone: 'good' | 'warn' | 'info';
  text: string;
}

export interface PhaseProgress {
  days: number;
  startWeight: number | null;
  currentAvg: number | null;
  change: number | null;
  /** Weekly change as % of bodyweight (last 4 weeks of the phase). */
  ratePct: number | null;
  rateKg: number | null;
  avgKcal: number | null;
  kcalDays: number;
  proteinDaysHit: number;
  proteinDays: number;
  sessionsPerWeek: number;
  strength: { improved: number; total: number };
  insights: PhaseInsight[];
  /** Suggested change to the calorie target (kcal), or 0. */
  suggestKcal: number;
  suggestWhy: string | null;
  /** Chart rows from the phase start. */
  series: { label: string; date: string; weight: number | null; avg: number | null; path: number | null; kcal: number | null; target: number; protein: number | null; proteinTarget: number }[];
}

export function phaseProgress(ctx: LifeContext, np: NutritionPhase, macros: Macros, today: string): PhaseProgress {
  const rule = PHASE_RULES[np.phase];
  const days = Math.max(0, daysBetween(np.from, today) + 1);
  const bw = ctx.bodyweight.filter((b) => b.weight !== null);
  const avgOn = (d: string) => {
    const win = bw.filter((b) => b.date <= d && b.date > addDaysStr(d, -7)).map((b) => b.weight!);
    return win.length ? Math.round(mean(win)! * 10) / 10 : null;
  };
  // Start weight = 7-day average at the start, so one heavy/light morning doesn't set the baseline.
  const startWeight = np.startWeight ?? avgOn(np.from) ?? bodyweightOn(ctx.bodyweight, np.from);
  const currentAvg = avgOn(today);
  const sl = slope(ctx.bodyweight, addDaysStr(today, -27) > np.from ? addDaysStr(today, -27) : np.from, today);
  const ref = currentAvg ?? startWeight;
  const rateKg = sl ? Math.round(sl.perDay * 7 * 100) / 100 : null;
  const ratePct = sl && ref ? Math.round(((sl.perDay * 7) / ref) * 1000) / 10 : null;

  const span = dateRange(np.from, today);
  const kcalDays = span.map((d) => ctx.nutrition.get(d)?.calories).filter((x): x is number => x != null && x > 0);
  const protDays = span.map((d) => ctx.nutrition.get(d)).filter((n) => n && n.entries > 0);
  const proteinDaysHit = protDays.filter((n) => n!.protein >= macros.protein).length;
  let sessions = 0;
  for (const d of span) if (ctx.sessionMinutes.has(d) || (ctx.byDate.get(d)?.trainingMinutes ?? 0) >= 20) sessions++;
  const sessionsPerWeek = days ? Math.round((sessions / days) * 7 * 10) / 10 : 0;
  const st = strengthTrend(ctx, today);
  const avgKcal = kcalDays.length ? Math.round(mean(kcalDays)!) : null;

  const insights: PhaseInsight[] = [];
  let suggestKcal = 0;
  let suggestWhy: string | null = null;
  const band = `${rule.rate.low > 0 ? '+' : ''}${rule.rate.low}% to ${rule.rate.high > 0 ? '+' : ''}${rule.rate.high}%`;
  if (ratePct === null) {
    insights.push({ tone: 'info', text: `Weigh in 4+ times over 10+ days (same time, after the toilet, before food) to measure your rate. Target: ${band} of bodyweight a week.` });
  } else {
    const kgTxt = `${rateKg! > 0 ? '+' : ''}${rateKg} kg/week (${ratePct > 0 ? '+' : ''}${ratePct}%)`;
    const ph = np.phase;
    if (ratePct < rule.rate.low) {
      // Below the band: losing too fast (cut/recomp/maintain) or gaining too slowly (bulk).
      const msg = ph === 'bulk' ? 'slower gain than planned — not enough surplus to build much muscle' : ph === 'cut' ? 'losing faster than planned — that costs muscle, strength and energy' : 'weight is dropping more than planned';
      insights.push({ tone: 'warn', text: `${kgTxt}: ${msg} (target ${band}).` });
      suggestKcal = ph === 'cut' || ph === 'bulk' ? 150 : 100;
    } else if (ratePct > rule.rate.high) {
      // Above the band: losing too slowly (cut), creeping up (recomp/maintain) or gaining too fast (bulk).
      const msg = ph === 'bulk' ? 'gaining faster than planned — the extra is mostly fat' : ph === 'cut' ? 'losing slower than planned' : 'weight is creeping up';
      insights.push({ tone: 'warn', text: `${kgTxt}: ${msg} (target ${band}).` });
      suggestKcal = ph === 'cut' || ph === 'bulk' ? -150 : -100;
    } else insights.push({ tone: 'good', text: `${kgTxt}: right in the target band (${band}). Keep going.` });
    if (days < 14) suggestKcal = 0; // give water and glycogen 2 weeks to settle
    if (suggestKcal) suggestWhy = `${suggestKcal > 0 ? 'Add' : 'Take off'} ${Math.abs(suggestKcal)} kcal a day${np.phase === 'cut' && suggestKcal < 0 ? ' (or add ~3,000 steps a day)' : ''} to get back into the target band.`;
  }
  if (days < 14) insights.push({ tone: 'info', text: `Day ${days} of the phase: the first 1–2 weeks mostly show water and food volume, so judge the rate from week 3.` });
  if (avgKcal !== null) {
    const diff = avgKcal - macros.kcal;
    insights.push({ tone: Math.abs(diff) <= 150 ? 'good' : 'warn', text: `Logged intake averages ${avgKcal} kcal on ${kcalDays.length} days vs a ${macros.kcal} kcal target (${diff > 0 ? '+' : ''}${diff}).${kcalDays.length < days * 0.6 ? ' Log more days for a reliable read.' : ''}` });
  } else insights.push({ tone: 'info', text: 'Log food in the food log to compare intake with the target.' });
  if (protDays.length) {
    const share = proteinDaysHit / protDays.length;
    insights.push({ tone: share >= 0.8 ? 'good' : 'warn', text: `Protein target (${macros.protein} g) hit on ${proteinDaysHit} of ${protDays.length} logged days.${share < 0.8 ? ' In a ' + (np.phase === 'bulk' ? 'bulk' : np.phase === 'cut' ? 'cut' : 'recomp') + ' protein is the lever that decides muscle — front-load it at breakfast.' : ''}` });
  }
  if (np.phase !== 'maintain') {
    const need = np.phase === 'cut' ? 2 : 3;
    insights.push({
      tone: sessionsPerWeek >= need ? 'good' : 'warn',
      text: `${sessionsPerWeek} training sessions a week.${sessionsPerWeek < need ? ` A ${PHASE_LABEL[np.phase].toLowerCase()} needs at least ${need} hard sessions a week — the training is the signal that ${np.phase === 'cut' ? 'keeps' : 'builds'} muscle.` : ''}`,
    });
  }
  if (st.total >= 3) {
    const share = st.improved / st.total;
    insights.push({
      tone: share >= 0.6 ? 'good' : 'warn',
      text: `${st.improved}/${st.total} lifts holding or rising over 4 weeks.${np.phase === 'recomp' ? ' Strength going up with weight flat is the sign a recomp is working.' : np.phase === 'cut' && share < 0.6 ? ' Strength dropping in a cut can mean the deficit is too big.' : ''}`,
    });
  }

  // If intake is well off target, the target isn't the problem — hitting it is. Don't move the goalposts.
  if (suggestKcal !== 0 && avgKcal !== null && kcalDays.length >= days * 0.5) {
    const off = avgKcal - macros.kcal;
    if ((suggestKcal < 0 && off > 150) || (suggestKcal > 0 && off < -150)) {
      suggestKcal = 0;
      suggestWhy = null;
      insights.unshift({
        tone: 'warn',
        text: `You're eating about ${Math.abs(off)} kcal ${off > 0 ? 'above' : 'below'} the target, which explains the rate. Hit the current ${macros.kcal} kcal for 2 weeks before changing it.`,
      });
    }
  }

  const pathPerDay = startWeight ? (startWeight * rule.rate.aim) / 100 / 7 : 0;
  // Charts show at least 6 weeks so a new phase has its lead-in for context; the target path starts at the phase.
  const chartFrom = days < 42 ? (addDaysStr(today, -41) > ctx.firstDate ? addDaysStr(today, -41) : ctx.firstDate) : np.from;
  const series = dateRange(chartFrom, today).map((d) => {
    const n = ctx.nutrition.get(d);
    return {
      label: d.slice(8) + '/' + d.slice(5, 7),
      date: d,
      weight: bw.find((b) => b.date === d)?.weight ?? null,
      avg: avgOn(d),
      path: startWeight && d >= np.from ? Math.round((startWeight + pathPerDay * daysBetween(np.from, d)) * 10) / 10 : null,
      kcal: n?.calories ?? null,
      target: macros.kcal,
      protein: n?.entries ? Math.round(n.protein) : null,
      proteinTarget: macros.protein,
    };
  });

  return {
    days,
    startWeight,
    currentAvg,
    change: startWeight && currentAvg ? Math.round((currentAvg - startWeight) * 10) / 10 : null,
    ratePct,
    rateKg,
    avgKcal,
    kcalDays: kcalDays.length,
    proteinDaysHit,
    proteinDays: protDays.length,
    sessionsPerWeek,
    strength: { improved: st.improved, total: st.total },
    insights,
    suggestKcal,
    suggestWhy,
    series,
  };
}

/** Which phase suits you, from what's known (a suggestion only). */
export function suggestPhase(body: BodyStats | undefined, weight: number | null): { phase: BodyPhase; why: string } | null {
  if (!body || !weight) return null;
  const bmi = weight / (body.heightCm / 100) ** 2;
  const bf = body.bodyFatPct;
  const male = body.sex === 'male';
  if (bf != null) {
    if (bf >= (male ? 20 : 30)) return { phase: 'cut', why: `At ~${bf}% body fat a cut first makes later bulks leaner and more productive.` };
    if (bf <= (male ? 13 : 22)) return { phase: 'bulk', why: `At ~${bf}% body fat you're lean enough for a clean bulk.` };
    return { phase: 'recomp', why: `At ~${bf}% body fat a recomp (high protein, near maintenance, hard training) builds muscle and loses fat together.` };
  }
  if (bmi >= 27) return { phase: 'cut', why: `BMI ${bmi.toFixed(1)}: a cut is likely the best first phase (add a body-fat estimate for a better call).` };
  if (bmi < 21) return { phase: 'bulk', why: `BMI ${bmi.toFixed(1)}: a clean bulk is likely the best use of your training.` };
  return { phase: 'recomp', why: `BMI ${bmi.toFixed(1)}: a recomp suits most people here, especially returning lifters (add a body-fat estimate for a better call).` };
}
