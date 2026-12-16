import {
  SCHEDULE_STATUS_MAP,
  STATUS_MAP,
  getGasConfig,
  getStatusConfig,
} from '../config/constants';
import type { GroupDimension, QcStatus, TuItem } from '../types/qc';
import { sanitizeTestResultsMap } from './qcCriteria';
import { evaluateItemSchedule } from './schedule';

/**
 * Safe sanitizer for data records (includes one-time CO2 classification fix).
 */
export const sanitizeItem = (item: unknown): TuItem | null => {
  if (!item || typeof item !== 'object') return null;
  const raw = item as Record<string, unknown>;
  const tuNo = String(raw.tuNo || '');
  const supply = String(raw.supply || '');
  const rawFloor = String(raw.floor || '').trim();
  const tuUpper = tuNo.toUpperCase();
  const supplyUpper = supply.toUpperCase();
  const rawGas = String(raw.gasType || 'OXY').toUpperCase();
  const gasType =
    tuUpper.includes('/CO2/') || supplyUpper.includes('/CO2/') || supplyUpper.includes('CO2')
      ? 'CO2'
      : rawGas;

  const rawStatus = String(raw.status || '');
  const status: QcStatus = rawStatus in STATUS_MAP ? (rawStatus as QcStatus) : 'Pending';

  // Preserve tower from rawFloor if tuNo/supply don't already encode a tower
  const explicitTower = String(raw.tower || '').trim();
  let preservedTower = explicitTower;
  if (!preservedTower && rawFloor) {
    const towerWithoutFloor = extractTower(supply, tuNo, '');
    if (towerWithoutFloor === '其他 / 未指定大樓') {
      const towerWithFloor = extractTower(supply, tuNo, rawFloor);
      if (towerWithFloor !== '其他 / 未指定大樓') {
        preservedTower = towerWithFloor;
      }
    }
  }

  // Clean & normalize legacy/polluted floor strings (e.g. raw PDF header dumps)
  const normalizedFloor = rawFloor || tuNo || supply ? extractFloor(rawFloor, supply, tuNo) : '';
  const floor = normalizedFloor === '未指定樓層' ? '' : normalizedFloor;

  const isFullTest = Boolean(raw.isFullTest);
  const testResults = sanitizeTestResultsMap(raw.testResults);
  const isCylinderTest = Boolean(raw.isCylinderTest);
  const rawCylStatus = String(raw.cylinderStatus || '');
  const cylinderStatus: QcStatus | undefined =
    rawCylStatus in STATUS_MAP ? (rawCylStatus as QcStatus) : undefined;
  const cylinderInspectedBy = String(raw.cylinderInspectedBy || '').trim();
  const cylinderInspectedAt = String(raw.cylinderInspectedAt || '').trim();
  const cylinderTestResults = sanitizeTestResultsMap(raw.cylinderTestResults);

  return {
    id: String(raw.id || `TU-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`),
    fileName: String(raw.fileName || ''),
    ...(preservedTower ? { tower: preservedTower } : {}),
    floor,
    supply,
    gasType,
    soaItem: String(raw.soaItem || ''),
    facility: String(raw.facility || ''),
    tuNo,
    nistNo: String(raw.nistNo || ''),
    lineValveNo: String(raw.lineValveNo || ''),
    status,
    remark: String(raw.remark || ''),
    targetDate: String(raw.targetDate || '').trim(),
    ...(isFullTest ? { isFullTest: true } : {}),
    ...(testResults ? { testResults } : {}),
    ...(isCylinderTest ? { isCylinderTest: true } : {}),
    ...(cylinderStatus ? { cylinderStatus } : {}),
    ...(cylinderInspectedBy ? { cylinderInspectedBy } : {}),
    ...(cylinderInspectedAt ? { cylinderInspectedAt } : {}),
    ...(cylinderTestResults ? { cylinderTestResults } : {}),
    inspectedBy: String(raw.inspectedBy || ''),
    inspectedAt: String(raw.inspectedAt || ''),
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
  };
};

/**
 * Clean & normalize AVSU Supply Zone ID.
 */
export const cleanSupplyZone = (supply = '', tuNo = ''): string => {
  const tuStr = String(tuNo || '').trim();
  const supplyStr = String(supply || '').trim();

  const tuAvsuMatch = tuStr.match(/([A-Z0-9/]+F\/)?(AVSU[\s_/-]*\d+[A-Z]?)/i);
  if (tuAvsuMatch) {
    const prefix = tuAvsuMatch[1] ? tuAvsuMatch[1] : '';
    const avsuPart = tuAvsuMatch[2].replace(/[\s_/-]+/g, ' ').toUpperCase();
    return `${prefix}${avsuPart}`.trim();
  }

  let str = supplyStr || tuStr;
  if (!str) return '未分類 AVSU';

  if (str.match(/\/(TU|NIST)\//i)) {
    str = str.split(/\/(TU|NIST)\//i)[0];
  }

  str = str.replace(/\/(OXY|VAC|MA4|SA7|N2O|ENTONOX|CO2|ΟΧΥ)\//gi, '/');
  str = str.replace(/\/+/g, '/').replace(/\/$/, '');

  const match = str.match(/([A-Z0-9/]+F\/)?(AVSU[\s_/-]*\d+[A-Z]?)/i);
  if (match) {
    const prefix = match[1] ? match[1] : '';
    const avsuPart = match[2].replace(/[\s_/-]+/g, ' ').toUpperCase();
    return `${prefix}${avsuPart}`.trim();
  }

  return str.trim() || '未分類 AVSU';
};

/**
 * Extract Tower/Block identifier (e.g. T4, T5, Block D).
 * Prefers explicit tower field when present.
 */
export const extractTower = (supply = '', tuNo = '', floor = '', explicitTower = ''): string => {
  const direct = String(explicitTower || '').trim();
  if (direct) return direct;
  const combined = `${String(tuNo || '')} ${String(supply || '')} ${String(floor || '')}`;
  const match = combined.match(/\b(T\d+|Tower\s*\d+|Block\s*[A-Z0-9]+)\b/i);
  if (match) {
    let res = match[1].toUpperCase().replace(/\s+/, ' ');
    if (res.startsWith('TOWER')) res = res.replace('TOWER', 'T');
    return res;
  }
  return '其他 / 未指定大樓';
};

/**
 * Normalize test point identifier for strict duplicate detection.
 */
export const normalizeTestPointKey = (val = ''): string => {
  return String(val || '').trim().replace(/\s+/g, '').toUpperCase();
};

const escapeRegExp = (str: string): string => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Strips gas type token from a TU/NIST code so items with the same sequence number
 * (e.g. .../OXY/01, .../VAC/01, .../MA4/01) sort together as a group.
 */
export const stripGasFromTuNo = (tuNo = '', gasType = ''): string => {
  const raw = String(tuNo || '').trim();
  if (!raw) return '';

  const tokens = ['OXY', 'O2', 'VAC', 'MA4', 'SA7', 'N2O', 'ENTONOX', 'CO2', 'ΟΧΥ'];
  const customGas = String(gasType || '').trim().toUpperCase();
  if (customGas && !tokens.includes(customGas)) {
    tokens.push(customGas);
  }
  const gasPattern = tokens.map(escapeRegExp).join('|');

  return raw
    .replace(new RegExp(`([/\\-_\\s])(?:${gasPattern})(?=[/\\-_\\s]|$)`, 'gi'), '')
    .replace(new RegExp(`^(?:${gasPattern})[/\\-_\\s]+`, 'i'), '')
    .replace(/\/+/g, '/')
    .replace(/-+/g, '-')
    .trim();
};

/**
 * Extract & normalize Floor label (e.g. 4/F, 7/F, G/F, B1/F).
 */
export const extractFloor = (floor = '', supply = '', tuNo = ''): string => {
  const cleanFloorRaw = String(floor || '')
    .split(/\b(?:Supply|Gas\s+Type|SoA|Terminal\s+Unit|NIST|Page|Date|Rev)\b/i)[0]
    .trim();
  const floorRegex = /(?:^|[\s\-/(])(B\d+|LG\d*|UG\d*|G|M|R|\d+)\s*\/?\s*F(?=$|[\s\-/),])/i;

  const fromFloor = cleanFloorRaw.match(floorRegex);
  if (fromFloor) return `${fromFloor[1].toUpperCase()}/F`;

  const fromTu = String(tuNo || '').match(floorRegex);
  if (fromTu) return `${fromTu[1].toUpperCase()}/F`;

  const fromSupply = String(supply || '').match(floorRegex);
  if (fromSupply) return `${fromSupply[1].toUpperCase()}/F`;

  return cleanFloorRaw || '未指定樓層';
};

/**
 * Natural sort order for floors:
 * B2/F < B1/F < LG/F < G/F < UG/F < M/F < 1/F < 4/F < 10/F < R/F
 */
export const getFloorSortWeight = (fl = ''): number => {
  const s = String(fl || '').toUpperCase();
  if (s === '未指定樓層') return 99999;
  const bMatch = s.match(/^B(\d+)\/F$/);
  if (bMatch) return -100 - parseInt(bMatch[1], 10);
  if (s.startsWith('LG')) return -20;
  if (s === 'G/F') return 0;
  if (s.startsWith('UG')) return 0.5;
  if (s === 'M/F') return 0.8;
  const numMatch = s.match(/^(\d+)\/F$/);
  if (numMatch) return parseInt(numMatch[1], 10);
  if (s === 'R/F') return 5000;
  return 10000;
};

/**
 * Unified grouping dimension resolver shared by Dashboard & Table views.
 */
export const getDimensionValue = (
  item: TuItem | null | undefined,
  dim: GroupDimension,
  withPrefix = false,
  todayDateKey?: string,
): string => {
  if (!item) return '未分類';
  if (dim === 'status') {
    const val = getStatusConfig(item.status).label;
    return withPrefix ? `狀態: ${val}` : val;
  }
  if (dim === 'schedule') {
    const scheduleStatus = evaluateItemSchedule(item, todayDateKey).status;
    const val = SCHEDULE_STATUS_MAP[scheduleStatus].label;
    return withPrefix ? `完成時效: ${val}` : val;
  }
  if (dim === 'tower') {
    const val = extractTower(item.supply, item.tuNo, item.floor, item.tower);
    return withPrefix ? `大樓/座: ${val}` : val;
  }
  if (dim === 'floor') {
    const val = extractFloor(item.floor, item.supply, item.tuNo);
    return withPrefix ? `樓層: ${val}` : val;
  }
  if (dim === 'supply') return cleanSupplyZone(item.supply, item.tuNo);
  if (dim === 'gasType') {
    const val = getGasConfig(item.gasType).name;
    return withPrefix ? `氣體種類: ${val}` : val;
  }
  return '未分類';
};

/**
 * Appends a quick remark snippet to the end of an existing remark without replacing
 * or altering the original text, separated by '；' and avoiding exact duplicates.
 */
export const appendQuickRemark = (currentRemark = '', snippet = ''): string => {
  const cleanSnippet = String(snippet || '').trim();
  const rawCurrent = String(currentRemark || '');
  if (!cleanSnippet) return rawCurrent;

  const trimmedCurrent = rawCurrent.trimEnd();
  if (!trimmedCurrent) return cleanSnippet;

  const existingParts = trimmedCurrent
    .split(/[；;]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (existingParts.includes(cleanSnippet)) return trimmedCurrent;

  const separator = /[；;]$/.test(trimmedCurrent) ? '' : '；';
  return `${trimmedCurrent}${separator}${cleanSnippet}`;
};
