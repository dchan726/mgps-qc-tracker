import { describe, expect, it } from 'vitest';
import { UNASSIGNED_INSPECTOR_FILTER } from '../config/constants';
import type { TuItem } from '../types/qc';
import {
  computeCascadingFilterOptions,
  computeGroupingAnalysis,
  computeQcPerformanceStats,
  computeStats,
  extractUniqueInspectors,
  extractUniqueOptions,
  filterAndSortItems,
  getItemInspectors,
  groupItemsByDimension,
  pruneCascadingFilters,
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

  it('computes grouping analysis with topGroup, defectGroup, and bidirectional sorting', () => {
    const analysisDesc = computeGroupingAnalysis(SAMPLE_ITEMS, 'supply', 'defect', 'desc');
    expect(analysisDesc.totalGroups).toBe(2);
    expect(analysisDesc.groups[0].name).toBe('T5/7F/AVSU701');
    expect(analysisDesc.groups[0].defect).toBe(1);
    expect(analysisDesc.defectGroup?.name).toBe('T5/7F/AVSU701');
    expect(analysisDesc.pendingGroup?.name).toBe('T4/4F/AVSU401');
    expect(analysisDesc.pendingGroup?.pendingRate).toBe(50);
    expect(analysisDesc.avgPassRate).toBe(50);

    const analysisAsc = computeGroupingAnalysis(SAMPLE_ITEMS, 'supply', 'defect', 'asc');
    expect(analysisAsc.groups[0].name).toBe('T4/4F/AVSU401');
    expect(analysisAsc.groups[1].name).toBe('T5/7F/AVSU701');

    // Natural floor sorting for name asc/desc
    const floorAsc = computeGroupingAnalysis(SAMPLE_ITEMS, 'floor', 'name', 'asc');
    expect(floorAsc.groups.map((g) => g.name)).toEqual(['4/F', '7/F']);
    const floorDesc = computeGroupingAnalysis(SAMPLE_ITEMS, 'floor', 'name', 'desc');
    expect(floorDesc.groups.map((g) => g.name)).toEqual(['7/F', '4/F']);
  });

  it('supports bidirectional sorting in table view (tuNo, tuNoIgnoreGas, status)', () => {
    const baseCriteria = {
      searchQuery: '',
      filterGas: [],
      filterStatus: [],
      filterSupply: [],
      filterTower: [],
      filterFloor: [],
    };
    const tuDesc = filterAndSortItems(SAMPLE_ITEMS, baseCriteria, 'tuNo', 'desc');
    expect(tuDesc[0].tuNo).toBe('T5/7F/AVSU701/TU/VAC/01');
    expect(tuDesc[tuDesc.length - 1].tuNo).toBe('T4/4F/AVSU401/TU/MA4/01');

    const statusAsc = filterAndSortItems(SAMPLE_ITEMS, baseCriteria, 'status', 'asc');
    expect(statusAsc.map((i) => i.status)).toEqual(['Pending', 'Completed', 'Completed', 'Defect']);
    const statusDesc = filterAndSortItems(SAMPLE_ITEMS, baseCriteria, 'status', 'desc');
    expect(statusDesc.map((i) => i.status)).toEqual(['Defect', 'Completed', 'Completed', 'Pending']);

    const mixedGasItems: TuItem[] = [
      makeItem({ id: 'm1', tuNo: 'T5/7F/AVSU701/TU/MA4/02', gasType: 'MA4' }),
      makeItem({ id: 'm2', tuNo: 'T5/7F/AVSU701/TU/VAC/01', gasType: 'VAC' }),
      makeItem({ id: 'm3', tuNo: 'T5/7F/AVSU701/TU/OXY/02', gasType: 'OXY' }),
      makeItem({ id: 'm4', tuNo: 'T5/7F/AVSU701/TU/MA4/01', gasType: 'MA4' }),
      makeItem({ id: 'm5', tuNo: 'T5/7F/AVSU701/TU/OXY/01', gasType: 'OXY' }),
      makeItem({ id: 'm6', tuNo: 'T5/7F/AVSU701/TU/VAC/02', gasType: 'VAC' }),
    ];

    const ignoreGasAsc = filterAndSortItems(mixedGasItems, baseCriteria, 'tuNoIgnoreGas', 'asc');
    expect(ignoreGasAsc.map((i) => i.tuNo)).toEqual([
      'T5/7F/AVSU701/TU/OXY/01',
      'T5/7F/AVSU701/TU/VAC/01',
      'T5/7F/AVSU701/TU/MA4/01',
      'T5/7F/AVSU701/TU/OXY/02',
      'T5/7F/AVSU701/TU/VAC/02',
      'T5/7F/AVSU701/TU/MA4/02',
    ]);

    const ignoreGasDesc = filterAndSortItems(mixedGasItems, baseCriteria, 'tuNoIgnoreGas', 'desc');
    expect(ignoreGasDesc.map((i) => i.tuNo)).toEqual([
      'T5/7F/AVSU701/TU/OXY/02',
      'T5/7F/AVSU701/TU/VAC/02',
      'T5/7F/AVSU701/TU/MA4/02',
      'T5/7F/AVSU701/TU/OXY/01',
      'T5/7F/AVSU701/TU/VAC/01',
      'T5/7F/AVSU701/TU/MA4/01',
    ]);
  });

  it('groups by schedule status for both Dashboard and Table views and keeps null onTimeRate last', () => {
    const scheduledItems: TuItem[] = [
      makeItem({
        id: 's1',
        tuNo: 'T5/7F/AVSU701/TU/OXY/01',
        status: 'Completed',
        targetDate: '2026-12-10',
        inspectedAt: '2026-12-09T08:00:00.000Z', // on_time
      }),
      makeItem({
        id: 's2',
        tuNo: 'T5/7F/AVSU701/TU/OXY/02',
        status: 'Pending',
        targetDate: '2026-12-05', // delayed (overdue unfinished)
      }),
      makeItem({
        id: 's3',
        tuNo: 'T4/4F/AVSU401/TU/MA4/01',
        supply: 'T4/4F/AVSU 401',
        floor: '4/F',
        status: 'Pending',
        targetDate: '2026-12-20', // upcoming
      }),
      makeItem({
        id: 's4',
        tuNo: 'T4/4F/AVSU401/TU/MA4/02',
        supply: 'T4/4F/AVSU 401',
        floor: '4/F',
        status: 'Pending',
        targetDate: '', // none
      }),
    ];

    const groupedTable = groupItemsByDimension(scheduledItems, 'schedule', '2026-12-10');
    expect(Object.keys(groupedTable)).toEqual([
      '完成時效: 準時',
      '完成時效: 延誤',
      '完成時效: 未到期',
      '完成時效: 未設定日期',
    ]);

    const analysisDesc = computeGroupingAnalysis(
      scheduledItems,
      'schedule',
      'onTimeRate',
      'desc',
      '2026-12-10',
    );
    expect(analysisDesc.groups.map((g) => g.name)).toEqual(['準時', '延誤', '未到期', '未設定日期']);

    const analysisAsc = computeGroupingAnalysis(
      scheduledItems,
      'schedule',
      'onTimeRate',
      'asc',
      '2026-12-10',
    );
    expect(analysisAsc.groups.map((g) => g.name)).toEqual(['延誤', '準時', '未到期', '未設定日期']);
  });

  it('narrows cascading filter options (Tower -> Floor -> AVSU -> Gas) and prunes invalid downstream selections', () => {
    const items: TuItem[] = [
      ...SAMPLE_ITEMS,
      makeItem({
        id: '5',
        tuNo: 'T5/8F/AVSU801/TU/CO2/01',
        supply: 'T5/8F/AVSU 801',
        gasType: 'CO2',
        floor: '8/F',
      }),
    ];

    // No filter selected -> all options available
    const allOpts = computeCascadingFilterOptions(items, { tower: [], floor: [], supply: [] });
    expect(allOpts.uniqueTowers).toEqual(['T4', 'T5']);
    expect(allOpts.uniqueFloors).toEqual(['4/F', '7/F', '8/F']);
    expect(allOpts.uniqueGases).toEqual(['OXY', 'VAC', 'MA4', 'CO2']);

    // Selecting Tower T5 narrows floors to 7/F & 8/F, supplies to T5 ones, gases to OXY/VAC/CO2
    const t5Opts = computeCascadingFilterOptions(items, { tower: ['T5'], floor: [], supply: [] });
    expect(t5Opts.uniqueFloors).toEqual(['7/F', '8/F']);
    expect(t5Opts.uniqueSupplies).toEqual(['T5/7F/AVSU701', 'T5/8F/AVSU801']);
    expect(t5Opts.uniqueGases).toEqual(['OXY', 'VAC', 'CO2']);

    // Selecting Floor 7/F narrows AVSU to AVSU701 and Gas to OXY/VAC
    const t5f7Opts = computeCascadingFilterOptions(items, {
      tower: ['T5'],
      floor: ['7/F'],
      supply: [],
    });
    expect(t5f7Opts.uniqueSupplies).toEqual(['T5/7F/AVSU701']);
    expect(t5f7Opts.uniqueGases).toEqual(['OXY', 'VAC']);

    // Selecting AVSU801 narrows Gas to CO2 only
    const avsu801Opts = computeCascadingFilterOptions(items, {
      tower: ['T5'],
      floor: ['8/F'],
      supply: ['T5/8F/AVSU801'],
    });
    expect(avsu801Opts.uniqueGases).toEqual(['CO2']);

    // Switching Tower from T5 to T4 prunes invalid downstream floor/supply/gas selections
    const pruned = pruneCascadingFilters(items, {
      status: ['Completed'],
      schedule: ['on_time'],
      fullTest: ['full_test'],
      inspector: ['陳大文'],
      tower: ['T4'],
      floor: ['7/F', '4/F'],
      supply: ['T5/7F/AVSU701', 'T4/4F/AVSU401'],
      gas: ['OXY', 'MA4'],
    });
    expect(pruned).toEqual({
      status: ['Completed'],
      schedule: ['on_time'],
      fullTest: ['full_test'],
      inspector: ['陳大文'],
      tower: ['T4'],
      floor: ['4/F'],
      supply: ['T4/4F/AVSU401'],
      gas: ['MA4'],
    });

    // Filtering by fullTest separates Full Test, Cylinder Test, and Standard items
    const mixedFullTest = [
      makeItem({ id: 'ft-1', tuNo: 'T5/7F/AVSU701/TU/OXY/01', isFullTest: true }),
      makeItem({ id: 'ft-2', tuNo: 'T5/7F/AVSU701/TU/OXY/02', isFullTest: false }),
      makeItem({ id: 'ft-3', tuNo: 'T5/7F/AVSU701/TU/OXY/03', isCylinderTest: true }),
    ];
    const onlyFull = filterAndSortItems(
      mixedFullTest,
      {
        searchQuery: '',
        filterGas: [],
        filterStatus: [],
        filterFullTest: ['full_test'],
        filterSupply: [],
        filterTower: [],
        filterFloor: [],
      },
      'tuNo',
    );
    expect(onlyFull.map((i) => i.id)).toEqual(['ft-1']);

    const onlyCylinder = filterAndSortItems(
      mixedFullTest,
      {
        searchQuery: '',
        filterGas: [],
        filterStatus: [],
        filterFullTest: ['cylinder_test'],
        filterSupply: [],
        filterTower: [],
        filterFloor: [],
      },
      'tuNo',
    );
    expect(onlyCylinder.map((i) => i.id)).toEqual(['ft-3']);

    const onlyStandard = filterAndSortItems(
      mixedFullTest,
      {
        searchQuery: '',
        filterGas: [],
        filterStatus: [],
        filterFullTest: ['standard'],
        filterSupply: [],
        filterTower: [],
        filterFloor: [],
      },
      'tuNo',
    );
    expect(onlyStandard.map((i) => i.id)).toEqual(['ft-2']);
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

  it('counts Cylinder Test TUs as 2 across KPI stats, grouping analysis, and QC performance stats', () => {
    const items: TuItem[] = [
      // Regular completed TU -> 1 total, 1 completed
      makeItem({
        id: 'c1',
        tuNo: 'T5/7F/AVSU701/TU/OXY/01',
        status: 'Completed',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-10T03:00:00.000Z',
      }),
      // Cylinder TU: formal Pending, Cylinder Test passed by 李小明 -> 2 total (1 completed, 1 pending)
      makeItem({
        id: 'c2',
        tuNo: 'T5/7F/AVSU701/TU/OXY/02',
        status: 'Pending',
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_oxy_conc: {
            value: '99.8',
            inspectedBy: '李小明',
            inspectedAt: '2026-12-09T03:00:00.000Z',
          },
          cyl_oxy_particulate: {
            value: 'pass',
            inspectedBy: '李小明',
            inspectedAt: '2026-12-09T03:00:00.000Z',
          },
        },
      }),
      // Cylinder TU: formal Completed by 陳大文, Cylinder Test failed by 李小明 -> 2 total (1 completed, 1 defect)
      makeItem({
        id: 'c3',
        tuNo: 'T5/7F/AVSU701/TU/OXY/03',
        status: 'Completed',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-10T05:00:00.000Z',
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_oxy_conc: {
            value: '98.0',
            inspectedBy: '李小明',
            inspectedAt: '2026-12-09T04:00:00.000Z',
          },
          cyl_oxy_particulate: {
            value: 'pass',
            inspectedBy: '李小明',
            inspectedAt: '2026-12-09T04:00:00.000Z',
          },
        },
      }),
    ];

    const stats = computeStats(items);
    expect(stats).toMatchObject({
      total: 5,
      completed: 3,
      defect: 1,
      pending: 1,
      rate: 60,
    });

    const grouped = computeGroupingAnalysis(items, 'supply', 'total', 'desc');
    expect(grouped.groups[0]).toMatchObject({
      total: 5,
      completed: 3,
      defect: 1,
      pending: 1,
      passRate: 60,
    });

    const qcStats = computeQcPerformanceStats(items, ['陳大文', '李小明']);
    expect(qcStats.totalInspectedTu).toBe(4);
    expect(qcStats.rows.find((r) => r.inspector === '陳大文')).toMatchObject({
      inspectedTotal: 2,
      completed: 2,
      defect: 0,
      workDays: 1,
    });
    expect(qcStats.rows.find((r) => r.inspector === '李小明')).toMatchObject({
      inspectedTotal: 2,
      completed: 1,
      defect: 1,
      workDays: 1,
    });
  });

  it('filters by QC inspector across formal & cylinder test results and supports unassigned option', () => {
    const items: TuItem[] = [
      makeItem({
        id: 'i1',
        tuNo: 'T5/7F/AVSU701/TU/OXY/01',
        status: 'Completed',
        inspectedBy: '陳大文',
      }),
      makeItem({
        id: 'i2',
        tuNo: 'T5/7F/AVSU701/TU/OXY/02',
        status: 'Pending',
        inspectedBy: '',
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_oxy_conc: { value: '99.8', inspectedBy: '李小明' },
        },
      }),
      makeItem({
        id: 'i3',
        tuNo: 'T5/7F/AVSU701/TU/OXY/03',
        status: 'Completed',
        inspectedBy: '陳大文',
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_oxy_conc: { value: '99.9', inspectedBy: '李小明' },
        },
      }),
      makeItem({
        id: 'i4',
        tuNo: 'T5/7F/AVSU701/TU/OXY/04',
        status: 'Pending',
        inspectedBy: '',
        isCylinderTest: false,
        cylinderTestResults: {
          // stale cylinder data when isCylinderTest is false should be ignored
          cyl_oxy_conc: { value: '99.9', inspectedBy: '舊人員' },
        },
      }),
    ];

    expect(getItemInspectors(items[2])).toEqual(['陳大文', '李小明']);
    expect(getItemInspectors(items[3])).toEqual([]);

    expect(extractUniqueInspectors(items, ['王五', '陳大文'])).toEqual([
      '王五',
      '陳大文',
      '李小明',
    ]);

    const baseCriteria = {
      searchQuery: '',
      filterGas: [],
      filterStatus: [],
      filterSupply: [],
      filterTower: [],
      filterFloor: [],
    };

    const byChan = filterAndSortItems(
      items,
      { ...baseCriteria, filterInspector: ['陳大文'] },
      'tuNo',
    );
    expect(byChan.map((i) => i.id)).toEqual(['i1', 'i3']);

    const byLee = filterAndSortItems(
      items,
      { ...baseCriteria, filterInspector: ['李小明'] },
      'tuNo',
    );
    expect(byLee.map((i) => i.id)).toEqual(['i2', 'i3']);

    const unassigned = filterAndSortItems(
      items,
      { ...baseCriteria, filterInspector: [UNASSIGNED_INSPECTOR_FILTER] },
      'tuNo',
    );
    expect(unassigned.map((i) => i.id)).toEqual(['i4']);

    const leeOrUnassigned = filterAndSortItems(
      items,
      { ...baseCriteria, filterInspector: ['李小明', UNASSIGNED_INSPECTOR_FILTER] },
      'tuNo',
    );
    expect(leeOrUnassigned.map((i) => i.id)).toEqual(['i2', 'i3', 'i4']);
  });
});
