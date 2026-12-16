import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardPlus,
  Edit3,
  FlaskConical,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { getGasConfig, getStatusConfig } from '../../config/constants';
import type {
  QcStatus,
  QcTestCriteriaByGas,
  QcTestCriterion,
  QcTestResultsMap,
  TuItem,
  UserRole,
} from '../../types/qc';
import {
  canEditCylinderInspectionTime,
  canEditFormalInspectionTime,
  fromLocalDatetimeInput,
  getCylinderInspectionMeta,
  getNowLocalDatetimeInput,
  toLocalDatetimeInput,
} from '../../utils/inspectionTime';
import { appendQuickRemark, cleanSupplyZone, extractFloor } from '../../utils/normalizers';
import {
  evaluateTestItem,
  formatCriterionLimit,
  getApplicableCriteria,
  getCylinderCriteria,
  getCylinderOverallStatus,
  getSuggestedOverallStatus,
  sanitizeTestResultsMap,
  summarizeCylinderTests,
  summarizeItemTests,
} from '../../utils/qcCriteria';

const formatDisplayTime = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('zh-HK', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

interface TuTestModalProps {
  item: TuItem | null;
  qcCriteria: QcTestCriteriaByGas;
  quickRemarks: string[];
  role: UserRole;
  actorName: string;
  canManageData: boolean;
  canUseHandoverBoard: boolean;
  onClose: () => void;
  onSave: (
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
  ) => Promise<void>;
  onCopyToHandover?: (item: TuItem) => void;
  onSwitchToEdit?: (item: TuItem) => void;
}

export function TuTestModal({
  item,
  qcCriteria,
  quickRemarks,
  role,
  actorName,
  canManageData,
  canUseHandoverBoard,
  onClose,
  onSave,
  onCopyToHandover,
  onSwitchToEdit,
}: TuTestModalProps) {
  const [isFullTest, setIsFullTest] = useState(false);
  const [results, setResults] = useState<QcTestResultsMap>({});
  const [isCylinderTest, setIsCylinderTest] = useState(false);
  const [cylinderResults, setCylinderResults] = useState<QcTestResultsMap>({});
  const [cylinderStatus, setCylinderStatus] = useState<QcStatus>('Pending');
  const [manualCylStatusOverride, setManualCylStatusOverride] = useState(false);
  const [status, setStatus] = useState<QcStatus>('Pending');
  const [manualStatusOverride, setManualStatusOverride] = useState(false);
  const [remark, setRemark] = useState('');
  const [formalDateTime, setFormalDateTime] = useState('');
  const [formalTimeEdited, setFormalTimeEdited] = useState(false);
  const [cylinderDateTime, setCylinderDateTime] = useState('');
  const [cylinderTimeEdited, setCylinderTimeEdited] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const initializedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!item) {
      initializedIdRef.current = null;
      return;
    }
    if (initializedIdRef.current === item.id) return;
    initializedIdRef.current = item.id;
    setIsFullTest(Boolean(item.isFullTest));
    setResults(item.testResults ? { ...item.testResults } : {});
    setIsCylinderTest(Boolean(item.isCylinderTest));
    setCylinderResults(item.cylinderTestResults ? { ...item.cylinderTestResults } : {});
    setCylinderStatus(getCylinderOverallStatus(item, qcCriteria) || 'Pending');
    setManualCylStatusOverride(false);
    setStatus(item.status);
    setManualStatusOverride(false);
    setRemark(item.remark || '');
    const nowLocal = getNowLocalDatetimeInput();
    setFormalDateTime(item.inspectedAt ? toLocalDatetimeInput(item.inspectedAt) : nowLocal);
    setFormalTimeEdited(false);
    const cylMeta = getCylinderInspectionMeta(item, actorName);
    const initialCylIso =
      role === 'qc' && cylMeta.hasOwnEntries
        ? cylMeta.ownInspectedAt || cylMeta.inspectedAt
        : cylMeta.inspectedAt;
    setCylinderDateTime(initialCylIso ? toLocalDatetimeInput(initialCylIso) : nowLocal);
    setCylinderTimeEdited(false);
    setIsSaving(false);
  }, [item, actorName, role, qcCriteria]);

  const applicableCriteria = useMemo(
    () => (item ? getApplicableCriteria(qcCriteria, item.gasType, isFullTest) : []),
    [item, qcCriteria, isFullTest],
  );

  const baseCriteria = useMemo(
    () => applicableCriteria.filter((c) => c.scope === 'all'),
    [applicableCriteria],
  );
  const fullTestCriteria = useMemo(
    () => applicableCriteria.filter((c) => c.scope === 'full_test'),
    [applicableCriteria],
  );
  const cylinderCriteria = useMemo(
    () => (item && isCylinderTest ? getCylinderCriteria(qcCriteria, item.gasType) : []),
    [item, qcCriteria, isCylinderTest],
  );

  const summary = useMemo(
    () =>
      item
        ? summarizeItemTests(
            { gasType: item.gasType, isFullTest, testResults: results },
            qcCriteria,
          )
        : { total: 0, tested: 0, passed: 0, failed: 0, suggestedStatus: null },
    [item, isFullTest, results, qcCriteria],
  );

  const cylinderSummary = useMemo(
    () =>
      item
        ? summarizeCylinderTests(
            { gasType: item.gasType, isCylinderTest, cylinderTestResults: cylinderResults },
            qcCriteria,
          )
        : { total: 0, tested: 0, passed: 0, failed: 0, suggestedStatus: null },
    [item, isCylinderTest, cylinderResults, qcCriteria],
  );

  const suggestedOverallStatus = useMemo(() => getSuggestedOverallStatus(summary), [summary]);

  if (!item) return null;

  const gasCfg = getGasConfig(item.gasType);
  const statusCfg = getStatusConfig(status);
  const cylStatusCfg = getStatusConfig(cylinderStatus);
  const floorLabel = extractFloor(item.floor, item.supply, item.tuNo);
  const supplyLabel = cleanSupplyZone(item.supply, item.tuNo);

  const initialCylStatus: QcStatus = getCylinderOverallStatus(item, qcCriteria) || 'Pending';

  const hasFormalChanges =
    status !== item.status ||
    remark !== (item.remark || '') ||
    isFullTest !== Boolean(item.isFullTest) ||
    JSON.stringify(sanitizeTestResultsMap(results) || {}) !==
      JSON.stringify(sanitizeTestResultsMap(item.testResults) || {});

  const hasCylinderChanges =
    (isCylinderTest && cylinderStatus !== initialCylStatus) ||
    JSON.stringify(sanitizeTestResultsMap(cylinderResults) || {}) !==
      JSON.stringify(sanitizeTestResultsMap(item.cylinderTestResults) || {});

  const canEditFormalTime = canEditFormalInspectionTime(item, role, actorName, hasFormalChanges);
  const canEditCylTime = canEditCylinderInspectionTime(item, role, actorName, hasCylinderChanges);
  const cylMeta = getCylinderInspectionMeta(item, actorName);

  const parsedFormalIso = fromLocalDatetimeInput(formalDateTime);
  const parsedCylinderIso = fromLocalDatetimeInput(cylinderDateTime);
  const invalidQcFormalTime = role === 'qc' && formalTimeEdited && !parsedFormalIso;
  const invalidQcCylTime =
    role === 'qc' && isCylinderTest && cylinderTimeEdited && !parsedCylinderIso;
  const canSaveForm = !isSaving && !invalidQcFormalTime && !invalidQcCylTime;

  const syncStatusFromResults = (
    nextResults: QcTestResultsMap,
    nextFullTest: boolean,
    nextCylResults: QcTestResultsMap,
    nextCylinderTest: boolean,
  ) => {
    if (!manualStatusOverride) {
      const nextMain = summarizeItemTests(
        { gasType: item.gasType, isFullTest: nextFullTest, testResults: nextResults },
        qcCriteria,
      );
      const suggested = getSuggestedOverallStatus(nextMain);
      if (suggested) {
        setStatus(suggested);
      }
    }
    if (nextCylinderTest && !manualCylStatusOverride) {
      const nextCyl = summarizeCylinderTests(
        {
          gasType: item.gasType,
          isCylinderTest: nextCylinderTest,
          cylinderTestResults: nextCylResults,
        },
        qcCriteria,
      );
      if (nextCyl.suggestedStatus) {
        setCylinderStatus(nextCyl.suggestedStatus);
      }
    }
  };

  const handleToggleFullTest = (next: boolean) => {
    setIsFullTest(next);
    syncStatusFromResults(results, next, cylinderResults, isCylinderTest);
  };

  const handleToggleCylinderTest = (next: boolean) => {
    setIsCylinderTest(next);
    syncStatusFromResults(results, isFullTest, cylinderResults, next);
  };

  const handleValueChange = (
    criterion: QcTestCriterion,
    nextValue: string,
    target: 'main' | 'cylinder',
  ) => {
    const updater = (prev: QcTestResultsMap): QcTestResultsMap => {
      const existing = prev[criterion.id];
      const defaultOp =
        criterion.scope === 'full_test' && criterion.inputType === 'number' ? '<=' : undefined;
      const operator = existing?.operator ?? defaultOp;
      return {
        ...prev,
        [criterion.id]: {
          ...existing,
          value: nextValue,
          ...(operator ? { operator } : {}),
        },
      };
    };

    if (target === 'cylinder') {
      setCylinderResults((prev) => {
        const next = updater(prev);
        syncStatusFromResults(results, isFullTest, next, isCylinderTest);
        return next;
      });
    } else {
      setResults((prev) => {
        const next = updater(prev);
        syncStatusFromResults(next, isFullTest, cylinderResults, isCylinderTest);
        return next;
      });
    }
  };

  const handleToggleOperator = (
    criterionId: string,
    currentOp: '<=' | '=',
    target: 'main' | 'cylinder',
  ) => {
    const nextOp: '<=' | '=' = currentOp === '<=' ? '=' : '<=';
    const setter = target === 'cylinder' ? setCylinderResults : setResults;
    setter((prev) => ({
      ...prev,
      [criterionId]: {
        ...(prev[criterionId] || { value: '' }),
        operator: nextOp,
      },
    }));
  };

  const handleTextVerdictChange = (
    criterionId: string,
    nextVerdict: 'pass' | 'fail' | undefined,
    target: 'main' | 'cylinder',
  ) => {
    const updater = (prev: QcTestResultsMap): QcTestResultsMap => {
      const existing = prev[criterionId] || { value: '' };
      return {
        ...prev,
        [criterionId]: {
          ...existing,
          verdict: existing.verdict === nextVerdict ? undefined : nextVerdict,
        },
      };
    };

    if (target === 'cylinder') {
      setCylinderResults((prev) => {
        const next = updater(prev);
        syncStatusFromResults(results, isFullTest, next, isCylinderTest);
        return next;
      });
    } else {
      setResults((prev) => {
        const next = updater(prev);
        syncStatusFromResults(next, isFullTest, cylinderResults, isCylinderTest);
        return next;
      });
    }
  };

  const handlePassAllCheckItems = () => {
    const nextMain: QcTestResultsMap = { ...results };
    applicableCriteria.forEach((c) => {
      if (c.inputType === 'pass_fail') {
        nextMain[c.id] = { ...(nextMain[c.id] || {}), value: 'pass' };
      }
    });

    const nextCyl: QcTestResultsMap = { ...cylinderResults };
    if (isCylinderTest) {
      cylinderCriteria.forEach((c) => {
        if (c.inputType === 'pass_fail') {
          nextCyl[c.id] = { ...(nextCyl[c.id] || {}), value: 'pass' };
        }
      });
    }

    setResults(nextMain);
    setCylinderResults(nextCyl);
    syncStatusFromResults(nextMain, isFullTest, nextCyl, isCylinderTest);
  };

  const hasPassFailCriteria =
    applicableCriteria.some((c) => c.inputType === 'pass_fail') ||
    (isCylinderTest && cylinderCriteria.some((c) => c.inputType === 'pass_fail'));

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSaveForm) return;
    setIsSaving(true);
    try {
      await onSave(item.id, {
        testResults: results,
        isFullTest,
        cylinderTestResults: cylinderResults,
        isCylinderTest,
        ...(isCylinderTest ? { cylinderStatus } : {}),
        status,
        remark,
        ...(formalTimeEdited ? { formalInspectedAt: parsedFormalIso, formalTimeEdited: true } : {}),
        ...(isCylinderTest && cylinderTimeEdited
          ? { cylinderInspectedAt: parsedCylinderIso, cylinderTimeEdited: true }
          : {}),
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const renderCriterionRow = (c: QcTestCriterion, target: 'main' | 'cylinder') => {
    const sourceMap = target === 'cylinder' ? cylinderResults : results;
    const entry = sourceMap[c.id];
    const val = entry?.value ?? '';
    const verdict = evaluateTestItem(c, entry);

    return (
      <div
        key={`${target}_${c.id}`}
        className={`p-3 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
          verdict === 'fail'
            ? 'bg-rose-50/60 border-rose-200'
            : verdict === 'pass'
              ? 'bg-emerald-50/40 border-emerald-200'
              : 'bg-white border-slate-200'
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-800 text-xs">{c.name}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
              {formatCriterionLimit(c)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {c.inputType === 'number' &&
            (() => {
              const isFullNumeric = c.scope === 'full_test';
              const op: '<=' | '=' = entry?.operator ?? (isFullNumeric ? '<=' : '=');
              return (
                <div className="flex items-center">
                  {isFullNumeric && (
                    <button
                      type="button"
                      onClick={() => handleToggleOperator(c.id, op, target)}
                      title="切換 ≤ / 實數"
                      className={`px-2 py-1.5 rounded-l-lg border border-r-0 text-xs font-bold font-mono transition ${
                        op === '<='
                          ? 'bg-violet-50 border-violet-300 text-violet-700'
                          : 'bg-slate-100 border-slate-300 text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      {op === '<=' ? '≤' : '='}
                    </button>
                  )}
                  <input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    placeholder="輸入數值"
                    value={val}
                    onChange={(e) => handleValueChange(c, e.target.value, target)}
                    className={`w-24 bg-white border border-slate-300 px-2.5 py-1.5 text-xs font-mono outline-none focus:ring-2 focus:ring-sky-500 ${
                      isFullNumeric ? 'rounded-r-lg' : 'rounded-lg w-28'
                    }`}
                  />
                  {c.unit && (
                    <span className="ml-1.5 text-[11px] font-mono text-slate-500 min-w-[36px]">
                      {c.unit}
                    </span>
                  )}
                </div>
              );
            })()}

          {c.inputType === 'pass_fail' && (
            <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => handleValueChange(c, val === 'pass' ? '' : 'pass', target)}
                className={`px-2.5 py-1.5 transition ${
                  val === 'pass'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                }`}
              >
                合格
              </button>
              <button
                type="button"
                onClick={() => handleValueChange(c, val === 'fail' ? '' : 'fail', target)}
                className={`px-2.5 py-1.5 border-l border-slate-200 transition ${
                  val === 'fail'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                }`}
              >
                不合格
              </button>
            </div>
          )}

          {c.inputType === 'text' && (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder="輸入紀錄"
                value={val}
                onChange={(e) => handleValueChange(c, e.target.value, target)}
                className="w-36 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-sky-500"
              />
              <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => handleTextVerdictChange(c.id, 'pass', target)}
                  className={`px-2 py-1.5 transition ${
                    entry?.verdict === 'pass'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-500 hover:bg-emerald-50'
                  }`}
                >
                  合格
                </button>
                <button
                  type="button"
                  onClick={() => handleTextVerdictChange(c.id, 'fail', target)}
                  className={`px-2 py-1.5 border-l border-slate-200 transition ${
                    entry?.verdict === 'fail'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-500 hover:bg-rose-50'
                  }`}
                >
                  不合格
                </button>
              </div>
            </div>
          )}

          {/* Auto Verdict Pill */}
          <div className="w-16 flex justify-end">
            {verdict === 'pass' ? (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                <span>合格</span>
              </span>
            ) : verdict === 'fail' ? (
              <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                <XCircle className="w-3 h-3" />
                <span>不合格</span>
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                未測
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[92vh] animate-fadeIn overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <FlaskConical className="w-5 h-5 text-sky-600 shrink-0" />
              <h3 className="font-mono font-bold text-slate-900 text-base break-all">
                {item.tuNo}
              </h3>
              <span
                className={`px-2 py-0.5 rounded border text-[11px] font-bold ${gasCfg.badge}`}
              >
                {gasCfg.name}
              </span>
              {isFullTest && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800 border border-violet-300">
                  Full Test
                </span>
              )}
              {isCylinderTest && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  Cylinder Test
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
              <span>AVSU: {supplyLabel}</span>
              <span>•</span>
              <span>樓層: {floorLabel}</span>
              {item.facility && (
                <>
                  <span>•</span>
                  <span>{item.facility}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/60 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col flex-1 min-h-0">
          {/* Scrollable Body */}
          <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1 text-xs">
            {/* Test Type Switches & Quick Pass Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center space-x-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isFullTest}
                    onChange={(e) => handleToggleFullTest(e.target.checked)}
                    className="rounded text-violet-600 focus:ring-violet-500 w-4 h-4"
                  />
                  <span className="font-bold text-slate-800">Full Test</span>
                </label>

                <label className="inline-flex items-center space-x-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isCylinderTest}
                    onChange={(e) => handleToggleCylinderTest(e.target.checked)}
                    className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4"
                  />
                  <span className="font-bold text-slate-800">Cylinder Test</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-600">
                  進度：{summary.passed}/{summary.total} 合格
                  {summary.failed > 0 && (
                    <span className="text-rose-600 ml-1">({summary.failed} 項不合格)</span>
                  )}
                </span>
                {isCylinderTest && cylinderSummary.total > 0 && (
                  <span className="text-[11px] font-semibold text-amber-700">
                    Cylinder：{cylinderSummary.passed}/{cylinderSummary.total} 合格
                    {cylinderSummary.failed > 0 && (
                      <span className="text-rose-600 ml-1">({cylinderSummary.failed} 項不合格)</span>
                    )}
                  </span>
                )}
                {hasPassFailCriteria && (
                  <button
                    type="button"
                    onClick={handlePassAllCheckItems}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-semibold transition"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>是非項全合格</span>
                  </button>
                )}
              </div>
            </div>

            {/* Cylinder Test Criteria (independent record) */}
            {isCylinderTest && (
              <div className="space-y-2.5 bg-amber-50/30 border border-amber-200/80 rounded-xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-amber-800 text-xs">Cylinder Test</span>
                    <select
                      value={cylinderStatus}
                      onChange={(e) => {
                        setCylinderStatus(e.target.value as QcStatus);
                        setManualCylStatusOverride(true);
                      }}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border outline-none cursor-pointer ${cylStatusCfg.badgeBg} ${cylStatusCfg.border}`}
                    >
                      <option value="Pending">未開始</option>
                      <option value="Completed">已合格完成</option>
                      <option value="Defect">有缺失/需跟進</option>
                    </select>
                    {cylinderSummary.suggestedStatus &&
                      cylinderSummary.suggestedStatus !== cylinderStatus && (
                        <button
                          type="button"
                          onClick={() => {
                            if (cylinderSummary.suggestedStatus) {
                              setCylinderStatus(cylinderSummary.suggestedStatus);
                              setManualCylStatusOverride(false);
                            }
                          }}
                          className="inline-flex items-center space-x-1 text-[10px] font-semibold text-amber-700 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-lg hover:bg-amber-200/70 transition"
                        >
                          <AlertCircle className="w-3 h-3" />
                          <span>
                            建議設為「{getStatusConfig(cylinderSummary.suggestedStatus).label}」
                          </span>
                        </button>
                      )}
                  </div>
                  {canEditCylTime ? (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-white border border-amber-200 text-slate-700 font-medium">
                        <User className="w-3 h-3 text-amber-600" />
                        <span>{cylMeta.inspectedBy || '—'}</span>
                      </span>
                      <span className="inline-flex items-center space-x-1 text-slate-500 font-medium">
                        <CalendarClock className="w-3.5 h-3.5 text-amber-600" />
                        <span>檢測日期時間</span>
                      </span>
                      <input
                        type="datetime-local"
                        value={cylinderDateTime}
                        onChange={(e) => {
                          setCylinderDateTime(e.target.value);
                          setCylinderTimeEdited(true);
                        }}
                        className={`bg-white border rounded-lg px-2 py-1 text-[11px] font-mono outline-none focus:ring-2 focus:ring-amber-500 ${
                          invalidQcCylTime ? 'border-rose-400' : 'border-slate-300'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCylinderDateTime(getNowLocalDatetimeInput());
                          setCylinderTimeEdited(true);
                        }}
                        className="text-sky-600 hover:underline font-medium px-1"
                      >
                        現在
                      </button>
                      {canManageData && cylinderDateTime && (
                        <button
                          type="button"
                          onClick={() => {
                            setCylinderDateTime('');
                            setCylinderTimeEdited(true);
                          }}
                          className="text-slate-400 hover:text-rose-600 font-medium px-1"
                        >
                          清除
                        </button>
                      )}
                    </div>
                  ) : (
                    cylMeta.hasAnyEntries && (
                      <span className="inline-flex items-center space-x-1 text-[11px] text-slate-500 font-mono">
                        <User className="w-3 h-3 text-amber-600" />
                        <span>
                          {cylMeta.inspectedBy || '—'} · {formatDisplayTime(cylMeta.inspectedAt)}
                        </span>
                      </span>
                    )
                  )}
                </div>
                {cylinderCriteria.length > 0 ? (
                  <div className="space-y-2">
                    {cylinderCriteria.map((c) => renderCriterionRow(c, 'cylinder'))}
                  </div>
                ) : (
                  <div className="border border-dashed border-slate-200 rounded-xl p-4 text-center text-slate-400">
                    無 Cylinder Test 項目
                  </div>
                )}
              </div>
            )}

            {/* Base QC Criteria */}
            {baseCriteria.length > 0 && (
              <div className="space-y-2">
                <div className="font-bold text-slate-700 text-xs">基礎測試</div>
                <div className="space-y-2">
                  {baseCriteria.map((c) => renderCriterionRow(c, 'main'))}
                </div>
              </div>
            )}

            {/* Full Test Criteria */}
            {isFullTest && (
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-violet-800 text-xs">Full Test</span>
                </div>
                {fullTestCriteria.length > 0 ? (
                  <div className="space-y-2">
                    {fullTestCriteria.map((c) => renderCriterionRow(c, 'main'))}
                  </div>
                ) : (
                  <div className="border border-dashed border-slate-200 rounded-xl p-4 text-center text-slate-400">
                    無 Full Test 項目
                  </div>
                )}
              </div>
            )}

            {applicableCriteria.length === 0 && !isCylinderTest && (
              <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-slate-400">
                未啟用測試項目
              </div>
            )}

            {/* Overall QC Status & Remark */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <label className="font-bold text-slate-700">整體 QC 狀態：</label>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value as QcStatus);
                      setManualStatusOverride(true);
                    }}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-lg border outline-none cursor-pointer ${statusCfg.badgeBg} ${statusCfg.border}`}
                  >
                    <option value="Pending">未開始</option>
                    <option value="Completed">已合格完成</option>
                    <option value="Defect">有缺失/需跟進</option>
                  </select>
                </div>

                {suggestedOverallStatus && suggestedOverallStatus !== status && (
                  <button
                    type="button"
                    onClick={() => {
                      if (suggestedOverallStatus) {
                        setStatus(suggestedOverallStatus);
                        setManualStatusOverride(false);
                      }
                    }}
                    className="inline-flex items-center space-x-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg hover:bg-amber-100 transition"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>
                      建議設為「{getStatusConfig(suggestedOverallStatus).label}」
                    </span>
                  </button>
                )}
              </div>

              {/* Formal Inspection Inspector & Date/Time */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center space-x-1.5 font-semibold text-slate-700">
                    <CalendarClock className="w-3.5 h-3.5 text-sky-600" />
                    <span>檢測日期時間</span>
                  </span>
                  <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[11px] text-slate-700 font-medium">
                    <User className="w-3 h-3 text-sky-600" />
                    <span>{item.inspectedBy || '—'}</span>
                  </span>
                </div>
                {canEditFormalTime ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="datetime-local"
                      value={formalDateTime}
                      onChange={(e) => {
                        setFormalDateTime(e.target.value);
                        setFormalTimeEdited(true);
                      }}
                      className={`bg-white border rounded-lg px-2.5 py-1 text-xs font-mono outline-none focus:ring-2 focus:ring-sky-500 ${
                        invalidQcFormalTime ? 'border-rose-400' : 'border-slate-300'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setFormalDateTime(getNowLocalDatetimeInput());
                        setFormalTimeEdited(true);
                      }}
                      className="text-sky-600 hover:underline text-[11px] font-medium px-1"
                    >
                      現在
                    </button>
                    {canManageData && formalDateTime && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormalDateTime('');
                          setFormalTimeEdited(true);
                        }}
                        className="text-slate-400 hover:text-rose-600 text-[11px] font-medium px-1"
                      >
                        清除
                      </button>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-500 font-mono">
                    {formatDisplayTime(item.inspectedAt)}
                  </span>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="font-semibold text-slate-700">檢驗備註</label>
                  <div className="flex items-center space-x-3">
                    {canUseHandoverBoard && onCopyToHandover && (
                      <button
                        type="button"
                        onClick={() => onCopyToHandover({ ...item, remark })}
                        className="inline-flex items-center space-x-1 text-[11px] text-indigo-600 hover:text-indigo-700 hover:underline font-medium"
                      >
                        <ClipboardPlus className="w-3.5 h-3.5" />
                        <span>複製至交接訊息版</span>
                      </button>
                    )}
                    {remark && (
                      <button
                        type="button"
                        onClick={() => setRemark('')}
                        className="text-[11px] text-slate-400 hover:text-rose-600 font-medium"
                      >
                        清空
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="輸入備註..."
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-sky-500"
                />
                {quickRemarks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {quickRemarks.map((msg) => (
                      <button
                        key={msg}
                        type="button"
                        onClick={() => setRemark((prev) => appendQuickRemark(prev, msg))}
                        className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-md text-[11px] font-medium transition"
                      >
                        + {msg}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              {canManageData && onSwitchToEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSwitchToEdit(item);
                  }}
                  className="inline-flex items-center space-x-1 text-slate-600 hover:text-sky-700 font-medium px-2.5 py-1.5 rounded-lg hover:bg-slate-200/60 transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>編輯點位基本資料</span>
                </button>
              )}
            </div>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="px-4 py-2 bg-white border border-slate-300 text-slate-600 rounded-xl hover:bg-slate-100 font-semibold transition"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!canSaveForm}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl font-bold shadow-xs transition"
              >
                <Check className="w-4 h-4" />
                <span>{isSaving ? '儲存中...' : '儲存測試結果'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
