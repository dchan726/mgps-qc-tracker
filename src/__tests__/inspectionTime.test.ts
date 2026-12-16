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
      cylinderStatus: 'Completed',
      cylinderInspectedBy: '陳大文',
      cylinderInspectedAt: '2026-12-11T04:00:00.000Z',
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
    const metaForChan = getCylinderInspectionMeta(otherItem, '陳大文');
    expect(metaForChan.hasOwnEntries).toBe(true);
    expect(metaForChan.ownInspectedAt).toBe('2026-12-11T04:00:00.000Z');
    expect(canEditCylinderInspectionTime(otherItem, 'qc', '陳大文', false)).toBe(true);
    expect(canEditCylinderInspectionTime(otherItem, 'qc', '王五', false)).toBe(false);
    expect(canEditCylinderInspectionTime(otherItem, 'qc', '王五', true)).toBe(true);
    expect(canEditCylinderInspectionTime(otherItem, 'admin', 'Admin', false)).toBe(true);
  });

  it('splits batch time updates cleanly into formal mode and cylinder mode', () => {
    const nextIso = '2026-12-15T10:00:00.000Z';
    const items: TuItem[] = [
      // 1. Own formal only (not Cylinder)
      makeItem({
        id: 'own-formal',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-10T01:00:00.000Z',
      }),
      // 2. Other formal, own cylinder header + mixed cylinder entries
      makeItem({
        id: 'mixed-cyl',
        inspectedBy: '李小明',
        inspectedAt: '2026-12-10T01:00:00.000Z',
        isCylinderTest: true,
        cylinderStatus: 'Completed',
        cylinderInspectedBy: '陳大文',
        cylinderInspectedAt: '2026-12-10T02:00:00.000Z',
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
      // 3. Cylinder item completed via batch (no cylinderTestResults entries, only cylinderInspectedBy)
      makeItem({
        id: 'batch-cyl-only',
        inspectedBy: '陳大文',
        inspectedAt: '2026-12-10T01:00:00.000Z',
        isCylinderTest: true,
        cylinderStatus: 'Completed',
        cylinderInspectedBy: '陳大文',
        cylinderInspectedAt: '2026-12-10T01:00:00.000Z',
      }),
      // 4. Other inspector's cylinder item
      makeItem({
        id: 'other-cyl',
        inspectedBy: '李小明',
        inspectedAt: '2026-12-10T01:00:00.000Z',
        isCylinderTest: true,
        cylinderStatus: 'Completed',
        cylinderInspectedBy: '李小明',
        cylinderInspectedAt: '2026-12-10T01:00:00.000Z',
      }),
    ];

    const allIds = items.map((i) => i.id);

    // QC formal mode: only updates inspectedAt on own formal items
    const qcFormal = computeBatchTimeUpdate(items, allIds, nextIso, 'formal', 'qc', '陳大文');
    expect(qcFormal.updatedIds).toEqual(['own-formal', 'batch-cyl-only']);
    expect(qcFormal.skippedIds).toEqual(['mixed-cyl', 'other-cyl']);
    expect(qcFormal.updates.find((u) => u.id === 'batch-cyl-only')?.patch).toEqual({
      inspectedAt: nextIso,
    });

    // QC cylinder mode: only updates cylinderInspectedAt (+ own cylinder entries) on own Cylinder items
    const qcCyl = computeBatchTimeUpdate(items, allIds, nextIso, 'cylinder', 'qc', '陳大文');
    expect(qcCyl.updatedIds).toEqual(['mixed-cyl', 'batch-cyl-only']);
    expect(qcCyl.skippedIds).toEqual(['own-formal', 'other-cyl']);
    const mixedPatch = qcCyl.updates.find((u) => u.id === 'mixed-cyl')?.patch;
    expect(mixedPatch?.inspectedAt).toBeUndefined();
    expect(mixedPatch?.cylinderInspectedAt).toBe(nextIso);
    expect(mixedPatch?.cylinderTestResults?.cyl_oxy_conc.inspectedAt).toBe(nextIso);
    expect(mixedPatch?.cylinderTestResults?.cyl_oxy_particulate.inspectedAt).toBe(
      '2026-12-10T03:00:00.000Z',
    );
    expect(qcCyl.updates.find((u) => u.id === 'batch-cyl-only')?.patch).toEqual({
      cylinderInspectedAt: nextIso,
    });

    // Admin formal mode: updates all items' formal inspectedAt only
    const adminFormal = computeBatchTimeUpdate(items, allIds, nextIso, 'formal', 'admin', 'Admin');
    expect(adminFormal.updatedIds).toEqual(allIds);
    expect(adminFormal.updates.every((u) => u.patch.cylinderInspectedAt === undefined)).toBe(true);

    // Admin cylinder mode: updates all Cylinder items (skips non-Cylinder)
    const adminCyl = computeBatchTimeUpdate(items, allIds, nextIso, 'cylinder', 'admin', 'Admin');
    expect(adminCyl.updatedIds).toEqual(['mixed-cyl', 'batch-cyl-only', 'other-cyl']);
    expect(adminCyl.skippedIds).toEqual(['own-formal']);
    const adminMixed = adminCyl.updates.find((u) => u.id === 'mixed-cyl')?.patch;
    expect(adminMixed?.inspectedAt).toBeUndefined();
    expect(adminMixed?.cylinderInspectedAt).toBe(nextIso);
    expect(adminMixed?.cylinderTestResults?.cyl_oxy_particulate.inspectedAt).toBe(nextIso);
  });
});
