import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  FlaskConical,
  MessageSquarePlus,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_GROUP_LIMIT,
  SCHEDULE_STATUS_MAP,
  getGasConfig,
  getStatusConfig,
} from '../../config/constants';
import type { QcStatus, QcTestCriteriaByGas, TuItem } from '../../types/qc';
import { getCylinderInspectionMeta } from '../../utils/inspectionTime';
import { cleanSupplyZone, normalizeTestPointKey } from '../../utils/normalizers';
import {
  getCylinderOverallStatus,
  getItemTestCounts,
  summarizeItemTests,
} from '../../utils/qcCriteria';
import { evaluateItemSchedule } from '../../utils/schedule';

interface GroupTableProps {
  groupTitle: string;
  groupItems: TuItem[];
  selectedIds: string[];
  isCollapsed: boolean;
  visibleLimit: number;
  canInspect: boolean;
  canManageData: boolean;
  canViewInspectorName: boolean;
  quickRemarks: string[];
  qcCriteria: QcTestCriteriaByGas;
  onToggleCollapse: () => void;
  onSelectAllInGroup: (items: TuItem[], checked: boolean) => void;
  onToggleItemSelect: (id: string, checked: boolean) => void;
  onShowMore: () => void;
  onShowAll: () => void;
  onOpenTestModal: (item: TuItem) => void;
  onStatusChange: (id: string, status: QcStatus) => void;
  onRemarkChange: (id: string, remark: string) => void;
  onRemarkBlur: (id: string, remark: string) => void;
  onAppendQuickRemark: (id: string, snippet: string) => void;
  onClearRemark: (id: string) => void;
  onEditItem: (item: TuItem) => void;
  onDeleteItem: (id: string) => void;
}

const formatInspectionTime = (iso: string): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-HK', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

export function GroupTable({
  groupTitle,
  groupItems,
  selectedIds,
  isCollapsed,
  visibleLimit,
  canInspect,
  canManageData,
  canViewInspectorName,
  quickRemarks,
  qcCriteria,
  onToggleCollapse,
  onSelectAllInGroup,
  onToggleItemSelect,
  onShowMore,
  onShowAll,
  onOpenTestModal,
  onStatusChange,
  onRemarkChange,
  onRemarkBlur,
  onAppendQuickRemark,
  onClearRemark,
  onEditItem,
  onDeleteItem,
}: GroupTableProps) {
  const [openQuickRemarkId, setOpenQuickRemarkId] = useState<string | null>(null);
  const [expandedCylMetaIds, setExpandedCylMetaIds] = useState<Record<string, boolean>>({});
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        openQuickRemarkId &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setOpenQuickRemarkId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openQuickRemarkId]);
  let groupTotal = 0;
  let groupCompleted = 0;
  for (const item of groupItems) {
    const counts = getItemTestCounts(item, qcCriteria);
    groupTotal += counts.total;
    groupCompleted += counts.completed;
  }
  const groupRate = groupTotal > 0 ? Math.round((groupCompleted / groupTotal) * 100) : 0;
  const allInGroupSelected = groupItems.every((i) => selectedIds.includes(i.id));
  const limit = visibleLimit || DEFAULT_GROUP_LIMIT;
  const visibleItems = groupItems.slice(0, limit);
  const remainingCount = groupItems.length - visibleItems.length;

  return (
    <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
      {/* Group Title Bar (click to collapse/expand) */}
      <div
        onClick={onToggleCollapse}
        className="bg-slate-100/80 hover:bg-slate-100 border-b border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer select-none transition"
      >
        <div className="flex items-center space-x-3">
          {canInspect && (
            <input
              type="checkbox"
              checked={allInGroupSelected && groupItems.length > 0}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onSelectAllInGroup(groupItems, e.target.checked)}
              className="rounded text-sky-600 focus:ring-sky-500"
            />
          )}
          {isCollapsed ? (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
          <span className="font-bold text-slate-800 text-sm">{groupTitle}</span>
          <span className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-semibold">
            {groupTotal} 個點位
          </span>
        </div>

        <div className="flex items-center space-x-3">
          <div className="text-xs text-slate-500 font-medium">
            合格率: <strong className="text-emerald-700 font-bold">{groupRate}%</strong> (
            {groupCompleted}/{groupTotal})
          </div>
          <div className="w-24 bg-slate-200 rounded-full h-2 overflow-hidden">
            <div className="bg-emerald-500 h-2" style={{ width: `${groupRate}%` }}></div>
          </div>
        </div>
      </div>

      {/* TUs Table */}
      {!isCollapsed && (
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold tracking-wide">
                {canInspect && <th className="px-2 py-2.5 w-8 text-center">選取</th>}
                <th className="px-2 py-2.5 whitespace-nowrap">TU / NIST 編號</th>
                <th className="px-2 py-2.5 whitespace-nowrap">氣體</th>
                <th className="px-2 py-2.5 whitespace-nowrap">AVSU</th>
                <th className="px-2 py-2.5">設施 / SoA</th>
                <th className="px-2 py-2.5 whitespace-nowrap">QC 狀態</th>
                <th className="px-2 py-2.5 whitespace-nowrap">預計完成 / 時效</th>
                <th className="px-2 py-2.5">缺失備註 / 檢驗紀錄</th>
                <th className="px-2 py-2.5 whitespace-nowrap">
                  {canViewInspectorName ? '檢驗人員 / 時間' : '檢驗時間'}
                </th>
                {canManageData && <th className="px-2 py-2.5 text-right whitespace-nowrap">操作</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleItems.map((item) => {
                const gasCfg = getGasConfig(item.gasType);
                const statusCfg = getStatusConfig(item.status);
                const scheduleInfo = evaluateItemSchedule(item);
                const scheduleCfg = SCHEDULE_STATUS_MAP[scheduleInfo.status];
                const isChecked = canInspect && selectedIds.includes(item.id);
                const inspectedTime = formatInspectionTime(item.inspectedAt);
                const cylMeta = item.isCylinderTest ? getCylinderInspectionMeta(item) : null;
                const cylInspectedTime = cylMeta ? formatInspectionTime(cylMeta.inspectedAt) : '';
                const hasCylMetaToShow = Boolean(
                  item.isCylinderTest &&
                    (canViewInspectorName
                      ? cylMeta?.inspectedBy || cylInspectedTime
                      : cylInspectedTime),
                );
                const isCylMetaExpanded = Boolean(expandedCylMetaIds[item.id]);
                const testSummary = canInspect ? summarizeItemTests(item, qcCriteria) : null;
                const cylStatus = item.isCylinderTest
                  ? getCylinderOverallStatus(item, qcCriteria)
                  : null;

                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-slate-50 transition ${isChecked ? 'bg-sky-50/50' : ''}`}
                  >
                    {canInspect && (
                      <td className="px-2 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => onToggleItemSelect(item.id, e.target.checked)}
                          className="rounded text-sky-600 focus:ring-sky-500"
                        />
                      </td>
                    )}

                    <td className="px-2 py-2.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                      <div className="flex items-center space-x-1.5">
                        {canInspect ? (
                          <button
                            type="button"
                            onClick={() => onOpenTestModal(item)}
                            className="inline-flex items-center space-x-1 text-left hover:text-sky-700 hover:underline transition group"
                            title="點擊開啟 QC 測試結果紀錄"
                          >
                            <span>{item.tuNo}</span>
                            <FlaskConical className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-600 shrink-0" />
                          </button>
                        ) : (
                          <span>{item.tuNo}</span>
                        )}
                      </div>
                      {(item.isFullTest ||
                        (item.isCylinderTest && cylStatus) ||
                        String(item.tuNo || '').toUpperCase().includes('/NIST/') ||
                        (item.nistNo &&
                          normalizeTestPointKey(item.nistNo) !==
                            normalizeTestPointKey(item.tuNo))) && (
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {item.isFullTest && (
                            <span className="font-sans text-[10px] px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-800 border border-violet-300 font-bold">
                              Full
                            </span>
                          )}
                          {item.isCylinderTest && cylStatus && (
                            canInspect ? (
                              <button
                                type="button"
                                onClick={() => onOpenTestModal(item)}
                                title={
                                  cylStatus === 'Completed'
                                    ? 'Cylinder 已合格完成'
                                    : cylStatus === 'Defect'
                                      ? 'Cylinder 有缺失'
                                      : 'Cylinder 未開始'
                                }
                                className={`font-sans text-[10px] px-1.5 py-0.5 rounded-full border font-bold transition ${
                                  cylStatus === 'Completed'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200/70'
                                    : cylStatus === 'Defect'
                                      ? 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200/70'
                                      : 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200/70'
                                }`}
                              >
                                Cylinder
                              </button>
                            ) : (
                              <span
                                className={`font-sans text-[10px] px-1.5 py-0.5 rounded-full border font-bold ${
                                  cylStatus === 'Completed'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                    : cylStatus === 'Defect'
                                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                                      : 'bg-amber-100 text-amber-800 border-amber-300'
                                }`}
                              >
                                Cylinder
                              </span>
                            )
                          )}
                          {String(item.tuNo || '').toUpperCase().includes('/NIST/') && (
                            <span className="font-sans text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200 font-semibold">
                              NIST
                            </span>
                          )}
                          {item.nistNo &&
                            normalizeTestPointKey(item.nistNo) !==
                              normalizeTestPointKey(item.tuNo) && (
                              <span className="text-[10px] font-normal text-slate-500">
                                NIST: {item.nistNo}
                              </span>
                            )}
                        </div>
                      )}
                    </td>

                    <td className="px-2 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded border text-[11px] font-semibold ${gasCfg.badge}`}
                      >
                        {gasCfg.name}
                      </span>
                    </td>

                    <td className="px-2 py-2.5 text-slate-600 whitespace-nowrap">
                      {cleanSupplyZone(item.supply, item.tuNo)}
                    </td>

                    <td className="px-2 py-2.5 max-w-[180px]">
                      <div className="text-slate-700 font-medium leading-snug break-words">
                        {item.facility || '—'}
                      </div>
                      {item.soaItem && (
                        <div className="font-mono text-slate-400 text-[10px] mt-0.5">
                          SoA: {item.soaItem}
                        </div>
                      )}
                    </td>

                    <td className="px-2 py-2.5 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        {canInspect ? (
                          <select
                            value={item.status}
                            onChange={(e) => onStatusChange(item.id, e.target.value as QcStatus)}
                            className={`text-xs font-semibold px-2 py-1 rounded-lg border outline-none cursor-pointer ${statusCfg.badgeBg} ${statusCfg.border}`}
                          >
                            <option value="Pending">未開始</option>
                            <option value="Completed">已合格完成</option>
                            <option value="Defect">有缺失/需跟進</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-block text-xs font-semibold px-2 py-1 rounded-lg border ${statusCfg.badgeBg} ${statusCfg.border}`}
                          >
                            {statusCfg.label}
                          </span>
                        )}
                        {testSummary && testSummary.tested > 0 && (
                          <button
                            type="button"
                            onClick={() => onOpenTestModal(item)}
                            className={`font-sans text-[10px] px-1.5 py-0.5 rounded border font-semibold transition ${
                              testSummary.failed > 0
                                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                : testSummary.passed === testSummary.total && testSummary.total > 0
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100'
                            }`}
                          >
                            {testSummary.failed > 0
                              ? `${testSummary.failed} 項不合格`
                              : testSummary.passed === testSummary.total && testSummary.total > 0
                                ? `${testSummary.passed}/${testSummary.total} 合格`
                                : `${testSummary.tested}/${testSummary.total} 已測`}
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Target Date & Schedule Status */}
                    <td className="px-2 py-2.5 whitespace-nowrap">
                      {item.targetDate ? (
                        <div className="space-y-0.5">
                          <div className="font-mono text-[11px] text-slate-700">
                            {item.targetDate}
                          </div>
                          <span
                            className={`inline-block text-[10px] px-1.5 py-0.5 rounded border font-semibold ${scheduleCfg.badge}`}
                          >
                            {scheduleInfo.status === 'delayed'
                              ? `${scheduleInfo.isOverdueUnfinished ? '逾期' : '延誤'} ${scheduleInfo.delayDays} 天`
                              : scheduleCfg.label}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="px-2 py-2.5">
                      {canInspect ? (
                        <div className="relative flex items-center space-x-1">
                          <input
                            type="text"
                            placeholder="新增備註或缺失..."
                            value={item.remark || ''}
                            onChange={(e) => onRemarkChange(item.id, e.target.value)}
                            onBlur={(e) => onRemarkBlur(item.id, e.target.value)}
                            className="w-full min-w-[120px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-slate-300 rounded px-1.5 py-1 text-xs outline-none transition"
                          />
                          {item.remark && (
                            <button
                              type="button"
                              onClick={() => onClearRemark(item.id)}
                              className="p-1 text-slate-300 hover:text-rose-500 rounded transition shrink-0"
                              title="清空備註"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {quickRemarks.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenQuickRemarkId(
                                  openQuickRemarkId === item.id ? null : item.id,
                                )
                              }
                              className={`p-1 rounded transition shrink-0 ${
                                openQuickRemarkId === item.id
                                  ? 'bg-sky-100 text-sky-700'
                                  : 'text-slate-400 hover:text-sky-600 hover:bg-slate-100'
                              }`}
                              title="插入快捷備註"
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {openQuickRemarkId === item.id && quickRemarks.length > 0 && (
                            <div
                              ref={popoverRef}
                              className="absolute right-0 top-full mt-1 w-60 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-40 space-y-1.5 animate-fadeIn"
                            >
                              <div className="text-[10px] font-bold text-slate-500 px-1">
                                快捷備註
                              </div>
                              <div className="flex flex-wrap gap-1 max-h-44 overflow-y-auto custom-scrollbar">
                                {quickRemarks.map((msg) => (
                                  <button
                                    key={msg}
                                    type="button"
                                    onClick={() => onAppendQuickRemark(item.id, msg)}
                                    className="px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-md text-[11px] font-medium transition text-left"
                                  >
                                    + {msg}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600">{item.remark || '—'}</span>
                      )}
                    </td>

                    <td className="px-2 py-2.5 whitespace-nowrap">
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-1">
                          <div>
                            {canViewInspectorName ? (
                              item.inspectedBy || inspectedTime ? (
                                <div className="leading-tight">
                                  <div className="font-semibold text-slate-700">
                                    {item.inspectedBy || '—'}
                                  </div>
                                  {inspectedTime && (
                                    <div className="text-[10px] text-slate-400 font-mono">
                                      {inspectedTime}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )
                            ) : inspectedTime ? (
                              <span className="text-[11px] text-slate-600 font-mono">
                                {inspectedTime}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>

                          {hasCylMetaToShow && cylMeta && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCylMetaIds((prev) => ({
                                  ...prev,
                                  [item.id]: !prev[item.id],
                                }))
                              }
                              title="Cylinder 檢驗紀錄"
                              aria-label="Cylinder 檢驗紀錄"
                              className="p-0.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded transition shrink-0"
                            >
                              {isCylMetaExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        {hasCylMetaToShow && cylMeta && isCylMetaExpanded && (
                          <div className="pl-2 border-l-2 border-amber-300 leading-tight">
                            {canViewInspectorName ? (
                              <>
                                <div className="font-semibold text-amber-900 text-[11px]">
                                  {cylMeta.inspectedBy || '—'}
                                </div>
                                {cylInspectedTime && (
                                  <div className="text-[10px] text-slate-500 font-mono">
                                    {cylInspectedTime}
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className="text-[10px] text-slate-600 font-mono">
                                {cylInspectedTime || '—'}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    {canManageData && (
                      <td className="px-2 py-2.5 text-right whitespace-nowrap space-x-0.5">
                        <button
                          onClick={() => onEditItem(item)}
                          className="p-1 text-slate-400 hover:text-sky-600 transition rounded hover:bg-slate-100"
                          title="編輯點位詳細資訊"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => onDeleteItem(item.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 transition rounded hover:bg-slate-100"
                          title="刪除此點位"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>

          {remainingCount > 0 && (
            <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex items-center justify-center space-x-3 text-xs">
              <button
                type="button"
                onClick={onShowMore}
                className="px-3 py-1 bg-white hover:bg-sky-50 text-sky-700 border border-slate-300 hover:border-sky-300 rounded-lg font-semibold transition"
              >
                顯示更多點位（尚餘 {remainingCount} 筆）
              </button>
              <button
                type="button"
                onClick={onShowAll}
                className="text-slate-500 hover:text-slate-800 hover:underline font-medium"
              >
                展開全部 ({groupItems.length})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
