import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handleGoogleSheetRosterRequest,
  isValidAppsScriptUrl,
  isValidSheetRange,
} from '../../api/google-sheet-roster';

const VALID_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxTestDeploymentId/exec';

describe('google-sheet-roster API proxy', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates Apps Script URLs and A1 sheet ranges strictly', () => {
    expect(isValidAppsScriptUrl(VALID_SCRIPT_URL)).toBe(true);
    expect(isValidAppsScriptUrl('https://evil.example.com/macros/s/abc/exec')).toBe(false);
    expect(isValidAppsScriptUrl('http://script.google.com/macros/s/abc/exec')).toBe(false);
    expect(isValidAppsScriptUrl('not-a-url')).toBe(false);

    expect(isValidSheetRange('')).toBe(true);
    expect(isValidSheetRange('A1:AF30')).toBe(true);
    expect(isValidSheetRange('B4:AG25')).toBe(true);
    expect(isValidSheetRange('A1:AF30;DROP')).toBe(false);
    expect(isValidSheetRange('Sheet2!A1:B2')).toBe(false);
  });

  it('returns 503 with configured:false when GOOGLE_SHEET_ROSTER_URL is missing', async () => {
    const req = new Request('https://app.local/api/google-sheet-roster?action=sheets');
    const resp = await handleGoogleSheetRosterRequest(req, {});
    expect(resp.status).toBe(503);
    expect(resp.headers.get('Cache-Control')).toBe('no-store');
    const body = (await resp.json()) as Record<string, unknown>;
    expect(body.configured).toBe(false);
    expect(body.code).toBe('not_configured');
  });

  it('blocks non-Apps-Script URLs to prevent SSRF', async () => {
    const req = new Request('https://app.local/api/google-sheet-roster?action=sheets');
    const resp = await handleGoogleSheetRosterRequest(req, {
      GOOGLE_SHEET_ROSTER_URL: 'https://internal.local/secret',
    });
    expect(resp.status).toBe(500);
    const body = (await resp.json()) as Record<string, unknown>;
    expect(body.code).toBe('invalid_config');
  });

  it('rejects unauthenticated or non-Admin requests when Firebase Auth is configured', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          users: [
            {
              email: 'qc@mgps.local',
              providerUserInfo: [{ providerId: 'password' }],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const env = {
      GOOGLE_SHEET_ROSTER_URL: VALID_SCRIPT_URL,
      GOOGLE_SHEET_ROSTER_TOKEN: 'secret-token',
      VITE_FIREBASE_API_KEY: 'test-key',
      VITE_ADMIN_EMAIL: 'admin@mgps.local',
    };

    const noTokenResp = await handleGoogleSheetRosterRequest(
      new Request('https://app.local/api/google-sheet-roster?action=sheets'),
      env,
    );
    expect(noTokenResp.status).toBe(401);

    const qcTokenResp = await handleGoogleSheetRosterRequest(
      new Request('https://app.local/api/google-sheet-roster?action=sheets', {
        headers: { Authorization: 'Bearer qc-id-token' },
      }),
      env,
    );
    expect(qcTokenResp.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('proxies sheets list and read actions for verified Admin with no-store header', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('identitytoolkit.googleapis.com')) {
        return new Response(
          JSON.stringify({
            users: [
              {
                email: 'admin@mgps.local',
                providerUserInfo: [{ providerId: 'password' }],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('action=sheets')) {
        expect(url).toContain('token=secret-token');
        return new Response(
          JSON.stringify({
            ok: true,
            spreadsheetTitle: 'QC Master Roster',
            sheets: ['2026-11', '2026-12'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      expect(url).toContain('action=read');
      expect(url).toContain('sheet=2026-12');
      expect(url).toContain('range=A1%3AAF20');
      return new Response(
        JSON.stringify({
          ok: true,
          spreadsheetTitle: 'QC Master Roster',
          sheet: '2026-12',
          range: 'A1:AF20',
          rows: [
            ['姓名', '1/12', '2/12'],
            ['小明', 'D', 'AL'],
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const env = {
      GOOGLE_SHEET_ROSTER_URL: VALID_SCRIPT_URL,
      GOOGLE_SHEET_ROSTER_TOKEN: 'secret-token',
      VITE_FIREBASE_API_KEY: 'test-key',
      VITE_ADMIN_EMAIL: 'admin@mgps.local',
    };

    const sheetsResp = await handleGoogleSheetRosterRequest(
      new Request('https://app.local/api/google-sheet-roster?action=sheets', {
        headers: { Authorization: 'Bearer admin-token' },
      }),
      env,
    );
    expect(sheetsResp.status).toBe(200);
    expect(sheetsResp.headers.get('Cache-Control')).toBe('no-store');
    expect(await sheetsResp.json()).toEqual({
      ok: true,
      configured: true,
      spreadsheetTitle: 'QC Master Roster',
      sheets: ['2026-11', '2026-12'],
    });

    const badRangeResp = await handleGoogleSheetRosterRequest(
      new Request(
        'https://app.local/api/google-sheet-roster?action=read&sheet=2026-12&range=INVALID!',
        { headers: { Authorization: 'Bearer admin-token' } },
      ),
      env,
    );
    expect(badRangeResp.status).toBe(400);

    const readResp = await handleGoogleSheetRosterRequest(
      new Request(
        'https://app.local/api/google-sheet-roster?action=read&sheet=2026-12&range=A1:AF20',
        { headers: { Authorization: 'Bearer admin-token' } },
      ),
      env,
    );
    expect(readResp.status).toBe(200);
    const readBody = (await readResp.json()) as Record<string, unknown>;
    expect(readBody.sheet).toBe('2026-12');
    expect(readBody.rows).toEqual([
      ['姓名', '1/12', '2/12'],
      ['小明', 'D', 'AL'],
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});
