import type React from 'react';
import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Pin,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { HandoverMessage, UserRole } from '../../types/qc';
import { canDeleteHandoverMessage } from '../../utils/permissions';

interface HandoverBoardProps {
  boardRef?: React.RefObject<HTMLDivElement | null>;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  role: UserRole;
  actorName: string;
  messages: HandoverMessage[];
  draft: string;
  onDraftChange: (value: string) => void;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onAddMessage: (content: string) => Promise<boolean>;
  onToggleResolved: (id: string) => Promise<void>;
  onTogglePinned: (id: string) => Promise<void>;
  onDeleteMessage: (id: string) => Promise<boolean>;
}

const formatTime = (iso: string): string => {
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

export function HandoverBoard({
  boardRef,
  textareaRef,
  role,
  actorName,
  messages,
  draft,
  onDraftChange,
  isExpanded,
  onToggleExpanded,
  onAddMessage,
  onToggleResolved,
  onTogglePinned,
  onDeleteMessage,
}: HandoverBoardProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'open'>('all');
  const [isSending, setIsSending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const unresolvedCount = useMemo(
    () => messages.filter((m) => !m.resolved).length,
    [messages],
  );

  const visibleMessages = useMemo(
    () => (filterMode === 'open' ? messages.filter((m) => !m.resolved) : messages),
    [messages, filterMode],
  );

  const latestPreview = useMemo(() => {
    const firstOpen = messages.find((m) => !m.resolved);
    return firstOpen || messages[0] || null;
  }, [messages]);

  const senderDisplay = actorName.trim() || (role === 'admin' ? 'Admin' : 'QC');

  const handleSubmit = async () => {
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setIsSending(true);
    try {
      const ok = await onAddMessage(trimmed);
      if (ok) {
        onDraftChange('');
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div
      ref={boardRef}
      className="bg-white rounded-xl shadow-xs border border-sky-200 overflow-hidden"
    >
      {/* Header Bar */}
      <div
        onClick={onToggleExpanded}
        className="bg-sky-50/70 hover:bg-sky-50 border-b border-sky-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none transition"
      >
        <div className="flex items-center space-x-2 min-w-0">
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-sky-700 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-sky-700 shrink-0" />
          )}
          <MessageSquare className="w-4 h-4 text-sky-600 shrink-0" />
          <span className="font-bold text-slate-800 text-xs sm:text-sm whitespace-nowrap">
            QC 交接訊息版
          </span>
          <span
            className={`text-[11px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${
              unresolvedCount > 0
                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                : 'bg-slate-200/80 text-slate-600'
            }`}
          >
            {unresolvedCount} 則待跟進
          </span>

          {!isExpanded && latestPreview && (
            <span className="hidden md:inline-block text-xs text-slate-500 truncate max-w-xl ml-1">
              最新：{latestPreview.author} — {latestPreview.content.replace(/\s+/g, ' ')}
            </span>
          )}
        </div>

        <div
          className="flex items-center space-x-1.5 text-[11px]"
          onClick={(e) => e.stopPropagation()}
        >
          {isExpanded && (
            <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-2 py-0.5 rounded font-semibold transition ${
                  filterMode === 'all'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                全部 ({messages.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('open')}
                className={`px-2 py-0.5 rounded font-semibold transition ${
                  filterMode === 'open'
                    ? 'bg-amber-500 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                待跟進 ({unresolvedCount})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleExpanded}
            className="px-2 py-1 text-slate-500 hover:text-slate-800 font-medium rounded hover:bg-sky-100/70 transition"
          >
            {isExpanded ? '收合' : '展開'}
          </button>
        </div>
      </div>

      {/* Body */}
      {isExpanded && (
        <div className="p-3.5 space-y-3">
          {/* Composer */}
          <div className="flex flex-col sm:flex-row gap-2 items-stretch">
            <div className="relative flex-1">
              <textarea
                ref={textareaRef}
                rows={2}
                value={draft}
                onChange={(e) => onDraftChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="輸入交接事項（可點選下方 TU 清單捷徑直接帶入點位及備註，Ctrl+Enter 發佈）..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none resize-y min-h-[56px] max-h-40 custom-scrollbar"
              />
              {draft && (
                <button
                  type="button"
                  onClick={() => onDraftChange('')}
                  title="清空草稿"
                  className="absolute right-2 top-2 p-1 text-slate-400 hover:text-rose-500 rounded transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex sm:flex-col justify-between sm:justify-end gap-1.5 shrink-0">
              <div className="text-[11px] text-slate-500 flex items-center space-x-1 sm:justify-end px-1">
                <span>發布者:</span>
                <span className="font-bold text-slate-700">{senderDisplay}</span>
              </div>
              <button
                type="button"
                disabled={!draft.trim() || isSending}
                onClick={() => void handleSubmit()}
                className="flex items-center justify-center space-x-1.5 px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold transition shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSending ? '發佈中...' : '發佈'}</span>
              </button>
            </div>
          </div>

          {/* Messages List */}
          {visibleMessages.length === 0 ? (
            <div className="text-center py-4 text-xs text-slate-400 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
              {filterMode === 'open' ? '目前沒有待跟進的交接訊息' : '尚無交接訊息'}
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto custom-scrollbar space-y-2 pr-1">
              {visibleMessages.map((msg) => {
                const canDelete = canDeleteHandoverMessage(role, actorName, msg);
                const isConfirmingDelete = confirmDeleteId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border px-3 py-2.5 text-xs transition ${
                      msg.resolved
                        ? 'bg-slate-50/70 border-slate-200 text-slate-500'
                        : msg.pinned
                          ? 'bg-amber-50/50 border-amber-300 text-slate-800'
                          : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-800">{msg.author}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                            msg.authorRole === 'admin'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {msg.authorRole === 'admin' ? 'Admin' : 'QC'}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {formatTime(msg.createdAt)}
                        </span>
                        {msg.pinned && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold flex items-center space-x-0.5">
                            <Pin className="w-2.5 h-2.5" />
                            <span>置頂</span>
                          </span>
                        )}
                        {msg.resolved && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                            已處理{msg.resolvedBy ? ` (${msg.resolvedBy})` : ''}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center space-x-1">
                        <button
                          type="button"
                          onClick={() => void onTogglePinned(msg.id)}
                          title={msg.pinned ? '取消置頂' : '置頂訊息'}
                          className={`p-1 rounded transition ${
                            msg.pinned
                              ? 'text-amber-600 bg-amber-100 hover:bg-amber-200'
                              : 'text-slate-400 hover:text-amber-600 hover:bg-slate-100'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void onToggleResolved(msg.id)}
                          title={msg.resolved ? '恢復待跟進' : '標記已處理'}
                          className={`p-1 rounded transition ${
                            msg.resolved
                              ? 'text-emerald-700 bg-emerald-100 hover:bg-emerald-200'
                              : 'text-slate-400 hover:text-emerald-600 hover:bg-slate-100'
                          }`}
                        >
                          {msg.resolved ? (
                            <RotateCcw className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {canDelete &&
                          (isConfirmingDelete ? (
                            <div className="flex items-center space-x-1 pl-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteMessage(msg.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-semibold transition"
                              >
                                確認刪除
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded text-[10px] font-medium transition"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(msg.id)}
                              title="刪除訊息（將記入更改紀錄）"
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </div>

                    <div
                      className={`whitespace-pre-wrap break-words leading-relaxed ${
                        msg.resolved ? 'line-through decoration-slate-300' : ''
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
