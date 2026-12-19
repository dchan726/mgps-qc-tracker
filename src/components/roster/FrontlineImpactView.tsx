import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ShieldAlert, SlidersHorizontal, Users } from 'lucide-react';
import { getHkPublicHolidayName, isHkRedDay } from '../../utils/hkHolidays';
import {
  UNASSIGNED_SECTION_LABEL,
  formatDateWithWeekday,
  isWeekendDate,
  type FrontlineAlertLevel,
  type FrontlineImpactSummary,
  type FrontlinePoolStat,
  type ParsedDutyRow,
} from '../../utils/rosterScheduler';

interface FrontlineImpactViewProps {
  rows: ParsedDutyRow[];
  frontlineStaff: string[];
  onChangeFrontlineStaff: (next: string[]) => void;
  overallThreshold: number;
  onChangeOverallThreshold: (val: number) => void;
  sectionThresholds: Record<string, number>;
  onChangeSectionThreshold: (section: string, val: number) => void;
  summary: FrontlineImpactSummary;
  hasSchedule: boolean;
}

const getAlertBadgeClass = (level: FrontlineAlertLevel): string => {
  if (level === 'critical') {
    return 'bg-rose-100 text-rose-800 border-rose-300';
  }
  if (level === 'warn') {
    return 'bg-amber-100 text-amber-800 border-amber-300';
  }
  return 'bg-emerald-50 text-emerald-800 border-emerald-200';
};

const buildPoolTooltip = (stat: FrontlinePoolStat): string => {
  const parts: string[] = [];
  if (stat.gtDrawnNames.length > 0) {
    parts.push(`GT: ${stat.gtDrawnNames.join('、')}`);
  }
  if (stat.blankRemainingNames.length > 0) {
    parts.push(`剩餘空白: ${stat.blankRemainingNames.join('、')}`);
  } else {
    parts.push('剩餘空白: 0');
  }
  return parts.join(' | ');
};

export function FrontlineImpactView({
  rows,
  frontlineStaff,
  onChangeFrontlineStaff,
  overallThreshold,
  onChangeOverallThreshold,
  sectionThresholds,
  onChangeSectionThreshold,
  summary,
  hasSchedule,
}: FrontlineImpactViewProps) {
  const [showConfig, setShowConfig] = useState(false);
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  const frontlineSet = useMemo(() => new Set(frontlineStaff), [frontlineStaff]);

  const groupedAllRows = useMemo(() => {
    const hasAnySection = rows.some((r) => Boolean(r.section?.trim()));
    if (!hasAnySection) {
      return [{ section: '', staff: rows.map((r) => r.name) }];
    }
    const order: string[] = [];
    const map: Record<string, string[]> = {};
    rows.forEach((row) => {
      const sec = row.section?.trim() || UNASSIGNED_SECTION_LABEL;
      if (!map[sec]) {
        map[sec] = [];
        order.push(sec);
      }
      map[sec].push(row.name);
    });
    return order.map((section) => ({ section, staff: map[section] }));
  }, [rows]);

  const toggleSingleStaff = (name: string) => {
    if (frontlineSet.has(name)) {
      onChangeFrontlineStaff(frontlineStaff.filter((n) => n !== name));
    } else {
      onChangeFrontlineStaff([...frontlineStaff, name]);
    }
  };

  const toggleSectionStaff = (staffList: string[]) => {
    const allSelected = staffList.every((n) => frontlineSet.has(n));
    if (allSelected) {
      const removeSet = new Set(staffList);
      onChangeFrontlineStaff(frontlineStaff.filter((n) => !removeSet.has(n)));
    } else {
      const next = new Set(frontlineStaff);
      staffList.forEach((n) => next.add(n));
      onChangeFrontlineStaff(Array.from(next));
    }
  };

  const displayedDays = useMemo(
    () => (onlyAlerts ? summary.days.filter((d) => d.hasAlert) : summary.days),
    [onlyAlerts, summary.days],
  );

  if (rows.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
        請先提取或載入更表資料
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* KPI Summary & Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700">
            <Users className="w-3.5 h-3.5 text-sky-600" />
            <span>前線 {summary.totalFrontlineStaff}/{rows.length} 人</span>
          </div>

          <div className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-700">
            <span>最低剩餘</span>
            <span className="font-mono font-bold text-slate-900">
              {summary.minOverallAfterGt ? `${summary.minOverallAfterGt.value} 人` : '—'}
            </span>
            {summary.minOverallAfterGt && (
              <span className="text-[11px] font-mono text-slate-500">
                ({summary.minOverallAfterGt.date.slice(5)})
              </span>
            )}
          </div>

          {hasSchedule && (
            <div className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800">
              <span>GT 影響</span>
              <span className="font-mono font-bold">{summary.impactedDayCount} 天</span>
            </div>
          )}

          <div
            className={`inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg border font-semibold ${
              summary.alertDayCount > 0
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>警戒 {summary.alertDayCount} 天</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {summary.alertDayCount > 0 && (
            <label className="inline-flex items-center space-x-1.5 cursor-pointer select-none px-2.5 py-1.5 rounded-lg bg-rose-50/70 border border-rose-200 text-rose-700 font-semibold">
              <input
                type="checkbox"
                checked={onlyAlerts}
                onChange={(e) => setOnlyAlerts(e.target.checked)}
                className="rounded text-rose-600 focus:ring-rose-500"
              />
              <span>僅看警戒日</span>
            </label>
          )}

          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg font-semibold transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>前線名單與警戒線</span>
            {showConfig ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Frontline Roster & Threshold Settings */}
      {showConfig && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center space-x-1.5 font-semibold text-slate-700">
                <span>整體警戒下限</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={overallThreshold}
                  onChange={(e) =>
                    onChangeOverallThreshold(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-lg font-mono text-center outline-none focus:ring-2 focus:ring-sky-500"
                />
                <span className="text-slate-500">人</span>
              </label>
            </div>

            <div className="flex items-center space-x-2 text-[11px]">
              <button
                type="button"
                onClick={() => onChangeFrontlineStaff(rows.map((r) => r.name))}
                className="text-sky-600 hover:underline font-semibold"
              >
                全選
              </button>
              <button
                type="button"
                onClick={() => onChangeFrontlineStaff([])}
                className="text-slate-500 hover:underline font-semibold"
              >
                清除
              </button>
            </div>
          </div>

          <div className="space-y-2.5 max-h-64 overflow-y-auto custom-scrollbar pr-1">
            {groupedAllRows.map(({ section, staff }) => {
              const selectedCount = staff.filter((n) => frontlineSet.has(n)).length;
              const allSelected = selectedCount === staff.length && staff.length > 0;
              const secThreshold =
                section && section in sectionThresholds ? sectionThresholds[section] : 1;

              return (
                <div
                  key={section || '__ALL__'}
                  className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleSectionStaff(staff)}
                      className="inline-flex items-center space-x-2 font-bold text-slate-700 hover:text-sky-700 transition"
                    >
                      <input
                        type="checkbox"
                        checked={allSelected}
                        readOnly
                        className="rounded text-sky-600 pointer-events-none"
                      />
                      <span>{section || '全體人員'}</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        ({selectedCount}/{staff.length})
                      </span>
                    </button>

                    {section && (
                      <label className="inline-flex items-center space-x-1.5 text-[11px] font-semibold text-slate-600">
                        <span>警戒下限</span>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={secThreshold}
                          onChange={(e) =>
                            onChangeSectionThreshold(
                              section,
                              Math.max(0, Number(e.target.value) || 0),
                            )
                          }
                          className="w-14 px-1.5 py-0.5 bg-slate-50 border border-slate-300 rounded font-mono text-center outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </label>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {staff.map((name) => {
                      const active = frontlineSet.has(name);
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => toggleSingleStaff(name)}
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold transition ${
                            active
                              ? 'bg-sky-600 text-white border-sky-700'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Daily Frontline Impact Table */}
      {summary.totalFrontlineStaff === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          尚未勾選前線統計人員
        </div>
      ) : displayedDays.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          目前無警戒日期
        </div>
      ) : (
        <div className="overflow-x-auto custom-scrollbar border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-3 py-2.5 whitespace-nowrap">日期</th>
                {hasSchedule && (
                  <th className="px-2.5 py-2.5 whitespace-nowrap text-center">GT</th>
                )}
                <th className="px-3 py-2.5 whitespace-nowrap text-center">
                  整體前線 ({summary.totalFrontlineStaff})
                </th>
                {summary.sections.map((sec) => (
                  <th key={sec} className="px-3 py-2.5 whitespace-nowrap text-center">
                    {sec} ({summary.sectionStaffCounts[sec] || 0})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedDays.map((day) => {
                const holidayName = getHkPublicHolidayName(day.date);
                const redDay = isHkRedDay(day.date);
                const weekend = isWeekendDate(day.date);

                const renderStatCell = (stat: FrontlinePoolStat) => {
                  if (day.isSkipped) {
                    return (
                      <span
                        className="font-mono text-slate-400"
                        title={buildPoolTooltip(stat)}
                      >
                        {stat.blankBeforeGt}
                      </span>
                    );
                  }

                  return (
                    <div
                      className="inline-flex items-center justify-center gap-1"
                      title={buildPoolTooltip(stat)}
                    >
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono font-bold ${getAlertBadgeClass(stat.alertLevel)}`}
                      >
                        {stat.gtDrawn > 0 ? (
                          <>
                            <span className="opacity-70 font-normal">{stat.blankBeforeGt}→</span>
                            <span>{stat.blankAfterGt}</span>
                          </>
                        ) : (
                          <span>{stat.blankAfterGt}</span>
                        )}
                      </span>
                      {stat.gtDrawn > 0 && (
                        <span className="text-[10px] font-mono font-semibold text-emerald-700">
                          -{stat.gtDrawn}
                        </span>
                      )}
                    </div>
                  );
                };

                return (
                  <tr
                    key={day.date}
                    className={
                      day.isSkipped
                        ? 'bg-slate-50/70 text-slate-400'
                        : day.hasAlert
                          ? 'bg-rose-50/40'
                          : redDay
                            ? 'bg-rose-50/20'
                            : weekend
                              ? 'bg-amber-50/25'
                              : 'hover:bg-slate-50'
                    }
                  >
                    <td className="px-3 py-2 font-mono font-semibold whitespace-nowrap">
                      <div className="flex items-center space-x-1.5">
                        {day.hasAlert && (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        )}
                        <span
                          className={
                            redDay
                              ? 'text-rose-600'
                              : weekend
                                ? 'text-amber-700'
                                : 'text-slate-800'
                          }
                        >
                          {formatDateWithWeekday(day.date)}
                        </span>
                        {holidayName && (
                          <span className="font-sans text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 font-semibold">
                            {holidayName}
                          </span>
                        )}
                      </div>
                    </td>

                    {hasSchedule && (
                      <td className="px-2.5 py-2 text-center font-mono whitespace-nowrap">
                        {day.isSkipped ? (
                          <span className="text-slate-400">—</span>
                        ) : day.totalGtAssigned > 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold">
                            {day.totalGtAssigned}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                    )}

                    <td className="px-3 py-2 text-center whitespace-nowrap">
                      {renderStatCell(day.overall)}
                    </td>

                    {summary.sections.map((sec) => {
                      const stat = day.bySection[sec];
                      return (
                        <td key={sec} className="px-3 py-2 text-center whitespace-nowrap">
                          {stat ? renderStatCell(stat) : <span className="text-slate-300">—</span>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>

            {/* Footer: Min Remaining Row */}
            <tfoot>
              <tr className="bg-slate-100/80 border-t border-slate-200 font-semibold text-slate-700">
                <td className="px-3 py-2 whitespace-nowrap">最低剩餘</td>
                {hasSchedule && <td className="px-2.5 py-2 text-center">—</td>}
                <td className="px-3 py-2 text-center font-mono whitespace-nowrap">
                  {summary.minOverallAfterGt ? (
                    <span>
                      {summary.minOverallAfterGt.value} 人{' '}
                      <span className="text-[10px] text-slate-500">
                        ({summary.minOverallAfterGt.date.slice(5)})
                      </span>
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                {summary.sections.map((sec) => {
                  const minRec = summary.sectionMinAfterGt[sec];
                  return (
                    <td key={sec} className="px-3 py-2 text-center font-mono whitespace-nowrap">
                      {minRec ? (
                        <span>
                          {minRec.value} 人{' '}
                          <span className="text-[10px] text-slate-500">
                            ({minRec.date.slice(5)})
                          </span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
