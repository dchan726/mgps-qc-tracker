import type { QcTestResultsMap, TuItem, UserRole } from '../types/qc';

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
  results: QcTestResultsMap | undefined,
  actorName = '',
): CylinderInspectionMeta => {
  const entries = Object.values(results || {});
  let latestBy = '';
  let latestAt = '';
  let ownLatestAt = '';
  let hasOwnEntries = false;

  entries.forEach((entry) => {
    const by = String(entry?.inspectedBy || '').trim();
    const at = String(entry?.inspectedAt || '').trim();
    if (at && (!latestAt || at >= latestAt)) {
      latestAt = at;
      if (by) latestBy = by;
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
    hasAnyEntries: entries.length > 0,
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
  item: Pick<TuItem, 'cylinderTestResults'>,
  role: UserRole,
  actorName: string,
  hasCylinderChanges: boolean,
): boolean => {
  if (role === 'admin') return true;
  if (role !== 'qc') return false;
  if (hasCylinderChanges) return true;
  const meta = getCylinderInspectionMeta(item.cylinderTestResults, actorName);
  if (!meta.hasAnyEntries) return true;
  return meta.hasOwnEntries;
};

export interface BatchTimeUpdateItem {
  id: string;
  patch: Partial<Pick<TuItem, 'inspectedAt' | 'cylinderTestResults'>>;
}

export interface BatchTimeUpdatePlan {
  updates: BatchTimeUpdateItem[];
  updatedIds: string[];
  skippedIds: string[];
}

/**
 * Computes per-item timestamp patches for standalone batch "套用檢測時間".
 * - Admin: updates formal inspectedAt and all cylinderTestResults entries (when isCylinderTest is enabled).
 * - QC: updates formal inspectedAt only when item.inspectedBy matches actorName,
 *       and updates cylinderTestResults entries only where entry.inspectedBy matches actorName.
 *       Items with neither own formal record nor own cylinder entries are skipped.
 */
export const computeBatchTimeUpdate = (
  items: TuItem[],
  targetIds: string[],
  nextIso: string,
  role: UserRole,
  actorName: string,
): BatchTimeUpdatePlan => {
  const targetSet = new Set(targetIds);
  const updates: BatchTimeUpdateItem[] = [];
  const updatedIds: string[] = [];
  const skippedIds: string[] = [];

  for (const item of items) {
    if (!targetSet.has(item.id)) continue;

    const patch: Partial<Pick<TuItem, 'inspectedAt' | 'cylinderTestResults'>> = {};
    let touched = false;

    if (role === 'admin') {
      patch.inspectedAt = nextIso;
      touched = true;
      if (item.isCylinderTest && item.cylinderTestResults) {
        const keys = Object.keys(item.cylinderTestResults);
        if (keys.length > 0) {
          patch.cylinderTestResults = Object.fromEntries(
            Object.entries(item.cylinderTestResults).map(([k, entry]) => [
              k,
              { ...entry, inspectedAt: nextIso },
            ]),
          );
        }
      }
    } else if (role === 'qc') {
      if (isOwnInspector(item.inspectedBy, actorName)) {
        patch.inspectedAt = nextIso;
        touched = true;
      }

      if (item.isCylinderTest && item.cylinderTestResults) {
        let cylTouched = false;
        const nextCylinder: QcTestResultsMap = {};
        for (const [k, entry] of Object.entries(item.cylinderTestResults)) {
          if (isOwnInspector(entry.inspectedBy, actorName)) {
            nextCylinder[k] = { ...entry, inspectedAt: nextIso };
            cylTouched = true;
          } else {
            nextCylinder[k] = entry;
          }
        }
        if (cylTouched) {
          patch.cylinderTestResults = nextCylinder;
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
