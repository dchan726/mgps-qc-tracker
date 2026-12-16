import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_SETTINGS, DEFAULT_TAB_ORDER } from '../config/constants';
import { sanitizeAppSettings } from '../utils/settings';

describe('settings', () => {
  it('returns default settings when raw input is null or invalid', () => {
    expect(sanitizeAppSettings(null)).toEqual(DEFAULT_APP_SETTINGS);
    expect(sanitizeAppSettings('corrupted')).toEqual(DEFAULT_APP_SETTINGS);
  });

  it('preserves valid custom settings including startup tab, sort directions, and split filter groups', () => {
    const result = sanitizeAppSettings({
      defaultTab: 'table',
      dashboardGroupBy: 'schedule',
      dashboardSort: 'passRate',
      dashboardSortDir: 'asc',
      tableGroupBy: 'none',
      tableSortBy: 'status',
      tableSortDir: 'desc',
      defaultCollapsed: true,
      dashboardDefaultFilters: {
        gas: ['OXY'],
        status: ['Defect', 'InvalidStatus'],
        inspector: ['陳大文'],
        supply: ['T5/7F/AVSU701'],
        tower: ['T5'],
        floor: ['7/F'],
      },
      tableDefaultFilters: {
        gas: ['VAC'],
        status: ['Pending'],
        supply: [],
        tower: ['T4'],
        floor: ['4/F'],
      },
    });

    expect(result).toEqual({
      defaultTab: 'table',
      tabOrder: DEFAULT_TAB_ORDER,
      dashboardGroupBy: 'schedule',
      dashboardSort: 'passRate',
      dashboardSortDir: 'asc',
      tableGroupBy: 'none',
      tableSortBy: 'status',
      tableSortDir: 'desc',
      defaultCollapsed: true,
      dashboardDefaultFilters: {
        gas: ['OXY'],
        status: ['Defect'],
        schedule: [],
        fullTest: [],
        inspector: ['陳大文'],
        supply: ['T5/7F/AVSU701'],
        tower: ['T5'],
        floor: ['7/F'],
      },
      tableDefaultFilters: {
        gas: ['VAC'],
        status: ['Pending'],
        schedule: [],
        fullTest: [],
        inspector: [],
        supply: [],
        tower: ['T4'],
        floor: ['4/F'],
      },
    });
  });

  it('migrates legacy combined dashboardSort keys into field + direction', () => {
    const passAsc = sanitizeAppSettings({ dashboardSort: 'passRate_asc' });
    expect(passAsc.dashboardSort).toBe('passRate');
    expect(passAsc.dashboardSortDir).toBe('asc');

    const nameAsc = sanitizeAppSettings({ dashboardSort: 'name_asc' });
    expect(nameAsc.dashboardSort).toBe('name');
    expect(nameAsc.dashboardSortDir).toBe('asc');

    const defectDesc = sanitizeAppSettings({ dashboardSort: 'defect_desc' });
    expect(defectDesc.dashboardSort).toBe('defect');
    expect(defectDesc.dashboardSortDir).toBe('desc');
  });

  it('migrates legacy flat defaultFilter* fields into both dashboard and table filters', () => {
    const result = sanitizeAppSettings({
      defaultFilterGas: ['OXY'],
      defaultFilterStatus: ['Completed'],
      defaultFilterFloor: ['4/F'],
    });

    expect(result.dashboardDefaultFilters).toEqual({
      gas: ['OXY'],
      status: ['Completed'],
      schedule: [],
      fullTest: [],
      inspector: [],
      supply: [],
      tower: [],
      floor: ['4/F'],
    });
    expect(result.tableDefaultFilters).toEqual(result.dashboardDefaultFilters);
    // Ensure separate array references so mutating one does not mutate the other
    expect(result.tableDefaultFilters).not.toBe(result.dashboardDefaultFilters);
  });

  it('falls back to defaults when unknown tab, grouping, or sorting keys are provided', () => {
    const result = sanitizeAppSettings({
      defaultTab: 'settings',
      dashboardGroupBy: 'facility',
      dashboardSort: 'unknown_sort',
      tableGroupBy: 'bad_group',
      tableSortBy: 'supply',
    });

    expect(result.defaultTab).toBe(DEFAULT_APP_SETTINGS.defaultTab);
    expect(result.dashboardGroupBy).toBe(DEFAULT_APP_SETTINGS.dashboardGroupBy);
    expect(result.dashboardSort).toBe(DEFAULT_APP_SETTINGS.dashboardSort);
    expect(result.tableGroupBy).toBe(DEFAULT_APP_SETTINGS.tableGroupBy);
    expect(result.tableSortBy).toBe(DEFAULT_APP_SETTINGS.tableSortBy);
  });

  it('sanitizes custom tabOrder by preserving valid order, deduplicating, and appending missing tabs', () => {
    const result = sanitizeAppSettings({
      tabOrder: ['roster', 'table', 'roster', 'invalid_tab', 'dashboard'],
    });
    expect(result.tabOrder).toEqual([
      'roster',
      'table',
      'dashboard',
      'report',
      'upload',
      'qc_stats',
      'logs',
      'settings',
    ]);
  });
});
