import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addMonths, format, parseISO } from 'date-fns';
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react';
import { TopBar } from '@/components/layout/TopBar';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useToast } from '@/components/ui/Toaster';
import { Stat } from '@/components/life/Visuals';
import { useLife } from '@/lib/life/useLife';
import { setDayFields } from '@/lib/life/logs';
import { bankSpend, budgetFor } from '@/lib/life/budget';
import { grossFor, paidHours, takeHomeRatio } from '@/lib/life/earnings';
import type { LifeContext } from '@/lib/life/engine';
import { cn } from '@/lib/cn';

const gbp = (x: number) => `£${x.toLocaleString(undefined, { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const shiftMonth = (m: string, n: number) => format(addMonths(parseISO(`${m}-01`), n), 'yyyy-MM');
const dayLabel = (d: string) => format(parseISO(d), 'EEE d MMM');

/** Spending and work-hours logs: every entry by date, editable, in one place away from the check-in. */
export default function Logs() {
  const ctx = useLife();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'work' ? 'work' : 'spending';
  const [month, setMonth] = useState<string | null>(null);
  if (!ctx) return null;
  const m = month ?? ctx.today.slice(0, 7);
  const canNext = m < ctx.today.slice(0, 7);

  return (
    <div className="animate-fade-in">
      <TopBar title="Spending & work log" back />
      <div className="px-4 pt-3 pb-24 flex flex-col gap-3">
        <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
          <TabsList className="w-full grid grid-cols-2 mb-3">
            <TabsTrigger value="spending">Spending</TabsTrigger>
            <TabsTrigger value="work">Work hours</TabsTrigger>
          </TabsList>
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => setMonth(shiftMonth(m, -1))} className="h-9 w-9 flex items-center justify-center rounded-lg text-base-300 hover:bg-base-800" aria-label="Previous month">
              <ChevronLeft size={20} />
            </button>
            <p className="text-sm font-semibold text-base-100">{format(parseISO(`${m}-01`), 'MMMM yyyy')}</p>
            <button onClick={() => canNext && setMonth(shiftMonth(m, 1))} disabled={!canNext} className="h-9 w-9 flex items-center justify-center rounded-lg text-base-300 hover:bg-base-800 disabled:opacity-30" aria-label="Next month">
              <ChevronRight size={20} />
            </button>
          </div>
          <TabsContent value="spending">
            <SpendingLog ctx={ctx} month={m} />
          </TabsContent>
          <TabsContent value="work">
            <WorkLog ctx={ctx} month={m} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Spending
// ---------------------------------------------------------------------------

interface SpendRow {
  date: string;
  kind: 'day' | 'week';
  amount: number;
}

function SpendingLog({ ctx, month }: { ctx: LifeContext; month: string }) {
  const toast = useToast();
  const rows = useMemo<SpendRow[]>(
    () =>
      ctx.checkins
        .filter((c) => c.date.startsWith(month))
        .flatMap((c) => [
          ...(c.spentToday != null ? [{ date: c.date, kind: 'day' as const, amount: c.spentToday }] : []),
          ...(c.spentWeek != null ? [{ date: c.date, kind: 'week' as const, amount: c.spentWeek }] : []),
        ])
        .sort((a, b) => b.date.localeCompare(a.date)),
    [ctx.checkins, month],
  );
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const budget = budgetFor(ctx.finance, month, ctx.profile.pay).amount;
  const bank = bankSpend(ctx.profile.pay?.bankMonths ?? [], month);
  const [editing, setEditing] = useState<string | null>(null);

  async function save(r: SpendRow, amount: number | null) {
    await setDayFields(r.date, r.kind === 'day' ? { spentToday: amount } : { spentWeek: amount });
    setEditing(null);
    toast(amount === null ? 'Entry deleted' : 'Entry updated');
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Tracked" value={gbp(Math.round(total))} sub={`${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}`} />
        <Stat label="Budget" value={budget === null ? '—' : gbp(Math.round(budget))} sub="variable" />
        <Stat label="Variance" value={budget === null ? '—' : `${total > budget ? '+' : '−'}${gbp(Math.round(Math.abs(total - budget)))}`} sub={budget === null ? '' : total > budget ? 'over' : 'left'} />
      </div>
      {bank !== null && <p className="text-[11px] text-base-400">Bank statement for this month: {gbp(Math.round(bank))} spent.</p>}

      <AddSpend ctx={ctx} month={month} onAdded={() => toast('Spending added')} />

      <Card className="divide-y divide-base-800">
        {rows.length === 0 && <p className="p-4 text-sm text-base-500">No spending logged this month.</p>}
        {rows.map((r) => {
          const key = `${r.date}-${r.kind}`;
          return editing === key ? (
            <EditAmount key={key} label={`${dayLabel(r.date)} · ${r.kind === 'day' ? 'day' : 'week total'}`} initial={r.amount} onSave={(v) => save(r, v)} onCancel={() => setEditing(null)} onDelete={() => save(r, null)} prefix="£" />
          ) : (
            <button key={key} onClick={() => setEditing(key)} className="w-full flex items-center justify-between px-4 py-3 text-left active:bg-base-850">
              <span>
                <span className="text-sm text-base-100">{dayLabel(r.date)}</span>
                {r.kind === 'week' && <span className="text-[11px] text-info ml-2">week total</span>}
              </span>
              <span className="flex items-center gap-2 text-sm text-base-50 tabular-nums">
                {gbp(r.amount)} <Pencil size={13} className="text-base-500" />
              </span>
            </button>
          );
        })}
      </Card>
      <p className="text-[11px] text-base-500">Variable spending only (food, fuel, shopping). Direct debits are counted automatically from Fixed bills.</p>
    </div>
  );
}

function AddSpend({ ctx, month, onAdded }: { ctx: LifeContext; month: string; onAdded: () => void }) {
  const defDate = ctx.today.startsWith(month) ? ctx.today : `${month}-01`;
  const [f, setF] = useState({ date: defDate, amount: '', kind: 'day' as 'day' | 'week' });
  const date = f.date.startsWith(month) ? f.date : defDate;
  const existing = ctx.checkins.find((c) => c.date === date);
  const current = f.kind === 'day' ? existing?.spentToday : existing?.spentWeek;
  async function add() {
    const v = Number(f.amount);
    // Adding to a day that already has an amount adds to it (two shops on one day).
    await setDayFields(date, f.kind === 'day' ? { spentToday: Math.round(((current ?? 0) + v) * 100) / 100 } : { spentWeek: v });
    setF({ ...f, amount: '' });
    onAdded();
  }
  return (
    <Card className="p-3 flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <Input type="date" value={date} min={`${month}-01`} max={ctx.today} onChange={(e) => setF({ ...f, date: e.target.value })} aria-label="Date" />
        <Input type="number" inputMode="decimal" placeholder="£" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} aria-label="Amount" />
      </div>
      <div className="flex items-center gap-2">
        {(['day', 'week'] as const).map((k) => (
          <button key={k} onClick={() => setF({ ...f, kind: k })} className={cn('h-8 px-3 rounded-lg text-xs font-semibold border', f.kind === k ? 'bg-accent text-base-950 border-accent' : 'bg-base-850 text-base-300 border-base-700')}>
            {k === 'day' ? 'Day' : 'Week total'}
          </button>
        ))}
        <Button size="sm" className="ml-auto" disabled={!(Number(f.amount) > 0)} onClick={add}>
          <Plus size={14} /> Add
        </Button>
      </div>
      {current != null && f.kind === 'day' && <p className="text-[11px] text-base-500">{dayLabel(date)} already has {gbp(current)} — this adds to it.</p>}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Work hours
// ---------------------------------------------------------------------------

function WorkLog({ ctx, month }: { ctx: LifeContext; month: string }) {
  const toast = useToast();
  const pay = ctx.profile.pay;
  const days = useMemo(() => ctx.checkins.filter((c) => c.date.startsWith(month) && (c.workHours ?? 0) > 0).sort((a, b) => b.date.localeCompare(a.date)), [ctx.checkins, month]);
  const hours = days.reduce((a, c) => a + paidHours(pay, c.workHours), 0);
  const gross = days.reduce((a, c) => a + grossFor(pay, c), 0);
  const ratio = takeHomeRatio(pay).ratio;
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Hours" value={hours.toFixed(1)} sub={`${days.length} days`} />
        <Stat label="Gross" value={gbp(Math.round(gross))} />
        <Stat label="Take-home" value={gbp(Math.round(gross * ratio))} sub={`est. ${Math.round(ratio * 100)}%`} />
      </div>

      <AddWork ctx={ctx} month={month} onAdded={() => toast('Hours saved')} />

      <Card className="divide-y divide-base-800">
        {days.length === 0 && <p className="p-4 text-sm text-base-500">No work hours logged this month.</p>}
        {days.map((c) =>
          editing === c.date ? (
            <EditWork
              key={c.date}
              label={dayLabel(c.date)}
              hours={c.workHours ?? 0}
              multiplier={c.rateMultiplier ?? 1}
              onCancel={() => setEditing(null)}
              onSave={async (h, mult) => {
                await setDayFields(c.date, { workHours: h, rateMultiplier: mult === 1 ? undefined : mult });
                setEditing(null);
                toast('Hours updated');
              }}
              onDelete={async () => {
                await setDayFields(c.date, { workHours: null, rateMultiplier: undefined });
                setEditing(null);
                toast('Hours removed');
              }}
            />
          ) : (
            <button key={c.date} onClick={() => setEditing(c.date)} className="w-full flex items-center justify-between px-4 py-3 text-left active:bg-base-850">
              <span>
                <span className="text-sm text-base-100">{dayLabel(c.date)}</span>
                {(c.rateMultiplier ?? 1) !== 1 && <span className="text-[11px] text-warn ml-2">{c.rateMultiplier}× rate</span>}
              </span>
              <span className="flex items-center gap-3 text-sm tabular-nums">
                <span className="text-base-50">{c.workHours}h</span>
                <span className="text-base-400 text-xs">{gbp(grossFor(pay, c))}</span>
                <Pencil size={13} className="text-base-500" />
              </span>
            </button>
          ),
        )}
      </Card>
      {(pay?.unpaidBreakMin ?? 0) > 0 && <p className="text-[11px] text-base-500">Your {pay!.unpaidBreakMin}-min unpaid break is taken off shifts over 6 h when working out pay.</p>}
    </div>
  );
}

function AddWork({ ctx, month, onAdded }: { ctx: LifeContext; month: string; onAdded: () => void }) {
  const defDate = ctx.today.startsWith(month) ? ctx.today : `${month}-01`;
  const [f, setF] = useState({ date: defDate, hours: '', mult: 1 });
  const date = f.date.startsWith(month) ? f.date : defDate;
  const existing = ctx.checkins.find((c) => c.date === date)?.workHours;
  return (
    <Card className="p-3 flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <Input type="date" value={date} min={`${month}-01`} max={ctx.today} onChange={(e) => setF({ ...f, date: e.target.value })} aria-label="Date worked" />
        <Input type="number" inputMode="decimal" placeholder="hours" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} aria-label="Hours" />
      </div>
      <div className="flex items-center gap-1.5">
        {[1, 1.5, 2].map((x) => (
          <button key={x} onClick={() => setF({ ...f, mult: x })} className={cn('h-8 px-2.5 rounded-lg text-xs font-semibold border', f.mult === x ? 'bg-accent text-base-950 border-accent' : 'bg-base-850 text-base-300 border-base-700')}>
            {x}×
          </button>
        ))}
        <Button
          size="sm"
          className="ml-auto"
          disabled={!(Number(f.hours) > 0 && Number(f.hours) <= 24)}
          onClick={async () => {
            await setDayFields(date, { workHours: Number(f.hours), rateMultiplier: f.mult === 1 ? undefined : f.mult });
            setF({ ...f, hours: '' });
            onAdded();
          }}
        >
          <Plus size={14} /> Add hours
        </Button>
      </div>
      {existing ? <p className="text-[11px] text-base-500">{dayLabel(date)} already has {existing}h — saving replaces it.</p> : null}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Inline editors
// ---------------------------------------------------------------------------

function EditAmount({ label, initial, prefix, onSave, onCancel, onDelete }: { label: string; initial: number; prefix: string; onSave: (v: number) => void; onCancel: () => void; onDelete: () => void }) {
  const [v, setV] = useState(String(initial));
  return (
    <div className="px-4 py-3 flex flex-col gap-2 bg-base-850/50">
      <p className="text-xs text-base-300">{label}</p>
      <div className="flex items-center gap-2">
        <span className="text-sm text-base-400">{prefix}</span>
        <Input type="number" inputMode="decimal" autoFocus value={v} onChange={(e) => setV(e.target.value)} aria-label="Amount" />
        <IconBtn label="Save" onClick={() => Number(v) >= 0 && v.trim() !== '' && onSave(Number(v))} accent>
          <Check size={16} />
        </IconBtn>
        <IconBtn label="Cancel" onClick={onCancel}>
          <X size={16} />
        </IconBtn>
        <IconBtn label="Delete entry" onClick={() => confirm('Delete this entry?') && onDelete()} danger>
          <Trash2 size={15} />
        </IconBtn>
      </div>
    </div>
  );
}

function EditWork({ label, hours, multiplier, onSave, onCancel, onDelete }: { label: string; hours: number; multiplier: number; onSave: (h: number, m: number) => void; onCancel: () => void; onDelete: () => void }) {
  const [h, setH] = useState(String(hours));
  const [mult, setMult] = useState(multiplier);
  return (
    <div className="px-4 py-3 flex flex-col gap-2 bg-base-850/50">
      <p className="text-xs text-base-300">{label}</p>
      <div className="flex items-center gap-2">
        <Input type="number" inputMode="decimal" autoFocus value={h} onChange={(e) => setH(e.target.value)} aria-label="Hours" />
        <span className="text-sm text-base-400">h</span>
        <IconBtn label="Save" onClick={() => Number(h) > 0 && Number(h) <= 24 && onSave(Number(h), mult)} accent>
          <Check size={16} />
        </IconBtn>
        <IconBtn label="Cancel" onClick={onCancel}>
          <X size={16} />
        </IconBtn>
        <IconBtn label="Delete hours" onClick={() => confirm('Remove the hours for this day?') && onDelete()} danger>
          <Trash2 size={15} />
        </IconBtn>
      </div>
      <div className="flex gap-1.5">
        {[1, 1.5, 2].map((x) => (
          <button key={x} onClick={() => setMult(x)} className={cn('h-7 px-2.5 rounded-lg text-xs font-semibold border', mult === x ? 'bg-accent text-base-950 border-accent' : 'bg-base-850 text-base-300 border-base-700')}>
            {x}×
          </button>
        ))}
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, children, accent, danger }: { label: string; onClick: () => void; children: React.ReactNode; accent?: boolean; danger?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} className={cn('h-11 w-11 shrink-0 rounded-xl flex items-center justify-center border', accent ? 'bg-accent text-base-950 border-accent' : danger ? 'border-base-700 text-danger' : 'border-base-700 text-base-300')}>
      {children}
    </button>
  );
}
