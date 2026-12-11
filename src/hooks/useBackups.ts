import { useEffect, useState } from 'react';
import { BACKUP_STORAGE_KEY, MAX_BACKUPS } from '../config/constants';
import type { BackupSnapshot, ToastNotification, TuItem } from '../types/qc';

const loadInitialBackups = (): BackupSnapshot[] => {
  try {
    const saved = localStorage.getItem(BACKUP_STORAGE_KEY);
    const parsed: unknown = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? (parsed as BackupSnapshot[]) : [];
  } catch {
    return [];
  }
};

export const useBackups = (
  showToast: (msg: string, type?: ToastNotification['type']) => void,
) => {
  const [backups, setBackups] = useState<BackupSnapshot[]>(loadInitialBackups);

  useEffect(() => {
    const persistBackups = (list: BackupSnapshot[]): boolean => {
      try {
        localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(list));
        return true;
      } catch {
        return false;
      }
    };

    if (!persistBackups(backups) && backups.length > 1) {
      let trimmed = [...backups];
      while (trimmed.length > 1 && !persistBackups(trimmed)) {
        trimmed = trimmed.slice(0, -1);
      }
    }
  }, [backups]);

  const createSnapshot = (
    label = '手動備份',
    sourceData: TuItem[],
    silent = false,
  ): boolean => {
    if (!Array.isArray(sourceData) || sourceData.length === 0) {
      if (!silent) showToast('目前資料庫為空，無需建立備份', 'info');
      return false;
    }

    const snap: BackupSnapshot = {
      id: `BKP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: String(label || '手動備份').trim(),
      createdAt: new Date().toISOString(),
      count: sourceData.length,
      items: sourceData.map((item) => ({ ...item })),
    };

    setBackups((prev) => [snap, ...prev].slice(0, MAX_BACKUPS));
    if (!silent) {
      showToast(`已建立備份快照「${snap.label}」（${snap.count} 個點位）`, 'success');
    }
    return true;
  };

  const deleteSnapshot = (snapId: string) => {
    setBackups((prev) => prev.filter((b) => b.id !== snapId));
    showToast('已刪除該備份快照', 'info');
  };

  return {
    backups,
    createSnapshot,
    deleteSnapshot,
  };
};
