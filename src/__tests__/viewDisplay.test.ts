import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW_DISPLAY_CONFIG } from '../config/constants';
import {
  getVisibleDashboardGroupOptions,
  getVisibleDashboardSortOptions,
  getVisibleFilterKeys,
  getVisibleTableGroupOptions,
  getVisibleTableSortOptions,
  sanitizeViewDisplayConfig,
} from '../utils/viewDisplay';

describe('viewDisplay', () => {
  it('returns default config when raw input is null or invalid', () => {
    expect(sanitizeViewDisplayConfig(null)).toEqual(DEFAULT_VIEW_DISPLAY_CONFIG);
    expect(sanitizeViewDisplayConfig('bad')).toEqual(DEFAULT_VIEW_DISPLAY_CONFIG);
  });

  it('places inspector filter immediately after fullTest by default and hides it in guest mode', () => {
    const adminFilters = getVisibleFilterKeys(DEFAULT_VIEW_DISPLAY_CONFIG, true);
    expect(adminFilters).toEqual([
      'status',
      'schedule',
      'fullTest',
      'inspector',
      'tower',
      'floor',
      'supply',
      'gas',
    ]);

    const guestFilters = getVisibleFilterKeys(DEFAULT_VIEW_DISPLAY_CONFIG, false);
    expect(guestFilters).toEqual([
      'status',
      'schedule',
      'fullTest',
      'tower',
      'floor',
      'supply',
      'gas',
    ]);
  });

  it('preserves custom ordering, visibility, deduplicates, drops invalid keys, and appends missing defaults', () => {
    const sanitized = sanitizeViewDisplayConfig({
      showGrouping: true,
      groupOptions: [
        { key: 'none', visible: true },
        { key: 'floor', visible: true },
        { key: 'floor', visible: false },
        { key: 'invalid_group', visible: true },
        { key: 'supply', visible: false },
      ],
      showSorting: true,
      dashboardSortOptions: [
        { key: 'name', visible: true },
        { key: 'total', visible: false },
      ],
      tableSortOptions: [
        { key: 'status', visible: true },
        { key: 'tuNo', visible: false },
        { key: 'tuNoIgnoreGas', visible: false },
      ],
      showFilters: true,
      filterOptions: [
        { key: 'gas', visible: true },
        { key: 'inspector', visible: true },
        { key: 'status', visible: false },
      ],
    });

    expect(getVisibleTableGroupOptions(sanitized)).toEqual([
      'none',
      'floor',
      'status',
      'schedule',
      'tower',
      'gasType',
    ]);
    // Dashboard excludes 'none'
    expect(getVisibleDashboardGroupOptions(sanitized)).toEqual([
      'floor',
      'status',
      'schedule',
      'tower',
      'gasType',
    ]);
    expect(getVisibleDashboardSortOptions(sanitized)).toEqual([
      'name',
      'passRate',
      'defect',
      'delayed',
      'onTimeRate',
    ]);
    expect(getVisibleTableSortOptions(sanitized)).toEqual(['status']);
    expect(getVisibleFilterKeys(sanitized, true)).toEqual([
      'gas',
      'inspector',
      'schedule',
      'fullTest',
      'tower',
      'floor',
      'supply',
    ]);
    expect(getVisibleFilterKeys(sanitized, false)).toEqual([
      'gas',
      'schedule',
      'fullTest',
      'tower',
      'floor',
      'supply',
    ]);
  });

  it('allows hiding entire sections via master toggles or unchecking all options', () => {
    const hiddenByMaster = sanitizeViewDisplayConfig({
      showGrouping: false,
      showSorting: false,
      showFilters: false,
    });
    expect(getVisibleDashboardGroupOptions(hiddenByMaster)).toEqual([]);
    expect(getVisibleTableGroupOptions(hiddenByMaster)).toEqual([]);
    expect(getVisibleDashboardSortOptions(hiddenByMaster)).toEqual([]);
    expect(getVisibleTableSortOptions(hiddenByMaster)).toEqual([]);
    expect(getVisibleFilterKeys(hiddenByMaster, true)).toEqual([]);

    const allUnchecked = sanitizeViewDisplayConfig({
      showGrouping: true,
      groupOptions: DEFAULT_VIEW_DISPLAY_CONFIG.groupOptions.map((o) => ({
        ...o,
        visible: false,
      })),
      showSorting: true,
      dashboardSortOptions: DEFAULT_VIEW_DISPLAY_CONFIG.dashboardSortOptions.map((o) => ({
        ...o,
        visible: false,
      })),
      tableSortOptions: DEFAULT_VIEW_DISPLAY_CONFIG.tableSortOptions.map((o) => ({
        ...o,
        visible: false,
      })),
      showFilters: true,
      filterOptions: DEFAULT_VIEW_DISPLAY_CONFIG.filterOptions.map((o) => ({
        ...o,
        visible: false,
      })),
    });
    expect(getVisibleDashboardGroupOptions(allUnchecked)).toEqual([]);
    expect(getVisibleTableGroupOptions(allUnchecked)).toEqual([]);
    expect(getVisibleDashboardSortOptions(allUnchecked)).toEqual([]);
    expect(getVisibleTableSortOptions(allUnchecked)).toEqual([]);
    expect(getVisibleFilterKeys(allUnchecked, true)).toEqual([]);
  });
});
