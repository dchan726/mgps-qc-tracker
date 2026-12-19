import { useMemo } from 'react';
import { Lock, LockOpen, Plus, X } from 'lucide-react';
import type { SavedQcScheduleDay } from '../../types/qc';
import { getHkPublicHolidayName, isHkRedDay } from '../../utils/hkHolidays';
import { isWeekendDate, type FrontlineImpactDay } from '../../utils/rosterScheduler';

interface ScheduleCalendarViewProps {
  days: SavedQcScheduleDay[];
  editable: boolean;
  activeInspector?: string;
  participatingStaff?: string[];
  availabilityMatrix?: Record<string, Record<string, boolean>>;
  defaultDailyRequired?: number;
  frontlineByDate?: Record<string, FrontlineImpactDay>;
  onUpdateDay?: (date: string, updater: (day: SavedQcScheduleDay) => SavedQcScheduleDay) => void;
}

const WEEKDAY_HEADERS = ['日', '一', '二', '三', '四', '五', '六'];

const pad2 = (n: number): string => String(n).padStart(2, '0');

interface MonthGrid {
  monthKey: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  cells: Array<{ date: string; dayNum: number } | null>;
}

const buildMonthGrids = (days: SavedQcScheduleDay[]): MonthGrid[] => {
  const monthKeys = Array.from(
    new Set(
      days
        .map((d) => d.date.slice(0, 7))
        .filter((k) => /^\d{4}-\d{2}$/.test(k)),
    ),
  ).sort((a, b) => a.localeCompare(b));

  return monthKeys.map((monthKey) => {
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
};

export function ScheduleCalendarView({
  days,
  editable,
  activeInspector = '',
  participatingStaff = [],
  availabilityMatrix = {},
  defaultDailyRequired = 1,
  frontlineByDate,
  onUpdateDay,
}: ScheduleCalendarViewProps) {
  const dayMap = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const monthGrids = useMemo(() => buildMonthGrids(days), [days]);

  if (monthGrids.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
        尚無排班資料
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {monthGrids.map((grid) => (
        <div
          key={grid.monthKey}
          className="border border-slate-200 rounded-xl overflow-hidden bg-white"
        >
          {/* Month Title */}
          <div className="bg-slate-100/80 border-b border-slate-200 px-4 py-2 flex items-center justify-between">
            <span className="font-bold text-slate-800 text-xs sm:text-sm font-mono">
              {grid.year} 年 {grid.month} 月
            </span>
          </div>

          {/* Weekday Headers */}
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

          {/* Day Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
            {grid.cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="min-h-[86px] bg-slate-50/40" />;
              }

              const day = dayMap.get(cell.date);
              const holidayName = getHkPublicHolidayName(cell.date);
              const redDay = isHkRedDay(cell.date);
              const weekend = isWeekendDate(cell.date);

              // Outside selected schedule range
              if (!day) {
                return (
                  <div
                    key={cell.date}
                    className="min-h-[86px] p-1.5 bg-slate-50/50 text-slate-300 flex flex-col justify-between"
                  >
                    <div className="flex items-start justify-between gap-1">
                      <span
                        className={`text-[11px] font-mono font-semibold ${
                          redDay ? 'text-rose-300' : 'text-slate-300'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {holidayName && (
                        <span className="text-[9px] text-rose-300 truncate max-w-[72px]">
                          {holidayName}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              const isSkipped = day.required <= 0;
              const isShortfall = !isSkipped && day.assigned.length < day.required;
              const isMine =
                !editable && Boolean(activeInspector) && day.assigned.includes(activeInspector);
              const frontlineDay = editable ? frontlineByDate?.[day.date] : undefined;
              const frontlineTooltip = frontlineDay
                ? [
                    `整體前線 ${frontlineDay.overall.blankBeforeGt}→${frontlineDay.overall.blankAfterGt}`,
                    ...Object.entries(frontlineDay.bySection).map(
                      ([sec, s]) => `${sec} ${s.blankBeforeGt}→${s.blankAfterGt}`,
                    ),
                  ].join(' | ')
                : undefined;

              const availToday = editable
                ? participatingStaff.filter((s) => Boolean(availabilityMatrix[s]?.[day.date]))
                : [];
              const unassignedAvail = availToday.filter((s) => !day.assigned.includes(s));
              const unassignedOther = participatingStaff.filter(
                (s) => !availToday.includes(s) && !day.assigned.includes(s),
              );

              return (
                <div
                  key={cell.date}
                  className={`min-h-[96px] p-1.5 flex flex-col justify-between gap-1 transition ${
                    isSkipped
                      ? 'bg-slate-50/80 text-slate-400'
                      : isMine
                        ? 'bg-sky-50/80 ring-1 ring-inset ring-sky-300'
                        : isShortfall
                          ? 'bg-rose-50/50'
                          : redDay
                            ? 'bg-rose-50/20'
                            : weekend
                              ? 'bg-amber-50/20'
                              : 'bg-white'
                  }`}
                >
                  {/* Top Row: Day number, holiday badge, admin controls */}
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-mono font-bold ${
                          redDay
                            ? 'text-rose-600'
                            : weekend
                              ? 'text-amber-700'
                              : 'text-slate-800'
                        }`}
                      >
                        {cell.dayNum}
                      </span>

                      {editable && onUpdateDay && (
                        <div className="flex items-center space-x-0.5">
                          {!isSkipped && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDay(day.date, (cur) => ({
                                  ...cur,
                                  locked: !cur.locked,
                                }))
                              }
                              title={day.locked ? '已鎖定' : '鎖定此日'}
                              className={`p-0.5 rounded transition ${
                                day.locked
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'text-slate-300 hover:text-slate-600'
                              }`}
                            >
                              {day.locked ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <LockOpen className="w-3 h-3" />
                              )}
                            </button>
                          )}
                          {isSkipped ? (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDay(day.date, (cur) => ({
                                  ...cur,
                                  required: Math.max(1, defaultDailyRequired),
                                }))
                              }
                              title="啟用此日排班"
                              className="p-0.5 text-slate-400 hover:text-sky-600 rounded transition"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateDay(day.date, (cur) => ({
                                  ...cur,
                                  required: 0,
                                  assigned: [],
                                  locked: false,
                                }))
                              }
                              title="跳過此日"
                              className="p-0.5 text-slate-300 hover:text-rose-600 rounded transition"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {holidayName && (
                      <div
                        className="text-[9px] leading-tight px-1 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold truncate"
                        title={holidayName}
                      >
                        {holidayName}
                      </div>
                    )}
                  </div>

                  {/* Body: Assigned QC chips */}
                  <div className="flex-1 flex flex-col justify-end gap-1 mt-0.5">
                    {isSkipped ? (
                      <span className="text-[10px] text-slate-400">跳過</span>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-1">
                          {day.assigned.map((person) => {
                            const mine = !editable && person === activeInspector;
                            return (
                              <span
                                key={person}
                                className={`inline-flex items-center space-x-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold max-w-full ${
                                  mine
                                    ? 'bg-sky-600 text-white'
                                    : 'bg-sky-100 text-sky-900 border border-sky-200'
                                }`}
                              >
                                <span className="truncate">
                                  {person}
                                  {mine ? '(我)' : ''}
                                </span>
                                {editable && onUpdateDay && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateDay(day.date, (cur) => ({
                                        ...cur,
                                        assigned: cur.assigned.filter((p) => p !== person),
                                      }))
                                    }
                                    className="text-sky-600 hover:text-rose-600 shrink-0"
                                    title="移除"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </span>
                            );
                          })}
                        </div>

                        {isShortfall && (
                          <span className="text-[9px] font-semibold text-rose-600">
                            缺 {day.required - day.assigned.length} 人
                          </span>
                        )}

                        {frontlineDay && frontlineDay.overall.totalStaff > 0 && (
                          <span
                            title={frontlineTooltip}
                            className={`inline-flex items-center self-start px-1 py-0.2 rounded border text-[9px] font-mono font-semibold ${
                              frontlineDay.hasAlert ||
                              frontlineDay.overall.alertLevel === 'critical'
                                ? 'bg-rose-100 text-rose-700 border-rose-200'
                                : frontlineDay.overall.alertLevel === 'warn'
                                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            前線 {frontlineDay.overall.blankAfterGt}
                          </span>
                        )}

                        {editable &&
                          onUpdateDay &&
                          (unassignedAvail.length > 0 || unassignedOther.length > 0) && (
                            <select
                              value=""
                              onChange={(e) => {
                                const picked = e.target.value;
                                if (!picked) return;
                                onUpdateDay(day.date, (cur) => ({
                                  ...cur,
                                  assigned: cur.assigned.includes(picked)
                                    ? cur.assigned
                                    : [...cur.assigned, picked],
                                }));
                              }}
                              className="w-full border border-slate-200 rounded px-1 py-0.5 text-[10px] bg-white text-slate-500 outline-none"
                            >
                              <option value="">+ 指派</option>
                              {unassignedAvail.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                              {unassignedOther.map((s) => (
                                <option key={s} value={s}>
                                  {s}（非當值）
                                </option>
                              ))}
                            </select>
                          )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
