import { useMemo, useRef, useState } from 'react';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import { FileUp, Plus, Receipt, Trash2 } from 'lucide-react';
import { db } from '@/lib/db';
import { newId } from '@/lib/id';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Dialog } from '@/components/ui/Dialog';
import { Switch } from '@/components/ui/Switch';
import { useToast } from '@/components/ui/Toaster';
import { Collapsible, SectionTitle, Stat, TrendBars } from '@/components/life/Visuals';
import { COLORS, SERIES } from '@/components/life/colors';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { defaultPay } from '@/lib/life/defaults';
import { estimateNet, fixedBills, grossFor, hoursOfWork, monthEarnings, paidHours, payday, payReceived, projectMonth, rateOn, savingTransfers, takeHomeRatio, typicalMonthlyGross } from '@/lib/life/earnings';
import { monthPlan, varianceHistory, type MonthPlan, type Variance } from '@/lib/life/budget';
import { importStatement, type ImportResult } from '@/lib/life/bankImport';
import { ASSET_KEYS, ASSET_LABELS, assetFor } from '@/lib/life/assets';
import type { LifeContext } from '@/lib/life/engine';
import type { AssetKey, BankMonth, PaySettings, Payslip, RecurringTransfer } from '@/lib/life/types';

const gbp = (x: number) => `£${Math.round(x).toLocaleString()}`;
const gbp2 = (x: number) => `£${x.toFixed(2)}`;

export function Earnings({ ctx }: { ctx: LifeContext }) {
  const pay = ctx.profile.pay ?? defaultPay();
  const toast = useToast();
  const [slipOpen, setSlipOpen] = useState(false);
  const [preview, setPreview] = useState<ImportResult[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const save = (patch: Partial<PaySettings>) => db.lifeProfile.update('life', { pay: { ...pay, ...patch } });

  const d = useMemo(() => {
    const month = ctx.today.slice(0, 7);
    const today = ctx.checkins.find((c) => c.date === ctx.today);
    const weeks = Array.from({ length: 8 }, (_, i) => {
      const ws = startOfWeek(addDays(parseISO(ctx.today), -7 * (7 - i)), {
        weekStartsOn: 1,
      });
      const days = ctx.checkins.filter((c) => {
        const t = parseISO(c.date).getTime();
        return t >= ws.getTime() && t < addDays(ws, 7).getTime();
      });
      const hours = days.reduce((a, c) => a + paidHours(pay, c.workHours), 0);
      const gross = days.reduce((a, c) => a + grossFor(pay, c), 0);
      return {
        label: format(ws, 'd MMM'),
        hours: Math.round(hours * 10) / 10,
        net: Math.round(gross * takeHomeRatio(pay).ratio),
      };
    });
    const withHours = weeks.filter((w) => w.hours > 0);
    return {
      month,
      thisMonth: monthEarnings(pay, ctx.checkins, month),
      proj: projectMonth(pay, ctx.checkins, ctx.today),
      plan: monthPlan(pay, ctx.checkins, ctx.finance, month, ctx.today),
      nextPay: payReceived(pay, ctx.checkins, ctx.today > payday(month, pay.paydayOffset) ? format(addDays(parseISO(`${month}-28`), 7), 'yyyy-MM') : month, ctx.today),
      history: varianceHistory(pay, ctx.checkins, ctx.finance, ctx.today).map((v) => ({
        label: format(parseISO(`${v.month}-01`), 'MMM'),
        budget: v.budget === null ? null : Math.round(v.budget),
        actual: Math.round(v.complete ? v.actual : v.projected),
        v,
      })),
      pendingBank: varianceHistory(pay, ctx.checkins, ctx.finance, ctx.today, 12).filter((v) => v.bankPending !== null),
      todayGross: today ? grossFor(pay, today) : 0,
      todayHours: today ? paidHours(pay, today.workHours) : 0,
      payday: payday(month, pay.paydayOffset),
      ratio: takeHomeRatio(pay),
      weeks,
      avgWeekHours: withHours.length ? withHours.reduce((a, w) => a + w.hours, 0) / withHours.length : null,
    };
  }, [ctx, pay]);

  const rate = rateOn(pay, ctx.today);
  const netHour = rate * d.ratio.ratio;

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const results: ImportResult[] = [];
    for (const f of Array.from(files)) {
      try {
        results.push(importStatement(await f.text(), pay.recurring));
      } catch (e) {
        toast(`${f.name}: ${(e as Error).message}`, 'warn');
      }
    }
    if (fileRef.current) fileRef.current.value = '';
    if (results.length) setPreview(results);
  }

  async function applyImport() {
    const incoming = preview!.flatMap((r) => r.months);
    const ids = new Set(incoming.map((m) => m.id));
    await save({
      bankMonths: [...pay.bankMonths.filter((m) => !ids.has(m.id)), ...incoming].sort((a, b) => a.month.localeCompare(b.month)),
    });
    setPreview(null);
    toast(`Imported ${incoming.length} month${incoming.length === 1 ? '' : 's'} of spending totals`);
  }

  return (
    <>
      <SectionTitle>Earnings · {format(parseISO(`${d.month}-01`), 'MMMM')}</SectionTitle>
      <Card className="p-4">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Hours" value={d.thisMonth.hours.toFixed(1)} sub={`${d.thisMonth.daysWorked} days`} />
          <Stat label="Gross" value={gbp(d.thisMonth.gross)} sub={`£${rate.toFixed(2)}/h`} />
          <Stat label="Take-home" value={gbp(d.thisMonth.net)} sub={d.thisMonth.payslip ? 'payslip' : `est. ${Math.round(d.ratio.ratio * 100)}%`} />
        </div>
        <p className="text-xs text-base-300 mt-3">
          Today: {d.todayHours ? `${d.todayHours}h → ${gbp2(d.todayGross)} gross (~${gbp2(d.todayGross * d.ratio.ratio)} take-home)` : 'no hours logged yet'}
        </p>
        <p className="text-xs text-base-300 mt-1">
          {pay.paidSameMonth ? 'On pace for' : `${format(parseISO(`${d.month}-01`), 'MMMM')}'s hours are paid next month — on pace for`}{' '}
          <span className="text-base-50 font-semibold">{gbp(d.proj.projectedNet)}</span> take-home ({d.proj.basis}).
        </p>
        <p className="text-xs text-base-200 mt-1">
          Next pay: <span className="text-base-50 font-semibold">{gbp(d.nextPay.net)}</span> on {format(parseISO(d.nextPay.payday), 'EEE d MMM')} for {format(parseISO(`${d.nextPay.workMonth}-01`), 'MMMM')}'s hours (
          {d.nextPay.source === 'payslip' ? 'payslip' : d.nextPay.source === 'projected' ? 'projected' : 'estimate'})
          {(() => {
            const dd = Math.round((parseISO(d.nextPay.payday).getTime() - parseISO(ctx.today).getTime()) / 86400000);
            return dd > 0 ? ` · in ${dd} day${dd === 1 ? '' : 's'}` : dd === 0 ? ' · today' : '';
          })()}
        </p>
        <a href="#/logs?tab=work" className="text-xs text-accent mt-2 inline-block">
          View & edit work hours →
        </a>
        {d.ratio.source === 'default' && <p className="text-[11px] text-warn mt-1">Take-home is an 80% estimate until you add a payslip (or set your pension % in Pay settings).</p>}
        {d.ratio.source === 'estimate' && <p className="text-[11px] text-base-400 mt-1">Take-home estimated from UK tax, NI, your {pay.pensionPct ?? 0}% pension{pay.studentLoanPlan && pay.studentLoanPlan !== 'none' ? ' and student loan' : ''} — your first payslip replaces it.</p>}
      </Card>

      <MonthPlanCard plan={d.plan} pay={pay} />

      <BudgetCard
        history={d.history}
        pending={d.pendingBank}
        plan={d.plan}
        month={d.month}
        pay={pay}
        onSource={(month, src) => save({ spendSource: { ...(pay.spendSource ?? {}), [month]: src } })}
        onBudget={(amount) => save({ variableBudgets: [...(pay.variableBudgets ?? []).filter((b) => b.from !== d.month), { from: d.month, amount }].sort((a, b) => a.from.localeCompare(b.from)) })}
      />

      <FixedBillsCard pay={pay} save={save} />

      <Card className="p-4">
        <p className="text-sm font-semibold text-base-50">Weekly take-home</p>
        <p className="text-[11px] text-base-500 mb-2">Estimated from hours × rate × take-home %</p>
        <TrendBars data={d.weeks} dataKey="net" unit="" color={COLORS.accent} height={140} />
        <div className="grid grid-cols-2 gap-2 mt-3">
          <Stat label="Avg hours / week" value={d.avgWeekHours === null ? '—' : d.avgWeekHours.toFixed(1)} sub="weeks with work" />
          <Stat label="Take-home / hour" value={gbp2(netHour)} sub={`£${rate.toFixed(2)} gross`} />
        </div>
        <p className="text-[11px] text-base-400 mt-3">
          In hours of work: this month's spending so far = {fmtHours(hoursOfWork(d.plan.spending.actual, pay, ctx.today))} · the GT3 RS = {fmtHours(hoursOfWork(ctx.profile.gt3rs.price, pay, ctx.today))}.
        </p>
      </Card>

      <Card className="p-4 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-base-50">Payslips</p>
          <Button size="sm" variant="secondary" onClick={() => setSlipOpen(true)}>
            <Receipt size={14} /> Add payslip
          </Button>
        </div>
        <p className="text-[11px] text-base-500">
          Each payslip corrects that month's income and sharpens the take-home % (
          {d.ratio.source === 'payslips' ? `${Math.round(d.ratio.ratio * 1000) / 10}% from ${d.ratio.count} payslip${d.ratio.count === 1 ? '' : 's'}` : `using a ${Math.round(d.ratio.ratio * 100)}% estimate`}
          ).
        </p>
        {[...pay.payslips].reverse().map((p) => {
          const est = monthEarnings({ ...pay, payslips: [] }, ctx.checkins, p.month).estNet;
          return (
            <div key={p.month} className="flex items-center justify-between text-xs border-t border-base-800 pt-2">
              <div>
                <p className="text-base-100 font-medium">{format(parseISO(`${p.month}-01`), 'MMMM yyyy')}</p>
                <p className="text-base-400">
                  {gbp2(p.gross)} gross → {gbp2(p.net)} net ({Math.round((p.net / p.gross) * 100)}%)
                  {est > 0 && ` · hours estimate was ${gbp(est)}`}
                </p>
              </div>
              <button
                onClick={() =>
                  save({
                    payslips: pay.payslips.filter((x) => x.month !== p.month),
                  })
                }
                className="h-8 w-8 flex items-center justify-center text-base-500 hover:text-danger"
                aria-label="Delete payslip"
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
      </Card>

      <Card className="p-4 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-base-50">Bank statements</p>
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
            <FileUp size={14} /> Import CSV
          </Button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
        </div>
        <p className="text-[11px] text-base-500">
          Starling: Account → Statements → Export CSV. Monzo: Account → Bank statements → Export → CSV. Read on this phone only; just the monthly totals are kept. Transfers between your own
          accounts/pots and recurring transfers (Cyprus) are left out of spending.
        </p>
        {[...pay.bankMonths]
          .reverse()
          .slice(0, 6)
          .map((m) => (
            <div key={m.id} className="flex items-center justify-between text-xs border-t border-base-800 pt-2">
              <span className="text-base-100">
                {format(parseISO(`${m.month}-01`), 'MMM yyyy')} · {m.source === 'starling' ? 'Starling' : 'Monzo'}
              </span>
              <span className="text-base-300">
                spent {gbp(m.spending)} · in {gbp(m.income)}
              </span>
            </div>
          ))}
      </Card>

      <Card className="p-4">
        <Collapsible title="Pay settings">
          <PaySettingsPanel pay={pay} today={ctx.today} save={save} />
        </Collapsible>
      </Card>

      {slipOpen && (
        <PayslipDialog
          onClose={() => setSlipOpen(false)}
          defaultMonth={d.month}
          onSave={(p) =>
            save({
              payslips: [...pay.payslips.filter((x) => x.month !== p.month), p],
            })
          }
        />
      )}
      {preview && <ImportPreview results={preview} onCancel={() => setPreview(null)} onSave={applyImport} />}
    </>
  );
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const fmtHours = (h: number | null) => (h === null ? '—' : h >= 100 ? `${Math.round(h).toLocaleString()} h` : `${h.toFixed(1)} h`);

function Row({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className={strong ? 'text-base-50 font-semibold' : 'text-base-400'}>{label}</span>
      <span className={`tabular-nums ${strong ? 'font-semibold' : 'text-base-200'}`} style={color ? { color } : undefined}>
        {value}
      </span>
    </div>
  );
}

function PayslipDialog({ defaultMonth, onClose, onSave }: { defaultMonth: string; onClose: () => void; onSave: (p: Payslip) => void }) {
  const [f, setF] = useState({
    month: defaultMonth,
    gross: '',
    net: '',
    tax: '',
    ni: '',
    pension: '',
    studentLoan: '',
  });
  const n = (x: string) => (x.trim() === '' ? null : Number(x));
  const ok = f.month && Number(f.gross) > 0 && Number(f.net) > 0 && Number(f.net) <= Number(f.gross);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Add payslip" description="Copy these from your payslip. Only gross and take-home are required.">
      <div className="flex flex-col gap-3">
        <Field label="Month you were paid (the month on the payslip)">
          <Input type="month" value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Gross pay (£)">
            <Input type="number" inputMode="decimal" value={f.gross} onChange={(e) => setF({ ...f, gross: e.target.value })} />
          </Field>
          <Field label="Take-home / net pay (£)">
            <Input type="number" inputMode="decimal" value={f.net} onChange={(e) => setF({ ...f, net: e.target.value })} />
          </Field>
          <Field label="Tax (optional)">
            <Input type="number" inputMode="decimal" value={f.tax} onChange={(e) => setF({ ...f, tax: e.target.value })} />
          </Field>
          <Field label="NI (optional)">
            <Input type="number" inputMode="decimal" value={f.ni} onChange={(e) => setF({ ...f, ni: e.target.value })} />
          </Field>
          <Field label="Pension (optional)">
            <Input type="number" inputMode="decimal" value={f.pension} onChange={(e) => setF({ ...f, pension: e.target.value })} />
          </Field>
          <Field label="Student loan (optional)">
            <Input type="number" inputMode="decimal" value={f.studentLoan} onChange={(e) => setF({ ...f, studentLoan: e.target.value })} />
          </Field>
        </div>
        <Button
          disabled={!ok}
          onClick={() => {
            onSave({
              month: f.month,
              gross: Number(f.gross),
              net: Number(f.net),
              tax: n(f.tax),
              ni: n(f.ni),
              pension: n(f.pension),
              studentLoan: n(f.studentLoan),
            });
            onClose();
          }}
        >
          Save payslip
        </Button>
      </div>
    </Dialog>
  );
}

function ImportPreview({ results, onCancel, onSave }: { results: ImportResult[]; onCancel: () => void; onSave: () => void }) {
  const months: BankMonth[] = results.flatMap((r) => r.months);
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()} title="Check the import" description="Only these monthly totals will be saved. Nothing leaves your phone.">
      <div className="flex flex-col gap-2">
        {results.map((r) => (
          <p key={r.source} className="text-xs text-base-400">
            {r.source === 'starling' ? 'Starling' : 'Monzo'}: {r.transactions} transactions
          </p>
        ))}
        {months.map((m) => {
          const top = Object.entries(m.byCategory)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([k, v]) => `${k.replace(/_/g, ' ').toLowerCase()} ${gbp(v)}`)
            .join(' · ');
          return (
            <div key={m.id} className="rounded-xl bg-base-850 border border-base-700 p-3 text-xs">
              <p className="text-base-50 font-semibold">
                {format(parseISO(`${m.month}-01`), 'MMMM yyyy')} · {m.source === 'starling' ? 'Starling' : 'Monzo'}
              </p>
              <p className="text-base-300 mt-0.5">
                Spent {gbp(m.spending)} · money in {gbp(m.income)} · left out {gbp(m.excluded)} (transfers / pots / recurring)
              </p>
              {top && <p className="text-base-500 mt-0.5">Top: {top}</p>}
            </div>
          );
        })}
        <Button onClick={onSave}>Save totals</Button>
      </div>
    </Dialog>
  );
}

function PaySettingsPanel({ pay, today, save }: { pay: PaySettings; today: string; save: (p: Partial<PaySettings>) => void }) {
  const [rate, setRate] = useState(String(rateOn(pay, today)));
  const [from, setFrom] = useState(today);
  const [offset, setOffset] = useState(String(pay.paydayOffset));
  const [brk, setBrk] = useState(String(pay.unpaidBreakMin ?? 0));
  const [pen, setPen] = useState(pay.pensionPct == null ? '' : String(pay.pensionPct));
  const [emp, setEmp] = useState(pay.employerPensionPct == null ? '' : String(pay.employerPensionPct));
  const est = estimateNet(typicalMonthlyGross(pay, today), pay);
  const dupPension = (pay.pensionPct ?? 0) > 0 ? pay.recurring.filter((x) => assetFor(x) === 'pension') : [];
  const [r, setR] = useState<RecurringTransfer>({
    id: '',
    label: '',
    amount: 0,
    dayOfMonth: 1,
    kind: 'property',
  });
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-base-400">Hourly rate history: {pay.rates.map((x) => `£${x.gross.toFixed(2)} from ${x.from}`).join(' → ')}</p>
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
        <Field label="New gross rate (£/h)">
          <Input type="number" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </Field>
        <Field label="From">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Button
          size="sm"
          disabled={!(Number(rate) > 0)}
          onClick={() =>
            save({
              rates: [...pay.rates.filter((x) => x.from !== from), { from, gross: Number(rate) }].sort((a, b) => a.from.localeCompare(b.from)),
            })
          }
        >
          Set
        </Button>
      </div>
      <p className="text-xs font-semibold text-base-200">Workplace pension & deductions</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Your pension (% of gross)">
          <Input type="number" inputMode="decimal" placeholder="e.g. 8" value={pen} onChange={(e) => setPen(e.target.value)} onBlur={() => save({ pensionPct: pen.trim() === '' ? undefined : Math.max(0, Math.min(50, Number(pen) || 0)) })} />
        </Field>
        <Field label="Employer adds (% of gross)">
          <Input type="number" inputMode="decimal" placeholder="e.g. 3" value={emp} onChange={(e) => setEmp(e.target.value)} onBlur={() => save({ employerPensionPct: emp.trim() === '' ? undefined : Math.max(0, Math.min(50, Number(emp) || 0)) })} />
        </Field>
      </div>
      <Field label="Student loan plan">
        <select
          value={pay.studentLoanPlan ?? 'none'}
          onChange={(e) => save({ studentLoanPlan: e.target.value as PaySettings['studentLoanPlan'] })}
          className="h-11 rounded-xl bg-base-850 border border-base-700 px-3 text-sm text-base-50"
        >
          <option value="none">None / not sure</option>
          <option value="plan1">Plan 1</option>
          <option value="plan2">Plan 2 (England/Wales, started 2012–2023)</option>
          <option value="plan4">Plan 4 (Scotland)</option>
          <option value="plan5">Plan 5 (started 2023 onwards)</option>
        </select>
      </Field>
      {est.gross > 0 && (
        <p className="text-[11px] text-base-400 -mt-1">
          Typical month ({gbp(est.gross)} gross at 37.5 h/week): pension −{gbp(est.pension)}, tax −{gbp(est.tax)}, NI −{gbp(est.ni)}
          {est.studentLoan > 0 && `, student loan −${gbp(est.studentLoan)}`} → take-home ≈ {gbp(est.net)}. Used until your first payslip.
        </p>
      )}
      {dupPension.map((x) => (
        <div key={x.id} className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-xs">
          <p className="text-base-100">
            "{x.label}" also adds £{x.amount.toLocaleString()}/month to your pension pot. Now that your {pay.pensionPct}% is worked out from your pay, keeping both would count it twice.
          </p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => save({ recurring: pay.recurring.filter((y) => y.id !== x.id) })}>
            Remove "{x.label}"
          </Button>
        </div>
      ))}
      <Field label="Unpaid break per shift (minutes, taken off shifts over 6h)">
        <Input type="number" inputMode="numeric" value={brk} onChange={(e) => setBrk(e.target.value)} onBlur={() => save({ unpaidBreakMin: Math.max(0, Math.min(120, Number(brk) || 0)) })} />
      </Field>
      <p className="text-[11px] text-base-500 -mt-2">Set this if you log clock-in to clock-out time. Leave at 0 if you log paid hours only.</p>
      <Field label="Paid this many working days before the month's last working day">
        <Input type="number" value={offset} onChange={(e) => setOffset(e.target.value)} onBlur={() => save({ paydayOffset: Math.max(0, Number(offset) || 0) })} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-base-100">Paid for the same month you work</span>
        <Switch checked={pay.paidSameMonth} onCheckedChange={(v) => save({ paidSameMonth: v })} />
      </div>
      <p className="text-xs font-semibold text-base-200 mt-1">Recurring transfers</p>
      <p className="text-[11px] text-base-500 -mt-2">Each transfer adds to the asset you pick, every month, so your balances grow between snapshots.</p>
      {pay.recurring.map((x) => {
        const upd = (patch: Partial<RecurringTransfer>) => save({ recurring: pay.recurring.map((y) => (y.id === x.id ? { ...y, ...patch } : y)) });
        return (
          <div key={x.id} className="flex flex-col gap-1.5 border-t border-base-800 pt-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-base-100 font-medium">
                {x.label} · £{x.amount.toLocaleString()} on the {ordinal(x.dayOfMonth)}
              </span>
              <button onClick={() => save({ recurring: pay.recurring.filter((y) => y.id !== x.id) })} className="h-8 w-8 flex items-center justify-center text-base-500 hover:text-danger" aria-label={`Remove ${x.label}`}>
                <Trash2 size={14} />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-base-500 shrink-0">Adds to</span>
              <select
                aria-label={`Asset for ${x.label}`}
                value={assetFor(x) ?? 'none'}
                onChange={(e) => upd({ asset: e.target.value === 'none' ? null : (e.target.value as AssetKey) })}
                className="h-9 flex-1 min-w-0 rounded-lg bg-base-850 border border-base-700 px-2 text-xs text-base-100"
              >
                {ASSET_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {ASSET_LABELS[k]}
                  </option>
                ))}
                <option value="none">Nothing (it's a bill)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-base-300">
              <input type="checkbox" checked={!!x.fromSalary} onChange={(e) => upd({ fromSalary: e.target.checked })} />
              Taken from salary before pay (e.g. workplace pension) — don't take it off take-home again
            </label>
          </div>
        );
      })}
      <div className="grid grid-cols-2 gap-2">
        <Input placeholder="Label" value={r.label} onChange={(e) => setR({ ...r, label: e.target.value })} />
        <Input type="number" placeholder="£ amount" value={r.amount || ''} onChange={(e) => setR({ ...r, amount: Number(e.target.value) })} />
        <Input
          type="number"
          placeholder="Day of month"
          value={r.dayOfMonth}
          onChange={(e) =>
            setR({
              ...r,
              dayOfMonth: Math.min(28, Math.max(1, Number(e.target.value) || 1)),
            })
          }
        />
        <select
          value={r.kind}
          onChange={(e) => setR({ ...r, kind: e.target.value as RecurringTransfer['kind'] })}
          className="h-11 rounded-xl bg-base-850 border border-base-700 px-3 text-sm text-base-50"
        >
          <option value="property">Property</option>
          <option value="invest">Investing (ISA / stocks)</option>
          <option value="pension">Pension</option>
          <option value="savings">Savings</option>
          <option value="bill">Bill</option>
        </select>
      </div>
      <Button
        size="sm"
        variant="secondary"
        disabled={!r.label.trim() || !(r.amount > 0)}
        onClick={() => {
          save({
            recurring: [...pay.recurring, { ...r, id: newId(), label: r.label.trim(), fromSalary: r.kind === 'pension' ? true : undefined, since: today.slice(0, 7) }],
          });
          setR({
            id: '',
            label: '',
            amount: 0,
            dayOfMonth: 1,
            kind: 'property',
          });
        }}
      >
        <Plus size={14} /> Add recurring transfer
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[11px] font-medium text-base-400">{label}</label>
      {children}
    </div>
  );
}

function MonthPlanCard({ plan, pay }: { plan: MonthPlan; pay: PaySettings }) {
  const v = plan.spending;
  const varLabel =
    v.budget === null ? 'Variable spending (no budget set — projected actual)' : v.over ? `Variable spending — over budget, using actual${v.complete ? '' : ' (projected)'}` : 'Variable spending — budget';
  return (
    <Card className="p-4">
      <p className="text-sm font-semibold text-base-50">This month's plan · {format(parseISO(`${plan.month}-01`), 'MMMM')}</p>
      <div className="mt-2 text-xs flex flex-col gap-1">
        <Row label={`Take-home paid ${format(parseISO(plan.pay.payday), 'd MMM')} (${plan.incomeSource === 'payslip' ? 'payslip' : `${format(parseISO(`${plan.pay.workMonth}-01`), 'MMM')} hours, ${plan.incomeSource}`})`} value={gbp(plan.income)} />
        {savingTransfers(pay).map((r) => (
          <Row key={r.id} label={`${r.label} (${ordinal(r.dayOfMonth)})`} value={`−${gbp(r.amount)}`} />
        ))}
        <Row label={`Fixed bills (${fixedBills(pay).length} direct debits)`} value={`−${gbp(plan.fixed)}`} />
        <div className="border-t border-base-800 pt-1 mt-1">
          <Row label="Net income after fixed costs" value={gbp(plan.afterFixed)} strong />
        </div>
        <Row label={varLabel} value={`−${gbp(v.used)}`} />
        <div className="border-t border-base-800 pt-1 mt-1">
          <Row label={plan.surplus >= 0 ? 'Surplus → moves to Cash at month end' : 'Shortfall → comes out of Cash'} value={gbp(plan.surplus)} strong color={plan.surplus < 0 ? COLORS.danger : COLORS.accent} />
        </div>
      </div>
      {fixedBills(pay).length === 0 && <p className="text-[11px] text-warn mt-2">Add your direct debits under Fixed bills below so they come off automatically.</p>}
      {(pay.pensionPct ?? 0) > 0 && <p className="text-[11px] text-base-500 mt-2">Your {pay.pensionPct}% pension comes out before take-home, so it isn't listed — it's added to your pension pot on payday.</p>}
    </Card>
  );
}

function FixedBillsCard({ pay, save }: { pay: PaySettings; save: (p: Partial<PaySettings>) => void }) {
  const bills = fixedBills(pay);
  const [f, setF] = useState({ label: '', amount: '', day: '1' });
  const total = bills.reduce((a, b) => a + b.amount, 0);
  return (
    <Card className="p-4 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-base-50">Fixed bills (direct debits)</p>
        <span className="text-sm font-semibold text-base-50 tabular-nums">{gbp(total)}/month</span>
      </div>
      <p className="text-[11px] text-base-500">Taken off take-home automatically each month — don't enter these in the daily spending tracker. Bank imports leave them out of spending too.</p>
      {bills.map((b) => (
        <div key={b.id} className="flex items-center justify-between text-xs border-t border-base-800 pt-2">
          <span className="text-base-200">
            {b.label} · {ordinal(b.dayOfMonth)}
          </span>
          <span className="flex items-center gap-2">
            <span className="tabular-nums text-base-100">{gbp2(b.amount)}</span>
            <button onClick={() => save({ recurring: pay.recurring.filter((x) => x.id !== b.id) })} className="h-8 w-8 flex items-center justify-center text-base-500 hover:text-danger" aria-label={`Remove ${b.label}`}>
              <Trash2 size={14} />
            </button>
          </span>
        </div>
      ))}
      <div className="grid grid-cols-[1fr_5.5rem_3.5rem] gap-2 mt-1">
        <Input placeholder="Bill (e.g. Phone)" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} aria-label="Bill name" />
        <Input type="number" inputMode="decimal" placeholder="£" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} aria-label="Amount" />
        <Input type="number" inputMode="numeric" placeholder="Day" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} aria-label="Day of month" />
      </div>
      <Button
        size="sm"
        variant="secondary"
        disabled={!f.label.trim() || !(Number(f.amount) > 0)}
        onClick={() => {
          save({ recurring: [...pay.recurring, { id: newId(), label: f.label.trim(), amount: Number(f.amount), dayOfMonth: Math.min(28, Math.max(1, Number(f.day) || 1)), kind: 'bill', asset: null }] });
          setF({ label: '', amount: '', day: '1' });
        }}
      >
        <Plus size={14} /> Add fixed bill
      </Button>
    </Card>
  );
}

function BudgetCard({
  history,
  pending,
  plan,
  month,
  pay,
  onSource,
  onBudget,
}: {
  history: { label: string; budget: number | null; actual: number; v: Variance }[];
  pending: Variance[];
  plan: MonthPlan;
  month: string;
  pay: PaySettings;
  onSource: (month: string, src: 'bank' | 'tracked') => void;
  onBudget: (amount: number) => void;
}) {
  const v = plan.spending;
  const [b, setB] = useState(v.budget === null || v.budgetFallback ? '' : String(v.budget));
  const pct = v.budget ? Math.min(1, v.actual / v.budget) : 0;
  const pace = v.budgetToDate;
  return (
    <Card className="p-4 flex flex-col gap-2">
      <p className="text-sm font-semibold text-base-50">Variable spending: budget vs actual</p>
      <div className="flex items-end gap-2">
        <div className="flex-1 flex flex-col gap-1">
          <label className="text-[11px] text-base-400">Monthly budget for what you control (food, fuel, shopping, going out)</label>
          <Input type="number" inputMode="decimal" placeholder={v.budget !== null ? String(Math.round(v.budget)) : '£'} value={b} onChange={(e) => setB(e.target.value)} />
        </div>
        <Button size="sm" disabled={!(Number(b) > 0) || Number(b) === v.budget} onClick={() => onBudget(Number(b))}>
          Set
        </Button>
      </div>
      {v.budgetFallback && v.budget !== null && (
        <p className="text-[11px] text-warn">Using essential spending minus fixed bills ({gbp(v.budget)}) until you set a budget{pay.variableBudgets?.length ? '' : ` for ${format(parseISO(`${month}-01`), 'MMMM')}`}.</p>
      )}
      {v.budget === null ? (
        <p className="text-xs text-base-400">Set a variable budget to compare against what you spend.</p>
      ) : (
        <>
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-base-300">
              Spent {gbp(v.actual)} of {gbp(v.budget)} ({v.source === 'bank' ? 'bank statement' : `tracked on ${v.trackedDays} days`})
            </span>
            <span className={v.over ? 'text-danger font-semibold' : 'text-accent font-semibold'}>{v.over ? 'Over' : 'Under'}</span>
          </div>
          <div className="h-2 rounded-full bg-base-800 overflow-hidden" role="progressbar" aria-label="Budget used" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: v.over ? COLORS.danger : COLORS.accent }} />
          </div>
          <div className="grid grid-cols-3 gap-2 mt-1">
            <Stat label="To date" value={pace === null ? '—' : gbp(pace)} sub={`day ${v.elapsed}/${v.daysInMonth}`} />
            <Stat label="Projected" value={gbp(v.projected)} sub={v.complete ? 'final' : v.trackedDays < 3 && v.source === 'tracked' ? 'needs 3+ days' : 'this pace'} />
            <Stat label="Variance" value={v.variance === null ? '—' : `${v.variance > 0 ? '+' : '−'}${gbp(Math.abs(v.variance))}`} sub={v.variance === null ? '' : v.variance > 0 ? 'over' : 'under'} />
          </div>
          {v.perDayLeft !== null && <p className={`text-sm font-semibold ${v.over ? "text-warn" : "text-accent"}`}>Left to spend: {gbp2(v.perDayLeft)} / day</p>}
          {v.over && <p className="text-xs text-danger">On pace to overspend by {gbp(v.variance ?? 0)} — the plan above uses your actual spending, not the budget.</p>}
        </>
      )}

      {pending.map((p) => (
        <div key={p.month} className="rounded-xl border border-info/40 bg-info/10 p-3 text-xs">
          <p className="text-base-50 font-semibold">{format(parseISO(`${p.month}-01`), 'MMMM')}: bank statement shows {gbp(p.bankPending!)} spent</p>
          <p className="text-base-300 mt-0.5">
            You tracked {gbp(p.tracked)}. Replace the tracked figure with the bank's actual spending?
          </p>
          <div className="flex gap-2 mt-2">
            <Button size="sm" onClick={() => onSource(p.month, 'bank')}>
              Use bank figures
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onSource(p.month, 'tracked')}>
              Keep tracked
            </Button>
          </div>
        </div>
      ))}

      {history.length > 0 && (
        <>
          <p className="text-xs font-semibold text-base-200 mt-2">Budget vs actual by month</p>
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={history} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1c1d23" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#6b6d7a', fontSize: 11 }} tickLine={false} axisLine={{ stroke: '#24252c' }} />
              <YAxis tick={{ fill: '#6b6d7a', fontSize: 11 }} tickLine={false} axisLine={false} width={44} tickFormatter={(x: number) => (x >= 1000 ? `£${Math.round(x / 100) / 10}k` : `£${x}`)} />
              <Tooltip
                contentStyle={{ background: '#17181d', border: '1px solid #24252c', borderRadius: 12, fontSize: 12, color: '#e1e2e6' }}
                labelStyle={{ color: '#93949f' }}
                cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                formatter={(x, name) => [gbp(Number(x)), name]}
              />
              <Bar dataKey="budget" name="Budget" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="actual" name="Actual (this month: projected)" fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
          <div className="flex flex-wrap gap-3">
            {[
              ['Budget', SERIES[0]],
              ['Actual (this month projected)', SERIES[1]],
            ].map(([l, c]) => (
              <span key={l} className="flex items-center gap-1.5 text-[11px] text-base-400">
                <span className="h-2 w-2 rounded-full" style={{ background: c }} />
                {l}
              </span>
            ))}
          </div>
          <div className="flex flex-col gap-1 mt-1">
            {history.map((h) => (
              <div key={h.label} className="flex justify-between text-[11px]">
                <span className="text-base-400">{h.label}</span>
                <span className="text-base-300 tabular-nums">
                  {h.budget === null ? 'no budget' : `${h.actual > h.budget ? '+' : '−'}${gbp(Math.abs(h.actual - h.budget))} (${Math.round(((h.actual - h.budget) / Math.max(1, h.budget)) * 100)}%)`}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      <a href="#/logs?tab=spending" className="text-xs text-accent">
        View & edit spending entries →
      </a>
      <p className="text-[10px] text-base-500">Tracked = "spent today" in the check-in plus weekly totals at the money check. Untracked days aren't counted as £0 when projecting.</p>
    </Card>
  );
}
