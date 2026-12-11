import { describe, expect, it } from 'vitest';
import type { TuItem } from '../types/qc';
import { computeScheduleStats, diffCalendarDays, evaluateItemSchedule } from '../utils/schedule';

const makeItem = (overrides: Partial<TuItem>): TuItem => ({
  id: 'id-1',
  fileName: 'test.pdf',
  floor: '4/F',
  supply: 'T5/4F/AVSU401',
  gasType: 'OXY',
  soaItem: '',
  facility: '',
  tuNo: 'T5/4F/AVSU401/TU/OXY/01',
  nistNo: '',
  lineValveNo: '',
  status: 'Pending',
  remark: '',
  targetDate: '',
  inspectedBy: '',
  inspectedAt: '',
  updatedAt: '2026-12-10T00:00:00.000Z',
  ...overrides,
});

describe('schedule', () => {
  it('calculates whole calendar day differences accurately', () => {
    expect(diffCalendarDays('2026-12-10', '2026-12-10')).toBe(0);
    expect(diffCalendarDays('2026-12-10', '2026-12-15')).toBe(5);
    expect(diffCalendarDays('2026-12-15', '2026-12-10')).toBe(-5);
  });

  it('evaluates individual item schedule status across all cases', () => {
    const today = '2026-12-10';

    // No targetDate
    expect(evaluateItemSchedule(makeItem({}), today)).toEqual({
      status: 'none',
      delayDays: 0,
      isOverdueUnfinished: false,
    });

    // Completed on time (exact day)
    expect(
      evaluateItemSchedule(
        makeItem({
          status: 'Completed',
          targetDate: '2026-12-10',
          inspectedAt: '2026-12-10T04:00:00.000Z',
        }),
        today,
      ),
    ).toEqual({
      status: 'on_time',
      delayDays: 0,
      isOverdueUnfinished: false,
    });

    // Completed late by 3 days
    expect(
      evaluateItemSchedule(
        makeItem({
          status: 'Completed',
          targetDate: '2026-12-05',
          inspectedAt: '2026-12-08T04:00:00.000Z',
        }),
        today,
      ),
    ).toEqual({
      status: 'delayed',
      delayDays: 3,
      isOverdueUnfinished: false,
    });

    // Unfinished overdue by 4 days
    expect(
      evaluateItemSchedule(
        makeItem({
          status: 'Pending',
          targetDate: '2026-12-06',
        }),
        today,
      ),
    ).toEqual({
      status: 'delayed',
      delayDays: 4,
      isOverdueUnfinished: true,
    });

    // Unfinished not yet due
    expect(
      evaluateItemSchedule(
        makeItem({
          status: 'Defect',
          targetDate: '2026-12-12',
        }),
        today,
      ),
    ).toEqual({
      status: 'upcoming',
      delayDays: 0,
      isOverdueUnfinished: false,
    });
  });

  it('aggregates onTimeRate (excluding upcoming), delayed count, avg & max delay days', () => {
    const today = '2026-12-10';
    const items: TuItem[] = [
      // 2 completed on time
      makeItem({
        id: '1',
        status: 'Completed',
        targetDate: '2026-12-10',
        inspectedAt: '2026-12-09T04:00:00.000Z',
      }),
      makeItem({
        id: '2',
        status: 'Completed',
        targetDate: '2026-12-10',
        inspectedAt: '2026-12-10T04:00:00.000Z',
      }),
      // 1 completed late by 2 days
      makeItem({
        id: '3',
        status: 'Completed',
        targetDate: '2026-12-06',
        inspectedAt: '2026-12-08T04:00:00.000Z',
      }),
      // 1 overdue unfinished by 5 days
      makeItem({
        id: '4',
        status: 'Pending',
        targetDate: '2026-12-05',
      }),
      // 1 upcoming (not due yet -> excluded from onTimeRate denominator)
      makeItem({
        id: '5',
        status: 'Pending',
        targetDate: '2026-12-20',
      }),
      // 1 unscheduled
      makeItem({ id: '6', status: 'Completed' }),
    ];

    const stats = computeScheduleStats(items, today);
    expect(stats).toEqual({
      scheduledTotal: 5,
      onTime: 2,
      delayed: 2,
      delayedCompleted: 1,
      overdueUnfinished: 1,
      upcoming: 1,
      evaluatedCount: 4, // 2 onTime + 2 delayed
      onTimeRate: 50, // 2 / 4 = 50%
      delayedRate: 50, // 2 / 4 = 50%
      avgDelayDays: 3.5, // (2 + 5) / 2 = 3.5
      maxDelayDays: 5,
    });
  });
});
