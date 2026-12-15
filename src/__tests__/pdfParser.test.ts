import { describe, expect, it } from 'vitest';
import {
  deduplicateParsedItems,
  finalizePendingImport,
  parsePageTextItems,
  processParsedPdfResults,
  type PdfTextItemLike,
} from '../services/pdfParser';
import { sanitizeItem } from '../utils/normalizers';

const textAt = (str: string, x: number, y: number): PdfTextItemLike => ({
  str,
  transform: [1, 0, 0, 1, x, y],
});

describe('pdfParser', () => {
  it('parses Floor header, TU + NIST rows, wrapped facility lines, OCR typos, and NIST-only rows', () => {
    const pageItems: PdfTextItemLike[] = [
      // Floor header row (y = 800)
      textAt('Floor: Block D (ONCO) - 4/F', 40, 800),
      // Table header row (should be skipped)
      textAt('Terminal Unit no.', 300, 770),
      textAt('NIST connector no.', 450, 770),
      // Row 1: Standard TU + NIST with Greek OCR ΟΧΥ and TS/ typo + wrapped 2nd facility line
      textAt('T5/4F/AVSU401', 40, 740),
      textAt('OXY', 120, 740),
      textAt('1.11.1.01', 160, 740),
      textAt('Recovery Bay', 220, 740),
      textAt('TS/4F/AVSU401/TU/ΟΧΥ/01', 340, 740),
      textAt('T5/4F/AVSU401/NIST/OXY/01', 480, 740),
      // Wrapped 2nd line of facility description (delta Y = 10 <= 12)
      textAt('(post HDR brachytherapy)', 220, 730),
      // Row 2: NIST-only row (no TU column)
      textAt('1.11.1.02', 160, 700),
      textAt('Anaesthetic Room', 220, 700),
      textAt('-', 340, 700),
      textAt('T5/4F/AVSU401/NIST/CO2/02', 480, 700),
    ];

    const { items, nextContext } = parsePageTextItems(pageItems, {
      fileName: '4F_List.pdf',
      fileIndex: 0,
      pageNum: 1,
      currentFloor: '',
      activeSupply: '',
      activeGas: '',
    });

    expect(nextContext.currentFloor).toBe('Block D (ONCO) - 4/F');
    expect(items).toHaveLength(2);

    // Row 1 assertions
    expect(items[0].tuNo).toBe('T5/4F/AVSU401/TU/OXY/01');
    expect(items[0].nistNo).toBe('T5/4F/AVSU401/NIST/OXY/01');
    expect(items[0].gasType).toBe('OXY');
    expect(items[0].soaItem).toBe('1.11.1.01');
    expect(items[0].facility).toBe('Recovery Bay (post HDR brachytherapy)');
    expect(items[0].floor).toBe('4/F');

    // Row 2 assertions (NIST-only + CO2)
    expect(items[1].tuNo).toBe('T5/4F/AVSU401/NIST/CO2/02');
    expect(items[1].nistNo).toBe('T5/4F/AVSU401/NIST/CO2/02');
    expect(items[1].gasType).toBe('CO2');
    expect(items[1].facility).toBe('Anaesthetic Room');
  });

  it('strictly deduplicates against both existing items and duplicates within the same upload batch', () => {
    const existing = [
      sanitizeItem({
        id: 'existing-1',
        tuNo: 'T5/4F/AVSU401/TU/OXY/01',
        nistNo: 'T5/4F/AVSU401/NIST/OXY/01',
      })!,
    ];

    const incoming = [
      // Duplicate of existing TU (with extra spaces / lowercase)
      sanitizeItem({ id: 'n1', tuNo: 't5/4f/avsu401/tu/oxy/01' })!,
      // Duplicate of existing NIST
      sanitizeItem({ id: 'n2', tuNo: 'T5/4F/AVSU401/NIST/OXY/01' })!,
      // Fresh TU
      sanitizeItem({ id: 'n3', tuNo: 'T5/4F/AVSU401/TU/OXY/02' })!,
      // Duplicate within same batch
      sanitizeItem({ id: 'n4', tuNo: 'T5/4F/AVSU401/TU/OXY/02' })!,
      // Fresh NIST-only
      sanitizeItem({ id: 'n5', tuNo: 'T5/4F/AVSU401/NIST/CO2/02', nistNo: 'T5/4F/AVSU401/NIST/CO2/02' })!,
    ];

    const result = deduplicateParsedItems(existing, incoming);
    expect(result.freshItems).toHaveLength(2);
    expect(result.duplicateCount).toBe(3);
    expect(result.nistOnlyCount).toBe(1);
    expect(result.freshItems.map((i) => i.tuNo)).toEqual([
      'T5/4F/AVSU401/TU/OXY/02',
      'T5/4F/AVSU401/NIST/CO2/02',
    ]);
  });

  it('produces per-file import history records with itemIds and cross-file deduplication', () => {
    const existing = [
      sanitizeItem({ id: 'ex-1', tuNo: 'T5/4F/AVSU401/TU/OXY/01' })!,
    ];

    const res = processParsedPdfResults(existing, [
      {
        fileName: '4F.pdf',
        items: [
          sanitizeItem({ id: 'a-1', tuNo: 'T5/4F/AVSU401/TU/OXY/01' })!, // dup with existing
          sanitizeItem({ id: 'a-2', tuNo: 'T5/4F/AVSU401/TU/OXY/02' })!, // fresh
        ],
      },
      {
        fileName: '4F_dup.pdf',
        items: [
          sanitizeItem({ id: 'b-1', tuNo: 'T5/4F/AVSU401/TU/OXY/02' })!, // dup with 4F.pdf
        ],
      },
      {
        fileName: 'empty.pdf',
        items: [],
      },
      {
        fileName: 'broken.pdf',
        items: [],
        error: 'Invalid PDF structure',
      },
    ]);

    expect(res.allFreshItems.map((i) => i.id)).toEqual(['a-2']);
    expect(res.totalDuplicateCount).toBe(2);
    expect(res.records).toHaveLength(4);

    expect(res.records[0]).toMatchObject({
      fileName: '4F.pdf',
      status: 'success',
      parsedCount: 2,
      importedCount: 1,
      duplicateCount: 1,
      itemIds: ['a-2'],
    });
    expect(res.records[1]).toMatchObject({
      fileName: '4F_dup.pdf',
      status: 'duplicate',
      importedCount: 0,
      duplicateCount: 1,
      itemIds: [],
    });
    expect(res.records[2]).toMatchObject({
      fileName: 'empty.pdf',
      status: 'empty',
      importedCount: 0,
    });
    expect(res.records[3]).toMatchObject({
      fileName: 'broken.pdf',
      status: 'error',
      error: 'Invalid PDF structure',
    });
  });

  it('finalizes pending import with selected subset and batch/individual targetDates', () => {
    const itemA = sanitizeItem({ id: 'i-1', tuNo: 'T5/4F/AVSU401/TU/OXY/01', fileName: '4F.pdf' })!;
    const itemB = sanitizeItem({ id: 'i-2', tuNo: 'T5/4F/AVSU401/NIST/CO2/02', fileName: '4F.pdf' })!;
    const itemC = sanitizeItem({ id: 'i-3', tuNo: 'T5/7F/AVSU701/TU/VAC/01', fileName: '7F.pdf' })!;

    const pending = {
      fileNames: ['4F.pdf', '7F.pdf'],
      items: [itemA, itemB, itemC],
      duplicateCount: 1,
      nistOnlyCount: 1,
      records: [
        {
          id: 'r-1',
          fileName: '4F.pdf',
          importedAt: '2026-12-11T00:00:00.000Z',
          parsedCount: 2,
          importedCount: 2,
          duplicateCount: 0,
          nistOnlyCount: 1,
          status: 'success' as const,
          itemIds: ['i-1', 'i-2'],
        },
        {
          id: 'r-2',
          fileName: '7F.pdf',
          importedAt: '2026-12-11T00:00:00.000Z',
          parsedCount: 1,
          importedCount: 1,
          duplicateCount: 0,
          nistOnlyCount: 0,
          status: 'success' as const,
          itemIds: ['i-3'],
        },
      ],
    };

    // Keep i-1 and i-3, uncheck i-2, mark i-1 as Full Test and i-3 as Cylinder Test
    const { finalItems, finalRecords } = finalizePendingImport(
      pending,
      new Set(['i-1', 'i-3']),
      { 'i-1': '2026-12-20', 'i-3': '2026-12-28' },
      new Set(['i-1']),
      new Set(['i-3']),
    );

    expect(finalItems).toHaveLength(2);
    expect(finalItems[0]).toMatchObject({ id: 'i-1', targetDate: '2026-12-20', isFullTest: true });
    expect(finalItems[1]).toMatchObject({
      id: 'i-3',
      targetDate: '2026-12-28',
      isCylinderTest: true,
    });
    expect(finalItems[1].isFullTest).toBeUndefined();

    expect(finalRecords[0]).toMatchObject({
      fileName: '4F.pdf',
      importedCount: 1,
      nistOnlyCount: 0,
      itemIds: ['i-1'],
      status: 'success',
    });
    expect(finalRecords[1]).toMatchObject({
      fileName: '7F.pdf',
      importedCount: 1,
      itemIds: ['i-3'],
      status: 'success',
    });
  });
});
