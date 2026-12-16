import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Database,
  LayoutGrid,
  SearchX,
} from 'lucide-react';
import {
  DASHBOARD_SORT_LABEL_MAP,
  TABLE_GROUP_LABEL_MAP,
  getDashboardSortDirectionLabel,
  getGasConfig,
} from '../../config/constants';
import type {
  DashboardSortBy,
  GroupAnalysisItem,
  GroupDimension,
  GroupingAnalysisResult,
  QcStats,
  SortDirection,
  ViewDisplayConfig,
} from '../../types/qc';
import {
  getVisibleDashboardGroupOptions,
  getVisibleDashboardSortOptions,
} from '../../utils/viewDisplay';
import { KpiGrid } from '../KpiGrid';
import { MultiFilterBar, type MultiFilterBarProps } from '../MultiFilterBar';

interface DashboardTabProps {
  stats: QcStats;
  dashboardGroupBy: GroupDimension;
  onGroupByChange: (dim: GroupDimension) => void;
  dashboardSort: DashboardSortBy;
  onSortChange: (sort: DashboardSortBy) => void;
  dashboardSortDir: SortDirection;
  onSortDirChange: (dir: SortDirection) => void;
  groupingAnalysis: GroupingAnalysisResult;
  onInspectGroup: (group: GroupAnalysisItem) => void;
  hasAnyData: boolean;
  viewDisplayConfig: ViewDisplayConfig;
  filterBarProps: MultiFilterBarProps;
}

export function DashboardTab({
  stats,
  dashboardGroupBy,
  onGroupByChange,
  dashboardSort,
  onSortChange,
  dashboardSortDir,
  onSortDirChange,
  groupingAnalysis,
  onInspectGroup,
  hasAnyData,
  viewDisplayConfig,
  filterBarProps,
}: DashboardTabProps) {
  const visibleGroupOptions = getVisibleDashboardGroupOptions(viewDisplayConfig);
  const visibleSortOptions = getVisibleDashboardSortOptions(viewDisplayConfig);
  const showControls = visibleGroupOptions.length > 0 || visibleSortOptions.length > 0;
  return (
    <div className="space-y-6">
      {/* Grouping Analysis Control Panel */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-bold text-slate-800 text-base flex items-center space-x-2">
              <LayoutGrid className="w-5 h-5 text-sky-600" />
              <span>進度統計分析</span>
            </h2>
          </div>

          {showControls && (
            <div className="flex flex-wrap items-center gap-3">
              {/* Grouping Dimension Switcher */}
              {visibleGroupOptions.length > 0 && (
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                    分組:
                  </span>
                  <select
                    value={dashboardGroupBy}
                    onChange={(e) => onGroupByChange(e.target.value as GroupDimension)}
                    className="bg-white border border-slate-300 rounded-lg text-xs px-2.5 py-1.5 focus:ring-2 focus:ring-sky-500 outline-none"
                  >
                    {visibleGroupOptions.map((dim) => (
                      <option key={dim} value={dim}>
                        {TABLE_GROUP_LABEL_MAP[dim]}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Sorting Switcher */}
              {visibleSortOptions.length > 0 && (
                <div className="flex items-center space-x-1.5">
                  <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                    排序:
                  </span>
                  <select
                    value={dashboardSort}
                    onChange={(e) => onSortChange(e.target.value as DashboardSortBy)}
                    className="bg-white border border-slate-300 rounded-lg text-xs px-2.5 py-1.5 focus:ring-2 focus:ring-sky-500 outline-none"
                  >
                    {visibleSortOptions.map((sortKey) => (
                      <option key={sortKey} value={sortKey}>
                        {DASHBOARD_SORT_LABEL_MAP[sortKey]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onSortDirChange(dashboardSortDir === 'desc' ? 'asc' : 'desc')}
                    title="切換排序方向"
                    className="inline-flex items-center space-x-1 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs px-2.5 py-1.5 font-medium text-slate-700 transition whitespace-nowrap"
                  >
                    {dashboardSortDir === 'desc' ? (
                      <ArrowDown className="w-3.5 h-3.5 text-sky-600" />
                    ) : (
                      <ArrowUp className="w-3.5 h-3.5 text-sky-600" />
                    )}
                    <span>{getDashboardSortDirectionLabel(dashboardSort, dashboardSortDir)}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Multi-Selection Filters Bar */}
        <MultiFilterBar {...filterBarProps} />

        {/* High Level Analytical Insights Bar */}
        {groupingAnalysis.totalGroups > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
            <div className="bg-sky-50/60 border border-sky-100 rounded-lg p-2.5 flex items-center justify-between">
              <span className="text-slate-600">
                分析群組總數:{' '}
                <strong className="text-sky-800">{groupingAnalysis.totalGroups} 個組</strong>
              </span>
              <span className="text-slate-500">
                平均合格率:{' '}
                <strong className="text-sky-800">{groupingAnalysis.avgPassRate}%</strong>
              </span>
            </div>

            <div className="bg-emerald-50/60 border border-emerald-100 rounded-lg p-2.5 flex items-center justify-between">
              <span className="text-slate-600">最佳進度群組:</span>
              <span className="font-semibold text-emerald-800 truncate max-w-[150px]">
                {groupingAnalysis.topGroup
                  ? `${groupingAnalysis.topGroup.name} (${groupingAnalysis.topGroup.passRate}%)`
                  : '無'}
              </span>
            </div>

            <div className="bg-rose-50/60 border border-rose-100 rounded-lg p-2.5 flex items-center justify-between">
              <span className="text-slate-600">缺失最多群組:</span>
              <span className="font-semibold text-rose-800 truncate max-w-[150px]">
                {groupingAnalysis.defectGroup && groupingAnalysis.defectGroup.defect > 0
                  ? `${groupingAnalysis.defectGroup.name} (${groupingAnalysis.defectGroup.defect} 缺失)`
                  : '目前無缺失'}
              </span>
            </div>

            <div className="bg-slate-100/80 border border-slate-200 rounded-lg p-2.5 flex items-center justify-between">
              <span className="text-slate-600">未開始最多群組:</span>
              <span className="font-semibold text-slate-800 truncate max-w-[150px]">
                {groupingAnalysis.pendingGroup && groupingAnalysis.pendingGroup.pending > 0
                  ? `${groupingAnalysis.pendingGroup.name} (${groupingAnalysis.pendingGroup.pendingRate}%)`
                  : '目前無未開始'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* KPI Summary Grid */}
      <KpiGrid stats={stats} />

      {/* Analysis Group Cards List */}
      {groupingAnalysis.groups.length === 0 ? (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
            {hasAnyData ? <SearchX className="w-6 h-6" /> : <Database className="w-6 h-6" />}
          </div>
          <h3 className="font-semibold text-slate-700">
            {hasAnyData ? '未找到符合篩選條件的點位' : '尚未有任何測試資料'}
          </h3>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groupingAnalysis.groups.map((group) => (
            <div
              key={group.name}
              className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 flex flex-col justify-between hover:border-sky-300 transition"
            >
              <div>
                {/* Group Header */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-bold text-slate-800 text-sm leading-snug">{group.name}</h3>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      {Array.from(group.gases).map((g) => {
                        const cfg = getGasConfig(g);
                        return (
                          <span
                            key={g}
                            className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${cfg.badge}`}
                          >
                            {g}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <span className="text-xs font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full border border-slate-200 shrink-0">
                    {group.total} 個點
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1 my-3">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500 font-medium">合格完成率</span>
                    <span className="font-bold text-emerald-700">{group.passRate}%</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden flex">
                    <div className="bg-emerald-500 h-2" style={{ width: `${group.passRate}%` }} />
                    <div
                      className="bg-rose-500 h-2"
                      style={{
                        width: `${group.total > 0 ? (group.defect / group.total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Status Counts Breakdown Grid */}
                <div className="grid grid-cols-3 gap-1.5 text-center my-3 text-[11px]">
                  <div className="bg-emerald-50 text-emerald-800 p-1.5 rounded-lg border border-emerald-100">
                    <div className="text-[10px] text-emerald-600">合格</div>
                    <div className="font-bold text-xs">{group.completed}</div>
                  </div>
                  <div className="bg-rose-50 text-rose-800 p-1.5 rounded-lg border border-rose-100">
                    <div className="text-[10px] text-rose-600">缺失</div>
                    <div className="font-bold text-xs">{group.defect}</div>
                  </div>
                  <div className="bg-slate-50 text-slate-700 p-1.5 rounded-lg border border-slate-200">
                    <div className="text-[10px] text-slate-500">未開始</div>
                    <div className="font-bold text-xs">{group.pending}</div>
                  </div>
                </div>

                {/* Schedule Performance Strip (when targetDate is configured in group) */}
                {group.scheduledTotal > 0 && (
                  <div className="my-2.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-[11px] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">準時完成率</span>
                      <span className="font-bold text-teal-700">
                        {group.onTimeRate !== null ? `${group.onTimeRate}%` : '—'}
                        <span className="font-normal text-slate-400 ml-1">
                          ({group.onTime}/{group.evaluatedCount})
                        </span>
                      </span>
                    </div>
                    {group.delayed > 0 ? (
                      <div className="flex items-center justify-between text-rose-700 font-semibold">
                        <span>
                          延誤 {group.delayedRate}% ({group.delayed} 點)
                        </span>
                        <span>
                          平均 {group.avgDelayDays} 天 / 最長 {group.maxDelayDays} 天
                        </span>
                      </div>
                    ) : (
                      <div className="text-emerald-700 font-medium">
                        {group.onTime > 0 ? '已評估點位全部準時' : `尚有 ${group.upcoming} 點未到期`}
                      </div>
                    )}
                  </div>
                )}

                {/* Defect Preview Section */}
                {group.defectsList.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-rose-100 bg-rose-50/40 p-2.5 rounded-lg">
                    <div className="text-[11px] font-bold text-rose-800 flex items-center space-x-1 mb-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>缺失跟進事項 ({group.defectsList.length}):</span>
                    </div>
                    <ul className="space-y-1">
                      {group.defectsList.slice(0, 2).map((def) => (
                        <li
                          key={def.id}
                          className="text-[10px] text-rose-700 flex justify-between truncate"
                        >
                          <span className="font-mono font-semibold">{def.tuNo}:</span>
                          <span className="truncate ml-1">{def.remark || '未備註缺失細節'}</span>
                        </li>
                      ))}
                      {group.defectsList.length > 2 && (
                        <li className="text-[10px] text-rose-500 italic text-right">
                          等共 {group.defectsList.length} 處缺失...
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </div>

              {/* Quick View Button */}
              <div className="mt-4 pt-3 border-t border-slate-100">
                <button
                  onClick={() => onInspectGroup(group)}
                  className="w-full py-1.5 bg-slate-50 hover:bg-sky-50 text-sky-700 hover:text-sky-800 rounded-lg text-xs font-semibold transition border border-slate-200 hover:border-sky-200 flex items-center justify-center space-x-1"
                >
                  <span>查看詳細點位清單</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
