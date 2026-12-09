import { Minus, Plus } from 'lucide-react';
import { db } from '@/lib/db';
import { Card } from '@/components/ui/Card';
import { tallyPeriod } from '@/lib/life/focus';
import type { LifeContext } from '@/lib/life/engine';
import type { TallyDef } from '@/lib/life/types';
import { cn } from '@/lib/cn';

/** One-tap counters for roadmap work that isn't a daily habit: applications sent, hours on Dad's accounts, freelance hours. */
export function Tallies({ ctx }: { ctx: LifeContext }) {
  const defs = ctx.profile.tallyDefs ?? [];
  if (!defs.length) return null;
  const step = (d: TallyDef) => (d.unit === 'h' ? 0.5 : 1);
  async function bump(d: TallyDef, by: number) {
    const all = { ...(ctx.profile.tallies ?? {}) };
    const day = { ...(all[d.id] ?? {}) };
    day[ctx.today] = Math.max(0, Math.round(((day[ctx.today] ?? 0) + by) * 10) / 10);
    all[d.id] = day;
    await db.lifeProfile.update('life', { tallies: all });
  }
  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-base-400 mb-2">Roadmap counters</p>
      <div className="flex flex-col gap-2.5">
        {defs.map((d) => {
          const v = tallyPeriod(ctx, d);
          const today = ctx.profile.tallies?.[d.id]?.[ctx.today] ?? 0;
          const pct = Math.min(1, v / Math.max(1, d.target));
          const over = d.cap && v > d.target;
          return (
            <div key={d.id} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm text-base-100 truncate">{d.label}</p>
                  <p className={cn('text-xs tabular-nums shrink-0', over ? 'text-warn' : 'text-base-300')}>
                    {v}/{d.target}
                    {d.unit === 'h' ? 'h' : ''} {d.cap ? 'cap' : ''} this {d.period}
                  </p>
                </div>
                <div className="h-1.5 mt-1 rounded-full bg-base-800 overflow-hidden" role="progressbar" aria-label={`${d.label} this ${d.period}`} aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className={cn('h-full rounded-full', over ? 'bg-warn' : d.cap ? 'bg-info' : 'bg-accent')} style={{ width: `${pct * 100}%` }} />
                </div>
                {today > 0 && <p className="text-[10px] text-base-500 mt-0.5">+{today} today</p>}
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => bump(d, -step(d))} disabled={today <= 0} className="h-9 w-9 rounded-lg bg-base-850 border border-base-700 text-base-300 flex items-center justify-center disabled:opacity-30" aria-label={`Remove ${step(d)} from ${d.label} today`}>
                  <Minus size={14} />
                </button>
                <button onClick={() => bump(d, step(d))} className="h-9 w-9 rounded-lg bg-accent text-base-950 flex items-center justify-center" aria-label={`Add ${step(d)} to ${d.label} today`}>
                  <Plus size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-[10px] text-base-500 mt-2">Applications and Dad's accounts feed your 90-day goals; freelance is capped at ~10 h a month by the roadmap.</p>
    </Card>
  );
}
