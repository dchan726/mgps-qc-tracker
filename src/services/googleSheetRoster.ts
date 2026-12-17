import { getCurrentAuthIdToken } from './firebase';

export type GoogleSheetErrorCode =
  | 'not_configured'
  | 'invalid_config'
  | 'unauthorized'
  | 'forbidden'
  | 'bad_request'
  | 'upstream_error'
  | 'network_error';

export class GoogleSheetRosterError extends Error {
  readonly code: GoogleSheetErrorCode;

  constructor(message: string, code: GoogleSheetErrorCode) {
    super(message);
    this.name = 'GoogleSheetRosterError';
    this.code = code;
  }
}

export interface GoogleSheetTabsResponse {
  spreadsheetTitle: string;
  sheets: string[];
}

export interface GoogleSheetReadResponse {
  spreadsheetTitle: string;
  sheet: string;
  range: string;
  rows: string[][];
  fetchedAt: string;
}

const buildAuthHeaders = async (): Promise<Record<string, string>> => {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  const idToken = await getCurrentAuthIdToken();
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  return headers;
};

const requestRosterApi = async <T>(params: URLSearchParams): Promise<T> => {
  let response: Response;
  try {
    const headers = await buildAuthHeaders();
    response = await fetch(`/api/google-sheet-roster?${params.toString()}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
  } catch {
    throw new GoogleSheetRosterError('無法連線至伺服器', 'network_error');
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new GoogleSheetRosterError('伺服器未回應有效資料', 'upstream_error');
  }

  if (!response.ok || data?.ok === false) {
    const rawCode = String(data?.code || '');
    const code: GoogleSheetErrorCode =
      rawCode === 'not_configured' ||
      rawCode === 'invalid_config' ||
      rawCode === 'unauthorized' ||
      rawCode === 'forbidden' ||
      rawCode === 'bad_request' ||
      rawCode === 'upstream_error'
        ? rawCode
        : response.status === 503
          ? 'not_configured'
          : response.status === 401
            ? 'unauthorized'
            : response.status === 403
              ? 'forbidden'
              : 'upstream_error';
    const message = String(data?.error || `讀取失敗 (${response.status})`);
    throw new GoogleSheetRosterError(message, code);
  }

  return data as unknown as T;
};

export const fetchGoogleSheetTabs = async (): Promise<GoogleSheetTabsResponse> => {
  const params = new URLSearchParams({ action: 'sheets' });
  const data = await requestRosterApi<{
    spreadsheetTitle?: string;
    sheets?: string[];
  }>(params);

  return {
    spreadsheetTitle: String(data.spreadsheetTitle || ''),
    sheets: Array.isArray(data.sheets) ? data.sheets.map((s) => String(s)).filter(Boolean) : [],
  };
};

export const fetchGoogleSheetRoster = async (
  sheet: string,
  range = '',
): Promise<GoogleSheetReadResponse> => {
  const params = new URLSearchParams({ action: 'read', sheet: sheet.trim() });
  if (range.trim()) {
    params.set('range', range.trim());
  }

  const data = await requestRosterApi<{
    spreadsheetTitle?: string;
    sheet?: string;
    range?: string;
    rows?: string[][];
    fetchedAt?: string;
  }>(params);

  return {
    spreadsheetTitle: String(data.spreadsheetTitle || ''),
    sheet: String(data.sheet || sheet),
    range: String(data.range || range),
    rows: Array.isArray(data.rows)
      ? data.rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : []))
      : [],
    fetchedAt: String(data.fetchedAt || new Date().toISOString()),
  };
};
