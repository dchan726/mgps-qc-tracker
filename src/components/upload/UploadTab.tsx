import type React from 'react';
import { useState } from 'react';
import {
  AlertTriangle,
  FileText,
  FileUp,
  History,
  PlusCircle,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { ImportRecord, ImportRecordStatus, PendingPdfImport } from '../../types/qc';
import { PdfImportPreview } from './PdfImportPreview';

interface UploadTabProps {
  isParsing: boolean;
  isCommittingImport: boolean;
  parseLogs: string[];
  pendingPdfImport: PendingPdfImport | null;
  importHistory: ImportRecord[];
  existingItemIds: Set<string>;
  onOpenAddModal: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onConfirmPdfImport: (
    selectedIds: Set<string>,
    targetDatesById: Record<string, string>,
    fullTestIds: Set<string>,
    cylinderTestIds: Set<string>,
  ) => Promise<void>;
  onCancelPdfImport: () => void;
  onDeleteImportedItems: (record: ImportRecord) => Promise<void>;
  onRemoveImportRecord: (recordId: string) => void;
  onClearImportHistory: () => void;
}

const STATUS_BADGE: Record<ImportRecordStatus, { label: string; className: string }> = {
  success: {
    label: '匯入成功',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  duplicate: {
    label: '皆為重複',
    className: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  empty: {
    label: '無符合點位',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  error: {
    label: '解析失敗',
    className: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

export function UploadTab({
  isParsing,
  isCommittingImport,
  parseLogs,
  pendingPdfImport,
  importHistory,
  existingItemIds,
  onOpenAddModal,
  onFileUpload,
  onConfirmPdfImport,
  onCancelPdfImport,
  onDeleteImportedItems,
  onRemoveImportRecord,
  onClearImportHistory,
}: UploadTabProps) {
  const [pendingDeleteRecord, setPendingDeleteRecord] = useState<ImportRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const getLiveCount = (record: ImportRecord) =>
    record.itemIds.filter((id) => existingItemIds.has(id)).length;

  const handleConfirmDeleteItems = async () => {
    if (!pendingDeleteRecord) return;
    setIsDeleting(true);
    try {
      await onDeleteImportedItems(pendingDeleteRecord);
      setPendingDeleteRecord(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-slate-800 text-lg flex items-center space-x-2">
            <FileUp className="w-5 h-5 text-sky-600" />
            <span>批量匯入圖紙 PDF 檔案</span>
          </h2>
          <button
            type="button"
            onClick={onOpenAddModal}
            className="flex items-center space-x-1.5 bg-sky-600 hover:bg-sky-500 text-white px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>手動新增點位</span>
          </button>
        </div>

        {/* File Dropzone */}
        <div className="border-2 border-dashed border-slate-300 hover:border-sky-500 rounded-2xl p-8 text-center transition bg-slate-50/50 hover:bg-sky-50/30">
          <input
            type="file"
            accept=".pdf"
            multiple
            onChange={onFileUpload}
            className="hidden"
            id="pdf-upload-input"
            disabled={isParsing}
          />
          <label htmlFor="pdf-upload-input" className="cursor-pointer space-y-3 block">
            <div className="w-14 h-14 bg-sky-100 text-sky-600 rounded-2xl flex items-center justify-center mx-auto">
              <UploadCloud className="w-8 h-8" />
            </div>
            <div>
              <span className="text-sm font-bold text-sky-700">點擊選擇多份 PDF 檔案</span>
            </div>
          </label>
        </div>

        {/* Parsing Status & Log Console */}
        {parseLogs.length > 0 && (
          <div className="bg-slate-900 text-slate-200 p-4 rounded-xl space-y-2 text-xs font-mono">
            <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-2">
              <span>解析控制台輸出</span>
              {isParsing && <span className="text-sky-400 animate-pulse">處理中...</span>}
            </div>
            <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-1">
              {parseLogs.map((log, idx) => (
                <div
                  key={idx}
                  className={
                    log.includes('錯誤')
                      ? 'text-rose-400'
                      : log.includes('成功') || log.includes('雲端同步')
                        ? 'text-emerald-400 font-bold'
                        : 'text-slate-300'
                  }
                >
                  {log}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Import Preview & Batch Target Date Confirmation Panel */}
      {pendingPdfImport && (
        <PdfImportPreview
          pendingImport={pendingPdfImport}
          isCommitting={isCommittingImport}
          onCancel={onCancelPdfImport}
          onConfirm={onConfirmPdfImport}
        />
      )}

      {/* Import History Panel */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-800 text-base flex items-center space-x-2">
            <History className="w-5 h-5 text-indigo-600" />
            <span>匯入紀錄</span>
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
              {importHistory.length}
            </span>
          </h3>

          {importHistory.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPendingDeleteRecord(null);
                onClearImportHistory();
              }}
              className="text-xs text-slate-500 hover:text-rose-600 font-medium transition"
            >
              清除全部紀錄
            </button>
          )}
        </div>

        {/* Inline Confirmation Banner for Deleting Imported Items */}
        {pendingDeleteRecord && (
          <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 space-y-3 animate-fadeIn">
            <div className="flex items-start space-x-2.5 text-rose-900">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold">確認刪除該次匯入的全部點位？</div>
                <p className="text-rose-800">
                  將移除由「<strong>{pendingDeleteRecord.fileName}</strong>」匯入的{' '}
                  <strong>{getLiveCount(pendingDeleteRecord)}</strong>{' '}
                  個現有點位並刪除此筆紀錄（刪除前會自動建立備份快照）。
                </p>
              </div>
            </div>
            <div className="flex justify-end space-x-2 text-xs">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setPendingDeleteRecord(null)}
                className="px-3 py-1.5 bg-white border border-rose-300 text-rose-900 rounded-lg hover:bg-rose-100 font-semibold"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDeleteItems()}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50"
              >
                {isDeleting ? '刪除中...' : '確認刪除點位'}
              </button>
            </div>
          </div>
        )}

        {importHistory.length === 0 ? (
          <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center text-xs text-slate-400">
            尚無匯入紀錄
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {importHistory.map((record) => {
              const badge = STATUS_BADGE[record.status];
              const liveCount = getLiveCount(record);

              return (
                <div
                  key={record.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition text-xs"
                >
                  <div className="flex items-start space-x-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 mt-0.5">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-800 truncate">
                          {record.fileName}
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span>{new Date(record.importedAt).toLocaleString('zh-HK')}</span>
                        <span>•</span>
                        <span>
                          新增 <strong className="text-emerald-700">{record.importedCount}</strong>{' '}
                          點
                        </span>
                        {record.duplicateCount > 0 && (
                          <>
                            <span>•</span>
                            <span>略過重複 {record.duplicateCount} 點</span>
                          </>
                        )}
                        {record.nistOnlyCount > 0 && (
                          <>
                            <span>•</span>
                            <span>含 {record.nistOnlyCount} 個 NIST 接頭</span>
                          </>
                        )}
                        {record.error && (
                          <>
                            <span>•</span>
                            <span className="text-rose-600">{record.error}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0 self-end sm:self-center">
                    {liveCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteRecord(record)}
                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold transition"
                      >
                        刪除匯入點位 ({liveCount})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (pendingDeleteRecord?.id === record.id) setPendingDeleteRecord(null);
                        onRemoveImportRecord(record.id);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100 transition"
                      title="僅移除此紀錄"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
