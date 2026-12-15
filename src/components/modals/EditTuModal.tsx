import type React from 'react';
import { ClipboardPlus, X } from 'lucide-react';
import { GAS_CONFIG, GAS_KEYS } from '../../config/constants';
import type { TuItem } from '../../types/qc';
import { appendQuickRemark } from '../../utils/normalizers';

interface EditTuModalProps {
  editingItem: TuItem | null;
  qcInspectors: string[];
  quickRemarks: string[];
  uniqueFloors: string[];
  canUseHandoverBoard?: boolean;
  onCopyToHandover?: (item: TuItem) => void;
  onChange: (next: TuItem) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

const isoToLocalInput = (iso: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const localInputToIso = (val: string): string => {
  if (!val) return '';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
};

export function EditTuModal({
  editingItem,
  qcInspectors,
  quickRemarks,
  uniqueFloors,
  canUseHandoverBoard = false,
  onCopyToHandover,
  onChange,
  onClose,
  onSubmit,
}: EditTuModalProps) {
  if (!editingItem) return null;

  const inspectorOptions = Array.from(new Set(['Admin', ...qcInspectors]));
  const floorOptions = uniqueFloors.filter((f) => f !== '未指定樓層');

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-fadeIn max-h-[90vh] overflow-y-auto custom-scrollbar">
        <div className="flex justify-between items-center border-b border-slate-100 pb-3">
          <h3 className="font-bold text-slate-800 text-base">編輯點位</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">TU 編號 *</label>
            <input
              type="text"
              value={editingItem.tuNo}
              onChange={(e) => onChange({ ...editingItem, tuNo: e.target.value })}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500 font-mono"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">氣體種類</label>
              <select
                value={editingItem.gasType}
                onChange={(e) => onChange({ ...editingItem, gasType: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500"
              >
                {GAS_KEYS.map((gKey) => (
                  <option key={gKey} value={gKey}>
                    {GAS_CONFIG[gKey].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">AVSU</label>
              <input
                type="text"
                value={editingItem.supply}
                onChange={(e) => onChange({ ...editingItem, supply: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">樓層</label>
              <input
                type="text"
                list="edit-tu-floor-list"
                placeholder="例: 4/F、7/F、G/F"
                value={editingItem.floor || ''}
                onChange={(e) => onChange({ ...editingItem, floor: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500"
              />
              <datalist id="edit-tu-floor-list">
                {floorOptions.map((fl) => (
                  <option key={fl} value={fl} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">設施 / 病房描述</label>
              <input
                type="text"
                value={editingItem.facility}
                onChange={(e) => onChange({ ...editingItem, facility: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="font-semibold text-slate-700">檢驗備註</label>
              <div className="flex items-center space-x-3">
                {canUseHandoverBoard && onCopyToHandover && (
                  <button
                    type="button"
                    onClick={() => onCopyToHandover(editingItem)}
                    className="inline-flex items-center space-x-1 text-[11px] text-indigo-600 hover:text-indigo-700 hover:underline font-medium"
                  >
                    <ClipboardPlus className="w-3.5 h-3.5" />
                    <span>複製至交接訊息版</span>
                  </button>
                )}
                {editingItem.remark && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...editingItem, remark: '' })}
                    className="text-[11px] text-slate-400 hover:text-rose-600 font-medium"
                  >
                    清空
                  </button>
                )}
              </div>
            </div>
            <textarea
              rows={2}
              value={editingItem.remark || ''}
              onChange={(e) => onChange({ ...editingItem, remark: e.target.value })}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500"
              placeholder="輸入備註..."
            />
            {quickRemarks.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {quickRemarks.map((msg) => (
                  <button
                    key={msg}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...editingItem,
                        remark: appendQuickRemark(editingItem.remark || '', msg),
                      })
                    }
                    className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-md text-[11px] font-medium transition"
                  >
                    + {msg}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Target Date & Inspection Metadata (Admin editable) */}
          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center gap-4 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              <label className="inline-flex items-center space-x-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.isFullTest)}
                  onChange={(e) => onChange({ ...editingItem, isFullTest: e.target.checked })}
                  className="rounded text-violet-600 focus:ring-violet-500 w-4 h-4"
                />
                <span className="font-semibold text-violet-900">Full Test</span>
              </label>
              <label className="inline-flex items-center space-x-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(editingItem.isCylinderTest)}
                  onChange={(e) => onChange({ ...editingItem, isCylinderTest: e.target.checked })}
                  className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4"
                />
                <span className="font-semibold text-amber-900">Cylinder Test</span>
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">預計完成日期</label>
                {editingItem.targetDate && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...editingItem, targetDate: '' })}
                    className="text-[11px] text-slate-400 hover:text-rose-600 font-medium"
                  >
                    清除
                  </button>
                )}
              </div>
              <input
                type="date"
                value={editingItem.targetDate || ''}
                onChange={(e) => onChange({ ...editingItem, targetDate: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500 font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">檢驗人員</label>
                <input
                  type="text"
                  list="edit-qc-inspector-list"
                  value={editingItem.inspectedBy || ''}
                  onChange={(e) => onChange({ ...editingItem, inspectedBy: e.target.value })}
                  placeholder="選擇或輸入檢驗人員"
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500"
                />
                <datalist id="edit-qc-inspector-list">
                  {inspectorOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">檢驗日期時間</label>
                  <div className="space-x-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...editingItem, inspectedAt: new Date().toISOString() })
                      }
                      className="text-sky-600 hover:underline font-medium"
                    >
                      現在
                    </button>
                    {editingItem.inspectedAt && (
                      <button
                        type="button"
                        onClick={() => onChange({ ...editingItem, inspectedAt: '' })}
                        className="text-slate-400 hover:text-rose-600 font-medium"
                      >
                        清除
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="datetime-local"
                  value={isoToLocalInput(editingItem.inspectedAt)}
                  onChange={(e) =>
                    onChange({ ...editingItem, inspectedAt: localInputToIso(e.target.value) })
                  }
                  className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500 font-mono"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-50 font-semibold"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl font-semibold shadow-xs"
            >
              儲存更新
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
