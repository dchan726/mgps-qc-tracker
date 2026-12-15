import type {
  ImportRecord,
  ImportRecordStatus,
  PendingPdfImport,
  TuItem,
} from '../types/qc';
import {
  cleanSupplyZone,
  extractFloor,
  normalizeTestPointKey,
  sanitizeItem,
} from '../utils/normalizers';

export interface PdfTextItemLike {
  str?: string;
  transform?: number[];
}

export interface PageParseContext {
  fileName: string;
  fileIndex: number;
  pageNum: number;
  currentFloor: string;
  activeSupply: string;
  activeGas: string;
}

const TU_REGEX =
  /[A-Z0-9-]+\/[A-Z0-9]+F\/AVSU[A-Z0-9_-]*\/TU\/(?:OXY|VAC|MA4|SA7|N2O|ENTONOX|CO2|ΟΧΥ)\/[A-Z0-9-]+|\S*\/TU\/(?:OXY|VAC|MA4|SA7|N2O|ENTONOX|CO2|ΟΧΥ)\/[A-Z0-9-]+|\S*\/TU\/[A-Z0-9-]+/i;

const NIST_REGEX =
  /[A-Z0-9-]+\/[A-Z0-9]+F\/AVSU[A-Z0-9_-]*\/NIST\/(?:OXY|VAC|MA4|SA7|N2O|ENTONOX|CO2|ΟΧΥ)\/[A-Z0-9-]+|\S*\/NIST\/(?:OXY|VAC|MA4|SA7|N2O|ENTONOX|CO2|ΟΧΥ)\/[A-Z0-9-]+|\S*\/NIST\/[A-Z0-9-]+/i;

export const normalizePointCode = (raw: string): string =>
  String(raw || '')
    .trim()
    .replace(/ΟΧΥ/g, 'OXY')
    .replace(/^TS\//i, 'T5/');

export const detectGasCode = (text: string, fallback = ''): string => {
  const u = String(text || '').toUpperCase();
  if (u.includes('/OXY/') || u.includes('ΟΧΥ')) return 'OXY';
  if (u.includes('/VAC/')) return 'VAC';
  if (u.includes('/MA4/')) return 'MA4';
  if (u.includes('/SA7/')) return 'SA7';
  if (u.includes('/ENTONOX/') || u.includes('ENTONOX')) return 'ENTONOX';
  if (u.includes('/N2O/')) return 'N2O';
  if (u.includes('/CO2/')) return 'CO2';
  return fallback || 'OXY';
};

/**
 * Pure row parser that converts PDF.js text items from a single page into TuItems.
 * Separated from pdfjs-dist loader so it can be unit-tested cleanly in Node.
 */
export const parsePageTextItems = (
  textItems: PdfTextItemLike[],
  context: PageParseContext,
): { items: TuItem[]; nextContext: Pick<PageParseContext, 'currentFloor' | 'activeSupply' | 'activeGas'> } => {
  let { currentFloor, activeSupply, activeGas } = context;

  interface VisualRow {
    y: number;
    items: Array<{ str: string; x: number; y: number }>;
    text: string;
  }

  const rows: VisualRow[] = [];
  for (const item of textItems) {
    const str = String(item?.str || '').trim();
    if (!str) continue;
    const x = item.transform ? item.transform[4] : 0;
    const y = item.transform ? item.transform[5] : 0;

    let targetRow = rows.find((r) => Math.abs(r.y - y) <= 5);
    if (!targetRow) {
      targetRow = { y, items: [], text: '' };
      rows.push(targetRow);
    }
    targetRow.items.push({ str, x, y });
  }

  // Sort top-to-bottom (higher Y first in PDF space) and left-to-right
  rows.sort((a, b) => b.y - a.y);
  rows.forEach((r) => {
    r.items.sort((a, b) => a.x - b.x);
    r.text = r.items
      .map((it) => it.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  });

  const parsedItems: TuItem[] = [];

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const rowText = row.text;

    const floorMatch = rowText.match(/Floor:\s*(.+?)(?=\s+Supply\b|\s+Gas\s+Type\b|$)/i);
    if (floorMatch) {
      currentFloor = floorMatch[1].trim();
      continue;
    }

    if (/Terminal\s+Unit\s+no\./i.test(rowText) && /NIST\s+connector\s+no\./i.test(rowText)) {
      continue;
    }

    const avsuMatch = rowText.match(/T\d+\/[A-Z0-9]+F\/AVSU[^\s]*/i);
    if (avsuMatch) {
      activeSupply = avsuMatch[0];
      activeGas = detectGasCode(rowText, activeGas);
    }

    const tuMatch = rowText.match(TU_REGEX);
    const nistMatch = rowText.match(NIST_REGEX);

    if (tuMatch || nistMatch) {
      const tuCode = tuMatch ? normalizePointCode(tuMatch[0]) : '';
      const nistCode = nistMatch ? normalizePointCode(nistMatch[0]) : '';
      const primaryCode = tuCode || nistCode;
      const itemGas = detectGasCode(primaryCode, activeGas);

      const soaMatch = rowText.match(/\b\d+\.\d+\.\d+(?:\.\d+)?(?:\s*\(\d+\))?/);
      const soaItem = soaMatch ? soaMatch[0].trim() : '';

      let facilityText = rowText;
      if (avsuMatch) facilityText = facilityText.replace(avsuMatch[0], ' ');
      if (soaMatch) facilityText = facilityText.replace(soaMatch[0], ' ');
      if (tuMatch) facilityText = facilityText.replace(tuMatch[0], ' ');
      if (nistMatch) facilityText = facilityText.replace(nistMatch[0], ' ');
      facilityText = facilityText
        .replace(/\b(OXY|VAC|MA4|SA7|N2O|ENTONOX|CO2)\b/g, ' ')
        .replace(/(?:^|\s)-(?=\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const nextRow = rows[rIdx + 1];
      if (nextRow && row.y - nextRow.y <= 12) {
        const nt = nextRow.text;
        if (
          !TU_REGEX.test(nt) &&
          !NIST_REGEX.test(nt) &&
          !/\b\d+\.\d+\.\d+/.test(nt) &&
          !/AVSU/i.test(nt) &&
          !/Floor:/i.test(nt)
        ) {
          facilityText = `${facilityText} ${nt}`.trim();
        }
      }

      const derivedSupply = cleanSupplyZone(activeSupply, primaryCode);
      // Prefer authoritative floor from TU/AVSU code itself before falling back to page header
      const codeFloor = extractFloor('', derivedSupply, primaryCode);
      const cleanFloor =
        codeFloor !== '未指定樓層' ? codeFloor : extractFloor(currentFloor, '', '');

      const sanitized = sanitizeItem({
        id: `TU-PDF-${Date.now()}-${context.fileIndex}-${context.pageNum}-${rIdx}-${Math.random()
          .toString(36)
          .slice(2, 8)}`,
        fileName: context.fileName || 'Uploaded PDF',
        floor: cleanFloor === '未指定樓層' ? '' : cleanFloor,
        supply: derivedSupply || '未分類 AVSU',
        gasType: itemGas,
        soaItem,
        facility: facilityText || '未指定設施',
        tuNo: primaryCode,
        nistNo: nistCode,
        lineValveNo: '',
        status: 'Pending',
        remark: '',
        updatedAt: new Date().toISOString(),
      });

      if (sanitized) parsedItems.push(sanitized);
    }
  }

  return {
    items: parsedItems,
    nextContext: { currentFloor, activeSupply, activeGas },
  };
};

/**
 * Strict deduplication against BOTH existing records AND duplicates within the uploaded batch.
 */
export const deduplicateParsedItems = (
  existingItems: TuItem[],
  newParsedItems: TuItem[],
): { freshItems: TuItem[]; duplicateCount: number; nistOnlyCount: number } => {
  const seenKeys = new Set<string>();
  existingItems.forEach((p) => {
    const k1 = normalizeTestPointKey(p.tuNo);
    const k2 = normalizeTestPointKey(p.nistNo);
    if (k1) seenKeys.add(k1);
    if (k2) seenKeys.add(k2);
  });

  const freshItems: TuItem[] = [];
  let duplicateCount = 0;
  let nistOnlyCount = 0;

  for (const item of newParsedItems) {
    const primaryKey = normalizeTestPointKey(item.tuNo);
    const nistKey = normalizeTestPointKey(item.nistNo);
    if (!primaryKey || seenKeys.has(primaryKey)) {
      duplicateCount += 1;
      continue;
    }
    seenKeys.add(primaryKey);
    if (nistKey) seenKeys.add(nistKey);
    if (primaryKey.includes('/NIST/')) nistOnlyCount += 1;
    freshItems.push(item);
  }

  return { freshItems, duplicateCount, nistOnlyCount };
};

export interface ParsedPdfFileResult {
  fileName: string;
  items: TuItem[];
  error?: string;
}

/**
 * Deduplicates parsed results per file against existing items AND earlier files in the same batch,
 * producing per-file ImportRecord entries with exact imported itemIds.
 */
export const processParsedPdfResults = (
  existingItems: TuItem[],
  fileResults: ParsedPdfFileResult[],
): {
  allFreshItems: TuItem[];
  totalDuplicateCount: number;
  totalNistOnlyCount: number;
  records: ImportRecord[];
} => {
  const seenKeys = new Set<string>();
  existingItems.forEach((p) => {
    const k1 = normalizeTestPointKey(p.tuNo);
    const k2 = normalizeTestPointKey(p.nistNo);
    if (k1) seenKeys.add(k1);
    if (k2) seenKeys.add(k2);
  });

  const allFreshItems: TuItem[] = [];
  const records: ImportRecord[] = [];
  let totalDuplicateCount = 0;
  let totalNistOnlyCount = 0;
  const importedAt = new Date().toISOString();

  fileResults.forEach((fileRes, idx) => {
    if (fileRes.error) {
      records.push({
        id: `IMP-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: fileRes.fileName,
        importedAt,
        parsedCount: 0,
        importedCount: 0,
        duplicateCount: 0,
        nistOnlyCount: 0,
        status: 'error',
        itemIds: [],
        error: fileRes.error,
      });
      return;
    }

    const freshForFile: TuItem[] = [];
    let fileDuplicateCount = 0;
    let fileNistOnlyCount = 0;

    for (const item of fileRes.items) {
      const primaryKey = normalizeTestPointKey(item.tuNo);
      const nistKey = normalizeTestPointKey(item.nistNo);
      if (!primaryKey || seenKeys.has(primaryKey)) {
        fileDuplicateCount += 1;
        continue;
      }
      seenKeys.add(primaryKey);
      if (nistKey) seenKeys.add(nistKey);
      if (primaryKey.includes('/NIST/')) fileNistOnlyCount += 1;
      freshForFile.push(item);
    }

    allFreshItems.push(...freshForFile);
    totalDuplicateCount += fileDuplicateCount;
    totalNistOnlyCount += fileNistOnlyCount;

    let status: ImportRecordStatus = 'empty';
    if (freshForFile.length > 0) status = 'success';
    else if (fileRes.items.length > 0) status = 'duplicate';

    records.push({
      id: `IMP-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      fileName: fileRes.fileName,
      importedAt,
      parsedCount: fileRes.items.length,
      importedCount: freshForFile.length,
      duplicateCount: fileDuplicateCount,
      nistOnlyCount: fileNistOnlyCount,
      status,
      itemIds: freshForFile.map((i) => i.id),
    });
  });

  return { allFreshItems, totalDuplicateCount, totalNistOnlyCount, records };
};

/**
 * Applies user selections and targetDate overrides from the import confirmation preview,
 * synchronizing each per-file ImportRecord with the actually confirmed itemIds.
 */
export const finalizePendingImport = (
  pending: PendingPdfImport,
  selectedIds: Set<string>,
  targetDatesById: Record<string, string>,
  fullTestIds?: Set<string>,
  cylinderTestIds?: Set<string>,
): { finalItems: TuItem[]; finalRecords: ImportRecord[] } => {
  const finalItems: TuItem[] = [];
  const keptIdSet = new Set<string>();

  for (const item of pending.items) {
    if (!selectedIds.has(item.id)) continue;
    const targetDate = String(targetDatesById[item.id] ?? item.targetDate ?? '').trim();
    const isFullTest = fullTestIds ? fullTestIds.has(item.id) : Boolean(item.isFullTest);
    const isCylinderTest = cylinderTestIds
      ? cylinderTestIds.has(item.id)
      : Boolean(item.isCylinderTest);
    const updated = sanitizeItem({ ...item, targetDate, isFullTest, isCylinderTest });
    if (updated) {
      finalItems.push(updated);
      keptIdSet.add(updated.id);
    }
  }

  const finalItemMap = new Map(finalItems.map((i) => [i.id, i]));

  const finalRecords: ImportRecord[] = pending.records.map((rec) => {
    if (rec.status === 'error') return rec;
    const keptIds = rec.itemIds.filter((id) => keptIdSet.has(id));
    const nistOnlyCount = keptIds.filter((id) =>
      normalizeTestPointKey(finalItemMap.get(id)?.tuNo).includes('/NIST/'),
    ).length;

    let status: ImportRecordStatus = rec.status;
    if (keptIds.length > 0) status = 'success';
    else if (rec.parsedCount > 0) status = 'duplicate';
    else status = 'empty';

    return {
      ...rec,
      itemIds: keptIds,
      importedCount: keptIds.length,
      nistOnlyCount,
      status,
    };
  });

  return { finalItems, finalRecords };
};

let pdfWorkerConfigured = false;

/**
 * Loads pdfjs-dist lazily and extracts all TU/NIST items per uploaded PDF file.
 */
export const parsePdfFiles = async (
  files: File[],
  onLog: (line: string) => void,
): Promise<ParsedPdfFileResult[]> => {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfWorkerConfigured) {
    const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
    pdfWorkerConfigured = true;
  }

  const results: ParsedPdfFileResult[] = [];

  for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
    const file = files[fileIndex];
    onLog(`[讀取] 正解析檔案 ${fileIndex + 1}/${files.length}: ${file.name}`);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

      let currentFloor = '';
      let activeSupply = '';
      let activeGas = '';
      const fileItems: TuItem[] = [];

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();

        const { items, nextContext } = parsePageTextItems(
          textContent.items as PdfTextItemLike[],
          {
            fileName: file.name,
            fileIndex,
            pageNum,
            currentFloor,
            activeSupply,
            activeGas,
          },
        );

        currentFloor = nextContext.currentFloor;
        activeSupply = nextContext.activeSupply;
        activeGas = nextContext.activeGas;
        fileItems.push(...items);
      }

      results.push({ fileName: file.name, items: fileItems });
    } catch (err) {
      console.error('Parse Error:', err);
      const message = err instanceof Error ? err.message : String(err);
      onLog(`[錯誤] 解析檔案 ${file.name} 失敗: ${message}`);
      results.push({ fileName: file.name, items: [], error: message });
    }
  }

  return results;
};
