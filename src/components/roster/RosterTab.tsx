import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileSpreadsheet,
  List,
  Lock,
  LockOpen,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { ROSTER_PREFS_STORAGE_KEY } from '../../config/constants';
import {
  GoogleSheetRosterError,
  fetchGoogleSheetRoster,
  fetchGoogleSheetTabs,
} from '../../services/googleSheetRoster';
import type {
  RosterContinuityMode,
  SavedQcSchedule,
  SavedQcScheduleDay,
  TuItem,
} from '../../types/qc';
import { exportScheduleToCsv } from '../../utils/exporters';
import {
  getHkHolidayCacheMeta,
  getHkPublicHolidayName,
  isHkRedDay,
  syncHkPublicHolidays,
} from '../../utils/hkHolidays';
import {
  computeFairnessSummary,
  computeFrontlineImpact,
  computeHistoricalWorkDaysMap,
  formatDateWithWeekday,
  formatScheduleAsShareText,
  generateFairSchedule,
  gridToTsv,
  inferDefaultAvailableCodes,
  inferYearMonthFromSheetName,
  isWeekendDate,
  parseDutyRosterText,
  type FrontlineImpactDay,
} from '../../utils/rosterScheduler';
import { FrontlineImpactView } from './FrontlineImpactView';
import { ScheduleCalendarView } from './ScheduleCalendarView';
import { StaffDutyCalendarView } from './StaffDutyCalendarView';

interface RosterTabProps {
  canManageRoster: boolean;
  actorName: string;
  activeInspector: string;
  items: TuItem[];
  qcInspectors: string[];
  savedSchedules: SavedQcSchedule[];
  onSaveSchedule: (schedule: SavedQcSchedule) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
  onPostToHandover: (content: string) => Promise<boolean>;
  onNotify: (msg: string, type?: 'info' | 'success' | 'error') => void;
}

interface StoredRosterPrefs {
  version?: number;
  availableCodes?: string[];
  selectedStaff?: string[];
  referenceYear?: number;
  referenceMonthNum?: string;
  dateOrder?: 'DM' | 'MD';
  continuityMode?: RosterContinuityMode;
  includeHistory?: boolean;
  skipWeekends?: boolean;
  skipRedDays?: boolean;
  ignoreAvailabilityCount?: boolean;
  scheduleViewMode?: 'list' | 'calendar' | 'staff' | 'impact';
  defaultDailyRequired?: number;
  googleSheetName?: string;
  googleSheetRange?: string;
  frontlineStaff?: string[];
  frontlineOverallMin?: number;
  frontlineSectionMins?: Record<string, number>;
}

const ROSTER_PREFS_VERSION = 2;

const loadRosterPrefs = (): StoredRosterPrefs => {
  try {
    const raw = localStorage.getItem(ROSTER_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredRosterPrefs;
      if (parsed && typeof parsed === 'object') {
        // Ignore legacy v1 availableCodes so blank-is-default takes effect cleanly
        if (parsed.version !== ROSTER_PREFS_VERSION) {
          return { ...parsed, availableCodes: undefined };
        }
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return {};
};

const saveRosterPrefs = (prefs: StoredRosterPrefs) => {
  try {
    localStorage.setItem(ROSTER_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
};

const getCurrentYear = (): number => new Date().getFullYear();

const getCurrentMonthNum = (): string => String(new Date().getMonth() + 1).padStart(2, '0');

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => ({
  value: String(idx + 1).padStart(2, '0'),
  label: `${idx + 1} 月`,
}));

const CONTINUITY_OPTIONS: Array<{ value: RosterContinuityMode; label: string }> = [
  { value: 'consecutive', label: '盡量連續排班（減少交接）' },
  { value: 'spread', label: '盡量分散輪替' },
  { value: 'none', label: '不限制' },
];

export function RosterTab({
  canManageRoster,
  actorName,
  activeInspector,
  items,
  qcInspectors,
  savedSchedules,
  onSaveSchedule,
  onDeleteSchedule,
  onPostToHandover,
  onNotify,
}: RosterTabProps) {
  const initialPrefs = useMemo(() => loadRosterPrefs(), []);

  // Admin editor states
  const [rawText, setRawText] = useState('');
  const [referenceYear, setReferenceYear] = useState<number>(
    () => initialPrefs.referenceYear || getCurrentYear(),
  );
  const [referenceMonthNum, setReferenceMonthNum] = useState<string>(
    () => initialPrefs.referenceMonthNum || getCurrentMonthNum(),
  );
  const [dateOrder, setDateOrder] = useState<'DM' | 'MD'>(initialPrefs.dateOrder || 'DM');
  const [availableCodes, setAvailableCodes] = useState<string[]>(
    initialPrefs.availableCodes || [],
  );
  const [selectedStaff, setSelectedStaff] = useState<string[]>(initialPrefs.selectedStaff || []);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [defaultDailyRequired, setDefaultDailyRequired] = useState<number>(
    initialPrefs.defaultDailyRequired ?? 1,
  );
  const [continuityMode, setContinuityMode] = useState<RosterContinuityMode>(
    initialPrefs.continuityMode || 'consecutive',
  );
  const [includeHistory, setIncludeHistory] = useState<boolean>(
    initialPrefs.includeHistory ?? false,
  );
  const [skipWeekends, setSkipWeekends] = useState<boolean>(
    initialPrefs.skipWeekends ?? false,
  );
  const [skipRedDays, setSkipRedDays] = useState<boolean>(initialPrefs.skipRedDays ?? true);
  const [ignoreAvailabilityCount, setIgnoreAvailabilityCount] = useState<boolean>(
    initialPrefs.ignoreAvailabilityCount ?? true,
  );
  const [scheduleViewMode, setScheduleViewMode] = useState<
    'list' | 'calendar' | 'staff' | 'impact'
  >(initialPrefs.scheduleViewMode || 'list');
  const [showAvailableCodes, setShowAvailableCodes] = useState(false);
  const [selectedDutyStaff, setSelectedDutyStaff] = useState('');
  const [frontlineStaff, setFrontlineStaff] = useState<string[]>(
    initialPrefs.frontlineStaff || [],
  );
  const [frontlineOverallMin, setFrontlineOverallMin] = useState<number>(
    initialPrefs.frontlineOverallMin ?? 2,
  );
  const [frontlineSectionMins, setFrontlineSectionMins] = useState<Record<string, number>>(
    initialPrefs.frontlineSectionMins || {},
  );
  const [showPreScheduleImpact, setShowPreScheduleImpact] = useState(false);
  const [holidayVersion, setHolidayVersion] = useState(0);
  const [isSyncingHolidays, setIsSyncingHolidays] = useState(false);

  // Google Sheet direct sync states (Admin)
  const [googleSheets, setGoogleSheets] = useState<string[]>([]);
  const [googleSheetTitle, setGoogleSheetTitle] = useState('');
  const [selectedSheetName, setSelectedSheetName] = useState<string>(
    () => initialPrefs.googleSheetName || '',
  );
  const [googleSheetRange, setGoogleSheetRange] = useState<string>(
    () => initialPrefs.googleSheetRange || '',
  );
  const [googleSheetStatus, setGoogleSheetStatus] = useState<
    'idle' | 'loading_tabs' | 'ready' | 'unconfigured' | 'error'
  >('idle');
  const [googleSheetError, setGoogleSheetError] = useState('');
  const [isPullingSheet, setIsPullingSheet] = useState(false);
  const [lastSheetSync, setLastSheetSync] = useState<{ sheet: string; syncedAt: string } | null>(
    null,
  );
  const [showManualImport, setShowManualImport] = useState(false);

  const yearOptions = useMemo(() => {
    const base = getCurrentYear();
    const list: number[] = [];
    for (let y = base - 2; y <= base + 3; y++) list.push(y);
    if (!list.includes(referenceYear)) list.push(referenceYear);
    return list.sort((a, b) => a - b);
  }, [referenceYear]);

  const referenceMonth = `${referenceYear}-${referenceMonthNum}`;

  // Draft schedule state
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [draftDays, setDraftDays] = useState<SavedQcScheduleDay[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // QC read-only selected schedule
  const [selectedViewScheduleId, setSelectedViewScheduleId] = useState<string>(
    savedSchedules[0]?.id || '',
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-sync latest official HK public holidays from 1823.gov.hk (cached 7 days)
  useEffect(() => {
    let active = true;
    void syncHkPublicHolidays(false).then((res) => {
      if (active && res.updated) {
        setHolidayVersion((v) => v + 1);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const applyInferredSheetMonth = useCallback((sheetName: string) => {
    const inferred = inferYearMonthFromSheetName(sheetName);
    if (!inferred) return;
    if (inferred.year) setReferenceYear(inferred.year);
    if (inferred.month) setReferenceMonthNum(inferred.month);
  }, []);

  const loadGoogleSheetTabs = useCallback(
    async (notifyOnFeedback: boolean) => {
      if (!canManageRoster) return;
      setGoogleSheetStatus('loading_tabs');
      setGoogleSheetError('');
      try {
        const res = await fetchGoogleSheetTabs();
        setGoogleSheets(res.sheets);
        setGoogleSheetTitle(res.spreadsheetTitle);
        setGoogleSheetStatus('ready');

        setSelectedSheetName((prev) => {
          if (prev && res.sheets.includes(prev)) return prev;
          const nowYear = getCurrentYear();
          const nowMonth = getCurrentMonthNum();
          const matchedCurrent = res.sheets.find((name) => {
            const ym = inferYearMonthFromSheetName(name);
            return ym?.month === nowMonth && (!ym.year || ym.year === nowYear);
          });
          const next = matchedCurrent || res.sheets[0] || '';
          if (next) applyInferredSheetMonth(next);
          return next;
        });

        if (notifyOnFeedback) {
          onNotify(`已載入 ${res.sheets.length} 個工作表分頁`, 'success');
        }
      } catch (err) {
        if (
          err instanceof GoogleSheetRosterError &&
          (err.code === 'not_configured' || err.code === 'invalid_config')
        ) {
          setGoogleSheetStatus('unconfigured');
          setGoogleSheetError('');
          if (notifyOnFeedback) {
            onNotify(err.message, 'error');
          }
          return;
        }
        const msg = err instanceof Error ? err.message : '無法載入 Google Sheet 分頁';
        setGoogleSheetStatus('error');
        setGoogleSheetError(msg);
        if (notifyOnFeedback) {
          onNotify(msg, 'error');
        }
      }
    },
    [applyInferredSheetMonth, canManageRoster, onNotify],
  );

  // Auto-load Google Sheet tab list when Admin opens RosterTab
  useEffect(() => {
    if (!canManageRoster) return;
    void loadGoogleSheetTabs(false);
  }, [canManageRoster, loadGoogleSheetTabs]);

  const handleSelectSheetName = (nextName: string) => {
    setSelectedSheetName(nextName);
    applyInferredSheetMonth(nextName);
  };

  const handlePullGoogleSheet = async () => {
    if (isPullingSheet) return;
    const sheet = selectedSheetName.trim();
    if (!sheet) {
      onNotify('請先選擇工作表分頁', 'error');
      return;
    }

    setIsPullingSheet(true);
    setGoogleSheetError('');
    try {
      const res = await fetchGoogleSheetRoster(sheet, googleSheetRange.trim());
      applyInferredSheetMonth(res.sheet);
      const tsv = gridToTsv(res.rows);
      if (!tsv) {
        onNotify(`工作表「${res.sheet}」沒有可讀取資料`, 'error');
        return;
      }

      lastParsedSigRef.current = '';
      setRawText(tsv);
      const d = new Date(res.fetchedAt);
      const syncedAt = Number.isNaN(d.getTime())
        ? ''
        : d.toLocaleTimeString('zh-Hant', { hour: '2-digit', minute: '2-digit', hour12: false });
      setLastSheetSync({ sheet: res.sheet, syncedAt });
      onNotify(`已提取「${res.sheet}」更表`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '提取 Google Sheet 失敗';
      setGoogleSheetError(msg);
      onNotify(msg, 'error');
    } finally {
      setIsPullingSheet(false);
    }
  };

  const holidayMeta = useMemo(() => {
    void holidayVersion;
    return getHkHolidayCacheMeta();
  }, [holidayVersion]);

  const handleManualSyncHolidays = async () => {
    if (isSyncingHolidays) return;
    setIsSyncingHolidays(true);
    try {
      const res = await syncHkPublicHolidays(true);
      setHolidayVersion((v) => v + 1);
      if (res.updated) {
        const range =
          res.years.length > 0 ? `${res.years[0]}–${res.years[res.years.length - 1]}` : '';
        onNotify(`已從 1823.gov.hk 更新香港公眾假期（${range}，共 ${res.count} 天）`, 'success');
      } else {
        onNotify(`從 1823.gov.hk 更新香港假期失敗（${res.error || '網路錯誤'}）`, 'error');
      }
    } finally {
      setIsSyncingHolidays(false);
    }
  };

  useEffect(() => {
    if (
      savedSchedules.length > 0 &&
      !savedSchedules.some((s) => s.id === selectedViewScheduleId)
    ) {
      setSelectedViewScheduleId(savedSchedules[0].id);
    }
  }, [savedSchedules, selectedViewScheduleId]);

  const parsed = useMemo(
    () => parseDutyRosterText(rawText, { referenceMonth, dateOrder }),
    [rawText, referenceMonth, dateOrder],
  );

  // Sync detected codes, staff, and date range when a new roster is pasted
  const lastParsedSigRef = useRef('');
  useEffect(() => {
    if (parsed.dates.length === 0 || parsed.rows.length === 0) return;
    const sig = `${parsed.dates.join(',')}|${parsed.rows.map((r) => r.name).join(',')}`;
    if (sig === lastParsedSigRef.current) return;
    lastParsedSigRef.current = sig;

    const prefs = loadRosterPrefs();
    const inferredCodes = inferDefaultAvailableCodes(parsed.uniqueCodes);
    const savedValidCodes = (prefs.availableCodes || []).filter((c) =>
      parsed.uniqueCodes.includes(c),
    );
    setAvailableCodes(savedValidCodes.length > 0 ? savedValidCodes : inferredCodes);

    const parsedNames = parsed.rows.map((r) => r.name);
    const savedValidStaff = (prefs.selectedStaff || []).filter((n) => parsedNames.includes(n));
    if (savedValidStaff.length > 0) {
      setSelectedStaff(savedValidStaff);
    } else if (qcInspectors.length > 0) {
      const rosterLowerSet = new Set(qcInspectors.map((n) => n.trim().toLowerCase()));
      const matched = parsedNames.filter((n) => rosterLowerSet.has(n.trim().toLowerCase()));
      setSelectedStaff(matched.length > 0 ? matched : parsedNames);
    } else {
      setSelectedStaff(parsedNames);
    }

    const savedValidFrontline = (prefs.frontlineStaff || []).filter((n) =>
      parsedNames.includes(n),
    );
    setFrontlineStaff(savedValidFrontline.length > 0 ? savedValidFrontline : parsedNames);

    setStartDate(parsed.dates[0]);
    setEndDate(parsed.dates[parsed.dates.length - 1]);
    setScheduleTitle(`${parsed.dates[0]} ~ ${parsed.dates[parsed.dates.length - 1]}`);
    setEditingScheduleId(null);
  }, [parsed, qcInspectors]);

  // Persist lightweight preferences
  useEffect(() => {
    saveRosterPrefs({
      version: ROSTER_PREFS_VERSION,
      availableCodes,
      selectedStaff,
      referenceYear,
      referenceMonthNum,
      dateOrder,
      continuityMode,
      includeHistory,
      skipWeekends,
      skipRedDays,
      ignoreAvailabilityCount,
      scheduleViewMode,
      defaultDailyRequired,
      googleSheetName: selectedSheetName,
      googleSheetRange,
      frontlineStaff,
      frontlineOverallMin,
      frontlineSectionMins,
    });
  }, [
    availableCodes,
    selectedStaff,
    referenceYear,
    referenceMonthNum,
    dateOrder,
    continuityMode,
    includeHistory,
    skipWeekends,
    skipRedDays,
    ignoreAvailabilityCount,
    scheduleViewMode,
    defaultDailyRequired,
    selectedSheetName,
    googleSheetRange,
    frontlineStaff,
    frontlineOverallMin,
    frontlineSectionMins,
  ]);

  const historicalDaysMap = useMemo(
    () => computeHistoricalWorkDaysMap(items, savedSchedules, editingScheduleId || undefined),
    [items, savedSchedules, editingScheduleId],
  );

  const availableCodeSet = useMemo(() => new Set(availableCodes), [availableCodes]);

  const availabilityMatrix = useMemo(() => {
    const matrix: Record<string, Record<string, boolean>> = {};
    parsed.rows.forEach((row) => {
      const map: Record<string, boolean> = {};
      parsed.dates.forEach((d) => {
        const val = row.cells[d] ?? '';
        map[d] = availableCodeSet.has(val);
      });
      matrix[row.name] = map;
    });
    return matrix;
  }, [parsed, availableCodeSet]);

  const rangedDates = useMemo(() => {
    if (parsed.dates.length === 0) return [];
    return parsed.dates.filter((d) => {
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });
  }, [parsed.dates, startDate, endDate]);

  const participatingStaff = useMemo(() => {
    if (parsed.rows.length > 0) {
      const parsedNames = parsed.rows.map((r) => r.name);
      return parsedNames.filter((n) => selectedStaff.includes(n));
    }
    // When viewing/editing a saved schedule without pasted sheet
    const set = new Set<string>(qcInspectors);
    draftDays.forEach((day) => day.assigned.forEach((p) => set.add(p)));
    return Array.from(set);
  }, [parsed.rows, selectedStaff, qcInspectors, draftDays]);

  const dutyCellsByStaff = useMemo(() => {
    const map: Record<string, Record<string, string>> = {};
    parsed.rows.forEach((row) => {
      map[row.name] = row.cells;
    });
    return map;
  }, [parsed.rows]);

  const staffDutyNames = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const add = (name: string) => {
      const clean = name.trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      list.push(clean);
    };
    participatingStaff.forEach(add);
    draftDays.forEach((day) => day.assigned.forEach(add));
    return list;
  }, [participatingStaff, draftDays]);

  const frontlineTargetDates = useMemo(
    () => (draftDays.length > 0 ? draftDays.map((d) => d.date) : rangedDates),
    [draftDays, rangedDates],
  );

  const frontlineSummary = useMemo(
    () =>
      computeFrontlineImpact({
        dates: frontlineTargetDates,
        rows: parsed.rows,
        frontlineStaff,
        draftDays,
        overallThreshold: frontlineOverallMin,
        sectionThresholds: frontlineSectionMins,
      }),
    [
      frontlineTargetDates,
      parsed.rows,
      frontlineStaff,
      draftDays,
      frontlineOverallMin,
      frontlineSectionMins,
    ],
  );

  const frontlineByDate = useMemo(() => {
    const map: Record<string, FrontlineImpactDay> = {};
    frontlineSummary.days.forEach((d) => {
      map[d.date] = d;
    });
    return map;
  }, [frontlineSummary.days]);

  const handleChangeSectionThreshold = (section: string, val: number) => {
    setFrontlineSectionMins((prev) => ({ ...prev, [section]: val }));
  };

  const availDaysCountMap = useMemo(() => {
    const counts: Record<string, number> = {};
    participatingStaff.forEach((name) => {
      counts[name] = draftDays.filter(
        (day) => day.required > 0 && Boolean(availabilityMatrix[name]?.[day.date]),
      ).length;
    });
    return counts;
  }, [participatingStaff, draftDays, availabilityMatrix]);

  const liveFairnessSummary = useMemo(
    () =>
      computeFairnessSummary(
        participatingStaff,
        draftDays,
        availDaysCountMap,
        historicalDaysMap,
        includeHistory,
      ),
    [participatingStaff, draftDays, availDaysCountMap, historicalDaysMap, includeHistory],
  );

  const shortfallDays = useMemo(
    () => draftDays.filter((d) => d.required > 0 && d.assigned.length < d.required),
    [draftDays],
  );

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRawText(String(reader.result || ''));
      onNotify(`已載入檔案 ${file.name}`, 'info');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleToggleCode = (code: string) => {
    setAvailableCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const handleToggleStaff = (name: string) => {
    setSelectedStaff((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
    );
  };

  const shouldSkipDate = (dateStr: string, skipWknd: boolean, skipRed: boolean): boolean =>
    (skipWknd && isWeekendDate(dateStr)) || (skipRed && isHkRedDay(dateStr));

  const handleAutoGenerate = (overrideDailyReq?: Record<string, number>) => {
    const targetDates = rangedDates.length > 0 ? rangedDates : draftDays.map((d) => d.date);
    if (targetDates.length === 0) {
      onNotify('請先貼上或匯入 Google Sheet 當值表', 'error');
      return;
    }
    if (participatingStaff.length === 0) {
      onNotify('請至少勾選一位參與排班的 QC 人員', 'error');
      return;
    }

    const existingDayMap = new Map(draftDays.map((d) => [d.date, d]));
    const dailyRequired: Record<string, number> = {};
    const lockedAssignments: Record<string, string[]> = {};

    targetDates.forEach((d) => {
      const existing = existingDayMap.get(d);
      const isLocked = Boolean(existing?.locked && existing.assigned.length > 0);
      if (overrideDailyReq && d in overrideDailyReq) {
        dailyRequired[d] = overrideDailyReq[d];
      } else if (shouldSkipDate(d, skipWeekends, skipRedDays) && !isLocked) {
        dailyRequired[d] = 0;
      } else if (existing) {
        dailyRequired[d] = existing.required;
      } else {
        dailyRequired[d] = defaultDailyRequired;
      }

      if (isLocked && existing) {
        lockedAssignments[d] = existing.assigned;
      }
    });

    const result = generateFairSchedule({
      dates: targetDates,
      staffNames: participatingStaff,
      availability: availabilityMatrix,
      dailyRequired,
      lockedAssignments,
      historicalDays: historicalDaysMap,
      includeHistory,
      ignoreAvailabilityCount,
      continuityMode,
    });

    setDraftDays(result.days);
    if (!scheduleTitle.trim()) {
      setScheduleTitle(`${targetDates[0]} ~ ${targetDates[targetDates.length - 1]}`);
    }

    if (result.shortfalls.length > 0) {
      onNotify(`已完成自動排班，但有 ${result.shortfalls.length} 天可用人數不足`, 'info');
    } else {
      onNotify('已完成公平自動排班', 'success');
    }
  };

  const applySkipRulesToDraft = (nextSkipWeekends: boolean, nextSkipRedDays: boolean) => {
    if (draftDays.length === 0) return;
    setDraftDays((prev) =>
      prev.map((d) => {
        if (d.locked) return d;
        const wasSkipped = shouldSkipDate(d.date, skipWeekends, skipRedDays);
        const nowSkipped = shouldSkipDate(d.date, nextSkipWeekends, nextSkipRedDays);
        if (nowSkipped) {
          return { ...d, required: 0, assigned: [] };
        }
        if (wasSkipped && !nowSkipped && d.required === 0) {
          return { ...d, required: defaultDailyRequired };
        }
        return d;
      }),
    );
  };

  const handleToggleSkipWeekends = (checked: boolean) => {
    setSkipWeekends(checked);
    applySkipRulesToDraft(checked, skipRedDays);
  };

  const handleToggleSkipRedDays = (checked: boolean) => {
    setSkipRedDays(checked);
    applySkipRulesToDraft(skipWeekends, checked);
  };

  const updateDay = (date: string, updater: (day: SavedQcScheduleDay) => SavedQcScheduleDay) => {
    setDraftDays((prev) => prev.map((d) => (d.date === date ? updater(d) : d)));
  };

  const buildCurrentSchedulePayload = (): SavedQcSchedule => {
    const nowIso = new Date().toISOString();
    const existing = editingScheduleId
      ? savedSchedules.find((s) => s.id === editingScheduleId)
      : null;
    const sortedDays = [...draftDays].sort((a, b) => a.date.localeCompare(b.date));
    const sDate = sortedDays[0]?.date || startDate;
    const eDate = sortedDays[sortedDays.length - 1]?.date || endDate;
    return {
      id: existing?.id || `SCH-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: scheduleTitle.trim() || `${sDate} ~ ${eDate}`,
      startDate: sDate,
      endDate: eDate,
      continuityMode,
      includeHistory,
      days: sortedDays,
      createdBy: existing?.createdBy || actorName || 'Admin',
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  };

  const handleSaveCurrentSchedule = async () => {
    if (draftDays.length === 0) return;
    const payload = buildCurrentSchedulePayload();
    await onSaveSchedule(payload);
    setEditingScheduleId(payload.id);
    onNotify('已儲存排班表（QC 可即時檢視）', 'success');
  };

  const handleCopyShareText = async (schedule: Pick<SavedQcSchedule, 'title' | 'days'>) => {
    const text = formatScheduleAsShareText(schedule);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('已複製排班純文字，可直接貼到 WhatsApp', 'success');
    } catch {
      onNotify('複製失敗，請手動選取複製', 'error');
    }
  };

  const handlePostScheduleToHandover = async () => {
    if (draftDays.length === 0) return;
    const text = formatScheduleAsShareText(buildCurrentSchedulePayload());
    const ok = await onPostToHandover(text);
    if (ok) {
      onNotify('已將排班表發佈至 QC 交接訊息版', 'success');
    }
  };

  const handleClearDraftSchedule = () => {
    setDraftDays([]);
    setEditingScheduleId(null);
    onNotify('已清除目前排班結果', 'info');
  };

  const handleLoadSavedSchedule = (sched: SavedQcSchedule) => {
    setEditingScheduleId(sched.id);
    setScheduleTitle(sched.title);
    setStartDate(sched.startDate);
    setEndDate(sched.endDate);
    setContinuityMode(sched.continuityMode);
    setIncludeHistory(sched.includeHistory);
    setDraftDays(sched.days.map((d) => ({ ...d, assigned: [...d.assigned] })));
    onNotify(`已載入班表「${sched.title}」`, 'info');
  };

  const currentViewSchedule = useMemo(
    () => savedSchedules.find((s) => s.id === selectedViewScheduleId) || savedSchedules[0] || null,
    [savedSchedules, selectedViewScheduleId],
  );

  const qcViewTally = useMemo(() => {
    if (!currentViewSchedule) return [];
    const map: Record<string, number> = {};
    currentViewSchedule.days.forEach((d) => {
      if (d.required <= 0) return;
      d.assigned.forEach((p) => {
        map[p] = (map[p] || 0) + 1;
      });
    });
    return Object.entries(map).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant'),
    );
  }, [currentViewSchedule]);

  // ==================== QC READ-ONLY VIEW ====================
  if (!canManageRoster) {
    const currentSchedule = currentViewSchedule;
    const qcTally = qcViewTally;

    return (
      <div className="space-y-4">
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-slate-800 text-base flex items-center space-x-2">
              <CalendarDays className="w-5 h-5 text-sky-600" />
              <span>QC 排班表</span>
            </h2>

            {savedSchedules.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-xs">
                  <button
                    type="button"
                    onClick={() => setScheduleViewMode('list')}
                    className={`flex items-center space-x-1 px-2.5 py-1 rounded-md font-semibold transition ${
                      scheduleViewMode !== 'calendar'
                        ? 'bg-white text-sky-700 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>清單</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleViewMode('calendar')}
                    className={`flex items-center space-x-1 px-2.5 py-1 rounded-md font-semibold transition ${
                      scheduleViewMode === 'calendar'
                        ? 'bg-white text-sky-700 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>月曆</span>
                  </button>
                </div>

                <select
                  value={currentSchedule?.id || ''}
                  onChange={(e) => setSelectedViewScheduleId(e.target.value)}
                  className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold outline-none"
                >
                  {savedSchedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>

                {currentSchedule && (
                  <button
                    type="button"
                    onClick={() => void handleCopyShareText(currentSchedule)}
                    className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>複製純文字</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {!currentSchedule ? (
            <div className="py-12 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              管理員尚未發佈排班表
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {scheduleViewMode === 'calendar' ? (
                <div className="lg:col-span-2">
                  <ScheduleCalendarView
                    days={currentSchedule.days}
                    editable={false}
                    activeInspector={activeInspector}
                  />
                </div>
              ) : (
                <div className="lg:col-span-2 overflow-x-auto custom-scrollbar border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="px-3 py-2.5 whitespace-nowrap">日期</th>
                      <th className="px-3 py-2.5 whitespace-nowrap text-center">需求人數</th>
                      <th className="px-3 py-2.5">負責 QC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {currentSchedule.days
                      .filter((d) => d.required > 0 || d.assigned.length > 0)
                      .map((day) => {
                        const isMine =
                          Boolean(activeInspector) && day.assigned.includes(activeInspector);
                        const holidayName = getHkPublicHolidayName(day.date);
                        const redDay = isHkRedDay(day.date);
                        return (
                          <tr
                            key={day.date}
                            className={isMine ? 'bg-sky-50/70' : 'hover:bg-slate-50'}
                          >
                            <td className="px-3 py-2.5 font-mono font-semibold whitespace-nowrap">
                              <div className="flex items-center space-x-1.5">
                                <span className={redDay ? 'text-rose-600' : 'text-slate-800'}>
                                  {formatDateWithWeekday(day.date)}
                                </span>
                                {holidayName && (
                                  <span className="font-sans text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 font-semibold">
                                    {holidayName}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center text-slate-600">
                              {day.required}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap gap-1.5">
                                {day.assigned.length === 0 ? (
                                  <span className="text-slate-400">未指派</span>
                                ) : (
                                  day.assigned.map((person) => {
                                    const mine = person === activeInspector;
                                    return (
                                      <span
                                        key={person}
                                        className={`px-2 py-0.5 rounded-full font-semibold border ${
                                          mine
                                            ? 'bg-sky-600 text-white border-sky-700'
                                            : 'bg-slate-100 text-slate-700 border-slate-200'
                                        }`}
                                      >
                                        {person}
                                        {mine ? '（我）' : ''}
                                      </span>
                                    );
                                  })
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              )}

              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3 h-fit">
                <div className="font-bold text-slate-700 text-xs flex items-center space-x-1.5">
                  <Users className="w-4 h-4 text-sky-600" />
                  <span>本輪排班日數統計</span>
                </div>
                <div className="space-y-1.5">
                  {qcTally.map(([name, cnt]) => {
                    const mine = name === activeInspector;
                    return (
                      <div
                        key={name}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                          mine
                            ? 'bg-sky-50 border-sky-300 font-bold text-sky-900'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <span>
                          {name}
                          {mine ? '（我）' : ''}
                        </span>
                        <span className="font-mono font-bold text-sky-700">{cnt} 天</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== ADMIN SCHEDULER WORKBENCH ====================
  return (
    <div className="space-y-5">
      {/* Step 1: Import Google Sheet Duty Roster */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-slate-800 text-base flex items-center space-x-2">
            <CalendarDays className="w-5 h-5 text-sky-600" />
            <span>QC 公平排班</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => void handleManualSyncHolidays()}
              disabled={isSyncingHolidays}
              title={
                holidayMeta.count > 0
                  ? `從 1823.gov.hk 更新香港公眾假期（已載入 ${holidayMeta.years[0]}–${holidayMeta.years[holidayMeta.years.length - 1]}，共 ${holidayMeta.count} 天）`
                  : '點擊從 1823.gov.hk 載入香港公眾假期'
              }
              className="flex items-center space-x-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncingHolidays ? 'animate-spin' : ''}`} />
              <span>
                {holidayMeta.years.length > 0
                  ? `香港假期 ${holidayMeta.years[0]}–${holidayMeta.years[holidayMeta.years.length - 1]}`
                  : '同步香港假期'}
              </span>
            </button>

            <label className="flex items-center space-x-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <span className="text-slate-500">年份:</span>
              <select
                value={referenceYear}
                onChange={(e) => setReferenceYear(Number(e.target.value))}
                className="bg-transparent font-mono font-semibold text-slate-700 outline-none cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y} 年
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center space-x-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
              <span className="text-slate-500">月份:</span>
              <select
                value={referenceMonthNum}
                onChange={(e) => setReferenceMonthNum(e.target.value)}
                className="bg-transparent font-mono font-semibold text-slate-700 outline-none cursor-pointer"
              >
                {MONTH_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setDateOrder('DM')}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition ${
                  dateOrder === 'DM' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-500'
                }`}
              >
                日/月
              </button>
              <button
                type="button"
                onClick={() => setDateOrder('MD')}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition ${
                  dateOrder === 'MD' ? 'bg-white text-sky-700 shadow-2xs' : 'text-slate-500'
                }`}
              >
                月/日
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={handleCsvUpload}
              className="hidden"
            />
          </div>
        </div>

        {/* Google Sheet Direct Sync Bar */}
        <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center space-x-1.5 font-bold text-emerald-800">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>{googleSheetTitle || 'Google Sheet'}</span>
              </span>

              {googleSheetStatus === 'unconfigured' ? (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-medium">
                  未設定 Google Sheet 連線
                </span>
              ) : (
                <>
                  <select
                    value={selectedSheetName}
                    onChange={(e) => handleSelectSheetName(e.target.value)}
                    disabled={googleSheetStatus === 'loading_tabs' || googleSheets.length === 0}
                    aria-label="工作表"
                    className="bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 min-w-[140px]"
                  >
                    {googleSheets.length === 0 ? (
                      <option value="">
                        {googleSheetStatus === 'loading_tabs' ? '載入分頁中...' : '無可用分頁'}
                      </option>
                    ) : (
                      googleSheets.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))
                    )}
                  </select>

                  <button
                    type="button"
                    onClick={() => void loadGoogleSheetTabs(true)}
                    disabled={googleSheetStatus === 'loading_tabs'}
                    title="重新整理分頁清單"
                    className="p-1.5 bg-white hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg transition disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        googleSheetStatus === 'loading_tabs' ? 'animate-spin' : ''
                      }`}
                    />
                  </button>

                  <input
                    type="text"
                    value={googleSheetRange}
                    onChange={(e) => setGoogleSheetRange(e.target.value)}
                    placeholder="範圍 A1:AF30"
                    aria-label="讀取範圍"
                    className="w-28 bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-700 outline-none focus:ring-2 focus:ring-emerald-500"
                  />

                  <button
                    type="button"
                    onClick={() => void handlePullGoogleSheet()}
                    disabled={
                      isPullingSheet ||
                      googleSheetStatus === 'loading_tabs' ||
                      !selectedSheetName
                    }
                    className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-2xs transition disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isPullingSheet ? 'animate-spin' : ''}`} />
                    <span>{isPullingSheet ? '提取中...' : '提取更表'}</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {lastSheetSync && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                  已同步 {lastSheetSync.sheet}
                  {lastSheetSync.syncedAt ? ` · ${lastSheetSync.syncedAt}` : ''}
                </span>
              )}

              <button
                type="button"
                onClick={() => setShowManualImport((v) => !v)}
                className="flex items-center space-x-1 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[11px] font-semibold transition"
              >
                <span>手動貼上 / CSV</span>
                {showManualImport ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {googleSheetError && (
            <div className="flex items-center space-x-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{googleSheetError}</span>
            </div>
          )}
        </div>

        {/* Collapsible Manual Paste / CSV Fallback */}
        {showManualImport && (
          <div className="space-y-2">
            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center space-x-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>上傳 CSV</span>
              </button>

              {rawText && (
                <button
                  type="button"
                  onClick={() => {
                    setRawText('');
                    setLastSheetSync(null);
                    lastParsedSigRef.current = '';
                  }}
                  className="px-2.5 py-1.5 text-slate-500 hover:text-rose-600 rounded-lg font-medium transition"
                >
                  清空
                </button>
              )}
            </div>

            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="貼上 TSV / CSV 更表內容..."
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-xs font-mono focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none resize-y"
            />
          </div>
        )}

        {parsed.warnings.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2 text-xs space-y-0.5">
            {parsed.warnings.map((w, idx) => (
              <div key={idx} className="flex items-center space-x-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Code & Staff Filters after parsing */}
        {parsed.dates.length > 0 && parsed.rows.length > 0 && (
          <div className="space-y-3 pt-1">
            {/* Available Codes (collapsed by default) */}
            <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAvailableCodes((v) => !v)}
                className="w-full px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-100/80 transition"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-700">
                    勾選代表「可排班」的代號（已辨識 {parsed.dates.length} 天）
                  </span>
                  <span className="text-[11px] text-slate-500">
                    已選 {availableCodes.length}/{parsed.uniqueCodes.length}
                  </span>
                  {!showAvailableCodes && availableCodes.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      {availableCodes.slice(0, 4).map((code) => (
                        <span
                          key={code || '__BLANK__'}
                          className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-semibold"
                        >
                          {code === '' ? '(空白)' : code}
                        </span>
                      ))}
                      {availableCodes.length > 4 && (
                        <span className="text-[10px] text-slate-500 font-semibold">
                          +{availableCodes.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {showAvailableCodes ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>

              {showAvailableCodes && (
                <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-200/80 flex flex-wrap gap-1.5">
                  {parsed.uniqueCodes.map((code) => {
                    const active = availableCodeSet.has(code);
                    return (
                      <button
                        key={code || '__BLANK__'}
                        type="button"
                        onClick={() => handleToggleCode(code)}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {code === '' ? '(空白)' : code}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Participating Staff */}
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-700">
                  勾選參與本次排班人員（{participatingStaff.length}/{parsed.rows.length}）
                </span>
                <div className="flex items-center space-x-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedStaff(parsed.rows.map((r) => r.name))}
                    className="text-sky-600 hover:underline font-medium"
                  >
                    全選
                  </button>
                  {qcInspectors.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const set = new Set(qcInspectors.map((n) => n.trim().toLowerCase()));
                        setSelectedStaff(
                          parsed.rows
                            .map((r) => r.name)
                            .filter((n) => set.has(n.trim().toLowerCase())),
                        );
                      }}
                      className="text-indigo-600 hover:underline font-medium"
                    >
                      僅系統 QC
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedStaff([])}
                    className="text-slate-500 hover:underline font-medium"
                  >
                    清除
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar">
                {parsed.rows.map((row) => {
                  const active = selectedStaff.includes(row.name);
                  return (
                    <button
                      key={row.name}
                      type="button"
                      onClick={() => handleToggleStaff(row.name)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                        active
                          ? 'bg-sky-600 text-white border-sky-700'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {row.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Step 2: Scheduling Controls */}
      {(parsed.dates.length > 0 || draftDays.length > 0) && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-slate-600 block">班表名稱</label>
              <input
                type="text"
                value={scheduleTitle}
                onChange={(e) => setScheduleTitle(e.target.value)}
                placeholder="例如：12月第3週 MGPS 排班"
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {parsed.dates.length > 0 && (
              <>
                <div className="space-y-1">
                  <label className="font-bold text-slate-600 block">起始日期</label>
                  <input
                    type="date"
                    value={startDate}
                    min={parsed.dates[0]}
                    max={parsed.dates[parsed.dates.length - 1]}
                    onChange={(e) => {
                      const next = e.target.value;
                      setStartDate(next);
                      if (endDate && next && next > endDate) {
                        setEndDate(next);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-600 block">結束日期</label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate || parsed.dates[0]}
                    max={parsed.dates[parsed.dates.length - 1]}
                    onChange={(e) => {
                      const next = e.target.value;
                      setEndDate(next);
                      if (startDate && next && next < startDate) {
                        setStartDate(next);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <label className="font-bold text-slate-600 block">預設每日需求人數</label>
              <input
                type="number"
                min={0}
                max={20}
                value={defaultDailyRequired}
                onChange={(e) =>
                  setDefaultDailyRequired(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-center outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-slate-600">排班偏好:</span>
                <div className="flex flex-wrap bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  {CONTINUITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setContinuityMode(opt.value)}
                      className={`px-2.5 py-1 rounded-md font-semibold transition ${
                        continuityMode === opt.value
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center space-x-1.5 cursor-pointer select-none bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={skipWeekends}
                  onChange={(e) => handleToggleSkipWeekends(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-sky-500"
                />
                <span>跳過週末</span>
              </label>

              <label
                className="flex items-center space-x-1.5 cursor-pointer select-none bg-rose-50/70 px-3 py-1.5 rounded-lg border border-rose-200 font-semibold text-rose-800"
                title="自動略過星期日及 1823.gov.hk 香港公眾假期"
              >
                <input
                  type="checkbox"
                  checked={skipRedDays}
                  onChange={(e) => handleToggleSkipRedDays(e.target.checked)}
                  className="rounded text-rose-600 focus:ring-rose-500"
                />
                <span>跳過紅日</span>
              </label>

              <label
                className="flex items-center space-x-1.5 cursor-pointer select-none bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 font-semibold text-slate-700"
                title="勾選後將絕對平分編更日數，不會因可出勤日子較多而被分配更多班次"
              >
                <input
                  type="checkbox"
                  checked={ignoreAvailabilityCount}
                  onChange={(e) => setIgnoreAvailabilityCount(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-sky-500"
                />
                <span>忽視可出勤日數</span>
              </label>

              <label className="flex items-center space-x-1.5 cursor-pointer select-none bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={includeHistory}
                  onChange={(e) => setIncludeHistory(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-sky-500"
                />
                <span>納入歷史累計工作日數</span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => handleAutoGenerate()}
              className="flex items-center space-x-1.5 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>一鍵自動公平排班</span>
            </button>
          </div>
        </div>
      )}

      {/* Pre-schedule Frontline Blank Duty Preview */}
      {parsed.dates.length > 0 && parsed.rows.length > 0 && draftDays.length === 0 && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowPreScheduleImpact((v) => !v)}
            className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 transition"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-bold text-slate-800 text-sm inline-flex items-center space-x-1.5">
                <ShieldAlert className="w-4 h-4 text-sky-600" />
                <span>前線空白人力分析</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                前線 {frontlineSummary.totalFrontlineStaff} 人
              </span>
              {frontlineSummary.minOverallAfterGt && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-mono font-semibold">
                  最低 {frontlineSummary.minOverallAfterGt.value} 人
                </span>
              )}
              {frontlineSummary.alertDayCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 font-semibold">
                  警戒 {frontlineSummary.alertDayCount} 天
                </span>
              )}
            </div>
            {showPreScheduleImpact ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showPreScheduleImpact && (
            <div className="px-5 pb-5 pt-2 border-t border-slate-100">
              <FrontlineImpactView
                rows={parsed.rows}
                frontlineStaff={frontlineStaff}
                onChangeFrontlineStaff={setFrontlineStaff}
                overallThreshold={frontlineOverallMin}
                onChangeOverallThreshold={setFrontlineOverallMin}
                sectionThresholds={frontlineSectionMins}
                onChangeSectionThreshold={handleChangeSectionThreshold}
                summary={frontlineSummary}
                hasSchedule={false}
              />
            </div>
          )}
        </div>
      )}

      {/* Step 3: Interactive Schedule Table + Fairness Summary */}
      {draftDays.length > 0 && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-bold text-slate-800 text-sm">
                排班結果與微調
                {editingScheduleId && (
                  <span className="ml-2 text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full font-semibold">
                    編輯已存班表
                  </span>
                )}
              </h3>

              <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('list')}
                  className={`flex items-center space-x-1 px-2.5 py-1 rounded-md font-semibold transition ${
                    scheduleViewMode === 'list'
                      ? 'bg-white text-sky-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>清單</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('calendar')}
                  className={`flex items-center space-x-1 px-2.5 py-1 rounded-md font-semibold transition ${
                    scheduleViewMode === 'calendar'
                      ? 'bg-white text-sky-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>月曆</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('staff')}
                  className={`flex items-center space-x-1 px-2.5 py-1 rounded-md font-semibold transition ${
                    scheduleViewMode === 'staff'
                      ? 'bg-white text-emerald-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>同事 Duty</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleViewMode('impact')}
                  className={`flex items-center space-x-1 px-2.5 py-1 rounded-md font-semibold transition ${
                    scheduleViewMode === 'impact'
                      ? 'bg-white text-rose-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>前線影響</span>
                  {parsed.rows.length > 0 && frontlineSummary.alertDayCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700 text-[10px] font-mono font-bold">
                      {frontlineSummary.alertDayCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => void handleSaveCurrentSchedule()}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold transition"
              >
                <Save className="w-3.5 h-3.5" />
                <span>儲存班表</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyShareText(buildCurrentSchedulePayload())}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>複製 WhatsApp 純文字</span>
              </button>

              <button
                type="button"
                onClick={() => void handlePostScheduleToHandover()}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg font-semibold transition"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>發佈至交接訊息版</span>
              </button>

              <button
                type="button"
                onClick={() => exportScheduleToCsv(buildCurrentSchedulePayload())}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>匯出 CSV</span>
              </button>

              <button
                type="button"
                onClick={handleClearDraftSchedule}
                title="清除目前排班結果（含手動指派與鎖定）"
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>一鍵清除</span>
              </button>
            </div>
          </div>

          {shortfallDays.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3.5 py-2.5 text-xs flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>
                有 <strong>{shortfallDays.length}</strong> 天可用當值人數少於需求：
                {shortfallDays.map((d) => d.date).join('、')}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Daily Schedule Editor (List, Calendar, Staff Duty, or Frontline Impact) */}
            {scheduleViewMode === 'impact' ? (
              <div className="lg:col-span-3">
                <FrontlineImpactView
                  rows={parsed.rows}
                  frontlineStaff={frontlineStaff}
                  onChangeFrontlineStaff={setFrontlineStaff}
                  overallThreshold={frontlineOverallMin}
                  onChangeOverallThreshold={setFrontlineOverallMin}
                  sectionThresholds={frontlineSectionMins}
                  onChangeSectionThreshold={handleChangeSectionThreshold}
                  summary={frontlineSummary}
                  hasSchedule={true}
                />
              </div>
            ) : scheduleViewMode === 'calendar' ? (
              <div className="lg:col-span-2">
                <ScheduleCalendarView
                  days={draftDays}
                  editable={true}
                  participatingStaff={participatingStaff}
                  availabilityMatrix={availabilityMatrix}
                  defaultDailyRequired={defaultDailyRequired}
                  frontlineByDate={parsed.rows.length > 0 ? frontlineByDate : undefined}
                  onUpdateDay={updateDay}
                />
              </div>
            ) : scheduleViewMode === 'staff' ? (
              <div className="lg:col-span-2">
                <StaffDutyCalendarView
                  days={draftDays}
                  staffNames={staffDutyNames}
                  selectedStaff={selectedDutyStaff}
                  onSelectStaff={setSelectedDutyStaff}
                  dutyCellsByStaff={dutyCellsByStaff}
                  availabilityMatrix={availabilityMatrix}
                  onUpdateDay={updateDay}
                />
              </div>
            ) : (
              <div className="lg:col-span-2 overflow-x-auto custom-scrollbar border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="px-3 py-2.5 whitespace-nowrap">日期</th>
                    <th className="px-2 py-2.5 whitespace-nowrap text-center">需求人數</th>
                    <th className="px-2 py-2.5 whitespace-nowrap">當日可出勤</th>
                    {parsed.rows.length > 0 && frontlineStaff.length > 0 && (
                      <th className="px-2 py-2.5 whitespace-nowrap text-center">前線剩餘</th>
                    )}
                    <th className="px-3 py-2.5">指派 QC</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">鎖定</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {draftDays.map((day) => {
                    const weekend = isWeekendDate(day.date);
                    const holidayName = getHkPublicHolidayName(day.date);
                    const redDay = isHkRedDay(day.date);
                    const availToday = participatingStaff.filter((s) =>
                      Boolean(availabilityMatrix[s]?.[day.date]),
                    );
                    const isShortfall = day.required > 0 && day.assigned.length < day.required;
                    const unassignedAvail = availToday.filter((s) => !day.assigned.includes(s));
                    const unassignedOther = participatingStaff.filter(
                      (s) => !availToday.includes(s) && !day.assigned.includes(s),
                    );

                    return (
                      <tr
                        key={day.date}
                        className={`${
                          day.required === 0
                            ? 'bg-slate-50/70 text-slate-400'
                            : isShortfall
                              ? 'bg-rose-50/40'
                              : redDay
                                ? 'bg-rose-50/25'
                                : weekend
                                  ? 'bg-amber-50/30'
                                  : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-2 font-mono font-semibold whitespace-nowrap">
                          <div className="flex items-center space-x-1.5">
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

                        <td className="px-2 py-2 whitespace-nowrap text-center">
                          <div className="inline-flex items-center border border-slate-300 rounded-lg bg-white overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                updateDay(day.date, (cur) => {
                                  const nextReq = Math.max(0, cur.required - 1);
                                  return {
                                    ...cur,
                                    required: nextReq,
                                    assigned: nextReq === 0 ? [] : cur.assigned,
                                  };
                                })
                              }
                              className="px-1.5 py-0.5 hover:bg-slate-100 text-slate-600 font-bold"
                            >
                              -
                            </button>
                            <span className="px-2 font-mono font-bold text-slate-800">
                              {day.required}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateDay(day.date, (cur) => ({
                                  ...cur,
                                  required: cur.required + 1,
                                }))
                              }
                              className="px-1.5 py-0.5 hover:bg-slate-100 text-slate-600 font-bold"
                            >
                              +
                            </button>
                          </div>
                        </td>

                        <td className="px-2 py-2 whitespace-nowrap text-[11px] text-slate-500">
                          {parsed.rows.length > 0 ? (
                            <span title={availToday.join('、')}>
                              {availToday.length} 人
                            </span>
                          ) : (
                            <span>—</span>
                          )}
                        </td>

                        {parsed.rows.length > 0 && frontlineStaff.length > 0 && (() => {
                          const fDay = frontlineByDate[day.date];
                          if (!fDay) {
                            return (
                              <td className="px-2 py-2 whitespace-nowrap text-center text-slate-400">
                                —
                              </td>
                            );
                          }
                          const tooltip = [
                            `整體前線 ${fDay.overall.blankBeforeGt}→${fDay.overall.blankAfterGt}`,
                            ...Object.entries(fDay.bySection).map(
                              ([sec, s]) => `${sec} ${s.blankBeforeGt}→${s.blankAfterGt}`,
                            ),
                          ].join(' | ');
                          return (
                            <td className="px-2 py-2 whitespace-nowrap text-center">
                              {day.required === 0 ? (
                                <span
                                  title={tooltip}
                                  className="font-mono text-[11px] text-slate-400"
                                >
                                  {fDay.overall.blankBeforeGt}
                                </span>
                              ) : (
                                <span
                                  title={tooltip}
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[11px] font-bold ${
                                    fDay.hasAlert || fDay.overall.alertLevel === 'critical'
                                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                                      : fDay.overall.alertLevel === 'warn'
                                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  }`}
                                >
                                  {fDay.overall.gtDrawn > 0
                                    ? `${fDay.overall.blankBeforeGt}→${fDay.overall.blankAfterGt}`
                                    : fDay.overall.blankAfterGt}
                                </span>
                              )}
                            </td>
                          );
                        })()}

                        <td className="px-3 py-2">
                          {day.required === 0 ? (
                            <span className="text-[11px] text-slate-400">跳過</span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {day.assigned.map((person) => (
                                <span
                                  key={person}
                                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-200 font-semibold"
                                >
                                  <span>{person}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateDay(day.date, (cur) => ({
                                        ...cur,
                                        assigned: cur.assigned.filter((p) => p !== person),
                                      }))
                                    }
                                    className="text-sky-600 hover:text-rose-600"
                                    title="移除"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}

                              {(unassignedAvail.length > 0 || unassignedOther.length > 0) && (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    const picked = e.target.value;
                                    if (!picked) return;
                                    updateDay(day.date, (cur) => ({
                                      ...cur,
                                      assigned: cur.assigned.includes(picked)
                                        ? cur.assigned
                                        : [...cur.assigned, picked],
                                    }));
                                  }}
                                  className="border border-slate-300 rounded-lg px-2 py-0.5 text-[11px] bg-white text-slate-600 outline-none"
                                >
                                  <option value="">+ 指派...</option>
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

                              {isShortfall && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold">
                                  缺 {day.required - day.assigned.length} 人
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-2 py-2 text-center">
                          {day.required > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDay(day.date, (cur) => ({ ...cur, locked: !cur.locked }))
                              }
                              title={day.locked ? '已鎖定（重排不覆蓋）' : '點擊鎖定此日人選'}
                              className={`p-1 rounded transition ${
                                day.locked
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'text-slate-300 hover:text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              {day.locked ? (
                                <Lock className="w-3.5 h-3.5" />
                              ) : (
                                <LockOpen className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}

            {/* Live Fairness Summary */}
            {scheduleViewMode !== 'impact' && (
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3 h-fit">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 text-xs flex items-center space-x-1.5">
                  <Users className="w-4 h-4 text-sky-600" />
                  <span>公平度統計</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  {includeHistory ? '含歷史累計' : '本次時段'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-2">QC</th>
                      {parsed.rows.length > 0 && (
                        <th className="py-1.5 px-1 text-right">可出勤</th>
                      )}
                      <th className="py-1.5 px-1 text-right">本次</th>
                      {includeHistory && (
                        <>
                          <th className="py-1.5 px-1 text-right">歷史</th>
                          <th className="py-1.5 px-1 text-right">合計</th>
                        </>
                      )}
                      <th className="py-1.5 pl-1 text-right">差值</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70">
                    {liveFairnessSummary.map((row) => (
                      <tr key={row.name}>
                        <td className="py-2 pr-2 font-bold text-slate-800">{row.name}</td>
                        {parsed.rows.length > 0 && (
                          <td className="py-2 px-1 text-right font-mono text-slate-500">
                            {row.availableDays}
                          </td>
                        )}
                        <td className="py-2 px-1 text-right font-mono font-bold text-sky-700">
                          {row.assignedDays}
                        </td>
                        {includeHistory && (
                          <>
                            <td className="py-2 px-1 text-right font-mono text-slate-500">
                              {row.historicalDays}
                            </td>
                            <td className="py-2 px-1 text-right font-mono font-bold text-slate-800">
                              {row.totalDays}
                            </td>
                          </>
                        )}
                        <td className="py-2 pl-1 text-right font-mono">
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              Math.abs(row.deltaFromAvg) <= 0.6
                                ? 'bg-emerald-100 text-emerald-700'
                                : row.deltaFromAvg > 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {row.deltaFromAvg > 0 ? `+${row.deltaFromAvg}` : row.deltaFromAvg}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      {/* Step 4: Saved Schedules History */}
      {savedSchedules.length > 0 && (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-slate-800 text-sm">
            已儲存排班表（{savedSchedules.length}）
          </h3>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {savedSchedules.map((sched) => {
              const activeDayCount = sched.days.filter((d) => d.required > 0).length;
              const isConfirming = confirmDeleteId === sched.id;
              return (
                <div
                  key={sched.id}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50"
                >
                  <div>
                    <div className="font-bold text-slate-800">{sched.title}</div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {sched.startDate} ~ {sched.endDate} · {activeDayCount} 天
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleLoadSavedSchedule(sched)}
                      className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 rounded-lg font-semibold transition"
                    >
                      載入微調
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyShareText(sched)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition"
                    >
                      複製文字
                    </button>
                    <button
                      type="button"
                      onClick={() => exportScheduleToCsv(sched)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition"
                    >
                      CSV
                    </button>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteSchedule(sched.id);
                            if (editingScheduleId === sched.id) setEditingScheduleId(null);
                            setConfirmDeleteId(null);
                            onNotify('已刪除排班表', 'info');
                          }}
                          className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold transition"
                        >
                          確認刪除
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg font-medium transition"
                        >
                          取消
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sched.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        title="刪除排班表"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
