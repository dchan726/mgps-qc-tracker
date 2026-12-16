import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './components/Header';
import type { MultiFilterBarProps } from './components/MultiFilterBar';
import { Toast } from './components/Toast';
import { InspectorPickerModal } from './components/auth/InspectorPickerModal';
import { LoginScreen } from './components/auth/LoginScreen';
import { DashboardTab } from './components/dashboard/DashboardTab';
import { ChangeLogTab } from './components/logs/ChangeLogTab';
import { AddTuModal } from './components/modals/AddTuModal';
import { BackupModal } from './components/modals/BackupModal';
import { BatchAuditModal } from './components/modals/BatchAuditModal';
import { EditTuModal } from './components/modals/EditTuModal';
import { ResetModal } from './components/modals/ResetModal';
import { TuTestModal } from './components/modals/TuTestModal';
import { DailyReportTab } from './components/report/DailyReportTab';
import { RosterTab } from './components/roster/RosterTab';
import { SettingsTab } from './components/settings/SettingsTab';
import { QcStatsTab } from './components/stats/QcStatsTab';
import { TableTab } from './components/table/TableTab';
import { UploadTab } from './components/upload/UploadTab';
import {
  DEFAULT_APP_SETTINGS,
  EMPTY_MULTI_FILTERS,
  INITIAL_NEW_TU_FORM,
  SCHEDULE_STATUS_KEYS,
  SCHEDULE_STATUS_MAP,
  STATUS_KEYS,
  STATUS_MAP,
  getStatusConfig,
} from './config/constants';
import { useAuth } from './hooks/useAuth';
import { useBackups } from './hooks/useBackups';
import { useQcData } from './hooks/useQcData';
import {
  finalizePendingImport,
  parsePdfFiles,
  processParsedPdfResults,
} from './services/pdfParser';
import type {
  ActiveTab,
  AppSettings,
  DashboardSortBy,
  FullTestFilter,
  GroupAnalysisItem,
  GroupDimension,
  ImportRecord,
  MultiFilterValues,
  NewTuFormState,
  PendingPdfImport,
  PendingRestore,
  QcStatus,
  QcTestCriteriaByGas,
  QcTestResultsMap,
  ReportColumnConfig,
  ScheduleStatus,
  SortDirection,
  TableGroupBy,
  TableSortBy,
  ToastNotification,
  TuItem,
  UserRole,
  ViewDisplayConfig,
} from './types/qc';
import {
  computeCascadingFilterOptions,
  computeGroupingAnalysis,
  computeStats,
  extractUniqueInspectors,
  extractUniqueOptions,
  filterAndSortItems,
  groupItemsByDimension,
  pruneCascadingFilters,
} from './utils/analytics';
import {
  exportBackupToJson,
  exportDailyReportToCsv,
  exportItemsToCsv,
  exportQcStatsToCsv,
  parseBackupJsonText,
} from './utils/exporters';
import { appendHandoverDraft, formatTuHandoverSnippet } from './utils/handover';
import type { BatchTimeTargetMode } from './utils/inspectionTime';
import {
  cleanSupplyZone,
  extractFloor,
  normalizeTestPointKey,
  sanitizeItem,
} from './utils/normalizers';
import { buildInspectionStamp, getRolePermissions } from './utils/permissions';
import {
  cloneAppSettings,
  cloneMultiFilters,
  loadAppSettings,
  saveAppSettings,
} from './utils/settings';
import {
  getVisibleDashboardGroupOptions,
  getVisibleDashboardSortOptions,
  getVisibleFilterKeys,
  getVisibleTableGroupOptions,
  getVisibleTableSortOptions,
} from './utils/viewDisplay';

export function App() {
  const {
    role,
    isAuthLoading,
    authError,
    isSubmitting: isAuthSubmitting,
    activeInspector,
    clearAuthError,
    login,
    logout,
    selectInspector,
  } = useAuth();

  const {
    data,
    importHistory,
    changeLogs,
    qcInspectors,
    quickRemarks,
    qcCriteria,
    reportColumns,
    viewDisplayConfig,
    handoverMessages,
    qcSchedules,
    isCloudConnected,
    isSyncing,
    recordChangeLog,
    clearChangeLogs,
    updateStatus,
    updateRemark,
    flushRemark,
    appendQuickRemarkToItem,
    updateTestResults,
    batchUpdateStatus,
    batchUpdateCylinderStatus,
    batchUpdateInspectionTime,
    batchUpdateFullTest,
    batchUpdateCylinderTest,
    batchUpdateInspectionMeta,
    addItem,
    editItem,
    deleteItem,
    deleteItemsByIds,
    addImportRecords,
    deleteImportRecord,
    clearImportHistory,
    saveInspectors,
    saveQuickRemarks,
    saveQcCriteria,
    saveReportColumns,
    saveViewDisplayConfig,
    addHandoverMessage,
    toggleHandoverResolved,
    toggleHandoverPinned,
    deleteHandoverMessage,
    saveQcSchedule,
    deleteQcSchedule,
    appendItems,
    replaceAllItems,
    clearAllItems,
  } = useQcData(role);

  const permissions = useMemo(() => (role ? getRolePermissions(role) : null), [role]);
  const actorName = role === 'admin' ? 'Admin' : activeInspector;

  const [showInspectorPicker, setShowInspectorPicker] = useState(false);
  const [showBatchAuditModal, setShowBatchAuditModal] = useState(false);

  const [notification, setNotification] = useState<ToastNotification | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, type: ToastNotification['type'] = 'info') => {
    setNotification({ msg, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setNotification(null), 3500);
  }, []);

  const { backups, createSnapshot, deleteSnapshot } = useBackups(showToast);

  // Saved Default Settings
  const [settings, setSettings] = useState<AppSettings>(() => loadAppSettings());
  const [settingsVersion, setSettingsVersion] = useState(0);

  // UI Navigation & Filter States (initialized from saved settings)
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => settings.defaultTab);
  const [dashboardGroupBy, setDashboardGroupBy] = useState<GroupDimension>(
    () => settings.dashboardGroupBy,
  );
  const [dashboardSort, setDashboardSort] = useState<DashboardSortBy>(() => settings.dashboardSort);
  const [dashboardSortDir, setDashboardSortDir] = useState<SortDirection>(
    () => settings.dashboardSortDir,
  );
  const [searchQuery, setSearchQuery] = useState('');

  const [dashboardFilters, setDashboardFilters] = useState<MultiFilterValues>(() =>
    cloneMultiFilters(settings.dashboardDefaultFilters),
  );
  const [tableFilters, setTableFilters] = useState<MultiFilterValues>(() =>
    cloneMultiFilters(settings.tableDefaultFilters),
  );

  const [groupBy, setGroupBy] = useState<TableGroupBy>(() => settings.tableGroupBy);
  const [sortBy, setSortBy] = useState<TableSortBy>(() => settings.tableSortBy);
  const [tableSortDir, setTableSortDir] = useState<SortDirection>(() => settings.tableSortDir);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // PDF Parsing & Preview States
  const [isParsing, setIsParsing] = useState(false);
  const [isCommittingImport, setIsCommittingImport] = useState(false);
  const [parseLogs, setParseLogs] = useState<string[]>([]);
  const [pendingPdfImport, setPendingPdfImport] = useState<PendingPdfImport | null>(null);

  // Modal States
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTuForm, setNewTuForm] = useState<NewTuFormState>(INITIAL_NEW_TU_FORM);
  const [editingItem, setEditingItem] = useState<TuItem | null>(null);
  const [testingItemId, setTestingItemId] = useState<string | null>(null);
  const [handoverDraft, setHandoverDraft] = useState('');
  const [isHandoverExpanded, setIsHandoverExpanded] = useState(true);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [backupNote, setBackupNote] = useState('');
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  const applySettingsToView = useCallback((next: AppSettings) => {
    setDashboardGroupBy(next.dashboardGroupBy);
    setDashboardSort(next.dashboardSort);
    setDashboardSortDir(next.dashboardSortDir);
    setGroupBy(next.tableGroupBy);
    setSortBy(next.tableSortBy);
    setTableSortDir(next.tableSortDir);
    setDashboardFilters(cloneMultiFilters(next.dashboardDefaultFilters));
    setTableFilters(cloneMultiFilters(next.tableDefaultFilters));
    setSearchQuery('');
    setSettingsVersion((v) => v + 1);
  }, []);

  // Re-apply saved default settings & filters whenever a user logs in (null -> role)
  const prevRoleRef = useRef<UserRole | null>(role);
  useEffect(() => {
    const prevRole = prevRoleRef.current;
    prevRoleRef.current = role;

    if (!prevRole && role) {
      const latestSettings = loadAppSettings();
      setSettings(latestSettings);
      applySettingsToView(latestSettings);
      const allowedTabs = getRolePermissions(role).allowedTabs;
      setActiveTab(
        allowedTabs.includes(latestSettings.defaultTab) ? latestSettings.defaultTab : 'dashboard',
      );
    }
  }, [role, applySettingsToView]);

  // Guard activeTab so unauthorized roles never stay on restricted tabs
  useEffect(() => {
    if (permissions && !permissions.allowedTabs.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [permissions, activeTab]);

  // Clear stale selection if switching to a read-only role
  useEffect(() => {
    if (permissions && !permissions.canInspect) {
      setSelectedIds([]);
      setTestingItemId(null);
    }
  }, [permissions]);

  const testingItem = useMemo(
    () => (testingItemId ? data.find((item) => item.id === testingItemId) || null : null),
    [data, testingItemId],
  );

  const toggleItemInList = <T extends string>(arr: T[], item: T): T[] =>
    arr.includes(item) ? arr.filter((i) => i !== item) : [...arr, item];

  const canViewInspectorName = Boolean(permissions?.canViewInspectorName);

  const visibleDashboardGroupOptions = useMemo(
    () => getVisibleDashboardGroupOptions(viewDisplayConfig),
    [viewDisplayConfig],
  );
  const visibleDashboardSortOptions = useMemo(
    () => getVisibleDashboardSortOptions(viewDisplayConfig),
    [viewDisplayConfig],
  );
  const visibleTableGroupOptions = useMemo(
    () => getVisibleTableGroupOptions(viewDisplayConfig),
    [viewDisplayConfig],
  );
  const visibleTableSortOptions = useMemo(
    () => getVisibleTableSortOptions(viewDisplayConfig),
    [viewDisplayConfig],
  );
  const visibleFilterKeys = useMemo(
    () => getVisibleFilterKeys(viewDisplayConfig, canViewInspectorName),
    [viewDisplayConfig, canViewInspectorName],
  );

  const effectiveDashboardGroupBy: GroupDimension =
    visibleDashboardGroupOptions.length > 0 &&
    !visibleDashboardGroupOptions.includes(dashboardGroupBy)
      ? visibleDashboardGroupOptions[0]
      : dashboardGroupBy;

  const effectiveDashboardSort: DashboardSortBy =
    visibleDashboardSortOptions.length > 0 &&
    !visibleDashboardSortOptions.includes(dashboardSort)
      ? visibleDashboardSortOptions[0]
      : dashboardSort;

  const effectiveTableGroupBy: TableGroupBy =
    visibleTableGroupOptions.length > 0 && !visibleTableGroupOptions.includes(groupBy)
      ? visibleTableGroupOptions[0]
      : groupBy;

  const effectiveTableSortBy: TableSortBy =
    visibleTableSortOptions.length > 0 && !visibleTableSortOptions.includes(sortBy)
      ? visibleTableSortOptions[0]
      : sortBy;

  // Derived Datasets (independent filter sets for Dashboard & Table)
  const dashboardFilteredData = useMemo(
    () =>
      filterAndSortItems(
        data,
        {
          searchQuery: '',
          filterGas: dashboardFilters.gas,
          filterStatus: dashboardFilters.status,
          filterSchedule: dashboardFilters.schedule,
          filterFullTest: dashboardFilters.fullTest,
          filterInspector: canViewInspectorName ? dashboardFilters.inspector : [],
          filterSupply: dashboardFilters.supply,
          filterTower: dashboardFilters.tower,
          filterFloor: dashboardFilters.floor,
        },
        'tuNo',
      ),
    [data, dashboardFilters, canViewInspectorName],
  );

  const tableFilteredData = useMemo(
    () =>
      filterAndSortItems(
        data,
        {
          searchQuery,
          filterGas: tableFilters.gas,
          filterStatus: tableFilters.status,
          filterSchedule: tableFilters.schedule,
          filterFullTest: tableFilters.fullTest,
          filterInspector: canViewInspectorName ? tableFilters.inspector : [],
          filterSupply: tableFilters.supply,
          filterTower: tableFilters.tower,
          filterFloor: tableFilters.floor,
        },
        effectiveTableSortBy,
        tableSortDir,
      ),
    [data, searchQuery, tableFilters, canViewInspectorName, effectiveTableSortBy, tableSortDir],
  );

  const groupedData = useMemo(
    () => groupItemsByDimension(tableFilteredData, effectiveTableGroupBy),
    [tableFilteredData, effectiveTableGroupBy],
  );

  // Keep selectedIds strictly aligned with the currently filtered table items
  useEffect(() => {
    const visibleIdSet = new Set(tableFilteredData.map((item) => item.id));
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.filter((id) => visibleIdSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [tableFilteredData]);

  const { uniqueSupplies, uniqueTowers, uniqueFloors } = useMemo(
    () => extractUniqueOptions(data),
    [data],
  );

  const uniqueInspectors = useMemo(
    () => extractUniqueInspectors(data, qcInspectors),
    [data, qcInspectors],
  );

  const dashboardCascadingOptions = useMemo(
    () => computeCascadingFilterOptions(data, dashboardFilters),
    [data, dashboardFilters],
  );
  const tableCascadingOptions = useMemo(
    () => computeCascadingFilterOptions(data, tableFilters),
    [data, tableFilters],
  );

  const existingItemIds = useMemo(() => new Set(data.map((item) => item.id)), [data]);

  const stats = useMemo(
    () => computeStats(dashboardFilteredData, undefined, qcCriteria),
    [dashboardFilteredData, qcCriteria],
  );

  const groupingAnalysis = useMemo(
    () =>
      computeGroupingAnalysis(
        dashboardFilteredData,
        effectiveDashboardGroupBy,
        effectiveDashboardSort,
        dashboardSortDir,
        undefined,
        qcCriteria,
      ),
    [
      dashboardFilteredData,
      effectiveDashboardGroupBy,
      effectiveDashboardSort,
      dashboardSortDir,
      qcCriteria,
    ],
  );

  // Handlers
  const handleInspectGroup = (group: GroupAnalysisItem) => {
    const nextTableFilters = cloneMultiFilters(EMPTY_MULTI_FILTERS);
    if (effectiveDashboardGroupBy === 'supply') nextTableFilters.supply = [group.name];
    else if (effectiveDashboardGroupBy === 'tower') nextTableFilters.tower = [group.name];
    else if (effectiveDashboardGroupBy === 'floor') nextTableFilters.floor = [group.name];
    else if (effectiveDashboardGroupBy === 'gasType') nextTableFilters.gas = Array.from(group.gases);
    else if (effectiveDashboardGroupBy === 'status') {
      nextTableFilters.status = STATUS_KEYS.filter((k) => STATUS_MAP[k].label === group.name);
    } else if (effectiveDashboardGroupBy === 'schedule') {
      nextTableFilters.schedule = SCHEDULE_STATUS_KEYS.filter(
        (k) => SCHEDULE_STATUS_MAP[k].label === group.name,
      );
    }
    setTableFilters(nextTableFilters);
    setSearchQuery('');
    setGroupBy(effectiveDashboardGroupBy);
    setActiveTab('table');
  };

  const handleBatchStatus = async (newStatus: QcStatus, customInspectedAt?: string) => {
    if (!role || !permissions?.canInspect || selectedIds.length === 0) return;
    if (permissions.canManageData) {
      createSnapshot(`批量更新狀態前 (${selectedIds.length}點)`, data, true);
    }
    const targetIds = [...selectedIds];
    await batchUpdateStatus(targetIds, newStatus, actorName, role, customInspectedAt);
    showToast(
      `已批量更新 ${targetIds.length} 個點位狀態為「${getStatusConfig(newStatus).label}」`,
      'success',
    );
    setSelectedIds([]);
  };

  const handleBatchCylinderStatus = async (newStatus: QcStatus, customInspectedAt?: string) => {
    if (!role || !permissions?.canInspect || selectedIds.length === 0) return;
    if (permissions.canManageData) {
      createSnapshot(`批量更新 Cylinder 狀態前 (${selectedIds.length}點)`, data, true);
    }
    const targetIds = [...selectedIds];
    const { updatedCount, skippedCount } = await batchUpdateCylinderStatus(
      targetIds,
      newStatus,
      actorName,
      role,
      customInspectedAt,
    );
    if (updatedCount === 0) {
      showToast('勾選點位皆未啟用 Cylinder Test', 'error');
      return;
    }
    const label = getStatusConfig(newStatus).label;
    if (skippedCount > 0) {
      showToast(
        `已更新 ${updatedCount} 個點位 Cylinder 狀態為「${label}」（略過 ${skippedCount} 點非 Cylinder）`,
        'success',
      );
    } else {
      showToast(`已批量更新 ${updatedCount} 個點位 Cylinder 狀態為「${label}」`, 'success');
    }
    setSelectedIds([]);
  };

  const handleBatchInspectionTime = async (
    targetMode: BatchTimeTargetMode,
    customInspectedAt: string,
  ) => {
    if (!role || !permissions?.canInspect || selectedIds.length === 0 || !customInspectedAt) {
      return;
    }
    const modeLabel = targetMode === 'cylinder' ? '檢測日期時間(Cylinder)' : '檢測日期時間(正式)';
    if (permissions.canManageData) {
      createSnapshot(`批量修改${modeLabel}前 (${selectedIds.length}點)`, data, true);
    }
    const targetIds = [...selectedIds];
    const { updatedCount, skippedCount } = await batchUpdateInspectionTime(
      targetIds,
      targetMode,
      customInspectedAt,
      actorName,
      role,
    );
    if (updatedCount === 0) {
      showToast(
        targetMode === 'cylinder'
          ? '勾選點位無可修改之 Cylinder 紀錄'
          : '勾選點位皆非本人檢驗紀錄，未更新檢測時間',
        'error',
      );
      return;
    }
    if (skippedCount > 0) {
      showToast(
        `已更新 ${updatedCount} 個點位${modeLabel}（略過 ${skippedCount} 點）`,
        'success',
      );
    } else {
      showToast(`已更新 ${updatedCount} 個點位${modeLabel}`, 'success');
    }
    setSelectedIds([]);
  };

  const handleBatchFullTest = async (isFullTest: boolean) => {
    if (!role || !permissions?.canInspect || selectedIds.length === 0) return;
    const targetIds = [...selectedIds];
    await batchUpdateFullTest(targetIds, isFullTest, actorName, role);
    showToast(
      isFullTest
        ? `已將 ${targetIds.length} 個點位標記為 Full Test`
        : `已取消 ${targetIds.length} 個點位的 Full Test 標記`,
      'success',
    );
    setSelectedIds([]);
  };

  const handleBatchCylinderTest = async (isCylinderTest: boolean) => {
    if (!role || !permissions?.canInspect || selectedIds.length === 0) return;
    const targetIds = [...selectedIds];
    await batchUpdateCylinderTest(targetIds, isCylinderTest, actorName, role);
    showToast(
      isCylinderTest
        ? `已將 ${targetIds.length} 個點位標記為 Cylinder Test`
        : `已取消 ${targetIds.length} 個點位的 Cylinder Test 標記`,
      'success',
    );
    setSelectedIds([]);
  };

  const handleSaveTestResults = async (
    id: string,
    payload: {
      testResults: QcTestResultsMap;
      isFullTest: boolean;
      cylinderTestResults: QcTestResultsMap;
      isCylinderTest: boolean;
      cylinderStatus?: QcStatus;
      status: QcStatus;
      remark: string;
      formalInspectedAt?: string;
      formalTimeEdited?: boolean;
      cylinderInspectedAt?: string;
      cylinderTimeEdited?: boolean;
    },
  ) => {
    if (!role || !permissions?.canInspect) return;
    await updateTestResults(id, payload, actorName, role);
    showToast('已儲存 QC 測試結果', 'success');
  };

  const handleBatchAuditSubmit = async (fields: {
    targetDate?: string;
    inspectedBy?: string;
    inspectedAt?: string;
  }) => {
    if (!role || !permissions?.canManageData || selectedIds.length === 0) return;
    createSnapshot(`批量修改檢驗紀錄前 (${selectedIds.length}點)`, data, true);
    const targetIds = [...selectedIds];
    await batchUpdateInspectionMeta(targetIds, fields);

    const parts: string[] = [];
    if (fields.targetDate !== undefined) {
      parts.push(`預計完成日期 → ${fields.targetDate || '（清空）'}`);
    }
    if (fields.inspectedBy !== undefined) {
      parts.push(`檢驗人員 → ${fields.inspectedBy || '（清空）'}`);
    }
    if (fields.inspectedAt !== undefined) {
      parts.push(
        `檢驗時間 → ${
          fields.inspectedAt ? new Date(fields.inspectedAt).toLocaleString('zh-HK') : '（清空）'
        }`,
      );
    }

    await recordChangeLog({
      actor: actorName || 'Admin',
      actorRole: role,
      action: 'batch_audit',
      target: `批量 (${targetIds.length} 個點位)`,
      summary: parts.join('；'),
    });

    showToast(`已批量更新 ${targetIds.length} 個點位的檢驗紀錄 / 預計日期`, 'success');
    setSelectedIds([]);
  };

  const handleSelectAllInGroup = (groupItems: TuItem[], isChecked: boolean) => {
    const groupIds = groupItems.map((i) => i.id);
    if (isChecked) {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...groupIds])));
    } else {
      setSelectedIds((prev) => prev.filter((id) => !groupIds.includes(id)));
    }
  };

  const handleToggleItemSelect = (id: string, checked: boolean) => {
    if (checked) setSelectedIds((prev) => [...prev, id]);
    else setSelectedIds((prev) => prev.filter((itemId) => itemId !== id));
  };

  const handleDeleteItem = async (id: string) => {
    const target = data.find((item) => item.id === id);
    await deleteItem(id);
    if (role) {
      await recordChangeLog({
        actor: actorName || 'Admin',
        actorRole: role,
        action: 'delete_item',
        target: target?.tuNo || id,
        summary: '刪除測試點位',
      });
    }
    showToast('已刪除點位項目', 'info');
  };

  const handleAddTuSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedNo = newTuForm.tuNo.trim();
    if (!trimmedNo) {
      showToast('請輸入 TU 或 NIST 編號', 'error');
      return;
    }

    const targetKey = normalizeTestPointKey(trimmedNo);
    const isDuplicate = data.some(
      (d) =>
        normalizeTestPointKey(d.tuNo) === targetKey ||
        (d.nistNo && normalizeTestPointKey(d.nistNo) === targetKey),
    );
    if (isDuplicate) {
      showToast(`點位編號 ${trimmedNo} 已存在，未重複新增`, 'error');
      return;
    }

    const normalizedSupply = cleanSupplyZone(newTuForm.supply, trimmedNo);
    const normalizedFloor = extractFloor(newTuForm.floor, normalizedSupply, trimmedNo);
    const normalizedTower = newTuForm.tower.trim();
    const initialStamp =
      newTuForm.status !== 'Pending'
        ? buildInspectionStamp(actorName || 'Admin')
        : { inspectedBy: '', inspectedAt: '' };

    const newItem = sanitizeItem({
      id: `MANUAL-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fileName: '手動新增',
      ...newTuForm,
      tuNo: trimmedNo,
      tower: normalizedTower,
      supply: normalizedSupply,
      floor: normalizedFloor,
      inspectedBy: initialStamp.inspectedBy,
      inspectedAt: initialStamp.inspectedAt,
      updatedAt: new Date().toISOString(),
    });
    if (!newItem) return;

    await addItem(newItem);
    if (role) {
      await recordChangeLog({
        actor: actorName || 'Admin',
        actorRole: role,
        action: 'add_item',
        target: newItem.tuNo,
        summary: `手動新增點位（${newItem.gasType} / ${newItem.supply || '未分類'} / ${newItem.floor}）`,
      });
    }
    setShowAddModal(false);
    setNewTuForm((prev) => ({ ...prev, tuNo: '', remark: '' }));
    showToast(`成功新增點位 ${newItem.tuNo}`, 'success');
  };

  const handleSaveEditItem = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingItem || !editingItem.tuNo.trim()) return;

    const prevItem = data.find((item) => item.id === editingItem.id);
    const updated = sanitizeItem({ ...editingItem, updatedAt: new Date().toISOString() });
    if (!updated) return;

    await editItem(updated);

    if (role && prevItem) {
      const diffs: string[] = [];
      if (prevItem.tuNo !== updated.tuNo) diffs.push(`TU 編號：${prevItem.tuNo} → ${updated.tuNo}`);
      if (prevItem.gasType !== updated.gasType)
        diffs.push(`氣體：${prevItem.gasType} → ${updated.gasType}`);
      if (prevItem.supply !== updated.supply)
        diffs.push(`AVSU：${prevItem.supply || '無'} → ${updated.supply || '無'}`);
      if (prevItem.floor !== updated.floor)
        diffs.push(`樓層：${prevItem.floor || '無'} → ${updated.floor || '無'}`);
      if (prevItem.facility !== updated.facility)
        diffs.push(`設施：${prevItem.facility || '無'} → ${updated.facility || '無'}`);
      if (prevItem.remark !== updated.remark)
        diffs.push(`備註：「${prevItem.remark || '無'}」→「${updated.remark || '無'}」`);
      if (prevItem.targetDate !== updated.targetDate)
        diffs.push(`預計完成日期：${prevItem.targetDate || '無'} → ${updated.targetDate || '無'}`);
      if (Boolean(prevItem.isFullTest) !== Boolean(updated.isFullTest))
        diffs.push(`Full Test：${updated.isFullTest ? '開啟' : '關閉'}`);
      if (Boolean(prevItem.isCylinderTest) !== Boolean(updated.isCylinderTest))
        diffs.push(`Cylinder Test：${updated.isCylinderTest ? '開啟' : '關閉'}`);
      if (prevItem.inspectedBy !== updated.inspectedBy)
        diffs.push(`檢驗人員：${prevItem.inspectedBy || '無'} → ${updated.inspectedBy || '無'}`);
      if (prevItem.inspectedAt !== updated.inspectedAt) {
        const fmt = (iso: string) => (iso ? new Date(iso).toLocaleString('zh-HK') : '無');
        diffs.push(`檢驗時間：${fmt(prevItem.inspectedAt)} → ${fmt(updated.inspectedAt)}`);
      }
      if (diffs.length > 0) {
        await recordChangeLog({
          actor: actorName || 'Admin',
          actorRole: role,
          action: 'edit_item',
          target: updated.tuNo,
          summary: diffs.join('；'),
        });
      }
    }

    setEditingItem(null);
    showToast(`已更新點位 ${updated.tuNo}`, 'success');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setIsParsing(true);
    setPendingPdfImport(null);
    setParseLogs(['[系統] 開始解析上傳的 PDF 檔案...']);

    const appendLog = (line: string) => setParseLogs((prev) => [...prev, line]);
    const fileResults = await parsePdfFiles(files, appendLog);
    const { allFreshItems, totalDuplicateCount, totalNistOnlyCount, records } =
      processParsedPdfResults(data, fileResults);

    const totalParsedCount = fileResults.reduce((acc, r) => acc + r.items.length, 0);

    if (allFreshItems.length > 0) {
      const dupMsg =
        totalDuplicateCount > 0 ? `（已自動略過 ${totalDuplicateCount} 個重複點位）` : '';
      const nistMsg =
        totalNistOnlyCount > 0 ? `，含 ${totalNistOnlyCount} 個僅具 NIST 接頭點位` : '';
      appendLog(
        `[預覽] 解析完成：共 ${allFreshItems.length} 個新點位待確認${nistMsg}${dupMsg}。請於下方確認清單並設定預計完成日期後點選「確認匯入」。`,
      );
      setPendingPdfImport({
        fileNames: files.map((f) => f.name),
        items: allFreshItems,
        duplicateCount: totalDuplicateCount,
        nistOnlyCount: totalNistOnlyCount,
        records,
      });
    } else {
      await addImportRecords(records);
      if (totalParsedCount > 0) {
        appendLog(
          `[提示] 解析到 ${totalParsedCount} 筆紀錄，但皆為已存在或重複點位（略過 ${totalDuplicateCount} 筆），未新增重複項目。`,
        );
        showToast(`略過 ${totalDuplicateCount} 個重複點位，未新增項目`, 'info');
      } else {
        appendLog('[提示] 未在 PDF 中發現符合格式之 TU 或 NIST 編號。');
      }
    }

    setIsParsing(false);
  };

  const handleConfirmPdfImport = async (
    selectedIds: Set<string>,
    targetDatesById: Record<string, string>,
    fullTestIds: Set<string>,
    cylinderTestIds: Set<string>,
  ) => {
    if (!pendingPdfImport) return;
    setIsCommittingImport(true);
    try {
      const { finalItems, finalRecords } = finalizePendingImport(
        pendingPdfImport,
        selectedIds,
        targetDatesById,
        fullTestIds,
        cylinderTestIds,
      );

      if (finalItems.length === 0) {
        showToast('未勾選任何點位，已取消匯入', 'info');
        return;
      }

      if (data.length > 0) {
        createSnapshot(`匯入 PDF 前 (${pendingPdfImport.fileNames.length}檔)`, data, true);
      }

      await appendItems(finalItems);
      await addImportRecords(finalRecords);

      const datedCount = finalItems.filter((i) => Boolean(i.targetDate)).length;
      const fullTestCount = finalItems.filter((i) => Boolean(i.isFullTest)).length;
      const cylinderTestCount = finalItems.filter((i) => Boolean(i.isCylinderTest)).length;
      if (role) {
        const metaParts: string[] = [];
        if (datedCount > 0) metaParts.push(`${datedCount} 點已設預計日期`);
        if (fullTestCount > 0) metaParts.push(`${fullTestCount} 點 Full Test`);
        if (cylinderTestCount > 0) metaParts.push(`${cylinderTestCount} 點 Cylinder Test`);
        await recordChangeLog({
          actor: actorName || 'Admin',
          actorRole: role,
          action: 'pdf_import',
          target: pendingPdfImport.fileNames.join(', '),
          summary: `匯入 ${finalItems.length} 個新點位${
            metaParts.length > 0 ? `（含 ${metaParts.join('、')}）` : ''
          }${pendingPdfImport.duplicateCount > 0 ? `，略過重複 ${pendingPdfImport.duplicateCount} 點` : ''}`,
        });
      }

      setParseLogs((prev) => [
        ...prev,
        `[雲端同步] 成功匯入 ${finalItems.length} 個新點位！`,
      ]);
      showToast(`成功匯入 ${finalItems.length} 個點位`, 'success');
      setPendingPdfImport(null);
      setActiveTab('table');
    } finally {
      setIsCommittingImport(false);
    }
  };

  const handleCancelPdfImport = () => {
    setPendingPdfImport(null);
    setParseLogs((prev) => [...prev, '[取消] 已取消此次 PDF 匯入，未寫入任何資料。']);
    showToast('已取消 PDF 匯入', 'info');
  };

  const handleDeleteImportedItems = async (record: ImportRecord) => {
    const targetIdSet = new Set(record.itemIds);
    const liveIds = data.filter((item) => targetIdSet.has(item.id)).map((item) => item.id);

    if (liveIds.length > 0) {
      createSnapshot(`撤銷匯入「${record.fileName}」前 (${liveIds.length}點)`, data, true);
      await deleteItemsByIds(liveIds);
      setSelectedIds((prev) => prev.filter((id) => !targetIdSet.has(id)));
    }
    await deleteImportRecord(record.id);
    if (role) {
      await recordChangeLog({
        actor: actorName || 'Admin',
        actorRole: role,
        action: 'undo_import',
        target: record.fileName,
        summary: `撤銷匯入並刪除 ${liveIds.length} 個點位`,
      });
    }
    showToast(`已刪除「${record.fileName}」匯入的 ${liveIds.length} 個點位`, 'info');
  };

  const handleRemoveImportRecord = (recordId: string) => {
    void deleteImportRecord(recordId);
    showToast('已移除該筆匯入紀錄', 'info');
  };

  const handleClearImportHistory = () => {
    void clearImportHistory();
    showToast('已清除全部匯入紀錄', 'info');
  };

  const handleExportCsv = () => {
    exportItemsToCsv(data, qcCriteria);
    showToast('已匯出 Excel/CSV QC 進度報告', 'success');
  };

  const handleExportBackupJson = () => {
    if (data.length === 0) {
      showToast('目前資料庫為空，無法匯出備份檔', 'info');
      return;
    }
    exportBackupToJson(data);
    showToast(`已下載完整 JSON 備份檔（${data.length} 個點位）`, 'success');
  };

  const handleImportBackupJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseBackupJsonText(text);
      if (result.error || !result.items) {
        showToast(result.error || '備份檔解析失敗', 'error');
        return;
      }
      setPendingRestore({
        label: `JSON 檔案：${file.name}`,
        items: result.items,
        source: 'json',
      });
    } catch (err) {
      console.error('Backup JSON read error:', err);
      showToast('讀取 JSON 備份檔失敗，請確認檔案未損毀', 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || !Array.isArray(pendingRestore.items)) return;
    setIsRestoring(true);
    try {
      const currentSnapshot = [...data];
      if (currentSnapshot.length > 0) {
        createSnapshot('還原前自動備份', currentSnapshot, true);
      }
      const restoredItems = pendingRestore.items
        .map(sanitizeItem)
        .filter((item): item is TuItem => item !== null);
      await replaceAllItems(currentSnapshot, restoredItems);
      if (role) {
        await recordChangeLog({
          actor: actorName || 'Admin',
          actorRole: role,
          action: 'restore_backup',
          target: pendingRestore.label,
          summary: `還原資料庫為 ${restoredItems.length} 個點位`,
        });
      }
      setSelectedIds([]);
      showToast(`已成功還原 ${restoredItems.length} 個點位資料！`, 'success');
      setPendingRestore(null);
      setShowBackupModal(false);
    } catch (err) {
      console.error('Restore failed:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`還原過程發生錯誤：${msg}`, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleSaveSettings = (next: AppSettings) => {
    const cloned = cloneAppSettings(next);
    setSettings(cloned);
    saveAppSettings(cloned);
    applySettingsToView(cloned);
    showToast('已儲存並套用預設設定', 'success');
  };

  const handleResetDefaultSettings = () => {
    const defaults = cloneAppSettings(DEFAULT_APP_SETTINGS);
    setSettings(defaults);
    saveAppSettings(defaults);
    applySettingsToView(defaults);
    showToast('已恢復原廠預設設定', 'info');
  };

  const handleResetData = async () => {
    const itemsToDelete = [...data];
    if (itemsToDelete.length > 0) {
      createSnapshot('清空重設前自動備份', itemsToDelete, true);
    }
    await clearAllItems(itemsToDelete);
    if (role) {
      await recordChangeLog({
        actor: actorName || 'Admin',
        actorRole: role,
        action: 'reset_all',
        target: `全部 (${itemsToDelete.length} 個點位)`,
        summary: '清空重設所有測試點位資料',
      });
    }
    showToast('已清空所有點位資料（含雲端資料庫）', 'info');
  };

  const buildFilterBarProps = (
    filters: MultiFilterValues,
    setFilters: React.Dispatch<React.SetStateAction<MultiFilterValues>>,
    cascadingOptions: ReturnType<typeof computeCascadingFilterOptions>,
    extraReset?: () => void,
    hasExtraActiveFilter = false,
  ): MultiFilterBarProps => ({
    filterGas: filters.gas,
    onToggleGas: (v) => setFilters((f) => ({ ...f, gas: toggleItemInList(f.gas, v) })),
    onClearGas: () => setFilters((f) => ({ ...f, gas: [] })),
    filterStatus: filters.status,
    onToggleStatus: (v) =>
      setFilters((f) => ({ ...f, status: toggleItemInList<QcStatus>(f.status, v) })),
    onClearStatus: () => setFilters((f) => ({ ...f, status: [] })),
    filterSchedule: filters.schedule,
    onToggleSchedule: (v) =>
      setFilters((f) => ({ ...f, schedule: toggleItemInList<ScheduleStatus>(f.schedule, v) })),
    onClearSchedule: () => setFilters((f) => ({ ...f, schedule: [] })),
    filterFullTest: filters.fullTest || [],
    onToggleFullTest: (v) =>
      setFilters((f) => ({
        ...f,
        fullTest: toggleItemInList<FullTestFilter>(f.fullTest || [], v),
      })),
    onClearFullTest: () => setFilters((f) => ({ ...f, fullTest: [] })),
    filterInspector: filters.inspector || [],
    onToggleInspector: (v) =>
      setFilters((f) => ({
        ...f,
        inspector: toggleItemInList(f.inspector || [], v),
      })),
    onClearInspector: () => setFilters((f) => ({ ...f, inspector: [] })),
    filterSupply: filters.supply,
    onToggleSupply: (v) =>
      setFilters((f) => pruneCascadingFilters(data, { ...f, supply: toggleItemInList(f.supply, v) })),
    onClearSupply: () => setFilters((f) => pruneCascadingFilters(data, { ...f, supply: [] })),
    filterTower: filters.tower,
    onToggleTower: (v) =>
      setFilters((f) => pruneCascadingFilters(data, { ...f, tower: toggleItemInList(f.tower, v) })),
    onClearTower: () => setFilters((f) => pruneCascadingFilters(data, { ...f, tower: [] })),
    filterFloor: filters.floor,
    onToggleFloor: (v) =>
      setFilters((f) => pruneCascadingFilters(data, { ...f, floor: toggleItemInList(f.floor, v) })),
    onClearFloor: () => setFilters((f) => pruneCascadingFilters(data, { ...f, floor: [] })),
    onResetAllFilters: () => {
      setFilters(cloneMultiFilters(EMPTY_MULTI_FILTERS));
      if (extraReset) extraReset();
    },
    hasExtraActiveFilter,
    uniqueInspectors,
    uniqueSupplies: cascadingOptions.uniqueSupplies,
    uniqueTowers: cascadingOptions.uniqueTowers,
    uniqueFloors: cascadingOptions.uniqueFloors,
    uniqueGases: cascadingOptions.uniqueGases,
    showInspectorFilter: canViewInspectorName,
    visibleFilterKeys,
  });

  const dashboardFilterBarProps = buildFilterBarProps(
    dashboardFilters,
    setDashboardFilters,
    dashboardCascadingOptions,
  );
  const tableFilterBarProps = buildFilterBarProps(
    tableFilters,
    setTableFilters,
    tableCascadingOptions,
    () => setSearchQuery(''),
    searchQuery.trim().length > 0,
  );

  const handleSaveInspectors = async (names: string[]) => {
    await saveInspectors(names);
    showToast('已更新 QC 檢驗人員名單', 'success');
  };

  const handleSaveQuickRemarks = async (messages: string[]) => {
    await saveQuickRemarks(messages);
    showToast('已更新備註快捷訊息', 'success');
  };

  const handleSaveQcCriteria = async (next: QcTestCriteriaByGas) => {
    await saveQcCriteria(next);
    showToast('已儲存 HTM 02-01 QC 測試準則（已同步至雲端）', 'success');
  };

  const handleSaveReportColumns = async (next: ReportColumnConfig[]) => {
    await saveReportColumns(next);
    showToast('已更新測試報告欄位設定', 'success');
  };

  const handleSaveViewDisplayConfig = async (next: ViewDisplayConfig) => {
    await saveViewDisplayConfig(next);
    showToast('已更新顯示設定', 'success');
  };

  const handleAppendQuickRemark = (id: string, snippet: string) => {
    if (!role) return;
    appendQuickRemarkToItem(id, snippet, actorName, role);
  };

  const handleClearRemark = (id: string) => {
    if (!role) return;
    updateRemark(id, '', actorName, role);
    flushRemark(id, '', actorName, role);
  };

  const handleCopySingleToHandover = (item: TuItem) => {
    const snippet = formatTuHandoverSnippet(item);
    if (!snippet) return;
    setHandoverDraft((prev) => appendHandoverDraft(prev, snippet));
    setIsHandoverExpanded(true);
    showToast(`已將 ${item.tuNo} 帶入交接訊息版`, 'info');
  };

  const handleAddHandoverMessage = async (content: string): Promise<boolean> => {
    if (!role) return false;
    const ok = await addHandoverMessage(content, actorName, role);
    if (ok) showToast('已發佈交接訊息', 'success');
    return ok;
  };

  const handleDeleteHandoverMessage = async (id: string): Promise<boolean> => {
    if (!role) return false;
    const ok = await deleteHandoverMessage(id, actorName, role);
    if (ok) showToast('已刪除交接訊息（已記入更改紀錄）', 'info');
    return ok;
  };

  const handleLogout = async () => {
    setShowInspectorPicker(false);
    setSelectedIds([]);
    setTestingItemId(null);
    await logout();
  };

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-300 flex items-center justify-center text-xs">
        驗證連線中...
      </div>
    );
  }

  if (!role || !permissions) {
    return (
      <LoginScreen
        isSubmitting={isAuthSubmitting}
        error={authError}
        onClearError={clearAuthError}
        onLogin={login}
      />
    );
  }

  const mustPickInspector = role === 'qc' && !activeInspector;

  return (
    <div className="min-h-screen flex flex-col">
      <Toast notification={notification} />

      <Header
        activeTab={activeTab}
        tabOrder={settings.tabOrder}
        onTabChange={setActiveTab}
        role={role}
        permissions={permissions}
        activeInspector={activeInspector}
        isSyncing={isSyncing}
        isCloudConnected={isCloudConnected}
        filteredCount={tableFilteredData.length}
        backupsCount={backups.length}
        onOpenBackupModal={() => {
          setPendingRestore(null);
          setShowBackupModal(true);
        }}
        onExportCsv={handleExportCsv}
        onSwitchInspector={() => setShowInspectorPicker(true)}
        onLogout={() => void handleLogout()}
      />

      <main
        className={`flex-1 w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6 print:max-w-none print:p-0 ${
          activeTab === 'table' || activeTab === 'report' ? 'max-w-[1600px]' : 'max-w-7xl'
        }`}
      >
        {activeTab === 'dashboard' && (
          <DashboardTab
            stats={stats}
            dashboardGroupBy={effectiveDashboardGroupBy}
            onGroupByChange={setDashboardGroupBy}
            dashboardSort={effectiveDashboardSort}
            onSortChange={setDashboardSort}
            dashboardSortDir={dashboardSortDir}
            onSortDirChange={setDashboardSortDir}
            groupingAnalysis={groupingAnalysis}
            onInspectGroup={handleInspectGroup}
            hasAnyData={data.length > 0}
            viewDisplayConfig={viewDisplayConfig}
            filterBarProps={dashboardFilterBarProps}
          />
        )}

        {activeTab === 'table' && (
          <TableTab
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            groupBy={effectiveTableGroupBy}
            onGroupByChange={setGroupBy}
            sortBy={effectiveTableSortBy}
            onSortByChange={setSortBy}
            sortDir={tableSortDir}
            onSortDirChange={setTableSortDir}
            defaultCollapsed={settings.defaultCollapsed}
            settingsVersion={settingsVersion}
            role={role}
            actorName={actorName}
            canInspect={permissions.canInspect}
            canManageData={permissions.canManageData}
            canViewInspectorName={permissions.canViewInspectorName}
            canUseHandoverBoard={permissions.canUseHandoverBoard}
            quickRemarks={quickRemarks}
            qcCriteria={qcCriteria}
            handoverMessages={handoverMessages}
            handoverDraft={handoverDraft}
            onHandoverDraftChange={setHandoverDraft}
            isHandoverExpanded={isHandoverExpanded}
            onToggleHandoverExpanded={() => setIsHandoverExpanded((prev) => !prev)}
            onExpandHandover={() => setIsHandoverExpanded(true)}
            onAddHandoverMessage={handleAddHandoverMessage}
            onToggleHandoverResolved={(id) => toggleHandoverResolved(id, actorName)}
            onToggleHandoverPinned={(id) => toggleHandoverPinned(id)}
            onDeleteHandoverMessage={handleDeleteHandoverMessage}
            onNotifyHandoverCopy={(msg) => showToast(msg, 'info')}
            viewDisplayConfig={viewDisplayConfig}
            filterBarProps={tableFilterBarProps}
            filteredCount={tableFilteredData.length}
            groupedData={groupedData}
            selectedIds={selectedIds}
            onClearSelection={() => setSelectedIds([])}
            onSelectAllInGroup={handleSelectAllInGroup}
            onToggleItemSelect={handleToggleItemSelect}
            onBatchStatus={(s, dt) => void handleBatchStatus(s, dt)}
            onBatchCylinderStatus={(s, dt) => void handleBatchCylinderStatus(s, dt)}
            onBatchInspectionTime={(mode, dt) => void handleBatchInspectionTime(mode, dt)}
            onBatchFullTest={(flag) => void handleBatchFullTest(flag)}
            onBatchCylinderTest={(flag) => void handleBatchCylinderTest(flag)}
            onOpenBatchAudit={() => setShowBatchAuditModal(true)}
            onOpenTestModal={(item) => {
              if (permissions.canInspect) setTestingItemId(item.id);
            }}
            onStatusChange={(id, s) => void updateStatus(id, s, actorName, role)}
            onRemarkChange={(id, r) => updateRemark(id, r, actorName, role)}
            onRemarkBlur={(id, r) => flushRemark(id, r, actorName, role)}
            onAppendQuickRemark={handleAppendQuickRemark}
            onClearRemark={handleClearRemark}
            onEditItem={setEditingItem}
            onDeleteItem={(id) => void handleDeleteItem(id)}
          />
        )}

        {activeTab === 'report' && permissions.allowedTabs.includes('report') && (
          <DailyReportTab
            data={data}
            qcCriteria={qcCriteria}
            reportColumns={reportColumns}
            qcInspectors={qcInspectors}
            role={role}
            activeInspector={activeInspector}
            onOpenTestModal={(item) => {
              if (permissions.canInspect) setTestingItemId(item.id);
            }}
            onExportReportCsv={(reportData, startDate, endDate) => {
              exportDailyReportToCsv(reportData, startDate, endDate, reportColumns);
              showToast('已匯出測試報告 CSV', 'success');
            }}
          />
        )}

        {activeTab === 'roster' && permissions.canViewRoster && (
          <RosterTab
            canManageRoster={permissions.canManageRoster}
            actorName={actorName}
            activeInspector={activeInspector}
            items={data}
            qcInspectors={qcInspectors}
            savedSchedules={qcSchedules}
            onSaveSchedule={saveQcSchedule}
            onDeleteSchedule={deleteQcSchedule}
            onPostToHandover={handleAddHandoverMessage}
            onNotify={showToast}
          />
        )}

        {activeTab === 'upload' && permissions.canManageData && (
          <UploadTab
            isParsing={isParsing}
            isCommittingImport={isCommittingImport}
            parseLogs={parseLogs}
            pendingPdfImport={pendingPdfImport}
            importHistory={importHistory}
            existingItemIds={existingItemIds}
            onOpenAddModal={() => setShowAddModal(true)}
            onFileUpload={(e) => void handleFileUpload(e)}
            onConfirmPdfImport={handleConfirmPdfImport}
            onCancelPdfImport={handleCancelPdfImport}
            onDeleteImportedItems={handleDeleteImportedItems}
            onRemoveImportRecord={handleRemoveImportRecord}
            onClearImportHistory={handleClearImportHistory}
          />
        )}

        {activeTab === 'qc_stats' && permissions.allowedTabs.includes('qc_stats') && (
          <QcStatsTab
            data={data}
            qcInspectors={qcInspectors}
            qcCriteria={qcCriteria}
            onExportStatsCsv={(rows) => {
              exportQcStatsToCsv(rows);
              showToast('已匯出 QC 檢測統計 CSV', 'success');
            }}
          />
        )}

        {activeTab === 'logs' && permissions.canViewChangeLogs && (
          <ChangeLogTab
            logs={changeLogs}
            onClearLogs={async () => {
              await clearChangeLogs();
              showToast('已清除全部更改紀錄', 'info');
            }}
          />
        )}

        {activeTab === 'settings' && permissions.allowedTabs.includes('settings') && (
          <SettingsTab
            settings={settings}
            permissions={permissions}
            data={data}
            qcInspectors={qcInspectors}
            quickRemarks={quickRemarks}
            qcCriteria={qcCriteria}
            reportColumns={reportColumns}
            viewDisplayConfig={viewDisplayConfig}
            onSaveSettings={handleSaveSettings}
            onResetDefaults={handleResetDefaultSettings}
            onSaveInspectors={handleSaveInspectors}
            onSaveQuickRemarks={handleSaveQuickRemarks}
            onSaveQcCriteria={handleSaveQcCriteria}
            onSaveReportColumns={handleSaveReportColumns}
            onSaveViewDisplayConfig={handleSaveViewDisplayConfig}
            onRequestResetData={() => {
              if (data.length === 0) {
                showToast('目前資料庫已為空', 'info');
              } else {
                setShowResetModal(true);
              }
            }}
          />
        )}
      </main>

      {role === 'qc' && (
        <InspectorPickerModal
          isOpen={mustPickInspector || showInspectorPicker}
          inspectors={qcInspectors}
          activeInspector={activeInspector}
          isSyncing={isSyncing}
          canCancel={Boolean(activeInspector)}
          onSelect={(name) => {
            selectInspector(name);
            setShowInspectorPicker(false);
            showToast(`目前檢驗人員：${name}`, 'success');
          }}
          onCancel={() => setShowInspectorPicker(false)}
          onLogout={() => void handleLogout()}
        />
      )}

      {permissions.canInspect && (
        <TuTestModal
          item={testingItem}
          qcCriteria={qcCriteria}
          quickRemarks={quickRemarks}
          role={role}
          actorName={actorName}
          canManageData={permissions.canManageData}
          canUseHandoverBoard={permissions.canUseHandoverBoard}
          onClose={() => setTestingItemId(null)}
          onSave={handleSaveTestResults}
          onCopyToHandover={handleCopySingleToHandover}
          onSwitchToEdit={permissions.canManageData ? (it) => setEditingItem(it) : undefined}
        />
      )}

      {permissions.canManageData && (
        <>
          <AddTuModal
            isOpen={showAddModal}
            form={newTuForm}
            uniqueTowers={uniqueTowers}
            uniqueFloors={uniqueFloors}
            uniqueSupplies={uniqueSupplies}
            quickRemarks={quickRemarks}
            onChange={setNewTuForm}
            onClose={() => setShowAddModal(false)}
            onSubmit={(e) => void handleAddTuSubmit(e)}
          />

          <EditTuModal
            editingItem={editingItem}
            qcInspectors={qcInspectors}
            quickRemarks={quickRemarks}
            uniqueFloors={uniqueFloors}
            canUseHandoverBoard={permissions.canUseHandoverBoard}
            onCopyToHandover={handleCopySingleToHandover}
            onChange={setEditingItem}
            onClose={() => setEditingItem(null)}
            onSubmit={(e) => void handleSaveEditItem(e)}
          />

          <BatchAuditModal
            isOpen={showBatchAuditModal}
            selectedCount={selectedIds.length}
            qcInspectors={qcInspectors}
            onClose={() => setShowBatchAuditModal(false)}
            onSubmit={handleBatchAuditSubmit}
          />

          <ResetModal
            isOpen={showResetModal}
            itemCount={data.length}
            isCloudConnected={isCloudConnected}
            onClose={() => setShowResetModal(false)}
            onConfirm={() => {
              setShowResetModal(false);
              void handleResetData();
            }}
          />

          <BackupModal
            isOpen={showBackupModal}
            currentCount={data.length}
            isCloudConnected={isCloudConnected}
            backups={backups}
            backupNote={backupNote}
            onBackupNoteChange={setBackupNote}
            pendingRestore={pendingRestore}
            isRestoring={isRestoring}
            onClose={() => {
              setShowBackupModal(false);
              setPendingRestore(null);
            }}
            onCreateSnapshot={() => {
              if (createSnapshot(backupNote || '手動備份', data, false)) {
                setBackupNote('');
              }
            }}
            onExportJson={handleExportBackupJson}
            onImportJson={(e) => void handleImportBackupJson(e)}
            onSelectSnapshotRestore={(snap) =>
              setPendingRestore({ label: snap.label, items: snap.items, source: 'snapshot' })
            }
            onCancelPendingRestore={() => setPendingRestore(null)}
            onConfirmRestore={() => void handleConfirmRestore()}
            onDeleteSnapshot={deleteSnapshot}
          />
        </>
      )}
    </div>
  );
}

export default App;
