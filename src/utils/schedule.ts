import type { ScheduleStats, ScheduleStatus, TuItem } from '../types/qc';

export interface ItemScheduleInfo {
  status: ScheduleStatus;
  delayDays: number;
  isOverdueUnfinished: boolean;
}

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Converts a YYYY-MM-DD or ISO timestamp string into a local calendar date key (YYYY-MM-DD).
 */
export const toLocalDateKey = (value?: string): string => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (DATE_ONLY_REGEX.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const getTodayDateKey = (): string => toLocalDateKey(new Date().toISOString());

/**
 * Computes exact whole calendar days between two YYYY-MM-DD dates (to - from) using UTC to avoid DST drift.
 */
export const diffCalendarDays = (fromDateKey: string, toDateKey: string): number => {
  const [fy, fm, fd] = fromDateKey.split('-').map(Number);
  const [ty, tm, td] = toDateKey.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
};

/**
 * Evaluates whether a TU item is on time, delayed (late completion or overdue unfinished),
 * upcoming (target date not yet reached), or unscheduled.
 */
export const evaluateItemSchedule = (
  item: Pick<TuItem, 'targetDate' | 'status' | 'inspectedAt' | 'updatedAt'>,
  todayDateKey: string = getTodayDateKey(),
): ItemScheduleInfo => {
  const targetKey = toLocalDateKey(item.targetDate);
  if (!targetKey) {
    return { status: 'none', delayDays: 0, isOverdueUnfinished: false };
  }

  if (item.status === 'Completed') {
    const completionKey = toLocalDateKey(item.inspectedAt || item.updatedAt) || todayDateKey;
    const diff = diffCalendarDays(targetKey, completionKey);
    if (diff <= 0) {
      return { status: 'on_time', delayDays: 0, isOverdueUnfinished: false };
    }
    return { status: 'delayed', delayDays: diff, isOverdueUnfinished: false };
  }

  const diff = diffCalendarDays(targetKey, todayDateKey);
  if (diff > 0) {
    return { status: 'delayed', delayDays: diff, isOverdueUnfinished: true };
  }
  return { status: 'upcoming', delayDays: 0, isOverdueUnfinished: false };
};

/**
 * Aggregates on-time completion rate and delay metrics across a list of items.
 * Denominator for onTimeRate = onTime + delayed (completed + overdue unfinished).
 */
export const computeScheduleStats = (
  items: TuItem[],
  todayDateKey: string = getTodayDateKey(),
): ScheduleStats => {
  let scheduledTotal = 0;
  let onTime = 0;
  let delayed = 0;
  let delayedCompleted = 0;
  let overdueUnfinished = 0;
  let upcoming = 0;
  let totalDelayDays = 0;
  let maxDelayDays = 0;

  for (const item of items) {
    const info = evaluateItemSchedule(item, todayDateKey);
    if (info.status === 'none') continue;
    scheduledTotal += 1;

    if (info.status === 'on_time') {
      onTime += 1;
    } else if (info.status === 'delayed') {
      delayed += 1;
      if (info.isOverdueUnfinished) overdueUnfinished += 1;
      else delayedCompleted += 1;
      totalDelayDays += info.delayDays;
      if (info.delayDays > maxDelayDays) maxDelayDays = info.delayDays;
    } else {
      upcoming += 1;
    }
  }

  const evaluatedCount = onTime + delayed;
  const onTimeRate = evaluatedCount > 0 ? Math.round((onTime / evaluatedCount) * 100) : null;
  const delayedRate = evaluatedCount > 0 ? Math.round((delayed / evaluatedCount) * 100) : null;
  const avgDelayDays = delayed > 0 ? Math.round((totalDelayDays / delayed) * 10) / 10 : 0;

  return {
    scheduledTotal,
    onTime,
    delayed,
    delayedCompleted,
    overdueUnfinished,
    upcoming,
    evaluatedCount,
    onTimeRate,
    delayedRate,
    avgDelayDays,
    maxDelayDays,
  };
};
