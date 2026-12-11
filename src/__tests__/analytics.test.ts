import { describe, expect, it } from 'vitest';
import type { TuItem } from '../types/qc';
import {
  computeGroupingAnalysis,
  computeQcPerformanceStats,
  computeStats,
  extractUniqueOptions,
  filterAndSortItems,
  groupItemsByDimension,
} from '../utils/analytics';

const makeItem = (overrides: Partial<TuItem>): TuItem => ({
  id: 'id-1',
  fileName: 'test.pdf',
  floor: 'Block D - 7/F',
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
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const SAMPLE_ITEMS: TuItem[] = [
  makeItem({
    id: '1',
    tuNo: 'T5/7F/AVSU701/TU/OXY/02',
    status: 'Completed',
    gasType: 'OXY',
    floor: '7/F',
  }),
  makeItem({
    id: '2',
    tuNo: 'T5/7F/AVSU701/TU/VAC/01',
    status: 'Defect',
    gasType: 'VAC',
    floor: '7/F',
    remark: 'Leaking seal',
  }),
  makeItem({
    id: '3',
    tuNo: 'T4/4F/AVSU401/TU/MA4/01',
    supply: 'T4/4F/AVSU 401',
    status: 'Completed',
    gasType: 'MA4',
    floor: '4/F',
    facility: 'Treatment Room',
  }),
  makeItem({
    id: '4',
    tuNo: 'T4/4F/AVSU401/TU/MA4/02',
    supply: 'T4/4F/AVSU 401',
    status: 'Pending',
    gasType: 'MA4',
    floor: '4/F',
    facility: 'Treatment Room',
  }),
];

describe('analytics', () => {
  it('filters by multi-select criteria and search query, and sorts numerically by tuNo', () => {
    const filtered = filterAndSortItems(
      SAMPLE_ITEMS,
      {
        searchQuery: 'avsu701',
        filterGas: ['OXY', 'VAC'],
        filterStatus: [],
        filterSupply: [],
        filterTower: ['T5'],
        filterFloor: ['7/F'],
      },
      'tuNo',
    );

    expect(filtered).toHaveLength(2);
    expect(filtered[0].tuNo).toBe('T5/7F/AVSU701/TU/OXY/02');
    expect(filtered[1].tuNo).toBe('T5/7F/AVSU701/TU/VAC/01');
  });

  it('computes accurate KPI stats', () => {
    const stats = computeStats(SAMPLE_ITEMS);
    expect(stats).toMatchObject({
      total: 4,
      completed: 2,
      defect: 1,
      pending: 1,
      rate: 50,
      scheduledTotal: 0,
      onTimeRate: null,
      delayed: 0,
    });
  });

  it('computes grouping analysis with topGroup, defectGroup, and sorting', () => {
    const analysis = computeGroupingAnalysis(SAMPLE_ITEMS, 'supply', 'defect_desc');
    expect(analysis.totalGroups).toBe(2);
    expect(analysis.groups[0].name).toBe('T5/7F/AVSU701');
    expect(analysis.groups[0].defect).toBe(1);
    expect(analysis.defectGroup?.name).toBe('T5/7F/AVSU701');
    expect(analysis.pendingGroup?.name).toBe('T4/4F/AVSU401');
    expect(analysis.pendingGroup?.pendingRate).toBe(50);
    expect(analysis.avgPassRate).toBe(50);
  });

  it('groups items cleanly for Table view and extracts unique filter options', () => {
    const grouped = groupItemsByDimension(SAMPLE_ITEMS, 'floor');
    expect(Object.keys(grouped)).toEqual(['樓層: 7/F', '樓層: 4/F']);

    const opts = extractUniqueOptions(SAMPLE_ITEMS);
    expect(opts.uniqueFloors).toEqual(['4/F', '7/F']);
    expect(opts.uniqueTowers).toEqual(['T4', 'T5']);
  });

  it('computes per-QC TU counts, unique working days, date filtering, and zero-activity roster entries', () => {
    const items: TuItem[] = [
      makeItem({
        id: 'q1',
        gasType: 'OXY',
        status: 'Completed',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-08T02:00:00.000Z', // 2026-12-08 local
      }),
      makeItem({
        id: 'q2',
        gasType: 'VAC',
        status: 'Defect',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-08T05:00:00.000Z', // same day
      }),
      makeItem({
        id: 'q3',
        gasType: 'OXY',
        status: 'Completed',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-10T03:00:00.000Z', // 2nd work day
      }),
      makeItem({
        id: 'q4',
        gasType: 'CO2',
        status: 'Pending', // Pending should not count as completed/defect TU
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-11T03:00:00.000Z',
      }),
      makeItem({
        id: 'q5',
        gasType: 'MA4',
        status: 'Completed',
        inspectedBy: '李小明',
        inspectedAt: '2026-12-10T04:00:00.000Z',
      }),
    ];

    const summary = computeQcPerformanceStats(items, ['陳大文', '李小明', '王五']);
    expect(summary.activeInspectorCount).toBe(2);
    expect(summary.totalInspectedTu).toBe(4);
    expect(summary.totalWorkDays).toBe(3);
    expect(summary.activeGasTypes).toEqual(['OXY', 'VAC', 'MA4']);
    expect(summary.gasTotals).toEqual({ OXY: 2, VAC: 1, MA4: 1 });

    const chan = summary.rows.find((r) => r.inspector === '陳大文');
    expect(chan).toMatchObject({
      inspectedTotal: 3,
      completed: 2,
      defect: 1,
      workDays: 2,
      avgPerDay: 1.5,
      gasCounts: { OXY: 2, VAC: 1 },
    });
    expect(chan?.dailyBreakdown.find((d) => d.date === '2026-12-08')?.gasCounts).toEqual({
      OXY: 1,
      VAC: 1,
    });

    const wang = summary.rows.find((r) => r.inspector === '王五');
    expect(wang).toMatchObject({
      inspectedTotal: 0,
      workDays: 0,
      avgPerDay: 0,
    });

    // Date range filter
    const dec10Only = computeQcPerformanceStats(items, ['陳大文'], {
      startDate: '2026-12-10',
      endDate: '2026-12-10',
    });
    expect(dec10Only.totalInspectedTu).toBe(2);
    expect(dec10Only.rows.find((r) => r.inspector === '陳大文')?.workDays).toBe(1);
  });
});
