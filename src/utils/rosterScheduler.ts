import { MAX_QC_SCHEDULES } from '../config/constants';
import type {
  RosterContinuityMode,
  SavedQcSchedule,
  SavedQcScheduleDay,
  TuItem,
} from '../types/qc';
import { getHkPublicHolidayName } from './hkHolidays';
import { toLocalDateKey } from './schedule';

export interface ParsedDutyRow {
  name: string;
  section?: string;
  cells: Record<string, string>; // date (YYYY-MM-DD) -> raw trimmed cell value
}

export type FrontlineAlertLevel = 'ok' | 'warn' | 'critical';

export interface FrontlinePoolStat {
  totalStaff: number;
  blankBeforeGt: number;
  gtDrawn: number;
  blankAfterGt: number;
  gtAssignedInPool: number;
  blankRemainingNames: string[];
  gtDrawnNames: string[];
  alertLevel: FrontlineAlertLevel;
}

export interface FrontlineImpactDay {
  date: string;
  isScheduled: boolean;
  isSkipped: boolean;
  totalGtAssigned: number;
  overall: FrontlinePoolStat;
  bySection: Record<string, FrontlinePoolStat>;
  hasAlert: boolean;
}

export interface FrontlineImpactSummary {
  sections: string[];
  totalFrontlineStaff: number;
  sectionStaffCounts: Record<string, number>;
  days: FrontlineImpactDay[];
  minOverallAfterGt: { date: string; value: number } | null;
  sectionMinAfterGt: Record<string, { date: string; value: number } | null>;
  alertDayCount: number;
  impactedDayCount: number;
}

export interface ParsedDutyRoster {
  dates: string[];
  rows: ParsedDutyRow[];
  uniqueCodes: string[];
  warnings: string[];
}

export interface ParseDutyOptions {
  referenceMonth?: string; // YYYY-MM (defaults to current local month)
  dateOrder?: 'DM' | 'MD'; // defaults to 'DM' (HK standard)
}

export interface QcRosterFairnessRow {
  name: string;
  availableDays: number;
  assignedDays: number;
  historicalDays: number;
  totalDays: number;
  deltaFromAvg: number;
}

export interface ScheduleShortfall {
  date: string;
  required: number;
  assigned: number;
}

export interface FairScheduleInput {
  dates: string[];
  staffNames: string[];
  availability: Record<string, Record<string, boolean>>; // availability[name][date]
  dailyRequired: Record<string, number>;
  lockedAssignments?: Record<string, string[]>;
  historicalDays?: Record<string, number>;
  includeHistory?: boolean;
  ignoreAvailabilityCount?: boolean;
  continuityMode?: RosterContinuityMode;
}

export interface FairScheduleResult {
  days: SavedQcScheduleDay[];
  shortfalls: ScheduleShortfall[];
  summary: QcRosterFairnessRow[];
}

const MONTH_ABBR_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

const NON_STAFF_ROW_REGEX =
  /^(?:日期|date|day|weekday|星期|週|name|姓名|staff|員工|total|合計|總計|小計|count|備註|remark|notes?)$/i;

const SUMMARY_ROW_REGEX = /^(?:total|合計|總計|小計|count|備註|remark|notes?)$/i;

const NAME_HEADER_REGEX =
  /^(?:name|staff\s*name|employee\s*name|姓名|員工姓名|人員姓名|員工|人員|staff|qc|inspector)$/i;

const ID_HEADER_REGEX =
  /^(?:cuid|id|staff\s*id|emp(?:loyee)?\s*id|no\.?|#|編號|員工編號)$/i;

const SECTION_HEADER_REGEX =
  /^(?:section|sec\.?|dept\.?|department|team|unit|組別|分組|部門)$/i;

export const UNASSIGNED_SECTION_LABEL = '未分組';

const PURE_NUMBER_REGEX = /^\d+(?:\.\d+)?$/;

const WEEKDAY_CELL_REGEX =
  /^(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|一|二|三|四|五|六|日|週[一二三四五六日]|星期[一二三四五六日])$/i;

const LEAVE_OR_OFF_CODE_REGEX =
  /^(?:al|sl|off|ph|rd|cl|ml|pl|npl|sh|el|ul|comp|leave|rest|sick|vac|holiday|no|n\/a|na|nil|none|x|-+|\/+|休|休假|例休|年假|病假|公眾假期|假期|補假|放假)$/i;

const pad2 = (n: number): string => String(n).padStart(2, '0');

export const formatDateWithWeekday = (dateStr: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return dateStr;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const wd = WEEKDAY_LABELS[d.getUTCDay()] || '';
  return `${dateStr} (週${wd})`;
};

export const getWeekdayIndex = (dateStr: string): number => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return -1;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
};

export const isWeekendDate = (dateStr: string): boolean => {
  const wd = getWeekdayIndex(dateStr);
  return wd === 0 || wd === 6;
};

const buildValidIsoDate = (year: number, month: number, day: number): string | null => {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
};

const parseCsvLine = (line: string): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

const parseGrid = (rawText: string): string[][] => {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const isTsv = lines.some((l) => l.includes('\t'));
  return lines.map((line) =>
    isTsv ? line.split('\t').map((cell) => cell.trim()) : parseCsvLine(line),
  );
};

const stripWeekdaySuffix = (raw: string): string =>
  raw
    .trim()
    .replace(/\s*[\(（][^\)）]*[\)）]\s*$/g, '')
    .replace(/\s+(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|星期[一二三四五六日]|週[一二三四五六日])$/i, '')
    .trim();

const parseDateCell = (
  rawCell: string,
  refYear: number,
  refMonth: number,
  dateOrder: 'DM' | 'MD',
): string | null => {
  const cleaned = stripWeekdaySuffix(rawCell);
  if (!cleaned) return null;

  // 1. YYYY-MM-DD / YYYY/M/D / YYYY.M.D
  const ymd = /^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/.exec(cleaned);
  if (ymd) {
    return buildValidIsoDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  }

  // 2. Chinese M月D日 (optionally YYYY年M月D日)
  const zhDate = /^(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日?$/.exec(cleaned);
  if (zhDate) {
    const y = zhDate[1] ? Number(zhDate[1]) : refYear;
    return buildValidIsoDate(y, Number(zhDate[2]), Number(zhDate[3]));
  }

  // 3. D-MMM or D MMM (e.g. 14-Dec, 14 Dec 2026)
  const dMon = /^(\d{1,2})[\s\-/]([A-Za-z]{3,4})(?:[\s\-/](\d{2,4}))?$/.exec(cleaned);
  if (dMon) {
    const m = MONTH_ABBR_MAP[dMon[2].toLowerCase()];
    if (m) {
      const y = dMon[3] ? (dMon[3].length === 2 ? 2000 + Number(dMon[3]) : Number(dMon[3])) : refYear;
      return buildValidIsoDate(y, m, Number(dMon[1]));
    }
  }

  // 4. MMM-D or MMM D (e.g. Dec 14)
  const monD = /^([A-Za-z]{3,4})[\s\-/](\d{1,2})(?:[\s,\-/]+(\d{2,4}))?$/.exec(cleaned);
  if (monD) {
    const m = MONTH_ABBR_MAP[monD[1].toLowerCase()];
    if (m) {
      const y = monD[3] ? (monD[3].length === 2 ? 2000 + Number(monD[3]) : Number(monD[3])) : refYear;
      return buildValidIsoDate(y, m, Number(monD[2]));
    }
  }

  // 5. Two-part numeric: D/M or M/D (with optional trailing 2/4-digit year)
  const twoPart = /^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/.exec(cleaned);
  if (twoPart) {
    const a = Number(twoPart[1]);
    const b = Number(twoPart[2]);
    const y = twoPart[3]
      ? twoPart[3].length === 2
        ? 2000 + Number(twoPart[3])
        : Number(twoPart[3])
      : refYear;
    if (a > 12 && b <= 12) {
      return buildValidIsoDate(y, b, a);
    }
    if (b > 12 && a <= 12) {
      return buildValidIsoDate(y, a, b);
    }
    return dateOrder === 'DM'
      ? buildValidIsoDate(y, b, a)
      : buildValidIsoDate(y, a, b);
  }

  // 6. Pure day-of-month number (1..31)
  const pureDay = /^(\d{1,2})日?$/.exec(cleaned);
  if (pureDay) {
    return buildValidIsoDate(refYear, refMonth, Number(pureDay[1]));
  }

  return null;
};

export const gridToTsv = (rows: string[][]): string =>
  rows
    .map((row) =>
      (Array.isArray(row) ? row : [])
        .map((cell) => String(cell ?? '').replace(/[\t\r\n]+/g, ' ').trim())
        .join('\t'),
    )
    .filter((line) => line.replace(/\t/g, '').trim().length > 0)
    .join('\n');

export const inferYearMonthFromSheetName = (
  sheetName: string,
): { year?: number; month?: string } | null => {
  const cleaned = String(sheetName || '').trim();
  if (!cleaned) return null;

  const isValidYm = (y: number, m: number) => y >= 2000 && y <= 2100 && m >= 1 && m <= 12;

  // 1. YYYY-MM / YYYY_MM / YYYY.MM / YYYY/MM / YYYY MM / YYYY年M月
  const ymd = /(?:^|[^\d])(\d{4})\s*(?:[-_./\s]|年)\s*(\d{1,2})(?:月)?(?:[^\d]|$)/.exec(cleaned);
  if (ymd) {
    const y = Number(ymd[1]);
    const m = Number(ymd[2]);
    if (isValidYm(y, m)) return { year: y, month: pad2(m) };
  }

  // 2. Compact YYYYMM (e.g. 202612)
  const compact = /(?:^|[^\d])(\d{4})(\d{2})(?:[^\d]|$)/.exec(cleaned);
  if (compact) {
    const y = Number(compact[1]);
    const m = Number(compact[2]);
    if (isValidYm(y, m)) return { year: y, month: pad2(m) };
  }

  // 3. Month name + Year (e.g. Dec 2026, December_2026, Dec-26)
  const monYear =
    /(?:^|[^A-Za-z])([A-Za-z]{3,9})[\s\-_./]*(\d{2,4})(?:[^\d]|$)/.exec(cleaned);
  if (monYear) {
    const m = MONTH_ABBR_MAP[monYear[1].toLowerCase()];
    if (m) {
      const y = monYear[2].length === 2 ? 2000 + Number(monYear[2]) : Number(monYear[2]);
      if (isValidYm(y, m)) return { year: y, month: pad2(m) };
    }
  }

  // 4. Year + Month name (e.g. 2026 Dec, 2026-Dec)
  const yearMon =
    /(?:^|[^\d])(\d{4})[\s\-_./]*([A-Za-z]{3,9})(?:[^A-Za-z]|$)/.exec(cleaned);
  if (yearMon) {
    const y = Number(yearMon[1]);
    const m = MONTH_ABBR_MAP[yearMon[2].toLowerCase()];
    if (m && isValidYm(y, m)) return { year: y, month: pad2(m) };
  }

  // 5. Month-only Chinese (e.g. 12月)
  const zhMonth = /(?:^|[^\d])(\d{1,2})月/.exec(cleaned);
  if (zhMonth) {
    const m = Number(zhMonth[1]);
    if (m >= 1 && m <= 12) return { month: pad2(m) };
  }

  // 6. Month-only English (e.g. Dec, December)
  const enTokens = cleaned.match(/[A-Za-z]{3,9}/g) || [];
  for (const tok of enTokens) {
    const m = MONTH_ABBR_MAP[tok.toLowerCase()];
    if (m) return { month: pad2(m) };
  }

  return null;
};

const detectStaffNameColIdx = (
  grid: string[][],
  headerRowIdx: number,
  firstDateCol: number,
): number => {
  if (firstDateCol <= 1) return 0;

  // 1. Prefer a column left of dates whose header cell explicitly indicates staff name
  const headerRowsToCheck = headerRowIdx > 0 ? [headerRowIdx, headerRowIdx - 1] : [headerRowIdx];
  for (const rIdx of headerRowsToCheck) {
    const row = grid[rIdx] || [];
    for (let c = 0; c < firstDateCol; c++) {
      const val = String(row[c] || '').trim();
      if (val && NAME_HEADER_REGEX.test(val)) {
        return c;
      }
    }
  }

  // 2. Score candidate columns by count of unique non-numeric, non-header text values in data rows
  let bestCol = 0;
  let bestScore = -1;
  for (let c = 0; c < firstDateCol; c++) {
    const isMetaCol = headerRowsToCheck.some((rIdx) => {
      const h = String(grid[rIdx]?.[c] || '').trim();
      return ID_HEADER_REGEX.test(h) || SECTION_HEADER_REGEX.test(h);
    });
    if (isMetaCol && firstDateCol > 1) continue;

    const uniqueValues = new Set<string>();
    for (let r = headerRowIdx + 1; r < grid.length; r++) {
      const val = String(grid[r]?.[c] || '').trim();
      if (!val) continue;
      if (PURE_NUMBER_REGEX.test(val)) continue;
      if (NON_STAFF_ROW_REGEX.test(val) || WEEKDAY_CELL_REGEX.test(val)) continue;
      uniqueValues.add(val);
    }
    if (uniqueValues.size > bestScore || (uniqueValues.size === bestScore && c > bestCol)) {
      bestScore = uniqueValues.size;
      bestCol = c;
    }
  }

  return bestCol;
};

const detectSectionColIdx = (
  grid: string[][],
  headerRowIdx: number,
  firstDateCol: number,
  nameColIdx: number,
): number => {
  if (firstDateCol <= 1) return -1;
  const headerRowsToCheck =
    headerRowIdx >= 2
      ? [headerRowIdx, headerRowIdx - 1, headerRowIdx - 2]
      : headerRowIdx === 1
        ? [1, 0]
        : [0];
  for (const rIdx of headerRowsToCheck) {
    const row = grid[rIdx] || [];
    for (let c = 0; c < firstDateCol; c++) {
      if (c === nameColIdx) continue;
      const val = String(row[c] || '').trim();
      if (val && SECTION_HEADER_REGEX.test(val)) {
        return c;
      }
    }
  }
  return -1;
};

/**
 * Parses a 2D roster grid (e.g. from Google Sheet or TSV/CSV) with rows = staff, columns = dates.
 */
export const parseDutyRosterGrid = (
  rawGrid: string[][],
  options: ParseDutyOptions = {},
): ParsedDutyRoster => {
  const grid = rawGrid
    .map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? '').trim()) : []))
    .filter((row) => row.some((c) => c.length > 0));
  if (grid.length === 0) {
    return { dates: [], rows: [], uniqueCodes: [], warnings: [] };
  }

  const now = new Date();
  let refYear = now.getFullYear();
  let refMonth = now.getMonth() + 1;
  if (options.referenceMonth && /^(\d{4})-(\d{2})$/.test(options.referenceMonth)) {
    const [y, m] = options.referenceMonth.split('-').map(Number);
    refYear = y;
    refMonth = m;
  }

  const dateOrder = options.dateOrder || 'DM';
  const warnings: string[] = [];

  // Auto-detect best date header row among top 20 rows by unique valid date count
  let headerRowIdx = -1;
  let bestDateCols: Array<{ colIdx: number; date: string }> = [];
  let bestUniqueCount = 0;

  const scanLimit = Math.min(20, grid.length);
  for (let r = 0; r < scanLimit; r++) {
    const row = grid[r];
    if (SUMMARY_ROW_REGEX.test(String(row[0] || '').trim())) continue;

    const matchedCols: Array<{ colIdx: number; date: string }> = [];
    const uniqueInRow = new Set<string>();
    for (let c = 1; c < row.length; c++) {
      const parsed = parseDateCell(row[c], refYear, refMonth, dateOrder);
      if (parsed) {
        matchedCols.push({ colIdx: c, date: parsed });
        uniqueInRow.add(parsed);
      }
    }
    if (uniqueInRow.size > bestUniqueCount) {
      bestUniqueCount = uniqueInRow.size;
      bestDateCols = matchedCols;
      headerRowIdx = r;
    }
  }

  if (headerRowIdx === -1 || bestDateCols.length === 0) {
    return {
      dates: [],
      rows: [],
      uniqueCodes: [],
      warnings: ['找不到有效的日期標題列，請確認已包含日期列（例如 2026-12-14、14/12 或 1~31）'],
    };
  }

  // Keep unique dates in column order, then sort chronologically
  const seenDates = new Set<string>();
  const uniqueDateCols: Array<{ colIdx: number; date: string }> = [];
  for (const entry of bestDateCols) {
    if (!seenDates.has(entry.date)) {
      seenDates.add(entry.date);
      uniqueDateCols.push(entry);
    }
  }

  const firstDateCol = Math.min(...uniqueDateCols.map((c) => c.colIdx));
  const nameColIdx = detectStaffNameColIdx(grid, headerRowIdx, firstDateCol);
  const sectionColIdx = detectSectionColIdx(grid, headerRowIdx, firstDateCol, nameColIdx);

  // When staff names sit to the right of Column A (e.g. Column A is CUID / staff ID),
  // exclude noise rows whose Column A (CUID) is empty.
  const headerRowsForColA = headerRowIdx > 0 ? [headerRowIdx, headerRowIdx - 1] : [headerRowIdx];
  const hasColAIdHeader =
    nameColIdx > 0 &&
    headerRowsForColA.some((rIdx) => ID_HEADER_REGEX.test(String(grid[rIdx]?.[0] || '').trim()));
  const hasAnyColAValue =
    nameColIdx > 0 &&
    grid.slice(headerRowIdx + 1).some((line) => {
      const colA = String(line[0] || '').trim();
      return Boolean(colA && !SUMMARY_ROW_REGEX.test(colA) && !NON_STAFF_ROW_REGEX.test(colA));
    });
  const requireColA = nameColIdx > 0 && (hasColAIdHeader || hasAnyColAValue);

  const dates = uniqueDateCols.map((c) => c.date).sort((a, b) => a.localeCompare(b));
  const codeSet = new Set<string>();
  const rows: ParsedDutyRow[] = [];
  const seenNames = new Set<string>();

  for (let r = headerRowIdx + 1; r < grid.length; r++) {
    const line = grid[r];
    const colA = String(line[0] || '').trim();
    if (requireColA && (!colA || ID_HEADER_REGEX.test(colA))) continue;
    const name = String(line[nameColIdx] || '').trim();
    if (!name || NON_STAFF_ROW_REGEX.test(name)) continue;
    // Also skip summary rows whose label sits in column 0 even when nameColIdx > 0
    if (nameColIdx > 0 && SUMMARY_ROW_REGEX.test(colA)) continue;

    // Skip weekday sub-header rows (e.g. Mon, Tue, Wed...)
    const dateCells = uniqueDateCols.map((col) => String(line[col.colIdx] || '').trim());
    const nonEmptyCells = dateCells.filter(Boolean);
    if (
      nonEmptyCells.length > 0 &&
      nonEmptyCells.every((c) => WEEKDAY_CELL_REGEX.test(c))
    ) {
      continue;
    }

    if (seenNames.has(name)) {
      warnings.push(`偵測到重複人名「${name}」，已略過重複列`);
      continue;
    }
    seenNames.add(name);

    const cells: Record<string, string> = {};
    uniqueDateCols.forEach((col) => {
      const val = String(line[col.colIdx] || '').trim();
      cells[col.date] = val;
      codeSet.add(val);
    });

    const section = sectionColIdx >= 0 ? String(line[sectionColIdx] || '').trim() : '';
    rows.push(section ? { name, section, cells } : { name, cells });
  }

  const uniqueCodes = Array.from(codeSet).sort((a, b) => {
    if (a === '') return -1;
    if (b === '') return 1;
    return a.localeCompare(b, 'zh-Hant');
  });

  if (rows.length === 0) {
    warnings.push('已辨識日期列，但未找到任何人員資料列');
  }

  return { dates, rows, uniqueCodes, warnings };
};

/**
 * Parses pasted Google Sheet (TSV) or CSV duty roster with rows = staff, columns = dates.
 */
export const parseDutyRosterText = (
  rawText: string,
  options: ParseDutyOptions = {},
): ParsedDutyRoster => parseDutyRosterGrid(parseGrid(rawText), options);

export const inferDefaultAvailableCodes = (uniqueCodes: string[]): string[] => {
  if (uniqueCodes.includes('')) {
    return [''];
  }
  return uniqueCodes.filter((code) => !LEAVE_OR_OFF_CODE_REGEX.test(code.trim()));
};

/**
 * Aggregates historical unique working days per QC inspector across:
 * 1) actual TU inspection dates (`Completed` / `Defect`)
 * 2) previously saved QC schedules (excluding optional schedule being edited)
 */
export const computeHistoricalWorkDaysMap = (
  items: TuItem[],
  savedSchedules: SavedQcSchedule[] = [],
  excludeScheduleId?: string,
): Record<string, number> => {
  const daySets: Record<string, Set<string>> = {};

  const recordDay = (name: string, dateKey: string) => {
    const cleanName = String(name || '').trim();
    if (!cleanName || !dateKey) return;
    if (!daySets[cleanName]) daySets[cleanName] = new Set<string>();
    daySets[cleanName].add(dateKey);
  };

  for (const item of items) {
    if (!item || (item.status !== 'Completed' && item.status !== 'Defect')) continue;
    const inspector = String(item.inspectedBy || '').trim();
    const dateKey = toLocalDateKey(item.inspectedAt);
    recordDay(inspector, dateKey);
  }

  for (const sched of savedSchedules) {
    if (excludeScheduleId && sched.id === excludeScheduleId) continue;
    for (const day of sched.days || []) {
      if (!day.date || day.required <= 0) continue;
      for (const person of day.assigned || []) {
        recordDay(person, day.date);
      }
    }
  }

  const counts: Record<string, number> = {};
  Object.entries(daySets).forEach(([name, set]) => {
    counts[name] = set.size;
  });
  return counts;
};

/**
 * Target quota calculator supporting two fairness modes:
 * - ignoreAvailabilityCount = true (strict equal days / Min-Max water-filling):
 *   having more available days does NOT increase your target share.
 * - ignoreAvailabilityCount = false (proportional to available days via Sainte-Laguë):
 *   distributes shifts proportionally to each staff member's available days.
 */
const computeTargetQuotas = (
  staffNames: string[],
  baseDays: Record<string, number>,
  periodAssigned: Record<string, number>,
  availDaysCount: Record<string, number>,
  maxAdditional: Record<string, number>,
  totalToAssign: number,
  ignoreAvailabilityCount: boolean,
): Record<string, number> => {
  const quotas: Record<string, number> = {};
  staffNames.forEach((s) => {
    quotas[s] = 0;
  });

  let remaining = totalToAssign;
  while (remaining > 0) {
    const eligible = staffNames.filter((s) => quotas[s] < (maxAdditional[s] || 0));
    if (eligible.length === 0) break;

    eligible.sort((a, b) => {
      if (!ignoreAvailabilityCount) {
        const scoreA = ((periodAssigned[a] || 0) + quotas[a] + 0.5) / Math.max(1, availDaysCount[a] || 1);
        const scoreB = ((periodAssigned[b] || 0) + quotas[b] + 0.5) / Math.max(1, availDaysCount[b] || 1);
        if (Math.abs(scoreA - scoreB) > 1e-9) return scoreA - scoreB;
      }
      const totalA = (baseDays[a] || 0) + quotas[a];
      const totalB = (baseDays[b] || 0) + quotas[b];
      if (totalA !== totalB) return totalA - totalB;
      if (quotas[a] !== quotas[b]) return quotas[a] - quotas[b];
      return staffNames.indexOf(a) - staffNames.indexOf(b);
    });

    quotas[eligible[0]] += 1;
    remaining -= 1;
  }

  return quotas;
};

/**
 * Fairly assigns QC staff across dates:
 * 1) Preserves locked assignments
 * 2) Assigns bottleneck days first (where available staff <= remaining slots)
 * 3) Uses Water-Filling quotas + continuity preference (default: consecutive blocks to minimize handover)
 */
export const generateFairSchedule = (input: FairScheduleInput): FairScheduleResult => {
  const {
    dates,
    staffNames,
    availability,
    dailyRequired,
    lockedAssignments = {},
    historicalDays = {},
    includeHistory = false,
    ignoreAvailabilityCount = true,
    continuityMode = 'consecutive',
  } = input;

  const sortedDates = [...dates].sort((a, b) => a.localeCompare(b));
  const staffIndexMap = new Map<string, number>(staffNames.map((s, idx) => [s, idx]));

  const isAvail = (staff: string, date: string): boolean =>
    Boolean(availability[staff] && availability[staff][date]);

  const assignedMap: Record<string, string[]> = {};
  const lockedDateSet = new Set<string>();
  const periodCount: Record<string, number> = {};
  const histCount: Record<string, number> = {};
  const availDaysCount: Record<string, number> = {};

  staffNames.forEach((s) => {
    periodCount[s] = 0;
    histCount[s] = historicalDays[s] || 0;
    availDaysCount[s] = 0;
  });

  const activeDates = sortedDates.filter((d) => (dailyRequired[d] ?? 0) > 0);
  for (const d of activeDates) {
    staffNames.forEach((s) => {
      if (isAvail(s, d)) availDaysCount[s] += 1;
    });
  }

  // Step 1: Seed locked assignments
  for (const d of sortedDates) {
    const req = Math.max(0, dailyRequired[d] ?? 0);
    if (lockedAssignments[d] && lockedAssignments[d].length > 0) {
      lockedDateSet.add(d);
      const uniqueLocked = Array.from(new Set(lockedAssignments[d])).slice(
        0,
        Math.max(req, lockedAssignments[d].length),
      );
      assignedMap[d] = uniqueLocked;
      uniqueLocked.forEach((s) => {
        if (s in periodCount) periodCount[s] += 1;
      });
    } else {
      assignedMap[d] = [];
    }
  }

  // Step 2: Bottleneck Pass (forced dates where available unassigned <= remaining slots)
  let bottleneckChanged = true;
  while (bottleneckChanged) {
    bottleneckChanged = false;
    for (const d of activeDates) {
      const req = Math.max(0, dailyRequired[d] ?? 0);
      const current = assignedMap[d];
      const needed = req - current.length;
      if (needed <= 0) continue;

      const candidates = staffNames.filter((s) => isAvail(s, d) && !current.includes(s));
      if (candidates.length > 0 && candidates.length <= needed) {
        candidates.forEach((s) => {
          current.push(s);
          periodCount[s] += 1;
        });
        bottleneckChanged = true;
      }
    }
  }

  // Compute remaining fillable capacity & slots for Water-Filling fair quotas
  const remainingSlots = activeDates.reduce((sum, d) => {
    const req = Math.max(0, dailyRequired[d] ?? 0);
    const needed = Math.max(0, req - assignedMap[d].length);
    if (needed <= 0) return sum;
    const availCount = staffNames.filter(
      (s) => isAvail(s, d) && !assignedMap[d].includes(s),
    ).length;
    return sum + Math.min(needed, availCount);
  }, 0);

  const remainingAvailByStaff: Record<string, number> = {};
  const baseDaysByStaff: Record<string, number> = {};
  staffNames.forEach((s) => {
    remainingAvailByStaff[s] = activeDates.filter(
      (d) =>
        assignedMap[d].length < Math.max(0, dailyRequired[d] ?? 0) &&
        isAvail(s, d) &&
        !assignedMap[d].includes(s),
    ).length;
    baseDaysByStaff[s] = (includeHistory ? histCount[s] : 0) + periodCount[s];
  });

  const additionalQuotas = computeTargetQuotas(
    staffNames,
    baseDaysByStaff,
    periodCount,
    availDaysCount,
    remainingAvailByStaff,
    remainingSlots,
    ignoreAvailabilityCount,
  );
  const targetPeriodQuota: Record<string, number> = {};
  staffNames.forEach((s) => {
    targetPeriodQuota[s] = periodCount[s] + (additionalQuotas[s] || 0);
  });

  const totalActiveSlots = activeDates.reduce(
    (sum, d) => sum + Math.max(0, dailyRequired[d] ?? 0),
    0,
  );
  const preferredBlockLen = Math.min(
    3,
    Math.max(2, Math.ceil(totalActiveSlots / Math.max(1, staffNames.length))),
  );

  const getCurrentStreakBefore = (staff: string, activeIdx: number): number => {
    let streak = 0;
    for (let i = activeIdx - 1; i >= 0; i--) {
      if (assignedMap[activeDates[i]].includes(staff)) {
        streak += 1;
      } else {
        break;
      }
    }
    return streak;
  };

  const getDaysSinceLastAssigned = (staff: string, activeIdx: number): number => {
    for (let i = activeIdx - 1; i >= 0; i--) {
      if (assignedMap[activeDates[i]].includes(staff)) {
        return activeIdx - i;
      }
    }
    return 999;
  };

  const countFutureAvail = (staff: string, fromIdx: number): number => {
    let count = 0;
    for (let i = fromIdx; i < activeDates.length; i++) {
      const d = activeDates[i];
      if (
        assignedMap[d].length < Math.max(0, dailyRequired[d] ?? 0) &&
        isAvail(staff, d) &&
        !assignedMap[d].includes(staff)
      ) {
        count += 1;
      }
    }
    return count;
  };

  // Step 3: Chronological Fair Assignment honoring quota + continuity preference
  for (let idx = 0; idx < activeDates.length; idx++) {
    const d = activeDates[idx];
    const req = Math.max(0, dailyRequired[d] ?? 0);
    const current = assignedMap[d];

    while (current.length < req) {
      const candidates = staffNames.filter((s) => isAvail(s, d) && !current.includes(s));
      if (candidates.length === 0) break;

      const nextActiveDate = idx + 1 < activeDates.length ? activeDates[idx + 1] : null;

      candidates.sort((a, b) => {
        const underQuotaA = periodCount[a] < targetPeriodQuota[a] ? 0 : 1;
        const underQuotaB = periodCount[b] < targetPeriodQuota[b] ? 0 : 1;
        if (underQuotaA !== underQuotaB) return underQuotaA - underQuotaB;

        const totalA = (includeHistory ? histCount[a] : 0) + periodCount[a];
        const totalB = (includeHistory ? histCount[b] : 0) + periodCount[b];

        if (continuityMode === 'consecutive') {
          const streakA = getCurrentStreakBefore(a, idx);
          const streakB = getCurrentStreakBefore(b, idx);
          const adjNextA = nextActiveDate && assignedMap[nextActiveDate].includes(a) ? 1 : 0;
          const adjNextB = nextActiveDate && assignedMap[nextActiveDate].includes(b) ? 1 : 0;

          // Prefer continuing an active streak within target quota & preferred block length
          const contScoreA =
            underQuotaA === 0 && streakA > 0 && streakA < preferredBlockLen
              ? 2
              : underQuotaA === 0 && adjNextA > 0
                ? 1
                : 0;
          const contScoreB =
            underQuotaB === 0 && streakB > 0 && streakB < preferredBlockLen
              ? 2
              : underQuotaB === 0 && adjNextB > 0
                ? 1
                : 0;
          if (contScoreA !== contScoreB) return contScoreB - contScoreA;
        } else if (continuityMode === 'spread') {
          const gapA = getDaysSinceLastAssigned(a, idx);
          const gapB = getDaysSinceLastAssigned(b, idx);
          const consecutivePenA = gapA === 1 ? 1 : 0;
          const consecutivePenB = gapB === 1 ? 1 : 0;
          if (totalA !== totalB) return totalA - totalB;
          if (consecutivePenA !== consecutivePenB) return consecutivePenA - consecutivePenB;
          if (gapA !== gapB) return gapB - gapA;
        }

        if (!ignoreAvailabilityCount) {
          const ratioA = periodCount[a] / Math.max(1, availDaysCount[a] || 1);
          const ratioB = periodCount[b] / Math.max(1, availDaysCount[b] || 1);
          if (Math.abs(ratioA - ratioB) > 1e-9) return ratioA - ratioB;
        }
        if (totalA !== totalB) return totalA - totalB;
        if (periodCount[a] !== periodCount[b]) return periodCount[a] - periodCount[b];

        // Scarcity tie-breaker: assign staff with fewer remaining available days first
        const futureA = countFutureAvail(a, idx);
        const futureB = countFutureAvail(b, idx);
        if (futureA !== futureB) return futureA - futureB;

        return (staffIndexMap.get(a) ?? 0) - (staffIndexMap.get(b) ?? 0);
      });

      const chosen = candidates[0];
      current.push(chosen);
      periodCount[chosen] += 1;
    }
  }

  const days: SavedQcScheduleDay[] = sortedDates.map((d) => ({
    date: d,
    required: Math.max(0, dailyRequired[d] ?? 0),
    assigned: [...assignedMap[d]],
    locked: lockedDateSet.has(d),
  }));

  const shortfalls: ScheduleShortfall[] = days
    .filter((day) => day.required > 0 && day.assigned.length < day.required)
    .map((day) => ({
      date: day.date,
      required: day.required,
      assigned: day.assigned.length,
    }));

  const summary = computeFairnessSummary(
    staffNames,
    days,
    availDaysCount,
    histCount,
    includeHistory,
  );

  return { days, shortfalls, summary };
};

export const computeFairnessSummary = (
  staffNames: string[],
  days: SavedQcScheduleDay[],
  availDaysCount: Record<string, number>,
  historicalDays: Record<string, number>,
  includeHistory: boolean,
): QcRosterFairnessRow[] => {
  const assignedCount: Record<string, number> = {};
  staffNames.forEach((s) => {
    assignedCount[s] = 0;
  });

  days.forEach((day) => {
    if (day.required <= 0) return;
    day.assigned.forEach((person) => {
      if (!(person in assignedCount)) assignedCount[person] = 0;
      assignedCount[person] += 1;
    });
  });

  const names = Array.from(new Set([...staffNames, ...Object.keys(assignedCount)]));
  if (names.length === 0) return [];

  const totals = names.map((name) => {
    const assigned = assignedCount[name] || 0;
    const hist = historicalDays[name] || 0;
    return includeHistory ? assigned + hist : assigned;
  });
  const avg = totals.reduce((a, b) => a + b, 0) / names.length;

  return names.map((name) => {
    const assignedDays = assignedCount[name] || 0;
    const hist = historicalDays[name] || 0;
    const metric = includeHistory ? assignedDays + hist : assignedDays;
    return {
      name,
      availableDays: availDaysCount[name] ?? 0,
      assignedDays,
      historicalDays: hist,
      totalDays: assignedDays + hist,
      deltaFromAvg: Math.round((metric - avg) * 10) / 10,
    };
  });
};

export const formatScheduleAsShareText = (
  schedule: Pick<SavedQcSchedule, 'title' | 'days'>,
): string => {
  const activeDays = schedule.days.filter((d) => d.required > 0 || d.assigned.length > 0);
  const header = `【MGPS QC 檢驗排班】${schedule.title}`;
  const dayLines = activeDays.map((day) => {
    const label = formatDateWithWeekday(day.date);
    const holidayName = getHkPublicHolidayName(day.date);
    const holidayTag = holidayName ? ` [${holidayName}]` : '';
    const people =
      day.assigned.length > 0
        ? day.assigned.join('、')
        : '（未指派）';
    const warn = day.assigned.length < day.required ? ` [缺 ${day.required - day.assigned.length} 人]` : '';
    return `${label}${holidayTag}：${people}${warn}`;
  });

  const tally: Record<string, number> = {};
  activeDays.forEach((day) => {
    day.assigned.forEach((p) => {
      tally[p] = (tally[p] || 0) + 1;
    });
  });
  const tallyLine = Object.entries(tally)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant'))
    .map(([name, cnt]) => `${name} ${cnt} 天`)
    .join(' / ');

  return [header, ...dayLines, tallyLine ? `統計：${tallyLine}` : ''].filter(Boolean).join('\n');
};

export const sanitizeSavedSchedule = (raw: unknown): SavedQcSchedule | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.days)) return null;

  const days: SavedQcScheduleDay[] = r.days
    .map((rawDay): SavedQcScheduleDay | null => {
      if (!rawDay || typeof rawDay !== 'object') return null;
      const d = rawDay as Record<string, unknown>;
      const date = String(d.date || '').trim();
      if (!date) return null;
      return {
        date,
        required: Math.max(0, Number(d.required) || 0),
        assigned: Array.isArray(d.assigned)
          ? d.assigned.map((p) => String(p || '').trim()).filter(Boolean)
          : [],
        locked: Boolean(d.locked),
      };
    })
    .filter((d): d is SavedQcScheduleDay => d !== null)
    .sort((a, b) => a.date.localeCompare(b.date));

  const modeRaw = String(r.continuityMode || 'consecutive');
  const continuityMode: RosterContinuityMode =
    modeRaw === 'spread' || modeRaw === 'none' ? modeRaw : 'consecutive';

  const startDate = String(r.startDate || days[0]?.date || '');
  const endDate = String(r.endDate || days[days.length - 1]?.date || '');

  return {
    id: String(r.id || `SCH-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    title: String(r.title || `${startDate} ~ ${endDate}`).trim(),
    startDate,
    endDate,
    continuityMode,
    includeHistory: Boolean(r.includeHistory),
    days,
    createdBy: String(r.createdBy || 'Admin'),
    createdAt: String(r.createdAt || new Date().toISOString()),
    updatedAt: String(r.updatedAt || r.createdAt || new Date().toISOString()),
  };
};

export const sortSavedSchedules = (schedules: SavedQcSchedule[]): SavedQcSchedule[] =>
  [...schedules]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_QC_SCHEDULES);

export const toggleStaffAssignmentInDay = (
  day: SavedQcScheduleDay,
  staffName: string,
): SavedQcScheduleDay => {
  if (day.required <= 0) return day;
  const cleanName = staffName.trim();
  if (!cleanName) return day;
  const exists = day.assigned.includes(cleanName);
  return {
    ...day,
    assigned: exists
      ? day.assigned.filter((p) => p !== cleanName)
      : [...day.assigned, cleanName],
  };
};

export const collectStaffCalendarMonthKeys = (
  days: SavedQcScheduleDay[],
  staffDutyCells?: Record<string, string>,
): string[] => {
  const keys = new Set<string>();
  const addDate = (dateStr: string) => {
    const ym = dateStr.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) keys.add(ym);
  };
  days.forEach((d) => addDate(d.date));
  if (staffDutyCells) {
    Object.keys(staffDutyCells).forEach(addDate);
  }
  return Array.from(keys).sort((a, b) => a.localeCompare(b));
};

export interface ComputeFrontlineImpactInput {
  dates: string[];
  rows: ParsedDutyRow[];
  frontlineStaff: string[];
  draftDays?: SavedQcScheduleDay[];
  overallThreshold?: number;
  sectionThresholds?: Record<string, number>;
  defaultSectionThreshold?: number;
}

const evaluateAlertLevel = (
  remaining: number,
  threshold: number,
  gtDrawn: number,
  isSkipped: boolean,
): FrontlineAlertLevel => {
  if (isSkipped) return 'ok';
  if (threshold > 0) {
    if (remaining < threshold) return 'critical';
    if (remaining === threshold) return 'warn';
    return 'ok';
  }
  if (remaining === 0 && gtDrawn > 0) return 'critical';
  return 'ok';
};

/**
 * Computes daily strict-blank duty headcount before/after MGPS Gas Test (GT) assignment,
 * broken down overall and by Section, to evaluate GT impact on frontline operations.
 */
export const computeFrontlineImpact = ({
  dates,
  rows,
  frontlineStaff,
  draftDays = [],
  overallThreshold = 2,
  sectionThresholds = {},
  defaultSectionThreshold = 1,
}: ComputeFrontlineImpactInput): FrontlineImpactSummary => {
  const frontlineSet = new Set(frontlineStaff);
  const selectedRows = rows.filter((r) => frontlineSet.has(r.name));
  const draftMap = new Map(draftDays.map((d) => [d.date, d]));

  const hasAnySection = selectedRows.some((r) => Boolean(r.section?.trim()));
  const getRowSection = (row: ParsedDutyRow): string =>
    row.section?.trim() || UNASSIGNED_SECTION_LABEL;

  const sections: string[] = [];
  const sectionStaffCounts: Record<string, number> = {};
  const rowsBySection: Record<string, ParsedDutyRow[]> = {};

  if (hasAnySection) {
    selectedRows.forEach((row) => {
      const sec = getRowSection(row);
      if (!rowsBySection[sec]) {
        rowsBySection[sec] = [];
        sections.push(sec);
      }
      rowsBySection[sec].push(row);
      sectionStaffCounts[sec] = (sectionStaffCounts[sec] || 0) + 1;
    });
  }

  const computePoolStat = (
    poolRows: ParsedDutyRow[],
    date: string,
    gtAssignedSet: Set<string>,
    threshold: number,
    isSkipped: boolean,
  ): FrontlinePoolStat => {
    let blankBeforeGt = 0;
    let gtDrawn = 0;
    let gtAssignedInPool = 0;
    const blankRemainingNames: string[] = [];
    const gtDrawnNames: string[] = [];

    for (const row of poolRows) {
      const hasCell = date in row.cells;
      const isBlank = hasCell && row.cells[date] === '';
      const isGt = gtAssignedSet.has(row.name);
      if (isGt) gtAssignedInPool += 1;

      if (isBlank) {
        blankBeforeGt += 1;
        if (isGt) {
          gtDrawn += 1;
          gtDrawnNames.push(row.name);
        } else {
          blankRemainingNames.push(row.name);
        }
      }
    }

    const blankAfterGt = blankBeforeGt - gtDrawn;
    const alertLevel = evaluateAlertLevel(blankAfterGt, threshold, gtDrawn, isSkipped);

    return {
      totalStaff: poolRows.length,
      blankBeforeGt,
      gtDrawn,
      blankAfterGt,
      gtAssignedInPool,
      blankRemainingNames,
      gtDrawnNames,
      alertLevel,
    };
  };

  let minOverallAfterGt: { date: string; value: number } | null = null;
  const sectionMinAfterGt: Record<string, { date: string; value: number } | null> = {};
  sections.forEach((s) => {
    sectionMinAfterGt[s] = null;
  });

  let alertDayCount = 0;
  let impactedDayCount = 0;

  const days: FrontlineImpactDay[] = dates.map((date) => {
    const draftDay = draftMap.get(date);
    const isSkipped = Boolean(draftDay && draftDay.required <= 0);
    const isScheduled = Boolean(draftDay && draftDay.required > 0);
    const gtAssignedSet = new Set<string>(isScheduled && draftDay ? draftDay.assigned : []);

    const overall = computePoolStat(
      selectedRows,
      date,
      gtAssignedSet,
      Math.max(0, overallThreshold),
      isSkipped,
    );

    const bySection: Record<string, FrontlinePoolStat> = {};
    let anySectionAlert = false;
    sections.forEach((sec) => {
      const secThreshold =
        sec in sectionThresholds
          ? Math.max(0, sectionThresholds[sec])
          : Math.max(0, defaultSectionThreshold);
      const stat = computePoolStat(rowsBySection[sec] || [], date, gtAssignedSet, secThreshold, isSkipped);
      bySection[sec] = stat;
      if (stat.alertLevel !== 'ok') anySectionAlert = true;
      if (!isSkipped) {
        const prev = sectionMinAfterGt[sec];
        if (!prev || stat.blankAfterGt < prev.value) {
          sectionMinAfterGt[sec] = { date, value: stat.blankAfterGt };
        }
      }
    });

    const hasAlert = !isSkipped && (overall.alertLevel !== 'ok' || anySectionAlert);
    if (hasAlert) alertDayCount += 1;
    if (overall.gtDrawn > 0) impactedDayCount += 1;
    if (!isSkipped && (!minOverallAfterGt || overall.blankAfterGt < minOverallAfterGt.value)) {
      minOverallAfterGt = { date, value: overall.blankAfterGt };
    }

    return {
      date,
      isScheduled,
      isSkipped,
      totalGtAssigned: gtAssignedSet.size,
      overall,
      bySection,
      hasAlert,
    };
  });

  return {
    sections,
    totalFrontlineStaff: selectedRows.length,
    sectionStaffCounts,
    days,
    minOverallAfterGt,
    sectionMinAfterGt,
    alertDayCount,
    impactedDayCount,
  };
};
