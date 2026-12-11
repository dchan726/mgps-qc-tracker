import { MAX_HANDOVER_MESSAGES } from '../config/constants';
import type { HandoverMessage, TuItem } from '../types/qc';

export const formatTuHandoverSnippet = (item: Pick<TuItem, 'tuNo' | 'remark'>): string => {
  const tuNo = String(item.tuNo || '').trim();
  const remark = String(item.remark || '').trim();
  if (!tuNo) return remark;
  return remark ? `[${tuNo}] ${remark}` : `[${tuNo}]`;
};

export const formatBatchTuHandoverSnippets = (
  items: Array<Pick<TuItem, 'tuNo' | 'remark'>>,
): string =>
  items
    .map(formatTuHandoverSnippet)
    .filter(Boolean)
    .join('\n');

export const appendHandoverDraft = (currentDraft: string, snippet: string): string => {
  const incomingLines = String(snippet || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (incomingLines.length === 0) return currentDraft;

  const trimmedCurrent = currentDraft.trimEnd();
  if (!trimmedCurrent) {
    return incomingLines.join('\n');
  }

  const existingSet = new Set(
    trimmedCurrent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  );
  const linesToAdd = incomingLines.filter((line) => !existingSet.has(line));
  if (linesToAdd.length === 0) return currentDraft;

  return `${trimmedCurrent}\n${linesToAdd.join('\n')}`;
};

export const sanitizeHandoverMessage = (raw: unknown): HandoverMessage | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const content = String(r.content || '').trim();
  if (!content) return null;

  const authorRole: 'admin' | 'qc' = r.authorRole === 'admin' ? 'admin' : 'qc';
  const msg: HandoverMessage = {
    id: String(r.id || `HND-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    content,
    author: String(r.author || (authorRole === 'admin' ? 'Admin' : 'QC')).trim(),
    authorRole,
    createdAt: String(r.createdAt || new Date().toISOString()),
    pinned: Boolean(r.pinned),
    resolved: Boolean(r.resolved),
  };

  if (r.resolvedBy) msg.resolvedBy = String(r.resolvedBy).trim();
  if (r.resolvedAt) msg.resolvedAt = String(r.resolvedAt);

  return msg;
};

export const sortHandoverMessages = (messages: HandoverMessage[]): HandoverMessage[] =>
  [...messages]
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .slice(0, MAX_HANDOVER_MESSAGES);
