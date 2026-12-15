import { Fragment, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  TrendingUp,
  Users,
} from 'lucide-react';
import { getGasConfig } from '../../config/constants';
import type { QcTestCriteriaByGas, TuItem } from '../../types/qc';
import { computeQcPerformanceStats } from '../../utils/analytics';

interface QcStatsTabProps {
  data: TuItem[];
  qcInspectors: string[];
  qcCriteria: QcTestCriteriaByGas;
  onExportStatsCsv: (rows: ReturnType<typeof computeQcPerformanceStats>['rows']) => void;
}

const formatLocalDate = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function QcStatsTab({ data, qcInspectors, qcCriteria, onExportStatsCsv }: QcStatsTabProps) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [expandedInspectors, setExpandedInspectors] = useState<Record<string, boolean>>({});

  const summary = useMemo(
    () => computeQcPerformanceStats(data, qcInspectors, { startDate, endDate }, qcCriteria),
    [data, qcInspectors, startDate, endDate, qcCriteria],
  );

  const applyPresetRange = (preset: 'all' | 'month' | '7d') => {
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    const today = new Date();
    const end = formatLocalDate(today);
    if (preset === 'month') {
      const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(formatLocalDate(firstOfMonth));
      setEndDate(end);
    } else {
      const sevenDaysAgo = new Date(today);
      sevenDaysAgo.setDate(today.getDate() - 6);
      setStartDate(formatLocalDate(sevenDaysAgo));
      setEndDate(end);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">參與檢測人數</span>
            <Users className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-800">
              {summary.activeInspectorCount}
            </span>
            <span className="text-xs text-slate-400">共 {summary.rows.length} 人</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-xs font-semibold">已檢測 TU 總數</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-emerald-700">{summary.totalInspectedTu}</span>
            <span className="text-xs text-emerald-600">合格 + 缺失</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-indigo-200 bg-indigo-50/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-indigo-700">
            <span className="text-xs font-semibold">累計工作日數</span>
            <CalendarDays className="w-4 h-4" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-indigo-700">{summary.totalWorkDays}</span>
            <span className="text-xs text-indigo-600">人日</span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-sky-600 to-indigo-700 text-white p-4 rounded-xl shadow-md flex flex-col justify-between">
          <div className="flex items-center justify-between text-sky-100">
            <span className="text-xs font-medium">平均日檢測量</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-extrabold">{summary.avgTuPerWorkDay}</span>
            <span className="text-xs text-sky-200">TU / 人日</span>
          </div>
        </div>
      </div>

      {/* Controls & Date Filter */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="font-bold text-slate-800 text-base flex items-center space-x-2">
            <BarChart3 className="w-5 h-5 text-sky-600" />
            <span>QC 檢測數量與工作日數統計</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => applyPresetRange('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  !startDate && !endDate
                    ? 'bg-white text-sky-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                全部
              </button>
              <button
                type="button"
                onClick={() => applyPresetRange('7d')}
                className="px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900 transition"
              >
                近 7 天
              </button>
              <button
                type="button"
                onClick={() => applyPresetRange('month')}
                className="px-2.5 py-1 rounded-md font-medium text-slate-600 hover:text-slate-900 transition"
              >
                本月
              </button>
            </div>

            <div className="flex items-center space-x-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
              />
              <span className="text-slate-400">~</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <button
              type="button"
              onClick={() => onExportStatsCsv(summary.rows)}
              disabled={summary.rows.length === 0}
              className="flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white px-3 py-1.5 rounded-lg font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>匯出統計 CSV</span>
            </button>
          </div>
        </div>

        {/* Gas Type Totals Strip */}
        {summary.activeGasTypes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500 font-semibold">氣體總計：</span>
            {summary.activeGasTypes.map((gasKey) => {
              const cfg = getGasConfig(gasKey);
              return (
                <span
                  key={gasKey}
                  className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border font-semibold ${cfg.badge}`}
                >
                  <span>{cfg.name}</span>
                  <span className="font-mono font-bold">{summary.gasTotals[gasKey] || 0}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Per-Inspector Table */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        {summary.rows.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">尚無 QC 檢測統計資料</div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="p-3 w-8"></th>
                  <th className="p-3 whitespace-nowrap">QC 檢驗人員</th>
                  <th className="p-3 text-right whitespace-nowrap">檢測 TU 總數</th>
                  <th className="p-3 text-right whitespace-nowrap">已合格完成</th>
                  <th className="p-3 text-right whitespace-nowrap">有缺失</th>
                  {summary.activeGasTypes.map((gasKey) => {
                    const cfg = getGasConfig(gasKey);
                    return (
                      <th key={gasKey} className="px-2 py-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-bold ${cfg.badge}`}
                        >
                          {cfg.name}
                        </span>
                      </th>
                    );
                  })}
                  <th className="p-3 text-right whitespace-nowrap">工作日數</th>
                  <th className="p-3 text-right whitespace-nowrap">日均檢測量</th>
                  <th className="p-3 whitespace-nowrap">最近檢測時間</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.rows.map((row) => {
                  const isExpanded = Boolean(expandedInspectors[row.inspector]);
                  const canExpand = row.dailyBreakdown.length > 0;
                  return (
                    <Fragment key={row.inspector}>
                      <tr
                        onClick={() => {
                          if (!canExpand) return;
                          setExpandedInspectors((prev) => ({
                            ...prev,
                            [row.inspector]: !prev[row.inspector],
                          }));
                        }}
                        className={`transition ${
                          canExpand ? 'cursor-pointer hover:bg-slate-50' : ''
                        }`}
                      >
                        <td className="p-3 text-center text-slate-400">
                          {canExpand ? (
                            isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )
                          ) : null}
                        </td>
                        <td className="p-3 font-bold text-slate-800 whitespace-nowrap">
                          {row.inspector}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-slate-900">
                          {row.inspectedTotal}
                        </td>
                        <td className="p-3 text-right font-mono font-semibold text-emerald-700">
                          {row.completed}
                        </td>
                        <td className="p-3 text-right font-mono font-semibold text-rose-700">
                          {row.defect}
                        </td>
                        {summary.activeGasTypes.map((gasKey) => {
                          const count = row.gasCounts[gasKey] || 0;
                          return (
                            <td
                              key={gasKey}
                              className={`px-2 py-3 text-right font-mono ${
                                count > 0 ? 'font-semibold text-slate-800' : 'text-slate-300'
                              }`}
                            >
                              {count > 0 ? count : '—'}
                            </td>
                          );
                        })}
                        <td className="p-3 text-right font-mono font-bold text-indigo-700 whitespace-nowrap">
                          {row.workDays} 日
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700 whitespace-nowrap">
                          {row.avgPerDay} 點/日
                        </td>
                        <td className="p-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {row.lastInspectedAt
                            ? new Date(row.lastInspectedAt).toLocaleString('zh-HK', {
                                year: 'numeric',
                                month: '2-digit',
                                day: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                              })
                            : '—'}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={8 + summary.activeGasTypes.length} className="px-6 py-3">
                            <div className="text-[11px] font-bold text-slate-600 mb-2">
                              每日檢測明細（共 {row.workDays} 個工作日）
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {row.dailyBreakdown.map((day) => {
                                const dayGases = summary.activeGasTypes.filter(
                                  (g) => (day.gasCounts[g] || 0) > 0,
                                );
                                return (
                                  <div
                                    key={day.date}
                                    className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-x-2 gap-y-1"
                                  >
                                    <span className="font-mono font-semibold text-slate-700">
                                      {day.date}
                                    </span>
                                    <span className="text-slate-300">|</span>
                                    <span className="font-bold text-slate-900">{day.total} 點</span>
                                    <span className="text-emerald-700">合格 {day.completed}</span>
                                    {day.defect > 0 && (
                                      <span className="text-rose-700">缺失 {day.defect}</span>
                                    )}
                                    {dayGases.length > 0 && (
                                      <>
                                        <span className="text-slate-300">|</span>
                                        <div className="flex flex-wrap items-center gap-1">
                                          {dayGases.map((gasKey) => {
                                            const cfg = getGasConfig(gasKey);
                                            return (
                                              <span
                                                key={gasKey}
                                                className={`px-1.5 py-0.25 rounded border text-[10px] font-semibold ${cfg.badge}`}
                                              >
                                                {cfg.name} {day.gasCounts[gasKey]}
                                              </span>
                                            );
                                          })}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
