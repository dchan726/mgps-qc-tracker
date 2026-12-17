import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  ClipboardPlus,
  Search,
  SearchX,
  X,
} from 'lucide-react';
import {
  DEFAULT_GROUP_LIMIT,
  TABLE_GROUP_LABEL_MAP,
  TABLE_SORT_LABEL_MAP,
  getTableSortDirectionLabel,
} from '../../config/constants';
import type {
  HandoverMessage,
  QcStatus,
  QcTestCriteriaByGas,
  SortDirection,
  TableGroupBy,
  TableSortBy,
  TuItem,
  UserRole,
  ViewDisplayConfig,
} from '../../types/qc';
import {
  appendHandoverDraft,
  formatBatchTuHandoverSnippets,
} from '../../utils/handover';
import {
  type BatchTimeTargetMode,
  fromLocalDatetimeInput,
  getNowLocalDatetimeInput,
} from '../../utils/inspectionTime';
import {
  getVisibleTableGroupOptions,
  getVisibleTableSortOptions,
} from '../../utils/viewDisplay';
import { MultiFilterBar, type MultiFilterBarProps } from '../MultiFilterBar';
import { GroupTable } from './GroupTable';
import { HandoverBoard } from './HandoverBoard';

interface TableTabProps {
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  groupBy: TableGroupBy;
  onGroupByChange: (g: TableGroupBy) => void;
  sortBy: TableSortBy;
  onSortByChange: (s: TableSortBy) => void;
  sortDir: SortDirection;
  onSortDirChange: (d: SortDirection) => void;
  defaultCollapsed: boolean;
  settingsVersion: number;
  role: UserRole;
  actorName: string;
  canInspect: boolean;
  canManageData: boolean;
  canViewInspectorName: boolean;
  canUseHandoverBoard: boolean;
  quickRemarks: string[];
  qcCriteria: QcTestCriteriaByGas;
  handoverMessages: HandoverMessage[];
  handoverDraft: string;
  onHandoverDraftChange: React.Dispatch<React.SetStateAction<string>>;
  isHandoverExpanded: boolean;
  onToggleHandoverExpanded: () => void;
  onExpandHandover: () => void;
  onAddHandoverMessage: (content: string) => Promise<boolean>;
  onToggleHandoverResolved: (id: string) => Promise<void>;
  onToggleHandoverPinned: (id: string) => Promise<void>;
  onDeleteHandoverMessage: (id: string) => Promise<boolean>;
  onNotifyHandoverCopy: (msg: string) => void;
  viewDisplayConfig: ViewDisplayConfig;
  filterBarProps: MultiFilterBarProps;
  filteredCount: number;
  groupedData: Record<string, TuItem[]>;
  selectedIds: string[];
  onClearSelection: () => void;
  onSelectAllInGroup: (items: TuItem[], checked: boolean) => void;
  onToggleItemSelect: (id: string, checked: boolean) => void;
  onBatchStatus: (status: QcStatus, customInspectedAt?: string) => void;
  onBatchCylinderStatus: (status: QcStatus, customInspectedAt?: string) => void;
  onBatchInspectionTime: (targetMode: BatchTimeTargetMode, customInspectedAt: string) => void;
  onBatchFullTest: (isFullTest: boolean) => void;
  onBatchCylinderTest: (isCylinderTest: boolean) => void;
  onOpenBatchAudit: () => void;
  onOpenTestModal: (item: TuItem) => void;
  onStatusChange: (id: string, status: QcStatus) => void;
  onRemarkChange: (id: string, remark: string) => void;
  onRemarkBlur: (id: string, remark: string) => void;
  onAppendQuickRemark: (id: string, snippet: string) => void;
  onClearRemark: (id: string) => void;
  onEditItem: (item: TuItem) => void;
  onDeleteItem: (id: string) => void;
}

export function TableTab({
  searchQuery,
  onSearchQueryChange,
  groupBy,
  onGroupByChange,
  sortBy,
  onSortByChange,
  sortDir,
  onSortDirChange,
  defaultCollapsed,
  settingsVersion,
  role,
  actorName,
  canInspect,
  canManageData,
  canViewInspectorName,
  canUseHandoverBoard,
  quickRemarks,
  qcCriteria,
  handoverMessages,
  handoverDraft,
  onHandoverDraftChange,
  isHandoverExpanded,
  onToggleHandoverExpanded,
  onExpandHandover,
  onAddHandoverMessage,
  onToggleHandoverResolved,
  onToggleHandoverPinned,
  onDeleteHandoverMessage,
  onNotifyHandoverCopy,
  viewDisplayConfig,
  filterBarProps,
  filteredCount,
  groupedData,
  selectedIds,
  onClearSelection,
  onSelectAllInGroup,
  onToggleItemSelect,
  onBatchStatus,
  onBatchCylinderStatus,
  onBatchInspectionTime,
  onBatchFullTest,
  onBatchCylinderTest,
  onOpenBatchAudit,
  onOpenTestModal,
  onStatusChange,
  onRemarkChange,
  onRemarkBlur,
  onAppendQuickRemark,
  onClearRemark,
  onEditItem,
  onDeleteItem,
}: TableTabProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [groupLimits, setGroupLimits] = useState<Record<string, number>>({});
  const [batchDateTime, setBatchDateTime] = useState('');
  const [pendingBatchAction, setPendingBatchAction] = useState<
    | { kind: 'status'; status: QcStatus; label: string }
    | { kind: 'cylinder_status'; status: QcStatus; label: string }
    | { kind: 'time_only' }
    | null
  >(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const handoverBoardRef = useRef<HTMLDivElement | null>(null);
  const handoverTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const visibleGroupOptions = getVisibleTableGroupOptions(viewDisplayConfig);
  const visibleSortOptions = getVisibleTableSortOptions(viewDisplayConfig);
  const showControls = visibleGroupOptions.length > 0 || visibleSortOptions.length > 0;

  useEffect(() => {
    setCollapsedGroups({});
  }, [defaultCollapsed, settingsVersion]);

  useEffect(() => {
    if (selectedIds.length === 0) {
      setBatchDateTime('');
      setPendingBatchAction(null);
    }
  }, [selectedIds.length]);

  const parsedBatchIso = fromLocalDatetimeInput(batchDateTime);

  const openPendingStatus = (status: QcStatus, label: string) => {
    setBatchDateTime((prev) => prev || getNowLocalDatetimeInput());
    setPendingBatchAction({ kind: 'status', status, label });
  };

  const openPendingCylinderStatus = (status: QcStatus, label: string) => {
    setBatchDateTime((prev) => prev || getNowLocalDatetimeInput());
    setPendingBatchAction({ kind: 'cylinder_status', status, label });
  };

  const openPendingTimeOnly = () => {
    setBatchDateTime((prev) => prev || getNowLocalDatetimeInput());
    setPendingBatchAction({ kind: 'time_only' });
  };

  const handleConfirmPendingAction = () => {
    if (!pendingBatchAction || !parsedBatchIso) return;
    if (pendingBatchAction.kind === 'status') {
      onBatchStatus(pendingBatchAction.status, parsedBatchIso);
    } else if (pendingBatchAction.kind === 'cylinder_status') {
      onBatchCylinderStatus(pendingBatchAction.status, parsedBatchIso);
    }
    setPendingBatchAction(null);
  };

  const groupKeys = Object.keys(groupedData);
  const allFilteredItems = useMemo(() => Object.values(groupedData).flat(), [groupedData]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedInFilteredCount = useMemo(
    () => allFilteredItems.filter((item) => selectedIdSet.has(item.id)).length,
    [allFilteredItems, selectedIdSet],
  );
  const allFilteredSelected =
    allFilteredItems.length > 0 && selectedInFilteredCount === allFilteredItems.length;
  const someFilteredSelected = selectedInFilteredCount > 0 && !allFilteredSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  const isGroupCollapsed = (groupTitle: string): boolean =>
    groupTitle in collapsedGroups ? collapsedGroups[groupTitle] : defaultCollapsed;

  const handleCopyBatchToHandover = () => {
    const selectedItems = allFilteredItems.filter((item) => selectedIdSet.has(item.id));
    if (selectedItems.length === 0) return;
    const snippet = formatBatchTuHandoverSnippets(selectedItems);
    if (!snippet) return;
    onHandoverDraftChange((prev) => appendHandoverDraft(prev, snippet));
    onExpandHandover();
    onNotifyHandoverCopy(`已將 ${selectedItems.length} 個點位帶入交接訊息版`);
    requestAnimationFrame(() => {
      handoverBoardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      handoverTextareaRef.current?.focus();
    });
  };

  return (
    <div className="space-y-4">
      {/* QC Handover Message Board (Admin & QC only) */}
      {canUseHandoverBoard && (
        <HandoverBoard
          boardRef={handoverBoardRef}
          textareaRef={handoverTextareaRef}
          role={role}
          actorName={actorName}
          messages={handoverMessages}
          draft={handoverDraft}
          onDraftChange={onHandoverDraftChange}
          isExpanded={isHandoverExpanded}
          onToggleExpanded={onToggleHandoverExpanded}
          onAddMessage={onAddHandoverMessage}
          onToggleResolved={onToggleHandoverResolved}
          onTogglePinned={onToggleHandoverPinned}
          onDeleteMessage={onDeleteHandoverMessage}
        />
      )}

      {/* Search, Filter & Multi-Select Toolbar */}
      <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Input Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="搜尋 TU 編號、AVSU、病房/設施或缺失備註..."
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              className="w-full pl-9 pr-8 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => onSearchQueryChange('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Grouping & Sorting Controls */}
          {showControls && (
            <div className="flex flex-wrap items-center gap-2">
              {visibleGroupOptions.length > 0 && (
                <div className="flex items-center space-x-1.5 bg-slate-50 p-1 rounded-lg border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 px-1">分組:</span>
                  <select
                    value={groupBy}
                    onChange={(e) => onGroupByChange(e.target.value as TableGroupBy)}
                    className="bg-white border border-slate-300 rounded-md text-xs px-2 py-1 outline-none font-medium"
                  >
                    {visibleGroupOptions.map((dim) => (
                      <option key={dim} value={dim}>
                        {TABLE_GROUP_LABEL_MAP[dim]}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {visibleSortOptions.length > 0 && (
                <div className="flex items-center space-x-1.5 bg-slate-50 p-1 rounded-lg border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 px-1">排序:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => onSortByChange(e.target.value as TableSortBy)}
                    className="bg-white border border-slate-300 rounded-md text-xs px-2 py-1 outline-none font-medium"
                  >
                    {visibleSortOptions.map((sortKey) => (
                      <option key={sortKey} value={sortKey}>
                        {TABLE_SORT_LABEL_MAP[sortKey]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onSortDirChange(sortDir === 'asc' ? 'desc' : 'asc')}
                    title="切換排序方向"
                    className="inline-flex items-center space-x-1 bg-white hover:bg-slate-100 border border-slate-300 rounded-md text-xs px-2 py-1 font-medium text-slate-700 transition whitespace-nowrap"
                  >
                    {sortDir === 'desc' ? (
                      <ArrowDown className="w-3.5 h-3.5 text-sky-600" />
                    ) : (
                      <ArrowUp className="w-3.5 h-3.5 text-sky-600" />
                    )}
                    <span>{getTableSortDirectionLabel(sortBy, sortDir)}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Multi-Selection Filters Bar */}
        <MultiFilterBar
          {...filterBarProps}
          rightActions={
            <>
              {canInspect && allFilteredItems.length > 0 && (
                <label
                  className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer select-none transition ${
                    allFilteredSelected || someFilteredSelected
                      ? 'bg-sky-50 border-sky-300 text-sky-700'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={(e) => onSelectAllInGroup(allFilteredItems, e.target.checked)}
                    className="rounded text-sky-600 focus:ring-sky-500"
                  />
                  <span>全部選取 ({allFilteredItems.length})</span>
                </label>
              )}

              {groupKeys.length > 1 && (
                <div className="flex items-center space-x-1 text-[11px] text-slate-500">
                  <button
                    type="button"
                    onClick={() => {
                      const allExpanded: Record<string, boolean> = {};
                      groupKeys.forEach((k) => {
                        allExpanded[k] = false;
                      });
                      setCollapsedGroups(allExpanded);
                    }}
                    className="px-2 py-0.5 rounded hover:bg-slate-100 hover:text-slate-700 transition"
                  >
                    全部展開
                  </button>
                  <span>/</span>
                  <button
                    type="button"
                    onClick={() => {
                      const allCollapsed: Record<string, boolean> = {};
                      groupKeys.forEach((k) => {
                        allCollapsed[k] = true;
                      });
                      setCollapsedGroups(allCollapsed);
                    }}
                    className="px-2 py-0.5 rounded hover:bg-slate-100 hover:text-slate-700 transition"
                  >
                    全部收合
                  </button>
                </div>
              )}
            </>
          }
        />

        {/* Batch Actions Bar */}
        {canInspect && selectedIds.length > 0 && (
          <div className="bg-sky-900 text-white p-3.5 rounded-xl space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                已勾選{' '}
                <u className="no-underline text-sky-300 font-bold px-1">{selectedIds.length}</u>{' '}
                個點位
              </span>
              <button
                type="button"
                onClick={onClearSelection}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded-lg text-xs transition"
              >
                取消選擇
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 text-xs">
              {/* Group 1: QC 狀態 */}
              <div className="bg-sky-950/50 border border-sky-800/80 rounded-lg p-2 space-y-1.5">
                <div className="text-[11px] font-semibold text-sky-300">QC 狀態</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPendingStatus('Pending', '設為「未開始」')}
                    className={`bg-slate-700 hover:bg-slate-600 px-2.5 py-1 rounded-lg font-medium transition ${
                      pendingBatchAction?.kind === 'status' &&
                      pendingBatchAction.status === 'Pending'
                        ? 'ring-2 ring-white'
                        : ''
                    }`}
                  >
                    未開始
                  </button>
                  <button
                    type="button"
                    onClick={() => openPendingStatus('Completed', '設為「合格完成」')}
                    className={`bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 rounded-lg font-medium transition ${
                      pendingBatchAction?.kind === 'status' &&
                      pendingBatchAction.status === 'Completed'
                        ? 'ring-2 ring-white'
                        : ''
                    }`}
                  >
                    合格完成
                  </button>
                  <button
                    type="button"
                    onClick={() => openPendingCylinderStatus('Completed', 'Cylinder 合格')}
                    className={`bg-teal-600 hover:bg-teal-500 px-2.5 py-1 rounded-lg font-medium transition ${
                      pendingBatchAction?.kind === 'cylinder_status' ? 'ring-2 ring-white' : ''
                    }`}
                  >
                    Cylinder 合格
                  </button>
                  <button
                    type="button"
                    onClick={() => openPendingStatus('Defect', '設為「有缺失」')}
                    className={`bg-rose-600 hover:bg-rose-500 px-2.5 py-1 rounded-lg font-medium transition ${
                      pendingBatchAction?.kind === 'status' &&
                      pendingBatchAction.status === 'Defect'
                        ? 'ring-2 ring-white'
                        : ''
                    }`}
                  >
                    有缺失
                  </button>
                </div>
              </div>

              {/* Group 2: 測試類型 */}
              <div className="bg-sky-950/50 border border-sky-800/80 rounded-lg p-2 space-y-1.5">
                <div className="text-[11px] font-semibold text-sky-300">測試類型</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onBatchFullTest(true)}
                    className="bg-violet-600 hover:bg-violet-500 px-2.5 py-1 rounded-lg font-medium transition"
                  >
                    設為 Full
                  </button>
                  <button
                    type="button"
                    onClick={() => onBatchFullTest(false)}
                    className="bg-violet-950/70 hover:bg-violet-900 text-violet-200 px-2.5 py-1 rounded-lg font-medium transition border border-violet-700"
                  >
                    取消 Full
                  </button>
                  <button
                    type="button"
                    onClick={() => onBatchCylinderTest(true)}
                    className="bg-amber-600 hover:bg-amber-500 px-2.5 py-1 rounded-lg font-medium transition"
                  >
                    設為 Cylinder
                  </button>
                  <button
                    type="button"
                    onClick={() => onBatchCylinderTest(false)}
                    className="bg-amber-950/70 hover:bg-amber-900 text-amber-200 px-2.5 py-1 rounded-lg font-medium transition border border-amber-700"
                  >
                    取消 Cylinder
                  </button>
                </div>
              </div>

              {/* Group 3: 其他 */}
              <div className="bg-sky-950/50 border border-sky-800/80 rounded-lg p-2 space-y-1.5">
                <div className="text-[11px] font-semibold text-sky-300">其他</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openPendingTimeOnly}
                    className={`bg-sky-700 hover:bg-sky-600 px-2.5 py-1 rounded-lg font-medium transition inline-flex items-center space-x-1 ${
                      pendingBatchAction?.kind === 'time_only' ? 'ring-2 ring-white' : ''
                    }`}
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>修改檢測時間</span>
                  </button>
                  {canUseHandoverBoard && (
                    <button
                      type="button"
                      onClick={handleCopyBatchToHandover}
                      className="bg-sky-600 hover:bg-sky-500 px-2.5 py-1 rounded-lg font-medium transition inline-flex items-center space-x-1"
                    >
                      <ClipboardPlus className="w-3.5 h-3.5" />
                      <span>帶入交接訊息版</span>
                    </button>
                  )}
                  {canManageData && (
                    <button
                      type="button"
                      onClick={onOpenBatchAudit}
                      className="bg-indigo-600 hover:bg-indigo-500 px-2.5 py-1 rounded-lg font-medium transition"
                    >
                      修改檢驗 / 預計日期
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* On-demand Datetime Picker & Confirmation Strip */}
            {pendingBatchAction && (
              <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-sky-800/80 text-xs animate-fadeIn">
                <span className="inline-flex items-center space-x-1.5 text-sky-200 font-semibold">
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>
                    {pendingBatchAction.kind === 'time_only'
                      ? '檢測日期時間'
                      : `${pendingBatchAction.label} · 檢測日期時間`}
                  </span>
                </span>
                <input
                  type="datetime-local"
                  value={batchDateTime}
                  onChange={(e) => setBatchDateTime(e.target.value)}
                  className="bg-sky-950/80 border border-sky-700 text-white rounded-lg px-2.5 py-1 text-xs font-mono outline-none focus:ring-2 focus:ring-sky-400 [color-scheme:dark]"
                />
                <button
                  type="button"
                  onClick={() => setBatchDateTime(getNowLocalDatetimeInput())}
                  className="px-2.5 py-1 bg-sky-800 hover:bg-sky-700 text-sky-100 rounded-lg font-medium transition"
                >
                  現在
                </button>

                {pendingBatchAction.kind === 'time_only' ? (
                  <>
                    <button
                      type="button"
                      disabled={!parsedBatchIso}
                      onClick={() => {
                        if (parsedBatchIso) {
                          onBatchInspectionTime('formal', parsedBatchIso);
                          setPendingBatchAction(null);
                        }
                      }}
                      className="px-3 py-1 bg-teal-600 hover:bg-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg font-semibold transition"
                    >
                      檢測日期時間(正式)
                    </button>
                    <button
                      type="button"
                      disabled={!parsedBatchIso}
                      onClick={() => {
                        if (parsedBatchIso) {
                          onBatchInspectionTime('cylinder', parsedBatchIso);
                          setPendingBatchAction(null);
                        }
                      }}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg font-semibold transition"
                    >
                      檢測日期時間(Cylinder)
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={!parsedBatchIso}
                    onClick={handleConfirmPendingAction}
                    className="inline-flex items-center space-x-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg font-semibold transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>確認更新</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPendingBatchAction(null)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium transition"
                >
                  取消
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Grouped TUs List Section */}
      {groupKeys.length === 0 || filteredCount === 0 ? (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
            <SearchX className="w-6 h-6" />
          </div>
          <h3 className="font-semibold text-slate-700">未找到符合條件的點位</h3>
        </div>
      ) : (
        Object.entries(groupedData).map(([groupTitle, groupItems]) => {
          const currentLimit = groupLimits[groupTitle] || DEFAULT_GROUP_LIMIT;
          const collapsed = isGroupCollapsed(groupTitle);
          return (
            <GroupTable
              key={groupTitle}
              groupTitle={groupTitle}
              groupItems={groupItems}
              selectedIds={selectedIds}
              isCollapsed={collapsed}
              visibleLimit={currentLimit}
              canInspect={canInspect}
              canManageData={canManageData}
              canViewInspectorName={canViewInspectorName}
              quickRemarks={quickRemarks}
              qcCriteria={qcCriteria}
              onToggleCollapse={() =>
                setCollapsedGroups((prev) => ({
                  ...prev,
                  [groupTitle]: !collapsed,
                }))
              }
              onSelectAllInGroup={onSelectAllInGroup}
              onToggleItemSelect={onToggleItemSelect}
              onShowMore={() =>
                setGroupLimits((prev) => ({
                  ...prev,
                  [groupTitle]: currentLimit + DEFAULT_GROUP_LIMIT,
                }))
              }
              onShowAll={() =>
                setGroupLimits((prev) => ({ ...prev, [groupTitle]: groupItems.length }))
              }
              onOpenTestModal={onOpenTestModal}
              onStatusChange={onStatusChange}
              onRemarkChange={onRemarkChange}
              onRemarkBlur={onRemarkBlur}
              onAppendQuickRemark={onAppendQuickRemark}
              onClearRemark={onClearRemark}
              onEditItem={onEditItem}
              onDeleteItem={onDeleteItem}
            />
          );
        })
      )}
    </div>
  );
}
