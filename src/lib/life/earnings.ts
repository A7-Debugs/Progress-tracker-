import { addMonths, endOfMonth, format, parseISO } from 'date-fns';
import type { BankMonth, DailyCheckin, PaySettings, Payslip, RecurringTransfer } from './types';

/** Used until the first payslip is entered (UK basic-rate tax + NI + pension at this pay level). */
export const DEFAULT_TAKE_HOME = 0.8;

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Gross hourly rate in force on a date. */
export function rateOn(pay: PaySettings | undefined, date: string): number {
  const rates = pay?.rates ?? [];
  if (!rates.length) return 0;
  let r = rates[0].gross;
  for (const x of rates) if (x.from <= date) r = x.gross;
  return r;
}

/**
 * Paid hours from the hours logged in the check-in. Log the time you were at work (clock in → clock out);
 * an unpaid break set in Pay settings is taken off shifts over 6 hours (the UK legal break threshold).
 */
export function paidHours(pay: PaySettings | undefined, workHours: number | null | undefined): number {
  const h = workHours ?? 0;
  const brk = (pay?.unpaidBreakMin ?? 0) / 60;
  return h > 6 && brk > 0 ? Math.max(0, h - brk) : h;
}

export function grossFor(pay: PaySettings | undefined, c: Pick<DailyCheckin, 'date' | 'workHours' | 'rateMultiplier'>): number {
  return round2(paidHours(pay, c.workHours) * rateOn(pay, c.date) * (c.rateMultiplier ?? 1));
}

// UK 2025/26 rates (England). Only used until your first payslip replaces the estimate.
const UK = { personalAllowance: 12570, basicTop: 50270, basicRate: 0.2, higherRate: 0.4, niMain: 0.08, niUpper: 0.02 };
const SL_THRESHOLD: Record<NonNullable<PaySettings['studentLoanPlan']>, number> = { none: Infinity, plan1: 26065, plan2: 28470, plan4: 32745, plan5: 25000 };

export interface NetEstimate {
  gross: number;
  pension: number;
  tax: number;
  ni: number;
  studentLoan: number;
  net: number;
}

/**
 * Monthly take-home from gross. The pension is taken from gross before tax (a "net pay arrangement",
 * the usual workplace set-up), so it also reduces income tax; NI and student loan are on full gross.
 */
export function estimateNet(monthlyGross: number, pay: PaySettings | undefined): NetEstimate {
  const g = Math.max(0, monthlyGross);
  const pension = round2(g * ((pay?.pensionPct ?? 0) / 100));
  const pa = UK.personalAllowance / 12;
  const basicBand = (UK.basicTop - UK.personalAllowance) / 12;
  const taxable = Math.max(0, g - pension - pa);
  const tax = round2(Math.min(taxable, basicBand) * UK.basicRate + Math.max(0, taxable - basicBand) * UK.higherRate);
  const niable = Math.max(0, g - pa);
  const ni = round2(Math.min(niable, basicBand) * UK.niMain + Math.max(0, niable - basicBand) * UK.niUpper);
  const slT = SL_THRESHOLD[pay?.studentLoanPlan ?? 'none'] / 12;
  const studentLoan = round2(Math.max(0, g - slT) * 0.09);
  return { gross: round2(g), pension, tax, ni, studentLoan, net: round2(g - pension - tax - ni - studentLoan) };
}

/** A typical month's gross (37.5 h/week at today's rate) — used to turn the estimate into a ratio. */
export const typicalMonthlyGross = (pay: PaySettings | undefined, date: string) => (rateOn(pay, date) * 37.5 * 52) / 12;

/**
 * Take-home ÷ gross: the average of your last 3 payslips; before any payslip, a UK tax/NI/pension/student-loan
 * estimate once your pension % is set; otherwise 80%.
 */
export function takeHomeRatio(pay: PaySettings | undefined, date = new Date().toISOString().slice(0, 10)): { ratio: number; source: 'payslips' | 'estimate' | 'default'; count: number } {
  const slips = [...(pay?.payslips ?? [])].filter((p) => p.gross > 0 && p.net > 0).sort((a, b) => a.month.localeCompare(b.month)).slice(-3);
  if (slips.length) return { ratio: slips.reduce((a, p) => a + p.net / p.gross, 0) / slips.length, source: 'payslips', count: slips.length };
  if (pay?.pensionPct != null || (pay?.studentLoanPlan && pay.studentLoanPlan !== 'none')) {
    const g = typicalMonthlyGross(pay, date);
    if (g > 0) return { ratio: estimateNet(g, pay).net / g, source: 'estimate', count: 0 };
  }
  return { ratio: DEFAULT_TAKE_HOME, source: 'default', count: 0 };
}

/** Pension paid in on a month's payday: yours (payslip figure if entered) + your employer's % of that pay's gross. */
export function pensionForMonth(pay: PaySettings | undefined, checkins: DailyCheckin[], paidMonth: string): { employee: number; employer: number; total: number; gross: number } {
  const slip = pay?.payslips.find((p) => p.month === paidMonth);
  const gross = slip?.gross ?? monthEarnings(pay, checkins, workMonthPaidIn(paidMonth, pay?.paidSameMonth ?? true)).gross;
  const employee = slip?.pension ?? round2(gross * ((pay?.pensionPct ?? 0) / 100));
  const employer = round2(gross * ((pay?.employerPensionPct ?? 0) / 100));
  return { employee, employer, total: round2(employee + employer), gross };
}

const isWeekday = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6;

/** Payday: `offset` working days before the last working day of the month (bank holidays not included). */
export function payday(month: string, offset: number): string {
  const d = endOfMonth(parseISO(`${month}-01`));
  while (!isWeekday(d)) d.setDate(d.getDate() - 1);
  let left = offset;
  while (left > 0) {
    d.setDate(d.getDate() - 1);
    if (isWeekday(d)) left--;
  }
  return format(d, 'yyyy-MM-dd');
}

/** The month whose hours are paid on a given month's payday. */
export function workMonthPaidIn(month: string, paidSameMonth: boolean): string {
  return paidSameMonth ? month : format(addMonths(parseISO(`${month}-01`), -1), 'yyyy-MM');
}

/** The month in which a month's hours are paid (the same month, or the next when paid in arrears). */
export function paidMonthOf(workMonth: string, paidSameMonth: boolean): string {
  return paidSameMonth ? workMonth : format(addMonths(parseISO(`${workMonth}-01`), 1), 'yyyy-MM');
}

export interface MonthEarnings {
  /** The month the hours were worked. */
  month: string;
  hours: number;
  daysWorked: number;
  gross: number;
  estNet: number;
  /** The payslip that paid these hours (payslips are filed under the month you were paid). */
  payslip: Payslip | null;
  /** Actual take-home if that payslip exists, else the estimate. */
  net: number;
}

/** Hours worked in a month and what they earn. */
export function monthEarnings(pay: PaySettings | undefined, checkins: DailyCheckin[], month: string): MonthEarnings {
  const days = checkins.filter((c) => c.date.startsWith(month) && (c.workHours ?? 0) > 0);
  const hours = Math.round(days.reduce((a, c) => a + paidHours(pay, c.workHours), 0) * 100) / 100;
  const gross = round2(days.reduce((a, c) => a + grossFor(pay, c), 0));
  const estNet = round2(gross * takeHomeRatio(pay).ratio);
  const paidIn = paidMonthOf(month, pay?.paidSameMonth ?? true);
  const payslip = pay?.payslips.find((p) => p.month === paidIn) ?? null;
  return { month, hours, daysWorked: days.length, gross, estNet, payslip, net: payslip?.net ?? estNet };
}

export interface PayReceived {
  /** Month the money arrives. */
  month: string;
  /** Month whose hours it pays. */
  workMonth: string;
  payday: string;
  gross: number;
  net: number;
  source: 'payslip' | 'estimate' | 'projected';
  basis: string;
}

/**
 * The pay that lands in a month: its payslip if you've entered one; otherwise an estimate from the hours it pays
 * for (projected to month end if those hours are still being worked).
 */
export function payReceived(pay: PaySettings | undefined, checkins: DailyCheckin[], month: string, today: string): PayReceived {
  const sameMonth = pay?.paidSameMonth ?? true;
  const workMonth = workMonthPaidIn(month, sameMonth);
  const pd = payday(month, pay?.paydayOffset ?? 2);
  const slip = pay?.payslips.find((p) => p.month === month);
  if (slip) return { month, workMonth, payday: pd, gross: slip.gross, net: slip.net, source: 'payslip', basis: 'from your payslip' };
  const e = monthEarnings(pay, checkins, workMonth);
  if (today.slice(0, 7) === workMonth) {
    const p = projectMonth(pay, checkins, today);
    return { month, workMonth, payday: pd, gross: p.projectedGross, net: round2(p.projectedGross * takeHomeRatio(pay, today).ratio), source: 'projected', basis: p.basis };
  }
  return { month, workMonth, payday: pd, gross: e.gross, net: e.estNet, source: 'estimate', basis: `${e.hours} h worked in ${format(parseISO(`${workMonth}-01`), 'MMMM')}` };
}

/** Monthly total of recurring transfers paid out of take-home (salary-sacrifice ones like pension are excluded). */
export function recurringTotal(pay: PaySettings | undefined, kind?: RecurringTransfer['kind']): number {
  return (pay?.recurring ?? []).filter((r) => !r.fromSalary && (!kind || r.kind === kind)).reduce((a, r) => a + r.amount, 0);
}

/** Fixed bills (direct debits): recurring items of kind 'bill'. */
export const fixedBills = (pay: PaySettings | undefined) => (pay?.recurring ?? []).filter((r) => r.kind === 'bill' && !r.fromSalary);
export const fixedTotal = (pay: PaySettings | undefined) => fixedBills(pay).reduce((a, r) => a + r.amount, 0);
/** Transfers that build assets (Cyprus, investing, savings) paid from take-home. */
export const savingTransfers = (pay: PaySettings | undefined) => (pay?.recurring ?? []).filter((r) => r.kind !== 'bill' && !r.fromSalary);

/** Average hours per calendar day over the last 28 days of check-ins (days without hours count as 0). */
export function avgDailyHours(checkins: DailyCheckin[], today: string, pay?: PaySettings): number | null {
  const start = format(parseISO(today).getTime() - 27 * 86400000, 'yyyy-MM-dd');
  const recent = checkins.filter((c) => c.date >= start && c.date <= today);
  if (recent.length < 7) return null;
  return recent.reduce((a, c) => a + paidHours(pay, c.workHours), 0) / recent.length;
}

export interface Projection {
  month: string;
  grossSoFar: number;
  projectedGross: number;
  projectedNet: number;
  daysLeft: number;
  basis: string;
}

/** Month-end projection: hours logged so far + your recent average hours/day for the days left. */
export function projectMonth(pay: PaySettings | undefined, checkins: DailyCheckin[], today: string): Projection {
  const month = today.slice(0, 7);
  const soFar = monthEarnings(pay, checkins, month);
  const end = format(endOfMonth(parseISO(today)), 'yyyy-MM-dd');
  const daysLeft = Math.max(0, Math.round((parseISO(end).getTime() - parseISO(today).getTime()) / 86400000));
  const perDay = avgDailyHours(checkins, today, pay);
  const rest = perDay === null ? 0 : perDay * daysLeft * rateOn(pay, today);
  const projectedGross = round2(soFar.gross + rest);
  return {
    month,
    grossSoFar: soFar.gross,
    projectedGross,
    projectedNet: round2(projectedGross * takeHomeRatio(pay).ratio),
    daysLeft,
    basis: perDay === null ? 'hours logged so far only' : `hours so far + ${perDay.toFixed(1)} h/day for ${daysLeft} more days`,
  };
}

/**
 * Spending so far in a month, with the least typing:
 * imported bank totals if available, else weekly totals entered at the money check, plus any "spent today"
 * entries on days not covered by a weekly total.
 */
export function spentInMonth(checkins: DailyCheckin[], bank: BankMonth[], month: string): { amount: number; source: 'bank' | 'checkins' | 'none' } {
  const b = bank.filter((x) => x.month === month);
  if (b.length) return { amount: round2(b.reduce((a, x) => a + x.spending, 0)), source: 'bank' };
  const inMonth = checkins.filter((c) => c.date.startsWith(month));
  const weekly = inMonth.filter((c) => c.spentWeek != null);
  const covered = new Set<string>();
  for (const w of weekly) for (let i = 0; i < 7; i++) covered.add(format(parseISO(w.date).getTime() - i * 86400000, 'yyyy-MM-dd'));
  const daily = inMonth.filter((c) => c.spentToday != null && !covered.has(c.date));
  const amount = weekly.reduce((a, c) => a + (c.spentWeek ?? 0), 0) + daily.reduce((a, c) => a + (c.spentToday ?? 0), 0);
  return { amount: round2(amount), source: weekly.length || daily.length ? 'checkins' : 'none' };
}

export interface SafeToSpend {
  income: number;
  recurring: number;
  bills: number;
  spent: number;
  left: number;
  perDay: number | null;
  daysLeft: number;
}

/** What's left this month after the Cyprus transfer and other recurring payments, bills and spending so far. */
export function safeToSpend(pay: PaySettings | undefined, checkins: DailyCheckin[], today: string, monthlyBills: number): SafeToSpend {
  const p = projectMonth(pay, checkins, today);
  const recurring = recurringTotal(pay);
  const spent = spentInMonth(checkins, pay?.bankMonths ?? [], p.month).amount;
  const left = round2(p.projectedNet - recurring - monthlyBills - spent);
  const daysLeft = p.daysLeft + 1;
  return { income: p.projectedNet, recurring, bills: monthlyBills, spent, left, perDay: daysLeft > 0 ? round2(left / daysLeft) : null, daysLeft };
}

/** How many hours of work (after tax) something costs. */
export function hoursOfWork(amount: number, pay: PaySettings | undefined, date: string): number | null {
  const perHour = rateOn(pay, date) * takeHomeRatio(pay).ratio;
  return perHour > 0 ? amount / perHour : null;
}
