declare const process: { env?: Record<string, string | undefined> } | undefined;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};

const A1_RANGE_REGEX = /^[A-Za-z]{1,3}\d{1,5}(?::[A-Za-z]{1,3}\d{1,5})?$/;

export const isValidAppsScriptUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/')
    );
  } catch {
    return false;
  }
};

export const isValidSheetRange = (rawRange: string): boolean => {
  const trimmed = rawRange.trim();
  if (!trimmed) return true;
  return A1_RANGE_REGEX.test(trimmed);
};

interface VerifyAdminResult {
  ok: boolean;
  status: number;
  error?: string;
}

const verifyFirebaseAdminToken = async (
  request: Request,
  firebaseApiKey: string,
  adminEmail: string,
): Promise<VerifyAdminResult> => {
  const authHeader = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const idToken = match ? match[1].trim() : '';

  if (!idToken) {
    return { ok: false, status: 401, error: '需要 Admin 登入憑證' };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!resp.ok) {
      return { ok: false, status: 401, error: '登入憑證無效或已過期' };
    }

    const body = (await resp.json()) as {
      users?: Array<{
        email?: string;
        providerUserInfo?: Array<{ providerId?: string }>;
      }>;
    };

    const user = body.users?.[0];
    const email = String(user?.email || '')
      .trim()
      .toLowerCase();
    const hasPasswordProvider =
      !Array.isArray(user?.providerUserInfo) ||
      user.providerUserInfo.some((p) => p?.providerId === 'password');

    if (!email || email !== adminEmail.trim().toLowerCase() || !hasPasswordProvider) {
      return { ok: false, status: 403, error: '僅限 Admin 讀取 Google Sheet 更表' };
    }

    return { ok: true, status: 200 };
  } catch {
    return { ok: false, status: 502, error: '無法驗證 Admin 身分憑證' };
  }
};

const getRuntimeEnv = (): Record<string, string | undefined> =>
  typeof process !== 'undefined' && process?.env ? process.env : {};

export async function handleGoogleSheetRosterRequest(
  request: Request,
  envOverride?: Record<string, string | undefined>,
): Promise<Response> {
  const env = envOverride ?? getRuntimeEnv();
  const appsScriptUrl = String(env.GOOGLE_SHEET_ROSTER_URL || '').trim();
  const rosterToken = String(env.GOOGLE_SHEET_ROSTER_TOKEN || '').trim();
  const firebaseApiKey = String(env.FIREBASE_API_KEY || env.VITE_FIREBASE_API_KEY || '').trim();
  const adminEmail = String(env.ADMIN_EMAIL || env.VITE_ADMIN_EMAIL || 'admin@mgps.local').trim();

  if (!appsScriptUrl) {
    return Response.json(
      {
        ok: false,
        configured: false,
        code: 'not_configured',
        error: '尚未設定 GOOGLE_SHEET_ROSTER_URL',
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  if (!isValidAppsScriptUrl(appsScriptUrl)) {
    return Response.json(
      {
        ok: false,
        configured: false,
        code: 'invalid_config',
        error: 'GOOGLE_SHEET_ROSTER_URL 格式無效（須為 Google Apps Script 網址）',
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  if (firebaseApiKey) {
    const authCheck = await verifyFirebaseAdminToken(request, firebaseApiKey, adminEmail);
    if (!authCheck.ok) {
      return Response.json(
        {
          ok: false,
          code: authCheck.status === 403 ? 'forbidden' : 'unauthorized',
          error: authCheck.error || '未授權',
        },
        { status: authCheck.status, headers: NO_STORE_HEADERS },
      );
    }
  }

  const reqUrl = new URL(request.url);
  const action = String(reqUrl.searchParams.get('action') || 'sheets')
    .trim()
    .toLowerCase();

  if (action !== 'sheets' && action !== 'read') {
    return Response.json(
      { ok: false, code: 'bad_request', error: '不支援的 action 參數' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const sheet = String(reqUrl.searchParams.get('sheet') || '').trim();
  const range = String(reqUrl.searchParams.get('range') || '').trim();

  if (action === 'read') {
    if (!sheet || sheet.length > 150) {
      return Response.json(
        { ok: false, code: 'bad_request', error: '請指定有效的工作表分頁名稱' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    if (!isValidSheetRange(range)) {
      return Response.json(
        { ok: false, code: 'bad_request', error: '範圍格式無效（例：A1:AF30）' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
  }

  const upstreamUrl = new URL(appsScriptUrl);
  upstreamUrl.searchParams.set('action', action);
  if (rosterToken) {
    upstreamUrl.searchParams.set('token', rosterToken);
  }
  if (action === 'read') {
    upstreamUrl.searchParams.set('sheet', sheet);
    if (range) {
      upstreamUrl.searchParams.set('range', range);
    }
  }

  try {
    const upstream = await fetch(upstreamUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MGPS-QC-Tracker/1.0',
      },
    });

    const rawText = await upstream.text();
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return Response.json(
        {
          ok: false,
          code: 'upstream_error',
          error: 'Apps Script 回傳非 JSON（請確認部署權限已設為「所有人」）',
        },
        { status: 502, headers: NO_STORE_HEADERS },
      );
    }

    if (!upstream.ok || payload.ok === false) {
      const upstreamErr = String(payload.error || `Apps Script HTTP ${upstream.status}`);
      const friendlyErr =
        upstreamErr.toLowerCase() === 'unauthorized'
          ? 'Apps Script 密鑰驗證失敗，請檢查 GOOGLE_SHEET_ROSTER_TOKEN'
          : upstreamErr;
      return Response.json(
        { ok: false, code: 'upstream_error', error: friendlyErr },
        { status: 502, headers: NO_STORE_HEADERS },
      );
    }

    if (action === 'sheets') {
      const sheets = Array.isArray(payload.sheets)
        ? payload.sheets.map((s) => String(s)).filter(Boolean)
        : [];
      return Response.json(
        {
          ok: true,
          configured: true,
          spreadsheetTitle: String(payload.spreadsheetTitle || ''),
          sheets,
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    const rows = Array.isArray(payload.rows)
      ? payload.rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : []))
      : [];

    return Response.json(
      {
        ok: true,
        configured: true,
        spreadsheetTitle: String(payload.spreadsheetTitle || ''),
        sheet: String(payload.sheet || sheet),
        range: String(payload.range || range),
        rows,
        fetchedAt: new Date().toISOString(),
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : '無法連線至 Google Apps Script';
    return Response.json(
      { ok: false, code: 'upstream_error', error: message },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleGoogleSheetRosterRequest(request);
}
