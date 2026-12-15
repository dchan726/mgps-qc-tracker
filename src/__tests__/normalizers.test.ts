import { describe, expect, it } from 'vitest';
import {
  appendQuickRemark,
  cleanSupplyZone,
  extractFloor,
  extractTower,
  getDimensionValue,
  getFloorSortWeight,
  normalizeTestPointKey,
  sanitizeItem,
  stripGasFromTuNo,
} from '../utils/normalizers';

describe('normalizers', () => {
  describe('sanitizeItem', () => {
    it('returns null for non-object values', () => {
      expect(sanitizeItem(null)).toBeNull();
      expect(sanitizeItem(undefined)).toBeNull();
      expect(sanitizeItem('invalid')).toBeNull();
    });

    it('fills missing defaults and resets invalid status to Pending', () => {
      const result = sanitizeItem({ tuNo: 'T5/7F/AVSU701/TU/OXY/01', status: 'InvalidStatus' });
      expect(result).not.toBeNull();
      expect(result?.status).toBe('Pending');
      expect(result?.gasType).toBe('OXY');
      expect(result?.inspectedBy).toBe('');
      expect(result?.inspectedAt).toBe('');
      expect(result?.id).toMatch(/^TU-/);

      const withAudit = sanitizeItem({
        tuNo: 'T5/7F/AVSU701/TU/OXY/02',
        status: 'Completed',
        isFullTest: true,
        testResults: {
          oxy_conc: { value: '99.8' },
          empty_entry: { value: '' },
        },
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_oxy_conc: { value: '99.6' },
        },
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-10T10:00:00.000Z',
      });
      expect(withAudit?.inspectedBy).toBe('陳大文');
      expect(withAudit?.inspectedAt).toBe('2026-12-10T10:00:00.000Z');
      expect(withAudit?.isFullTest).toBe(true);
      expect(withAudit?.testResults).toEqual({ oxy_conc: { value: '99.8' } });
      expect(withAudit?.isCylinderTest).toBe(true);
      expect(withAudit?.cylinderTestResults).toEqual({ cyl_oxy_conc: { value: '99.6' } });
    });

    it('automatically corrects CO2 gasType when tuNo or supply contains CO2', () => {
      const fromTu = sanitizeItem({
        tuNo: 'T5/7F/AVSU701/TU/CO2/01',
        gasType: 'OXY',
        status: 'Completed',
      });
      expect(fromTu?.gasType).toBe('CO2');
      expect(fromTu?.status).toBe('Completed');

      const fromSupply = sanitizeItem({
        tuNo: 'T5/7F/AVSU701/TU/02',
        supply: 'T5/7F/AVSU701/CO2',
        gasType: 'MA4',
      });
      expect(fromSupply?.gasType).toBe('CO2');
    });

    it('cleans polluted legacy floor strings and preserves tower if missing from tuNo', () => {
      const cleaned = sanitizeItem({
        tuNo: 'T5/4F/AVSU401/TU/OXY/01',
        supply: 'T5/4F/AVSU401',
        floor: 'Block D (ONCO) - 4/F Supply T5/4F/AVSU401 Gas Type OXY Page 1',
      });
      expect(cleaned?.floor).toBe('4/F');

      const blockOnly = sanitizeItem({
        tuNo: 'AVSU401/TU/OXY/01',
        supply: 'AVSU401',
        floor: 'Block D (ONCO) - 7/F Date: 2026-01-01',
      });
      expect(blockOnly?.floor).toBe('7/F');
      expect(blockOnly?.tower).toBe('BLOCK D');
    });
  });

  describe('cleanSupplyZone', () => {
    it('extracts and normalizes AVSU zone from tuNo first', () => {
      expect(cleanSupplyZone('', 'T5/7F/AVSU701/TU/OXY/01')).toBe('T5/7F/AVSU701');
      expect(cleanSupplyZone('old', 'T4/4F/AVSU_402A/TU/VAC/03')).toBe('T4/4F/AVSU 402A');
    });

    it('falls back to supply string and strips gas/TU suffixes', () => {
      expect(cleanSupplyZone('T5/7F/AVSU-705/OXY/TU/01', '')).toBe('T5/7F/AVSU 705');
      expect(cleanSupplyZone('', '')).toBe('未分類 AVSU');
    });
  });

  describe('extractTower', () => {
    it('extracts T-number, Tower number, or Block identifier', () => {
      expect(extractTower('T5/7F/AVSU 701', '', '')).toBe('T5');
      expect(extractTower('', '', 'Tower 4 - 3/F')).toBe('T 4');
      expect(extractTower('', '', 'Block D (ONCO) - 7/F')).toBe('BLOCK D');
      expect(extractTower('', '', 'General Room')).toBe('其他 / 未指定大樓');
      expect(extractTower('', '', 'General Room', 'T9')).toBe('T9');
    });
  });

  describe('extractFloor & getFloorSortWeight', () => {
    it('normalizes floor labels from floor, tuNo, or supply', () => {
      expect(extractFloor('Block D (ONCO) - 7/F Supply T5', '', '')).toBe('7/F');
      expect(extractFloor('', '', 'T5/4F/AVSU401/TU/OXY/01')).toBe('4/F');
      expect(extractFloor('', 'T5/B1F/AVSU01', '')).toBe('B1/F');
      expect(extractFloor('', '', '')).toBe('未指定樓層');
    });

    it('sorts floors in natural architectural order', () => {
      const floors = ['10/F', '未指定樓層', 'G/F', '4/F', 'B1/F', 'R/F', 'B2/F', 'LG/F', 'UG/F', 'M/F'];
      const sorted = [...floors].sort((a, b) => getFloorSortWeight(a) - getFloorSortWeight(b));
      expect(sorted).toEqual([
        'B2/F',
        'B1/F',
        'LG/F',
        'G/F',
        'UG/F',
        'M/F',
        '4/F',
        '10/F',
        'R/F',
        '未指定樓層',
      ]);
    });
  });

  describe('normalizeTestPointKey & getDimensionValue', () => {
    it('normalizes spaces and casing for strict dedup', () => {
      expect(normalizeTestPointKey('  t5/7f / avsu701 /tu/oxy/01 ')).toBe('T5/7F/AVSU701/TU/OXY/01');
    });

    it('resolves dimensions with and without display prefixes', () => {
      const item = sanitizeItem({
        tuNo: 'T5/7F/AVSU701/TU/OXY/01',
        supply: 'T5/7F/AVSU 701',
        floor: 'Block D - 7/F',
        gasType: 'OXY',
        facility: '6-Bed Room',
        status: 'Completed',
      })!;

      expect(getDimensionValue(item, 'tower', false)).toBe('T5');
      expect(getDimensionValue(item, 'tower', true)).toBe('大樓/座: T5');
      expect(getDimensionValue(item, 'floor', true)).toBe('樓層: 7/F');
      expect(getDimensionValue(item, 'status', false)).toBe('已合格完成');
      expect(getDimensionValue(item, 'schedule', false, '2026-12-10')).toBe('未設定日期');
      expect(getDimensionValue(item, 'schedule', true, '2026-12-10')).toBe('完成時效: 未設定日期');

      const onTimeItem = sanitizeItem({
        tuNo: 'T5/7F/AVSU701/TU/OXY/02',
        status: 'Completed',
        targetDate: '2026-12-10',
        inspectedAt: '2026-12-09T10:00:00.000Z',
      })!;
      expect(getDimensionValue(onTimeItem, 'schedule', false, '2026-12-10')).toBe('準時');
      expect(getDimensionValue(onTimeItem, 'schedule', true, '2026-12-10')).toBe('完成時效: 準時');
    });
  });

  describe('stripGasFromTuNo', () => {
    it('strips gas codes from TU/NIST identifiers so matching sequence numbers align', () => {
      expect(stripGasFromTuNo('T5/7F/AVSU701/TU/OXY/01', 'OXY')).toBe('T5/7F/AVSU701/TU/01');
      expect(stripGasFromTuNo('T5/7F/AVSU701/TU/VAC/01', 'VAC')).toBe('T5/7F/AVSU701/TU/01');
      expect(stripGasFromTuNo('T5/7F/AVSU701/TU/MA4/01', 'MA4')).toBe('T5/7F/AVSU701/TU/01');
      expect(stripGasFromTuNo('T5/7F/AVSU701/NIST/CO2/02', 'CO2')).toBe('T5/7F/AVSU701/NIST/02');
      expect(stripGasFromTuNo('AVSU702-VAC-01', 'VAC')).toBe('AVSU702-01');
    });
  });

  describe('appendQuickRemark', () => {
    it('appends snippets at the end of existing remark without altering original text or duplicating', () => {
      expect(appendQuickRemark('', '漏氣')).toBe('漏氣');
      expect(appendQuickRemark('漏氣', '壓力不足')).toBe('漏氣；壓力不足');
      expect(appendQuickRemark('漏氣；壓力不足', '漏氣')).toBe('漏氣；壓力不足');
      expect(appendQuickRemark('漏氣; 缺標籤', '壓力不足')).toBe('漏氣; 缺標籤；壓力不足');
      expect(appendQuickRemark('原有備註；', '漏氣')).toBe('原有備註；漏氣');
    });
  });
});
