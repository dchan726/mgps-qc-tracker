import { useEffect, useRef, useState } from 'react';
import {
  CHANGE_LOGS_STORAGE_KEY,
  DATA_STORAGE_KEY,
  HANDOVER_MESSAGES_STORAGE_KEY,
  IMPORT_HISTORY_STORAGE_KEY,
  INSPECTORS_STORAGE_KEY,
  MAX_CHANGE_LOGS,
  MAX_IMPORT_HISTORY,
  QC_SCHEDULES_STORAGE_KEY,
  QC_TEST_CRITERIA_STORAGE_KEY,
  QUICK_REMARKS_STORAGE_KEY,
  REPORT_COLUMNS_STORAGE_KEY,
  VIEW_DISPLAY_CONFIG_STORAGE_KEY,
  getStatusConfig,
} from '../config/constants';
import {
  firebaseOps,
  isFirebaseConfigured,
  subscribeFirestoreData,
} from '../services/firebase';
import type {
  ChangeLogAction,
  ChangeLogEntry,
  HandoverMessage,
  ImportRecord,
  ImportRecordStatus,
  QcStatus,
  QcTestCriteriaByGas,
  QcTestResultsMap,
  ReportColumnConfig,
  SavedQcSchedule,
  TuItem,
  UserRole,
  ViewDisplayConfig,
} from '../types/qc';
import { sanitizeReportColumns } from '../utils/dailyReport';
import { sanitizeHandoverMessage, sortHandoverMessages } from '../utils/handover';
import {
  type BatchTimeTargetMode,
  canEditCylinderInspectionTime,
  canEditFormalInspectionTime,
  computeBatchTimeUpdate,
  isOwnInspector,
} from '../utils/inspectionTime';
import { appendQuickRemark, sanitizeItem } from '../utils/normalizers';
import { buildInspectionStamp, canDeleteHandoverMessage } from '../utils/permissions';
import {
  DEFAULT_HTM0201_CRITERIA,
  QC_CRITERIA_SCHEMA_VERSION,
  buildVacPassCylinderResults,
  buildVacPassTestResults,
  cloneQcCriteria,
  formatCylinderResultsSummary,
  formatTestResultsSummary,
  getCylinderOverallStatus,
  sanitizeQcCriteria,
  sanitizeTestResultsMap,
} from '../utils/qcCriteria';
import { sanitizeSavedSchedule, sortSavedSchedules } from '../utils/rosterScheduler';
import { sanitizeViewDisplayConfig } from '../utils/viewDisplay';

const VALID_IMPORT_STATUSES: ImportRecordStatus[] = ['success', 'duplicate', 'empty', 'error'];
const VALID_LOG_ACTIONS: ChangeLogAction[] = [
  'status_change',
  'remark_change',
  'test_result',
  'batch_status',
  'batch_full_test',
  'batch_cylinder_test',
  'edit_item',
  'batch_audit',
  'add_item',
  'delete_item',
  'pdf_import',
  'undo_import',
  'restore_backup',
  'reset_all',
  'delete_handover',
];

const sanitizeImportRecord = (raw: unknown): ImportRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const statusStr = String(r.status || 'empty') as ImportRecordStatus;
  const status: ImportRecordStatus = VALID_IMPORT_STATUSES.includes(statusStr)
    ? statusStr
    : 'empty';

  return {
    id: String(r.id || `IMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    fileName: String(r.fileName || '未命名檔案'),
    importedAt: String(r.importedAt || new Date().toISOString()),
    parsedCount: Number(r.parsedCount) || 0,
    importedCount: Number(r.importedCount) || 0,
    duplicateCount: Number(r.duplicateCount) || 0,
    nistOnlyCount: Number(r.nistOnlyCount) || 0,
    status,
    itemIds: Array.isArray(r.itemIds) ? r.itemIds.map(String) : [],
    ...(r.error ? { error: String(r.error) } : {}),
  };
};

const sanitizeChangeLog = (raw: unknown): ChangeLogEntry | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const actionStr = String(r.action || 'edit_item') as ChangeLogAction;
  const action: ChangeLogAction = VALID_LOG_ACTIONS.includes(actionStr) ? actionStr : 'edit_item';
  const roleStr = String(r.actorRole || 'admin');
  const actorRole: UserRole =
    roleStr === 'admin' || roleStr === 'qc' || roleStr === 'guest' ? roleStr : 'admin';

  return {
    id: String(r.id || `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    timestamp: String(r.timestamp || new Date().toISOString()),
    actor: String(r.actor || 'Admin'),
    actorRole,
    action,
    target: String(r.target || ''),
    summary: String(r.summary || ''),
  };
};

const sortImportHistory = (records: ImportRecord[]): ImportRecord[] =>
  [...records]
    .sort((a, b) => b.importedAt.localeCompare(a.importedAt))
    .slice(0, MAX_IMPORT_HISTORY);

const sortChangeLogs = (logs: ChangeLogEntry[]): ChangeLogEntry[] =>
  [...logs]
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, MAX_CHANGE_LOGS);

const loadInitialData = (): TuItem[] => {
  try {
    const saved = localStorage.getItem(DATA_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.map(sanitizeItem).filter((item): item is TuItem => item !== null);
      }
    }
  } catch (err) {
    console.error('Localstorage parse error:', err);
  }
  return [];
};

const loadInitialImportHistory = (): ImportRecord[] => {
  try {
    const saved = localStorage.getItem(IMPORT_HISTORY_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return sortImportHistory(
          parsed.map(sanitizeImportRecord).filter((rec): rec is ImportRecord => rec !== null),
        );
      }
    }
  } catch (err) {
    console.error('Import history parse error:', err);
  }
  return [];
};

const loadInitialChangeLogs = (): ChangeLogEntry[] => {
  try {
    const saved = localStorage.getItem(CHANGE_LOGS_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return sortChangeLogs(
          parsed.map(sanitizeChangeLog).filter((log): log is ChangeLogEntry => log !== null),
        );
      }
    }
  } catch (err) {
    console.error('Change logs parse error:', err);
  }
  return [];
};

const loadInitialInspectors = (): string[] => {
  try {
    const saved = localStorage.getItem(INSPECTORS_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.map((n) => String(n || '').trim()).filter(Boolean);
      }
    }
  } catch {
    // ignore
  }
  return [];
};

const loadInitialQuickRemarks = (): string[] => {
  try {
    const saved = localStorage.getItem(QUICK_REMARKS_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.map((m) => String(m || '').trim()).filter(Boolean);
      }
    }
  } catch {
    // ignore
  }
  return [];
};

const loadInitialQcCriteria = (): QcTestCriteriaByGas => {
  try {
    const saved = localStorage.getItem(QC_TEST_CRITERIA_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && 'criteria' in parsed) {
        const obj = parsed as { version?: number; criteria?: unknown };
        return sanitizeQcCriteria(obj.criteria, typeof obj.version === 'number' ? obj.version : 1);
      }
      return sanitizeQcCriteria(parsed, 1);
    }
  } catch {
    // ignore
  }
  return cloneQcCriteria(DEFAULT_HTM0201_CRITERIA);
};

const loadInitialReportColumns = (): ReportColumnConfig[] => {
  try {
    const saved = localStorage.getItem(REPORT_COLUMNS_STORAGE_KEY);
    if (saved) {
      return sanitizeReportColumns(JSON.parse(saved));
    }
  } catch {
    // ignore
  }
  return sanitizeReportColumns(null);
};

const loadInitialViewDisplayConfig = (): ViewDisplayConfig => {
  try {
    const saved = localStorage.getItem(VIEW_DISPLAY_CONFIG_STORAGE_KEY);
    if (saved) {
      return sanitizeViewDisplayConfig(JSON.parse(saved));
    }
  } catch {
    // ignore
  }
  return sanitizeViewDisplayConfig(null);
};

const loadInitialHandoverMessages = (): HandoverMessage[] => {
  try {
    const saved = localStorage.getItem(HANDOVER_MESSAGES_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return sortHandoverMessages(
          parsed
            .map(sanitizeHandoverMessage)
            .filter((msg): msg is HandoverMessage => msg !== null),
        );
      }
    }
  } catch {
    // ignore
  }
  return [];
};

const loadInitialQcSchedules = (): SavedQcSchedule[] => {
  try {
    const saved = localStorage.getItem(QC_SCHEDULES_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return sortSavedSchedules(
          parsed
            .map(sanitizeSavedSchedule)
            .filter((sched): sched is SavedQcSchedule => sched !== null),
        );
      }
    }
  } catch {
    // ignore
  }
  return [];
};

export const useQcData = (role: UserRole | null) => {
  const [data, setData] = useState<TuItem[]>(loadInitialData);
  const [importHistory, setImportHistory] = useState<ImportRecord[]>(loadInitialImportHistory);
  const [changeLogs, setChangeLogs] = useState<ChangeLogEntry[]>(loadInitialChangeLogs);
  const [qcInspectors, setQcInspectors] = useState<string[]>(loadInitialInspectors);
  const [quickRemarks, setQuickRemarks] = useState<string[]>(loadInitialQuickRemarks);
  const [qcCriteria, setQcCriteria] = useState<QcTestCriteriaByGas>(loadInitialQcCriteria);
  const [reportColumns, setReportColumns] = useState<ReportColumnConfig[]>(
    loadInitialReportColumns,
  );
  const [viewDisplayConfig, setViewDisplayConfig] = useState<ViewDisplayConfig>(
    loadInitialViewDisplayConfig,
  );
  const [handoverMessages, setHandoverMessages] = useState<HandoverMessage[]>(
    loadInitialHandoverMessages,
  );
  const [qcSchedules, setQcSchedules] = useState<SavedQcSchedule[]>(loadInitialQcSchedules);
  const [isCloudConnected, setIsCloudConnected] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const remarkTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const remarkOriginalsRef = useRef<Record<string, { tuNo: string; remark: string }>>({});
  const dataRef = useRef<TuItem[]>(data);
  dataRef.current = data;

  useEffect(() => {
    try {
      localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      console.warn('Could not save to localStorage:', err);
    }
  }, [data]);

  useEffect(() => {
    try {
      localStorage.setItem(IMPORT_HISTORY_STORAGE_KEY, JSON.stringify(importHistory));
    } catch (err) {
      console.warn('Could not save import history to localStorage:', err);
    }
  }, [importHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(CHANGE_LOGS_STORAGE_KEY, JSON.stringify(changeLogs));
    } catch (err) {
      console.warn('Could not save change logs to localStorage:', err);
    }
  }, [changeLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(INSPECTORS_STORAGE_KEY, JSON.stringify(qcInspectors));
    } catch (err) {
      console.warn('Could not save inspectors to localStorage:', err);
    }
  }, [qcInspectors]);

  useEffect(() => {
    try {
      localStorage.setItem(QUICK_REMARKS_STORAGE_KEY, JSON.stringify(quickRemarks));
    } catch (err) {
      console.warn('Could not save quick remarks to localStorage:', err);
    }
  }, [quickRemarks]);

  useEffect(() => {
    try {
      localStorage.setItem(
        QC_TEST_CRITERIA_STORAGE_KEY,
        JSON.stringify({ version: QC_CRITERIA_SCHEMA_VERSION, criteria: qcCriteria }),
      );
    } catch (err) {
      console.warn('Could not save QC test criteria to localStorage:', err);
    }
  }, [qcCriteria]);

  useEffect(() => {
    try {
      localStorage.setItem(REPORT_COLUMNS_STORAGE_KEY, JSON.stringify(reportColumns));
    } catch (err) {
      console.warn('Could not save report columns to localStorage:', err);
    }
  }, [reportColumns]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_DISPLAY_CONFIG_STORAGE_KEY, JSON.stringify(viewDisplayConfig));
    } catch (err) {
      console.warn('Could not save view display config to localStorage:', err);
    }
  }, [viewDisplayConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(HANDOVER_MESSAGES_STORAGE_KEY, JSON.stringify(handoverMessages));
    } catch (err) {
      console.warn('Could not save handover messages to localStorage:', err);
    }
  }, [handoverMessages]);

  useEffect(() => {
    try {
      localStorage.setItem(QC_SCHEDULES_STORAGE_KEY, JSON.stringify(qcSchedules));
    } catch (err) {
      console.warn('Could not save QC schedules to localStorage:', err);
    }
  }, [qcSchedules]);

  useEffect(() => {
    return () => {
      Object.values(remarkTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !role) {
      setIsCloudConnected(false);
      setIsSyncing(false);
      return;
    }

    setIsSyncing(true);
    const unsub = subscribeFirestoreData(role, {
      onDataUpdate: (cloudData) => {
        const sanitizedCloud = (cloudData || [])
          .map(sanitizeItem)
          .filter((item): item is TuItem => item !== null);
        setData(sanitizedCloud);
        setIsCloudConnected(true);
        setIsSyncing(false);
      },
      onImportHistoryUpdate: (cloudHistory) => {
        const sanitizedHistory = sortImportHistory(
          (cloudHistory || [])
            .map(sanitizeImportRecord)
            .filter((rec): rec is ImportRecord => rec !== null),
        );
        setImportHistory(sanitizedHistory);
      },
      onChangeLogsUpdate: (cloudLogs) => {
        const sanitizedLogs = sortChangeLogs(
          (cloudLogs || [])
            .map(sanitizeChangeLog)
            .filter((log): log is ChangeLogEntry => log !== null),
        );
        setChangeLogs(sanitizedLogs);
      },
      onInspectorsUpdate: (names) => {
        setQcInspectors(names);
      },
      onQuickRemarksUpdate: (messages) => {
        setQuickRemarks(messages);
      },
      onQcCriteriaUpdate: (rawCriteria, schemaVersion) => {
        setQcCriteria(sanitizeQcCriteria(rawCriteria, schemaVersion));
      },
      onReportColumnsUpdate: (rawColumns) => {
        setReportColumns(sanitizeReportColumns(rawColumns));
      },
      onViewDisplayConfigUpdate: (rawConfig) => {
        setViewDisplayConfig(sanitizeViewDisplayConfig(rawConfig));
      },
      onHandoverMessagesUpdate: (cloudMessages) => {
        const sanitized = sortHandoverMessages(
          (cloudMessages || [])
            .map(sanitizeHandoverMessage)
            .filter((msg): msg is HandoverMessage => msg !== null),
        );
        setHandoverMessages(sanitized);
      },
      onQcSchedulesUpdate: (cloudSchedules) => {
        const sanitized = sortSavedSchedules(
          (cloudSchedules || [])
            .map(sanitizeSavedSchedule)
            .filter((sched): sched is SavedQcSchedule => sched !== null),
        );
        setQcSchedules(sanitized);
      },
      onError: (err) => {
        console.warn('Falling back to local storage due to cloud sync issue:', err);
        setIsCloudConnected(false);
        setIsSyncing(false);
      },
    });

    return () => {
      unsub();
    };
  }, [role]);

  const recordChangeLog = async (
    entry: Omit<ChangeLogEntry, 'id' | 'timestamp'>,
  ): Promise<void> => {
    const fullEntry: ChangeLogEntry = {
      id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    setChangeLogs((prev) => sortChangeLogs([fullEntry, ...prev]));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.addChangeLog(fullEntry);
      } catch (err) {
        console.error('Cloud change log write failed:', err);
      }
    }
  };

  const clearChangeLogs = async () => {
    const current = [...changeLogs];
    setChangeLogs([]);
    try {
      localStorage.removeItem(CHANGE_LOGS_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.clearChangeLogs(current);
      } catch (err) {
        console.error('Cloud clear change logs failed:', err);
      }
    }
  };

  const commitRemarkChange = async (
    id: string,
    remarkValue: string,
    stamp: { inspectedBy: string; inspectedAt: string },
    actorRole: UserRole,
  ) => {
    const origin = remarkOriginalsRef.current[id];
    delete remarkOriginalsRef.current[id];

    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateItem(id, {
          remark: remarkValue,
          inspectedBy: stamp.inspectedBy,
          inspectedAt: stamp.inspectedAt,
        });
      } catch (err) {
        console.error('Cloud remark update failed:', err);
      }
    }

    if (origin && origin.remark !== remarkValue) {
      await recordChangeLog({
        actor: stamp.inspectedBy || 'Admin',
        actorRole,
        action: 'remark_change',
        target: origin.tuNo || id,
        summary: `備註：「${origin.remark || '無'}」→「${remarkValue || '無'}」`,
      });
    }
  };

  const updateStatus = async (
    id: string,
    newStatus: QcStatus,
    actorName: string,
    actorRole: UserRole,
  ) => {
    const existing = data.find((item) => item.id === id);
    const stamp = buildInspectionStamp(actorName);
    setData((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return (
          sanitizeItem({
            ...item,
            status: newStatus,
            inspectedBy: stamp.inspectedBy,
            inspectedAt: stamp.inspectedAt,
            updatedAt: stamp.inspectedAt,
          }) || item
        );
      }),
    );
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateItem(id, {
          status: newStatus,
          inspectedBy: stamp.inspectedBy,
          inspectedAt: stamp.inspectedAt,
        });
      } catch (err) {
        console.error('Cloud status update failed:', err);
      }
    }
    if (existing && existing.status !== newStatus) {
      await recordChangeLog({
        actor: stamp.inspectedBy || 'Admin',
        actorRole,
        action: 'status_change',
        target: existing.tuNo || id,
        summary: `狀態：${getStatusConfig(existing.status).label} → ${getStatusConfig(newStatus).label}`,
      });
    }
  };

  const updateRemark = (
    id: string,
    newRemark: string,
    actorName: string,
    actorRole: UserRole,
  ) => {
    if (!remarkOriginalsRef.current[id]) {
      const existing = data.find((item) => item.id === id);
      remarkOriginalsRef.current[id] = {
        tuNo: existing?.tuNo || id,
        remark: existing?.remark || '',
      };
    }

    const stamp = buildInspectionStamp(actorName);
    setData((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              remark: newRemark,
              inspectedBy: stamp.inspectedBy,
              inspectedAt: stamp.inspectedAt,
              updatedAt: stamp.inspectedAt,
            }
          : item,
      ),
    );
    if (remarkTimersRef.current[id]) {
      clearTimeout(remarkTimersRef.current[id]);
    }
    remarkTimersRef.current[id] = setTimeout(() => {
      delete remarkTimersRef.current[id];
      void commitRemarkChange(id, newRemark, stamp, actorRole);
    }, 600);
  };

  const flushRemark = (
    id: string,
    currentRemark: string,
    actorName: string,
    actorRole: UserRole,
  ) => {
    if (remarkTimersRef.current[id]) {
      clearTimeout(remarkTimersRef.current[id]);
      delete remarkTimersRef.current[id];
      void commitRemarkChange(id, currentRemark, buildInspectionStamp(actorName), actorRole);
    }
  };

  const appendQuickRemarkToItem = (
    id: string,
    snippet: string,
    actorName: string,
    actorRole: UserRole,
  ) => {
    const currentItem = dataRef.current.find((item) => item.id === id);
    if (!currentItem) return;

    if (!remarkOriginalsRef.current[id]) {
      remarkOriginalsRef.current[id] = {
        tuNo: currentItem.tuNo || id,
        remark: currentItem.remark || '',
      };
    }

    const nextRemark = appendQuickRemark(currentItem.remark || '', snippet);
    const stamp = buildInspectionStamp(actorName);

    if (remarkTimersRef.current[id]) {
      clearTimeout(remarkTimersRef.current[id]);
      delete remarkTimersRef.current[id];
    }

    setData((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              remark: nextRemark,
              inspectedBy: stamp.inspectedBy,
              inspectedAt: stamp.inspectedAt,
              updatedAt: stamp.inspectedAt,
            }
          : item,
      ),
    );

    void commitRemarkChange(id, nextRemark, stamp, actorRole);
  };

  const batchUpdateStatus = async (
    targetIds: string[],
    newStatus: QcStatus,
    actorName: string,
    actorRole: UserRole,
    customInspectedAt?: string,
  ) => {
    const nowIso = new Date().toISOString();
    const stamp = buildInspectionStamp(actorName, customInspectedAt || nowIso);
    const targetSet = new Set(targetIds);
    const updates: Array<{ id: string; patch: Partial<TuItem> }> = [];

    for (const item of dataRef.current) {
      if (!targetSet.has(item.id)) continue;
      const patch: Partial<TuItem> = {
        status: newStatus,
        inspectedBy: stamp.inspectedBy,
        inspectedAt: stamp.inspectedAt,
      };
      if (newStatus === 'Completed') {
        const vacFormalResults = buildVacPassTestResults(item, qcCriteria);
        if (vacFormalResults) {
          patch.testResults = vacFormalResults;
        }
        if (item.isCylinderTest) {
          patch.cylinderStatus = 'Completed';
          patch.cylinderInspectedBy = stamp.inspectedBy;
          patch.cylinderInspectedAt = stamp.inspectedAt;
          const vacCylResults = buildVacPassCylinderResults(item, qcCriteria, stamp);
          if (vacCylResults) {
            patch.cylinderTestResults = vacCylResults;
          }
        }
      }
      updates.push({ id: item.id, patch });
    }

    const patchById = new Map(updates.map((u) => [u.id, u.patch]));
    setData((prev) =>
      prev.map((item) => {
        const patch = patchById.get(item.id);
        if (!patch) return item;
        return sanitizeItem({ ...item, ...patch, updatedAt: nowIso }) || item;
      }),
    );

    if (isFirebaseConfigured && updates.length > 0) {
      try {
        await firebaseOps.updateBatchItemPatches(updates);
      } catch (err) {
        console.error('Cloud batch update failed:', err);
      }
    }
    const timeSuffix = customInspectedAt
      ? `（檢測時間：${new Date(customInspectedAt).toLocaleString('zh-HK')}）`
      : '';
    const cylCount =
      newStatus === 'Completed'
        ? updates.filter((u) => u.patch.cylinderStatus === 'Completed').length
        : 0;
    const cylSuffix = cylCount > 0 ? `（含 ${cylCount} 點 Cylinder 合格）` : '';
    await recordChangeLog({
      actor: stamp.inspectedBy || 'Admin',
      actorRole,
      action: 'batch_status',
      target: `批量 (${targetIds.length} 個點位)`,
      summary: `批量更新狀態為「${getStatusConfig(newStatus).label}」${cylSuffix}${timeSuffix}`,
    });
  };

  const batchUpdateCylinderStatus = async (
    targetIds: string[],
    newStatus: QcStatus,
    actorName: string,
    actorRole: UserRole,
    customInspectedAt?: string,
  ): Promise<{ updatedCount: number; skippedCount: number }> => {
    if (!targetIds.length) return { updatedCount: 0, skippedCount: 0 };
    const nowIso = new Date().toISOString();
    const stamp = buildInspectionStamp(actorName, customInspectedAt || nowIso);
    const targetSet = new Set(targetIds);
    const updates: Array<{ id: string; patch: Partial<TuItem> }> = [];
    let skippedCount = 0;

    for (const item of dataRef.current) {
      if (!targetSet.has(item.id)) continue;
      if (!item.isCylinderTest) {
        skippedCount += 1;
        continue;
      }
      const patch: Partial<TuItem> = {
        cylinderStatus: newStatus,
        cylinderInspectedBy: stamp.inspectedBy,
        cylinderInspectedAt: stamp.inspectedAt,
      };
      if (newStatus === 'Completed') {
        const vacCylResults = buildVacPassCylinderResults(item, qcCriteria, stamp);
        if (vacCylResults) {
          patch.cylinderTestResults = vacCylResults;
        }
      }
      updates.push({ id: item.id, patch });
    }

    if (updates.length === 0) {
      return { updatedCount: 0, skippedCount };
    }

    const patchById = new Map(updates.map((u) => [u.id, u.patch]));
    setData((prev) =>
      prev.map((item) => {
        const patch = patchById.get(item.id);
        if (!patch) return item;
        return sanitizeItem({ ...item, ...patch, updatedAt: nowIso }) || item;
      }),
    );

    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateBatchItemPatches(updates);
      } catch (err) {
        console.error('Cloud batch cylinder status update failed:', err);
      }
    }

    const timeSuffix = customInspectedAt
      ? `（檢測時間：${new Date(customInspectedAt).toLocaleString('zh-HK')}）`
      : '';
    await recordChangeLog({
      actor: stamp.inspectedBy || 'Admin',
      actorRole,
      action: 'batch_status',
      target: `批量 (${updates.length} 個點位)`,
      summary: `批量更新 Cylinder 狀態為「${getStatusConfig(newStatus).label}」${timeSuffix}`,
    });

    return { updatedCount: updates.length, skippedCount };
  };

  const batchUpdateInspectionTime = async (
    targetIds: string[],
    targetMode: BatchTimeTargetMode,
    customInspectedAt: string,
    actorName: string,
    actorRole: UserRole,
  ): Promise<{ updatedCount: number; skippedCount: number }> => {
    if (!targetIds.length || !customInspectedAt) {
      return { updatedCount: 0, skippedCount: 0 };
    }
    const plan = computeBatchTimeUpdate(
      dataRef.current,
      targetIds,
      customInspectedAt,
      targetMode,
      actorRole,
      actorName,
    );
    if (plan.updates.length === 0) {
      return { updatedCount: 0, skippedCount: plan.skippedIds.length };
    }

    const nowIso = new Date().toISOString();
    const patchById = new Map(plan.updates.map((u) => [u.id, u.patch]));
    setData((prev) =>
      prev.map((item) => {
        const patch = patchById.get(item.id);
        if (!patch) return item;
        return sanitizeItem({ ...item, ...patch, updatedAt: nowIso }) || item;
      }),
    );

    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateBatchItemPatches(plan.updates);
      } catch (err) {
        console.error('Cloud batch inspection time update failed:', err);
      }
    }

    const modeLabel = targetMode === 'cylinder' ? '檢測日期時間(Cylinder)' : '檢測日期時間(正式)';
    await recordChangeLog({
      actor: String(actorName || '').trim() || 'Admin',
      actorRole,
      action: 'batch_audit',
      target: `批量 (${plan.updatedIds.length} 個點位)`,
      summary: `${modeLabel} → ${new Date(customInspectedAt).toLocaleString('zh-HK')}`,
    });

    return {
      updatedCount: plan.updatedIds.length,
      skippedCount: plan.skippedIds.length,
    };
  };

  const batchUpdateInspectionMeta = async (
    targetIds: string[],
    fields: { targetDate?: string; inspectedBy?: string; inspectedAt?: string },
  ) => {
    if (!targetIds.length) return;
    const nowIso = new Date().toISOString();
    const patch: Partial<TuItem> = {};
    if (fields.targetDate !== undefined) patch.targetDate = fields.targetDate;
    if (fields.inspectedBy !== undefined) patch.inspectedBy = fields.inspectedBy;
    if (fields.inspectedAt !== undefined) patch.inspectedAt = fields.inspectedAt;

    setData((prev) =>
      prev.map((item) => {
        if (!targetIds.includes(item.id)) return item;
        return sanitizeItem({ ...item, ...patch, updatedAt: nowIso }) || item;
      }),
    );

    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateBatchFields(targetIds, patch);
      } catch (err) {
        console.error('Cloud batch inspection meta update failed:', err);
      }
    }
  };

  const updateTestResults = async (
    id: string,
    payload: {
      testResults: QcTestResultsMap;
      isFullTest: boolean;
      cylinderTestResults: QcTestResultsMap;
      isCylinderTest: boolean;
      cylinderStatus?: QcStatus;
      status: QcStatus;
      remark: string;
      formalInspectedAt?: string;
      formalTimeEdited?: boolean;
      cylinderInspectedAt?: string;
      cylinderTimeEdited?: boolean;
    },
    actorName: string,
    actorRole: UserRole,
  ) => {
    const existing = dataRef.current.find((item) => item.id === id);
    const nowIso = new Date().toISOString();
    const stamp = buildInspectionStamp(actorName, nowIso);
    const cleanedResults = sanitizeTestResultsMap(payload.testResults);
    const rawCleanedCylinder = sanitizeTestResultsMap(payload.cylinderTestResults);

    const prevMain = sanitizeTestResultsMap(existing?.testResults);
    const formalContentChanged =
      !existing ||
      existing.status !== payload.status ||
      (existing.remark || '') !== payload.remark ||
      Boolean(existing.isFullTest) !== payload.isFullTest ||
      JSON.stringify(prevMain || {}) !== JSON.stringify(cleanedResults || {});

    const canUpdateFormalTime = existing
      ? canEditFormalInspectionTime(existing, actorRole, actorName, formalContentChanged)
      : true;

    const formalTimeExplicitlyUpdated = Boolean(
      payload.formalTimeEdited &&
        canUpdateFormalTime &&
        (actorRole === 'admin' || Boolean(payload.formalInspectedAt)),
    );

    let nextInspectedBy = existing?.inspectedBy || '';
    let nextInspectedAt = existing?.inspectedAt || '';

    if (formalContentChanged) {
      nextInspectedBy = stamp.inspectedBy;
      if (formalTimeExplicitlyUpdated) {
        nextInspectedAt = payload.formalInspectedAt ?? '';
      } else if (canUpdateFormalTime && payload.formalInspectedAt) {
        nextInspectedAt = payload.formalInspectedAt;
      } else {
        nextInspectedAt = stamp.inspectedAt;
      }
    } else if (formalTimeExplicitlyUpdated) {
      nextInspectedBy = existing?.inspectedBy || stamp.inspectedBy;
      nextInspectedAt = payload.formalInspectedAt ?? '';
    }

    const prevCylEntries = existing?.cylinderTestResults || {};
    const hasAnyCylinderEntryChange = rawCleanedCylinder
      ? Object.entries(rawCleanedCylinder).some(([k, entry]) => {
          const prevEntry = prevCylEntries[k];
          return (
            !prevEntry ||
            prevEntry.value !== entry.value ||
            prevEntry.verdict !== entry.verdict ||
            prevEntry.operator !== entry.operator
          );
        })
      : Object.keys(prevCylEntries).length > 0;

    const prevResolvedCylStatus: QcStatus = existing
      ? getCylinderOverallStatus(existing, qcCriteria) || 'Pending'
      : 'Pending';
    const nextCylStatusValue: QcStatus | undefined = payload.isCylinderTest
      ? payload.cylinderStatus || prevResolvedCylStatus
      : existing?.cylinderStatus;
    const cylinderStatusChanged =
      payload.isCylinderTest &&
      (prevResolvedCylStatus !== nextCylStatusValue ||
        (!existing?.cylinderStatus && Boolean(payload.cylinderStatus)));
    const cylinderContentChanged = hasAnyCylinderEntryChange || cylinderStatusChanged;

    const canUpdateCylTime = existing
      ? canEditCylinderInspectionTime(existing, actorRole, actorName, cylinderContentChanged)
      : true;

    const cylTimeExplicitlyUpdated = Boolean(
      payload.cylinderTimeEdited &&
        canUpdateCylTime &&
        (actorRole === 'admin' || Boolean(payload.cylinderInspectedAt)),
    );

    const cylNewEntryTime =
      canUpdateCylTime && payload.cylinderInspectedAt
        ? payload.cylinderInspectedAt
        : stamp.inspectedAt;

    let nextCylinderInspectedBy = existing?.cylinderInspectedBy || '';
    let nextCylinderInspectedAt = existing?.cylinderInspectedAt || '';

    if (payload.isCylinderTest) {
      if (cylinderContentChanged) {
        nextCylinderInspectedBy = stamp.inspectedBy;
        if (cylTimeExplicitlyUpdated) {
          nextCylinderInspectedAt = payload.cylinderInspectedAt ?? '';
        } else if (canUpdateCylTime && payload.cylinderInspectedAt) {
          nextCylinderInspectedAt = payload.cylinderInspectedAt;
        } else {
          nextCylinderInspectedAt = stamp.inspectedAt;
        }
      } else if (cylTimeExplicitlyUpdated) {
        nextCylinderInspectedBy = existing?.cylinderInspectedBy || stamp.inspectedBy;
        nextCylinderInspectedAt = payload.cylinderInspectedAt ?? '';
      }
    }

    const cleanedCylinderResults = rawCleanedCylinder
      ? Object.fromEntries(
          Object.entries(rawCleanedCylinder).map(([k, entry]) => {
            const prevEntry = prevCylEntries[k];
            const changed =
              !prevEntry ||
              prevEntry.value !== entry.value ||
              prevEntry.verdict !== entry.verdict ||
              prevEntry.operator !== entry.operator;

            if (changed) {
              return [
                k,
                {
                  ...entry,
                  inspectedBy: stamp.inspectedBy,
                  inspectedAt: cylNewEntryTime,
                },
              ];
            }

            const prevBy = prevEntry?.inspectedBy || stamp.inspectedBy;
            let entryAt = prevEntry?.inspectedAt || stamp.inspectedAt;
            if (cylTimeExplicitlyUpdated) {
              if (actorRole === 'admin') {
                entryAt = payload.cylinderInspectedAt ?? '';
              } else if (
                isOwnInspector(prevEntry?.inspectedBy, actorName) &&
                payload.cylinderInspectedAt
              ) {
                entryAt = payload.cylinderInspectedAt;
              }
            }

            return [
              k,
              {
                ...entry,
                inspectedBy: prevBy,
                inspectedAt: entryAt,
              },
            ];
          }),
        )
      : undefined;

    const cloudPatch: Partial<TuItem> = {
      status: payload.status,
      remark: payload.remark,
      isFullTest: payload.isFullTest,
      testResults: cleanedResults || {},
      isCylinderTest: payload.isCylinderTest,
      cylinderTestResults: cleanedCylinderResults || {},
      inspectedBy: nextInspectedBy,
      inspectedAt: nextInspectedAt,
    };
    if (payload.isCylinderTest && nextCylStatusValue) {
      cloudPatch.cylinderStatus = nextCylStatusValue;
      cloudPatch.cylinderInspectedBy = nextCylinderInspectedBy;
      cloudPatch.cylinderInspectedAt = nextCylinderInspectedAt;
    }

    setData((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return (
          sanitizeItem({
            ...item,
            ...cloudPatch,
            testResults: cleanedResults,
            cylinderTestResults: cleanedCylinderResults,
            updatedAt: nowIso,
          }) || item
        );
      }),
    );

    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateItem(id, cloudPatch);
      } catch (err) {
        console.error('Cloud test result update failed:', err);
      }
    }

    if (existing) {
      const parts: string[] = [];
      if (Boolean(existing.isFullTest) !== payload.isFullTest) {
        parts.push(`Full Test：${payload.isFullTest ? '開啟' : '關閉'}`);
      }
      if (Boolean(existing.isCylinderTest) !== payload.isCylinderTest) {
        parts.push(`Cylinder Test：${payload.isCylinderTest ? '開啟' : '關閉'}`);
      }
      if (existing.status !== payload.status) {
        parts.push(
          `狀態：${getStatusConfig(existing.status).label} → ${getStatusConfig(payload.status).label}`,
        );
      }
      if (payload.isCylinderTest && nextCylStatusValue && prevResolvedCylStatus !== nextCylStatusValue) {
        parts.push(
          `Cylinder 狀態：${getStatusConfig(prevResolvedCylStatus).label} → ${getStatusConfig(nextCylStatusValue).label}`,
        );
      }
      if (formalTimeExplicitlyUpdated && existing.inspectedAt !== nextInspectedAt) {
        const fmt = (iso: string) => (iso ? new Date(iso).toLocaleString('zh-HK') : '無');
        parts.push(`檢驗時間：${fmt(existing.inspectedAt)} → ${fmt(nextInspectedAt)}`);
      }
      const summaryStr = formatTestResultsSummary(
        {
          gasType: existing.gasType,
          isFullTest: payload.isFullTest,
          testResults: cleanedResults,
        },
        qcCriteria,
      );
      if (summaryStr) {
        parts.push(`測試：${summaryStr}`);
      }
      const cylSummaryStr = formatCylinderResultsSummary(
        {
          gasType: existing.gasType,
          isCylinderTest: payload.isCylinderTest,
          cylinderTestResults: cleanedCylinderResults,
        },
        qcCriteria,
      );
      if (cylSummaryStr) {
        parts.push(`Cylinder Test：${cylSummaryStr}`);
      }
      if (cylTimeExplicitlyUpdated) {
        const fmt = (iso: string) => (iso ? new Date(iso).toLocaleString('zh-HK') : '無');
        parts.push(`Cylinder 檢驗時間 → ${fmt(payload.cylinderInspectedAt || '')}`);
      }
      if (existing.remark !== payload.remark) {
        parts.push(`備註：「${payload.remark || '無'}」`);
      }

      await recordChangeLog({
        actor: stamp.inspectedBy || 'Admin',
        actorRole,
        action: 'test_result',
        target: existing.tuNo || id,
        summary: parts.join('；') || '更新 QC 測試紀錄',
      });
    }
  };

  const batchUpdateFullTest = async (
    targetIds: string[],
    isFullTest: boolean,
    actorName: string,
    actorRole: UserRole,
  ) => {
    if (!targetIds.length) return;
    const nowIso = new Date().toISOString();

    setData((prev) =>
      prev.map((item) => {
        if (!targetIds.includes(item.id)) return item;
        return sanitizeItem({ ...item, isFullTest, updatedAt: nowIso }) || item;
      }),
    );

    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateBatchFields(targetIds, { isFullTest });
      } catch (err) {
        console.error('Cloud batch Full Test update failed:', err);
      }
    }

    await recordChangeLog({
      actor: (actorName || '').trim() || (actorRole === 'admin' ? 'Admin' : 'QC'),
      actorRole,
      action: 'batch_full_test',
      target: `批量 (${targetIds.length} 個點位)`,
      summary: isFullTest ? '批量標記為 Full Test' : '批量取消 Full Test 標記',
    });
  };

  const batchUpdateCylinderTest = async (
    targetIds: string[],
    isCylinderTest: boolean,
    actorName: string,
    actorRole: UserRole,
  ) => {
    if (!targetIds.length) return;
    const nowIso = new Date().toISOString();

    setData((prev) =>
      prev.map((item) => {
        if (!targetIds.includes(item.id)) return item;
        return sanitizeItem({ ...item, isCylinderTest, updatedAt: nowIso }) || item;
      }),
    );

    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateBatchFields(targetIds, { isCylinderTest });
      } catch (err) {
        console.error('Cloud batch Cylinder Test update failed:', err);
      }
    }

    await recordChangeLog({
      actor: (actorName || '').trim() || (actorRole === 'admin' ? 'Admin' : 'QC'),
      actorRole,
      action: 'batch_cylinder_test',
      target: `批量 (${targetIds.length} 個點位)`,
      summary: isCylinderTest ? '批量標記為 Cylinder Test' : '批量取消 Cylinder Test 標記',
    });
  };

  const addItem = async (newItem: TuItem) => {
    setData((prev) => [newItem, ...prev]);
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveItem(newItem);
      } catch (err) {
        console.error('Cloud add failed:', err);
      }
    }
  };

  const editItem = async (updated: TuItem) => {
    setData((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveItem(updated);
      } catch (err) {
        console.error('Cloud update failed:', err);
      }
    }
  };

  const deleteItem = async (id: string) => {
    setData((prev) => prev.filter((item) => item.id !== id));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.deleteItem(id);
      } catch (err) {
        console.error('Cloud delete failed:', err);
      }
    }
  };

  const deleteItemsByIds = async (ids: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids);
    setData((prev) => prev.filter((item) => !idSet.has(item.id)));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.deleteBatch(ids);
      } catch (err) {
        console.error('Cloud batch delete failed:', err);
      }
    }
  };

  const addImportRecords = async (records: ImportRecord[]) => {
    if (!records.length) return;
    setImportHistory((prev) => sortImportHistory([...records, ...prev]));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveImportRecords(records);
      } catch (err) {
        console.error('Cloud save import history failed:', err);
      }
    }
  };

  const deleteImportRecord = async (id: string) => {
    setImportHistory((prev) => prev.filter((rec) => rec.id !== id));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.deleteImportRecord(id);
      } catch (err) {
        console.error('Cloud delete import record failed:', err);
      }
    }
  };

  const clearImportHistory = async () => {
    const current = [...importHistory];
    setImportHistory([]);
    try {
      localStorage.removeItem(IMPORT_HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.clearImportHistory(current);
      } catch (err) {
        console.error('Cloud clear import history failed:', err);
      }
    }
  };

  const saveInspectors = async (names: string[]) => {
    // Preserve exact order set by Admin while removing blanks & duplicates
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const raw of names) {
      const trimmed = raw.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        ordered.push(trimmed);
      }
    }
    setQcInspectors(ordered);
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveInspectors(ordered);
      } catch (err) {
        console.error('Cloud save inspectors failed:', err);
      }
    }
  };

  const saveQuickRemarks = async (messages: string[]) => {
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const raw of messages) {
      const trimmed = raw.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        ordered.push(trimmed);
      }
    }
    setQuickRemarks(ordered);
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveQuickRemarks(ordered);
      } catch (err) {
        console.error('Cloud save quick remarks failed:', err);
      }
    }
  };

  const saveQcCriteria = async (next: QcTestCriteriaByGas) => {
    const sanitized = sanitizeQcCriteria(next);
    setQcCriteria(sanitized);
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveQcCriteria(sanitized);
      } catch (err) {
        console.error('Cloud save QC criteria failed:', err);
      }
    }
  };

  const saveReportColumns = async (next: ReportColumnConfig[]) => {
    const sanitized = sanitizeReportColumns(next);
    setReportColumns(sanitized);
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveReportColumns(sanitized);
      } catch (err) {
        console.error('Cloud save report columns failed:', err);
      }
    }
  };

  const saveViewDisplayConfig = async (next: ViewDisplayConfig) => {
    const sanitized = sanitizeViewDisplayConfig(next);
    setViewDisplayConfig(sanitized);
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveViewDisplayConfig(sanitized);
      } catch (err) {
        console.error('Cloud save view display config failed:', err);
      }
    }
  };

  const addHandoverMessage = async (
    content: string,
    actor: string,
    actorRole: UserRole,
  ): Promise<boolean> => {
    if (actorRole !== 'admin' && actorRole !== 'qc') return false;
    const trimmed = content.trim();
    if (!trimmed) return false;

    const msg: HandoverMessage = {
      id: `HND-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      content: trimmed,
      author: (actor || '').trim() || (actorRole === 'admin' ? 'Admin' : 'QC'),
      authorRole: actorRole,
      createdAt: new Date().toISOString(),
      pinned: false,
      resolved: false,
    };

    setHandoverMessages((prev) => sortHandoverMessages([msg, ...prev]));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveHandoverMessage(msg);
      } catch (err) {
        console.error('Cloud save handover message failed:', err);
      }
    }
    return true;
  };

  const toggleHandoverResolved = async (id: string, actor: string) => {
    const target = handoverMessages.find((m) => m.id === id);
    if (!target) return;

    const nextResolved = !target.resolved;
    const nowIso = new Date().toISOString();
    const resolvedBy = nextResolved ? actor.trim() || 'Admin' : '';
    const resolvedAt = nextResolved ? nowIso : '';

    setHandoverMessages((prev) =>
      sortHandoverMessages(
        prev.map((m) =>
          m.id === id ? { ...m, resolved: nextResolved, resolvedBy, resolvedAt } : m,
        ),
      ),
    );
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateHandoverMessage(id, {
          resolved: nextResolved,
          resolvedBy,
          resolvedAt,
        });
      } catch (err) {
        console.error('Cloud update handover resolved failed:', err);
      }
    }
  };

  const toggleHandoverPinned = async (id: string) => {
    const target = handoverMessages.find((m) => m.id === id);
    if (!target) return;

    const nextPinned = !target.pinned;
    setHandoverMessages((prev) =>
      sortHandoverMessages(prev.map((m) => (m.id === id ? { ...m, pinned: nextPinned } : m))),
    );
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.updateHandoverMessage(id, { pinned: nextPinned });
      } catch (err) {
        console.error('Cloud update handover pinned failed:', err);
      }
    }
  };

  const deleteHandoverMessage = async (
    id: string,
    actor: string,
    actorRole: UserRole,
  ): Promise<boolean> => {
    const target = handoverMessages.find((m) => m.id === id);
    if (!target) return false;
    if (!canDeleteHandoverMessage(actorRole, actor, target)) return false;

    setHandoverMessages((prev) => prev.filter((m) => m.id !== id));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.deleteHandoverMessage(id);
      } catch (err) {
        console.error('Cloud delete handover message failed:', err);
      }
    }

    const preview =
      target.content.replace(/\s+/g, ' ').slice(0, 120) +
      (target.content.length > 120 ? '...' : '');
    await recordChangeLog({
      actor: (actor || '').trim() || (actorRole === 'admin' ? 'Admin' : 'QC'),
      actorRole,
      action: 'delete_handover',
      target: `交接訊息（原發布者：${target.author}）`,
      summary: `刪除交接訊息：「${preview}」`,
    });

    return true;
  };

  const saveQcSchedule = async (schedule: SavedQcSchedule) => {
    const nowIso = new Date().toISOString();
    const record: SavedQcSchedule = {
      ...schedule,
      updatedAt: nowIso,
      createdAt: schedule.createdAt || nowIso,
    };
    setQcSchedules((prev) =>
      sortSavedSchedules([record, ...prev.filter((s) => s.id !== record.id)]),
    );
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveQcSchedule(record);
      } catch (err) {
        console.error('Cloud save QC schedule failed:', err);
      }
    }
  };

  const deleteQcSchedule = async (id: string) => {
    setQcSchedules((prev) => prev.filter((s) => s.id !== id));
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.deleteQcSchedule(id);
      } catch (err) {
        console.error('Cloud delete QC schedule failed:', err);
      }
    }
  };

  const appendItems = async (freshItems: TuItem[]) => {
    setData((prev) => [...prev, ...freshItems]);
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.saveBatch(freshItems);
      } catch (err) {
        console.error('Cloud batch save failed:', err);
      }
    }
  };

  const replaceAllItems = async (currentItems: TuItem[], restoredItems: TuItem[]) => {
    setData(restoredItems);
    if (isFirebaseConfigured) {
      await firebaseOps.replaceAll(currentItems, restoredItems);
    }
  };

  const clearAllItems = async (itemsToDelete: TuItem[]) => {
    setData([]);
    try {
      localStorage.removeItem(DATA_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    if (isFirebaseConfigured) {
      try {
        await firebaseOps.clearAll(itemsToDelete);
      } catch (err) {
        console.error('Cloud clear failed:', err);
      }
    }
  };

  return {
    data,
    importHistory,
    changeLogs,
    qcInspectors,
    quickRemarks,
    qcCriteria,
    reportColumns,
    viewDisplayConfig,
    handoverMessages,
    qcSchedules,
    isCloudConnected,
    isSyncing,
    recordChangeLog,
    clearChangeLogs,
    updateStatus,
    updateRemark,
    flushRemark,
    appendQuickRemarkToItem,
    updateTestResults,
    batchUpdateStatus,
    batchUpdateCylinderStatus,
    batchUpdateInspectionTime,
    batchUpdateFullTest,
    batchUpdateCylinderTest,
    batchUpdateInspectionMeta,
    addItem,
    editItem,
    deleteItem,
    deleteItemsByIds,
    addImportRecords,
    deleteImportRecord,
    clearImportHistory,
    saveInspectors,
    saveQuickRemarks,
    saveQcCriteria,
    saveReportColumns,
    saveViewDisplayConfig,
    addHandoverMessage,
    toggleHandoverResolved,
    toggleHandoverPinned,
    deleteHandoverMessage,
    saveQcSchedule,
    deleteQcSchedule,
    appendItems,
    replaceAllItems,
    clearAllItems,
  };
};
