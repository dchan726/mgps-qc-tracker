import { Fragment, useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FlaskConical,
  Printer,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import {
  REPORT_COLUMN_LABELS,
  getGasConfig,
  getStatusConfig,
} from '../../config/constants';
import type {
  QcTestCriteriaByGas,
  QcTestCriterion,
  ReportColumnConfig,
  TuItem,
  UserRole,
} from '../../types/qc';
import {
  buildDailyReport,
  formatConcentrationAverage,
  formatReportCell,
  getLocalDateKeyOffset,
  sanitizeReportColumns,
  type ColumnConcentrationAverage,
  type DailyReportData,
  type DailyReportEntry,
  type DailyReportTestTypeFilter,
  type DailyReportVerdictFilter,
} from '../../utils/dailyReport';
import { formatCriterionLimit } from '../../utils/qcCriteria';

interface DailyReportTabProps {
  data: TuItem[];
  qcCriteria: QcTestCriteriaByGas;
  reportColumns: ReportColumnConfig[];
  qcInspectors: string[];
  role: UserRole;
  activeInspector: string;
  onOpenTestModal: (item: TuItem) => void;
  onExportReportCsv: (report: DailyReportData, startDate: string, endDate: string) => void;
}

export function DailyReportTab({
  data,
  qcCriteria,
  reportColumns,
  qcInspectors,
  role,
  activeInspector,
  onOpenTestModal,
  onExportReportCsv,
}: DailyReportTabProps) {
  const todayKey = useMemo(() => getLocalDateKeyOffset(0), []);
  const yesterdayKey = useMemo(() => getLocalDateKeyOffset(-1), []);

  const [startDate, setStartDate] = useState(todayKey);
  const [endDate, setEndDate] = useState(todayKey);
  const [inspector, setInspector] = useState('all');
  const [gas, setGas] = useState('all');
  const [floor, setFloor] = useState('all');
  const [supply, setSupply] = useState('all');
  const [testType, setTestType] = useState<DailyReportTestTypeFilter>('all');
  const [verdict, setVerdict] = useState<DailyReportVerdictFilter>('all');

  const report = useMemo(
    () =>
      buildDailyReport(data, qcCriteria, {
        startDate,
        endDate,
        inspector,
        gas,
        floor,
        supply,
        testType,
        verdict,
      }),
    [data, qcCriteria, startDate, endDate, inspector, gas, floor, supply, testType, verdict],
  );

  const inspectorOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...report.availableInspectors,
          ...qcInspectors,
          ...(inspector !== 'all' ? [inspector] : []),
        ]),
      ).filter(Boolean),
    [report.availableInspectors, qcInspectors, inspector],
  );

  const isToday = startDate === todayKey && endDate === todayKey;
  const isYesterday = startDate === yesterdayKey && endDate === yesterdayKey;
  const isOnlyMe = role === 'qc' && Boolean(activeInspector) && inspector === activeInspector;

  const hasSecondaryFilters =
    inspector !== 'all' ||
    gas !== 'all' ||
    floor !== 'all' ||
    supply !== 'all' ||
    testType !== 'all' ||
    verdict !== 'all';

  const handleResetFilters = () => {
    setInspector('all');
    setGas('all');
    setFloor('all');
    setSupply('all');
    setTestType('all');
    setVerdict('all');
  };

  const dateRangeLabel =
    startDate && endDate
      ? startDate === endDate
        ? startDate
        : `${startDate} ~ ${endDate}`
      : startDate || endDate || '全部日期';

  const visibleColumns = useMemo(
    () => sanitizeReportColumns(reportColumns).filter((c) => c.visible),
    [reportColumns],
  );

  const renderMatrixTable = (
    rows: DailyReportEntry[],
    columns: QcTestCriterion[],
    mode: 'formal' | 'cylinder',
    concentrationAverages: Record<string, ColumnConcentrationAverage>,
  ) => {
    const showAverageFooter =
      visibleColumns.some((c) => c.key === 'testItems') &&
      Object.keys(concentrationAverages).length > 0;

    let footerLabelColIndex = visibleColumns.findIndex((c) => c.key !== 'testItems');
    if (footerLabelColIndex === -1) footerLabelColIndex = -1;

    return (
      <div className="overflow-x-auto custom-scrollbar print:overflow-visible">
        <table className="w-full text-left text-xs border-collapse report-table">
          <thead>
            <tr
              className={`border-b text-[11px] font-semibold ${
                mode === 'cylinder'
                  ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              {visibleColumns.map((col) => {
                if (col.key === 'testItems') {
                  return (
                    <Fragment key="testItems">
                      {columns.map((c) => (
                        <th key={c.id} className="px-2 py-2 text-center whitespace-nowrap">
                          <div>{c.name}</div>
                          <div className="text-[10px] font-mono font-normal text-slate-400">
                            {formatCriterionLimit(c)}
                          </div>
                        </th>
                      ))}
                    </Fragment>
                  );
                }
                const centered = col.key === 'verdict';
                const wrapAllowed = col.key === 'facility' || col.key === 'remark';
                return (
                  <th
                    key={col.key}
                    className={`py-2 ${col.key === 'tuNo' ? 'px-2.5' : 'px-2'} ${
                      centered ? 'text-center' : ''
                    } ${wrapAllowed ? '' : 'whitespace-nowrap'}`}
                  >
                    {REPORT_COLUMN_LABELS[col.key]}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const statusCfg = getStatusConfig(row.resultStatus);
              const isRowDefect = row.resultStatus === 'Defect';

              return (
                <tr
                  key={row.key}
                  className={`transition ${
                    isRowDefect ? 'bg-rose-50/35 hover:bg-rose-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  {visibleColumns.map((col) => {
                    switch (col.key) {
                      case 'tuNo':
                        return (
                          <td
                            key="tuNo"
                            className="px-2.5 py-2 font-mono font-bold text-slate-900 whitespace-nowrap"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenTestModal(row.item)}
                              className="inline-flex items-center space-x-1 text-left hover:text-sky-700 hover:underline transition group print:no-underline"
                              title="編輯測試結果"
                            >
                              <span>{row.item.tuNo}</span>
                              <FlaskConical className="w-3 h-3 text-slate-300 group-hover:text-sky-600 shrink-0 print:hidden" />
                            </button>
                          </td>
                        );
                      case 'tower':
                        return (
                          <td key="tower" className="px-2 py-2 text-slate-600 whitespace-nowrap">
                            {row.tower || '—'}
                          </td>
                        );
                      case 'supply':
                        return (
                          <td key="supply" className="px-2 py-2 text-slate-600 whitespace-nowrap">
                            {row.supply}
                          </td>
                        );
                      case 'floor':
                        return (
                          <td key="floor" className="px-2 py-2 text-slate-600 whitespace-nowrap">
                            {row.floor}
                          </td>
                        );
                      case 'facility':
                        return (
                          <td
                            key="facility"
                            className="px-2 py-2 text-slate-700 max-w-[150px] break-words"
                          >
                            {row.item.facility || '—'}
                          </td>
                        );
                      case 'testType':
                        return (
                          <td key="testType" className="px-2 py-2 whitespace-nowrap">
                            {row.mode === 'cylinder' ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold">
                                Cylinder
                              </span>
                            ) : row.item.isFullTest ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-800 border border-violet-300 font-bold">
                                Full
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">一般</span>
                            )}
                          </td>
                        );
                      case 'testItems':
                        return (
                          <Fragment key="testItems">
                            {columns.map((c) => {
                              const notApplicable =
                                mode === 'formal' &&
                                c.scope === 'full_test' &&
                                !row.item.isFullTest;
                              if (notApplicable) {
                                return (
                                  <td
                                    key={c.id}
                                    className="px-2 py-2 text-center text-slate-300 font-mono"
                                  >
                                    —
                                  </td>
                                );
                              }
                              const cell = formatReportCell(c, row.resultsMap[c.id]);
                              return (
                                <td
                                  key={c.id}
                                  className={`px-2 py-2 text-center font-mono whitespace-nowrap ${
                                    cell.verdict === 'fail'
                                      ? 'bg-rose-100/80 text-rose-800 font-bold'
                                      : cell.verdict === 'pass'
                                        ? 'text-emerald-700 font-semibold'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {cell.text}
                                </td>
                              );
                            })}
                          </Fragment>
                        );
                      case 'verdict':
                        return (
                          <td key="verdict" className="px-2 py-2 text-center whitespace-nowrap">
                            <span
                              className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md border ${statusCfg.badgeBg} ${statusCfg.border}`}
                            >
                              {statusCfg.label}
                            </span>
                          </td>
                        );
                      case 'remark':
                        return (
                          <td
                            key="remark"
                            className="px-2 py-2 text-slate-600 max-w-[160px] break-words"
                          >
                            {row.item.remark || '—'}
                          </td>
                        );
                      case 'inspector':
                        return (
                          <td
                            key="inspector"
                            className="px-2 py-2 font-medium text-slate-700 whitespace-nowrap"
                          >
                            {row.inspector || '—'}
                          </td>
                        );
                      case 'time':
                        return (
                          <td
                            key="time"
                            className="px-2 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap"
                          >
                            {row.inspectedTimeLabel}
                          </td>
                        );
                    }
                  })}
                </tr>
              );
            })}
          </tbody>
          {showAverageFooter && (
            <tfoot>
              <tr className="bg-sky-50/60 border-t-2 border-slate-200 text-xs font-bold text-slate-700">
                {visibleColumns.map((col, idx) => {
                  if (col.key === 'testItems') {
                    return (
                      <Fragment key="avg-testItems">
                        {columns.map((c) => {
                          const avg = concentrationAverages[c.id];
                          return (
                            <td
                              key={c.id}
                              className="px-2 py-2 text-center font-mono text-sky-800 whitespace-nowrap"
                            >
                              {avg ? formatConcentrationAverage(avg.average) : ''}
                            </td>
                          );
                        })}
                      </Fragment>
                    );
                  }
                  return (
                    <td
                      key={`avg-${col.key}`}
                      className={`py-2 whitespace-nowrap ${
                        col.key === 'tuNo' ? 'px-2.5' : 'px-2'
                      }`}
                    >
                      {idx === footerLabelColIndex ? '平均' : ''}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-5 report-print-root">
      {/* Print-only Header */}
      <div className="hidden print:block border-b-2 border-slate-800 pb-3 mb-4">
        <div className="flex items-baseline justify-between">
          <h1 className="text-lg font-bold text-slate-900">MGPS 醫療氣體測試報告</h1>
          <span className="text-xs font-mono text-slate-600">日期：{dateRangeLabel}</span>
        </div>
        <div className="flex flex-wrap gap-x-4 text-[11px] text-slate-600 mt-1">
          {inspector !== 'all' && <span>檢驗人員：{inspector}</span>}
          {gas !== 'all' && <span>氣體：{getGasConfig(gas).name}</span>}
          {floor !== 'all' && <span>樓層：{floor}</span>}
          {supply !== 'all' && <span>AVSU：{supply}</span>}
          <span>列印時間：{new Date().toLocaleString('zh-HK', { hour12: false })}</span>
        </div>
      </div>

      {/* Controls & Filters (Screen Only) */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="font-bold text-slate-800 text-base flex items-center space-x-2">
            <FileSpreadsheet className="w-5 h-5 text-sky-600" />
            <span>測試報告</span>
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
              {report.totalCount}
            </span>
          </h2>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Date Presets */}
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setStartDate(todayKey);
                  setEndDate(todayKey);
                }}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  isToday
                    ? 'bg-white text-sky-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                今日
              </button>
              <button
                type="button"
                onClick={() => {
                  setStartDate(yesterdayKey);
                  setEndDate(yesterdayKey);
                }}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  isYesterday
                    ? 'bg-white text-sky-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                昨日
              </button>
            </div>

            {/* Date Pickers */}
            <div className="flex items-center space-x-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  if (endDate && next && next > endDate) setEndDate(next);
                }}
                className="border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
              />
              <span className="text-slate-400">~</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setEndDate(next);
                  if (startDate && next && next < startDate) setStartDate(next);
                }}
                className="border border-slate-300 rounded-lg px-2 py-1.5 font-mono outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {/* Print & CSV Actions */}
            <button
              type="button"
              disabled={report.totalCount === 0}
              onClick={() => window.print()}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white rounded-lg font-semibold transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>列印 / PDF</span>
            </button>

            <button
              type="button"
              disabled={report.totalCount === 0}
              onClick={() => onExportReportCsv(report, startDate, endDate)}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white rounded-lg font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>匯出 CSV</span>
            </button>
          </div>
        </div>

        {/* Secondary Filter Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 text-xs">
          <select
            value={inspector}
            onChange={(e) => setInspector(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
          >
            <option value="all">全部人員</option>
            {inspectorOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          {role === 'qc' && activeInspector && (
            <button
              type="button"
              onClick={() => setInspector(isOnlyMe ? 'all' : activeInspector)}
              className={`inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg border font-semibold transition ${
                isOnlyMe
                  ? 'bg-sky-50 border-sky-300 text-sky-700'
                  : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>只看自己</span>
            </button>
          )}

          <select
            value={gas}
            onChange={(e) => setGas(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
          >
            <option value="all">全部氣體</option>
            {report.availableGases.map((g) => (
              <option key={g} value={g}>
                {getGasConfig(g).name}
              </option>
            ))}
          </select>

          <select
            value={floor}
            onChange={(e) => {
              setFloor(e.target.value);
              setSupply('all');
            }}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
          >
            <option value="all">全部樓層</option>
            {report.availableFloors.map((fl) => (
              <option key={fl} value={fl}>
                {fl}
              </option>
            ))}
          </select>

          <select
            value={supply}
            onChange={(e) => setSupply(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
          >
            <option value="all">全部 AVSU</option>
            {report.availableSupplies.map((sup) => (
              <option key={sup} value={sup}>
                {sup}
              </option>
            ))}
          </select>

          <select
            value={testType}
            onChange={(e) => setTestType(e.target.value as DailyReportTestTypeFilter)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
          >
            <option value="all">全部測試類型</option>
            <option value="standard">一般測試</option>
            <option value="full_test">Full Test</option>
            <option value="cylinder_test">Cylinder Test</option>
          </select>

          <select
            value={verdict}
            onChange={(e) => setVerdict(e.target.value as DailyReportVerdictFilter)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 focus:ring-sky-500 font-medium"
          >
            <option value="all">全部結果</option>
            <option value="defect">僅不合格</option>
            <option value="completed">僅合格</option>
          </select>

          {hasSecondaryFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center space-x-1 text-rose-600 hover:underline font-medium px-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重設</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex items-baseline justify-between">
          <span className="text-slate-500 font-medium">測試總數</span>
          <span className="text-xl font-bold text-slate-900 font-mono">{report.totalCount}</span>
        </div>
        <div className="bg-emerald-50/40 p-3.5 rounded-xl border border-emerald-200 shadow-xs flex items-baseline justify-between">
          <span className="text-emerald-700 font-semibold">合格</span>
          <span className="text-xl font-bold text-emerald-700 font-mono">
            {report.completedCount}
          </span>
        </div>
        <div className="bg-rose-50/40 p-3.5 rounded-xl border border-rose-200 shadow-xs flex items-baseline justify-between">
          <span className="text-rose-700 font-semibold">不合格</span>
          <span className="text-xl font-bold text-rose-700 font-mono">{report.defectCount}</span>
        </div>
        <div className="bg-violet-50/40 p-3.5 rounded-xl border border-violet-200 shadow-xs flex items-baseline justify-between">
          <span className="text-violet-700 font-semibold">Full Test</span>
          <span className="text-xl font-bold text-violet-800 font-mono">
            {report.fullTestCount}
          </span>
        </div>
        <div className="bg-amber-50/40 p-3.5 rounded-xl border border-amber-200 shadow-xs flex items-baseline justify-between">
          <span className="text-amber-800 font-semibold">Cylinder Test</span>
          <span className="text-xl font-bold text-amber-800 font-mono">
            {report.cylinderCount}
          </span>
        </div>
      </div>

      {/* Per-Gas Matrix Tables */}
      {report.sections.length === 0 ? (
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-12 text-center text-xs text-slate-400">
          此日期範圍無測試紀錄
        </div>
      ) : (
        <div className="space-y-5">
          {report.sections.map((section) => {
            const gasCfg = getGasConfig(section.gasType);
            return (
              <div
                key={section.gasType}
                className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden report-gas-section"
              >
                {/* Gas Section Header */}
                <div className="bg-slate-100/80 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`px-2 py-0.5 rounded border text-xs font-bold ${gasCfg.badge}`}
                    >
                      {section.gasName}
                    </span>
                    <span className="text-xs font-bold text-slate-700">
                      共 {section.totalCount} 筆
                    </span>
                  </div>
                  <div className="flex items-center space-x-3 text-xs font-semibold">
                    <span className="text-emerald-700">合格 {section.completedCount}</span>
                    {section.defectCount > 0 && (
                      <span className="text-rose-700">不合格 {section.defectCount}</span>
                    )}
                    {section.pendingCount > 0 && (
                      <span className="text-slate-500">未完成 {section.pendingCount}</span>
                    )}
                  </div>
                </div>

                {/* Formal Tests Table */}
                {section.formalRows.length > 0 && (
                  <div>
                    {section.cylinderRows.length > 0 && (
                      <div className="px-4 py-1.5 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                        正式測試 ({section.formalRows.length})
                      </div>
                    )}
                    {renderMatrixTable(
                      section.formalRows,
                      section.formalColumns,
                      'formal',
                      section.formalConcentrationAverages,
                    )}
                  </div>
                )}

                {/* Independent Cylinder Test Table */}
                {section.cylinderRows.length > 0 && (
                  <div className={section.formalRows.length > 0 ? 'border-t-2 border-amber-200' : ''}>
                    <div className="px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] font-bold text-amber-800">
                      Cylinder Test ({section.cylinderRows.length})
                    </div>
                    {renderMatrixTable(
                      section.cylinderRows,
                      section.cylinderColumns,
                      'cylinder',
                      section.cylinderConcentrationAverages,
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Report-End Concentration Averages Summary */}
      {report.concentrationSummary.length > 0 && (() => {
        const hasCylinderAvg = report.concentrationSummary.some((r) => r.mode === 'cylinder');
        return (
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden report-gas-section">
            <div className="bg-sky-50/70 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">濃度平均數</span>
            </div>
            <div className="overflow-x-auto custom-scrollbar print:overflow-visible">
              <table className="w-full text-left text-xs border-collapse report-table">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="px-4 py-2 whitespace-nowrap">氣體</th>
                    {hasCylinderAvg && <th className="px-3 py-2 whitespace-nowrap">類型</th>}
                    <th className="px-3 py-2 whitespace-nowrap">測試項目</th>
                    <th className="px-3 py-2 text-right whitespace-nowrap">平均濃度</th>
                    <th className="px-4 py-2 text-right whitespace-nowrap">樣本數</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.concentrationSummary.map((row) => {
                    const gasCfg = getGasConfig(row.gasType);
                    return (
                      <tr key={`${row.gasType}:${row.mode}:${row.criterionId}`}>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded border text-xs font-bold ${gasCfg.badge}`}
                          >
                            {row.gasName}
                          </span>
                        </td>
                        {hasCylinderAvg && (
                          <td className="px-3 py-2 whitespace-nowrap">
                            {row.mode === 'cylinder' ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold">
                                Cylinder Test
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-500">正式測試</span>
                            )}
                          </td>
                        )}
                        <td className="px-3 py-2 font-medium text-slate-700 whitespace-nowrap">
                          {row.criterionName}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-sky-800 whitespace-nowrap">
                          {formatConcentrationAverage(row.average)}
                          {row.unit ? ` ${row.unit}` : ''}
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-slate-500 whitespace-nowrap">
                          {row.count}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Print-only Sign-off Block */}
      <div className="hidden print:grid grid-cols-3 gap-10 pt-10 mt-6 border-t border-slate-300 text-xs text-slate-700">
        <div className="space-y-8">
          <div className="font-semibold">QC 檢驗人員簽署</div>
          <div className="border-b border-slate-500"></div>
        </div>
        <div className="space-y-8">
          <div className="font-semibold">核對簽署</div>
          <div className="border-b border-slate-500"></div>
        </div>
        <div className="space-y-8">
          <div className="font-semibold">日期</div>
          <div className="border-b border-slate-500"></div>
        </div>
      </div>
    </div>
  );
}
