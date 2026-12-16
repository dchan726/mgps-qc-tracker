export type KnownGasType = 'OXY' | 'VAC' | 'MA4' | 'SA7' | 'N2O' | 'ENTONOX' | 'CO2';
export type GasType = KnownGasType | (string & {});

export type QcStatus = 'Pending' | 'Completed' | 'Defect';

export type ScheduleStatus = 'on_time' | 'delayed' | 'upcoming' | 'none';

export type FullTestFilter = 'full_test' | 'cylinder_test' | 'standard';

export type QcTestInputType = 'number' | 'pass_fail' | 'text';
export type QcTestScope = 'all' | 'full_test' | 'cylinder_test';
export type QcTestVerdict = 'pass' | 'fail' | 'untested';

export interface QcTestCriterion {
  id: string;
  name: string;
  scope: QcTestScope;
  inputType: QcTestInputType;
  unit?: string;
  min?: number;
  max?: number;
  criteriaText?: string;
  enabled: boolean;
  isDefault?: boolean;
}

export type QcTestCriteriaByGas = Record<string, QcTestCriterion[]>;

export interface QcTestItemResult {
  value: string;
  operator?: '<=' | '=';
  verdict?: 'pass' | 'fail';
  note?: string;
  inspectedBy?: string;
  inspectedAt?: string;
}

export type QcTestResultsMap = Record<string, QcTestItemResult>;

export type GroupDimension = 'status' | 'schedule' | 'tower' | 'floor' | 'supply' | 'gasType';
export type TableGroupBy = GroupDimension | 'none';

export type SortDirection = 'asc' | 'desc';

export type DashboardSortBy =
  | 'total'
  | 'passRate'
  | 'defect'
  | 'delayed'
  | 'onTimeRate'
  | 'name';

export type TableSortBy = 'tuNo' | 'tuNoIgnoreGas' | 'status';

export type MultiFilterKey =
  | 'status'
  | 'schedule'
  | 'fullTest'
  | 'inspector'
  | 'tower'
  | 'floor'
  | 'supply'
  | 'gas';

export interface ToggleableOptionConfig<T extends string> {
  key: T;
  visible: boolean;
}

export interface ViewDisplayConfig {
  showGrouping: boolean;
  groupOptions: Array<ToggleableOptionConfig<TableGroupBy>>;
  showSorting: boolean;
  dashboardSortOptions: Array<ToggleableOptionConfig<DashboardSortBy>>;
  tableSortOptions: Array<ToggleableOptionConfig<TableSortBy>>;
  showFilters: boolean;
  filterOptions: Array<ToggleableOptionConfig<MultiFilterKey>>;
}

export type ReportColumnKey =
  | 'tuNo'
  | 'tower'
  | 'floor'
  | 'supply'
  | 'facility'
  | 'testType'
  | 'testItems'
  | 'verdict'
  | 'remark'
  | 'inspector'
  | 'time';

export interface ReportColumnConfig {
  key: ReportColumnKey;
  visible: boolean;
}

export type StartupTab = 'dashboard' | 'table' | 'report' | 'roster' | 'upload';
export type ActiveTab = StartupTab | 'qc_stats' | 'logs' | 'settings';

export type UserRole = 'admin' | 'qc' | 'guest';

export interface RolePermissions {
  canInspect: boolean;
  canManageData: boolean;
  canManageInspectors: boolean;
  canViewInspectorName: boolean;
  canViewChangeLogs: boolean;
  canExportCsv: boolean;
  canUseHandoverBoard: boolean;
  canViewRoster: boolean;
  canManageRoster: boolean;
  allowedTabs: ActiveTab[];
}

export interface TuItem {
  id: string;
  fileName: string;
  tower?: string;
  floor: string;
  supply: string;
  gasType: GasType;
  soaItem: string;
  facility: string;
  tuNo: string;
  nistNo: string;
  lineValveNo: string;
  status: QcStatus;
  remark: string;
  targetDate: string;
  isFullTest?: boolean;
  testResults?: QcTestResultsMap;
  isCylinderTest?: boolean;
  cylinderStatus?: QcStatus;
  cylinderInspectedBy?: string;
  cylinderInspectedAt?: string;
  cylinderTestResults?: QcTestResultsMap;
  inspectedBy: string;
  inspectedAt: string;
  updatedAt: string;
}

export interface NewTuFormState {
  tower: string;
  floor: string;
  supply: string;
  gasType: GasType;
  soaItem: string;
  facility: string;
  tuNo: string;
  status: QcStatus;
  targetDate: string;
  isFullTest: boolean;
  isCylinderTest: boolean;
  remark: string;
}

export interface BackupSnapshot {
  id: string;
  label: string;
  createdAt: string;
  count: number;
  items: TuItem[];
}

export type ImportRecordStatus = 'success' | 'duplicate' | 'empty' | 'error';

export interface ImportRecord {
  id: string;
  fileName: string;
  importedAt: string;
  parsedCount: number;
  importedCount: number;
  duplicateCount: number;
  nistOnlyCount: number;
  status: ImportRecordStatus;
  itemIds: string[];
  error?: string;
}

export interface PendingPdfImport {
  fileNames: string[];
  items: TuItem[];
  duplicateCount: number;
  nistOnlyCount: number;
  records: ImportRecord[];
}

export interface MultiFilterValues {
  gas: string[];
  status: QcStatus[];
  schedule: ScheduleStatus[];
  fullTest: FullTestFilter[];
  inspector: string[];
  supply: string[];
  tower: string[];
  floor: string[];
}

export type ChangeLogAction =
  | 'status_change'
  | 'remark_change'
  | 'test_result'
  | 'batch_status'
  | 'batch_full_test'
  | 'batch_cylinder_test'
  | 'edit_item'
  | 'batch_audit'
  | 'add_item'
  | 'delete_item'
  | 'pdf_import'
  | 'undo_import'
  | 'restore_backup'
  | 'reset_all'
  | 'delete_handover';

export interface HandoverMessage {
  id: string;
  content: string;
  author: string;
  authorRole: 'admin' | 'qc';
  createdAt: string;
  pinned?: boolean;
  resolved?: boolean;
  resolvedBy?: string;
  resolvedAt?: string;
}

export type RosterContinuityMode = 'consecutive' | 'spread' | 'none';

export interface SavedQcScheduleDay {
  date: string; // YYYY-MM-DD
  required: number;
  assigned: string[];
  locked?: boolean;
}

export interface SavedQcSchedule {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  continuityMode: RosterContinuityMode;
  includeHistory: boolean;
  days: SavedQcScheduleDay[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChangeLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: UserRole;
  action: ChangeLogAction;
  target: string;
  summary: string;
}

export interface AppSettings {
  defaultTab: StartupTab;
  tabOrder: ActiveTab[];
  dashboardGroupBy: GroupDimension;
  dashboardSort: DashboardSortBy;
  dashboardSortDir: SortDirection;
  tableGroupBy: TableGroupBy;
  tableSortBy: TableSortBy;
  tableSortDir: SortDirection;
  defaultCollapsed: boolean;
  dashboardDefaultFilters: MultiFilterValues;
  tableDefaultFilters: MultiFilterValues;
}

export interface PendingRestore {
  label: string;
  items: TuItem[];
  source: 'snapshot' | 'json';
}

export interface ToastNotification {
  msg: string;
  type: 'info' | 'success' | 'error';
}

export interface FilterCriteria {
  searchQuery: string;
  filterGas: string[];
  filterStatus: QcStatus[];
  filterSchedule?: ScheduleStatus[];
  filterFullTest?: FullTestFilter[];
  filterInspector?: string[];
  filterSupply: string[];
  filterTower: string[];
  filterFloor: string[];
}

export interface ScheduleStats {
  scheduledTotal: number;
  onTime: number;
  delayed: number;
  delayedCompleted: number;
  overdueUnfinished: number;
  upcoming: number;
  evaluatedCount: number;
  onTimeRate: number | null;
  delayedRate: number | null;
  avgDelayDays: number;
  maxDelayDays: number;
}

export interface QcStats extends ScheduleStats {
  total: number;
  completed: number;
  defect: number;
  pending: number;
  rate: number;
}

export interface GroupAnalysisItem extends ScheduleStats {
  name: string;
  rawKey: string;
  items: TuItem[];
  total: number;
  completed: number;
  defect: number;
  pending: number;
  gases: Set<string>;
  defectsList: TuItem[];
  passRate: number;
  defectRate: number;
  pendingRate: number;
}

export interface GroupingAnalysisResult {
  groups: GroupAnalysisItem[];
  topGroup: GroupAnalysisItem | null;
  defectGroup: GroupAnalysisItem | null;
  pendingGroup: GroupAnalysisItem | null;
  avgPassRate: number;
  totalGroups: number;
}

export interface QcDailyCount {
  date: string; // YYYY-MM-DD (local date)
  total: number;
  completed: number;
  defect: number;
  gasCounts: Record<string, number>;
}

export interface QcPerformanceRow {
  inspector: string;
  inspectedTotal: number; // Completed + Defect
  completed: number;
  defect: number;
  workDays: number;
  avgPerDay: number;
  lastInspectedAt: string;
  gasCounts: Record<string, number>;
  dailyBreakdown: QcDailyCount[];
}

export interface QcPerformanceSummary {
  rows: QcPerformanceRow[];
  activeInspectorCount: number;
  totalInspectedTu: number;
  totalWorkDays: number;
  avgTuPerWorkDay: number;
  gasTotals: Record<string, number>;
  activeGasTypes: string[];
}
