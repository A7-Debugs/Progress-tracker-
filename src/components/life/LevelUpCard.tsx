import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { CheckCircle2, ChevronRight, CircleDashed, XCircle } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Collapsible } from '@/components/life/Visuals';
import { BUILTIN_HABITS, LEVELS } from '@/lib/life/habits';
import { LEVEL_UP_RULES, levelUpOutlook } from '@/lib/life/progression';
import type { LifeContext } from '@/lib/life/engine';
import { cn } from '@/lib/cn';

/** The one place that answers "am I going to level up, and when?" */
export function LevelUpCard({ ctx }: { ctx: LifeContext }) {
  const navigate = useNavigate();
  const o = useMemo(() => levelUpOutlook(ctx), [ctx]);
  if (!o.nextLevel) return null;
  const next = LEVELS[o.nextLevel - 1];
  const unlocks = BUILTIN_HABITS.filter((h) => h.unlock === o.nextLevel && h.id !== 'calories');
  const tone = o.status === 'ready' ? 'text-accent' : o.status === 'possible' ? 'text-info' : 'text-warn';
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-base-400">
          Level {ctx.profile.level} → {o.nextLevel} · {next.name}
        </p>
        <button onClick={() => navigate('/system')} className="text-[11px] text-accent flex items-center">
          All levels <ChevronRight size={12} />
        </button>
      </div>
      <p className={cn('text-sm font-semibold mt-1.5', tone)}>{o.summary}</p>
      <p className="text-[11px] text-base-500 mt-1">
        The rule: 3 weeks in a row, each ≥ {LEVEL_UP_RULES.eachWeekMin}% habits and recovery ≥ {LEVEL_UP_RULES.recoveryMin}, averaging ≥ {LEVEL_UP_RULES.meanMin}%.
      </p>

      <div className="mt-3 grid grid-cols-4 gap-1.5">
        {[...o.weeks].reverse().map((w) => (
          <div key={w.start} className={cn('rounded-xl border p-2 text-center', w.ok ? 'border-accent/40 bg-accent-bg/30' : 'border-warn/40 bg-warn/5')}>
            <p className="text-[10px] text-base-400">w/c {format(parseISO(w.start), 'd MMM')}</p>
            <p className="text-sm font-bold text-base-50 tabular-nums">{w.adherence ?? '—'}%</p>
            <p className="text-[10px] text-base-400">rec {w.recovery ?? '—'}</p>
            {w.ok ? <CheckCircle2 size={13} className="text-accent mx-auto mt-0.5" aria-label="qualifies" /> : <XCircle size={13} className="text-warn mx-auto mt-0.5" aria-label="doesn't qualify" />}
          </div>
        ))}
        <div className="rounded-xl border border-dashed border-base-600 p-2 text-center">
          <p className="text-[10px] text-base-400">This week</p>
          <p className="text-sm font-bold text-base-50 tabular-nums">{o.current.adherence ?? '—'}%</p>
          <p className="text-[10px] text-base-400">rec {o.current.recovery ?? '—'}</p>
          <CircleDashed size={13} className="text-base-400 mx-auto mt-0.5" aria-label="in progress" />
        </div>
      </div>
      {o.weeks.some((w) => !w.ok) && (
        <p className="text-[11px] text-base-400 mt-2">
          Holding it back: {o.weeks.filter((w) => !w.ok).map((w) => `w/c ${format(parseISO(w.start), 'd MMM')} — ${w.why}`).join('; ')}. Older weeks drop out as new ones complete.
        </p>
      )}

      <div className="mt-3">
        <Collapsible title={`What Level ${o.nextLevel} brings`}>
          <p className="text-xs text-base-300">{next.summary}</p>
          {unlocks.length > 0 && <p className="text-xs text-base-400 mt-1.5">Unlocks: {unlocks.map((h) => `${h.name}${h.optional ? ' (optional)' : ''}`).join(', ')}.</p>}
        </Collapsible>
      </div>
    </Card>
  );
}
