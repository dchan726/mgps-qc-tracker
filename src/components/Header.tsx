import {
  Activity,
  ArchiveRestore,
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileUp,
  ListChecks,
  LogOut,
  PieChart,
  Settings,
} from 'lucide-react';
import type { ActiveTab, RolePermissions, UserRole } from '../types/qc';

interface HeaderProps {
  activeTab: ActiveTab;
  tabOrder: ActiveTab[];
  onTabChange: (tab: ActiveTab) => void;
  role: UserRole;
  permissions: RolePermissions;
  activeInspector: string;
  isSyncing: boolean;
  isCloudConnected: boolean;
  filteredCount: number;
  backupsCount: number;
  onOpenBackupModal: () => void;
  onExportCsv: () => void;
  onSwitchInspector: () => void;
  onLogout: () => void;
}

export function Header({
  activeTab,
  tabOrder,
  onTabChange,
  role,
  permissions,
  activeInspector,
  isSyncing,
  isCloudConnected,
  filteredCount,
  backupsCount,
  onOpenBackupModal,
  onExportCsv,
  onSwitchInspector,
  onLogout,
}: HeaderProps) {
  return (
    <header className="bg-slate-900 text-white shadow-lg sticky top-0 z-30 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap md:flex-nowrap items-center justify-between py-2.5 md:py-0 md:h-16 gap-y-2 gap-x-2">
          {/* Title & Brand */}
          <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
            <div className="bg-gradient-to-tr from-sky-500 to-indigo-600 p-1.5 sm:p-2 rounded-xl text-white font-bold shadow-md shrink-0">
              <Activity className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h1 className="font-bold text-sm sm:text-lg leading-snug tracking-wide whitespace-nowrap">
                  MGPS 醫療氣體檢測系統
                </h1>
                {isSyncing ? (
                  <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] px-2 py-0.5 rounded-full flex items-center space-x-1 shrink-0">
                    <span className="w-1.5 h-1.5 bg-amber-400 rounded-full animate-ping"></span>
                    <span>同步中...</span>
                  </span>
                ) : isCloudConnected ? (
                  <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] px-2 py-0.5 rounded-full flex items-center space-x-1 shrink-0">
                    <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
                    <span>雲端實時同步</span>
                  </span>
                ) : (
                  <span className="bg-slate-700 text-slate-300 border border-slate-600 text-[10px] px-2 py-0.5 rounded-full shrink-0">
                    本機數據模式
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Toolbar Buttons & Role Indicator */}
          <div className="flex items-center justify-end space-x-2 shrink-0 w-full md:w-auto">
            {/* Active Role / Inspector Badge */}
            {role === 'admin' && (
              <span className="hidden md:inline-flex items-center bg-sky-500/20 text-sky-300 border border-sky-500/30 px-2.5 py-1 rounded-lg text-xs font-semibold">
                管理員
              </span>
            )}
            {role === 'guest' && (
              <span className="hidden md:inline-flex items-center bg-slate-800 text-slate-300 border border-slate-700 px-2.5 py-1 rounded-lg text-xs font-semibold">
                訪客 (唯讀)
              </span>
            )}
            {role === 'qc' && (
              <button
                type="button"
                onClick={onSwitchInspector}
                className="flex items-center space-x-1.5 bg-sky-900/70 hover:bg-sky-800 text-sky-100 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-sky-700/70 transition"
                title="切換檢驗人員"
              >
                <span className="max-w-[100px] truncate">QC：{activeInspector || '未選擇'}</span>
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0 text-sky-300" />
              </button>
            )}

            {permissions.canManageData && (
              <button
                onClick={onOpenBackupModal}
                className="flex items-center space-x-1.5 bg-indigo-900/70 hover:bg-indigo-800 text-indigo-100 px-3 py-1.5 rounded-lg text-xs font-medium border border-indigo-700/70 transition"
                title="管理自動快照、下載或還原 JSON 備份"
              >
                <ArchiveRestore className="w-4 h-4" />
                <span className="hidden sm:inline md:hidden lg:inline">備份與還原</span>
                {backupsCount > 0 && (
                  <span className="bg-indigo-500/40 text-indigo-100 px-1.5 py-0.5 rounded-full text-[10px] font-bold">
                    {backupsCount}
                  </span>
                )}
              </button>
            )}

            {permissions.canExportCsv && (
              <button
                onClick={onExportCsv}
                className="flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700 transition"
                title="匯出完整 QC 報告成 CSV"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline md:hidden lg:inline">匯出 Excel/CSV</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="flex items-center space-x-1.5 bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-700 hover:border-rose-700/60 transition"
              title="登出或切換身分"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline md:hidden lg:inline">登出</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex space-x-2 border-t border-slate-800 pt-2 pb-0 overflow-x-auto custom-scrollbar">
          {tabOrder
            .filter((tab) => permissions.allowedTabs.includes(tab))
            .map((tab) => {
              const isActive = activeTab === tab;
              const tabClass = `flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
                isActive
                  ? 'border-sky-400 text-sky-400 bg-slate-800/60 rounded-t-lg'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`;

              if (tab === 'dashboard') {
                return (
                  <button key={tab} onClick={() => onTabChange('dashboard')} className={tabClass}>
                    <PieChart className="w-4 h-4" />
                    <span>進度分析</span>
                  </button>
                );
              }
              if (tab === 'table') {
                return (
                  <button key={tab} onClick={() => onTabChange('table')} className={tabClass}>
                    <ListChecks className="w-4 h-4" />
                    <span>終端組件清單與 QC 紀錄</span>
                    <span className="bg-sky-950 text-sky-300 px-2 py-0.5 rounded-full text-[10px] font-semibold border border-sky-800">
                      {filteredCount}
                    </span>
                  </button>
                );
              }
              if (tab === 'report') {
                return (
                  <button key={tab} onClick={() => onTabChange('report')} className={tabClass}>
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>測試報告</span>
                  </button>
                );
              }
              if (tab === 'roster') {
                return (
                  <button key={tab} onClick={() => onTabChange('roster')} className={tabClass}>
                    <CalendarDays className="w-4 h-4" />
                    <span>QC 排班</span>
                  </button>
                );
              }
              if (tab === 'upload') {
                return (
                  <button key={tab} onClick={() => onTabChange('upload')} className={tabClass}>
                    <FileUp className="w-4 h-4" />
                    <span>匯入檔案</span>
                  </button>
                );
              }
              if (tab === 'qc_stats') {
                return (
                  <button key={tab} onClick={() => onTabChange('qc_stats')} className={tabClass}>
                    <BarChart3 className="w-4 h-4" />
                    <span>QC 統計</span>
                  </button>
                );
              }
              if (tab === 'logs') {
                return (
                  <button key={tab} onClick={() => onTabChange('logs')} className={tabClass}>
                    <ClipboardList className="w-4 h-4" />
                    <span>更改紀錄</span>
                  </button>
                );
              }
              return (
                <button key={tab} onClick={() => onTabChange('settings')} className={tabClass}>
                  <Settings className="w-4 h-4" />
                  <span>設定</span>
                </button>
              );
            })}
        </div>
      </div>
    </header>
  );
}
