import { db } from '@/lib/db';
import type { DailyCheckin } from './types';

/**
 * Edit one day's spending or work hours from the logs. A day without a check-in gets a minimal "log-only" record,
 * which the habit engine ignores (it isn't a logged or missed day); a later check-in for that date keeps the values.
 */
export async function setDayFields(date: string, patch: Partial<Pick<DailyCheckin, 'spentToday' | 'spentWeek' | 'workHours' | 'rateMultiplier'>>): Promise<void> {
  const now = Date.now();
  const existing = await db.checkins.get(date);
  if (existing) {
    await db.checkins.update(date, { ...patch, updatedAt: now });
    // A log-only record with nothing left in it is removed.
    const after = { ...existing, ...patch };
    if (after.logOnly && after.spentToday == null && after.spentWeek == null && !after.workHours) await db.checkins.delete(date);
    return;
  }
  const empty = patch.spentToday == null && patch.spentWeek == null && !patch.workHours;
  if (empty) return;
  await db.checkins.put({
    id: date,
    date,
    sleepHours: null,
    trainingMinutes: null,
    steps: null,
    deepWorkMinutes: null,
    workHours: null,
    energy: null,
    mood: null,
    stress: null,
    habits: {},
    minutes: {},
    commitments: '',
    logOnly: true,
    createdAt: now,
    updatedAt: now,
    ...patch,
  });
}
