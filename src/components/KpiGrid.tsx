import { AlertTriangle, CalendarCheck2, CheckCircle2, Clock } from 'lucide-react';
import type { QcStats } from '../types/qc';

interface KpiGridProps {
  stats: QcStats;
}

export function KpiGrid({ stats }: KpiGridProps) {
  return (
    <div className="space-y-4">
      {/* Row 1: QC Inspection Progress */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {/* Total TUs */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">總 TU 測試點位</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-800">{stats.total}</span>
            <span className="text-xs text-slate-400">個點</span>
          </div>
        </div>

        {/* Completed */}
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs flex flex-col justify-between bg-emerald-50/20">
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-xs font-semibold">合格完成</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-emerald-700">{stats.completed}</span>
            <span className="text-xs font-semibold text-emerald-600">
              {stats.total ? Math.round((stats.completed / stats.total) * 100) : 0}%
            </span>
          </div>
        </div>

        {/* Defects */}
        <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-xs flex flex-col justify-between bg-rose-50/20">
          <div className="flex items-center justify-between text-rose-700">
            <span className="text-xs font-semibold">缺失待跟進</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-rose-700">{stats.defect}</span>
            <span className="text-xs text-rose-600">缺失</span>
          </div>
        </div>

        {/* Pending */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs font-medium text-slate-500">未測試點位</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-600">{stats.pending}</span>
            <span className="text-xs text-slate-400">剩餘</span>
          </div>
        </div>

        {/* Overall Gauge */}
        <div className="bg-gradient-to-br from-sky-600 to-indigo-700 text-white p-4 rounded-xl shadow-md flex flex-col justify-between">
          <span className="text-xs font-medium text-sky-100">整體合格進度</span>
          <div className="mt-2">
            <div className="flex justify-between items-baseline">
              <span className="text-2xl font-extrabold">{stats.rate}%</span>
              <span className="text-[10px] text-sky-200">
                {stats.completed}/{stats.total}
              </span>
            </div>
            <div className="w-full bg-sky-900/50 rounded-full h-2 mt-2 overflow-hidden">
              <div
                className="bg-white h-2 rounded-full transition-all duration-500"
                style={{ width: `${stats.rate}%` }}
              ></div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Schedule Performance (On-Time % & Delay Metrics) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* On-Time Completion Rate */}
        <div className="bg-white p-4 rounded-xl border border-teal-200 bg-teal-50/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-teal-700">
            <span className="text-xs font-semibold">準時完成百分比</span>
            <CalendarCheck2 className="w-4 h-4" />
          </div>
          <div className="mt-2">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold text-teal-800">
                {stats.onTimeRate !== null ? `${stats.onTimeRate}%` : '—'}
              </span>
              <span className="text-[11px] text-teal-700">
                準時 {stats.onTime} / 已評估 {stats.evaluatedCount}
                {stats.upcoming > 0 && `（未到期 ${stats.upcoming}）`}
              </span>
            </div>
            <div className="w-full bg-teal-100 rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-teal-600 h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${stats.onTimeRate ?? 0}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Delayed Points Count & Rate */}
        <div className="bg-white p-4 rounded-xl border border-rose-200 bg-rose-50/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-rose-700">
            <span className="text-xs font-semibold">延誤測試點</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="mt-2">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline space-x-2">
                <span className="text-2xl font-bold text-rose-700">
                  {stats.delayedRate !== null ? `${stats.delayedRate}%` : '—'}
                </span>
                <span className="text-xs font-semibold text-rose-600">
                  ({stats.delayed} 點)
                </span>
              </div>
              <span className="text-[11px] text-rose-600">
                延誤完成 {stats.delayedCompleted} · 逾期未完 {stats.overdueUnfinished}
              </span>
            </div>
            <div className="w-full bg-rose-100 rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-rose-500 h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${stats.delayedRate ?? 0}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Delay Duration Stats */}
        <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/20 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-amber-800">
            <span className="text-xs font-semibold">延誤時長統計</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <div className="flex items-baseline space-x-1">
              <span className="text-xs text-amber-700">平均</span>
              <span className="text-2xl font-bold text-amber-800">
                {stats.delayed > 0 ? stats.avgDelayDays : 0}
              </span>
              <span className="text-xs text-amber-700">天</span>
            </div>
            <span className="text-[11px] font-semibold text-amber-700">
              最長延誤：{stats.maxDelayDays} 天
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
