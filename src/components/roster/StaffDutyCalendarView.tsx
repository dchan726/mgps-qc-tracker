import { useMemo } from 'react';
import { Lock } from 'lucide-react';
import type { SavedQcScheduleDay } from '../../types/qc';
import { getHkPublicHolidayName, isHkRedDay } from '../../utils/hkHolidays';
import {
  collectStaffCalendarMonthKeys,
  isWeekendDate,
  toggleStaffAssignmentInDay,
} from '../../utils/rosterScheduler';

interface StaffDutyCalendarViewProps {
  days: SavedQcScheduleDay[];
  staffNames: string[];
  selectedStaff: string;
  onSelectStaff: (name: string) => void;
  dutyCellsByStaff: Record<string, Record<string, string>>;
  availabilityMatrix: Record<string, Record<string, boolean>>;
  onUpdateDay: (date: string, updater: (day: SavedQcScheduleDay) => SavedQcScheduleDay) => void;
}

const WEEKDAY_HEADERS = ['日', '一', '二', '三', '四', '五', '六'];

const pad2 = (n: number): string => String(n).padStart(2, '0');

interface MonthGrid {
  monthKey: string;
  year: number;
  month: number;
  cells: Array<{ date: string; dayNum: number } | null>;
}

const buildMonthGridsFromKeys = (monthKeys: string[]): MonthGrid[] =>
  monthKeys.map((monthKey) => {
    const [year, month] = monthKey.split('-').map(Number);
    const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const cells: Array<{ date: string; dayNum: number } | null> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      cells.push({
        date: `${year}-${pad2(month)}-${pad2(d)}`,
        dayNum: d,
      });
    }
    while (cells.length % 7 !== 0) cells.push(null);

    return { monthKey, year, month, cells };
  });

export function StaffDutyCalendarView({
  days,
  staffNames,
  selectedStaff,
  onSelectStaff,
  dutyCellsByStaff,
  availabilityMatrix,
  onUpdateDay,
}: StaffDutyCalendarViewProps) {
  const activeStaff = useMemo(() => {
    if (selectedStaff && staffNames.includes(selectedStaff)) return selectedStaff;
    return staffNames[0] || '';
  }, [selectedStaff, staffNames]);

  const dayMap = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);

  const gtCountByStaff = useMemo(() => {
    const counts: Record<string, number> = {};
    days.forEach((d) => {
      if (d.required <= 0) return;
      d.assigned.forEach((name) => {
        counts[name] = (counts[name] || 0) + 1;
      });
    });
    return counts;
  }, [days]);

  const activeDutyCells = useMemo(
    () => (activeStaff ? dutyCellsByStaff[activeStaff] || {} : {}),
    [activeStaff, dutyCellsByStaff],
  );

  const monthGrids = useMemo(
    () => buildMonthGridsFromKeys(collectStaffCalendarMonthKeys(days, activeDutyCells)),
    [days, activeDutyCells],
  );

  if (!activeStaff || monthGrids.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
        尚無同事排班資料
      </div>
    );
  }

  const activeGtCount = gtCountByStaff[activeStaff] || 0;

  return (
    <div className="space-y-3">
      {/* Staff Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
        <div className="flex flex-wrap gap-1.5">
          {staffNames.map((name) => {
            const isSelected = name === activeStaff;
            const gtCount = gtCountByStaff[name] || 0;
            return (
              <button
                key={name}
                type="button"
                onClick={() => onSelectStaff(name)}
                className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                  isSelected
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{name}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full ${
                    isSelected
                      ? 'bg-emerald-500/80 text-white'
                      : gtCount > 0
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  GT {gtCount}
                </span>
              </button>
            );
          })}
        </div>

        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg whitespace-nowrap">
          {activeStaff} · GT {activeGtCount} 天
        </span>
      </div>

      {/* Month Calendar Grids */}
      <div className="space-y-4">
        {monthGrids.map((grid) => (
          <div
            key={grid.monthKey}
            className="border border-slate-200 rounded-xl overflow-hidden bg-white"
          >
            <div className="bg-slate-100/80 border-b border-slate-200 px-4 py-2 flex items-center justify-between">
              <span className="font-bold text-slate-800 text-xs sm:text-sm font-mono">
                {grid.year} 年 {grid.month} 月
              </span>
              <span className="text-[11px] font-semibold text-slate-500">{activeStaff}</span>
            </div>

            <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200 text-center text-[11px] font-bold">
              {WEEKDAY_HEADERS.map((label, idx) => (
                <div
                  key={label}
                  className={`py-1.5 ${
                    idx === 0
                      ? 'text-rose-600'
                      : idx === 6
                        ? 'text-amber-700'
                        : 'text-slate-500'
                  }`}
                >
                  週{label}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
              {grid.cells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="min-h-[84px] bg-slate-50/40" />;
                }

                const day = dayMap.get(cell.date);
                const rawDuty = activeDutyCells[cell.date] ?? '';
                const hasDutyData = cell.date in activeDutyCells;
                const isSkipped = Boolean(day && day.required <= 0);
                const isScheduledDay = Boolean(day && day.required > 0);
                const isGt = Boolean(isScheduledDay && day?.assigned.includes(activeStaff));
                const isAvailable = Boolean(availabilityMatrix[activeStaff]?.[cell.date]);
                const holidayName = getHkPublicHolidayName(cell.date);
                const redDay = isHkRedDay(cell.date);
                const weekend = isWeekendDate(cell.date);

                const cellBgClass = isGt
                  ? 'bg-emerald-50 ring-2 ring-inset ring-emerald-500 hover:bg-emerald-100/70 cursor-pointer'
                  : !day
                    ? 'bg-slate-50/70'
                    : isSkipped
                      ? 'bg-slate-50/80 text-slate-400'
                      : redDay
                        ? 'bg-rose-50/25 hover:bg-emerald-50/40 cursor-pointer'
                        : weekend
                          ? 'bg-amber-50/25 hover:bg-emerald-50/40 cursor-pointer'
                          : 'bg-white hover:bg-emerald-50/40 cursor-pointer';

                const handleToggle = () => {
                  if (!isScheduledDay || !day) return;
                  onUpdateDay(day.date, (cur) => toggleStaffAssignmentInDay(cur, activeStaff));
                };

                return (
                  <div
                    key={cell.date}
                    role={isScheduledDay ? 'button' : undefined}
                    tabIndex={isScheduledDay ? 0 : undefined}
                    onClick={handleToggle}
                    onKeyDown={
                      isScheduledDay
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleToggle();
                            }
                          }
                        : undefined
                    }
                    title={isScheduledDay ? (isGt ? '取消 GT' : '指派 GT') : undefined}
                    className={`min-h-[88px] p-1.5 flex flex-col justify-between gap-1 transition select-none ${cellBgClass}`}
                  >
                    {/* Top Row: Day number & Holiday / Lock */}
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-mono font-bold ${
                            !day
                              ? redDay
                                ? 'text-rose-400'
                                : 'text-slate-400'
                              : redDay
                                ? 'text-rose-600'
                                : weekend
                                  ? 'text-amber-700'
                                  : 'text-slate-800'
                          }`}
                        >
                          {cell.dayNum}
                        </span>

                        {isGt && day?.locked && (
                          <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                        )}
                      </div>

                      {holidayName && (
                        <div
                          className={`text-[9px] leading-tight px-1 py-0.5 rounded font-semibold truncate ${
                            !day
                              ? 'bg-rose-50 text-rose-400'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                          title={holidayName}
                        >
                          {holidayName}
                        </div>
                      )}
                    </div>

                    {/* Body: GT Highlight + Original Duty */}
                    <div className="flex flex-col items-start gap-1 mt-0.5">
                      {isGt && (
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold tracking-wide shadow-2xs">
                            GT
                          </span>
                          {hasDutyData && !isAvailable && (
                            <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-200">
                              非當值
                            </span>
                          )}
                        </div>
                      )}

                      {rawDuty ? (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold max-w-full truncate ${
                            isGt
                              ? 'bg-white/90 text-emerald-800 border border-emerald-200'
                              : !day
                                ? 'bg-slate-200/70 text-slate-600'
                                : isSkipped
                                  ? 'bg-slate-100 text-slate-500'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                          title={rawDuty}
                        >
                          {rawDuty}
                        </span>
                      ) : isSkipped && !isGt ? (
                        <span className="text-[10px] text-slate-400">跳過</span>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
