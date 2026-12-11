import {
  Activity,
  ArchiveRestore,
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  ClipboardList,
  Download,
  FileUp,
  ListChecks,
  LogOut,
  PieChart,
  Settings,
} from 'lucide-react';
import type { ActiveTab, RolePermissions, UserRole } from '../types/qc';

interface HeaderProps {
  activeTab: ActiveTab;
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
    <header className="bg-slate-900 text-white shadow-lg sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Title & Brand */}
          <div className="flex items-center space-x-3 min-w-0">
            <div className="bg-gradient-to-tr from-sky-500 to-indigo-600 p-2 rounded-xl text-white font-bold shadow-md shrink-0">
              <Activity className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <h1 className="font-bold text-base sm:text-lg leading-snug tracking-wide truncate">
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
          <div className="flex items-center space-x-2 shrink-0">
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
                <span className="hidden sm:inline">備份與還原</span>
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
                <span className="hidden sm:inline">匯出 Excel/CSV</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="flex items-center space-x-1.5 bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-700 hover:border-rose-700/60 transition"
              title="登出或切換身分"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">登出</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex space-x-2 border-t border-slate-800 pt-2 pb-0 overflow-x-auto custom-scrollbar">
          <button
            onClick={() => onTabChange('dashboard')}
            className={`flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === 'dashboard'
                ? 'border-sky-400 text-sky-400 bg-slate-800/60 rounded-t-lg'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <PieChart className="w-4 h-4" />
            <span>進度分析</span>
          </button>

          <button
            onClick={() => onTabChange('table')}
            className={`flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === 'table'
                ? 'border-sky-400 text-sky-400 bg-slate-800/60 rounded-t-lg'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <ListChecks className="w-4 h-4" />
            <span>終端組件清單與 QC 紀錄</span>
            <span className="bg-sky-950 text-sky-300 px-2 py-0.5 rounded-full text-[10px] font-semibold border border-sky-800">
              {filteredCount}
            </span>
          </button>

          {permissions.allowedTabs.includes('roster') && (
            <button
              onClick={() => onTabChange('roster')}
              className={`flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
                activeTab === 'roster'
                  ? 'border-sky-400 text-sky-400 bg-slate-800/60 rounded-t-lg'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
              <span>QC 排班</span>
            </button>
          )}

          {permissions.allowedTabs.includes('upload') && (
            <button
              onClick={() => onTabChange('upload')}
              className={`flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
                activeTab === 'upload'
                  ? 'border-sky-400 text-sky-400 bg-slate-800/60 rounded-t-lg'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileUp className="w-4 h-4" />
              <span>匯入檔案</span>
            </button>
          )}

          {permissions.allowedTabs.includes('qc_stats') && (
            <button
              onClick={() => onTabChange('qc_stats')}
              className={`flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
                activeTab === 'qc_stats'
                  ? 'border-sky-400 text-sky-400 bg-slate-800/60 rounded-t-lg'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>QC 統計</span>
            </button>
          )}

          {permissions.allowedTabs.includes('logs') && (
            <button
              onClick={() => onTabChange('logs')}
              className={`flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
                activeTab === 'logs'
                  ? 'border-sky-400 text-sky-400 bg-slate-800/60 rounded-t-lg'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>更改紀錄</span>
            </button>
          )}

          {permissions.allowedTabs.includes('settings') && (
            <button
              onClick={() => onTabChange('settings')}
              className={`flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition whitespace-nowrap ${
                activeTab === 'settings'
                  ? 'border-sky-400 text-sky-400 bg-slate-800/60 rounded-t-lg'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>設定</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
