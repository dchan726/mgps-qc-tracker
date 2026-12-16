import { DEFAULT_VIEW_DISPLAY_CONFIG } from '../config/constants';
import type {
  DashboardSortBy,
  GroupDimension,
  MultiFilterKey,
  TableGroupBy,
  TableSortBy,
  ToggleableOptionConfig,
  ViewDisplayConfig,
} from '../types/qc';

const cloneOptionList = <T extends string>(
  list: Array<ToggleableOptionConfig<T>>,
): Array<ToggleableOptionConfig<T>> => list.map((item) => ({ ...item }));

export const cloneViewDisplayConfig = (config: ViewDisplayConfig): ViewDisplayConfig => ({
  showGrouping: config.showGrouping,
  groupOptions: cloneOptionList(config.groupOptions),
  showSorting: config.showSorting,
  dashboardSortOptions: cloneOptionList(config.dashboardSortOptions),
  tableSortOptions: cloneOptionList(config.tableSortOptions),
  showFilters: config.showFilters,
  filterOptions: cloneOptionList(config.filterOptions),
});

const sanitizeOptionList = <T extends string>(
  raw: unknown,
  defaults: Array<ToggleableOptionConfig<T>>,
): Array<ToggleableOptionConfig<T>> => {
  const validKeys = new Set<string>(defaults.map((d) => d.key));
  const result: Array<ToggleableOptionConfig<T>> = [];
  const seen = new Set<string>();

  if (Array.isArray(raw)) {
    raw.forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const obj = entry as Record<string, unknown>;
      const key = String(obj.key || '');
      if (!validKeys.has(key) || seen.has(key)) return;
      seen.add(key);
      result.push({ key: key as T, visible: Boolean(obj.visible) });
    });
  }

  defaults.forEach((def) => {
    if (!seen.has(def.key)) {
      seen.add(def.key);
      result.push({ ...def });
    }
  });

  return result;
};

export const sanitizeViewDisplayConfig = (raw: unknown): ViewDisplayConfig => {
  if (!raw || typeof raw !== 'object') {
    return cloneViewDisplayConfig(DEFAULT_VIEW_DISPLAY_CONFIG);
  }
  const r = raw as Record<string, unknown>;

  return {
    showGrouping:
      typeof r.showGrouping === 'boolean'
        ? r.showGrouping
        : DEFAULT_VIEW_DISPLAY_CONFIG.showGrouping,
    groupOptions: sanitizeOptionList(r.groupOptions, DEFAULT_VIEW_DISPLAY_CONFIG.groupOptions),
    showSorting:
      typeof r.showSorting === 'boolean' ? r.showSorting : DEFAULT_VIEW_DISPLAY_CONFIG.showSorting,
    dashboardSortOptions: sanitizeOptionList(
      r.dashboardSortOptions,
      DEFAULT_VIEW_DISPLAY_CONFIG.dashboardSortOptions,
    ),
    tableSortOptions: sanitizeOptionList(
      r.tableSortOptions,
      DEFAULT_VIEW_DISPLAY_CONFIG.tableSortOptions,
    ),
    showFilters:
      typeof r.showFilters === 'boolean' ? r.showFilters : DEFAULT_VIEW_DISPLAY_CONFIG.showFilters,
    filterOptions: sanitizeOptionList(r.filterOptions, DEFAULT_VIEW_DISPLAY_CONFIG.filterOptions),
  };
};

export const getVisibleDashboardGroupOptions = (config: ViewDisplayConfig): GroupDimension[] => {
  if (!config.showGrouping) return [];
  return config.groupOptions
    .filter((o): o is ToggleableOptionConfig<GroupDimension> => o.visible && o.key !== 'none')
    .map((o) => o.key);
};

export const getVisibleTableGroupOptions = (config: ViewDisplayConfig): TableGroupBy[] => {
  if (!config.showGrouping) return [];
  return config.groupOptions.filter((o) => o.visible).map((o) => o.key);
};

export const getVisibleDashboardSortOptions = (config: ViewDisplayConfig): DashboardSortBy[] => {
  if (!config.showSorting) return [];
  return config.dashboardSortOptions.filter((o) => o.visible).map((o) => o.key);
};

export const getVisibleTableSortOptions = (config: ViewDisplayConfig): TableSortBy[] => {
  if (!config.showSorting) return [];
  return config.tableSortOptions.filter((o) => o.visible).map((o) => o.key);
};

export const getVisibleFilterKeys = (
  config: ViewDisplayConfig,
  canViewInspectorName: boolean,
): MultiFilterKey[] => {
  if (!config.showFilters) return [];
  return config.filterOptions
    .filter((o) => o.visible && (canViewInspectorName || o.key !== 'inspector'))
    .map((o) => o.key);
};
