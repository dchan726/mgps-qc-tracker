import { GAS_KEYS } from '../config/constants';
import type {
  DashboardSortBy,
  FilterCriteria,
  GroupAnalysisItem,
  GroupDimension,
  GroupingAnalysisResult,
  QcDailyCount,
  QcPerformanceRow,
  QcPerformanceSummary,
  QcStats,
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
} from './normalizers';
import { computeScheduleStats, evaluateItemSchedule } from './schedule';

export const filterAndSortItems = (
  data: TuItem[],
  criteria: FilterCriteria,
  sortBy: TableSortBy,
): TuItem[] => {
  const query = criteria.searchQuery.toLowerCase().trim();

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
        matchSupply &&
        matchTower &&
        matchFloor
      );
    })
    .sort((a, b) => {
      if (sortBy === 'tuNo') {
        return String(a.tuNo || '').localeCompare(String(b.tuNo || ''), undefined, {
          numeric: true,
        });
      }
      if (sortBy === 'supply') {
        return cleanSupplyZone(a.supply, a.tuNo).localeCompare(cleanSupplyZone(b.supply, b.tuNo));
      }
      if (sortBy === 'status') {
        return String(a.status || '').localeCompare(String(b.status || ''));
      }
      return 0;
    });
};

export const groupItemsByDimension = (
  items: TuItem[],
  groupBy: TableGroupBy,
): Record<string, TuItem[]> => {
  if (groupBy === 'none') {
    return { '所有檢測點位 (無分組)': items };
  }

  const groups: Record<string, TuItem[]> = {};
  for (const item of items) {
    const key = getDimensionValue(item, groupBy, true);
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  }
  return groups;
};

export const extractUniqueOptions = (data: TuItem[]) => {
  const supplySet = new Set<string>();
  const towerSet = new Set<string>();
  const floorSet = new Set<string>();

  for (const d of data) {
    if (!d) continue;
    const zone = cleanSupplyZone(d.supply, d.tuNo);
    if (zone) supplySet.add(zone);

    const tw = extractTower(d.supply, d.tuNo, d.floor, d.tower);
    if (tw) towerSet.add(tw);

    const fl = extractFloor(d.floor, d.supply, d.tuNo);
    if (fl) floorSet.add(fl);
  }

  return {
    uniqueSupplies: Array.from(supplySet).sort(),
    uniqueTowers: Array.from(towerSet).sort(),
    uniqueFloors: Array.from(floorSet).sort((a, b) => {
      const diff = getFloorSortWeight(a) - getFloorSortWeight(b);
      return diff !== 0 ? diff : a.localeCompare(b, undefined, { numeric: true });
    }),
  };
};

export const computeStats = (items: TuItem[], todayDateKey?: string): QcStats => {
  const total = items.length;
  const completed = items.filter((d) => d.status === 'Completed').length;
  const defect = items.filter((d) => d.status === 'Defect').length;
  const pending = items.filter((d) => d.status === 'Pending').length;
  const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const schedule = computeScheduleStats(items, todayDateKey);

  return { total, completed, defect, pending, rate, ...schedule };
};

export const computeGroupingAnalysis = (
  items: TuItem[],
  dashboardGroupBy: GroupDimension,
  dashboardSort: DashboardSortBy,
  todayDateKey?: string,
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
    const key = getDimensionValue(item, dashboardGroupBy, false);

    if (!groupsMap[key]) {
      const rawField =
        dashboardGroupBy in item ? String(item[dashboardGroupBy as keyof TuItem] || key) : key;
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
    g.items.push(item);
    g.total += 1;
    if (item.status === 'Completed') g.completed += 1;
    else if (item.status === 'Defect') {
      g.defect += 1;
      g.defectsList.push(item);
    } else {
      g.pending += 1;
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

  groupsList.sort((a, b) => {
    if (dashboardSort === 'total_desc') return b.total - a.total;
    if (dashboardSort === 'total_asc') return a.total - b.total;
    if (dashboardSort === 'passRate_desc') return b.passRate - a.passRate;
    if (dashboardSort === 'passRate_asc') return a.passRate - b.passRate;
    if (dashboardSort === 'defect_desc') return b.defect - a.defect;
    if (dashboardSort === 'delayed_desc') {
      if (b.delayed !== a.delayed) return b.delayed - a.delayed;
      return b.maxDelayDays - a.maxDelayDays;
    }
    if (dashboardSort === 'onTimeRate_asc') {
      const ra = a.onTimeRate === null ? 999 : a.onTimeRate;
      const rb = b.onTimeRate === null ? 999 : b.onTimeRate;
      return ra - rb;
    }
    if (dashboardSort === 'name_asc') {
      return String(a.name || '').localeCompare(String(b.name || ''), 'zh-Hant');
    }
    return b.total - a.total;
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

  for (const item of items) {
    if (!item || (item.status !== 'Completed' && item.status !== 'Defect')) continue;
    const inspector = String(item.inspectedBy || '').trim();
    if (!inspector) continue;

    const dateKey = toLocalDateKey(item.inspectedAt);
    if (startDate && (!dateKey || dateKey < startDate)) continue;
    if (endDate && (!dateKey || dateKey > endDate)) continue;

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
    if (item.status === 'Completed') entry.completed += 1;
    else if (item.status === 'Defect') entry.defect += 1;

    const gasKey = String(item.gasType || '').trim().toUpperCase() || 'OTHER';
    entry.gasCounts[gasKey] = (entry.gasCounts[gasKey] || 0) + 1;
    gasTotals[gasKey] = (gasTotals[gasKey] || 0) + 1;

    if (item.inspectedAt && item.inspectedAt > entry.lastInspectedAt) {
      entry.lastInspectedAt = item.inspectedAt;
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
      if (item.status === 'Completed') entry.days[dateKey].completed += 1;
      else entry.days[dateKey].defect += 1;
      entry.days[dateKey].gasCounts[gasKey] = (entry.days[dateKey].gasCounts[gasKey] || 0) + 1;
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
