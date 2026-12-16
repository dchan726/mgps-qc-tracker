import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownAZ,
  ArrowUp,
  Check,
  FileSpreadsheet,
  MessageSquareText,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import {
  DASHBOARD_SORT_LABEL_MAP,
  DASHBOARD_SORT_OPTIONS,
  DEFAULT_APP_SETTINGS,
  DEFAULT_REPORT_COLUMNS,
  DEFAULT_TAB_OPTIONS,
  DEFAULT_TAB_ORDER,
  DEFAULT_VIEW_DISPLAY_CONFIG,
  EMPTY_MULTI_FILTERS,
  GROUP_DIMENSION_OPTIONS,
  MULTI_FILTER_LABEL_MAP,
  REPORT_COLUMN_LABELS,
  TAB_LABEL_MAP,
  TABLE_GROUP_LABEL_MAP,
  TABLE_SORT_LABEL_MAP,
  TABLE_SORT_OPTIONS,
  UNASSIGNED_INSPECTOR_FILTER,
  getDashboardSortDirectionLabel,
  getTableSortDirectionLabel,
} from '../../config/constants';
import type {
  AppSettings,
  DashboardSortBy,
  FullTestFilter,
  GroupDimension,
  MultiFilterValues,
  QcStatus,
  QcTestCriteriaByGas,
  ReportColumnConfig,
  RolePermissions,
  ScheduleStatus,
  TableGroupBy,
  TableSortBy,
  ToggleableOptionConfig,
  TuItem,
  ViewDisplayConfig,
} from '../../types/qc';
import {
  computeCascadingFilterOptions,
  extractUniqueInspectors,
  pruneCascadingFilters,
} from '../../utils/analytics';
import { cloneReportColumns } from '../../utils/dailyReport';
import { cloneAppSettings, cloneMultiFilters } from '../../utils/settings';
import { cloneViewDisplayConfig } from '../../utils/viewDisplay';
import { MultiFilterBar } from '../MultiFilterBar';
import { QcCriteriaSettings } from './QcCriteriaSettings';

interface SettingsTabProps {
  settings: AppSettings;
  permissions: RolePermissions;
  data: TuItem[];
  qcInspectors: string[];
  quickRemarks: string[];
  qcCriteria: QcTestCriteriaByGas;
  reportColumns: ReportColumnConfig[];
  viewDisplayConfig: ViewDisplayConfig;
  onSaveSettings: (next: AppSettings) => void;
  onResetDefaults: () => void;
  onSaveInspectors: (names: string[]) => Promise<void>;
  onSaveQuickRemarks: (messages: string[]) => Promise<void>;
  onSaveQcCriteria: (next: QcTestCriteriaByGas) => Promise<void>;
  onSaveReportColumns: (next: ReportColumnConfig[]) => Promise<void>;
  onSaveViewDisplayConfig: (next: ViewDisplayConfig) => Promise<void>;
  onRequestResetData: () => void;
}

export function SettingsTab({
  settings,
  permissions,
  data,
  qcInspectors,
  quickRemarks,
  qcCriteria,
  reportColumns,
  viewDisplayConfig,
  onSaveSettings,
  onResetDefaults,
  onSaveInspectors,
  onSaveQuickRemarks,
  onSaveQcCriteria,
  onSaveReportColumns,
  onSaveViewDisplayConfig,
  onRequestResetData,
}: SettingsTabProps) {
  const [draft, setDraft] = useState<AppSettings>(() => cloneAppSettings(settings));
  const [newInspectorName, setNewInspectorName] = useState('');
  const [newQuickRemark, setNewQuickRemark] = useState('');

  useEffect(() => {
    setDraft(cloneAppSettings(settings));
  }, [settings]);

  const availableStartupTabs = DEFAULT_TAB_OPTIONS.filter((opt) =>
    permissions.allowedTabs.includes(opt.value),
  );

  const handleAddInspector = async () => {
    const trimmed = newInspectorName.trim();
    if (!trimmed) return;
    if (qcInspectors.includes(trimmed)) {
      setNewInspectorName('');
      return;
    }
    await onSaveInspectors([...qcInspectors, trimmed]);
    setNewInspectorName('');
  };

  const handleRemoveInspector = async (name: string) => {
    await onSaveInspectors(qcInspectors.filter((n) => n !== name));
  };

  const handleMoveInspector = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= qcInspectors.length) return;
    const next = [...qcInspectors];
    [next[index], next[target]] = [next[target], next[index]];
    await onSaveInspectors(next);
  };

  const handleSortInspectorsAZ = async () => {
    const sorted = [...qcInspectors].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    await onSaveInspectors(sorted);
  };

  const handleAddQuickRemark = async () => {
    const trimmed = newQuickRemark.trim();
    if (!trimmed) return;
    if (quickRemarks.includes(trimmed)) {
      setNewQuickRemark('');
      return;
    }
    await onSaveQuickRemarks([...quickRemarks, trimmed]);
    setNewQuickRemark('');
  };

  const handleRemoveQuickRemark = async (msg: string) => {
    await onSaveQuickRemarks(quickRemarks.filter((m) => m !== msg));
  };

  const handleMoveQuickRemark = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= quickRemarks.length) return;
    const next = [...quickRemarks];
    [next[index], next[target]] = [next[target], next[index]];
    await onSaveQuickRemarks(next);
  };

  const visibleReportColumnCount = reportColumns.filter((c) => c.visible).length;

  const handleToggleReportColumn = async (index: number) => {
    const current = reportColumns[index];
    if (!current) return;
    if (current.visible && visibleReportColumnCount <= 1) return;
    const next = reportColumns.map((col, i) =>
      i === index ? { ...col, visible: !col.visible } : col,
    );
    await onSaveReportColumns(next);
  };

  const handleMoveReportColumn = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= reportColumns.length) return;
    const next = cloneReportColumns(reportColumns);
    [next[index], next[target]] = [next[target], next[index]];
    await onSaveReportColumns(next);
  };

  const handleResetReportColumns = async () => {
    await onSaveReportColumns(cloneReportColumns(DEFAULT_REPORT_COLUMNS));
  };

  type DisplayListKey = 'groupOptions' | 'dashboardSortOptions' | 'tableSortOptions' | 'filterOptions';

  const handleToggleDisplaySection = async (
    flagKey: 'showGrouping' | 'showSorting' | 'showFilters',
  ) => {
    const next = cloneViewDisplayConfig(viewDisplayConfig);
    next[flagKey] = !next[flagKey];
    await onSaveViewDisplayConfig(next);
  };

  const handleToggleDisplayOption = async (listKey: DisplayListKey, index: number) => {
    const next = cloneViewDisplayConfig(viewDisplayConfig);
    const target = next[listKey][index];
    if (!target) return;
    target.visible = !target.visible;
    await onSaveViewDisplayConfig(next);
  };

  const handleMoveDisplayOption = async (
    listKey: DisplayListKey,
    index: number,
    direction: -1 | 1,
  ) => {
    const next = cloneViewDisplayConfig(viewDisplayConfig);
    const list = next[listKey];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    await onSaveViewDisplayConfig(next);
  };

  const handleResetViewDisplayConfig = async () => {
    await onSaveViewDisplayConfig(cloneViewDisplayConfig(DEFAULT_VIEW_DISPLAY_CONFIG));
  };

  const renderDisplayOptionList = <T extends string>(
    listKey: DisplayListKey,
    items: Array<ToggleableOptionConfig<T>>,
    labelMap: Record<T, string>,
    dimmed: boolean,
  ) => (
    <div
      className={`divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden transition ${
        dimmed ? 'opacity-50' : ''
      }`}
    >
      {items.map((opt, idx) => (
        <div
          key={opt.key}
          className={`px-3 py-2 flex items-center justify-between text-xs transition ${
            opt.visible ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/70 hover:bg-slate-100/60'
          }`}
        >
          <label className="flex items-center space-x-2 min-w-0 cursor-pointer select-none">
            <span className="text-[11px] font-mono text-slate-400 w-4">{idx + 1}.</span>
            <input
              type="checkbox"
              checked={opt.visible}
              onChange={() => void handleToggleDisplayOption(listKey, idx)}
              className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            <span
              className={`font-semibold truncate ${
                opt.visible ? 'text-slate-800' : 'text-slate-400 line-through'
              }`}
            >
              {labelMap[opt.key]}
            </span>
          </label>
          <div className="flex items-center space-x-0.5 shrink-0">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => void handleMoveDisplayOption(listKey, idx, -1)}
              className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
              title="上移"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={idx === items.length - 1}
              onClick={() => void handleMoveDisplayOption(listKey, idx, 1)}
              className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
              title="下移"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  const toggleItem = <T extends string>(arr: T[], value: T): T[] =>
    arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];

  const updateFilterGroup = (
    key: 'dashboardDefaultFilters' | 'tableDefaultFilters',
    updater: (prev: MultiFilterValues) => MultiFilterValues,
  ) => {
    setDraft((prev) => ({
      ...prev,
      [key]: updater(prev[key]),
    }));
  };

  const renderFilterEditor = (
    title: string,
    key: 'dashboardDefaultFilters' | 'tableDefaultFilters',
  ) => {
    const filters = draft[key];
    const cascading = computeCascadingFilterOptions(data, filters);
    const towerOptions = Array.from(new Set([...cascading.uniqueTowers, ...filters.tower]));
    const floorOptions = Array.from(new Set([...cascading.uniqueFloors, ...filters.floor]));
    const supplyOptions = Array.from(new Set([...cascading.uniqueSupplies, ...filters.supply]));
    const gasOptions = Array.from(new Set([...cascading.uniqueGases, ...filters.gas]));
    const inspectorOptions = Array.from(
      new Set([
        ...extractUniqueInspectors(data, qcInspectors),
        ...(filters.inspector || []).filter((v) => v !== UNASSIGNED_INSPECTOR_FILTER),
      ]),
    );

    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
        <div className="font-semibold text-slate-700 text-xs">{title}</div>
        <MultiFilterBar
          filterGas={filters.gas}
          onToggleGas={(v) =>
            updateFilterGroup(key, (f) => ({ ...f, gas: toggleItem(f.gas, v) }))
          }
          onClearGas={() => updateFilterGroup(key, (f) => ({ ...f, gas: [] }))}
          filterStatus={filters.status}
          onToggleStatus={(v) =>
            updateFilterGroup(key, (f) => ({ ...f, status: toggleItem<QcStatus>(f.status, v) }))
          }
          onClearStatus={() => updateFilterGroup(key, (f) => ({ ...f, status: [] }))}
          filterSchedule={filters.schedule}
          onToggleSchedule={(v) =>
            updateFilterGroup(key, (f) => ({
              ...f,
              schedule: toggleItem<ScheduleStatus>(f.schedule, v),
            }))
          }
          onClearSchedule={() => updateFilterGroup(key, (f) => ({ ...f, schedule: [] }))}
          filterFullTest={filters.fullTest || []}
          onToggleFullTest={(v) =>
            updateFilterGroup(key, (f) => ({
              ...f,
              fullTest: toggleItem<FullTestFilter>(f.fullTest || [], v),
            }))
          }
          onClearFullTest={() => updateFilterGroup(key, (f) => ({ ...f, fullTest: [] }))}
          filterInspector={filters.inspector || []}
          onToggleInspector={(v) =>
            updateFilterGroup(key, (f) => ({
              ...f,
              inspector: toggleItem(f.inspector || [], v),
            }))
          }
          onClearInspector={() => updateFilterGroup(key, (f) => ({ ...f, inspector: [] }))}
          filterSupply={filters.supply}
          onToggleSupply={(v) =>
            updateFilterGroup(key, (f) =>
              pruneCascadingFilters(data, { ...f, supply: toggleItem(f.supply, v) }),
            )
          }
          onClearSupply={() =>
            updateFilterGroup(key, (f) => pruneCascadingFilters(data, { ...f, supply: [] }))
          }
          filterTower={filters.tower}
          onToggleTower={(v) =>
            updateFilterGroup(key, (f) =>
              pruneCascadingFilters(data, { ...f, tower: toggleItem(f.tower, v) }),
            )
          }
          onClearTower={() =>
            updateFilterGroup(key, (f) => pruneCascadingFilters(data, { ...f, tower: [] }))
          }
          filterFloor={filters.floor}
          onToggleFloor={(v) =>
            updateFilterGroup(key, (f) =>
              pruneCascadingFilters(data, { ...f, floor: toggleItem(f.floor, v) }),
            )
          }
          onClearFloor={() =>
            updateFilterGroup(key, (f) => pruneCascadingFilters(data, { ...f, floor: [] }))
          }
          onResetAllFilters={() =>
            updateFilterGroup(key, () => cloneMultiFilters(EMPTY_MULTI_FILTERS))
          }
          uniqueInspectors={inspectorOptions}
          uniqueSupplies={supplyOptions}
          uniqueTowers={towerOptions}
          uniqueFloors={floorOptions}
          uniqueGases={gasOptions}
          showInspectorFilter
        />
      </div>
    );
  };

  const handleMoveTabOrder = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.tabOrder.length) return;
    const next = [...draft.tabOrder];
    [next[index], next[target]] = [next[target], next[index]];
    setDraft((prev) => ({ ...prev, tabOrder: next }));
  };

  const handleSave = () => {
    onSaveSettings(cloneAppSettings(draft));
  };

  const handleReset = () => {
    setDraft(cloneAppSettings(DEFAULT_APP_SETTINGS));
    onResetDefaults();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="font-bold text-slate-800 text-lg flex items-center space-x-2">
            <Settings className="w-5 h-5 text-sky-600" />
            <span>系統預設設定</span>
          </h2>
          <div className="flex items-center space-x-2 text-xs">
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center space-x-1.5 px-3 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg font-semibold transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>恢復原廠預設</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center space-x-1.5 px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-semibold shadow-xs transition"
            >
              <Check className="w-4 h-4" />
              <span>儲存並套用設定</span>
            </button>
          </div>
        </div>

        {/* 1. Startup Default Tab */}
        <div className="space-y-3">
          <h3 className="font-bold text-slate-800 text-sm">開啟時預設分頁</h3>
          <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium border border-slate-200">
            {availableStartupTabs.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDraft({ ...draft, defaultTab: opt.value })}
                className={`px-4 py-2 rounded-lg transition ${
                  draft.defaultTab === opt.value
                    ? 'bg-white text-sky-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1b. Tab Display Order */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-slate-800 text-sm">分頁顯示排序</h3>
            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, tabOrder: [...DEFAULT_TAB_ORDER] }))}
              className="text-[11px] text-slate-500 hover:text-sky-600 font-medium transition"
            >
              恢復預設順序
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {draft.tabOrder.map((tabKey, idx) => (
              <div
                key={tabKey}
                className="inline-flex items-center space-x-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs"
              >
                <span className="font-mono text-[11px] text-slate-400 font-semibold">
                  {idx + 1}.
                </span>
                <span className="font-semibold text-slate-700">{TAB_LABEL_MAP[tabKey]}</span>
                <div className="flex items-center space-x-0.5 pl-1 border-l border-slate-200">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveTabOrder(idx, -1)}
                    title="往前移"
                    className="p-0.5 text-slate-400 hover:text-sky-600 disabled:opacity-30 disabled:cursor-not-allowed transition"
                  >
                    <ArrowUp className="w-3.5 h-3.5 -rotate-90" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.tabOrder.length - 1}
                    onClick={() => handleMoveTabOrder(idx, 1)}
                    title="往後移"
                    className="p-0.5 text-slate-400 hover:text-sky-600 disabled:opacity-30 disabled:cursor-not-allowed transition"
                  >
                    <ArrowDown className="w-3.5 h-3.5 -rotate-90" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Default Grouping & Sorting */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <h3 className="font-bold text-slate-800 text-sm">預設分組與排序</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Dashboard defaults */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="font-semibold text-slate-700">進度分析</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 font-medium mb-1">預設分組</label>
                  <select
                    value={draft.dashboardGroupBy}
                    onChange={(e) =>
                      setDraft({ ...draft, dashboardGroupBy: e.target.value as GroupDimension })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {GROUP_DIMENSION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1">預設排序</label>
                  <select
                    value={draft.dashboardSort}
                    onChange={(e) =>
                      setDraft({ ...draft, dashboardSort: e.target.value as DashboardSortBy })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {DASHBOARD_SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1">排序方向</label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        dashboardSortDir: draft.dashboardSortDir === 'desc' ? 'asc' : 'desc',
                      })
                    }
                    className="w-full inline-flex items-center justify-center space-x-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-2 font-medium text-slate-700 transition"
                  >
                    {draft.dashboardSortDir === 'desc' ? (
                      <ArrowDown className="w-3.5 h-3.5 text-sky-600" />
                    ) : (
                      <ArrowUp className="w-3.5 h-3.5 text-sky-600" />
                    )}
                    <span>
                      {getDashboardSortDirectionLabel(draft.dashboardSort, draft.dashboardSortDir)}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Table defaults */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="font-semibold text-slate-700">終端組件清單與 QC 紀錄</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 font-medium mb-1">預設分組</label>
                  <select
                    value={draft.tableGroupBy}
                    onChange={(e) =>
                      setDraft({ ...draft, tableGroupBy: e.target.value as TableGroupBy })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {GROUP_DIMENSION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    <option value="none">無分組</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1">預設排序</label>
                  <select
                    value={draft.tableSortBy}
                    onChange={(e) =>
                      setDraft({ ...draft, tableSortBy: e.target.value as TableSortBy })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {TABLE_SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-medium mb-1">排序方向</label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        tableSortDir: draft.tableSortDir === 'asc' ? 'desc' : 'asc',
                      })
                    }
                    className="w-full inline-flex items-center justify-center space-x-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-2 font-medium text-slate-700 transition"
                  >
                    {draft.tableSortDir === 'desc' ? (
                      <ArrowDown className="w-3.5 h-3.5 text-sky-600" />
                    ) : (
                      <ArrowUp className="w-3.5 h-3.5 text-sky-600" />
                    )}
                    <span>{getTableSortDirectionLabel(draft.tableSortBy, draft.tableSortDir)}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Default Expand / Collapse */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <h3 className="font-bold text-slate-800 text-sm">清單群組預設展開 / 收合</h3>
          <div className="inline-flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs font-medium border border-slate-200">
            <button
              type="button"
              onClick={() => setDraft({ ...draft, defaultCollapsed: false })}
              className={`px-4 py-2 rounded-lg transition ${
                !draft.defaultCollapsed
                  ? 'bg-white text-sky-700 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              預設全部展開
            </button>
            <button
              type="button"
              onClick={() => setDraft({ ...draft, defaultCollapsed: true })}
              className={`px-4 py-2 rounded-lg transition ${
                draft.defaultCollapsed
                  ? 'bg-white text-sky-700 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              預設全部收合
            </button>
          </div>
        </div>

        {/* 4. Default Multi-Select Filters (Separated for Dashboard & Table) */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <h3 className="font-bold text-slate-800 text-sm">預設多重篩選</h3>
          <div className="space-y-3">
            {renderFilterEditor('進度分析', 'dashboardDefaultFilters')}
            {renderFilterEditor('終端組件清單與 QC 紀錄', 'tableDefaultFilters')}
          </div>
        </div>
      </div>

      {/* Admin Only: Grouping, Sorting & Multi-Filter Display Customization */}
      {permissions.canManageData && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
              <SlidersHorizontal className="w-4 h-4 text-sky-600" />
              <span>分組、排序與多重篩選顯示</span>
            </h3>
            <button
              type="button"
              onClick={() => void handleResetViewDisplayConfig()}
              className="flex items-center space-x-1 px-2.5 py-1 border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-medium transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>恢復預設</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Grouping options */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-slate-800 text-xs">分組</span>
                  <span className="text-[11px] bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                    {viewDisplayConfig.groupOptions.filter((o) => o.visible).length} /{' '}
                    {viewDisplayConfig.groupOptions.length}
                  </span>
                </div>
                <label className="flex items-center space-x-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={viewDisplayConfig.showGrouping}
                    onChange={() => void handleToggleDisplaySection('showGrouping')}
                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <span>顯示</span>
                </label>
              </div>
              {renderDisplayOptionList(
                'groupOptions',
                viewDisplayConfig.groupOptions,
                TABLE_GROUP_LABEL_MAP,
                !viewDisplayConfig.showGrouping,
              )}
            </div>

            {/* Multi-filter options */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-slate-800 text-xs">多重篩選</span>
                  <span className="text-[11px] bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                    {viewDisplayConfig.filterOptions.filter((o) => o.visible).length} /{' '}
                    {viewDisplayConfig.filterOptions.length}
                  </span>
                </div>
                <label className="flex items-center space-x-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={viewDisplayConfig.showFilters}
                    onChange={() => void handleToggleDisplaySection('showFilters')}
                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <span>顯示</span>
                </label>
              </div>
              {renderDisplayOptionList(
                'filterOptions',
                viewDisplayConfig.filterOptions,
                MULTI_FILTER_LABEL_MAP,
                !viewDisplayConfig.showFilters,
              )}
            </div>

            {/* Sorting options */}
            <div className="lg:col-span-2 bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800 text-xs">排序</span>
                <label className="flex items-center space-x-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={viewDisplayConfig.showSorting}
                    onChange={() => void handleToggleDisplaySection('showSorting')}
                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <span>顯示</span>
                </label>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-slate-700 text-xs">進度分析</span>
                    <span className="text-[11px] bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                      {viewDisplayConfig.dashboardSortOptions.filter((o) => o.visible).length} /{' '}
                      {viewDisplayConfig.dashboardSortOptions.length}
                    </span>
                  </div>
                  {renderDisplayOptionList(
                    'dashboardSortOptions',
                    viewDisplayConfig.dashboardSortOptions,
                    DASHBOARD_SORT_LABEL_MAP,
                    !viewDisplayConfig.showSorting,
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-slate-700 text-xs">終端組件清單</span>
                    <span className="text-[11px] bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                      {viewDisplayConfig.tableSortOptions.filter((o) => o.visible).length} /{' '}
                      {viewDisplayConfig.tableSortOptions.length}
                    </span>
                  </div>
                  {renderDisplayOptionList(
                    'tableSortOptions',
                    viewDisplayConfig.tableSortOptions,
                    TABLE_SORT_LABEL_MAP,
                    !viewDisplayConfig.showSorting,
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Only: QC Inspector Roster Management & Ordering */}
      {permissions.canManageInspectors && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
              <Users className="w-4 h-4 text-sky-600" />
              <span>QC 檢驗人員名單與選擇頁排序</span>
              <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                {qcInspectors.length}
              </span>
            </h3>

            {qcInspectors.length > 1 && (
              <button
                type="button"
                onClick={() => void handleSortInspectorsAZ()}
                className="flex items-center space-x-1 px-2.5 py-1 border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-medium transition"
              >
                <ArrowDownAZ className="w-3.5 h-3.5" />
                <span>依姓名排序 (A-Z)</span>
              </button>
            )}
          </div>

          <div className="flex space-x-2 max-w-md text-xs">
            <input
              type="text"
              value={newInspectorName}
              onChange={(e) => setNewInspectorName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAddInspector();
                }
              }}
              placeholder="輸入 QC 檢驗人員姓名"
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="button"
              onClick={() => void handleAddInspector()}
              disabled={!newInspectorName.trim()}
              className="flex items-center space-x-1 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white px-3.5 py-2 rounded-lg font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              <span>新增</span>
            </button>
          </div>

          {qcInspectors.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-xl p-5 text-center text-xs text-slate-400">
              尚未新增 QC 檢驗人員
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-w-md">
              {qcInspectors.map((name, idx) => (
                <div
                  key={name}
                  className="px-3.5 py-2.5 flex items-center justify-between bg-white hover:bg-slate-50 text-xs transition"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <span className="text-[11px] font-mono text-slate-400 w-5">{idx + 1}.</span>
                    <span className="font-semibold text-slate-800 truncate">{name}</span>
                  </div>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveInspector(idx, -1)}
                      className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
                      title="上移"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === qcInspectors.length - 1}
                      onClick={() => void handleMoveInspector(idx, 1)}
                      className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
                      title="下移"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemoveInspector(name)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100 transition"
                      title="移除人員"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Admin Only: Test Report Columns & Ordering */}
      {permissions.canManageData && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
              <FileSpreadsheet className="w-4 h-4 text-sky-600" />
              <span>測試報告欄位與排序</span>
              <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
                {visibleReportColumnCount} / {reportColumns.length}
              </span>
            </h3>
            <button
              type="button"
              onClick={() => void handleResetReportColumns()}
              className="flex items-center space-x-1 px-2.5 py-1 border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-medium transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>恢復預設</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-w-md">
            {reportColumns.map((col, idx) => {
              const isLastVisible = col.visible && visibleReportColumnCount <= 1;
              return (
                <div
                  key={col.key}
                  className={`px-3.5 py-2.5 flex items-center justify-between text-xs transition ${
                    col.visible ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/70 hover:bg-slate-100/60'
                  }`}
                >
                  <label className="flex items-center space-x-2.5 min-w-0 cursor-pointer select-none">
                    <span className="text-[11px] font-mono text-slate-400 w-5">{idx + 1}.</span>
                    <input
                      type="checkbox"
                      checked={col.visible}
                      disabled={isLastVisible}
                      onChange={() => void handleToggleReportColumn(idx)}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 disabled:opacity-40"
                    />
                    <span
                      className={`font-semibold truncate ${
                        col.visible ? 'text-slate-800' : 'text-slate-400 line-through'
                      }`}
                    >
                      {REPORT_COLUMN_LABELS[col.key]}
                    </span>
                  </label>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveReportColumn(idx, -1)}
                      className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
                      title="上移"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === reportColumns.length - 1}
                      onClick={() => void handleMoveReportColumn(idx, 1)}
                      className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
                      title="下移"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Admin Only: HTM 02-01 (2006) QC Test Criteria Customization */}
      {permissions.canManageData && (
        <QcCriteriaSettings qcCriteria={qcCriteria} onSaveCriteria={onSaveQcCriteria} />
      )}

      {/* Admin Only: Quick Remark Presets Management */}
      {permissions.canManageData && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-4">
          <h3 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
            <MessageSquareText className="w-4 h-4 text-sky-600" />
            <span>備註快捷訊息管理</span>
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
              {quickRemarks.length}
            </span>
          </h3>

          <div className="flex space-x-2 max-w-md text-xs">
            <input
              type="text"
              value={newQuickRemark}
              onChange={(e) => setNewQuickRemark(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAddQuickRemark();
                }
              }}
              placeholder="輸入常用備註快捷訊息（例：漏氣、壓力異常、缺標籤）"
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="button"
              onClick={() => void handleAddQuickRemark()}
              disabled={!newQuickRemark.trim()}
              className="flex items-center space-x-1 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white px-3.5 py-2 rounded-lg font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              <span>新增</span>
            </button>
          </div>

          {quickRemarks.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-xl p-5 text-center text-xs text-slate-400">
              尚未新增備註快捷訊息
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-w-md">
              {quickRemarks.map((msg, idx) => (
                <div
                  key={msg}
                  className="px-3.5 py-2.5 flex items-center justify-between bg-white hover:bg-slate-50 text-xs transition"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <span className="text-[11px] font-mono text-slate-400 w-5">{idx + 1}.</span>
                    <span className="font-medium text-slate-800 truncate">{msg}</span>
                  </div>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveQuickRemark(idx, -1)}
                      className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
                      title="上移"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === quickRemarks.length - 1}
                      onClick={() => void handleMoveQuickRemark(idx, 1)}
                      className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
                      title="下移"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemoveQuickRemark(msg)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100 transition"
                      title="移除快捷訊息"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Danger Zone: Reset Database (Admin Only) */}
      {permissions.canManageData && (
        <div className="bg-white rounded-xl shadow-xs border border-rose-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 bg-rose-100 text-rose-600 rounded-xl flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-sm">重設資料庫</h3>
              <p className="text-xs text-slate-500">目前共有 {data.length} 個測試點位</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestResetData}
            className="flex items-center justify-center space-x-1.5 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-xs transition shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>重設所有測試數據</span>
          </button>
        </div>
      )}
    </div>
  );
}
