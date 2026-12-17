/**
 * MGPS QC Tracker — Google Sheet 私人更表唯讀 API (Google Apps Script)
 *
 * 設定步驟：
 * 1. 開啟存放 QC 更表的 Google Sheet，點選「擴充功能 > Apps Script」。
 * 2. 將本檔全部程式碼貼入 Code.gs 並儲存。
 * 3. 在左側「專案設定 > 指令碼屬性」新增：
 *      屬性：ROSTER_API_TOKEN
 *      值：  自訂一組高強度隨機字串（例如 32 字元英數符號）
 *    （或直接填入下方 FALLBACK_TOKEN，擇一即可；建議使用指令碼屬性）
 * 4. 點選右上角「部署 > 新增部署作業」：
 *      - 類型：網頁應用程式
 *      - 執行身分：我
 *      - 誰可以存取：所有人（由 ROSTER_API_TOKEN 密鑰保護，且僅透過 Vercel 後端呼叫）
 * 5. 複製部署產生的 Web App URL（https://script.google.com/macros/s/.../exec），
 *    於 Vercel 專案環境變數設定：
 *      GOOGLE_SHEET_ROSTER_URL   = <Web App URL>
 *      GOOGLE_SHEET_ROSTER_TOKEN = <與 ROSTER_API_TOKEN 相同的密鑰>
 */

var FALLBACK_TOKEN = '';

function getExpectedToken_() {
  var props = PropertiesService.getScriptProperties();
  var propToken = props.getProperty('ROSTER_API_TOKEN');
  return String(propToken || FALLBACK_TOKEN || '').trim();
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var expectedToken = getExpectedToken_();

    if (!expectedToken) {
      return jsonResponse_({
        ok: false,
        error: 'ROSTER_API_TOKEN is not configured in Apps Script',
      });
    }

    var incomingToken = String(params.token || '').trim();
    if (!incomingToken || incomingToken !== expectedToken) {
      return jsonResponse_({ ok: false, error: 'Unauthorized' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = String(params.action || 'sheets').trim().toLowerCase();

    if (action === 'sheets') {
      var sheets = ss
        .getSheets()
        .filter(function (sheet) {
          return !sheet.isSheetHidden();
        })
        .map(function (sheet) {
          return sheet.getName();
        });

      return jsonResponse_({
        ok: true,
        spreadsheetTitle: ss.getName(),
        sheets: sheets,
      });
    }

    if (action === 'read') {
      var sheetName = String(params.sheet || '').trim();
      if (!sheetName) {
        return jsonResponse_({ ok: false, error: 'Missing sheet parameter' });
      }

      var targetSheet = ss.getSheetByName(sheetName);
      if (!targetSheet) {
        return jsonResponse_({ ok: false, error: 'Sheet not found: ' + sheetName });
      }

      var rangeA1 = String(params.range || '').trim();
      var rangeObj = rangeA1 ? targetSheet.getRange(rangeA1) : targetSheet.getDataRange();
      var rows = rangeObj.getDisplayValues();

      return jsonResponse_({
        ok: true,
        spreadsheetTitle: ss.getName(),
        sheet: targetSheet.getName(),
        range: rangeA1 || rangeObj.getA1Notation(),
        rows: rows,
      });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action: ' + action });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? String(err.message) : 'Unexpected Apps Script error',
    });
  }
}
