import {
  DEFAULT_REPORT_COLUMNS,
  GAS_KEYS,
  getGasConfig,
  getStatusConfig,
} from '../config/constants';
import type {
  QcStatus,
  QcTestCriteriaByGas,
  QcTestCriterion,
  QcTestItemResult,
  QcTestResultsMap,
  QcTestVerdict,
  ReportColumnConfig,
  ReportColumnKey,
  TuItem,
} from '../types/qc';
import { cleanSupplyZone, extractFloor, extractTower, getFloorSortWeight } from './normalizers';
import {
  DEFAULT_HTM0201_CRITERIA,
  evaluateTestItem,
  getApplicableCriteria,
  getCylinderCriteria,
  getCylinderOverallStatus,
  summarizeCylinderTests,
  summarizeItemTests,
} from './qcCriteria';
import { toLocalDateKey } from './schedule';

export type DailyReportTestTypeFilter = 'all' | 'standard' | 'full_test' | 'cylinder_test';
export type DailyReportVerdictFilter = 'all' | 'defect' | 'completed';

export interface DailyReportFilters {
  startDate: string;
  endDate: string;
  inspector: string; // 'all' or inspector name
  gas: string; // 'all' or gas code
  floor: string; // 'all' or floor label
  supply: string; // 'all' or AVSU label
  testType: DailyReportTestTypeFilter;
  verdict: DailyReportVerdictFilter;
}

export interface DailyReportEntry {
  key: string;
  item: TuItem;
  mode: 'formal' | 'cylinder';
  testTypeTag: 'Full Test' | 'Cylinder Test' | '一般測試';
  gasType: string;
  tower: string;
  floor: string;
  supply: string;
  resultStatus: QcStatus;
  inspector: string;
  inspectedAt: string;
  inspectedDateKey: string;
  inspectedTimeLabel: string;
  resultsMap: QcTestResultsMap;
}

export interface ColumnConcentrationAverage {
  criterionId: string;
  criterionName: string;
  unit: string;
  average: number;
  count: number;
}

export interface ReportConcentrationSummaryRow {
  gasType: string;
  gasName: string;
  mode: 'formal' | 'cylinder';
  criterionId: string;
  criterionName: string;
  unit: string;
  average: number;
  count: number;
}

export interface GasReportSection {
  gasType: string;
  gasName: string;
  formalColumns: QcTestCriterion[];
  formalRows: DailyReportEntry[];
  formalConcentrationAverages: Record<string, ColumnConcentrationAverage>;
  cylinderColumns: QcTestCriterion[];
  cylinderRows: DailyReportEntry[];
  cylinderConcentrationAverages: Record<string, ColumnConcentrationAverage>;
  totalCount: number;
  completedCount: number;
  defectCount: number;
  pendingCount: number;
}

export interface DailyReportData {
  sections: GasReportSection[];
  concentrationSummary: ReportConcentrationSummaryRow[];
  totalCount: number;
  completedCount: number;
  defectCount: number;
  pendingCount: number;
  fullTestCount: number;
  cylinderCount: number;
  availableInspectors: string[];
  availableGases: string[];
  availableFloors: string[];
  availableSupplies: string[];
}

const VALID_REPORT_COLUMN_KEYS = new Set<string>(DEFAULT_REPORT_COLUMNS.map((c) => c.key));

export const cloneReportColumns = (cols: ReportColumnConfig[]): ReportColumnConfig[] =>
  cols.map((c) => ({ ...c }));

export const sanitizeReportColumns = (raw: unknown): ReportColumnConfig[] => {
  const result: ReportColumnConfig[] = [];
  const seen = new Set<ReportColumnKey>();

  if (Array.isArray(raw)) {
    raw.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const e = entry as Record<string, unknown>;
      const key = String(e.key || '');
      if (!VALID_REPORT_COLUMN_KEYS.has(key)) return;
      const colKey = key as ReportColumnKey;
      if (seen.has(colKey)) return;
      seen.add(colKey);
      result.push({ key: colKey, visible: Boolean(e.visible) });
    });
  }

  DEFAULT_REPORT_COLUMNS.forEach((def) => {
    if (!seen.has(def.key)) {
      seen.add(def.key);
      result.push({ ...def });
    }
  });

  if (!result.some((c) => c.visible)) {
    const tuCol = result.find((c) => c.key === 'tuNo') || result[0];
    if (tuCol) tuCol.visible = true;
  }

  return result;
};

export const isConcentrationCriterion = (criterion: QcTestCriterion): boolean => {
  if (criterion.inputType !== 'number') return false;
  if (criterion.scope === 'full_test') return false;
  const name = String(criterion.name || '');
  const unit = String(criterion.unit || '');
  return name.includes('濃度') || /conc/i.test(name) || unit.includes('%');
};

export const parseConcentrationNumericValue = (result?: QcTestItemResult): number | null => {
  if (!result) return null;
  if (result.operator === '<=') return null;
  const raw = String(result.value ?? '').trim();
  if (!raw || /^(?:≤|<=|<)/.test(raw)) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
};

export const formatConcentrationAverage = (avg: number): string => avg.toFixed(2);

export const computeConcentrationAverages = (
  rows: DailyReportEntry[],
  columns: QcTestCriterion[],
): Record<string, ColumnConcentrationAverage> => {
  const map: Record<string, ColumnConcentrationAverage> = {};
  for (const col of columns) {
    if (!isConcentrationCriterion(col)) continue;
    let sum = 0;
    let count = 0;
    for (const row of rows) {
      const val = parseConcentrationNumericValue(row.resultsMap[col.id]);
      if (val !== null) {
        sum += val;
        count += 1;
      }
    }
    if (count > 0) {
      map[col.id] = {
        criterionId: col.id,
        criterionName: col.name,
        unit: col.unit || '',
        average: sum / count,
        count,
      };
    }
  }
  return map;
};

export const getLocalDateKeyOffset = (daysOffset = 0, baseDate: Date = new Date()): string => {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysOffset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const formatInspectedTimeLabel = (iso: string, includeDate: boolean): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (!includeDate) return hhmm;
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${hhmm}`;
};

const isDateInRange = (dateKey: string, startDate: string, endDate: string): boolean => {
  if (!dateKey) return false;
  if (startDate && dateKey < startDate) return false;
  if (endDate && dateKey > endDate) return false;
  return true;
};

const extractLatestCylinderMeta = (
  item: TuItem,
): { inspector: string; inspectedAt: string } => {
  let cylInspector = String(item.cylinderInspectedBy || '').trim();
  let cylInspectedAt = String(item.cylinderInspectedAt || '').trim();
  if (!cylInspector || !cylInspectedAt) {
    let latestEntryBy = '';
    let latestEntryAt = '';
    Object.values(item.cylinderTestResults || {}).forEach((res) => {
      const ts = String(res.inspectedAt || '');
      if (ts && (!latestEntryAt || ts >= latestEntryAt)) {
        latestEntryAt = ts;
        if (res.inspectedBy) latestEntryBy = res.inspectedBy;
      } else if (!latestEntryBy && res.inspectedBy) {
        latestEntryBy = res.inspectedBy;
      }
    });
    if (!cylInspector) cylInspector = latestEntryBy;
    if (!cylInspectedAt) cylInspectedAt = latestEntryAt;
  }
  return {
    inspector: cylInspector || item.inspectedBy || '',
    inspectedAt: cylInspectedAt || item.inspectedAt || '',
  };
};

export interface FormattedReportCell {
  text: string;
  verdict: QcTestVerdict;
}

export const formatReportCell = (
  criterion: QcTestCriterion,
  result?: QcTestItemResult,
): FormattedReportCell => {
  const verdict = evaluateTestItem(criterion, result);
  if (verdict === 'untested' || !result) {
    return { text: '—', verdict: 'untested' };
  }
  if (criterion.inputType === 'pass_fail') {
    return { text: verdict === 'pass' ? '合格' : '不合格', verdict };
  }
  if (criterion.inputType === 'number') {
    const useLte =
      result.operator === '<=' ||
      (result.operator === undefined && criterion.scope === 'full_test');
    const prefix = useLte && !/^(?:≤|<=|<)/.test(result.value) ? '≤ ' : '';
    return { text: `${prefix}${result.value}`, verdict };
  }
  return { text: result.value || (verdict === 'pass' ? '合格' : '不合格'), verdict };
};

export const formatResultStatusLabel = (status: QcStatus): string => getStatusConfig(status).label;

export const buildDailyReport = (
  items: TuItem[],
  qcCriteria: QcTestCriteriaByGas = DEFAULT_HTM0201_CRITERIA,
  filters: DailyReportFilters,
): DailyReportData => {
  const startDate = filters.startDate || '';
  const endDate = filters.endDate || '';
  const includeDateInTime = !startDate || !endDate || startDate !== endDate;

  const datePool: DailyReportEntry[] = [];

  for (const item of items) {
    if (!item) continue;
    const gasType = String(item.gasType || '').trim().toUpperCase() || 'OTHER';
    const tower = extractTower(item.tower, item.supply, item.tuNo);
    const floor = extractFloor(item.floor, item.supply, item.tuNo);
    const supply = cleanSupplyZone(item.supply, item.tuNo);

    // 1. Formal test entry (Completed/Defect or has recorded formal test results)
    const formalSummary = summarizeItemTests(item, qcCriteria);
    const hasFormalActivity = item.status !== 'Pending' || formalSummary.tested > 0;
    const formalDateKey = toLocalDateKey(item.inspectedAt);
    if (hasFormalActivity && isDateInRange(formalDateKey, startDate, endDate)) {
      datePool.push({
        key: `${item.id}:formal`,
        item,
        mode: 'formal',
        testTypeTag: item.isFullTest ? 'Full Test' : '一般測試',
        gasType,
        tower,
        floor,
        supply,
        resultStatus: item.status,
        inspector: String(item.inspectedBy || '').trim(),
        inspectedAt: item.inspectedAt || '',
        inspectedDateKey: formalDateKey,
        inspectedTimeLabel: formatInspectedTimeLabel(item.inspectedAt, includeDateInTime),
        resultsMap: item.testResults || {},
      });
    }

    // 2. Independent Cylinder Test entry
    if (item.isCylinderTest) {
      const cylSummary = summarizeCylinderTests(item, qcCriteria);
      const cylStatus = getCylinderOverallStatus(item, qcCriteria) || 'Pending';
      const hasCylActivity = cylStatus !== 'Pending' || cylSummary.tested > 0;
      if (hasCylActivity) {
        const cylMeta = extractLatestCylinderMeta(item);
        const cylDateKey = toLocalDateKey(cylMeta.inspectedAt);
        if (isDateInRange(cylDateKey, startDate, endDate)) {
          datePool.push({
            key: `${item.id}:cylinder`,
            item,
            mode: 'cylinder',
            testTypeTag: 'Cylinder Test',
            gasType,
            tower,
            floor,
            supply,
            resultStatus: cylStatus,
            inspector: String(cylMeta.inspector || '').trim(),
            inspectedAt: cylMeta.inspectedAt,
            inspectedDateKey: cylDateKey,
            inspectedTimeLabel: formatInspectedTimeLabel(cylMeta.inspectedAt, includeDateInTime),
            resultsMap: item.cylinderTestResults || {},
          });
        }
      }
    }
  }

  // Extract filter options from datePool
  const inspectorSet = new Set<string>();
  const gasSet = new Set<string>();
  const floorSet = new Set<string>();
  const supplySet = new Set<string>();

  for (const entry of datePool) {
    if (entry.inspector) inspectorSet.add(entry.inspector);
    gasSet.add(entry.gasType);
    if (entry.floor) floorSet.add(entry.floor);
    if (filters.floor === 'all' || entry.floor === filters.floor) {
      if (entry.supply) supplySet.add(entry.supply);
    }
  }

  const knownGasSet = new Set<string>(GAS_KEYS);
  const availableGases = [
    ...GAS_KEYS.filter((g) => gasSet.has(g)),
    ...Array.from(gasSet)
      .filter((g) => !knownGasSet.has(g))
      .sort(),
  ];

  const availableInspectors = Array.from(inspectorSet).sort((a, b) =>
    a.localeCompare(b, 'zh-Hant'),
  );
  const availableFloors = Array.from(floorSet).sort((a, b) => {
    const diff = getFloorSortWeight(a) - getFloorSortWeight(b);
    return diff !== 0 ? diff : a.localeCompare(b, undefined, { numeric: true });
  });
  const availableSupplies = Array.from(supplySet).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );

  // Apply secondary filters
  const filteredEntries = datePool.filter((entry) => {
    if (filters.inspector !== 'all' && entry.inspector !== filters.inspector) return false;
    if (filters.gas !== 'all' && entry.gasType !== filters.gas) return false;
    if (filters.floor !== 'all' && entry.floor !== filters.floor) return false;
    if (filters.supply !== 'all' && entry.supply !== filters.supply) return false;
    if (filters.testType === 'standard' && entry.testTypeTag !== '一般測試') return false;
    if (filters.testType === 'full_test' && entry.testTypeTag !== 'Full Test') return false;
    if (filters.testType === 'cylinder_test' && entry.mode !== 'cylinder') return false;
    if (filters.verdict === 'defect' && entry.resultStatus !== 'Defect') return false;
    if (filters.verdict === 'completed' && entry.resultStatus !== 'Completed') return false;
    return true;
  });

  // Group into per-gas sections
  const byGas: Record<string, { formal: DailyReportEntry[]; cylinder: DailyReportEntry[] }> = {};
  for (const entry of filteredEntries) {
    if (!byGas[entry.gasType]) {
      byGas[entry.gasType] = { formal: [], cylinder: [] };
    }
    if (entry.mode === 'cylinder') byGas[entry.gasType].cylinder.push(entry);
    else byGas[entry.gasType].formal.push(entry);
  }

  const orderedSectionGases = [
    ...GAS_KEYS.filter((g) => Boolean(byGas[g])),
    ...Object.keys(byGas)
      .filter((g) => !knownGasSet.has(g))
      .sort(),
  ];

  const sortByTuNo = (a: DailyReportEntry, b: DailyReportEntry) =>
    String(a.item.tuNo || '').localeCompare(String(b.item.tuNo || ''), undefined, {
      numeric: true,
    });

  let totalCount = 0;
  let completedCount = 0;
  let defectCount = 0;
  let pendingCount = 0;
  let fullTestCount = 0;
  let cylinderCount = 0;

  const concentrationSummary: ReportConcentrationSummaryRow[] = [];

  const sections: GasReportSection[] = orderedSectionGases.map((gasType) => {
    const bucket = byGas[gasType];
    const formalRows = [...bucket.formal].sort(sortByTuNo);
    const cylinderRows = [...bucket.cylinder].sort(sortByTuNo);

    const hasAnyFullTest = formalRows.some((r) => Boolean(r.item.isFullTest));
    const formalColumns = getApplicableCriteria(qcCriteria, gasType, hasAnyFullTest);
    const cylinderColumns = getCylinderCriteria(qcCriteria, gasType);

    const formalConcentrationAverages = computeConcentrationAverages(formalRows, formalColumns);
    const cylinderConcentrationAverages = computeConcentrationAverages(
      cylinderRows,
      cylinderColumns,
    );

    const gasName = getGasConfig(gasType).name;
    formalColumns.forEach((col) => {
      const avg = formalConcentrationAverages[col.id];
      if (avg) {
        concentrationSummary.push({
          gasType,
          gasName,
          mode: 'formal',
          ...avg,
        });
      }
    });
    cylinderColumns.forEach((col) => {
      const avg = cylinderConcentrationAverages[col.id];
      if (avg) {
        concentrationSummary.push({
          gasType,
          gasName,
          mode: 'cylinder',
          ...avg,
        });
      }
    });

    const allRows = [...formalRows, ...cylinderRows];
    const secCompleted = allRows.filter((r) => r.resultStatus === 'Completed').length;
    const secDefect = allRows.filter((r) => r.resultStatus === 'Defect').length;
    const secPending = allRows.filter((r) => r.resultStatus === 'Pending').length;

    totalCount += allRows.length;
    completedCount += secCompleted;
    defectCount += secDefect;
    pendingCount += secPending;
    fullTestCount += formalRows.filter((r) => Boolean(r.item.isFullTest)).length;
    cylinderCount += cylinderRows.length;

    return {
      gasType,
      gasName,
      formalColumns,
      formalRows,
      formalConcentrationAverages,
      cylinderColumns,
      cylinderRows,
      cylinderConcentrationAverages,
      totalCount: allRows.length,
      completedCount: secCompleted,
      defectCount: secDefect,
      pendingCount: secPending,
    };
  });

  return {
    sections,
    concentrationSummary,
    totalCount,
    completedCount,
    defectCount,
    pendingCount,
    fullTestCount,
    cylinderCount,
    availableInspectors,
    availableGases,
    availableFloors,
    availableSupplies,
  };
};
