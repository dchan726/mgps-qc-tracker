import { GAS_KEYS, SCHEDULE_STATUS_MAP, getGasConfig, getStatusConfig } from '../config/constants';
import type { QcPerformanceRow, QcTestCriteriaByGas, SavedQcSchedule, TuItem } from '../types/qc';
import { cleanSupplyZone, sanitizeItem } from './normalizers';
import {
  DEFAULT_HTM0201_CRITERIA,
  formatCylinderResultsSummary,
  formatTestResultsSummary,
} from './qcCriteria';
import { formatDateWithWeekday } from './rosterScheduler';
import { evaluateItemSchedule } from './schedule';

const triggerFileDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const exportItemsToCsv = (
  data: TuItem[],
  qcCriteria: QcTestCriteriaByGas = DEFAULT_HTM0201_CRITERIA,
): void => {
  const headers = [
    'Floor/Location',
    'Supply AVSU Zone',
    'Gas Type',
    'Full Test',
    'Cylinder Test',
    'SoA Item Code',
    'Facility Description',
    'Terminal Unit (TU) / NIST No.',
    'NIST Connector No.',
    'QC Status',
    'QC Test Results',
    'Cylinder Test Results',
    'Target Date',
    'Schedule Status',
    'Delay Days',
    'QC Remark / Defect Notes',
    'Inspected By',
    'Inspected At',
    'Source PDF File',
    'Last Updated',
  ];

  const rows = data.map((d) => {
    const sched = evaluateItemSchedule(d);
    const testSummary = formatTestResultsSummary(d, qcCriteria);
    const cylSummary = formatCylinderResultsSummary(d, qcCriteria);
    return [
      `"${d.floor || ''}"`,
      `"${cleanSupplyZone(d.supply, d.tuNo)}"`,
      `"${d.gasType || ''}"`,
      `"${d.isFullTest ? '是' : '否'}"`,
      `"${d.isCylinderTest ? '是' : '否'}"`,
      `"${d.soaItem || ''}"`,
      `"${d.facility || ''}"`,
      `"${d.tuNo || ''}"`,
      `"${d.nistNo || ''}"`,
      `"${getStatusConfig(d.status).label}"`,
      `"${testSummary.replace(/"/g, '""')}"`,
      `"${cylSummary.replace(/"/g, '""')}"`,
      `"${d.targetDate || ''}"`,
      `"${SCHEDULE_STATUS_MAP[sched.status].label}"`,
      String(sched.delayDays),
      `"${(d.remark || '').replace(/"/g, '""')}"`,
      `"${(d.inspectedBy || '').replace(/"/g, '""')}"`,
      `"${d.inspectedAt ? new Date(d.inspectedAt).toLocaleString('zh-HK') : ''}"`,
      `"${d.fileName || ''}"`,
      `"${d.updatedAt ? new Date(d.updatedAt).toLocaleString('zh-HK') : ''}"`,
    ];
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, `MGPS_TU_QC_Report_${new Date().toISOString().slice(0, 10)}.csv`);
};

export const exportQcStatsToCsv = (rows: QcPerformanceRow[]): void => {
  const gasKeySet = new Set<string>();
  rows.forEach((r) => {
    Object.keys(r.gasCounts || {}).forEach((k) => {
      if ((r.gasCounts[k] || 0) > 0) gasKeySet.add(k);
    });
  });
  const knownSet = new Set<string>(GAS_KEYS);
  const orderedGases = [
    ...GAS_KEYS.filter((k) => gasKeySet.has(k)),
    ...Array.from(gasKeySet)
      .filter((k) => !knownSet.has(k))
      .sort(),
  ];

  const headers = [
    'QC Inspector',
    'Inspected TU Total',
    'Completed',
    'Defect',
    ...orderedGases.map((g) => getGasConfig(g).name),
    'Work Days',
    'Avg TU / Day',
    'Last Inspected At',
  ];

  const csvRows = rows.map((r) => [
    `"${r.inspector.replace(/"/g, '""')}"`,
    String(r.inspectedTotal),
    String(r.completed),
    String(r.defect),
    ...orderedGases.map((g) => String(r.gasCounts?.[g] || 0)),
    String(r.workDays),
    String(r.avgPerDay),
    `"${r.lastInspectedAt ? new Date(r.lastInspectedAt).toLocaleString('zh-HK') : ''}"`,
  ]);

  const csvContent =
    '\uFEFF' + [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, `MGPS_QC_Stats_${new Date().toISOString().slice(0, 10)}.csv`);
};

export const exportScheduleToCsv = (
  schedule: Pick<SavedQcSchedule, 'title' | 'startDate' | 'endDate' | 'days'>,
): void => {
  const headers = ['Date', 'Weekday', 'Required QC', 'Assigned QC', 'Status'];
  const csvRows = schedule.days.map((d) => {
    const label = formatDateWithWeekday(d.date);
    const weekdayMatch = /\(([^)]+)\)/.exec(label);
    const weekday = weekdayMatch ? weekdayMatch[1] : '';
    const status =
      d.required <= 0
        ? '跳過'
        : d.assigned.length >= d.required
          ? '已排滿'
          : `缺 ${d.required - d.assigned.length} 人`;
    return [
      `"${d.date}"`,
      `"${weekday}"`,
      String(d.required),
      `"${d.assigned.join('、').replace(/"/g, '""')}"`,
      `"${status}"`,
    ];
  });

  const csvContent =
    '\uFEFF' + [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const suffix = schedule.startDate && schedule.endDate
    ? `${schedule.startDate}_${schedule.endDate}`
    : new Date().toISOString().slice(0, 10);
  triggerFileDownload(blob, `MGPS_QC_Schedule_${suffix}.csv`);
};

export const exportBackupToJson = (data: TuItem[]): void => {
  const payload = {
    app: 'MGPS_TU_QC_Tracker',
    version: 'v8',
    exportedAt: new Date().toISOString(),
    count: data.length,
    items: data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const ts = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  triggerFileDownload(blob, `MGPS_QC_Backup_${ts}.json`);
};

export const parseBackupJsonText = (
  text: string,
): { items: TuItem[]; error?: undefined } | { items?: undefined; error: string } => {
  try {
    const parsed: unknown = JSON.parse(text);
    const rawItems = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : null;

    if (!rawItems) {
      return { error: '備份檔格式無效：找不到點位清單' };
    }

    const sanitized = rawItems
      .map(sanitizeItem)
      .filter((item): item is TuItem => item !== null);

    if (sanitized.length === 0) {
      return { error: '備份檔中沒有有效的點位資料' };
    }

    return { items: sanitized };
  } catch {
    return { error: '讀取 JSON 備份檔失敗，請確認檔案未損毀' };
  }
};
