import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { db } from '@/lib/db';
import { newId } from '@/lib/id';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { addDaysStr, type LifeContext } from '@/lib/life/engine';
import type { Priority, PriorityTag } from '@/lib/life/types';
import { TAGS, TAG_LABEL, rank, topThreeRate } from '@/lib/life/focus';
import { cn } from '@/lib/cn';

/**
 * The signal: three things that move the roadmap, set the evening before (that counts as "Plan tomorrow") and
 * ticked off today. Everything else is noise.
 */
export function TopThree({ ctx }: { ctx: LifeContext }) {
  const evening = new Date().getHours() >= 17;
  const [day, setDay] = useState<'today' | 'tomorrow'>(evening ? 'tomorrow' : 'today');
  const date = day === 'today' ? ctx.today : addDaysStr(ctx.today, 1);
  const list = [...(ctx.profile.priorities?.[date] ?? [])].sort((a, b) => rank(a.tag) - rank(b.tag));
  const todayList = ctx.profile.priorities?.[ctx.today] ?? [];
  const [text, setText] = useState('');
  const [tag, setTag] = useState<PriorityTag>('job');
  const rate = topThreeRate(ctx);

  const write = (d: string, ps: Priority[]) => {
    const all = { ...(ctx.profile.priorities ?? {}), [d]: ps };
    // Keep ~4 months of history.
    const cutoff = addDaysStr(ctx.today, -120);
    for (const k of Object.keys(all)) if (k < cutoff) delete all[k];
    return db.lifeProfile.update('life', { priorities: all });
  };
  const add = () => {
    if (!text.trim() || list.length >= 3) return;
    write(date, [...list, { id: newId(), text: text.trim(), tag, done: false }]);
    setText('');
  };

  return (
    <Card className="p-4 border-accent/30">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-accent">Top 3 · signal over noise</p>
        <div className="flex rounded-lg bg-base-850 border border-base-700 p-0.5" role="tablist" aria-label="Which day">
          {(['today', 'tomorrow'] as const).map((d) => (
            <button key={d} role="tab" aria-selected={day === d} onClick={() => setDay(d)} className={cn('h-7 px-2.5 rounded-md text-[11px] font-semibold', day === d ? 'bg-accent text-base-950' : 'text-base-400')}>
              {d === 'today' ? `Today${todayList.length ? ` ${todayList.filter((p) => p.done).length}/${todayList.length}` : ''}` : 'Tomorrow'}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex flex-col gap-1.5">
        {list.map((p) => (
          <div key={p.id} className="flex items-center gap-2.5">
            <button
              onClick={() => write(date, list.map((x) => (x.id === p.id ? { ...x, done: !x.done } : x)))}
              className={cn('h-7 w-7 rounded-lg border flex items-center justify-center shrink-0', p.done ? 'bg-accent border-accent text-base-950' : 'border-base-600 text-transparent')}
              aria-label={p.done ? `Mark "${p.text}" not done` : `Mark "${p.text}" done`}
            >
              <Check size={15} />
            </button>
            <div className="min-w-0 flex-1">
              <p className={cn('text-sm leading-snug', p.done ? 'text-base-500 line-through' : 'text-base-50')}>{p.text}</p>
              <p className="text-[10px] text-base-500">{TAG_LABEL[p.tag]}</p>
            </div>
            <button onClick={() => write(date, list.filter((x) => x.id !== p.id))} className="h-7 w-7 flex items-center justify-center text-base-500" aria-label={`Remove "${p.text}"`}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>

      {list.length < 3 && (
        <div className="mt-2.5 flex flex-col gap-2">
          <div className="flex gap-2">
            <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={list.length === 0 ? (day === 'today' ? 'What must get done today?' : "Tomorrow's most important thing") : `Priority ${list.length + 1}`} aria-label="New priority" />
            <button onClick={add} disabled={!text.trim()} className="h-11 w-11 shrink-0 rounded-xl bg-accent text-base-950 flex items-center justify-center disabled:opacity-40" aria-label="Add priority">
              <Plus size={18} />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Roadmap area">
            {TAGS.map((t) => (
              <button key={t.id} role="radio" aria-checked={tag === t.id} onClick={() => setTag(t.id)} className={cn('h-7 px-2.5 rounded-full text-[11px] border', tag === t.id ? 'bg-base-100 text-base-950 border-base-100' : 'bg-base-850 text-base-400 border-base-700')}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="text-[11px] text-base-500 mt-2.5">
        {day === 'tomorrow' ? "Setting tomorrow's top 3 ticks Plan tomorrow automatically. " : ''}
        {rate.total ? `Last 7 days: ${rate.done}/${rate.total} done (${Math.round((rate.done / rate.total) * 100)}%).` : 'Areas are in roadmap order — a lower one never takes time from a higher one.'}
      </p>
    </Card>
  );
}
