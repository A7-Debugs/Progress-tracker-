import { addMonths, endOfMonth, format, parseISO } from 'date-fns';
import { monthEarnings, payday, pensionForMonth, recurringTotal, workMonthPaidIn } from './earnings';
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

/** The month's budget: its own snapshot's budget, else the latest earlier one; essential spending as a fallback. */
export function budgetFor(finance: FinanceSnapshot[], month: string): { amount: number | null; from: string | null; fallback: boolean } {
  const upTo = finance.filter((f) => f.month <= month);
  for (let i = upTo.length - 1; i >= 0; i--) if (upTo[i].budget != null) return { amount: upTo[i].budget!, from: upTo[i].month, fallback: false };
  for (let i = upTo.length - 1; i >= 0; i--) if (upTo[i].essentialSpending != null) return { amount: upTo[i].essentialSpending!, from: upTo[i].month, fallback: true };
  const last = finance[finance.length - 1];
  if (last?.budget != null) return { amount: last.budget, from: last.month, fallback: false };
  return { amount: last?.essentialSpending ?? null, from: last?.month ?? null, fallback: true };
}

/** Spending you tracked in check-ins for a month: weekly totals, plus daily entries on days a weekly total doesn't cover. */
export function trackedSpend(checkins: DailyCheckin[], month: string): { amount: number; days: number } {
  const inMonth = checkins.filter((c) => c.date.startsWith(month));
  const weekly = inMonth.filter((c) => c.spentWeek != null);
  const covered = new Set<string>();
  for (const w of weekly) for (let i = 0; i < 7; i++) covered.add(ds(new Date(parseISO(w.date).getTime() - i * 86400000)));
  const daily = inMonth.filter((c) => c.spentToday != null && !covered.has(c.date));
  return { amount: round2(weekly.reduce((a, c) => a + (c.spentWeek ?? 0), 0) + daily.reduce((a, c) => a + (c.spentToday ?? 0), 0)), days: new Set([...covered].filter((d) => d.startsWith(month)).concat(daily.map((c) => c.date))).size };
}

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
  const b = budgetFor(finance, month);
  const tr = trackedSpend(checkins, month);
  const bank = bankSpend(pay?.bankMonths ?? [], month);
  const choice = pay?.spendSource?.[month];
  const source: 'bank' | 'tracked' = bank !== null && choice === 'bank' ? 'bank' : 'tracked';
  const actual = source === 'bank' ? bank! : tr.amount;
  const dim = daysIn(month);
  const end = monthEndOf(month);
  const complete = today > end;
  const elapsed = complete ? dim : today.startsWith(month) ? Number(today.slice(8, 10)) : 0;
  // Pace projection only once a few days are in, and only from tracked days (untracked days aren't £0 days).
  const paceDays = source === 'bank' ? elapsed : Math.max(tr.days, 0);
  const projected = complete || source === 'bank' ? actual : paceDays >= 3 ? round2((actual / paceDays) * dim) : actual;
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
  income: number;
  incomeSource: 'payslip' | 'estimate';
  recurring: number;
  spending: Variance;
  /** income − recurring − spending.used: what moves to Cash at month end (negative = taken from Cash). */
  surplus: number;
}

/** Take-home − recurring transfers − max(budget, actual) for a month. */
export function monthPlan(pay: PaySettings | undefined, checkins: DailyCheckin[], finance: FinanceSnapshot[], month: string, today: string, projectedNet?: number): MonthPlan {
  const e = monthEarnings(pay, checkins, month);
  const income = e.payslip ? e.payslip.net : (projectedNet ?? e.net);
  const recurring = recurringTotal(pay);
  const spending = varianceFor(pay, checkins, finance, month, today);
  return { month, income, incomeSource: e.payslip ? 'payslip' : 'estimate', recurring, spending, surplus: round2(income - recurring - spending.used) };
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
      const pen = pensionForMonth(pay, checkins, workMonthPaidIn(month, pay?.paidSameMonth ?? true));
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
