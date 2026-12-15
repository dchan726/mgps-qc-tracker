import type React from 'react';
import { X } from 'lucide-react';
import { GAS_CONFIG, GAS_KEYS } from '../../config/constants';
import { detectGasCode } from '../../services/pdfParser';
import type { NewTuFormState, QcStatus } from '../../types/qc';
import {
  appendQuickRemark,
  cleanSupplyZone,
  extractFloor,
  extractTower,
} from '../../utils/normalizers';

interface AddTuModalProps {
  isOpen: boolean;
  form: NewTuFormState;
  uniqueTowers: string[];
  uniqueFloors: string[];
  uniqueSupplies: string[];
  quickRemarks: string[];
  onChange: (next: NewTuFormState) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

export function AddTuModal({
  isOpen,
  form,
  uniqueTowers,
  uniqueFloors,
  uniqueSupplies,
  quickRemarks,
  onChange,
  onClose,
  onSubmit,
}: AddTuModalProps) {
  if (!isOpen) return null;

  const towerOptions = uniqueTowers.filter((t) => t !== '其他 / 未指定大樓');
  const floorOptions = uniqueFloors.filter((f) => f !== '未指定樓層');
  const supplyOptions = uniqueSupplies.filter((s) => s !== '未分類 AVSU');

  const handleTuNoChange = (value: string) => {
    const next: NewTuFormState = { ...form, tuNo: value };

    // Auto-fill filter fields from standard TU / NIST code when recognizable
    const upper = value.toUpperCase();
    if (/\/(OXY|VAC|MA4|SA7|N2O|ENTONOX|CO2)\//.test(upper)) {
      next.gasType = detectGasCode(value, form.gasType);
    }
    if (!form.supply) {
      const derivedSupply = cleanSupplyZone('', value);
      if (derivedSupply !== '未分類 AVSU' && /AVSU/i.test(derivedSupply)) {
        next.supply = derivedSupply;
      }
    }
    if (!form.tower) {
      const derivedTower = extractTower('', value, '');
      if (derivedTower !== '其他 / 未指定大樓') {
        next.tower = derivedTower;
      }
    }
    if (!form.floor) {
      const derivedFloor = extractFloor('', '', value);
      if (derivedFloor !== '未指定樓層') {
        next.floor = derivedFloor;
      }
    }

    onChange(next);
  };

  const handleSupplyChange = (value: string) => {
    const next: NewTuFormState = { ...form, supply: value };
    if (value) {
      const derivedTower = extractTower(value, '', '');
      if (!form.tower && derivedTower !== '其他 / 未指定大樓') {
        next.tower = derivedTower;
      }
      const derivedFloor = extractFloor('', value, '');
      if (!form.floor && derivedFloor !== '未指定樓層') {
        next.floor = derivedFloor;
      }
    }
    onChange(next);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-fadeIn max-h-[90vh] overflow-y-auto custom-scrollbar">
        <div className="flex justify-between items-center border-b border-slate-100 pb-3">
          <h3 className="font-bold text-slate-800 text-base">手動新增點位</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 text-xs">
          {/* Primary Code */}
          <div>
            <label className="font-semibold text-slate-700 block mb-1">TU / NIST 編號 *</label>
            <input
              type="text"
              placeholder="例: T5/7F/AVSU701/TU/OXY/01"
              value={form.tuNo}
              onChange={(e) => handleTuNoChange(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500 font-mono"
              required
            />
          </div>

          {/* Filter-Aligned Classification Fields */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
            <div className="text-[11px] font-bold text-slate-600">篩選分類欄位</div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">氣體種類 *</label>
                <select
                  value={form.gasType}
                  onChange={(e) => onChange({ ...form, gasType: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500"
                >
                  {GAS_KEYS.map((gKey) => (
                    <option key={gKey} value={gKey}>
                      {GAS_CONFIG[gKey].name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">QC 狀態 *</label>
                <select
                  value={form.status}
                  onChange={(e) => onChange({ ...form, status: e.target.value as QcStatus })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500"
                >
                  <option value="Pending">未開始</option>
                  <option value="Completed">已合格完成</option>
                  <option value="Defect">有缺失/需跟進</option>
                </select>
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">AVSU *</label>
              <input
                type="text"
                list="add-tu-supply-list"
                placeholder="選擇現有 AVSU 或輸入新編號（例: T5/7F/AVSU701）"
                value={form.supply}
                onChange={(e) => handleSupplyChange(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500"
                required
              />
              <datalist id="add-tu-supply-list">
                {supplyOptions.map((sup) => (
                  <option key={sup} value={sup} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">大樓/座 *</label>
                <input
                  type="text"
                  list="add-tu-tower-list"
                  placeholder="例: T5、BLOCK D"
                  value={form.tower}
                  onChange={(e) => onChange({ ...form, tower: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500"
                  required
                />
                <datalist id="add-tu-tower-list">
                  {towerOptions.map((tw) => (
                    <option key={tw} value={tw} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">樓層 *</label>
                <input
                  type="text"
                  list="add-tu-floor-list"
                  placeholder="例: 4/F、7/F、G/F"
                  value={form.floor}
                  onChange={(e) => onChange({ ...form, floor: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500"
                  required
                />
                <datalist id="add-tu-floor-list">
                  {floorOptions.map((fl) => (
                    <option key={fl} value={fl} />
                  ))}
                </datalist>
              </div>
            </div>
          </div>

          {/* Optional Details */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">設施 / 病房（選填）</label>
              <input
                type="text"
                placeholder="例: 6-Bed Room"
                value={form.facility}
                onChange={(e) => onChange({ ...form, facility: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">SoA 編號（選填）</label>
              <input
                type="text"
                placeholder="例: 1.11.1.01"
                value={form.soaItem}
                onChange={(e) => onChange({ ...form, soaItem: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                預計完成日期（選填）
              </label>
              <input
                type="date"
                value={form.targetDate}
                onChange={(e) => onChange({ ...form, targetDate: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500 font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">檢驗備註（選填）</label>
                {form.remark && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...form, remark: '' })}
                    className="text-[11px] text-slate-400 hover:text-rose-600 font-medium"
                  >
                    清空
                  </button>
                )}
              </div>
              <input
                type="text"
                placeholder="新增檢驗備註或缺失細節..."
                value={form.remark}
                onChange={(e) => onChange({ ...form, remark: e.target.value })}
                className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {quickRemarks.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {quickRemarks.map((msg) => (
                <button
                  key={msg}
                  type="button"
                  onClick={() => onChange({ ...form, remark: appendQuickRemark(form.remark, msg) })}
                  className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-md text-[11px] font-medium transition"
                >
                  + {msg}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
            <label className="inline-flex items-center space-x-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isFullTest}
                onChange={(e) => onChange({ ...form, isFullTest: e.target.checked })}
                className="rounded text-violet-600 focus:ring-violet-500 w-4 h-4"
              />
              <span className="font-semibold text-violet-900">Full Test</span>
            </label>
            <label className="inline-flex items-center space-x-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.isCylinderTest}
                onChange={(e) => onChange({ ...form, isCylinderTest: e.target.checked })}
                className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4"
              />
              <span className="font-semibold text-amber-900">Cylinder Test</span>
            </label>
          </div>

          <div className="flex justify-end space-x-2 pt-2">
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
              確認新增
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
