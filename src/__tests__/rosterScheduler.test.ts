import { describe, expect, it } from 'vitest';
import {
  getHkPublicHolidayName,
  isHkRedDay,
  parse1823HolidayJson,
  setHkPublicHolidays,
} from '../utils/hkHolidays';
import {
  collectStaffCalendarMonthKeys,
  computeFrontlineImpact,
  computeHistoricalWorkDaysMap,
  formatScheduleAsShareText,
  generateFairSchedule,
  gridToTsv,
  inferDefaultAvailableCodes,
  inferYearMonthFromSheetName,
  parseDutyRosterGrid,
  parseDutyRosterText,
  toggleStaffAssignmentInDay,
} from '../utils/rosterScheduler';

describe('rosterScheduler', () => {
  it('parses Google Sheet TSV with D/M dates and skips weekday sub-header row', () => {
    const tsv = [
      '姓名\t14/12\t15/12\t16/12\t17/12',
      '星期\t一\t二\t三\t四',
      '小明\tD\tD\tAL\tD',
      '小華\tOFF\tD\tD\tD',
      'Total\t1\t2\t1\t2',
    ].join('\n');

    const parsed = parseDutyRosterText(tsv, { referenceMonth: '2026-12', dateOrder: 'DM' });
    expect(parsed.dates).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']);
    expect(parsed.rows.map((r) => r.name)).toEqual(['小明', '小華']);
    expect(parsed.rows[0].cells['2026-12-16']).toBe('AL');
    expect(inferDefaultAvailableCodes(parsed.uniqueCodes)).toEqual(['D']);
  });

  it('parses CSV with pure day numbers using referenceMonth and defaults blank cells to available even when other duty/site codes exist', () => {
    const csv = ['Name,1,2,3', 'Alice,,AL,SiteB', 'Bob,OFF,,'].join('\n');
    const parsed = parseDutyRosterText(csv, { referenceMonth: '2026-12' });
    expect(parsed.dates).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(parsed.uniqueCodes[0]).toBe('');
    expect(inferDefaultAvailableCodes(parsed.uniqueCodes)).toEqual(['']);
  });

  it('balances days fairly and prefers consecutive blocks by default', () => {
    const dates = [
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
    ];
    const staffNames = ['Alice', 'Bob', 'Charlie'];
    const availability: Record<string, Record<string, boolean>> = {};
    staffNames.forEach((s) => {
      availability[s] = {};
      dates.forEach((d) => {
        availability[s][d] = true;
      });
    });
    const dailyRequired: Record<string, number> = {};
    dates.forEach((d) => {
      dailyRequired[d] = 1;
    });

    const result = generateFairSchedule({
      dates,
      staffNames,
      availability,
      dailyRequired,
      continuityMode: 'consecutive',
    });

    // Each person gets exactly 2 days, grouped in 2-day consecutive blocks
    expect(result.shortfalls).toHaveLength(0);
    expect(result.summary.map((s) => s.assignedDays)).toEqual([2, 2, 2]);
    expect(result.days.map((d) => d.assigned[0])).toEqual([
      'Alice',
      'Alice',
      'Bob',
      'Bob',
      'Charlie',
      'Charlie',
    ]);
  });

  it('rotates staff in spread mode without consecutive days when alternatives exist', () => {
    const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
    const staffNames = ['Alice', 'Bob'];
    const availability = {
      Alice: { '2026-12-14': true, '2026-12-15': true, '2026-12-16': true, '2026-12-17': true },
      Bob: { '2026-12-14': true, '2026-12-15': true, '2026-12-16': true, '2026-12-17': true },
    };
    const dailyRequired = {
      '2026-12-14': 1,
      '2026-12-15': 1,
      '2026-12-16': 1,
      '2026-12-17': 1,
    };

    const result = generateFairSchedule({
      dates,
      staffNames,
      availability,
      dailyRequired,
      continuityMode: 'spread',
    });

    expect(result.days.map((d) => d.assigned[0])).toEqual(['Alice', 'Bob', 'Alice', 'Bob']);
  });

  it('respects bottleneck days, locked days, shortfalls, and cumulative historical balance', () => {
    const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
    const staffNames = ['Alice', 'Bob'];
    const availability = {
      Alice: { '2026-12-14': true, '2026-12-15': true, '2026-12-16': true, '2026-12-17': false },
      Bob: { '2026-12-14': true, '2026-12-15': true, '2026-12-16': true, '2026-12-17': false },
    };
    const dailyRequired = {
      '2026-12-14': 1,
      '2026-12-15': 1,
      '2026-12-16': 1,
      '2026-12-17': 1,
    };

    // Alice already has 5 historical days, Bob has 2 -> Bob should get all remaining non-locked days
    const result = generateFairSchedule({
      dates,
      staffNames,
      availability,
      dailyRequired,
      lockedAssignments: { '2026-12-14': ['Alice'] },
      historicalDays: { Alice: 5, Bob: 2 },
      includeHistory: true,
      continuityMode: 'consecutive',
    });

    expect(result.days[0].assigned).toEqual(['Alice']); // Locked
    expect(result.days[0].locked).toBe(true);
    expect(result.days[1].assigned).toEqual(['Bob']);
    expect(result.days[2].assigned).toEqual(['Bob']);
    expect(result.shortfalls).toEqual([{ date: '2026-12-17', required: 1, assigned: 0 }]);
  });

  it('aggregates unique historical working days across TU items and saved schedules without double counting', () => {
    const counts = computeHistoricalWorkDaysMap(
      [
        {
          id: '1',
          fileName: '',
          floor: '4/F',
          supply: 'AVSU1',
          gasType: 'OXY',
          soaItem: '',
          facility: '',
          tuNo: 'TU-1',
          nistNo: '',
          lineValveNo: '',
          status: 'Completed',
          remark: '',
          targetDate: '',
          inspectedBy: '小明',
          inspectedAt: '2026-12-10T04:00:00.000Z',
          updatedAt: '',
        },
      ],
      [
        {
          id: 'SCH-1',
          title: 'W1',
          startDate: '2026-12-10',
          endDate: '2026-12-11',
          continuityMode: 'consecutive',
          includeHistory: false,
          days: [
            { date: '2026-12-10', required: 1, assigned: ['小明'] }, // Same date as TU item
            { date: '2026-12-11', required: 1, assigned: ['小明', '小華'] },
          ],
          createdBy: 'Admin',
          createdAt: '2026-12-09T00:00:00.000Z',
          updatedAt: '2026-12-09T00:00:00.000Z',
        },
      ],
    );

    expect(counts['小明']).toBe(2);
    expect(counts['小華']).toBe(1);
  });

  it('formats WhatsApp share text cleanly with weekdays and tally', () => {
    const text = formatScheduleAsShareText({
      title: '12月第3週',
      days: [
        { date: '2026-12-14', required: 1, assigned: ['小明'] },
        { date: '2026-12-15', required: 0, assigned: [] },
        { date: '2026-12-16', required: 1, assigned: ['小華'] },
      ],
    });
    expect(text).toContain('【MGPS QC 檢驗排班】12月第3週');
    expect(text).toContain('2026-12-14 (週一)：小明');
    expect(text).not.toContain('2026-12-15');
    expect(text).toContain('統計：小明 1 天 / 小華 1 天');
  });

  it('recognizes synced 1823.gov.hk public holidays and Sundays as red days', () => {
    setHkPublicHolidays(
      parse1823HolidayJson({
        vcalendar: [
          {
            vevent: [
              {
                dtstart: ['20260406', { value: 'DATE' }],
                dtend: ['20260407', { value: 'DATE' }],
                summary: '清明節翌日',
              },
              {
                dtstart: ['20261225', { value: 'DATE' }],
                dtend: ['20261226', { value: 'DATE' }],
                summary: '聖誕節',
              },
            ],
          },
        ],
      }),
    );

    expect(getHkPublicHolidayName('2026-04-06')).toBe('清明節翌日');
    expect(getHkPublicHolidayName('2026-12-25')).toBe('聖誕節');
    expect(getHkPublicHolidayName('2026-12-14')).toBeNull();
    expect(isHkRedDay('2026-12-25')).toBe(true); // Synced Christmas (Friday)
    expect(isHkRedDay('2026-12-13')).toBe(true); // Normal Sunday
    expect(isHkRedDay('2026-12-12')).toBe(false); // Normal Saturday (not a red day)
    expect(isHkRedDay('2026-12-14')).toBe(false); // Normal Monday
    setHkPublicHolidays({});
  });

  it('splits days strictly equally when ignoreAvailabilityCount is true vs proportionally when false', () => {
    const dates = [
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-21',
    ];
    const staffNames = ['Alice', 'Bob'];
    const availability = {
      Alice: {
        '2026-12-14': true,
        '2026-12-15': true,
        '2026-12-16': true,
        '2026-12-17': true,
        '2026-12-18': true,
        '2026-12-21': true,
      },
      Bob: {
        '2026-12-14': true,
        '2026-12-15': true,
        '2026-12-16': true,
        '2026-12-17': false,
        '2026-12-18': false,
        '2026-12-21': false,
      },
    };
    const dailyRequired: Record<string, number> = {};
    dates.forEach((d) => {
      dailyRequired[d] = 1;
    });

    const equalResult = generateFairSchedule({
      dates,
      staffNames,
      availability,
      dailyRequired,
      ignoreAvailabilityCount: true,
    });
    expect(equalResult.summary.map((s) => s.assignedDays)).toEqual([3, 3]);

    const proportionalResult = generateFairSchedule({
      dates,
      staffNames,
      availability,
      dailyRequired,
      ignoreAvailabilityCount: false,
    });
    expect(proportionalResult.summary.map((s) => s.assignedDays)).toEqual([4, 2]);
  });

  it('parses official 1823.gov.hk tc.json format including UTF-8 BOM', () => {
    const sampleBomJson =
      '\uFEFF' +
      JSON.stringify({
        vcalendar: [
          {
            vevent: [
              {
                dtstart: ['20280101', { value: 'DATE' }],
                dtend: ['20280102', { value: 'DATE' }],
                summary: '一月一日',
              },
              {
                dtstart: ['20280126', { value: 'DATE' }],
                dtend: ['20280128', { value: 'DATE' }],
                summary: '農曆新年假期',
              },
            ],
          },
        ],
      });

    expect(parse1823HolidayJson(sampleBomJson)).toEqual({
      '2028-01-01': '一月一日',
      '2028-01-26': '農曆新年假期',
      '2028-01-27': '農曆新年假期',
    });
  });

  it('auto-detects date header past row 5 and non-column-A staff names with serial/team columns', () => {
    const grid: string[][] = [
      ['MGPS 醫療氣體團隊更表'],
      ['版本: v2'],
      [''],
      ['備註: 空白為可排班'],
      [''],
      ['', '', '', '', ''],
      ['編號', '部門', '姓名', '1', '2', '3', '4'],
      ['', '', '星期', '一', '二', '三', '四'],
      ['1', 'MGPS', '小明', '', 'AL', '', ''],
      ['2', 'MGPS', '小華', 'OFF', '', '', 'SL'],
      ['Total', '', '', '1', '1', '2', '1'],
    ];

    const parsed = parseDutyRosterGrid(grid, { referenceMonth: '2026-12' });
    expect(parsed.dates).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(parsed.rows.map((r) => r.name)).toEqual(['小明', '小華']);
    expect(parsed.rows[0].cells['2026-12-02']).toBe('AL');
    expect(parsed.rows[1].cells['2026-12-01']).toBe('OFF');
  });

  it('auto-detects staff name column by unique non-numeric text when no name header label exists', () => {
    const grid: string[][] = [
      ['', '', '14/12', '15/12', '16/12'],
      ['1', 'Team A', 'D', 'AL', 'D'],
      ['2', 'Team A', 'OFF', 'D', 'D'],
    ];
    // Add third column for actual names so col 0 = number, col 1 = repeated team, col 2 = unique staff names
    const multiLeftGrid: string[][] = [
      ['', '', '', '14/12', '15/12', '16/12'],
      ['1', 'Team A', 'Alice', 'D', 'AL', 'D'],
      ['2', 'Team A', 'Bob', 'OFF', 'D', 'D'],
      ['3', 'Team A', 'Charlie', 'D', 'D', ''],
    ];

    expect(parseDutyRosterGrid(grid, { referenceMonth: '2026-12', dateOrder: 'DM' }).rows).toHaveLength(1);
    const parsed = parseDutyRosterGrid(multiLeftGrid, { referenceMonth: '2026-12', dateOrder: 'DM' });
    expect(parsed.rows.map((r) => r.name)).toEqual(['Alice', 'Bob', 'Charlie']);
  });

  it('infers year and month from common Google Sheet tab names', () => {
    expect(inferYearMonthFromSheetName('2026-12')).toEqual({ year: 2026, month: '12' });
    expect(inferYearMonthFromSheetName('2027年1月 更表')).toEqual({ year: 2027, month: '01' });
    expect(inferYearMonthFromSheetName('Dec 2026')).toEqual({ year: 2026, month: '12' });
    expect(inferYearMonthFromSheetName('2026_03_Roster')).toEqual({ year: 2026, month: '03' });
    expect(inferYearMonthFromSheetName('202611')).toEqual({ year: 2026, month: '11' });
    expect(inferYearMonthFromSheetName('5月')).toEqual({ month: '05' });
    expect(inferYearMonthFromSheetName('Summary')).toBeNull();
  });

  it('converts 2D sheet rows to sanitized TSV without breaking cells containing newlines or tabs', () => {
    const tsv = gridToTsv([
      ['姓名', '1/12', '2/12'],
      ['小明', 'D\n早更', 'AL\t年假'],
      ['', '', ''],
    ]);
    expect(tsv).toBe('姓名\t1/12\t2/12\n小明\tD 早更\tAL 年假');
  });

  it('toggles GT assignment for a colleague on active days and ignores skipped days', () => {
    const activeDay = { date: '2026-12-15', required: 1, assigned: ['小明'], locked: false };
    const added = toggleStaffAssignmentInDay(activeDay, '小華');
    expect(added.assigned).toEqual(['小明', '小華']);

    const removed = toggleStaffAssignmentInDay(added, '小明');
    expect(removed.assigned).toEqual(['小華']);

    const skippedDay = { date: '2026-12-20', required: 0, assigned: [], locked: false };
    expect(toggleStaffAssignmentInDay(skippedDay, '小明')).toBe(skippedDay);
  });

  it('collects unique sorted calendar month keys across scheduled days and full-month sheet duties', () => {
    const keys = collectStaffCalendarMonthKeys(
      [
        { date: '2026-12-15', required: 1, assigned: ['小明'] },
        { date: '2026-12-20', required: 1, assigned: [] },
      ],
      {
        '2026-11-30': 'AL',
        '2026-12-01': 'D',
        '2027-01-02': 'OFF',
      },
    );
    expect(keys).toEqual(['2026-11', '2026-12', '2027-01']);
  });

  it('excludes noise rows whose Column A (CUID) is empty when CUID column is present', () => {
    const grid: string[][] = [
      ['CUID', 'Name', '1/12', '2/12', '3/12'],
      ['C001', '小明', '', 'AL', ''],
      ['', 'Team A 備註', '', '', ''],
      ['C002', '小華', 'OFF', '', ''],
      ['', 'AL = 年假 / OFF = 休假', '', '', ''],
      ['CUID', 'Name', '1/12', '2/12', '3/12'],
    ];

    const parsed = parseDutyRosterGrid(grid, { referenceMonth: '2026-12', dateOrder: 'DM' });
    expect(parsed.rows.map((r) => r.name)).toEqual(['小明', '小華']);
  });

  it('parses Section column and computes frontline blank duty impact before/after GT with per-section thresholds', () => {
    const grid: string[][] = [
      ['CUID', 'Section', 'Name', '1/12', '2/12', '3/12'],
      ['C001', 'Sec A', 'Alice', '', 'AL', ''],
      ['C002', 'Sec A', 'Bob', '', '', 'OFF'],
      ['C003', 'Sec B', 'Charlie', '', '', ''],
      ['C004', 'Admin', 'Dave', '', '', ''], // Excluded from frontline roster
    ];

    const parsed = parseDutyRosterGrid(grid, { referenceMonth: '2026-12', dateOrder: 'DM' });
    expect(parsed.rows.map((r) => [r.name, r.section])).toEqual([
      ['Alice', 'Sec A'],
      ['Bob', 'Sec A'],
      ['Charlie', 'Sec B'],
      ['Dave', 'Admin'],
    ]);

    // Pre-schedule mode (no draftDays)
    const preImpact = computeFrontlineImpact({
      dates: parsed.dates,
      rows: parsed.rows,
      frontlineStaff: ['Alice', 'Bob', 'Charlie'],
      overallThreshold: 2,
      sectionThresholds: { 'Sec A': 1, 'Sec B': 1 },
    });
    expect(preImpact.sections).toEqual(['Sec A', 'Sec B']);
    expect(preImpact.days[0].overall.blankBeforeGt).toBe(3);
    expect(preImpact.days[0].overall.blankAfterGt).toBe(3);
    expect(preImpact.days[1].bySection['Sec A'].blankAfterGt).toBe(1);
    expect(preImpact.days[1].bySection['Sec A'].alertLevel).toBe('warn');

    // Post-schedule mode:
    // Day 1: Alice (Sec A, blank) + Dave (non-frontline, blank) assigned GT -> only Alice deducted from frontline
    // Day 2: Alice (Sec A, AL - NOT blank!) + Bob (Sec A, blank) assigned GT -> only Bob deducted -> Sec A remaining = 0 (critical)
    const postImpact = computeFrontlineImpact({
      dates: parsed.dates,
      rows: parsed.rows,
      frontlineStaff: ['Alice', 'Bob', 'Charlie'],
      draftDays: [
        { date: '2026-12-01', required: 2, assigned: ['Alice', 'Dave'] },
        { date: '2026-12-02', required: 2, assigned: ['Alice', 'Bob'] },
        { date: '2026-12-03', required: 0, assigned: [] }, // Skipped day
      ],
      overallThreshold: 2,
      sectionThresholds: { 'Sec A': 1, 'Sec B': 1 },
    });

    // Day 1: overall 3 -> 2 (warn), Sec A 2 -> 1 (warn), Sec B 1 -> 1 (warn)
    expect(postImpact.days[0].overall.blankBeforeGt).toBe(3);
    expect(postImpact.days[0].overall.gtDrawn).toBe(1);
    expect(postImpact.days[0].overall.blankAfterGt).toBe(2);
    expect(postImpact.days[0].overall.alertLevel).toBe('warn');
    expect(postImpact.days[0].bySection['Sec A'].blankAfterGt).toBe(1);

    // Day 2: overall 2 -> 1 (critical), Sec A 1 -> 0 (critical) because Alice was AL not blank
    expect(postImpact.days[1].overall.blankBeforeGt).toBe(2);
    expect(postImpact.days[1].overall.gtDrawn).toBe(1);
    expect(postImpact.days[1].overall.blankAfterGt).toBe(1);
    expect(postImpact.days[1].overall.alertLevel).toBe('critical');
    expect(postImpact.days[1].bySection['Sec A'].blankBeforeGt).toBe(1);
    expect(postImpact.days[1].bySection['Sec A'].gtDrawn).toBe(1);
    expect(postImpact.days[1].bySection['Sec A'].blankAfterGt).toBe(0);
    expect(postImpact.days[1].bySection['Sec A'].alertLevel).toBe('critical');

    // Day 3: skipped -> no alert
    expect(postImpact.days[2].isSkipped).toBe(true);
    expect(postImpact.days[2].hasAlert).toBe(false);
    expect(postImpact.impactedDayCount).toBe(2);
    expect(postImpact.minOverallAfterGt).toEqual({ date: '2026-12-02', value: 1 });
  });
});
