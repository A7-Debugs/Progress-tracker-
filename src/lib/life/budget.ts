import { addMonths, endOfMonth, format, parseISO } from 'date-fns';
import { fixedTotal, payday, payReceived, pensionForMonth, savingTransfers, type PayReceived } from './earnings';
import type { AssetKey, BankMonth, DailyCheckin, FinanceSnapshot, PaySettings } from './types';

/**
 * Budget vs actual spending, month by month.
 * - Actual = spending you tracked in check-ins (daily "spent today" + weekly totals), or the bank-statement total
 *   once you accept it for that month.
 * - The month's plan uses whichever is higher, budget or actual: you can't spend less than you already have, and
 *   an underspend isn't money until the month is over.
 * - At month end, take-home − recurring transfers − spending is the surplus; it moves into Cash automatically.
 */

const round2 = (x: number) => Math.round(x * 100) / 100;
const ds = (d: Date) => format(d, 'yyyy-MM-dd');
export const monthEndOf = (month: string) => ds(endOfMonth(parseISO(`${month}-01`)));
const daysIn = (month: string) => endOfMonth(parseISO(`${month}-01`)).getDate();

/**
 * The month's variable-spending budget (what you can control: food, fuel, shopping…). Fixed bills are separate.
 * Falls back to the snapshot's essential spending minus fixed bills until you set one.
 */
export function budgetFor(finance: FinanceSnapshot[], month: string, pay?: PaySettings): { amount: number | null; from: string | null; fallback: boolean } {
  const hist = [...(pay?.variableBudgets ?? [])].sort((a, b) => a.from.localeCompare(b.from));
  let set: { from: string; amount: number } | null = null;
  for (const h of hist) if (h.from <= month) set = h;
  if (!set && hist.length) set = hist[0];
  if (set) return { amount: set.amount, from: set.from, fallback: false };
  const fixed = fixedTotal(pay);
  const upTo = finance.filter((f) => f.month <= month);
  const snap = [...upTo].reverse().find((f) => f.essentialSpending != null) ?? [...finance].reverse().find((f) => f.essentialSpending != null);
  if (snap) return { amount: Math.max(0, snap.essentialSpending! - fixed), from: snap.month, fallback: true };
  return { amount: null, from: null, fallback: true };
}

/** Spending you tracked in check-ins for a month: weekly totals, plus daily entries on days a weekly total doesn't cover. */
export function trackedSpend(checkins: DailyCheckin[], month: string): { amount: number; days: number; daily: number[] } {
  const inMonth = checkins.filter((c) => c.date.startsWith(month));
  const weekly = inMonth.filter((c) => c.spentWeek != null);
  const covered = new Set<string>();
  for (const w of weekly) for (let i = 0; i < 7; i++) covered.add(ds(new Date(parseISO(w.date).getTime() - i * 86400000)));
  const daily = inMonth.filter((c) => c.spentToday != null && !covered.has(c.date));
  const perDay = [...weekly.flatMap((w) => Array(7).fill((w.spentWeek ?? 0) / 7)), ...daily.map((c) => c.spentToday ?? 0)];
  return {
    amount: round2(weekly.reduce((a, c) => a + (c.spentWeek ?? 0), 0) + daily.reduce((a, c) => a + (c.spentToday ?? 0), 0)),
    days: new Set([...covered].filter((d) => d.startsWith(month)).concat(daily.map((c) => c.date))).size,
    daily: perDay,
  };
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const bankSpend = (bank: BankMonth[], month: string) => {
  const b = bank.filter((x) => x.month === month);
  return b.length ? round2(b.reduce((a, x) => a + x.spending, 0)) : null;
};

export interface Variance {
  month: string;
  budget: number | null;
  budgetFallback: boolean;
  actual: number;
  source: 'bank' | 'tracked';
  /** A bank total exists that you haven't accepted or declined yet. */
  bankPending: number | null;
  tracked: number;
  /** Days with spending logged (tracked source). */
  trackedDays: number;
  elapsed: number;
  daysInMonth: number;
  complete: boolean;
  /** Budget share for the days gone. */
  budgetToDate: number | null;
  /** Month-end actual at the current pace (= actual once complete). */
  projected: number;
  /** projected − budget (positive = over). */
  variance: number | null;
  /** What the month's plan subtracts: the higher of budget and projected actual. */
  used: number;
  over: boolean;
  /** Budget left per remaining day (null when over or complete). */
  perDayLeft: number | null;
}

export function varianceFor(pay: PaySettings | undefined, checkins: DailyCheckin[], finance: FinanceSnapshot[], month: string, today: string): Variance {
  const b = budgetFor(finance, month, pay);
  const tr = trackedSpend(checkins, month);
  const bank = bankSpend(pay?.bankMonths ?? [], month);
  const choice = pay?.spendSource?.[month];
  const source: 'bank' | 'tracked' = bank !== null && choice === 'bank' ? 'bank' : 'tracked';
  const actual = source === 'bank' ? bank! : tr.amount;
  const dim = daysIn(month);
  const end = monthEndOf(month);
  const complete = today > end;
  const elapsed = complete ? dim : today.startsWith(month) ? Number(today.slice(8, 10)) : 0;
  // Projection: what's spent so far + a typical (median) tracked day for each day left. The median keeps one big
  // shop from being multiplied across the month; it needs 3+ tracked days.
  const daysLeft0 = Math.max(0, dim - elapsed);
  const projected = complete || source === 'bank' || tr.days < 3 ? actual : round2(actual + median(tr.daily) * daysLeft0);
  const budget = b.amount;
  const used = budget === null ? projected : Math.max(budget, projected);
  const daysLeft = dim - elapsed + (complete ? 0 : 1);
  return {
    month,
    budget,
    budgetFallback: b.fallback,
    actual,
    source,
    bankPending: bank !== null && choice === undefined ? bank : null,
    tracked: tr.amount,
    trackedDays: tr.days,
    elapsed,
    daysInMonth: dim,
    complete,
    budgetToDate: budget === null ? null : round2((budget * elapsed) / dim),
    projected,
    variance: budget === null ? null : round2(projected - budget),
    used: round2(used),
    over: budget !== null && projected > budget,
    perDayLeft: budget === null || complete || actual >= budget || daysLeft <= 0 ? null : round2((budget - actual) / daysLeft),
  };
}

export interface MonthPlan {
  month: string;
  pay: PayReceived;
  income: number;
  incomeSource: 'payslip' | 'estimate' | 'projected';
  /** Transfers that build assets (Cyprus, investing…). */
  transfers: number;
  /** Fixed bills on direct debit. */
  fixed: number;
  /** Kept for older callers: transfers + fixed. */
  recurring: number;
  /** Take-home after transfers and fixed bills: what's available for variable spending and saving. */
  afterFixed: number;
  spending: Variance;
  /** afterFixed − max(variable budget, actual variable): what moves to Cash at month end (negative = taken from Cash). */
  surplus: number;
}

/** Pay received − transfers − fixed bills − max(variable budget, actual variable spending). */
export function monthPlan(pay: PaySettings | undefined, checkins: DailyCheckin[], finance: FinanceSnapshot[], month: string, today: string): MonthPlan {
  const received = payReceived(pay, checkins, month, today);
  const transfers = savingTransfers(pay).reduce((a, r) => a + r.amount, 0);
  const fixed = fixedTotal(pay);
  const spending = varianceFor(pay, checkins, finance, month, today);
  const afterFixed = round2(received.net - transfers - fixed);
  return {
    month,
    pay: received,
    income: received.net,
    incomeSource: received.source,
    transfers,
    fixed,
    recurring: transfers + fixed,
    afterFixed,
    spending,
    surplus: round2(afterFixed - spending.used),
  };
}

export interface ExtraContribution {
  asset: AssetKey;
  date: string;
  amount: number;
  label: string;
}

/**
 * Money that builds assets from your pay, for months ending in (after, upTo]:
 * pension (yours + employer) on payday, and the month's surplus into Cash on its last day.
 */
export function payContributions(pay: PaySettings | undefined, checkins: DailyCheckin[], finance: FinanceSnapshot[], after: string, upTo: string, today: string): ExtraContribution[] {
  const out: ExtraContribution[] = [];
  let m = parseISO(`${after.slice(0, 7)}-01`);
  const stop = upTo.slice(0, 7);
  while (format(m, 'yyyy-MM') <= stop) {
    const month = format(m, 'yyyy-MM');
    const pd = payday(month, pay?.paydayOffset ?? 2);
    if (pd > after && pd <= upTo && pd <= today) {
      const pen = pensionForMonth(pay, checkins, month);
      if (pen.total > 0) out.push({ asset: 'pension', date: pd, amount: pen.total, label: `Pension from ${format(m, 'MMM')} pay` });
    }
    const end = monthEndOf(month);
    if (end > after && end <= upTo && end < today) {
      const plan = monthPlan(pay, checkins, finance, month, today);
      if (plan.income > 0 && plan.surplus !== 0)
        out.push({ asset: 'cash', date: end, amount: plan.surplus, label: plan.surplus > 0 ? `${format(m, 'MMM')} surplus` : `${format(m, 'MMM')} shortfall` });
    }
    m = addMonths(m, 1);
  }
  return out;
}

/** Budget vs actual for recent months with spending recorded (oldest first), for the variance chart. */
export function varianceHistory(pay: PaySettings | undefined, checkins: DailyCheckin[], finance: FinanceSnapshot[], today: string, n = 6): Variance[] {
  const out: Variance[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const month = format(addMonths(parseISO(`${today.slice(0, 7)}-01`), -i), 'yyyy-MM');
    const v = varianceFor(pay, checkins, finance, month, today);
    // Only months with spending recorded: an untracked month isn't a 100% underspend.
    if (v.actual > 0) out.push(v);
  }
  return out;
}
