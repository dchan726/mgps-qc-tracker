import { useMemo, useState } from 'react';
import { AlertTriangle, ClipboardList, Search, Trash2, X } from 'lucide-react';
import type { ChangeLogAction, ChangeLogEntry } from '../../types/qc';

interface ChangeLogTabProps {
  logs: ChangeLogEntry[];
  onClearLogs: () => Promise<void>;
}

const ACTION_CONFIG: Record<ChangeLogAction, { label: string; badge: string }> = {
  status_change: { label: '狀態變更', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  remark_change: { label: '備註變更', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  test_result: { label: '測試結果', badge: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
  batch_status: { label: '批量狀態', badge: 'bg-teal-100 text-teal-800 border-teal-200' },
  batch_full_test: { label: '批量 Full Test', badge: 'bg-violet-100 text-violet-800 border-violet-200' },
  batch_cylinder_test: { label: '批量 Cylinder', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  edit_item: { label: '編輯點位', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  batch_audit: {
    label: '批量檢驗紀錄',
    badge: 'bg-violet-100 text-violet-800 border-violet-200',
  },
  add_item: { label: '新增點位', badge: 'bg-blue-100 text-blue-800 border-blue-200' },
  delete_item: { label: '刪除點位', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  pdf_import: { label: '匯入 PDF', badge: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
  undo_import: { label: '撤銷匯入', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  restore_backup: { label: '還原備份', badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  reset_all: { label: '清空資料庫', badge: 'bg-rose-100 text-rose-800 border-rose-300' },
  delete_handover: { label: '刪除交接訊息', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
};

const ACTION_KEYS = Object.keys(ACTION_CONFIG) as ChangeLogAction[];
const PAGE_SIZE = 50;

export function ChangeLogTab({ logs, onClearLogs }: ChangeLogTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [confirmClear, setConfirmClear] = useState(false);

  const uniqueActors = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => {
      if (l.actor) set.add(l.actor);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (actorFilter !== 'all' && log.actor !== actorFilter) return false;
      if (!q) return true;
      return (
        log.target.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.actor.toLowerCase().includes(q)
      );
    });
  }, [logs, searchQuery, actionFilter, actorFilter]);

  const visibleLogs = filteredLogs.slice(0, visibleLimit);
  const remainingCount = filteredLogs.length - visibleLogs.length;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-slate-800 text-base flex items-center space-x-2">
            <ClipboardList className="w-5 h-5 text-sky-600" />
            <span>更改紀錄</span>
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-semibold">
              {filteredLogs.length}
            </span>
          </h2>

          {logs.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="flex items-center space-x-1 text-xs text-slate-500 hover:text-rose-600 font-medium transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>清除全部紀錄</span>
            </button>
          )}
        </div>

        {/* Confirm Clear Banner */}
        {confirmClear && (
          <div className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn text-xs">
            <div className="flex items-center space-x-2 text-rose-900 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>確認清除目前全部 {logs.length} 筆更改紀錄？此操作不會影響點位資料。</span>
            </div>
            <div className="flex items-center space-x-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1 bg-white border border-rose-300 text-rose-900 rounded-lg font-semibold"
              >
                取消
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmClear(false);
                  await onClearLogs();
                }}
                className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold"
              >
                確認清除
              </button>
            </div>
          </div>
        )}

        {/* Filter Controls */}
        <div className="flex flex-col md:flex-row gap-3 text-xs">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋 TU 編號、操作人員或異動內容..."
              className="w-full pl-9 pr-8 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="all">所有異動類型</option>
              {ACTION_KEYS.map((key) => (
                <option key={key} value={key}>
                  {ACTION_CONFIG[key].label}
                </option>
              ))}
            </select>

            <select
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="all">所有操作人員</option>
              {uniqueActors.map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>

            {(searchQuery || actionFilter !== 'all' || actorFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActionFilter('all');
                  setActorFilter('all');
                }}
                className="text-rose-600 hover:underline font-medium px-1"
              >
                重設篩選
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
        {filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-400">尚無符合條件的更改紀錄</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="p-3 whitespace-nowrap">時間</th>
                  <th className="p-3 whitespace-nowrap">操作人員</th>
                  <th className="p-3 whitespace-nowrap">類型</th>
                  <th className="p-3 whitespace-nowrap">點位 / 對象</th>
                  <th className="p-3">異動內容</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleLogs.map((log) => {
                  const cfg = ACTION_CONFIG[log.action] || {
                    label: log.action,
                    badge: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <tr key={log.id} className="hover:bg-slate-50 transition">
                      <td className="p-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString('zh-HK', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          hour12: false,
                        })}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className="font-semibold text-slate-800">{log.actor}</span>
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 uppercase">
                          {log.actorRole}
                        </span>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${cfg.badge}`}
                        >
                          {cfg.label}
                        </span>
                      </td>
                      <td className="p-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {log.target}
                      </td>
                      <td className="p-3 text-slate-600">{log.summary}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {remainingCount > 0 && (
              <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex items-center justify-center space-x-3 text-xs">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                  className="px-3 py-1 bg-white hover:bg-sky-50 text-sky-700 border border-slate-300 rounded-lg font-semibold transition"
                >
                  顯示更多（尚餘 {remainingCount} 筆）
                </button>
                <button
                  type="button"
                  onClick={() => setVisibleLimit(filteredLogs.length)}
                  className="text-slate-500 hover:text-slate-800 hover:underline font-medium"
                >
                  展開全部 ({filteredLogs.length})
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
