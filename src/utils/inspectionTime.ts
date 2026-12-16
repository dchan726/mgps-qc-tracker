import type { QcTestResultsMap, TuItem, UserRole } from '../types/qc';

export type BatchTimeTargetMode = 'formal' | 'cylinder';

export const toLocalDatetimeInput = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const getNowLocalDatetimeInput = (now: Date = new Date()): string =>
  toLocalDatetimeInput(now.toISOString());

export const fromLocalDatetimeInput = (value: string): string => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
};

export const isOwnInspector = (inspectedBy: string | undefined, actorName: string): boolean => {
  const owner = String(inspectedBy || '').trim();
  const actor = String(actorName || '').trim();
  return Boolean(owner && actor && owner === actor);
};

export interface CylinderInspectionMeta {
  inspectedBy: string;
  inspectedAt: string;
  ownInspectedAt: string;
  hasOwnEntries: boolean;
  hasAnyEntries: boolean;
}

export const getCylinderInspectionMeta = (
  item: Pick<TuItem, 'cylinderTestResults' | 'cylinderInspectedBy' | 'cylinderInspectedAt'>,
  actorName = '',
): CylinderInspectionMeta => {
  const entries = Object.values(item.cylinderTestResults || {});
  const headerBy = String(item.cylinderInspectedBy || '').trim();
  const headerAt = String(item.cylinderInspectedAt || '').trim();

  let latestBy = headerBy;
  let latestAt = headerAt;
  let ownLatestAt = isOwnInspector(headerBy, actorName) ? headerAt : '';
  let hasOwnEntries = isOwnInspector(headerBy, actorName);

  entries.forEach((entry) => {
    const by = String(entry?.inspectedBy || '').trim();
    const at = String(entry?.inspectedAt || '').trim();
    if (!headerAt && at && (!latestAt || at >= latestAt)) {
      latestAt = at;
      if (!headerBy && by) latestBy = by;
    } else if (!latestBy && by) {
      latestBy = by;
    }

    if (isOwnInspector(by, actorName)) {
      hasOwnEntries = true;
      if (at && (!ownLatestAt || at >= ownLatestAt)) {
        ownLatestAt = at;
      }
    }
  });

  return {
    inspectedBy: latestBy,
    inspectedAt: latestAt,
    ownInspectedAt: ownLatestAt,
    hasOwnEntries,
    hasAnyEntries: entries.length > 0 || Boolean(headerBy || headerAt),
  };
};

export const canEditFormalInspectionTime = (
  item: Pick<TuItem, 'inspectedBy'>,
  role: UserRole,
  actorName: string,
  hasFormalChanges: boolean,
): boolean => {
  if (role === 'admin') return true;
  if (role !== 'qc') return false;
  if (hasFormalChanges) return true;
  const owner = String(item.inspectedBy || '').trim();
  if (!owner) return true;
  return isOwnInspector(owner, actorName);
};

export const canEditCylinderInspectionTime = (
  item: Pick<TuItem, 'cylinderTestResults' | 'cylinderInspectedBy' | 'cylinderInspectedAt'>,
  role: UserRole,
  actorName: string,
  hasCylinderChanges: boolean,
): boolean => {
  if (role === 'admin') return true;
  if (role !== 'qc') return false;
  if (hasCylinderChanges) return true;
  const meta = getCylinderInspectionMeta(item, actorName);
  if (!meta.hasAnyEntries) return true;
  return meta.hasOwnEntries;
};

export interface BatchTimeUpdateItem {
  id: string;
  patch: Partial<Pick<TuItem, 'inspectedAt' | 'cylinderInspectedAt' | 'cylinderTestResults'>>;
}

export interface BatchTimeUpdatePlan {
  updates: BatchTimeUpdateItem[];
  updatedIds: string[];
  skippedIds: string[];
}

/**
 * Computes per-item timestamp patches for standalone batch inspection time buttons:
 * - targetMode === 'formal':
 *   - Admin: updates inspectedAt on all selected items.
 *   - QC: updates inspectedAt only where item.inspectedBy matches actorName.
 * - targetMode === 'cylinder':
 *   - Only applies to items with isCylinderTest === true (non-Cylinder items are skipped).
 *   - Admin: updates cylinderInspectedAt and all cylinderTestResults entries.
 *   - QC: updates cylinderInspectedAt (when owning header or any cylinder entry) and own cylinderTestResults entries.
 */
export const computeBatchTimeUpdate = (
  items: TuItem[],
  targetIds: string[],
  nextIso: string,
  targetMode: BatchTimeTargetMode,
  role: UserRole,
  actorName: string,
): BatchTimeUpdatePlan => {
  const targetSet = new Set(targetIds);
  const updates: BatchTimeUpdateItem[] = [];
  const updatedIds: string[] = [];
  const skippedIds: string[] = [];

  for (const item of items) {
    if (!targetSet.has(item.id)) continue;

    const patch: Partial<
      Pick<TuItem, 'inspectedAt' | 'cylinderInspectedAt' | 'cylinderTestResults'>
    > = {};
    let touched = false;

    if (targetMode === 'formal') {
      if (role === 'admin' || (role === 'qc' && isOwnInspector(item.inspectedBy, actorName))) {
        patch.inspectedAt = nextIso;
        touched = true;
      }
    } else if (targetMode === 'cylinder' && item.isCylinderTest) {
      if (role === 'admin') {
        patch.cylinderInspectedAt = nextIso;
        touched = true;
        if (item.cylinderTestResults && Object.keys(item.cylinderTestResults).length > 0) {
          patch.cylinderTestResults = Object.fromEntries(
            Object.entries(item.cylinderTestResults).map(([k, entry]) => [
              k,
              { ...entry, inspectedAt: nextIso },
            ]),
          );
        }
      } else if (role === 'qc') {
        const ownsHeader = isOwnInspector(item.cylinderInspectedBy, actorName);
        let cylEntryTouched = false;
        let nextCylinder: QcTestResultsMap | undefined;

        if (item.cylinderTestResults && Object.keys(item.cylinderTestResults).length > 0) {
          nextCylinder = {};
          for (const [k, entry] of Object.entries(item.cylinderTestResults)) {
            if (isOwnInspector(entry.inspectedBy, actorName)) {
              nextCylinder[k] = { ...entry, inspectedAt: nextIso };
              cylEntryTouched = true;
            } else {
              nextCylinder[k] = entry;
            }
          }
        }

        if (ownsHeader || cylEntryTouched) {
          patch.cylinderInspectedAt = nextIso;
          if (cylEntryTouched && nextCylinder) {
            patch.cylinderTestResults = nextCylinder;
          }
          touched = true;
        }
      }
    }

    if (touched) {
      updates.push({ id: item.id, patch });
      updatedIds.push(item.id);
    } else {
      skippedIds.push(item.id);
    }
  }

  return { updates, updatedIds, skippedIds };
};
