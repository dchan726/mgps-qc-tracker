import type React from 'react';
import { AlertTriangle, ArchiveRestore, Download, Trash2, Upload, X } from 'lucide-react';
import { MAX_BACKUPS } from '../../config/constants';
import type { BackupSnapshot, PendingRestore } from '../../types/qc';

interface BackupModalProps {
  isOpen: boolean;
  currentCount: number;
  isCloudConnected: boolean;
  backups: BackupSnapshot[];
  backupNote: string;
  onBackupNoteChange: (note: string) => void;
  pendingRestore: PendingRestore | null;
  isRestoring: boolean;
  onClose: () => void;
  onCreateSnapshot: () => void;
  onExportJson: () => void;
  onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectSnapshotRestore: (snap: BackupSnapshot) => void;
  onCancelPendingRestore: () => void;
  onConfirmRestore: () => void;
  onDeleteSnapshot: (snapId: string) => void;
}

export function BackupModal({
  isOpen,
  currentCount,
  isCloudConnected,
  backups,
  backupNote,
  onBackupNoteChange,
  pendingRestore,
  isRestoring,
  onClose,
  onCreateSnapshot,
  onExportJson,
  onImportJson,
  onSelectSnapshotRestore,
  onCancelPendingRestore,
  onConfirmRestore,
  onDeleteSnapshot,
}: BackupModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] flex flex-col animate-fadeIn">
        <div className="flex justify-between items-center border-b border-slate-100 pb-3 shrink-0">
          <div>
            <h3 className="font-bold text-slate-800 text-base flex items-center space-x-2">
              <ArchiveRestore className="w-5 h-5 text-indigo-600" />
              <span>資料庫備份與還原</span>
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Inline Restore Confirmation Banner */}
        {pendingRestore && (
          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-3 shrink-0 animate-fadeIn">
            <div className="flex items-start space-x-2.5 text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold">確認還原資料庫？</div>
                <p className="text-amber-800">
                  即將以「<strong>{pendingRestore.label}</strong>」（共{' '}
                  <strong>{pendingRestore.items.length}</strong> 個點位）覆蓋目前資料庫（現有{' '}
                  {currentCount} 個點位）
                  {isCloudConnected ? '，並同步更新至 Firebase 雲端' : ''}
                  。系統會在還原前自動備份現有資料。
                </p>
              </div>
            </div>
            <div className="flex justify-end space-x-2 text-xs">
              <button
                type="button"
                disabled={isRestoring}
                onClick={onCancelPendingRestore}
                className="px-3 py-1.5 bg-white border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 font-semibold"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={onConfirmRestore}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
              >
                {isRestoring ? '還原同步中...' : '確認還原'}
              </button>
            </div>
          </div>
        )}

        {/* Manual Snapshot & JSON Export/Import Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
            <div className="font-bold text-slate-700">
              建立本機快照 (目前 {currentCount} 個點位)
            </div>
            <div className="flex space-x-2">
              <input
                type="text"
                placeholder="備份說明（例：4F 檢驗前）"
                value={backupNote}
                onChange={(e) => onBackupNoteChange(e.target.value)}
                className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={onCreateSnapshot}
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap transition"
              >
                建立快照
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
            <div className="font-bold text-slate-700">檔案備份 (跨裝置 / 永久保存)</div>
            <div className="flex space-x-2">
              <button
                type="button"
                onClick={onExportJson}
                className="flex-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-lg font-semibold flex items-center justify-center space-x-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>下載 JSON</span>
              </button>
              <label className="flex-1 bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 rounded-lg font-semibold flex items-center justify-center space-x-1.5 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5" />
                <span>匯入還原</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={onImportJson}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Snapshot History List */}
        <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2 min-h-[160px]">
          <div className="text-xs font-bold text-slate-600 sticky top-0 bg-white py-1">
            已儲存快照紀錄 ({backups.length}/{MAX_BACKUPS})
          </div>
          {backups.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center text-xs text-slate-400">
              暫無備份快照
            </div>
          ) : (
            backups.map((snap) => (
              <div
                key={snap.id}
                className="border border-slate-200 hover:border-indigo-300 rounded-xl p-3 flex items-center justify-between gap-3 transition bg-white"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 text-xs truncate">{snap.label}</div>
                  <div className="text-[11px] text-slate-500 flex items-center space-x-2 mt-0.5">
                    <span>{new Date(snap.createdAt).toLocaleString('zh-HK')}</span>
                    <span>•</span>
                    <span className="font-semibold text-indigo-700">{snap.count} 個點位</span>
                  </div>
                </div>
                <div className="flex items-center space-x-1.5 shrink-0 text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectSnapshotRestore(snap)}
                    className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-semibold transition"
                  >
                    還原
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSnapshot(snap.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100 transition"
                    title="刪除此快照"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
