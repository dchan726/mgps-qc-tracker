import type {
  ActiveTab,
  AppSettings,
  DashboardSortBy,
  FullTestFilter,
  GroupDimension,
  KnownGasType,
  MultiFilterKey,
  MultiFilterValues,
  NewTuFormState,
  QcStatus,
  ReportColumnConfig,
  ReportColumnKey,
  ScheduleStatus,
  SortDirection,
  StartupTab,
  TableGroupBy,
  TableSortBy,
  ViewDisplayConfig,
} from '../types/qc';

export const DATA_STORAGE_KEY = 'mgps_qc_data_v5';
export const BACKUP_STORAGE_KEY = 'mgps_qc_backups_v1';
export const IMPORT_HISTORY_STORAGE_KEY = 'mgps_qc_import_history_v1';
export const CHANGE_LOGS_STORAGE_KEY = 'mgps_qc_change_logs_v1';
export const SETTINGS_STORAGE_KEY = 'mgps_qc_settings_v1';
export const INSPECTORS_STORAGE_KEY = 'mgps_qc_inspectors_v1';
export const QUICK_REMARKS_STORAGE_KEY = 'mgps_qc_quick_remarks_v1';
export const QC_TEST_CRITERIA_STORAGE_KEY = 'mgps_qc_test_criteria_v1';
export const REPORT_COLUMNS_STORAGE_KEY = 'mgps_qc_report_columns_v1';
export const VIEW_DISPLAY_CONFIG_STORAGE_KEY = 'mgps_qc_view_display_config_v1';
export const UNASSIGNED_INSPECTOR_FILTER = '__unassigned__';
export const HANDOVER_MESSAGES_STORAGE_KEY = 'mgps_qc_handover_messages_v1';
export const QC_SCHEDULES_STORAGE_KEY = 'mgps_qc_schedules_v1';
export const ROSTER_PREFS_STORAGE_KEY = 'mgps_qc_roster_prefs_v1';
export const HK_HOLIDAYS_STORAGE_KEY = 'mgps_qc_hk_holidays_v1';
export const ACTIVE_INSPECTOR_STORAGE_KEY = 'mgps_qc_active_inspector_v1';
export const LOCAL_ROLE_STORAGE_KEY = 'mgps_qc_local_role_v1';
export const SESSION_ACTIVE_STORAGE_KEY = 'mgps_qc_session_active_v1';
export const MAX_BACKUPS = 10;
export const MAX_IMPORT_HISTORY = 50;
export const MAX_CHANGE_LOGS = 500;
export const MAX_HANDOVER_MESSAGES = 200;
export const MAX_QC_SCHEDULES = 30;
export const DEFAULT_GROUP_LIMIT = 50;

export interface GasConfigEntry {
  name: string;
  bg: string;
  text: string;
  badge: string;
}

export const GAS_CONFIG: Record<KnownGasType, GasConfigEntry> = {
  OXY: {
    name: 'O2',
    bg: 'bg-emerald-600',
    text: 'text-emerald-700',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  VAC: {
    name: 'VAC',
    bg: 'bg-amber-500',
    text: 'text-amber-700',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  MA4: {
    name: 'MA4',
    bg: 'bg-sky-600',
    text: 'text-sky-700',
    badge: 'bg-sky-100 text-sky-800 border-sky-300',
  },
  SA7: {
    name: 'SA7',
    bg: 'bg-indigo-600',
    text: 'text-indigo-700',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-300',
  },
  N2O: {
    name: 'N2O',
    bg: 'bg-blue-600',
    text: 'text-blue-700',
    badge: 'bg-blue-100 text-blue-800 border-blue-300',
  },
  ENTONOX: {
    name: 'Entonox',
    bg: 'bg-teal-600',
    text: 'text-teal-700',
    badge: 'bg-teal-100 text-teal-800 border-teal-300',
  },
  CO2: {
    name: 'CO2',
    bg: 'bg-slate-600',
    text: 'text-slate-700',
    badge: 'bg-slate-100 text-slate-800 border-slate-300',
  },
};

export const GAS_KEYS = Object.keys(GAS_CONFIG) as KnownGasType[];

export const getGasConfig = (gasType?: string): GasConfigEntry => {
  const code = String(gasType || '').toUpperCase() as KnownGasType;
  return (
    GAS_CONFIG[code] || {
      name: gasType || '其他氣體',
      bg: 'bg-slate-600',
      text: 'text-slate-700',
      badge: 'bg-slate-100 text-slate-800 border-slate-300',
    }
  );
};

export interface StatusConfigEntry {
  label: string;
  bg: string;
  text: string;
  border: string;
  badgeBg: string;
}

export const STATUS_MAP: Record<QcStatus, StatusConfigEntry> = {
  Pending: {
    label: '未開始',
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-300',
    badgeBg: 'bg-slate-100 text-slate-700',
  },
  Completed: {
    label: '已合格完成',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-300',
    badgeBg: 'bg-emerald-100 text-emerald-800',
  },
  Defect: {
    label: '有缺失/需跟進',
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-300',
    badgeBg: 'bg-rose-100 text-rose-800',
  },
};

export const STATUS_KEYS = Object.keys(STATUS_MAP) as QcStatus[];

export const getStatusConfig = (status?: string): StatusConfigEntry => {
  if (status && status in STATUS_MAP) {
    return STATUS_MAP[status as QcStatus];
  }
  return STATUS_MAP.Pending;
};

export const GROUP_DIMENSION_OPTIONS: Array<{ value: GroupDimension; label: string }> = [
  { value: 'status', label: '依 QC 狀態' },
  { value: 'schedule', label: '依完成時效' },
  { value: 'tower', label: '依大樓/座' },
  { value: 'floor', label: '依樓層' },
  { value: 'supply', label: '依 AVSU' },
  { value: 'gasType', label: '依氣體種類' },
];

export const TABLE_GROUP_LABEL_MAP: Record<TableGroupBy, string> = {
  status: '依 QC 狀態',
  schedule: '依完成時效',
  tower: '依大樓/座',
  floor: '依樓層',
  supply: '依 AVSU',
  gasType: '依氣體種類',
  none: '無分組',
};

export const DASHBOARD_SORT_LABEL_MAP: Record<DashboardSortBy, string> = {
  total: '點位數量',
  passRate: '合格率',
  defect: '缺失數量',
  delayed: '延誤數量',
  onTimeRate: '準時率',
  name: '名稱',
};

export const TABLE_SORT_LABEL_MAP: Record<TableSortBy, string> = {
  tuNo: 'TU 編號',
  tuNoIgnoreGas: 'TU 編號（無視氣體）',
  status: 'QC 狀態',
};

export const MULTI_FILTER_LABEL_MAP: Record<MultiFilterKey, string> = {
  status: 'QC 狀態',
  schedule: '完成時效',
  fullTest: '測試類型',
  inspector: 'QC',
  tower: '大樓/座',
  floor: '樓層',
  supply: 'AVSU',
  gas: '氣體種類',
};

export const DEFAULT_VIEW_DISPLAY_CONFIG: ViewDisplayConfig = {
  showGrouping: true,
  groupOptions: [
    { key: 'status', visible: true },
    { key: 'schedule', visible: true },
    { key: 'tower', visible: true },
    { key: 'floor', visible: true },
    { key: 'supply', visible: true },
    { key: 'gasType', visible: true },
    { key: 'none', visible: true },
  ],
  showSorting: true,
  dashboardSortOptions: [
    { key: 'total', visible: true },
    { key: 'passRate', visible: true },
    { key: 'defect', visible: true },
    { key: 'delayed', visible: true },
    { key: 'onTimeRate', visible: true },
    { key: 'name', visible: true },
  ],
  tableSortOptions: [
    { key: 'tuNo', visible: true },
    { key: 'tuNoIgnoreGas', visible: true },
    { key: 'status', visible: true },
  ],
  showFilters: true,
  filterOptions: [
    { key: 'status', visible: true },
    { key: 'schedule', visible: true },
    { key: 'fullTest', visible: true },
    { key: 'inspector', visible: true },
    { key: 'tower', visible: true },
    { key: 'floor', visible: true },
    { key: 'supply', visible: true },
    { key: 'gas', visible: true },
  ],
};

export const SCHEDULE_STATUS_MAP: Record<
  ScheduleStatus,
  { label: string; text: string; badge: string }
> = {
  on_time: {
    label: '準時',
    text: 'text-emerald-700',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  delayed: {
    label: '延誤',
    text: 'text-rose-700',
    badge: 'bg-rose-100 text-rose-800 border-rose-300',
  },
  upcoming: {
    label: '未到期',
    text: 'text-sky-700',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  none: {
    label: '未設定日期',
    text: 'text-slate-500',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const SCHEDULE_STATUS_KEYS = Object.keys(SCHEDULE_STATUS_MAP) as ScheduleStatus[];

export const FULL_TEST_FILTER_MAP: Record<
  FullTestFilter,
  { label: string; text: string; badge: string }
> = {
  full_test: {
    label: 'Full Test',
    text: 'text-violet-700',
    badge: 'bg-violet-100 text-violet-800 border-violet-300',
  },
  cylinder_test: {
    label: 'Cylinder Test',
    text: 'text-amber-700',
    badge: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  standard: {
    label: '一般測試',
    text: 'text-slate-600',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const FULL_TEST_FILTER_KEYS = Object.keys(FULL_TEST_FILTER_MAP) as FullTestFilter[];

export const DASHBOARD_SORT_OPTIONS: Array<{ value: DashboardSortBy; label: string }> = [
  { value: 'total', label: '點位數量' },
  { value: 'passRate', label: '合格率' },
  { value: 'defect', label: '缺失數量' },
  { value: 'delayed', label: '延誤數量' },
  { value: 'onTimeRate', label: '準時率' },
  { value: 'name', label: '名稱' },
];

export const getDashboardSortDirectionLabel = (
  sortBy: DashboardSortBy,
  dir: SortDirection,
): string => {
  if (sortBy === 'name') {
    return dir === 'asc' ? 'A → Z' : 'Z → A';
  }
  if (sortBy === 'passRate' || sortBy === 'onTimeRate') {
    return dir === 'desc' ? '高 → 低' : '低 → 高';
  }
  return dir === 'desc' ? '多 → 少' : '少 → 多';
};

export const TABLE_SORT_OPTIONS: Array<{ value: TableSortBy; label: string }> = [
  { value: 'tuNo', label: 'TU 編號' },
  { value: 'tuNoIgnoreGas', label: 'TU 編號（無視氣體）' },
  { value: 'status', label: 'QC 狀態' },
];

export const getTableSortDirectionLabel = (sortBy: TableSortBy, dir: SortDirection): string => {
  if (sortBy === 'status') {
    return dir === 'asc' ? '正序' : '倒序';
  }
  return dir === 'asc' ? 'A → Z' : 'Z → A';
};

export const DEFAULT_TAB_OPTIONS: Array<{ value: StartupTab; label: string }> = [
  { value: 'dashboard', label: '進度分析' },
  { value: 'table', label: '終端組件清單與 QC 紀錄' },
  { value: 'report', label: '測試報告' },
  { value: 'roster', label: 'QC 排班' },
  { value: 'upload', label: '匯入檔案' },
];

export const DEFAULT_TAB_ORDER: ActiveTab[] = [
  'dashboard',
  'table',
  'report',
  'roster',
  'upload',
  'qc_stats',
  'logs',
  'settings',
];

export const TAB_LABEL_MAP: Record<ActiveTab, string> = {
  dashboard: '進度分析',
  table: '終端組件清單與 QC 紀錄',
  report: '測試報告',
  roster: 'QC 排班',
  upload: '匯入檔案',
  qc_stats: 'QC 統計',
  logs: '更改紀錄',
  settings: '設定',
};

export const REPORT_COLUMN_LABELS: Record<ReportColumnKey, string> = {
  tuNo: 'TU 編號',
  supply: 'AVSU',
  tower: '大樓/座',
  floor: '樓層',
  facility: '設施',
  testType: '類型',
  testItems: '測試項目',
  verdict: '判定',
  remark: '備註',
  inspector: '檢驗人員',
  time: '時間',
};

export const DEFAULT_REPORT_COLUMNS: ReportColumnConfig[] = [
  { key: 'tuNo', visible: true },
  { key: 'supply', visible: true },
  { key: 'floor', visible: true },
  { key: 'facility', visible: true },
  { key: 'testType', visible: true },
  { key: 'testItems', visible: true },
  { key: 'verdict', visible: true },
  { key: 'remark', visible: true },
  { key: 'inspector', visible: true },
  { key: 'time', visible: true },
  { key: 'tower', visible: false },
];

export const EMPTY_MULTI_FILTERS: MultiFilterValues = {
  gas: [],
  status: [],
  schedule: [],
  fullTest: [],
  inspector: [],
  supply: [],
  tower: [],
  floor: [],
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultTab: 'dashboard',
  tabOrder: [...DEFAULT_TAB_ORDER],
  dashboardGroupBy: 'supply',
  dashboardSort: 'total',
  dashboardSortDir: 'desc',
  tableGroupBy: 'supply',
  tableSortBy: 'tuNo',
  tableSortDir: 'asc',
  defaultCollapsed: false,
  dashboardDefaultFilters: { ...EMPTY_MULTI_FILTERS },
  tableDefaultFilters: { ...EMPTY_MULTI_FILTERS },
};

export const INITIAL_NEW_TU_FORM: NewTuFormState = {
  tower: '',
  floor: '',
  supply: '',
  gasType: 'OXY',
  soaItem: '',
  facility: '',
  tuNo: '',
  status: 'Pending',
  targetDate: '',
  isFullTest: false,
  isCylinderTest: false,
  remark: '',
};
