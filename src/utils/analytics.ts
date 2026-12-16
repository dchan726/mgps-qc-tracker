import { GAS_KEYS, STATUS_KEYS, UNASSIGNED_INSPECTOR_FILTER } from '../config/constants';
import type {
  DashboardSortBy,
  FilterCriteria,
  GroupAnalysisItem,
  GroupDimension,
  GroupingAnalysisResult,
  MultiFilterValues,
  QcDailyCount,
  QcPerformanceRow,
  QcPerformanceSummary,
  QcStats,
  QcTestCriteriaByGas,
  SortDirection,
  TableGroupBy,
  TableSortBy,
  TuItem,
} from '../types/qc';
import {
  cleanSupplyZone,
  extractFloor,
  extractTower,
  getDimensionValue,
  getFloorSortWeight,
  stripGasFromTuNo,
} from './normalizers';
import {
  DEFAULT_HTM0201_CRITERIA,
  getCylinderOverallStatus,
  getItemTestCounts,
} from './qcCriteria';
import { computeScheduleStats, evaluateItemSchedule } from './schedule';

export const getItemInspectors = (item: TuItem): string[] => {
  const names = new Set<string>();
  const main = String(item.inspectedBy || '').trim();
  if (main) names.add(main);
  if (item.isCylinderTest) {
    const cylHeader = String(item.cylinderInspectedBy || '').trim();
    if (cylHeader) names.add(cylHeader);
    if (item.cylinderTestResults) {
      Object.values(item.cylinderTestResults).forEach((res) => {
        const cyl = String(res?.inspectedBy || '').trim();
        if (cyl) names.add(cyl);
      });
    }
  }
  return Array.from(names);
};

export const extractUniqueInspectors = (data: TuItem[], rosterNames: string[] = []): string[] => {
  const result: string[] = [];
  const seen = new Set<string>();

  rosterNames.forEach((raw) => {
    const name = String(raw || '').trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      result.push(name);
    }
  });

  const extras = new Set<string>();
  for (const item of data) {
    if (!item) continue;
    getItemInspectors(item).forEach((name) => {
      if (!seen.has(name)) extras.add(name);
    });
  }

  Array.from(extras)
    .sort((a, b) => a.localeCompare(b, 'zh-Hant'))
    .forEach((name) => {
      seen.add(name);
      result.push(name);
    });

  return result;
};

export const filterAndSortItems = (
  data: TuItem[],
  criteria: FilterCriteria,
  sortBy: TableSortBy,
  sortDir: SortDirection = 'asc',
): TuItem[] => {
  const query = criteria.searchQuery.toLowerCase().trim();
  const factor = sortDir === 'desc' ? -1 : 1;

  return data
    .filter((item) => {
      if (!item) return false;
      const tuNo = String(item.tuNo || '');
      const nistNo = String(item.nistNo || '');
      const facility = String(item.facility || '');
      const remark = String(item.remark || '');
      const cleanSupply = cleanSupplyZone(item.supply, tuNo);
      const tower = extractTower(item.supply, tuNo, item.floor, item.tower);
      const floorLabel = extractFloor(item.floor, item.supply, tuNo);

      const matchSearch =
        query === '' ||
        tuNo.toLowerCase().includes(query) ||
        nistNo.toLowerCase().includes(query) ||
        facility.toLowerCase().includes(query) ||
        cleanSupply.toLowerCase().includes(query) ||
        tower.toLowerCase().includes(query) ||
        floorLabel.toLowerCase().includes(query) ||
        String(item.floor || '').toLowerCase().includes(query) ||
        remark.toLowerCase().includes(query);

      const matchGas = criteria.filterGas.length === 0 || criteria.filterGas.includes(item.gasType);
      const matchStatus =
        criteria.filterStatus.length === 0 || criteria.filterStatus.includes(item.status);
      const scheduleFilter = criteria.filterSchedule || [];
      const matchSchedule =
        scheduleFilter.length === 0 ||
        scheduleFilter.includes(evaluateItemSchedule(item).status);
      const fullTestFilter = criteria.filterFullTest || [];
      const matchFullTest =
        fullTestFilter.length === 0 ||
        (fullTestFilter.includes('full_test') && Boolean(item.isFullTest)) ||
        (fullTestFilter.includes('cylinder_test') && Boolean(item.isCylinderTest)) ||
        (fullTestFilter.includes('standard') && !item.isFullTest && !item.isCylinderTest);
      const inspectorFilter = criteria.filterInspector || [];
      const matchInspector =
        inspectorFilter.length === 0 ||
        (() => {
          const itemInspectors = getItemInspectors(item);
          if (itemInspectors.length === 0) {
            return inspectorFilter.includes(UNASSIGNED_INSPECTOR_FILTER);
          }
          return itemInspectors.some((name) => inspectorFilter.includes(name));
        })();
      const matchSupply =
        criteria.filterSupply.length === 0 || criteria.filterSupply.includes(cleanSupply);
      const matchTower =
        criteria.filterTower.length === 0 || criteria.filterTower.includes(tower);
      const matchFloor =
        criteria.filterFloor.length === 0 || criteria.filterFloor.includes(floorLabel);

      return (
        matchSearch &&
        matchGas &&
        matchStatus &&
        matchSchedule &&
        matchFullTest &&
        matchInspector &&
        matchSupply &&
        matchTower &&
        matchFloor
      );
    })
    .sort((a, b) => {
      if (sortBy === 'tuNo') {
        return (
          String(a.tuNo || '').localeCompare(String(b.tuNo || ''), undefined, {
            numeric: true,
          }) * factor
        );
      }
      if (sortBy === 'tuNoIgnoreGas') {
        const keyA = stripGasFromTuNo(a.tuNo, a.gasType);
        const keyB = stripGasFromTuNo(b.tuNo, b.gasType);
        const cmp = keyA.localeCompare(keyB, undefined, { numeric: true });
        if (cmp !== 0) return cmp * factor;

        const gasIdxA = GAS_KEYS.indexOf(a.gasType as (typeof GAS_KEYS)[number]);
        const gasIdxB = GAS_KEYS.indexOf(b.gasType as (typeof GAS_KEYS)[number]);
        const rankA = gasIdxA === -1 ? GAS_KEYS.length : gasIdxA;
        const rankB = gasIdxB === -1 ? GAS_KEYS.length : gasIdxB;
        if (rankA !== rankB) return rankA - rankB;

        return String(a.tuNo || '').localeCompare(String(b.tuNo || ''), undefined, {
          numeric: true,
        });
      }
      if (sortBy === 'status') {
        const idxA = STATUS_KEYS.indexOf(a.status);
        const idxB = STATUS_KEYS.indexOf(b.status);
        if (idxA !== idxB) return (idxA - idxB) * factor;
        return String(a.status || '').localeCompare(String(b.status || '')) * factor;
      }
      return 0;
    });
};

export const groupItemsByDimension = (
  items: TuItem[],
  groupBy: TableGroupBy,
  todayDateKey?: string,
): Record<string, TuItem[]> => {
  if (groupBy === 'none') {
    return { '所有檢測點位 (無分組)': items };
  }

  const groups: Record<string, TuItem[]> = {};
  for (const item of items) {
    const key = getDimensionValue(item, groupBy, true, todayDateKey);
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }
  return groups;
};

const sortFloors = (floors: Iterable<string>): string[] =>
  Array.from(floors).sort((a, b) => {
    const diff = getFloorSortWeight(a) - getFloorSortWeight(b);
    return diff !== 0 ? diff : a.localeCompare(b, undefined, { numeric: true });
  });

const sortGasCodes = (gasSet: Set<string>, fallbackAllWhenEmpty: boolean): string[] => {
  if (gasSet.size === 0 && fallbackAllWhenEmpty) return [...GAS_KEYS];
  const knownSet = new Set<string>(GAS_KEYS);
  const extra = Array.from(gasSet)
    .filter((g) => !knownSet.has(g))
    .sort();
  return [...GAS_KEYS.filter((g) => gasSet.has(g)), ...extra];
};

export const extractUniqueOptions = (data: TuItem[]) => {
  const supplySet = new Set<string>();
  const towerSet = new Set<string>();
  const floorSet = new Set<string>();
  const gasSet = new Set<string>();

  for (const d of data) {
    if (!d) continue;
    const zone = cleanSupplyZone(d.supply, d.tuNo);
    if (zone) supplySet.add(zone);

    const tw = extractTower(d.supply, d.tuNo, d.floor, d.tower);
    if (tw) towerSet.add(tw);

    const fl = extractFloor(d.floor, d.supply, d.tuNo);
    if (fl) floorSet.add(fl);

    if (d.gasType) gasSet.add(d.gasType);
  }

  return {
    uniqueSupplies: Array.from(supplySet).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    ),
    uniqueTowers: Array.from(towerSet).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    ),
    uniqueFloors: sortFloors(floorSet),
    uniqueGases: sortGasCodes(gasSet, data.length === 0),
  };
};

export interface CascadingFilterOptions {
  uniqueTowers: string[];
  uniqueFloors: string[];
  uniqueSupplies: string[];
  uniqueGases: string[];
}

/**
 * Computes cascading filter options along the chain:
 * Tower (大樓/座) -> Floor (樓層) -> AVSU (supply) -> Gas Type (氣體種類).
 */
export const computeCascadingFilterOptions = (
  data: TuItem[],
  filters: Pick<MultiFilterValues, 'tower' | 'floor' | 'supply'>,
): CascadingFilterOptions => {
  const towerSet = new Set<string>();
  const floorSet = new Set<string>();
  const supplySet = new Set<string>();
  const gasSet = new Set<string>();

  const hasTower = filters.tower.length > 0;
  const hasFloor = filters.floor.length > 0;
  const hasSupply = filters.supply.length > 0;

  for (const d of data) {
    if (!d) continue;
    const tw = extractTower(d.supply, d.tuNo, d.floor, d.tower);
    if (tw) towerSet.add(tw);

    if (hasTower && !filters.tower.includes(tw)) continue;
    const fl = extractFloor(d.floor, d.supply, d.tuNo);
    if (fl) floorSet.add(fl);

    if (hasFloor && !filters.floor.includes(fl)) continue;
    const sup = cleanSupplyZone(d.supply, d.tuNo);
    if (sup) supplySet.add(sup);

    if (hasSupply && !filters.supply.includes(sup)) continue;
    if (d.gasType) gasSet.add(d.gasType);
  }

  return {
    uniqueTowers: Array.from(towerSet).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    ),
    uniqueFloors: sortFloors(floorSet),
    uniqueSupplies: Array.from(supplySet).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    ),
    uniqueGases: sortGasCodes(gasSet, data.length === 0),
  };
};

/**
 * Prunes downstream cascading selections (floor -> supply -> gas) that are no longer
 * valid after an upstream selection changes. Keeps selections intact when data is empty.
 */
export const pruneCascadingFilters = (
  data: TuItem[],
  filters: MultiFilterValues,
): MultiFilterValues => {
  if (data.length === 0) return filters;

  const afterTower = computeCascadingFilterOptions(data, {
    tower: filters.tower,
    floor: [],
    supply: [],
  });
  const validFloors = new Set(afterTower.uniqueFloors);
  const nextFloor = filters.floor.filter((fl) => validFloors.has(fl));

  const afterFloor = computeCascadingFilterOptions(data, {
    tower: filters.tower,
    floor: nextFloor,
    supply: [],
  });
  const validSupplies = new Set(afterFloor.uniqueSupplies);
  const nextSupply = filters.supply.filter((sup) => validSupplies.has(sup));

  const afterSupply = computeCascadingFilterOptions(data, {
    tower: filters.tower,
    floor: nextFloor,
    supply: nextSupply,
  });
  const validGases = new Set(afterSupply.uniqueGases);
  const nextGas = filters.gas.filter((g) => validGases.has(g));

  return {
    ...filters,
    floor: nextFloor,
    supply: nextSupply,
    gas: nextGas,
  };
};

export const computeStats = (
  items: TuItem[],
  todayDateKey?: string,
  qcCriteria: QcTestCriteriaByGas = DEFAULT_HTM0201_CRITERIA,
): QcStats => {
  let total = 0;
  let completed = 0;
  let defect = 0;
  let pending = 0;

  for (const d of items) {
    const counts = getItemTestCounts(d, qcCriteria);
    total += counts.total;
    completed += counts.completed;
    defect += counts.defect;
    pending += counts.pending;
  }

  const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const schedule = computeScheduleStats(items, todayDateKey);

  return { total, completed, defect, pending, rate, ...schedule };
};

export const computeGroupingAnalysis = (
  items: TuItem[],
  dashboardGroupBy: GroupDimension,
  dashboardSort: DashboardSortBy,
  dashboardSortDir: SortDirection = 'desc',
  todayDateKey?: string,
  qcCriteria: QcTestCriteriaByGas = DEFAULT_HTM0201_CRITERIA,
): GroupingAnalysisResult => {
  if (items.length === 0) {
    return {
      groups: [],
      topGroup: null,
      defectGroup: null,
      pendingGroup: null,
      avgPassRate: 0,
      totalGroups: 0,
    };
  }

  interface RawGroup {
    name: string;
    rawKey: string;
    items: TuItem[];
    total: number;
    completed: number;
    defect: number;
    pending: number;
    gases: Set<string>;
    defectsList: TuItem[];
  }

  const groupsMap: Record<string, RawGroup> = {};

  for (const item of items) {
    const key = getDimensionValue(item, dashboardGroupBy, false, todayDateKey);

    if (!groupsMap[key]) {
      const rawField =
        dashboardGroupBy === 'schedule'
          ? evaluateItemSchedule(item, todayDateKey).status
          : dashboardGroupBy in item
            ? String(item[dashboardGroupBy as keyof TuItem] || key)
            : key;
      groupsMap[key] = {
        name: key,
        rawKey: rawField,
        items: [],
        total: 0,
        completed: 0,
        defect: 0,
        pending: 0,
        gases: new Set<string>(),
        defectsList: [],
      };
    }

    const g = groupsMap[key];
    const counts = getItemTestCounts(item, qcCriteria);
    g.items.push(item);
    g.total += counts.total;
    g.completed += counts.completed;
    g.defect += counts.defect;
    g.pending += counts.pending;
    if (counts.defect > 0) {
      g.defectsList.push(item);
    }

    if (item.gasType) g.gases.add(item.gasType);
  }

  const groupsList: GroupAnalysisItem[] = Object.values(groupsMap).map((g) => ({
    ...g,
    ...computeScheduleStats(g.items, todayDateKey),
    passRate: g.total > 0 ? Math.round((g.completed / g.total) * 100) : 0,
    defectRate: g.total > 0 ? Math.round((g.defect / g.total) * 100) : 0,
    pendingRate: g.total > 0 ? Math.round((g.pending / g.total) * 100) : 0,
  }));

  const factor = dashboardSortDir === 'asc' ? 1 : -1;

  groupsList.sort((a, b) => {
    if (dashboardSort === 'total') return (a.total - b.total) * factor;
    if (dashboardSort === 'passRate') return (a.passRate - b.passRate) * factor;
    if (dashboardSort === 'defect') return (a.defect - b.defect) * factor;
    if (dashboardSort === 'delayed') {
      if (a.delayed !== b.delayed) return (a.delayed - b.delayed) * factor;
      return (a.maxDelayDays - b.maxDelayDays) * factor;
    }
    if (dashboardSort === 'onTimeRate') {
      if (a.onTimeRate === null && b.onTimeRate === null) return 0;
      if (a.onTimeRate === null) return 1;
      if (b.onTimeRate === null) return -1;
      return (a.onTimeRate - b.onTimeRate) * factor;
    }
    if (dashboardSort === 'name') {
      if (dashboardGroupBy === 'floor') {
        const diff = getFloorSortWeight(a.name) - getFloorSortWeight(b.name);
        if (diff !== 0) return diff * factor;
      }
      return (
        String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant', {
          numeric: true,
        }) * factor
      );
    }
    return (a.total - b.total) * factor;
  });

  const topGroup = [...groupsList].sort((a, b) => b.passRate - a.passRate)[0] || null;
  const defectGroup = [...groupsList].sort((a, b) => b.defect - a.defect)[0] || null;
  const pendingGroup =
    [...groupsList].sort((a, b) => b.pendingRate - a.pendingRate || b.pending - a.pending)[0] ||
    null;
  const avgPassRate = Math.round(
    groupsList.reduce((acc, curr) => acc + curr.passRate, 0) / (groupsList.length || 1),
  );

  return {
    groups: groupsList,
    topGroup,
    defectGroup,
    pendingGroup,
    avgPassRate,
    totalGroups: groupsList.length,
  };
};

const toLocalDateKey = (iso: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/**
 * Computes per-QC inspector TU count (Completed + Defect) and unique working days.
 * Optionally filters by local date range (inclusive YYYY-MM-DD).
 */
export const computeQcPerformanceStats = (
  items: TuItem[],
  rosterNames: string[] = [],
  dateRange?: { startDate?: string; endDate?: string },
  qcCriteria: QcTestCriteriaByGas = DEFAULT_HTM0201_CRITERIA,
): QcPerformanceSummary => {
  const startDate = dateRange?.startDate || '';
  const endDate = dateRange?.endDate || '';

  interface Acc {
    inspector: string;
    completed: number;
    defect: number;
    lastInspectedAt: string;
    gasCounts: Record<string, number>;
    days: Record<string, QcDailyCount>;
  }

  const accMap: Record<string, Acc> = {};
  const gasTotals: Record<string, number> = {};

  // Pre-seed configured QC roster so zero-activity inspectors are also visible
  rosterNames.forEach((rawName) => {
    const name = rawName.trim();
    if (name && !accMap[name]) {
      accMap[name] = {
        inspector: name,
        completed: 0,
        defect: 0,
        lastInspectedAt: '',
        gasCounts: {},
        days: {},
      };
    }
  });

  const recordSlot = (
    inspectorRaw: string,
    inspectedAt: string,
    slotStatus: 'Completed' | 'Defect',
    gasKey: string,
  ) => {
    const inspector = String(inspectorRaw || '').trim();
    if (!inspector) return;

    const dateKey = toLocalDateKey(inspectedAt);
    if (startDate && (!dateKey || dateKey < startDate)) return;
    if (endDate && (!dateKey || dateKey > endDate)) return;

    if (!accMap[inspector]) {
      accMap[inspector] = {
        inspector,
        completed: 0,
        defect: 0,
        lastInspectedAt: '',
        gasCounts: {},
        days: {},
      };
    }

    const entry = accMap[inspector];
    if (slotStatus === 'Completed') entry.completed += 1;
    else entry.defect += 1;

    entry.gasCounts[gasKey] = (entry.gasCounts[gasKey] || 0) + 1;
    gasTotals[gasKey] = (gasTotals[gasKey] || 0) + 1;

    if (inspectedAt && inspectedAt > entry.lastInspectedAt) {
      entry.lastInspectedAt = inspectedAt;
    }

    if (dateKey) {
      if (!entry.days[dateKey]) {
        entry.days[dateKey] = {
          date: dateKey,
          total: 0,
          completed: 0,
          defect: 0,
          gasCounts: {},
        };
      }
      entry.days[dateKey].total += 1;
      if (slotStatus === 'Completed') entry.days[dateKey].completed += 1;
      else entry.days[dateKey].defect += 1;
      entry.days[dateKey].gasCounts[gasKey] = (entry.days[dateKey].gasCounts[gasKey] || 0) + 1;
    }
  };

  for (const item of items) {
    if (!item) continue;
    const gasKey = String(item.gasType || '').trim().toUpperCase() || 'OTHER';

    if (item.status === 'Completed' || item.status === 'Defect') {
      recordSlot(item.inspectedBy, item.inspectedAt, item.status, gasKey);
    }

    if (item.isCylinderTest) {
      const cylStatus = getCylinderOverallStatus(item, qcCriteria);
      if (cylStatus === 'Completed' || cylStatus === 'Defect') {
        let cylInspector = String(item.cylinderInspectedBy || '').trim();
        let cylInspectedAt = String(item.cylinderInspectedAt || '').trim();
        if (!cylInspector || !cylInspectedAt) {
          let latestEntryBy = '';
          let latestEntryAt = '';
          Object.values(item.cylinderTestResults || {}).forEach((res) => {
            if (res.inspectedBy && (!latestEntryAt || (res.inspectedAt || '') >= latestEntryAt)) {
              latestEntryBy = res.inspectedBy;
              latestEntryAt = res.inspectedAt || '';
            }
          });
          if (!cylInspector) cylInspector = latestEntryBy;
          if (!cylInspectedAt) cylInspectedAt = latestEntryAt;
        }
        recordSlot(
          cylInspector || item.inspectedBy,
          cylInspectedAt || item.inspectedAt,
          cylStatus,
          gasKey,
        );
      }
    }
  }

  const rows: QcPerformanceRow[] = Object.values(accMap)
    .map((acc) => {
      const inspectedTotal = acc.completed + acc.defect;
      const dailyBreakdown = Object.values(acc.days).sort((a, b) => b.date.localeCompare(a.date));
      const workDays = dailyBreakdown.length;
      const avgPerDay = workDays > 0 ? Math.round((inspectedTotal / workDays) * 10) / 10 : 0;

      return {
        inspector: acc.inspector,
        inspectedTotal,
        completed: acc.completed,
        defect: acc.defect,
        workDays,
        avgPerDay,
        lastInspectedAt: acc.lastInspectedAt,
        gasCounts: acc.gasCounts,
        dailyBreakdown,
      };
    })
    .sort((a, b) => {
      if (b.inspectedTotal !== a.inspectedTotal) return b.inspectedTotal - a.inspectedTotal;
      if (b.workDays !== a.workDays) return b.workDays - a.workDays;
      return a.inspector.localeCompare(b.inspector, 'zh-Hant');
    });

  const activeInspectorCount = rows.filter((r) => r.inspectedTotal > 0).length;
  const totalInspectedTu = rows.reduce((sum, r) => sum + r.inspectedTotal, 0);
  const totalWorkDays = rows.reduce((sum, r) => sum + r.workDays, 0);
  const avgTuPerWorkDay =
    totalWorkDays > 0 ? Math.round((totalInspectedTu / totalWorkDays) * 10) / 10 : 0;

  const knownSet = new Set<string>(GAS_KEYS);
  const extraGases = Object.keys(gasTotals)
    .filter((k) => !knownSet.has(k) && (gasTotals[k] || 0) > 0)
    .sort();
  const activeGasTypes = [
    ...GAS_KEYS.filter((k) => (gasTotals[k] || 0) > 0),
    ...extraGases,
  ];

  return {
    rows,
    activeInspectorCount,
    totalInspectedTu,
    totalWorkDays,
    avgTuPerWorkDay,
    gasTotals,
    activeGasTypes,
  };
};
