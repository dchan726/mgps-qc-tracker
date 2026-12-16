import { describe, expect, it } from 'vitest';
import type { TuItem } from '../types/qc';
import {
  canEditCylinderInspectionTime,
  canEditFormalInspectionTime,
  computeBatchTimeUpdate,
  fromLocalDatetimeInput,
  getCylinderInspectionMeta,
  toLocalDatetimeInput,
} from '../utils/inspectionTime';

const makeItem = (overrides: Partial<TuItem>): TuItem => ({
  id: 'id-1',
  fileName: 'test.pdf',
  floor: '7/F',
  supply: 'T5/7F/AVSU 701',
  gasType: 'OXY',
  soaItem: '',
  facility: 'Ward',
  tuNo: 'T5/7F/AVSU701/TU/OXY/01',
  nistNo: '',
  lineValveNo: '',
  status: 'Completed',
  remark: '',
  targetDate: '',
  inspectedBy: '',
  inspectedAt: '',
  updatedAt: '2026-12-10T00:00:00.000Z',
  ...overrides,
});

describe('inspectionTime', () => {
  it('converts between ISO string and local datetime-local input safely', () => {
    const localInput = '2026-12-16T09:30';
    const iso = fromLocalDatetimeInput(localInput);
    expect(iso).toBeTruthy();
    expect(toLocalDatetimeInput(iso)).toBe(localInput);

    expect(fromLocalDatetimeInput('')).toBe('');
    expect(fromLocalDatetimeInput('not-a-date')).toBe('');
    expect(toLocalDatetimeInput('')).toBe('');
    expect(toLocalDatetimeInput('invalid')).toBe('');
  });

  it('enforces formal and cylinder time editability by role and ownership', () => {
    const ownItem = makeItem({ inspectedBy: '陳大文', inspectedAt: '2026-12-10T03:00:00.000Z' });
    const otherItem = makeItem({
      inspectedBy: '李小明',
      inspectedAt: '2026-12-10T03:00:00.000Z',
      isCylinderTest: true,
      cylinderTestResults: {
        cyl_oxy_conc: {
          value: '99.8',
          inspectedBy: '陳大文',
          inspectedAt: '2026-12-11T04:00:00.000Z',
        },
        cyl_oxy_particulate: {
          value: 'pass',
          inspectedBy: '李小明',
          inspectedAt: '2026-12-10T05:00:00.000Z',
        },
      },
    });
    const unassignedItem = makeItem({ inspectedBy: '', inspectedAt: '' });

    // Formal editability
    expect(canEditFormalInspectionTime(otherItem, 'admin', 'Admin', false)).toBe(true);
    expect(canEditFormalInspectionTime(ownItem, 'qc', '陳大文', false)).toBe(true);
    expect(canEditFormalInspectionTime(unassignedItem, 'qc', '陳大文', false)).toBe(true);
    expect(canEditFormalInspectionTime(otherItem, 'qc', '陳大文', false)).toBe(false);
    expect(canEditFormalInspectionTime(otherItem, 'qc', '陳大文', true)).toBe(true);
    expect(canEditFormalInspectionTime(ownItem, 'guest', '', false)).toBe(false);

    // Cylinder editability & meta
    const metaForChan = getCylinderInspectionMeta(otherItem.cylinderTestResults, '陳大文');
    expect(metaForChan.hasOwnEntries).toBe(true);
    expect(metaForChan.ownInspectedAt).toBe('2026-12-11T04:00:00.000Z');
    expect(canEditCylinderInspectionTime(otherItem, 'qc', '陳大文', false)).toBe(true);
    expect(canEditCylinderInspectionTime(otherItem, 'qc', '王五', false)).toBe(false);
    expect(canEditCylinderInspectionTime(otherItem, 'qc', '王五', true)).toBe(true);
    expect(canEditCylinderInspectionTime(otherItem, 'admin', 'Admin', false)).toBe(true);
  });

  it('computes batch time update plan: QC only updates own formal & own cylinder entries and skips others', () => {
    const nextIso = '2026-12-15T10:00:00.000Z';
    const items: TuItem[] = [
      // 1. Own formal only
      makeItem({
        id: 'own-formal',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-10T01:00:00.000Z',
      }),
      // 2. Other formal, but own cylinder entry + other cylinder entry
      makeItem({
        id: 'mixed-cyl',
        inspectedBy: '李小明',
        inspectedAt: '2026-12-10T01:00:00.000Z',
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_oxy_conc: {
            value: '99.8',
            inspectedBy: '陳大文',
            inspectedAt: '2026-12-10T02:00:00.000Z',
          },
          cyl_oxy_particulate: {
            value: 'pass',
            inspectedBy: '李小明',
            inspectedAt: '2026-12-10T03:00:00.000Z',
          },
        },
      }),
      // 3. Completely other inspector
      makeItem({
        id: 'other-only',
        inspectedBy: '李小明',
        inspectedAt: '2026-12-10T01:00:00.000Z',
      }),
      // 4. Unassigned (empty inspectedBy) -> QC standalone time edit should skip
      makeItem({
        id: 'unassigned',
        inspectedBy: '',
        inspectedAt: '',
      }),
    ];

    const allIds = items.map((i) => i.id);
    const qcPlan = computeBatchTimeUpdate(items, allIds, nextIso, 'qc', '陳大文');
    expect(qcPlan.updatedIds).toEqual(['own-formal', 'mixed-cyl']);
    expect(qcPlan.skippedIds).toEqual(['other-only', 'unassigned']);

    const formalPatch = qcPlan.updates.find((u) => u.id === 'own-formal')?.patch;
    expect(formalPatch).toEqual({ inspectedAt: nextIso });

    const mixedPatch = qcPlan.updates.find((u) => u.id === 'mixed-cyl')?.patch;
    expect(mixedPatch?.inspectedAt).toBeUndefined();
    expect(mixedPatch?.cylinderTestResults?.cyl_oxy_conc.inspectedAt).toBe(nextIso);
    expect(mixedPatch?.cylinderTestResults?.cyl_oxy_particulate.inspectedAt).toBe(
      '2026-12-10T03:00:00.000Z',
    );

    // Admin updates all selected items (formal + all cylinder entries when isCylinderTest is true)
    const adminPlan = computeBatchTimeUpdate(items, allIds, nextIso, 'admin', 'Admin');
    expect(adminPlan.updatedIds).toEqual(allIds);
    expect(adminPlan.skippedIds).toEqual([]);
    const adminMixed = adminPlan.updates.find((u) => u.id === 'mixed-cyl')?.patch;
    expect(adminMixed?.inspectedAt).toBe(nextIso);
    expect(adminMixed?.cylinderTestResults?.cyl_oxy_conc.inspectedAt).toBe(nextIso);
    expect(adminMixed?.cylinderTestResults?.cyl_oxy_particulate.inspectedAt).toBe(nextIso);
  });
});
