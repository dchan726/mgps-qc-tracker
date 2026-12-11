import { describe, expect, it } from 'vitest';
import {
  appendHandoverDraft,
  formatBatchTuHandoverSnippets,
  formatTuHandoverSnippet,
  sanitizeHandoverMessage,
  sortHandoverMessages,
} from '../utils/handover';

describe('handover utils', () => {
  it('formats single TU handover snippet with and without remark', () => {
    expect(
      formatTuHandoverSnippet({
        tuNo: 'T5/7F/AVSU701/TU/OXY/01',
        remark: '壓力錶損壞待更換',
      }),
    ).toBe('[T5/7F/AVSU701/TU/OXY/01] 壓力錶損壞待更換');

    expect(
      formatTuHandoverSnippet({
        tuNo: 'T5/7F/AVSU701/TU/VAC/02',
        remark: '   ',
      }),
    ).toBe('[T5/7F/AVSU701/TU/VAC/02]');
  });

  it('formats batch TU snippets separated by newlines', () => {
    expect(
      formatBatchTuHandoverSnippets([
        { tuNo: 'T5/7F/AVSU701/TU/OXY/01', remark: '需複檢' },
        { tuNo: 'T5/7F/AVSU701/TU/VAC/02', remark: '' },
      ]),
    ).toBe('[T5/7F/AVSU701/TU/OXY/01] 需複檢\n[T5/7F/AVSU701/TU/VAC/02]');
  });

  it('appends snippets to draft without duplicating identical lines', () => {
    const first = appendHandoverDraft('', '[TU-01] 待跟進');
    expect(first).toBe('[TU-01] 待跟進');

    const second = appendHandoverDraft(first, '[TU-02]');
    expect(second).toBe('[TU-01] 待跟進\n[TU-02]');

    const deduped = appendHandoverDraft(second, '[TU-01] 待跟進\n[TU-03] 漏氣');
    expect(deduped).toBe('[TU-01] 待跟進\n[TU-02]\n[TU-03] 漏氣');
  });

  it('sanitizes handover messages and rejects blank content', () => {
    expect(sanitizeHandoverMessage(null)).toBeNull();
    expect(sanitizeHandoverMessage({ content: '   ' })).toBeNull();

    const clean = sanitizeHandoverMessage({
      id: 'HND-1',
      content: ' 交接測試 ',
      author: '小明',
      authorRole: 'qc',
      createdAt: '2026-12-11T10:00:00.000Z',
      pinned: true,
    });
    expect(clean).toEqual({
      id: 'HND-1',
      content: '交接測試',
      author: '小明',
      authorRole: 'qc',
      createdAt: '2026-12-11T10:00:00.000Z',
      pinned: true,
      resolved: false,
    });
  });

  it('sorts pinned messages first, then newest createdAt first', () => {
    const sorted = sortHandoverMessages([
      {
        id: '1',
        content: 'old',
        author: 'A',
        authorRole: 'qc',
        createdAt: '2026-12-10T08:00:00.000Z',
        pinned: false,
      },
      {
        id: '2',
        content: 'newest',
        author: 'B',
        authorRole: 'qc',
        createdAt: '2026-12-11T09:00:00.000Z',
        pinned: false,
      },
      {
        id: '3',
        content: 'pinned old',
        author: 'Admin',
        authorRole: 'admin',
        createdAt: '2026-12-09T09:00:00.000Z',
        pinned: true,
      },
    ]);

    expect(sorted.map((m) => m.id)).toEqual(['3', '2', '1']);
  });
});
