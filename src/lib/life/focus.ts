import { addDaysStr, weekStartOf, type LifeContext } from './engine';
import type { PriorityTag, TallyDef } from './types';

/** Roadmap priority order: a lower one never takes time from a higher one in the same week. */
export const TAGS: { id: PriorityTag; label: string }[] = [
  { id: 'health', label: 'Health' },
  { id: 'job', label: 'Job search' },
  { id: 'acca', label: 'ACCA' },
  { id: 'cyprus', label: 'Cyprus' },
  { id: 'dad', label: "Dad's accounts" },
  { id: 'freelance', label: 'Freelance' },
  { id: 'practice', label: 'Practice' },
  { id: 'other', label: 'Other' },
];
export const TAG_LABEL = Object.fromEntries(TAGS.map((t) => [t.id, t.label])) as Record<PriorityTag, string>;
export const rank = (t: PriorityTag) => TAGS.findIndex((x) => x.id === t);

/** Share of priorities completed over the last 7 days (null without any). */
export function topThreeRate(ctx: LifeContext): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const ps = ctx.profile.priorities?.[addDaysStr(ctx.today, -i)] ?? [];
    total += ps.length;
    done += ps.filter((p) => p.done).length;
  }
  return { done, total };
}


/** A tally's total for the current week (Mon–Sun) or month. */
export function tallyPeriod(ctx: LifeContext, def: TallyDef): number {
  const t = ctx.profile.tallies?.[def.id] ?? {};
  const start = def.period === 'week' ? weekStartOf(ctx.today) : `${ctx.today.slice(0, 7)}-01`;
  return Math.round(Object.entries(t).reduce((a, [d, v]) => (d >= start && d <= ctx.today ? a + v : a), 0) * 10) / 10;
}
