import { describe, expect, it } from 'vitest';
import type { TuItem } from '../types/qc';
import { buildDailyReport, formatReportCell, type DailyReportFilters } from '../utils/dailyReport';
import { DEFAULT_HTM0201_CRITERIA } from '../utils/qcCriteria';

const makeItem = (overrides: Partial<TuItem>): TuItem => ({
  id: 'id-1',
  fileName: 'test.pdf',
  floor: '7/F',
  supply: 'T5/7F/AVSU 701',
  gasType: 'OXY',
  soaItem: '1.1.1',
  facility: '6-Bed Room',
  tuNo: 'T5/7F/AVSU701/TU/OXY/01',
  nistNo: '',
  lineValveNo: '',
  status: 'Pending',
  remark: '',
  targetDate: '',
  inspectedBy: '',
  inspectedAt: '',
  updatedAt: '2026-12-15T00:00:00.000Z',
  ...overrides,
});

const baseFilters = (overrides: Partial<DailyReportFilters> = {}): DailyReportFilters => ({
  startDate: '2026-12-15',
  endDate: '2026-12-15',
  inspector: 'all',
  gas: 'all',
  floor: 'all',
  supply: 'all',
  testType: 'all',
  verdict: 'all',
  ...overrides,
});

describe('dailyReport', () => {
  it('groups daily tests by gas, dynamically expands Full Test columns, and separates Cylinder Test by date', () => {
    const items: TuItem[] = [
      // OXY standard completed on Dec 15
      makeItem({
        id: '1',
        tuNo: 'T5/7F/AVSU701/TU/OXY/01',
        gasType: 'OXY',
        status: 'Completed',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-15T02:00:00.000Z',
        testResults: {
          oxy_conc: { value: '99.8' },
          oxy_particulate: { value: 'pass' },
          oxy_odour: { value: 'pass' },
        },
      }),
      // OXY Full Test defect on Dec 15
      makeItem({
        id: '2',
        tuNo: 'T5/7F/AVSU701/TU/OXY/02',
        gasType: 'OXY',
        status: 'Defect',
        isFullTest: true,
        inspectedBy: '李小明',
        inspectedAt: '2026-12-15T03:30:00.000Z',
        testResults: {
          oxy_conc: { value: '99.7' },
          oxy_particulate: { value: 'pass' },
          oxy_odour: { value: 'pass' },
          oxy_water: { value: '80', operator: '<=' },
        },
      }),
      // MA4 Cylinder Test done on Dec 15, formal test done on Dec 14
      makeItem({
        id: '3',
        tuNo: 'T4/4F/AVSU401/TU/MA4/01',
        supply: 'T4/4F/AVSU 401',
        floor: '4/F',
        gasType: 'MA4',
        status: 'Completed',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-14T04:00:00.000Z',
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_ma4_o2: {
            value: '20.9',
            inspectedBy: '李小明',
            inspectedAt: '2026-12-15T05:00:00.000Z',
          },
          cyl_ma4_particulate: {
            value: 'pass',
            inspectedBy: '李小明',
            inspectedAt: '2026-12-15T05:00:00.000Z',
          },
        },
      }),
      // Pending item with no tests on Dec 15 -> excluded
      makeItem({
        id: '4',
        tuNo: 'T5/7F/AVSU701/TU/OXY/03',
        status: 'Pending',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-15T06:00:00.000Z',
      }),
    ];

    const dec15 = buildDailyReport(items, DEFAULT_HTM0201_CRITERIA, baseFilters());
    expect(dec15.totalCount).toBe(3);
    expect(dec15.completedCount).toBe(2);
    expect(dec15.defectCount).toBe(1);
    expect(dec15.fullTestCount).toBe(1);
    expect(dec15.cylinderCount).toBe(1);
    expect(dec15.sections.map((s) => s.gasType)).toEqual(['OXY', 'MA4']);

    // OXY section has Full Test row -> expands to 6 columns
    const oxySec = dec15.sections[0];
    expect(oxySec.formalRows).toHaveLength(2);
    expect(oxySec.formalColumns.map((c) => c.id)).toEqual([
      'oxy_conc',
      'oxy_particulate',
      'oxy_odour',
      'oxy_water',
      'oxy_co',
      'oxy_co2',
    ]);

    // MA4 section on Dec 15 ONLY includes the Cylinder Test row (formal was on Dec 14)
    const ma4Sec = dec15.sections[1];
    expect(ma4Sec.formalRows).toHaveLength(0);
    expect(ma4Sec.cylinderRows).toHaveLength(1);
    expect(ma4Sec.cylinderColumns.map((c) => c.id)).toEqual(['cyl_ma4_o2', 'cyl_ma4_particulate']);

    // Filtering out Full Test collapses OXY columns back to 3 base columns
    const standardOnly = buildDailyReport(
      items,
      DEFAULT_HTM0201_CRITERIA,
      baseFilters({ testType: 'standard' }),
    );
    expect(standardOnly.sections).toHaveLength(1);
    expect(standardOnly.sections[0].formalColumns.map((c) => c.id)).toEqual([
      'oxy_conc',
      'oxy_particulate',
      'oxy_odour',
    ]);

    // Filtering by inspector & defect verdict
    const defectsOnly = buildDailyReport(
      items,
      DEFAULT_HTM0201_CRITERIA,
      baseFilters({ inspector: '李小明', verdict: 'defect' }),
    );
    expect(defectsOnly.totalCount).toBe(1);
    expect(defectsOnly.sections[0].formalRows[0].item.id).toBe('2');
  });

  it('formats numeric, Full Test <= prefix, and pass/fail cells accurately', () => {
    const oxyConc = DEFAULT_HTM0201_CRITERIA.OXY[0];
    const oxyPart = DEFAULT_HTM0201_CRITERIA.OXY[1];
    const oxyWater = DEFAULT_HTM0201_CRITERIA.OXY[3];

    expect(formatReportCell(oxyConc, { value: '99.8' })).toEqual({
      text: '99.8',
      verdict: 'pass',
    });
    expect(formatReportCell(oxyPart, { value: 'pass' })).toEqual({
      text: '合格',
      verdict: 'pass',
    });
    expect(formatReportCell(oxyPart, { value: 'fail' })).toEqual({
      text: '不合格',
      verdict: 'fail',
    });
    expect(formatReportCell(oxyWater, { value: '67', operator: '<=' })).toEqual({
      text: '≤ 67',
      verdict: 'pass',
    });
    expect(formatReportCell(oxyWater, { value: '80', operator: '=' })).toEqual({
      text: '80',
      verdict: 'fail',
    });
    expect(formatReportCell(oxyWater, undefined)).toEqual({
      text: '—',
      verdict: 'untested',
    });
  });
});
