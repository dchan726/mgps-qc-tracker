import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  FlaskConical,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { GAS_CONFIG, GAS_KEYS } from '../../config/constants';
import type {
  KnownGasType,
  QcTestCriteriaByGas,
  QcTestCriterion,
  QcTestInputType,
  QcTestScope,
} from '../../types/qc';
import {
  DEFAULT_HTM0201_CRITERIA,
  cloneQcCriteria,
  getDefaultCriteriaForGas,
} from '../../utils/qcCriteria';

interface QcCriteriaSettingsProps {
  qcCriteria: QcTestCriteriaByGas;
  onSaveCriteria: (next: QcTestCriteriaByGas) => Promise<void>;
}

interface NewCriterionForm {
  name: string;
  scope: QcTestScope;
  inputType: QcTestInputType;
  min: string;
  max: string;
  unit: string;
  criteriaText: string;
}

const INITIAL_NEW_CRITERION: NewCriterionForm = {
  name: '',
  scope: 'all',
  inputType: 'number',
  min: '',
  max: '',
  unit: '',
  criteriaText: '',
};

const parseOptionalNumber = (raw: string): number | undefined => {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
};

export function QcCriteriaSettings({ qcCriteria, onSaveCriteria }: QcCriteriaSettingsProps) {
  const [selectedGas, setSelectedGas] = useState<KnownGasType>('OXY');
  const [draft, setDraft] = useState<QcTestCriteriaByGas>(() => cloneQcCriteria(qcCriteria));
  const [newForm, setNewForm] = useState<NewCriterionForm>(INITIAL_NEW_CRITERION);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(cloneQcCriteria(qcCriteria));
    setIsDirty(false);
  }, [qcCriteria]);

  const currentList = draft[selectedGas] || [];

  const updateGasList = (updater: (list: QcTestCriterion[]) => QcTestCriterion[]) => {
    setDraft((prev) => ({
      ...prev,
      [selectedGas]: updater(prev[selectedGas] || []),
    }));
    setIsDirty(true);
  };

  const handleUpdateCriterion = (id: string, patch: Partial<QcTestCriterion>) => {
    updateGasList((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= currentList.length) return;
    updateGasList((list) => {
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleDelete = (id: string) => {
    updateGasList((list) => list.filter((c) => c.id !== id));
  };

  const handleAddCriterion = () => {
    const name = newForm.name.trim();
    if (!name) return;

    const min = newForm.inputType === 'number' ? parseOptionalNumber(newForm.min) : undefined;
    const max = newForm.inputType === 'number' ? parseOptionalNumber(newForm.max) : undefined;
    const unit = newForm.inputType === 'number' ? newForm.unit.trim() : '';
    const criteriaText = newForm.inputType !== 'number' ? newForm.criteriaText.trim() : '';

    const item: QcTestCriterion = {
      id: `custom_${selectedGas.toLowerCase()}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      scope: newForm.scope,
      inputType: newForm.inputType,
      ...(unit ? { unit } : {}),
      ...(min !== undefined ? { min } : {}),
      ...(max !== undefined ? { max } : {}),
      ...(criteriaText ? { criteriaText } : {}),
      enabled: true,
    };

    updateGasList((list) => [...list, item]);
    setNewForm(INITIAL_NEW_CRITERION);
  };

  const handleResetCurrentGas = () => {
    updateGasList(() => getDefaultCriteriaForGas(selectedGas));
  };

  const handleResetAllGases = () => {
    setDraft(cloneQcCriteria(DEFAULT_HTM0201_CRITERIA));
    setIsDirty(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveCriteria(cloneQcCriteria(draft));
      setIsDirty(false);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <h3 className="font-bold text-slate-800 text-sm flex items-center space-x-2">
          <FlaskConical className="w-4 h-4 text-sky-600" />
          <span>QC 測試項目與準則</span>
        </h3>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={handleResetCurrentGas}
            className="px-2.5 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg font-medium transition"
          >
            恢復 {GAS_CONFIG[selectedGas].name} 預設
          </button>
          <button
            type="button"
            onClick={handleResetAllGases}
            className="inline-flex items-center space-x-1 px-2.5 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg font-medium transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>全部恢復 HTM 02-01</span>
          </button>
          <button
            type="button"
            disabled={isSaving || !isDirty}
            onClick={() => void handleSave()}
            className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white rounded-lg font-semibold shadow-xs transition"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isSaving ? '儲存中...' : '儲存測試準則'}</span>
          </button>
        </div>
      </div>

      {/* Gas Selector Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 w-fit">
        {GAS_KEYS.map((gKey) => {
          const list = draft[gKey] || [];
          const enabledCount = list.filter((c) => c.enabled).length;
          const active = selectedGas === gKey;
          return (
            <button
              key={gKey}
              type="button"
              onClick={() => setSelectedGas(gKey)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center space-x-1.5 ${
                active
                  ? 'bg-white text-sky-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{GAS_CONFIG[gKey].name}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 font-mono">
                {enabledCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Criteria List for Selected Gas */}
      {currentList.length === 0 ? (
        <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-xs text-slate-400">
          尚未設定測試項目
        </div>
      ) : (
        <div className="space-y-2 text-xs">
          {currentList.map((c, idx) => (
            <div
              key={c.id}
              className={`border rounded-xl p-3 flex flex-col lg:flex-row lg:items-center gap-2.5 transition ${
                c.enabled
                  ? 'bg-white border-slate-200'
                  : 'bg-slate-50 border-slate-200 opacity-60'
              }`}
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={c.enabled}
                  onChange={(e) => handleUpdateCriterion(c.id, { enabled: e.target.checked })}
                  className="rounded text-sky-600 focus:ring-sky-500 shrink-0"
                  title="啟用此測試項目"
                />
                <input
                  type="text"
                  value={c.name}
                  onChange={(e) => handleUpdateCriterion(c.id, { name: e.target.value })}
                  className="flex-1 min-w-[140px] border border-slate-300 rounded-lg px-2.5 py-1.5 font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={c.scope}
                  onChange={(e) =>
                    handleUpdateCriterion(c.id, { scope: e.target.value as QcTestScope })
                  }
                  className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
                >
                  <option value="all">全部點位</option>
                  <option value="full_test">僅 Full Test</option>
                  <option value="cylinder_test">Cylinder Test</option>
                </select>

                <select
                  value={c.inputType}
                  onChange={(e) =>
                    handleUpdateCriterion(c.id, { inputType: e.target.value as QcTestInputType })
                  }
                  className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
                >
                  <option value="number">數值判定</option>
                  <option value="pass_fail">合格 / 不合格</option>
                  <option value="text">文字紀錄</option>
                </select>

                {c.inputType === 'number' ? (
                  <>
                    <input
                      type="number"
                      step="any"
                      placeholder="下限"
                      value={c.min ?? ''}
                      onChange={(e) =>
                        handleUpdateCriterion(c.id, { min: parseOptionalNumber(e.target.value) })
                      }
                      className="w-20 border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
                      title="合格下限（留空代表無下限）"
                    />
                    <span className="text-slate-400">~</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="上限"
                      value={c.max ?? ''}
                      onChange={(e) =>
                        handleUpdateCriterion(c.id, { max: parseOptionalNumber(e.target.value) })
                      }
                      className="w-20 border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
                      title="合格上限（留空代表無上限）"
                    />
                    <input
                      type="text"
                      placeholder="單位"
                      value={c.unit || ''}
                      onChange={(e) => handleUpdateCriterion(c.id, { unit: e.target.value })}
                      className="w-20 border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </>
                ) : (
                  <input
                    type="text"
                    placeholder="準則說明"
                    value={c.criteriaText || ''}
                    onChange={(e) =>
                      handleUpdateCriterion(c.id, { criteriaText: e.target.value })
                    }
                    className="w-52 border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500"
                  />
                )}

                <div className="flex items-center space-x-0.5 pl-1 border-l border-slate-200">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    title="上移"
                    className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === currentList.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    title="下移"
                    className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded hover:bg-slate-100 transition"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    title="刪除此測試項目"
                    className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Custom Extra Test Item */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
        <div className="font-semibold text-slate-700">
          新增 {GAS_CONFIG[selectedGas].name} 額外測試項目
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="項目名稱"
            value={newForm.name}
            onChange={(e) => setNewForm((prev) => ({ ...prev, name: e.target.value }))}
            className="flex-1 min-w-[180px] bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500"
          />

          <select
            value={newForm.scope}
            onChange={(e) =>
              setNewForm((prev) => ({ ...prev, scope: e.target.value as QcTestScope }))
            }
            className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
          >
            <option value="all">全部點位</option>
            <option value="full_test">僅 Full Test</option>
            <option value="cylinder_test">Cylinder Test</option>
          </select>

          <select
            value={newForm.inputType}
            onChange={(e) =>
              setNewForm((prev) => ({ ...prev, inputType: e.target.value as QcTestInputType }))
            }
            className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
          >
            <option value="number">數值判定</option>
            <option value="pass_fail">合格 / 不合格</option>
            <option value="text">文字紀錄</option>
          </select>

          {newForm.inputType === 'number' ? (
            <>
              <input
                type="number"
                step="any"
                placeholder="下限"
                value={newForm.min}
                onChange={(e) => setNewForm((prev) => ({ ...prev, min: e.target.value }))}
                className="w-20 bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
              />
              <input
                type="number"
                step="any"
                placeholder="上限"
                value={newForm.max}
                onChange={(e) => setNewForm((prev) => ({ ...prev, max: e.target.value }))}
                className="w-20 bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
              />
              <input
                type="text"
                placeholder="單位"
                value={newForm.unit}
                onChange={(e) => setNewForm((prev) => ({ ...prev, unit: e.target.value }))}
                className="w-20 bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
              />
            </>
          ) : (
            <input
              type="text"
              placeholder="準則說明"
              value={newForm.criteriaText}
              onChange={(e) => setNewForm((prev) => ({ ...prev, criteriaText: e.target.value }))}
              className="w-44 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500"
            />
          )}

          <button
            type="button"
            disabled={!newForm.name.trim()}
            onClick={handleAddCriterion}
            className="inline-flex items-center space-x-1 bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white px-3 py-1.5 rounded-lg font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新增</span>
          </button>
        </div>
      </div>
    </div>
  );
}
