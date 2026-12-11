import type React from 'react';
import { useEffect, useState } from 'react';
import { CalendarClock, X } from 'lucide-react';

export interface BatchAuditUpdateFields {
  targetDate?: string;
  inspectedBy?: string;
  inspectedAt?: string;
}

interface BatchAuditModalProps {
  isOpen: boolean;
  selectedCount: number;
  qcInspectors: string[];
  onClose: () => void;
  onSubmit: (fields: BatchAuditUpdateFields) => Promise<void>;
}

const getNowLocalInput = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const getTodayDateInput = (): string => getNowLocalInput().slice(0, 10);

export function BatchAuditModal({
  isOpen,
  selectedCount,
  qcInspectors,
  onClose,
  onSubmit,
}: BatchAuditModalProps) {
  const [applyTargetDate, setApplyTargetDate] = useState(true);
  const [targetDateValue, setTargetDateValue] = useState('');
  const [applyInspector, setApplyInspector] = useState(false);
  const [inspectorValue, setInspectorValue] = useState('');
  const [applyTime, setApplyTime] = useState(false);
  const [timeValue, setTimeValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setApplyTargetDate(true);
      setTargetDateValue(getTodayDateInput());
      setApplyInspector(false);
      setInspectorValue(qcInspectors[0] || 'Admin');
      setApplyTime(false);
      setTimeValue(getNowLocalInput());
    }
  }, [isOpen, qcInspectors]);

  if (!isOpen) return null;

  const inspectorOptions = Array.from(new Set(['Admin', ...qcInspectors]));
  const canSubmit = (applyTargetDate || applyInspector || applyTime) && !isSaving;

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit) return;

    const fields: BatchAuditUpdateFields = {};
    if (applyTargetDate) {
      fields.targetDate = targetDateValue.trim();
    }
    if (applyInspector) {
      fields.inspectedBy = inspectorValue.trim();
    }
    if (applyTime) {
      if (!timeValue) {
        fields.inspectedAt = '';
      } else {
        const parsed = new Date(timeValue);
        fields.inspectedAt = Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
      }
    }

    setIsSaving(true);
    try {
      await onSubmit(fields);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-fadeIn">
        <div className="flex justify-between items-center border-b border-slate-100 pb-3">
          <h3 className="font-bold text-slate-800 text-base flex items-center space-x-2">
            <CalendarClock className="w-5 h-5 text-indigo-600" />
            <span>批量修改檢驗紀錄 / 預計日期（{selectedCount} 點）</span>
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4 text-xs">
          {/* Target Date Field */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center space-x-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyTargetDate}
                  onChange={(e) => setApplyTargetDate(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>修改預計完成日期</span>
              </label>
              {applyTargetDate && targetDateValue && (
                <button
                  type="button"
                  onClick={() => setTargetDateValue('')}
                  className="text-[11px] text-slate-400 hover:text-rose-600 font-medium"
                >
                  清除日期
                </button>
              )}
            </div>
            {applyTargetDate && (
              <input
                type="date"
                value={targetDateValue}
                onChange={(e) => setTargetDateValue(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            )}
          </div>

          {/* Inspector Field */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="flex items-center space-x-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={applyInspector}
                onChange={(e) => setApplyInspector(e.target.checked)}
                className="rounded text-indigo-600 focus:ring-indigo-500"
              />
              <span>修改檢驗人員</span>
            </label>
            {applyInspector && (
              <div>
                <input
                  type="text"
                  list="batch-qc-inspector-list"
                  value={inspectorValue}
                  onChange={(e) => setInspectorValue(e.target.value)}
                  placeholder="選擇或輸入檢驗人員（留空可清除）"
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <datalist id="batch-qc-inspector-list">
                  {inspectorOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
            )}
          </div>

          {/* Datetime Field */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <label className="flex items-center space-x-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyTime}
                  onChange={(e) => setApplyTime(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>修改檢驗日期時間</span>
              </label>
              {applyTime && (
                <div className="space-x-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTimeValue(getNowLocalInput())}
                    className="text-sky-600 hover:underline font-medium"
                  >
                    現在
                  </button>
                  {timeValue && (
                    <button
                      type="button"
                      onClick={() => setTimeValue('')}
                      className="text-slate-400 hover:text-rose-600 font-medium"
                    >
                      清除
                    </button>
                  )}
                </div>
              )}
            </div>
            {applyTime && (
              <input
                type="datetime-local"
                value={timeValue}
                onChange={(e) => setTimeValue(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            )}
          </div>

          <div className="flex justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-semibold shadow-xs"
            >
              {isSaving ? '更新中...' : '確認批量套用'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
