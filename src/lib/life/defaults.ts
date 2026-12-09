import { db } from '@/lib/db';
import { todayStr } from '@/lib/id';
import type { GoalNode, GoalTier, LifeProfile, PaySettings, TallyDef } from './types';

export const TIER_LABELS: Record<GoalTier, string> = {
  vision: 'Destination (~2036)',
  y10: 'Phase 5 · Freedom (2033 onwards)',
  y5: 'Phases 3–4 · Foundation & Build (2027–2033)',
  y1: 'Phase 2 · Exit (March – September 2027)',
  d90: 'Phase 1 · Launch (now – March 2027)',
  month: 'This month',
  week: 'This week',
};

export const TIER_ORDER: GoalTier[] = ['vision', 'y10', 'y5', 'y1', 'd90', 'month', 'week'];

const g = (id: string, parentId: string | null, tier: GoalTier, title: string, domain: GoalNode['domain'] = null): GoalNode => ({
  id,
  parentId,
  tier,
  title,
  domain,
});

/** Starter goal tree. Every node is editable; it exists so every habit has something to connect to on day 1. */
export const DEFAULT_GOALS: GoalNode[] = [
  g('vision', null, 'vision', 'Freedom to work because I want to, not because I have to — with a strong body, strong relationships, valuable skills and financial independence.'),

  g('y10-fin', 'vision', 'y10', 'Financially independent: investment assets ≥ FI number. GT3 RS owned comfortably (if I still want it).', 'finance'),
  g('y10-career', 'vision', 'y10', 'Senior finance role or own advisory — skills that command a premium and give me options.', 'career'),
  g('y10-health', 'vision', 'y10', 'Strongest, leanest, pain-free version of myself — training is part of my identity.', 'fitness'),
  g('y10-rel', 'vision', 'y10', 'Deep, reliable relationships and time for the people who matter.', 'relationships'),

  g('y5-fin', 'y10-fin', 'y5', 'Investment assets ≥ 30% of FI number, zero consumer debt, 6+ month emergency fund.', 'finance'),
  g('y5-career', 'y10-career', 'y5', 'ACCA qualified; recognised for financial modelling and AI-enabled finance.', 'career'),
  g('y5-health', 'y10-health', 'y5', '5 years at ≥ 80% training consistency; key lifts at advanced standards.', 'fitness'),
  g('y5-rel', 'y10-rel', 'y5', 'A close circle I see every week; relationships never sacrificed for work.', 'relationships'),

  g('y1-fin', 'y5-fin', 'y1', 'Savings rate ≥ 20% every month; emergency fund complete; investing monthly on autopilot.', 'finance'),
  g('y1-career', 'y5-career', 'y1', 'Pass the next ACCA exams; ~200 deep-work hours; 3 portfolio-grade models.', 'career'),
  g('y1-health', 'y5-health', 'y1', 'Train ≥ 3x/week for 40+ weeks; average sleep ≥ 7h; protein 5+ days/week.', 'fitness'),
  g('y1-personal', 'vision', 'y1', 'Plan every working day and complete a weekly review every Sunday.', 'personal'),
  g('y1-rel', 'y5-rel', 'y1', 'Regular, scheduled time with family, partner and close friends.', 'relationships'),

  g('d90-fin', 'y1-fin', 'd90', 'Log 3 monthly snapshots; automate transfers to emergency fund and investments.', 'finance'),
  g('d90-career', 'y1-career', 'd90', '~40 focused study hours toward the next ACCA exam.', 'career'),
  g('d90-health', 'y1-health', 'd90', 'Reach Level 2: ≥ 85% adherence for 3 straight weeks.', 'fitness'),
  g('d90-personal', 'y1-personal', 'd90', '12 weekly reviews completed.', 'personal'),
  g('d90-rel', 'y1-rel', 'd90', 'See close friends/family at least once a week.', 'relationships'),

  g('month-1', 'd90-career', 'month', 'This month: ~13 study hours; 12+ training sessions; 1 finance snapshot.', null),
  g('week-1', 'month-1', 'week', 'This week: set in the Sunday review (your ONE focus).', null),
];

export function defaultProfile(): LifeProfile {
  const today = todayStr();
  return {
    id: 'life',
    level: 1,
    levelSince: today,
    levelHistory: [{ level: 1, from: today }],
    phase: 'build',
    phaseSince: today,
    startDate: today,
    currency: '£',
    proteinMinG: 140,
    proteinIdealG: 160,
    pausedHabits: [],
    fiAnnualSpend: null,
    withdrawalRate: 0.04,
    emergencyMonths: 6,
    savingsRateTarget: 0.2,
    investRateTarget: 0.15,
    gt3rs: {
      price: 230000,
      annualRunningCost: 12000,
      annualDepreciationPct: 0.05,
      expectedRealReturnPct: 0.05,
    },
    goals: DEFAULT_GOALS,
  };
}

export async function ensureLifeProfile(): Promise<void> {
  const existing = await db.lifeProfile.get('life');
  if (!existing) await db.lifeProfile.put(defaultProfile());
  // 180 g made most days look like failure; untouched profiles move to a 160 g stretch (140 g stays the target).
  else if (existing.proteinMinG === 140 && existing.proteinIdealG === 180) await db.lifeProfile.update('life', { proteinIdealG: 160 });
  await applyMigrations();
}

export const DEFAULT_SUPPLEMENTS = ['Vitamin D3 (10µg)', 'Creatine monohydrate (5g)'];

export function defaultPay(): PaySettings {
  return {
    rates: [{ from: '2026-01-01', gross: 14.45 }],
    paydayOffset: 2,
    paidSameMonth: true,
    recurring: [{ id: 'cyprus', label: 'Cyprus property build', amount: 1651, dayOfMonth: 1, kind: 'property' }],
    payslips: [],
    bankMonths: [],
  };
}

/**
 * One-off profile changes, each applied once (tracked in profile.migrations).
 * 'habits-2026-11': the November habit review — steps become track-only (13k/day when working), planning is
 * removed (calendar planning is automated; the app watches deep work and suggests bringing it back if it drops),
 * existing pauses stay (they're undated, so lifting them would rescore past weeks), and pay settings start with £14.45/h and the Cyprus transfer.
 */
async function applyMigrations(): Promise<void> {
  await migrateHabits();
  await migrateRoadmap();
}

/**
 * 'roadmap-2026-12': the goal tree becomes the 2026–2036 life roadmap (only if it is still the untouched starter
 * tree — an edited tree is kept, and the roadmap can be applied from the Goal tree page), plus tally counters.
 */
async function migrateRoadmap(): Promise<void> {
  const p = await db.lifeProfile.get('life');
  if (!p) return;
  const done = new Set(p.migrations ?? []);
  if (done.has('roadmap-2026-12')) return;
  await db.lifeProfile.update('life', {
    ...(isStarterTree(p.goals) ? { goals: roadmapGoals(todayStr()) } : {}),
    tallyDefs: p.tallyDefs ?? DEFAULT_TALLIES,
    migrations: [...done, 'roadmap-2026-12'],
  });
}

async function migrateHabits(): Promise<void> {
  const p = await db.lifeProfile.get('life');
  if (!p) return;
  const done = new Set(p.migrations ?? []);
  if (done.has('habits-2026-11')) return;
  const today = todayStr();
  const habitStatus = { ...(p.habitStatus ?? {}) };
  if (!habitStatus.steps) habitStatus.steps = { state: 'trackOnly', from: today };
  if (!habitStatus.plan) habitStatus.plan = { state: 'removed', from: today };
  // Supplements moved from Level 2 to Level 1: score it from today so past weeks keep their scores.
  const habitOverrides = { ...(p.habitOverrides ?? {}) };
  if (p.level < 2) habitOverrides.vitamins = { ...(habitOverrides.vitamins ?? {}), startDate: today };
  await db.lifeProfile.update('life', {
    habitStatus,
    habitOverrides,
    supplements: p.supplements ?? DEFAULT_SUPPLEMENTS,
    pay: p.pay ?? defaultPay(),
    migrations: [...done, 'habits-2026-11'],
  });
}

// ---------------------------------------------------------------------------
// Life roadmap 2026–2036 (from the roadmap document). Dates are planning estimates; phases move when gates do.
// ---------------------------------------------------------------------------

export const DEFAULT_TALLIES: TallyDef[] = [
  { id: 'applications', label: 'Job applications', unit: 'apps', target: 5, period: 'week' },
  { id: 'dadHours', label: "Dad's business accounts", unit: 'h', target: 4, period: 'week' },
  { id: 'freelanceHours', label: 'Freelance (Inventory Insights)', unit: 'h', target: 10, period: 'month', cap: true },
];

const ck = (id: string, text: string, due?: string) => ({ id, text, due, done: null });
const m = (key: GoalNode['metric'] extends infer T ? (T extends { key: infer K } ? K : never) : never, target: number, start: string, deadline: string, tally?: string) =>
  ({ key, target, start, deadline, ...(tally ? { tally } : {}) }) as NonNullable<GoalNode['metric']>;

export function roadmapGoals(today: string): GoalNode[] {
  const t = today;
  return [
    {
      id: 'vision',
      parentId: null,
      tier: 'vision',
      domain: null,
      due: '2036-12-31',
      title:
        'By ~2036: a chartered accountant who owns a practice that runs without me, with a property portfolio across several countries that funds travel and time — healthy throughout, no burnout years. Marker: an all-black GT3 RS bought from investment income.',
      metric: null,
    },
    // Phase 5 · Freedom
    { id: 'y10-career', parentId: 'vision', tier: 'y10', domain: 'career', due: '2034-12-31', metric: null, title: 'The practice runs on a manager and good systems; I hold the owner role (reviews, strategy, key clients).' },
    {
      id: 'y10-fin',
      parentId: 'vision',
      tier: 'y10',
      domain: 'finance',
      due: '2036-12-31',
      metric: null,
      title: 'Properties abroad, run by agents, fund travel. Passive income covers living costs. GT3 RS only when that holds and it is ≤ ~10% of net worth.',
    },
    { id: 'y10-health', parentId: 'vision', tier: 'y10', domain: 'fitness', due: '2036-12-31', metric: null, title: 'Strong, lean and pain-free — sustainable habits through every phase, no burnout years.' },
    { id: 'y10-rel', parentId: 'vision', tier: 'y10', domain: 'relationships', metric: null, title: 'Deep, reliable relationships and time for the people who matter.' },
    // Phases 3–4 · Foundation & Build
    {
      id: 'y5-career',
      parentId: 'y10-career',
      tier: 'y5',
      domain: 'career',
      due: '2033-12-31',
      metric: null,
      title: 'ACCA member (~2030) with a practising certificate; practice launched (part-time first), full-time only after 6 months of profit at salary level.',
      checklist: [
        ck('rot', 'Note which finance areas energise you in rotations (FP&A, tax, advisory, audit, practice)', '2028-09-30'),
        ck('pp', 'Plan 2–3 years in practice or a practice-facing role (needed for the practising certificate)', '2029-09-30'),
        ck('sp', 'ACCA Strategic Professional (new syllabus), employer-funded if possible', '2030-06-30'),
        ck('mem', 'ACCA membership', '2030-12-31'),
        ck('pc', 'Practising certificate (membership + practice experience + development programme)', '2031-12-31'),
        ck('launch', 'Launch the practice part-time (if contract allows): accounts, tax, VAT, payroll, advisory on monthly fees', '2032-06-30'),
      ],
    },
    {
      id: 'y5-fin',
      parentId: 'y10-fin',
      tier: 'y5',
      domain: 'finance',
      due: '2033-12-31',
      metric: null,
      title: 'Practice income covers my salary and I hold 2–3 properties (buy-to-let), with tax advice on the ownership structure first.',
      checklist: [
        ck('hold', 'Cyprus hold-or-sell decision after 12 months of real rent (net yield, equity, UK base need)', '2028-12-31'),
        ck('base', 'Own UK base: buy, or rent cheaply — depending on the Cyprus decision (watch the 5% surcharge)', '2029-12-31'),
        ck('p2', 'Property 2–3 funded by salary, practice and Cyprus equity', '2033-12-31'),
      ],
    },
    { id: 'y5-health', parentId: 'y10-health', tier: 'y5', domain: 'fitness', due: '2031-12-31', metric: null, title: '5 years at ≥ 80% training consistency; key lifts at advanced standards; no burnout year.' },
    { id: 'y5-rel', parentId: 'y10-rel', tier: 'y5', domain: 'relationships', metric: null, title: 'A close circle I see every week; relationships never sacrificed for work.' },
    // Phase 2 · Exit (12 months)
    {
      id: 'y1-career',
      parentId: 'y5-career',
      tier: 'y1',
      domain: 'career',
      due: '2027-09-30',
      metric: null,
      title: 'A finance role signed and started by September 2027 (job now if it meets my salary floor and supports ACCA, else a graduate scheme). Leave Lidl only with a signed contract and start date.',
      checklist: [
        ck('ac', 'Assessment centres (winter–spring): protect energy for them', '2027-04-30'),
        ck('sign', 'Signed finance contract with a confirmed start date', '2027-07-31'),
        ck('resign', 'Resign from Lidl (only after signing)', '2027-08-31'),
        ck('start', 'Start the finance role', '2027-09-30'),
      ],
    },
    {
      id: 'y1-acca',
      parentId: 'y5-career',
      tier: 'y1',
      domain: 'learning',
      due: '2027-06-30',
      title: 'ACCA AA (March) and TX (June 2027) sat before the syllabus change — June 2027 is the hard deadline.',
      metric: m('deepWorkHours', 250, t, '2027-06-15'),
      checklist: [
        ck('tx-start', 'Start TX study (~5 March)', '2027-03-08'),
        ck('tx-sit', 'Sit TX in June (last sitting on the current syllabus)', '2027-06-15'),
        ck('fallback', "If AA fails: resit AA or sit TX in June, not both (the other goes via the transition route)", '2027-06-15'),
      ],
    },
    {
      id: 'y1-fin',
      parentId: 'y5-fin',
      tier: 'y1',
      domain: 'finance',
      due: '2027-09-30',
      title: 'Cyprus handed over, let and stable; a cash buffer for completion costs; overseas rent on Self Assessment.',
      metric: m('snapshots', 10, t, '2027-09-30'),
      checklist: [
        ck('cy-date', 'Confirm Cyprus completion date and expected rent', '2027-01-09'),
        ck('cy-snag', 'Snagging and furnishing', '2027-08-31'),
        ck('cy-agent', 'Letting agent + short-term rental set up', '2027-09-30'),
        ck('sa', 'Register overseas rental income for UK Self Assessment', '2027-10-05'),
      ],
    },
    {
      id: 'y1-health',
      parentId: 'y5-health',
      tier: 'y1',
      domain: 'fitness',
      due: '2027-12-31',
      title: 'Health minimums every week: 3 full-body sessions (2 in a disrupted week), ~7.5 h sleep asleep by midnight, a daily sunlight walk, one reset day, one real break a year.',
      metric: m('trainingSessions', 130, t, addDays(t, 365)),
    },
    { id: 'y1-personal', parentId: 'vision', tier: 'y1', domain: 'personal', title: 'Weekly Sunday plan every week; roadmap review every quarter.', metric: m('weeklyReviews', 52, t, addDays(t, 365)) },
    { id: 'y1-rel', parentId: 'y5-rel', tier: 'y1', domain: 'relationships', title: 'Regular, scheduled time with family, partner and close friends.', metric: m('connectDays', 52, t, addDays(t, 365)) },
    // Phase 1 · Launch (90 days)
    {
      id: 'd90-job',
      parentId: 'y1-career',
      tier: 'd90',
      domain: 'career',
      due: '2027-03-06',
      title: 'Job search, two tracks: ~3 graduate-scheme + 2 immediate-role applications a week (Milton Keynes or remote). Offers or interviews in hand by early March.',
      metric: m('tally', 60, t, '2027-03-06', 'applications'),
      checklist: [
        ck('ten', '10+ graduate-scheme applications in (schemes fill on a rolling basis)', '2026-12-15'),
        ck('star', 'STAR bank ready: dad’s accounts work + property analysis stories', '2026-12-20'),
        ck('floor', 'Decide my salary floor (monthly living costs + Cyprus)', '2027-01-09'),
        ck('offers', 'Offers or interviews in hand', '2027-03-06'),
      ],
    },
    {
      id: 'd90-career',
      parentId: 'y1-acca',
      tier: 'd90',
      domain: 'learning',
      due: '2027-03-10',
      title: 'ACCA AA: learn the syllabus by 31 January, February on questions and mocks, sit in March (8+ study hours every week).',
      metric: m('deepWorkHours', 110, t, '2027-03-01'),
      checklist: [
        ck('exempt', 'Claim and pay exemptions in myACCA', '2026-12-31'),
        ck('transition', 'Email ACCA to confirm my transition position', '2026-12-31'),
        ck('sub', 'Pay the annual subscription (before 1 January)', '2026-12-31'),
        ck('enter', 'Enter AA at standard entry', '2027-01-31'),
        ck('learn', 'Finish learning AA', '2027-01-31'),
        ck('mocks', 'February: questions and mocks', '2027-02-28'),
        ck('sit', 'Sit AA', '2027-03-10'),
      ],
    },
    {
      id: 'd90-dad',
      parentId: 'y1-career',
      tier: 'd90',
      domain: 'career',
      due: '2027-03-06',
      title: "CV-grade accounting for Dad's business, ~4 h a week: month-end close, VAT, job costing, a cash-flow forecast.",
      metric: m('tally', 48, t, '2027-03-06', 'dadHours'),
      checklist: [ck('close', 'Month-end close done once end to end', '2027-01-15'), ck('vat', 'A VAT return prepared', '2027-02-07'), ck('cf', 'Cash-flow forecast built', '2027-02-28')],
    },
    {
      id: 'd90-fin',
      parentId: 'y1-fin',
      tier: 'd90',
      domain: 'finance',
      due: '2027-03-06',
      title: 'Build the Cyprus completion buffer; a monthly snapshot each month; freelance capped at ~10 h/month; Lidl stays at 45 h (it funds Cyprus).',
      metric: m('snapshots', 3, t, '2027-03-06'),
      checklist: [ck('domain', 'Practice groundwork: shortlist names and buy the domain (~15 min)', '2027-01-31')],
    },
    {
      id: 'd90-health',
      parentId: 'y1-health',
      tier: 'd90',
      domain: 'fitness',
      due: '2027-03-06',
      title: 'Health minimums hold through exam months: 3 sessions a week (2 if disrupted), asleep by midnight, daily sunlight walk, one reset day a week.',
      metric: m('trainingSessions', 33, t, '2027-03-06'),
    },
    { id: 'd90-personal', parentId: 'y1-personal', tier: 'd90', domain: 'personal', due: '2027-03-06', title: '12 Sunday reviews; top 3 priorities set every evening.', metric: m('weeklyReviews', 12, t, '2027-03-06') },
    { id: 'd90-rel', parentId: 'y1-rel', tier: 'd90', domain: 'relationships', due: '2027-03-06', title: 'See close friends/family at least once a week.', metric: m('connectDays', 13, t, '2027-03-06') },
    {
      id: 'month-1',
      parentId: 'd90-job',
      tier: 'month',
      domain: null,
      due: '2026-12-31',
      title: 'December: 10+ graduate-scheme applications by mid-month; ACCA exemptions and subscription paid before 1 January; ~35 h of AA study.',
      metric: null,
      checklist: [
        ck('q1', 'Answer: my exact salary floor', '2027-01-09'),
        ck('q2', 'Answer: Cyprus completion date and expected rent', '2027-01-09'),
        ck('q3', 'Answer: which finance areas I most want to try', '2027-01-09'),
        ck('q4', 'Answer: candidate niches for the future practice', '2027-01-09'),
      ],
    },
    { id: 'week-1', parentId: 'month-1', tier: 'week', domain: null, metric: null, title: 'This week: set in the Sunday review (your ONE focus) — plus a top 3 every day.' },
  ];
}

function addDays(d: string, n: number): string {
  const x = new Date(d + 'T12:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}

/** True when the goal tree is still the starter tree (safe to replace with the roadmap). */
export function isStarterTree(goals: GoalNode[]): boolean {
  const byId = new Map(DEFAULT_GOALS.map((g) => [g.id, g.title]));
  return goals.length === DEFAULT_GOALS.length && goals.every((g) => byId.get(g.id) === g.title);
}
