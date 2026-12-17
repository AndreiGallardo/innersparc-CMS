// ═══════════════════════════════════════════════════════════════
//  FinancialStatementsGS.gs
//  Server-side functions for the "Financial Statements" sidebar module
//  (General Accounting, Tax Accounting, Payroll Accounting, Legal
//  Documents, Proposals & Invoices).
//
//  Mirrors the pattern used for Milestone / CommissionReleaseTemplate /
//  SalesDashboard: this feature's server logic lives in its own .gs file,
//  registered on the client's `API` object in index.html.
//
//  Unlike those components, Financial Statements has no dedicated markup
//  file of its own — its five pages reuse index.html's existing card/
//  table components (see page-fs-general / page-fs-tax / page-fs-payroll /
//  page-fs-legal / page-fs-proposals), so this file only needs to expose
//  read access to Google Drive.
// ═══════════════════════════════════════════════════════════════

// ── Centralized configuration ──
// Single source of truth for the Drive folder this module reads from and
// the five sidebar categories, so the folder ID and category labels are
// never repeated/hardcoded elsewhere in the project (per the project's
// existing convention — see COMMISSION_RELEASE_DRIVE_FOLDER_ID in Code.gs
// for the same pattern).
const FINANCIAL_STATEMENTS = {
  rootFolderId: '1lciV3GPyJyeprmU5tihoExIPQX7qPgWz',

  // Each category is matched against a SUBFOLDER of rootFolderId by name
  // (case-insensitive, partial match against `matchNames`). This is a
  // best-effort mapping layer: if the Drive folder's actual structure
  // doesn't already have a subfolder for a category, that category simply
  // shows an empty state (with a link to the root folder) rather than the
  // code guessing and silently pulling in the wrong files. See the
  // deployment notes at the bottom of this file for how to point a
  // category at a specific subfolder explicitly, once the real folder
  // structure has been confirmed.
  categories: {
    general: {
      label: 'General Accounting',
      matchNames: ['general accounting', 'general', 'accounting'],
      folderId: null // set explicitly to skip name-matching, e.g. '1AbC...'
    },
    tax: {
      label: 'Tax Accounting',
      matchNames: ['tax accounting', 'tax'],
      folderId: null
    },
    payroll: {
      label: 'Payroll Accounting',
      matchNames: ['payroll accounting', 'payroll'],
      folderId: null
    },
    legal: {
      label: 'Legal Documents',
      matchNames: ['legal documents', 'legal'],
      folderId: null
    },
    proposals: {
      label: 'Proposals & Invoices',
      matchNames: ['proposals & invoices', 'proposals and invoices', 'proposals', 'invoices', 'quotations'],
      folderId: null
    }
  }
};

const FS_NET_INCOME_EXPENSES_SOURCES = {
  commissionSummaryId: '151UDikULrqlIN6ylqJX7fLAoMktpCtenPUh_-VgKfDk',
  disbursementsId: '1HX0gLXR6XVne1GsvqguJjDG_1S9ywkWHDrxpjZi76j4',
  payrollFileId: '1vQVaaCpCfD9pWxdrguLqaxOoj5ft4sE3'
};

const FS_MONTHS = [
  { key: 'JANUARY', short: 'JAN', label: 'January' },
  { key: 'FEBRUARY', short: 'FEB', label: 'February' },
  { key: 'MARCH', short: 'MAR', label: 'March' },
  { key: 'APRIL', short: 'APR', label: 'April' },
  { key: 'MAY', short: 'MAY', label: 'May' },
  { key: 'JUNE', short: 'JUN', label: 'June' },
  { key: 'JULY', short: 'JUL', label: 'July' },
  { key: 'AUGUST', short: 'AUG', label: 'August' },
  { key: 'SEPTEMBER', short: 'SEP', label: 'September' },
  { key: 'OCTOBER', short: 'OCT', label: 'October' },
  { key: 'NOVEMBER', short: 'NOV', label: 'November' },
  { key: 'DECEMBER', short: 'DEC', label: 'December' }
];

// ── Resolve a category's Drive folder ──
// If `folderId` is set in the config above, use it directly (fastest,
// unambiguous — set this once the real subfolder IDs are known). Otherwise
// search the immediate subfolders of rootFolderId for a name containing
// one of `matchNames`. Returns null if nothing matches, so callers can
// fall back to an empty-state instead of throwing.
function resolveFinancialStatementsFolder_(categoryKey) {
  const cfg = FINANCIAL_STATEMENTS.categories[categoryKey];
  if (!cfg) return null;

  if (cfg.folderId) {
    return DriveApp.getFolderById(cfg.folderId);
  }

  const root = DriveApp.getFolderById(FINANCIAL_STATEMENTS.rootFolderId);

  // List every subfolder once, then try matchNames from MOST specific to
  // LEAST specific ('general accounting' before the bare word 'general' or
  // 'accounting'). Checking folder-by-folder against "any matchName" (the
  // old approach) meant a generic word like 'accounting' could grab
  // another category's folder (e.g. "3. Payroll Accounting") before the
  // real "General Accounting" folder was ever reached, since Drive doesn't
  // guarantee subfolder order. Trying specific names first across ALL
  // folders avoids that false match.
  const subfolderList = [];
  const iterator = root.getFolders();
  while (iterator.hasNext()) subfolderList.push(iterator.next());

  for (let i = 0; i < cfg.matchNames.length; i++) {
    const needle = cfg.matchNames[i].toLowerCase();
    const found = subfolderList.find(function(folder) {
      return folder.getName().toLowerCase().indexOf(needle) !== -1;
    });
    if (found) return found;
  }

  return null; // no matching subfolder found — caller shows empty state
}

// ── Is this file a spreadsheet? ──
// Used to filter a category's listing down to "sheets only" (Google
// Sheets, Excel .xlsx/.xls, and .csv) so a page can show a spreadsheet-
// focused table with an inline viewer instead of every file type in the
// folder. See the `onlySpreadsheets` param on getFinancialStatementsDocs
// and getFinancialStatementSheetData() below.
function isSpreadsheetMime_(mimeType) {
  return mimeType === 'application/vnd.google-apps.spreadsheet' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mimeType === 'application/vnd.ms-excel' ||
    mimeType === 'text/csv';
}

// ── Human-readable file type from MIME type ──
function friendlyFileType_(mimeType) {
  const map = {
    'application/pdf': 'PDF',
    'application/vnd.google-apps.document': 'Google Doc',
    'application/vnd.google-apps.spreadsheet': 'Google Sheet',
    'application/vnd.google-apps.presentation': 'Google Slides',
    'application/vnd.google-apps.folder': 'Folder',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PowerPoint',
    'application/msword': 'Word',
    'application/vnd.ms-excel': 'Excel',
    'image/jpeg': 'Image',
    'image/png': 'Image',
    'text/plain': 'Text'
  };
  return map[mimeType] || (mimeType || 'File');
}

// ── Main entry point: list documents for one Financial Statements category ──
// ── Recursively collect files under a folder, tracking a relative path ──
// The real Drive structure nests files inside dated subfolders (e.g.
// "2. Tax Accounting" → "2025 Tax Filed Returns" → the actual spreadsheets),
// not directly inside the category folder. A plain folder.getFiles() call
// would miss everything, so this walks subfolders too and records which
// subfolder each file came from (`folder`, e.g. "2025 Tax Filed Returns")
// so the UI can show it. Depth-capped as a safety net against unexpectedly
// deep or cyclical folder structures.
const FS_MAX_FOLDER_DEPTH = 6;

function collectFilesRecursive_(folder, cfg, onlySpreadsheets, relativePath, results, depth, timeZone) {
  depth = depth || 0;
  if (depth > FS_MAX_FOLDER_DEPTH) return;

  const iterator = folder.getFiles();
  while (iterator.hasNext()) {
    const file = iterator.next();
    const mimeType = file.getMimeType();
    const isSheet = isSpreadsheetMime_(mimeType);

    if (onlySpreadsheets && !isSheet) continue;

    const lastUpdated = file.getLastUpdated();
    results.push({
      id: file.getId(),
      name: file.getName(),
      type: friendlyFileType_(mimeType),
      mimeType: mimeType,
      isSpreadsheet: isSheet,
      modifiedAt: lastUpdated.getTime(),
      modified: Utilities.formatDate(lastUpdated, timeZone, 'MMM d, yyyy'),
      owner: (function() {
        try {
          const owner = file.getOwner();
          return owner ? owner.getName() : '';
        } catch (e) {
          return ''; // getOwner() can throw for files the script doesn't own
        }
      })(),
      category: cfg.label,
      folder: relativePath, // '' when the file sits directly in the category's root folder
      url: file.getUrl(),
      downloadUrl: mimeType.indexOf('application/vnd.google-apps') === 0
        ? null
        : 'https://drive.google.com/uc?export=download&id=' + file.getId()
    });
  }

  const subfolders = folder.getFolders();
  while (subfolders.hasNext()) {
    const sub = subfolders.next();
    const subPath = relativePath ? relativePath + ' / ' + sub.getName() : sub.getName();
    collectFilesRecursive_(sub, cfg, onlySpreadsheets, subPath, results, depth + 1, timeZone);
  }
}

// Registered on the client as API.getFinancialStatementsDocs(category, onlySpreadsheets).
// `category` is one of: general, tax, payroll, legal, proposals.
// `onlySpreadsheets` (optional, default false) filters the listing down to
// spreadsheet files only (Google Sheets, Excel, CSV) — used by the Tax
// Accounting page so it can show a spreadsheet-only table with an inline
// "View" action (see getFinancialStatementSheetData below) instead of
// linking out to Drive for every file type.
//
// Returns { success, files: [...], folderUrl } on success, or
// { success:false, error } on failure — same shape convention as the
// other API-facing functions in Code.gs, so the client's existing
// try/catch + toast pattern works unchanged.
//
// Access control note: this app runs the web deployment as "Execute as:
// Me" (see checkSystemPermissions() in Code.gs), so every viewer of the
// web app sees whatever the deploying account can see in
// FINANCIAL_STATEMENTS.rootFolderId — the same trust model already used
// for COMMISSION_RELEASE_DRIVE_FOLDER_ID. There is no per-user filtering
// here; if particular categories need to be restricted to specific users,
// that needs to be layered on top (e.g. checking Session.getActiveUser()
// against an allow-list) before this is treated as access-controlled.
function getFinancialStatementsDocs(category, onlySpreadsheets) {
  try {
    const cfg = FINANCIAL_STATEMENTS.categories[category];
    if (!cfg) {
      return { success: false, error: 'Unknown Financial Statements category: ' + category };
    }

    const folder = resolveFinancialStatementsFolder_(category);
    if (!folder) {
      const root = DriveApp.getFolderById(FINANCIAL_STATEMENTS.rootFolderId);
      return {
        success: true,
        files: [],
        folderUrl: root.getUrl(),
        error: 'No "' + cfg.label + '" subfolder was found under the Financial ' +
          'Statements Drive folder yet. Add one (or set its folderId in ' +
          'FINANCIAL_STATEMENTS.categories.' + category + ' in FinancialStatementsGS.gs).'
      };
    }

    const files = [];
    const timeZone = Session.getScriptTimeZone();
    collectFilesRecursive_(folder, cfg, !!onlySpreadsheets, '', files, 0, timeZone);

    // Most recently modified first — most relevant to someone checking in.
    files.sort((a, b) => b.modifiedAt - a.modifiedAt);

    return { success: true, files: files, folderUrl: folder.getUrl() };
  } catch (error) {
    console.error('getFinancialStatementsDocs failed for "' + category + '": ' + error);
    return { success: false, error: error.message || error.toString() };
  }
}

// ── Read a spreadsheet's data for the inline viewer ──
// Registered on the client as API.getFinancialStatementSheetData(fileId).
// Used by the Financial Statements pages' "View" action so the user can
// see the spreadsheet's contents right inside the app instead of clicking
// through to Drive. Returns every tab in the workbook so the client can
// render a tab switcher for multi-sheet files.
//
// - Native Google Sheets are read directly with SpreadsheetApp.
// - Excel (.xlsx) files are parsed natively from their underlying zip/XML
//   format (see parseXlsxBlob_ below) — .xlsx is just a zip of XML parts,
//   so this needs nothing beyond Apps Script's built-in Utilities.unzip
//   and XmlService. No Advanced Drive Service, no extra OAuth scopes, no
//   temporary converted copy to clean up.
// - Legacy binary .xls files aren't zip/XML (pre-2007 format) and can't be
//   parsed this way; that's reported with a clear message rather than a
//   cryptic unzip error.
// - CSV files are parsed directly from their text content.
//
// Data is capped at MAX_ROWS x MAX_COLS per sheet to keep the response fast
// and the UI usable; `truncated` tells the client a cap was hit.
const FS_SHEET_PREVIEW_MAX_ROWS = 1000;
const FS_SHEET_PREVIEW_MAX_COLS = 60;

function getFinancialStatementSheetData(fileId) {
  if (!fileId) {
    return { success: false, error: 'No file specified.' };
  }

  let fileName = '';
  let fileUrl = '';

  try {
    const driveFile = DriveApp.getFileById(fileId);
    const mimeType = driveFile.getMimeType();
    fileName = driveFile.getName();
    fileUrl = driveFile.getUrl();

    if (!isSpreadsheetMime_(mimeType)) {
      return { success: false, error: '"' + fileName + '" is not a spreadsheet.', fileUrl: fileUrl };
    }

    // ── CSV: parse the raw text directly ──
    if (mimeType === 'text/csv') {
      const csvText = driveFile.getBlob().getDataAsString();
      const parsed = Utilities.parseCsv(csvText);
      const capped = capSheetGrid_(parsed);
      return {
        success: true,
        fileName: fileName,
        fileUrl: fileUrl,
        sheets: [{ name: fileName, data: capped.data, truncated: capped.truncated }]
      };
    }

    // ── Google Sheets: read directly ──
    if (mimeType === 'application/vnd.google-apps.spreadsheet') {
      const ss = getSpreadsheetById_(fileId);
      const sheets = ss.getSheets().map(function(sheet) {
        const lastRow = sheet.getLastRow();
        const lastColumn = sheet.getLastColumn();
        const rowCount = Math.min(lastRow, FS_SHEET_PREVIEW_MAX_ROWS);
        const columnCount = Math.min(lastColumn, FS_SHEET_PREVIEW_MAX_COLS);
        return {
          name: sheet.getName(),
          data: rowCount && columnCount
            ? sheet.getRange(1, 1, rowCount, columnCount).getDisplayValues()
            : [],
          truncated: lastRow > FS_SHEET_PREVIEW_MAX_ROWS ||
            lastColumn > FS_SHEET_PREVIEW_MAX_COLS
        };
      });
      return { success: true, fileName: fileName, fileUrl: fileUrl, sheets: sheets };
    }

    // ── Excel (.xlsx): parse the zip/XML natively (see parseXlsxBlob_) ──
    if (fileName.toLowerCase().endsWith('.xls') && !fileName.toLowerCase().endsWith('.xlsx')) {
      return {
        success: false,
        error: '"' + fileName + '" is an old-format .xls file, which can\'t be previewed here. ' +
          'Re-save it as .xlsx (or a Google Sheet) to enable the in-app preview, or open it in Drive for now.',
        fileUrl: fileUrl
      };
    }

    const parsedSheets = parseXlsxBlob_(driveFile.getBlob());
    const sheets = parsedSheets.map(function(s) {
      // parseXlsxBlob_ already caps rows/cols as it parses (see below), so
      // this is mostly a safety net — but still needed to combine its own
      // `truncated` flag with capSheetGrid_'s, and to keep this function
      // agnostic of exactly how the xlsx parser enforces the cap.
      const capped = capSheetGrid_(s.data);
      return { name: s.name, data: capped.data, truncated: s.truncated || capped.truncated };
    });
    return { success: true, fileName: fileName, fileUrl: fileUrl, sheets: sheets };
  } catch (error) {
    console.error('getFinancialStatementSheetData failed for "' + fileId + '": ' + error);
    return {
      success: false,
      error: 'Could not preview "' + (fileName || fileId) + '": ' + (error.message || error.toString()) +
        '. You can still open it directly in Drive.',
      fileUrl: fileUrl || undefined
    };
  }
}

function getFinancialStatementNetIncomeExpenses() {
  try {
    const monthMap = {};
    FS_MONTHS.forEach(function(month) {
      monthMap[month.key] = {
        key: month.key,
        label: month.label,
        funds: 0,
        disbursements: 0,
        payrollNetPay: 0,
        payrollEmployerContribution: 0,
        expenses: 0,
        netIncome: 0,
        fundSheets: [],
        expenseSheets: [],
        payrollFiles: []
      };
    });

    collectCommissionFundsByMonth_(monthMap);
    collectDisbursementsByMonth_(monthMap);
    collectPayrollExpensesByMonth_(monthMap);

    const rows = FS_MONTHS.map(function(month) {
      const row = monthMap[month.key];
      row.expenses = row.disbursements + row.payrollNetPay + row.payrollEmployerContribution;
      row.netIncome = row.funds - row.expenses;
      return row;
    }).filter(function(row) {
      return row.funds || row.expenses || row.fundSheets.length || row.expenseSheets.length || row.payrollFiles.length;
    });

    const totals = rows.reduce(function(acc, row) {
      acc.funds += row.funds;
      acc.disbursements += row.disbursements;
      acc.payrollNetPay += row.payrollNetPay;
      acc.payrollEmployerContribution += row.payrollEmployerContribution;
      acc.expenses += row.expenses;
      acc.netIncome += row.netIncome;
      return acc;
    }, { funds: 0, disbursements: 0, payrollNetPay: 0, payrollEmployerContribution: 0, expenses: 0, netIncome: 0 });

    return {
      success: true,
      rows: rows,
      totals: totals,
      payrollMonthlyConstant: {
        netPay: rows.length ? rows[0].payrollNetPay : 0,
        employerContribution: rows.length ? rows[0].payrollEmployerContribution : 0
      },
      sources: FS_NET_INCOME_EXPENSES_SOURCES,
      generatedAt: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a')
    };
  } catch (error) {
    console.error('getFinancialStatementNetIncomeExpenses failed: ' + error);
    return { success: false, error: error.message || error.toString() };
  }
}

function debugFinancialStatementNetIncomeExpenses() {
  const report = {
    success: true,
    checks: [],
    result: null
  };

  function addCheck(name, fn) {
    try {
      const value = fn();
      report.checks.push({ name: name, success: true, value: value });
    } catch (error) {
      report.success = false;
      report.checks.push({
        name: name,
        success: false,
        error: error && error.stack ? error.stack : (error.message || error.toString())
      });
    }
  }

  addCheck('commission summary access', function() {
    const ss = getSpreadsheetById_(FS_NET_INCOME_EXPENSES_SOURCES.commissionSummaryId);
    return ss.getName() + ' / ' + ss.getSheets().length + ' sheets';
  });

  addCheck('disbursements access', function() {
    const ss = getSpreadsheetById_(FS_NET_INCOME_EXPENSES_SOURCES.disbursementsId);
    return ss.getName() + ' / ' + ss.getSheets().length + ' sheets';
  });

  addCheck('payroll xlsx access', function() {
    const file = DriveApp.getFileById(FS_NET_INCOME_EXPENSES_SOURCES.payrollFileId);
    const sheets = parseXlsxBlob_(file.getBlob());
    return file.getName() + ' / ' + sheets.length + ' parsed sheets';
  });

  addCheck('full net income calculation', function() {
    const result = getFinancialStatementNetIncomeExpenses();
    report.result = result;
    if (!result || result.success === false) {
      throw new Error((result && result.error) || 'Calculation returned no result.');
    }
    return (result.rows || []).length + ' monthly rows';
  });

  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

function debugFinancialStatementPing() {
  return {
    success: true,
    message: 'Financial statement server functions are reachable.',
    timestamp: new Date().toISOString()
  };
}

function debugFinancialStatementCommissionSource() {
  const ss = getSpreadsheetById_(FS_NET_INCOME_EXPENSES_SOURCES.commissionSummaryId);
  return {
    success: true,
    name: ss.getName(),
    sheetNames: ss.getSheets().map(function(sheet) { return sheet.getName(); })
  };
}

function debugFinancialStatementDisbursementSource() {
  const ss = getSpreadsheetById_(FS_NET_INCOME_EXPENSES_SOURCES.disbursementsId);
  return {
    success: true,
    name: ss.getName(),
    sheetNames: ss.getSheets().map(function(sheet) { return sheet.getName(); })
  };
}

function debugFinancialStatementPayrollSource() {
  const file = DriveApp.getFileById(FS_NET_INCOME_EXPENSES_SOURCES.payrollFileId);
  const sheets = parseXlsxBlob_(file.getBlob());
  return {
    success: true,
    name: file.getName(),
    mimeType: file.getMimeType(),
    parsedSheetNames: sheets.map(function(sheet) { return sheet.name; })
  };
}

function collectCommissionFundsByMonth_(monthMap) {
  const ss = getSpreadsheetById_(FS_NET_INCOME_EXPENSES_SOURCES.commissionSummaryId);
  ss.getSheets().forEach(function(sheet) {
    const month = monthFromSheetName_(sheet.getName());
    if (!month || !monthMap[month.key]) return;

    const values = sheet.getDataRange().getValues();
    const headerRowIndex = findRowContaining_(values, 'FUNDS');
    if (headerRowIndex === -1) return;

    const fundsCol = findCellIndex_(values[headerRowIndex], 'FUNDS');
    if (fundsCol === -1) return;

    let fundsTotal = null;
    for (let r = headerRowIndex + 1; r < values.length; r++) {
      // The developer/total label shifts between columns B and C across releases.
      // Match an exact label before FUNDS so later summary totals are not included.
      if (values[r].slice(0, fundsCol).some(function(cell) {
        return normalizeCellText_(cell) === 'TOTAL';
      })) {
        fundsTotal = toNumber_(values[r][fundsCol]);
        break;
      }
    }

    // Keep zero-fund releases visible in the source list as well.
    if (fundsTotal === null) return;
    monthMap[month.key].funds += fundsTotal;
    monthMap[month.key].fundSheets.push({ name: sheet.getName(), amount: fundsTotal });
  });
}

function collectDisbursementsByMonth_(monthMap) {
  const ss = getSpreadsheetById_(FS_NET_INCOME_EXPENSES_SOURCES.disbursementsId);
  ss.getSheets().forEach(function(sheet) {
    const month = monthFromSheetName_(sheet.getName());
    if (!month || !monthMap[month.key]) return;

    const values = sheet.getDataRange().getValues();
    const headerRowIndex = findRowContaining_(values, 'NET AMOUNT');
    if (headerRowIndex === -1) return;

    const netAmountCol = findCellIndex_(values[headerRowIndex], 'NET AMOUNT');
    if (netAmountCol === -1) return;

    let total = 0;
    for (let r = headerRowIndex + 1; r < values.length; r++) {
      const rowText = normalizeCellText_(values[r].join(' '));
      if (rowText.indexOf('TOTAL') !== -1 || rowText.indexOf('SUMMARY OF EXPENSES') !== -1) continue;
      total += toNumber_(values[r][netAmountCol]);
    }

    if (!total) return;
    monthMap[month.key].disbursements += total;
    monthMap[month.key].expenseSheets.push({ name: sheet.getName(), amount: total });
  });
}

function collectPayrollExpensesByMonth_(monthMap) {
  const file = DriveApp.getFileById(FS_NET_INCOME_EXPENSES_SOURCES.payrollFileId);
  const sheets = parseXlsxBlob_(file.getBlob());
  let monthlyNetPayTotal = 0;
  let monthlyEmployerContributionTotal = 0;
  let sourceSheetName = '';

  sheets.forEach(function(sheet) {
    const values = sheet.data || [];
    const headerRowIndex = findRowContainingAll_(values, ['NET PAY', 'TOTAL EMPYER']);
    if (headerRowIndex === -1) return;

    const headerRow = values[headerRowIndex];
    const netPayCol = findCellIndex_(headerRow, 'NET PAY');
    const contributionCol = findCellIndex_(headerRow, 'TOTAL EMPYER');
    if (netPayCol === -1 || contributionCol === -1) return;

    let netPayTotal = 0;
    let employerContributionTotal = 0;
    for (let r = headerRowIndex + 1; r < values.length; r++) {
      const firstCell = normalizeCellText_(values[r][0]);
      if (firstCell.indexOf('<INSERT ABOVE') !== -1) break;
      if (!/^EMP[-\s]/.test(firstCell)) continue;
      netPayTotal += toNumber_(values[r][netPayCol]);
      employerContributionTotal += toNumber_(values[r][contributionCol]);
    }

    if (!netPayTotal && !employerContributionTotal) {
      for (let r = headerRowIndex + 1; r < values.length; r++) {
        const rowText = normalizeCellText_(values[r].join(' '));
        if (rowText.indexOf('<INSERT ABOVE') !== -1) break;
        const candidateNetPay = toNumber_(values[r][netPayCol]);
        const candidateContribution = toNumber_(values[r][contributionCol]);
        if (candidateNetPay >= netPayTotal) netPayTotal = candidateNetPay;
        if (candidateContribution >= employerContributionTotal) employerContributionTotal = candidateContribution;
      }
    }

    if (!netPayTotal && !employerContributionTotal) return;
    monthlyNetPayTotal += netPayTotal;
    monthlyEmployerContributionTotal += employerContributionTotal;
    sourceSheetName = sourceSheetName || sheet.name;
  });

  if (!monthlyNetPayTotal && !monthlyEmployerContributionTotal) return;

  Object.keys(monthMap).forEach(function(monthKey) {
    if (!monthMap[monthKey].funds && !monthMap[monthKey].disbursements) return;
    monthMap[monthKey].payrollNetPay += monthlyNetPayTotal;
    monthMap[monthKey].payrollEmployerContribution += monthlyEmployerContributionTotal;
    monthMap[monthKey].payrollFiles.push({
      name: file.getName(),
      sheet: sourceSheetName || 'Payroll Register',
      netPay: monthlyNetPayTotal,
      employerContribution: monthlyEmployerContributionTotal
    });
  });
}

function monthFromSheetName_(name) {
  const normalized = normalizeCellText_(name);
  for (let i = 0; i < FS_MONTHS.length; i++) {
    const month = FS_MONTHS[i];
    if (normalized.indexOf(month.key) !== -1 || normalized.indexOf(month.short) === 0) return month;
  }
  if (/^0?1\b/.test(normalized)) return FS_MONTHS[0];
  if (/^0?2\b/.test(normalized)) return FS_MONTHS[1];
  if (/^0?3\b/.test(normalized)) return FS_MONTHS[2];
  if (/^0?4\b/.test(normalized)) return FS_MONTHS[3];
  if (/^0?5\b/.test(normalized)) return FS_MONTHS[4];
  if (/^0?6\b/.test(normalized)) return FS_MONTHS[5];
  if (/^0?7\b/.test(normalized)) return FS_MONTHS[6];
  if (/^0?8\b/.test(normalized)) return FS_MONTHS[7];
  if (/^0?9\b/.test(normalized)) return FS_MONTHS[8];
  if (/^10\b/.test(normalized)) return FS_MONTHS[9];
  if (/^11\b/.test(normalized)) return FS_MONTHS[10];
  if (/^12\b/.test(normalized)) return FS_MONTHS[11];
  return null;
}

function findRowContaining_(values, needle) {
  const target = normalizeCellText_(needle);
  for (let r = 0; r < values.length; r++) {
    if (values[r].some(function(cell) { return normalizeCellText_(cell) === target; })) return r;
  }
  return -1;
}

function findRowContainingAll_(values, needles) {
  for (let r = 0; r < values.length; r++) {
    const rowText = normalizeCellText_(values[r].join(' '));
    const hasAll = needles.every(function(needle) {
      return rowText.indexOf(normalizeCellText_(needle)) !== -1;
    });
    if (hasAll) return r;
  }
  return -1;
}

function findCellIndex_(row, needle) {
  const target = normalizeCellText_(needle);
  for (let c = 0; c < row.length; c++) {
    if (normalizeCellText_(row[c]).indexOf(target) !== -1) return c;
  }
  return -1;
}

function normalizeCellText_(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function toNumber_(value) {
  if (typeof value === 'number') return isFinite(value) ? value : 0;
  if (value instanceof Date) return 0;
  const cleaned = String(value === null || value === undefined ? '' : value)
    .replace(/[₱,\s]/g, '')
    .replace(/[()]/g, '-');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

// ── Parse an .xlsx file's data without any Advanced Service ──
// .xlsx is a zip archive of XML parts (OOXML SpreadsheetML). This unzips
// it with Apps Script's built-in Utilities.unzip and reads just enough of
// the XML — workbook.xml (sheet list), the workbook rels (sheet name →
// file mapping), sharedStrings.xml (the shared text table cells reference
// by index), and each worksheets/sheetN.xml (the actual cell data) — to
// rebuild every sheet as a plain 2D array of display strings.
//
// PERFORMANCE NOTE: this used to build a full XmlService DOM (XmlService.
// parse + getChildren/getAttribute) for every part, including a fresh DOM
// per worksheet. XmlService is very slow in Apps Script on anything but
// small documents, and the old version built the ENTIRE row/col grid for
// every sheet before trimming it down to FS_SHEET_PREVIEW_MAX_ROWS/COLS
// afterward — so a large multi-sheet workbook could take minutes even
// though the client only ever sees a 1000x60 preview. A real-world tax
// workbook was clocked at ~4m45s this way, right up against Apps Script's
// 6-minute execution ceiling for consumer accounts.
//
// This version instead scans each worksheet's raw XML with regexes and
// enforces the row/col cap WHILE scanning: it skips parsing any cell past
// column FS_SHEET_PREVIEW_MAX_COLS, and — since OOXML always writes <row>
// elements in increasing row-index order — stops reading a sheet entirely
// the moment it passes row FS_SHEET_PREVIEW_MAX_ROWS, instead of parsing
// (and then discarding) everything after that. No Advanced Service or
// external library needed, same as before.
//
// Known limitation (unchanged from before): this reads raw cell
// values/text, not applied number formatting, so dates and specially-
// formatted numbers may show as their raw serial/numeric value rather
// than a formatted date or currency string. Good enough for a data
// preview; for exact formatting, "Open in Drive" still shows the fully
// rendered version.
function parseXlsxBlob_(blob) {
  const zipBlob = blob.copyBlob().setContentType('application/zip');
  const entries = Utilities.unzip(zipBlob);

  const byName = {};
  entries.forEach(function(entry) { byName[entry.getName()] = entry; });

  // ── Shared strings table (optional — only present if the workbook uses any) ──
  const sharedStrings = byName['xl/sharedStrings.xml']
    ? parseXlsxSharedStrings_(byName['xl/sharedStrings.xml'].getDataAsString())
    : [];

  // ── Sheet name → internal r:id, from workbook.xml ──
  const sheetDefs = parseXlsxSheetDefs_(byName['xl/workbook.xml'].getDataAsString());

  // ── r:id → actual worksheet file path, from the workbook's rels ──
  const relTargets = byName['xl/_rels/workbook.xml.rels']
    ? parseXlsxWorkbookRels_(byName['xl/_rels/workbook.xml.rels'].getDataAsString())
    : {};

  return sheetDefs.map(function(def) {
    const path = relTargets[def.rId] || ('xl/worksheets/' + def.rId + '.xml');
    const sheetEntry = byName[path];
    if (!sheetEntry) return { name: def.name, data: [], truncated: false };

    const parsed = parseXlsxWorksheetXml_(sheetEntry.getDataAsString(), sharedStrings);
    return { name: def.name, data: parsed.data, truncated: parsed.truncated };
  });
}

// ── xl/sharedStrings.xml → array of plain-text strings, indexed by <si> position ──
function parseXlsxSharedStrings_(xml) {
  const strings = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRegex.exec(xml)) !== null) {
    strings.push(xlsxCollectPlainText_(m[1]));
  }
  return strings;
}

// ── xl/workbook.xml → [{ name, rId }] for every sheet tab, in tab order ──
function parseXlsxSheetDefs_(xml) {
  const sheetsBlock = /<sheets\b[^>]*>([\s\S]*?)<\/sheets>/.exec(xml);
  const block = sheetsBlock ? sheetsBlock[1] : '';

  const defs = [];
  const sheetTagRegex = /<sheet\b([^>]*?)\/?>/g;
  let m;
  while ((m = sheetTagRegex.exec(block)) !== null) {
    const name = xlsxAttr_(m[1], 'name');
    const rId = xlsxAttr_(m[1], 'r:id');
    if (name && rId) defs.push({ name: name, rId: rId });
  }
  return defs;
}

// ── xl/_rels/workbook.xml.rels → { rId: 'xl/worksheets/sheetN.xml' } ──
function parseXlsxWorkbookRels_(xml) {
  const relTargets = {};
  const relRegex = /<Relationship\b([^>]*?)\/?>/g;
  let m;
  while ((m = relRegex.exec(xml)) !== null) {
    const id = xlsxAttr_(m[1], 'Id');
    const target = xlsxAttr_(m[1], 'Target');
    if (!id || !target) continue;
    relTargets[id] = target.indexOf('/') === 0 ? target.substring(1) : 'xl/' + target;
  }
  return relTargets;
}

// ── One worksheet's raw XML → { data, truncated } ──
// Mirrors the old JDOM logic (row index attributes create gaps for blank
// rows; missing values become ''), but scans the XML directly and enforces
// FS_SHEET_PREVIEW_MAX_ROWS / FS_SHEET_PREVIEW_MAX_COLS as it goes.
function parseXlsxWorksheetXml_(xml, sharedStrings) {
  const sheetDataMatch = /<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/.exec(xml);
  if (!sheetDataMatch) return { data: [], truncated: false };
  const sheetDataXml = sheetDataMatch[1];

  const rowMap = {}; // rowIndex (1-based) -> { colIndex (1-based): displayString }
  let maxCol = 0;
  let maxRow = 0;
  let autoRowIndex = 0; // fallback if a <row> is missing its r="" attribute
  let rowsTruncated = false;
  let colsTruncated = false;

  const rowRegex = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(sheetDataXml)) !== null) {
    const rowAttrs = rowMatch[1];
    const rowInner = rowMatch[2]; // undefined for a self-closing (empty) <row/>

    const rAttr = xlsxAttr_(rowAttrs, 'r');
    autoRowIndex++;
    const rowIndex = rAttr ? parseInt(rAttr, 10) : autoRowIndex;

    // Rows are always written in increasing order in OOXML, so once we're
    // past the row cap there is nothing further worth reading — stop for
    // the whole sheet instead of parsing (and discarding) the rest of it.
    // This is the main fix for the multi-minute parse times.
    if (rowIndex > FS_SHEET_PREVIEW_MAX_ROWS) {
      rowsTruncated = true;
      break;
    }
    if (rowIndex > maxRow) maxRow = rowIndex;
    if (!rowInner) continue; // formatted-but-empty row, no cells to read

    const cellMap = {};
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowInner)) !== null) {
      const cellAttrs = cellMatch[1];
      const cellInner = cellMatch[2]; // undefined for a self-closing (empty) <c/>
      if (cellInner === undefined) continue;

      const ref = xlsxAttr_(cellAttrs, 'r');
      const colIndex = xlsxColLettersToIndex_(ref.replace(/\d+/g, ''));
      if (!colIndex) continue;

      // Skip parsing this cell's value entirely once past the column cap,
      // rather than computing it just to trim it later.
      if (colIndex > FS_SHEET_PREVIEW_MAX_COLS) {
        colsTruncated = true;
        continue;
      }
      if (colIndex > maxCol) maxCol = colIndex;

      const type = xlsxAttr_(cellAttrs, 't') || 'n';
      cellMap[colIndex] = xlsxCellDisplayValue_(cellInner, type, sharedStrings);
    }
    rowMap[rowIndex] = cellMap;
  }

  const data = [];
  for (let r = 1; r <= maxRow; r++) {
    const cellMap = rowMap[r] || {};
    const rowArr = [];
    for (let c = 1; c <= maxCol; c++) {
      rowArr.push(cellMap[c] !== undefined ? cellMap[c] : '');
    }
    data.push(rowArr);
  }

  return { data: data, truncated: rowsTruncated || colsTruncated };
}

// ── Read one attribute's value out of a raw "attrs" string (e.g. `r="B2" t="s"`) ──
// \b before the name keeps 'r="..."' from matching inside a longer name
// like a hypothetical '...r="..."' substring of another attribute.
function xlsxAttr_(attrString, attrName) {
  const re = new RegExp('\\b' + attrName + '="([^"]*)"');
  const m = re.exec(attrString || '');
  return m ? xlsxXmlDecode_(m[1]) : '';
}

// ── Decode the handful of XML entities that can appear in attribute/text content ──
// &amp; is decoded last so it doesn't re-expand entities produced by the
// other replacements (e.g. an literal "&amp;lt;" in the source staying as
// "&lt;" rather than becoming "<").
function xlsxXmlDecode_(str) {
  return str
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, function(_, hex) { return String.fromCharCode(parseInt(hex, 16)); })
    .replace(/&#(\d+);/g, function(_, dec) { return String.fromCharCode(parseInt(dec, 10)); })
    .replace(/&amp;/g, '&');
}

// ── Column letters ("A", "BC", …) → 1-based column index ──
function xlsxColLettersToIndex_(letters) {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx;
}

// ── Collect all <t>...</t> text content within a fragment of raw XML ──
// Shared-string entries (<si>) can hold a plain <t> or several <r> (rich
// text run) children each with their own <t>; concatenating every <t>
// found anywhere in the fragment handles both without special-casing runs.
// A self-closing <t/> contributes nothing (no capture group to add).
function xlsxCollectPlainText_(fragment) {
  let text = '';
  const tRegex = /<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g;
  let m;
  while ((m = tRegex.exec(fragment)) !== null) {
    if (m[1] !== undefined) text += xlsxXmlDecode_(m[1]);
  }
  return text;
}

// ── Resolve one <c>...</c> cell's inner XML to its display string ──
// `cellInner` is everything between the cell's opening and closing tags
// (e.g. '<f>SUM(A1:B1)</f><v>42</v>'); a formula's <f> is simply ignored
// since we only ever want the cached <v> result, same as the old version.
function xlsxCellDisplayValue_(cellInner, type, sharedStrings) {
  if (type === 'inlineStr') {
    const isMatch = /<is\b[^>]*>([\s\S]*?)<\/is>/.exec(cellInner);
    return isMatch ? xlsxCollectPlainText_(isMatch[1]) : '';
  }

  const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(cellInner);
  if (!vMatch) return '';
  const raw = xlsxXmlDecode_(vMatch[1]);

  if (type === 's') {
    const idx = parseInt(raw, 10);
    return sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
  }
  if (type === 'b') {
    return raw === '1' ? 'TRUE' : 'FALSE';
  }
  // 'str' (formula result string), 'n'/absent (number), 'e' (error) — the
  // raw text is already the right display value in each of these cases.
  return raw;
}

// ── Cap a 2D data grid to a sane preview size ──
// Keeps the response small and the rendered table usable for very large
// spreadsheets, while telling the client whether it trimmed anything.
function capSheetGrid_(data) {
  const rowsTruncated = data.length > FS_SHEET_PREVIEW_MAX_ROWS;
  const limitedRows = rowsTruncated ? data.slice(0, FS_SHEET_PREVIEW_MAX_ROWS) : data;

  let colsTruncated = false;
  const limited = limitedRows.map(function(row) {
    if (row.length > FS_SHEET_PREVIEW_MAX_COLS) {
      colsTruncated = true;
      return row.slice(0, FS_SHEET_PREVIEW_MAX_COLS);
    }
    return row;
  });

  return { data: limited, truncated: rowsTruncated || colsTruncated };
}

// ── Manual verification helper (run from the Apps Script editor) ──
// Same purpose as testDriveAccess() / checkSystemPermissions() in Code.gs:
// confirms the deploying account can actually reach the Financial
// Statements root folder and reports what subfolders it sees, without
// digging through Executions logs. Run this once after wiring up the real
// Drive folder to confirm the category name-matching found everything.
function testFinancialStatementsAccess() {
  const root = DriveApp.getFolderById(FINANCIAL_STATEMENTS.rootFolderId);
  Logger.log('Root folder: ' + root.getName() + ' (' + root.getUrl() + ')');

  Object.keys(FINANCIAL_STATEMENTS.categories).forEach(function(key) {
    const folder = resolveFinancialStatementsFolder_(key);
    Logger.log(
      key + ' -> ' +
      (folder ? folder.getName() + ' (' + folder.getUrl() + ')' : 'NO MATCH FOUND')
    );
  });
}
