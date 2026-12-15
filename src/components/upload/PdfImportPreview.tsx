import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, FileCheck2, FlaskConical, Search, X } from 'lucide-react';
import { getGasConfig } from '../../config/constants';
import type { PendingPdfImport } from '../../types/qc';
import { cleanSupplyZone, extractFloor, getFloorSortWeight } from '../../utils/normalizers';

interface PdfImportPreviewProps {
  pendingImport: PendingPdfImport;
  isCommitting: boolean;
  onCancel: () => void;
  onConfirm: (
    selectedIds: Set<string>,
    targetDatesById: Record<string, string>,
    fullTestIds: Set<string>,
    cylinderTestIds: Set<string>,
  ) => Promise<void>;
}

const PREVIEW_PAGE_SIZE = 100;

export function PdfImportPreview({
  pendingImport,
  isCommitting,
  onCancel,
  onConfirm,
}: PdfImportPreviewProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(pendingImport.items.map((i) => i.id)),
  );
  const [targetDatesById, setTargetDatesById] = useState<Record<string, string>>({});
  const [fullTestIds, setFullTestIds] = useState<Set<string>>(() => new Set());
  const [cylinderTestIds, setCylinderTestIds] = useState<Set<string>>(() => new Set());
  const [batchTargetDate, setBatchTargetDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [floorFilter, setFloorFilter] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(PREVIEW_PAGE_SIZE);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  // Reset local preview state whenever a new pendingImport arrives
  useEffect(() => {
    setSelectedIds(new Set(pendingImport.items.map((i) => i.id)));
    setTargetDatesById({});
    setFullTestIds(new Set());
    setCylinderTestIds(new Set());
    setBatchTargetDate('');
    setSearchQuery('');
    setFloorFilter('all');
    setVisibleLimit(PREVIEW_PAGE_SIZE);
  }, [pendingImport]);

  const uniqueFloors = useMemo(() => {
    const set = new Set<string>();
    pendingImport.items.forEach((item) => {
      const fl = extractFloor(item.floor, item.supply, item.tuNo);
      if (fl) set.add(fl);
    });
    return Array.from(set).sort((a, b) => {
      const diff = getFloorSortWeight(a) - getFloorSortWeight(b);
      return diff !== 0 ? diff : a.localeCompare(b, undefined, { numeric: true });
    });
  }, [pendingImport.items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pendingImport.items.filter((item) => {
      const fl = extractFloor(item.floor, item.supply, item.tuNo);
      if (floorFilter !== 'all' && fl !== floorFilter) return false;
      if (!q) return true;
      return (
        item.tuNo.toLowerCase().includes(q) ||
        cleanSupplyZone(item.supply, item.tuNo).toLowerCase().includes(q) ||
        item.facility.toLowerCase().includes(q) ||
        item.gasType.toLowerCase().includes(q) ||
        fl.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q)
      );
    });
  }, [pendingImport.items, searchQuery, floorFilter]);

  const selectedInFiltered = useMemo(
    () => filteredItems.filter((item) => selectedIds.has(item.id)),
    [filteredItems, selectedIds],
  );
  const allFilteredSelected =
    filteredItems.length > 0 && selectedInFiltered.length === filteredItems.length;
  const someFilteredSelected = selectedInFiltered.length > 0 && !allFilteredSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  const toggleAllFiltered = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredItems.forEach((item) => {
        if (checked) next.add(item.id);
        else next.delete(item.id);
      });
      return next;
    });
  };

  const toggleOne = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  // Apply batch target date to currently filtered & selected rows (allows setting different dates per floor/AVSU!)
  const handleApplyBatchDate = () => {
    if (!batchTargetDate || selectedInFiltered.length === 0) return;
    setTargetDatesById((prev) => {
      const next = { ...prev };
      selectedInFiltered.forEach((item) => {
        next[item.id] = batchTargetDate;
      });
      return next;
    });
  };

  const handleClearBatchDate = () => {
    if (selectedInFiltered.length === 0) return;
    setTargetDatesById((prev) => {
      const next = { ...prev };
      selectedInFiltered.forEach((item) => {
        next[item.id] = '';
      });
      return next;
    });
  };

  const toggleFullTestOne = (id: string, checked: boolean) => {
    setFullTestIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleBatchFullTest = (mark: boolean) => {
    if (selectedInFiltered.length === 0) return;
    setFullTestIds((prev) => {
      const next = new Set(prev);
      selectedInFiltered.forEach((item) => {
        if (mark) next.add(item.id);
        else next.delete(item.id);
      });
      return next;
    });
  };

  const toggleCylinderTestOne = (id: string, checked: boolean) => {
    setCylinderTestIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleBatchCylinderTest = (mark: boolean) => {
    if (selectedInFiltered.length === 0) return;
    setCylinderTestIds((prev) => {
      const next = new Set(prev);
      selectedInFiltered.forEach((item) => {
        if (mark) next.add(item.id);
        else next.delete(item.id);
      });
      return next;
    });
  };

  const visibleItems = filteredItems.slice(0, visibleLimit);
  const remainingCount = filteredItems.length - visibleItems.length;
  const totalSelectedCount = selectedIds.size;
  const datedCount = useMemo(
    () =>
      pendingImport.items.filter(
        (i) => selectedIds.has(i.id) && Boolean(targetDatesById[i.id] || i.targetDate),
      ).length,
    [pendingImport.items, selectedIds, targetDatesById],
  );
  const fullTestCount = useMemo(
    () => pendingImport.items.filter((i) => selectedIds.has(i.id) && fullTestIds.has(i.id)).length,
    [pendingImport.items, selectedIds, fullTestIds],
  );
  const cylinderTestCount = useMemo(
    () =>
      pendingImport.items.filter((i) => selectedIds.has(i.id) && cylinderTestIds.has(i.id)).length,
    [pendingImport.items, selectedIds, cylinderTestIds],
  );

  return (
    <div className="bg-white rounded-xl shadow-sm border-2 border-sky-300 overflow-hidden animate-fadeIn">
      {/* Header Bar */}
      <div className="bg-sky-50 border-b border-sky-200 px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 className="font-bold text-slate-800 text-base flex items-center space-x-2">
            <FileCheck2 className="w-5 h-5 text-sky-600" />
            <span>確認匯入點位清單</span>
            <span className="text-xs bg-sky-600 text-white px-2 py-0.5 rounded-full font-semibold">
              已選 {totalSelectedCount} / {pendingImport.items.length} 點
            </span>
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
            <span>來源：{pendingImport.fileNames.join('、')}</span>
            {pendingImport.duplicateCount > 0 && (
              <>
                <span>•</span>
                <span className="text-amber-700 font-medium">
                  已自動略過重複 {pendingImport.duplicateCount} 點
                </span>
              </>
            )}
            {pendingImport.nistOnlyCount > 0 && (
              <>
                <span>•</span>
                <span className="text-purple-700 font-medium">
                  含 {pendingImport.nistOnlyCount} 個 NIST 接頭
                </span>
              </>
            )}
            <span>•</span>
            <span className="text-teal-700 font-medium">已設預計日期 {datedCount} 點</span>
            <span>•</span>
            <span className="text-violet-700 font-medium">Full Test {fullTestCount} 點</span>
            <span>•</span>
            <span className="text-amber-700 font-medium">Cylinder {cylinderTestCount} 點</span>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-xs shrink-0">
          <button
            type="button"
            disabled={isCommitting}
            onClick={onCancel}
            className="px-3.5 py-2 bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 rounded-lg font-semibold transition"
          >
            取消匯入
          </button>
          <button
            type="button"
            disabled={isCommitting || totalSelectedCount === 0}
            onClick={() => void onConfirm(selectedIds, targetDatesById, fullTestIds, cylinderTestIds)}
            className="flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg font-bold shadow-xs transition"
          >
            <Check className="w-4 h-4" />
            <span>{isCommitting ? '匯入中...' : `確認匯入 (${totalSelectedCount} 點)`}</span>
          </button>
        </div>
      </div>

      {/* Filter & Batch Target Date Toolbar */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3 text-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Quick Filter inside Preview */}
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="篩選 TU、AVSU、設施..."
                className="w-full pl-8 pr-7 py-1.5 bg-white border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-sky-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {uniqueFloors.length > 1 && (
              <select
                value={floorFilter}
                onChange={(e) => setFloorFilter(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
              >
                <option value="all">全部樓層 ({pendingImport.items.length})</option>
                {uniqueFloors.map((fl) => (
                  <option key={fl} value={fl}>
                    {fl}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Batch Target Date Controls */}
          <div className="flex flex-wrap items-center gap-2 bg-white border border-indigo-200 rounded-xl px-3 py-2">
            <div className="flex items-center space-x-1.5 text-indigo-700 font-semibold">
              <Calendar className="w-4 h-4" />
              <span>批量預計完成日期:</span>
            </div>
            <input
              type="date"
              value={batchTargetDate}
              onChange={(e) => setBatchTargetDate(e.target.value)}
              className="border border-slate-300 rounded-lg px-2 py-1 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              disabled={!batchTargetDate || selectedInFiltered.length === 0}
              onClick={handleApplyBatchDate}
              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg font-semibold transition"
            >
              套用至已選 ({selectedInFiltered.length})
            </button>
            <button
              type="button"
              disabled={selectedInFiltered.length === 0}
              onClick={handleClearBatchDate}
              className="px-2 py-1 text-slate-500 hover:text-rose-600 disabled:opacity-40 font-medium transition"
            >
              清除日期
            </button>
          </div>

          {/* Batch Full Test Controls */}
          <div className="flex flex-wrap items-center gap-2 bg-white border border-violet-200 rounded-xl px-3 py-2">
            <div className="flex items-center space-x-1.5 text-violet-700 font-semibold">
              <FlaskConical className="w-4 h-4" />
              <span>Full Test:</span>
            </div>
            <button
              type="button"
              disabled={selectedInFiltered.length === 0}
              onClick={() => handleBatchFullTest(true)}
              className="px-2.5 py-1 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white rounded-lg font-semibold transition"
            >
              標記已選 ({selectedInFiltered.length})
            </button>
            <button
              type="button"
              disabled={selectedInFiltered.length === 0}
              onClick={() => handleBatchFullTest(false)}
              className="px-2 py-1 text-slate-500 hover:text-rose-600 disabled:opacity-40 font-medium transition"
            >
              取消標記
            </button>
          </div>

          {/* Batch Cylinder Test Controls */}
          <div className="flex flex-wrap items-center gap-2 bg-white border border-amber-200 rounded-xl px-3 py-2">
            <div className="flex items-center space-x-1.5 text-amber-700 font-semibold">
              <FlaskConical className="w-4 h-4" />
              <span>Cylinder:</span>
            </div>
            <button
              type="button"
              disabled={selectedInFiltered.length === 0}
              onClick={() => handleBatchCylinderTest(true)}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white rounded-lg font-semibold transition"
            >
              標記已選 ({selectedInFiltered.length})
            </button>
            <button
              type="button"
              disabled={selectedInFiltered.length === 0}
              onClick={() => handleBatchCylinderTest(false)}
              className="px-2 py-1 text-slate-500 hover:text-rose-600 disabled:opacity-40 font-medium transition"
            >
              取消標記
            </button>
          </div>
        </div>
      </div>

      {/* Preview Table */}
      <div className="overflow-x-auto max-h-[480px] overflow-y-auto custom-scrollbar">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-semibold">
              <th className="px-2.5 py-2.5 w-10 text-center">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={(e) => toggleAllFiltered(e.target.checked)}
                  className="rounded text-sky-600 focus:ring-sky-500"
                  title="全選目前篩選結果"
                />
              </th>
              <th className="px-2.5 py-2.5 whitespace-nowrap">TU / NIST 編號</th>
              <th className="px-2.5 py-2.5 whitespace-nowrap">氣體</th>
              <th className="px-2.5 py-2.5 whitespace-nowrap">樓層</th>
              <th className="px-2.5 py-2.5 whitespace-nowrap">AVSU</th>
              <th className="px-2.5 py-2.5">設施 / SoA</th>
              <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Full Test</th>
              <th className="px-2.5 py-2.5 text-center whitespace-nowrap">Cylinder</th>
              <th className="px-2.5 py-2.5 whitespace-nowrap">預計完成日期</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleItems.map((item) => {
              const gasCfg = getGasConfig(item.gasType);
              const isChecked = selectedIds.has(item.id);
              const isFullTest = fullTestIds.has(item.id);
              const isCylinderTest = cylinderTestIds.has(item.id);
              const rowDate = targetDatesById[item.id] ?? item.targetDate ?? '';
              const floorLabel = extractFloor(item.floor, item.supply, item.tuNo);

              return (
                <tr
                  key={item.id}
                  className={`hover:bg-slate-50 transition ${!isChecked ? 'opacity-45' : ''}`}
                >
                  <td className="px-2.5 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => toggleOne(item.id, e.target.checked)}
                      className="rounded text-sky-600 focus:ring-sky-500"
                    />
                  </td>
                  <td className="px-2.5 py-2 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {item.tuNo}
                  </td>
                  <td className="px-2.5 py-2 whitespace-nowrap">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded border text-[11px] font-semibold ${gasCfg.badge}`}
                    >
                      {gasCfg.name}
                    </span>
                  </td>
                  <td className="px-2.5 py-2 text-slate-700 font-medium whitespace-nowrap">
                    {floorLabel}
                  </td>
                  <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">
                    {cleanSupplyZone(item.supply, item.tuNo)}
                  </td>
                  <td className="px-2.5 py-2 max-w-[200px]">
                    <div className="text-slate-700 font-medium break-words">
                      {item.facility || '—'}
                    </div>
                    {item.soaItem && (
                      <div className="font-mono text-[10px] text-slate-400">
                        SoA: {item.soaItem}
                      </div>
                    )}
                  </td>
                  <td className="px-2.5 py-2 text-center whitespace-nowrap">
                    <label className="inline-flex items-center space-x-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isFullTest}
                        disabled={!isChecked}
                        onChange={(e) => toggleFullTestOne(item.id, e.target.checked)}
                        className="rounded text-violet-600 focus:ring-violet-500 disabled:opacity-40"
                      />
                      {isFullTest && (
                        <span className="text-[10px] font-bold text-violet-700">Full</span>
                      )}
                    </label>
                  </td>
                  <td className="px-2.5 py-2 text-center whitespace-nowrap">
                    <label className="inline-flex items-center space-x-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isCylinderTest}
                        disabled={!isChecked}
                        onChange={(e) => toggleCylinderTestOne(item.id, e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500 disabled:opacity-40"
                      />
                      {isCylinderTest && (
                        <span className="text-[10px] font-bold text-amber-700">Cyl</span>
                      )}
                    </label>
                  </td>
                  <td className="px-2.5 py-2 whitespace-nowrap">
                    <input
                      type="date"
                      value={rowDate}
                      disabled={!isChecked}
                      onChange={(e) =>
                        setTargetDatesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      className="border border-slate-300 rounded-md px-2 py-1 font-mono text-[11px] outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {remainingCount > 0 && (
          <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex items-center justify-center space-x-3 text-xs">
            <button
              type="button"
              onClick={() => setVisibleLimit((v) => v + PREVIEW_PAGE_SIZE)}
              className="px-3 py-1 bg-white hover:bg-sky-50 text-sky-700 border border-slate-300 rounded-lg font-semibold transition"
            >
              顯示更多（尚餘 {remainingCount} 筆）
            </button>
            <button
              type="button"
              onClick={() => setVisibleLimit(filteredItems.length)}
              className="text-slate-500 hover:text-slate-800 hover:underline font-medium"
            >
              展開全部 ({filteredItems.length})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
