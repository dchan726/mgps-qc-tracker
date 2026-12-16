import {
  DASHBOARD_SORT_OPTIONS,
  DEFAULT_APP_SETTINGS,
  DEFAULT_TAB_OPTIONS,
  DEFAULT_TAB_ORDER,
  EMPTY_MULTI_FILTERS,
  FULL_TEST_FILTER_KEYS,
  GROUP_DIMENSION_OPTIONS,
  SCHEDULE_STATUS_KEYS,
  SETTINGS_STORAGE_KEY,
  STATUS_KEYS,
  TABLE_SORT_OPTIONS,
} from '../config/constants';
import type {
  ActiveTab,
  AppSettings,
  DashboardSortBy,
  FullTestFilter,
  GroupDimension,
  MultiFilterValues,
  QcStatus,
  ScheduleStatus,
  SortDirection,
  StartupTab,
  TableGroupBy,
  TableSortBy,
} from '../types/qc';

const VALID_STARTUP_TABS = new Set<string>(DEFAULT_TAB_OPTIONS.map((o) => o.value));
const VALID_ACTIVE_TABS = new Set<string>(DEFAULT_TAB_ORDER);
const VALID_GROUP_DIMS = new Set<string>(GROUP_DIMENSION_OPTIONS.map((o) => o.value));
const VALID_TABLE_GROUPS = new Set<string>([...VALID_GROUP_DIMS, 'none']);
const VALID_DASHBOARD_SORTS = new Set<string>(DASHBOARD_SORT_OPTIONS.map((o) => o.value));
const VALID_TABLE_SORTS = new Set<string>(TABLE_SORT_OPTIONS.map((o) => o.value));
const VALID_SORT_DIRS = new Set<string>(['asc', 'desc']);
const VALID_STATUSES = new Set<string>(STATUS_KEYS);
const VALID_SCHEDULES = new Set<string>(SCHEDULE_STATUS_KEYS);
const VALID_FULL_TEST_FILTERS = new Set<string>(FULL_TEST_FILTER_KEYS);

const LEGACY_DASHBOARD_SORT_MAP: Record<string, { field: DashboardSortBy; dir: SortDirection }> = {
  total_desc: { field: 'total', dir: 'desc' },
  total_asc: { field: 'total', dir: 'asc' },
  passRate_desc: { field: 'passRate', dir: 'desc' },
  passRate_asc: { field: 'passRate', dir: 'asc' },
  defect_desc: { field: 'defect', dir: 'desc' },
  delayed_desc: { field: 'delayed', dir: 'desc' },
  onTimeRate_asc: { field: 'onTimeRate', dir: 'asc' },
  name_asc: { field: 'name', dir: 'asc' },
};

const toStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String).filter(Boolean) : [];

export const cloneMultiFilters = (filters: MultiFilterValues): MultiFilterValues => ({
  gas: [...filters.gas],
  status: [...filters.status],
  schedule: [...filters.schedule],
  fullTest: [...(filters.fullTest || [])],
  inspector: [...(filters.inspector || [])],
  supply: [...filters.supply],
  tower: [...filters.tower],
  floor: [...filters.floor],
});

export const cloneAppSettings = (settings: AppSettings): AppSettings => ({
  ...settings,
  tabOrder: [...settings.tabOrder],
  dashboardDefaultFilters: cloneMultiFilters(settings.dashboardDefaultFilters),
  tableDefaultFilters: cloneMultiFilters(settings.tableDefaultFilters),
});

const sanitizeTabOrder = (raw: unknown): ActiveTab[] => {
  const result: ActiveTab[] = [];
  const seen = new Set<ActiveTab>();
  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      const key = String(item);
      if (VALID_ACTIVE_TABS.has(key)) {
        const tab = key as ActiveTab;
        if (!seen.has(tab)) {
          seen.add(tab);
          result.push(tab);
        }
      }
    });
  }
  DEFAULT_TAB_ORDER.forEach((tab) => {
    if (!seen.has(tab)) {
      seen.add(tab);
      result.push(tab);
    }
  });
  return result;
};

const sanitizeMultiFilters = (raw: unknown): MultiFilterValues => {
  if (!raw || typeof raw !== 'object') return cloneMultiFilters(EMPTY_MULTI_FILTERS);
  const f = raw as Record<string, unknown>;
  return {
    gas: toStringArray(f.gas),
    status: toStringArray(f.status).filter((s): s is QcStatus => VALID_STATUSES.has(s)),
    schedule: toStringArray(f.schedule).filter((s): s is ScheduleStatus => VALID_SCHEDULES.has(s)),
    fullTest: toStringArray(f.fullTest).filter((s): s is FullTestFilter =>
      VALID_FULL_TEST_FILTERS.has(s),
    ),
    inspector: toStringArray(f.inspector),
    supply: toStringArray(f.supply),
    tower: toStringArray(f.tower),
    floor: toStringArray(f.floor),
  };
};

export const sanitizeAppSettings = (raw: unknown): AppSettings => {
  if (!raw || typeof raw !== 'object') return cloneAppSettings(DEFAULT_APP_SETTINGS);
  const r = raw as Record<string, unknown>;

  const defaultTab = VALID_STARTUP_TABS.has(String(r.defaultTab))
    ? (r.defaultTab as StartupTab)
    : DEFAULT_APP_SETTINGS.defaultTab;

  const dashboardGroupBy = VALID_GROUP_DIMS.has(String(r.dashboardGroupBy))
    ? (r.dashboardGroupBy as GroupDimension)
    : DEFAULT_APP_SETTINGS.dashboardGroupBy;

  const rawDashboardSort = String(r.dashboardSort || '');
  const legacyDashboardSort = LEGACY_DASHBOARD_SORT_MAP[rawDashboardSort];

  const dashboardSort: DashboardSortBy = VALID_DASHBOARD_SORTS.has(rawDashboardSort)
    ? (rawDashboardSort as DashboardSortBy)
    : legacyDashboardSort
      ? legacyDashboardSort.field
      : DEFAULT_APP_SETTINGS.dashboardSort;

  const dashboardSortDir: SortDirection = VALID_SORT_DIRS.has(String(r.dashboardSortDir))
    ? (r.dashboardSortDir as SortDirection)
    : legacyDashboardSort
      ? legacyDashboardSort.dir
      : DEFAULT_APP_SETTINGS.dashboardSortDir;

  const tableGroupBy = VALID_TABLE_GROUPS.has(String(r.tableGroupBy))
    ? (r.tableGroupBy as TableGroupBy)
    : DEFAULT_APP_SETTINGS.tableGroupBy;

  const tableSortBy = VALID_TABLE_SORTS.has(String(r.tableSortBy))
    ? (r.tableSortBy as TableSortBy)
    : DEFAULT_APP_SETTINGS.tableSortBy;

  const tableSortDir: SortDirection = VALID_SORT_DIRS.has(String(r.tableSortDir))
    ? (r.tableSortDir as SortDirection)
    : DEFAULT_APP_SETTINGS.tableSortDir;

  // Backward compatibility if legacy flat defaultFilter* keys were saved previously
  const hasLegacyFilters =
    'defaultFilterGas' in r ||
    'defaultFilterStatus' in r ||
    'defaultFilterSupply' in r ||
    'defaultFilterTower' in r ||
    'defaultFilterFloor' in r;

  const legacyFallback: MultiFilterValues | null = hasLegacyFilters
    ? {
        gas: toStringArray(r.defaultFilterGas),
        status: toStringArray(r.defaultFilterStatus).filter((s): s is QcStatus =>
          VALID_STATUSES.has(s),
        ),
        schedule: [],
        fullTest: [],
        inspector: [],
        supply: toStringArray(r.defaultFilterSupply),
        tower: toStringArray(r.defaultFilterTower),
        floor: toStringArray(r.defaultFilterFloor),
      }
    : null;

  const dashboardDefaultFilters =
    r.dashboardDefaultFilters !== undefined
      ? sanitizeMultiFilters(r.dashboardDefaultFilters)
      : legacyFallback
        ? cloneMultiFilters(legacyFallback)
        : cloneMultiFilters(EMPTY_MULTI_FILTERS);

  const tableDefaultFilters =
    r.tableDefaultFilters !== undefined
      ? sanitizeMultiFilters(r.tableDefaultFilters)
      : legacyFallback
        ? cloneMultiFilters(legacyFallback)
        : cloneMultiFilters(EMPTY_MULTI_FILTERS);

  return {
    defaultTab,
    tabOrder: sanitizeTabOrder(r.tabOrder),
    dashboardGroupBy,
    dashboardSort,
    dashboardSortDir,
    tableGroupBy,
    tableSortBy,
    tableSortDir,
    defaultCollapsed: Boolean(r.defaultCollapsed),
    dashboardDefaultFilters,
    tableDefaultFilters,
  };
};

export const loadAppSettings = (): AppSettings => {
  try {
    const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!saved) return cloneAppSettings(DEFAULT_APP_SETTINGS);
    return sanitizeAppSettings(JSON.parse(saved));
  } catch {
    return cloneAppSettings(DEFAULT_APP_SETTINGS);
  }
};

export const saveAppSettings = (settings: AppSettings): void => {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Could not save settings to localStorage:', err);
  }
};
