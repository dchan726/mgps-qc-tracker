import { HK_HOLIDAYS_STORAGE_KEY } from '../config/constants';

export const HK_HOLIDAYS_SOURCE_URL = 'https://www.1823.gov.hk/common/ical/tc.json';
const HK_HOLIDAYS_PROXY_URL = '/api/hk-holidays';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Built-in offline fallback of official Hong Kong General Holidays (2025–2027).
 * Runtime lookups merge any newer holidays fetched automatically from 1823.gov.hk.
 */
export const FALLBACK_HK_PUBLIC_HOLIDAYS: Record<string, string> = {
  // 2025
  '2025-01-01': '一月一日',
  '2025-01-29': '農曆年初一',
  '2025-01-30': '農曆年初二',
  '2025-01-31': '農曆年初三',
  '2025-04-04': '清明節',
  '2025-04-18': '耶穌受難節',
  '2025-04-19': '耶穌受難節翌日',
  '2025-04-21': '復活節星期一',
  '2025-05-01': '勞動節',
  '2025-05-05': '佛誕',
  '2025-05-31': '端午節',
  '2025-07-01': '香港特別行政區成立紀念日',
  '2025-10-01': '國慶日',
  '2025-10-07': '中秋節翌日',
  '2025-10-29': '重陽節',
  '2025-12-25': '聖誕節',
  '2025-12-26': '聖誕節後第一個周日',

  // 2026
  '2026-01-01': '一月一日',
  '2026-02-17': '農曆年初一',
  '2026-02-18': '農曆年初二',
  '2026-02-19': '農曆年初三',
  '2026-04-03': '耶穌受難節',
  '2026-04-04': '耶穌受難節翌日',
  '2026-04-06': '清明節翌日',
  '2026-04-07': '復活節星期一翌日',
  '2026-05-01': '勞動節',
  '2026-05-25': '佛誕翌日',
  '2026-06-19': '端午節',
  '2026-07-01': '香港特別行政區成立紀念日',
  '2026-09-26': '中秋節翌日',
  '2026-10-01': '國慶日',
  '2026-10-19': '重陽節翌日',
  '2026-12-25': '聖誕節',
  '2026-12-26': '聖誕節後第一個周日',

  // 2027
  '2027-01-01': '一月一日',
  '2027-02-06': '農曆年初一',
  '2027-02-08': '農曆年初三',
  '2027-02-09': '農曆年初四',
  '2027-03-26': '耶穌受難節',
  '2027-03-27': '耶穌受難節翌日',
  '2027-03-29': '復活節星期一',
  '2027-04-05': '清明節',
  '2027-05-01': '勞動節',
  '2027-05-13': '佛誕',
  '2027-06-09': '端午節',
  '2027-07-01': '香港特別行政區成立紀念日',
  '2027-09-16': '中秋節翌日',
  '2027-10-01': '國慶日',
  '2027-10-08': '重陽節',
  '2027-12-25': '聖誕節',
  '2027-12-27': '聖誕節後第一個周日',
};

interface CachedHolidayStore {
  updatedAt: string;
  holidays: Record<string, string>;
}

const formatCompactDate = (raw: string): string | null => {
  const clean = String(raw || '').trim();
  const compact = /^(\d{4})(\d{2})(\d{2})/.exec(clean);
  if (compact) {
    return `${compact[1]}-${compact[2]}-${compact[3]}`;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  return null;
};

const addUtcDays = (isoDate: string, days: number): string => {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate(),
  ).padStart(2, '0')}`;
};

/**
 * Parses official 1823.gov.hk tc.json payload (handling optional UTF-8 BOM)
 * into a date map `{ 'YYYY-MM-DD': '節日名稱' }`.
 */
export const parse1823HolidayJson = (raw: unknown): Record<string, string> => {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    const stripped = raw.replace(/^\uFEFF/, '').trim();
    if (!stripped) return {};
    obj = JSON.parse(stripped);
  }

  if (!obj || typeof obj !== 'object') return {};
  const root = obj as Record<string, unknown>;

  // Support already-normalized `{ holidays: Record<string, string> }`
  if (root.holidays && typeof root.holidays === 'object' && !Array.isArray(root.holidays)) {
    const direct: Record<string, string> = {};
    Object.entries(root.holidays as Record<string, unknown>).forEach(([k, v]) => {
      const iso = formatCompactDate(k);
      const name = String(v || '').trim();
      if (iso && name) direct[iso] = name;
    });
    return direct;
  }

  const vcalendar = root.vcalendar;
  if (!Array.isArray(vcalendar)) return {};

  const map: Record<string, string> = {};
  for (const cal of vcalendar) {
    if (!cal || typeof cal !== 'object') continue;
    const events = (cal as Record<string, unknown>).vevent;
    if (!Array.isArray(events)) continue;

    for (const ev of events) {
      if (!ev || typeof ev !== 'object') continue;
      const e = ev as Record<string, unknown>;
      const summary = String(e.summary || '').trim();
      if (!summary) continue;

      const rawStart = Array.isArray(e.dtstart) ? String(e.dtstart[0] || '') : String(e.dtstart || '');
      const rawEnd = Array.isArray(e.dtend) ? String(e.dtend[0] || '') : String(e.dtend || '');
      const startIso = formatCompactDate(rawStart);
      if (!startIso) continue;

      const endIso = formatCompactDate(rawEnd);
      if (endIso && endIso > startIso) {
        let cur = startIso;
        let guard = 0;
        while (cur < endIso && guard < 14) {
          map[cur] = summary;
          cur = addUtcDays(cur, 1);
          guard += 1;
        }
      } else {
        map[startIso] = summary;
      }
    }
  }

  return map;
};

let activeHolidays: Record<string, string> = { ...FALLBACK_HK_PUBLIC_HOLIDAYS };
let cachedUpdatedAt: string | null = null;

const hydrateFromLocalStorage = () => {
  if (typeof localStorage === 'undefined') return;
  try {
    const saved = localStorage.getItem(HK_HOLIDAYS_STORAGE_KEY);
    if (!saved) return;
    const parsed = JSON.parse(saved) as CachedHolidayStore;
    if (parsed && parsed.holidays && typeof parsed.holidays === 'object') {
      activeHolidays = { ...FALLBACK_HK_PUBLIC_HOLIDAYS, ...parsed.holidays };
      cachedUpdatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null;
    }
  } catch {
    // ignore corrupted cache
  }
};

hydrateFromLocalStorage();

export const getHkHolidaysMap = (): Record<string, string> => activeHolidays;

export const getHkHolidayCacheMeta = (): {
  updatedAt: string | null;
  count: number;
  years: number[];
} => {
  const yearSet = new Set<number>();
  Object.keys(activeHolidays).forEach((d) => {
    const y = Number(d.slice(0, 4));
    if (y >= 2000) yearSet.add(y);
  });
  return {
    updatedAt: cachedUpdatedAt,
    count: Object.keys(activeHolidays).length,
    years: Array.from(yearSet).sort((a, b) => a - b),
  };
};

export interface SyncHkHolidaysResult {
  updated: boolean;
  count: number;
  years: number[];
  updatedAt: string | null;
  error?: string;
}

/**
 * Fetches latest Hong Kong Public Holidays from 1823.gov.hk (via same-origin /api/hk-holidays proxy,
 * with direct URL fallback), merges into runtime map, and caches in localStorage for 7 days.
 */
export const syncHkPublicHolidays = async (force = false): Promise<SyncHkHolidaysResult> => {
  if (!force && cachedUpdatedAt) {
    const age = Date.now() - new Date(cachedUpdatedAt).getTime();
    if (!Number.isNaN(age) && age < CACHE_TTL_MS) {
      const meta = getHkHolidayCacheMeta();
      return { updated: false, ...meta };
    }
  }

  const endpoints = [HK_HOLIDAYS_PROXY_URL, HK_HOLIDAYS_SOURCE_URL];
  let lastError = '無法連線至 1823.gov.hk';

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }
      const text = await res.text();
      const parsed = parse1823HolidayJson(text);
      const parsedCount = Object.keys(parsed).length;
      if (parsedCount === 0) {
        lastError = '假期資料格式無效';
        continue;
      }

      const nowIso = new Date().toISOString();
      activeHolidays = { ...FALLBACK_HK_PUBLIC_HOLIDAYS, ...parsed };
      cachedUpdatedAt = nowIso;

      if (typeof localStorage !== 'undefined') {
        try {
          const payload: CachedHolidayStore = { updatedAt: nowIso, holidays: parsed };
          localStorage.setItem(HK_HOLIDAYS_STORAGE_KEY, JSON.stringify(payload));
        } catch {
          // ignore quota error
        }
      }

      const meta = getHkHolidayCacheMeta();
      return { updated: true, ...meta };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  const meta = getHkHolidayCacheMeta();
  return { updated: false, ...meta, error: lastError };
};

export const getHkPublicHolidayName = (dateStr: string): string | null =>
  activeHolidays[dateStr] || null;

export const isHkPublicHoliday = (dateStr: string): boolean => dateStr in activeHolidays;

/**
 * Returns true if the date is a Hong Kong "Red Day" (紅日): Sunday or official HK Public Holiday.
 */
export const isHkRedDay = (dateStr: string): boolean => {
  if (isHkPublicHoliday(dateStr)) return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCDay() === 0;
};
