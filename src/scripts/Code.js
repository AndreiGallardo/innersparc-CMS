// ============================================================
// Inner SPARC Realty Corporation — Commission Monitoring System v2.0
// Code.gs — Web App Entry Point, Triggers & Health Checks
// ============================================================

// ── Client-Facing API Reference ─────────────────────────────
// Every function below that is called from Main.html goes through the
// `API` object defined in Main.html (which wraps google.script.run).
// This list is the server-side half of that contract — keep it in sync
// whenever a function is added to, removed from, or renamed in the
// client's `API` object.
//
//   Reads:
//     getAgents()
//     getDevelopers()
//     getSales(year)
//     getCommissions(year)
//     getAvailableYears()
//     getDashboardStats(yearFilter)
//     getNames(position, year)
//     getReportData(name, position, year)
//     getLeadingPriceRange(name, position, year)
//     includeSalesDashboard()
//     includeCommissionReleaseTemplate() — defined in CommissionReleaseTemplate.gs
//     includeMilestone() — defined in MilestoneGS.gs
//     getDPReleaseAmounts(saleId) — defined in MilestoneGS.gs
//     getFinancialStatementsDocs(category) — defined in FinancialStatementsGS.gs
//
//   Writes / actions:
//     initializeSaleIds()
//     recordSale(payload)
//     addDeveloper(payload)  — payload includes milestoneRatio, dpTermMonths, dpReleaseFrequency
//     updateDeveloper(payload) — payload includes milestoneRatio, dpTermMonths, dpReleaseFrequency
//     deleteDeveloper(devName)
//     updateCashAdvance(saleId, amount)
//     updateCommissionRelease(saleId, type, amount, isReleased)
//     updateDPInstallment(saleId, index, amount)
//     updateDPReleaseAmounts(saleId, releaseAmounts) — defined in MilestoneGS.gs
//     updateLoanTakeoutAmount(saleId, newLoanAmount) — defined in MilestoneGS.gs
//     updateMilestoneConfig(saleId, ratio, dpTranche, loanTranche) — defined in MilestoneGS.gs
//     submitCommissionRelease(payload) - commission release template
//     getCommissionSlipPdfBase64ForRow(rowNumber, position, recipientName)
//
//   Chatbot:
//     chatWithBot(query, year, history)
//
// ────────────────────────────────────────────────────────────


// ── Entry Point ──
function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'acknowledge') {
    return handleAcknowledgeRequest_(e.parameter);
  }
  if (e && e.parameter && e.parameter.action === 'trackopen') {
    return handleTrackOpenRequest_(e.parameter);
  }
  return HtmlService.createTemplateFromFile("Main").evaluate()
    .setTitle("Inner SPARC Realty — Commission Monitor")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}


// ── HTML Partial Include Helper (for Main.html <?!= include('...') ?>) ──
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// Run this ONCE manually from the editor.
function installPerformanceTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'dailyHealthCheckAndAlert') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyHealthCheckAndAlert').timeBased().everyDays(1).atHour(7).create();
}

// ── ON EDIT TRIGGER - Automatically updates TSP formulas, alias cache, and Company Net Comm ──
function onEdit(e) {
  if (!e || !e.range) return;
  handleTspFormulaEdit_(e);

  const range = e.range;
  const sheet = range.getSheet();
  const sheetName = sheet.getName();

  // Clear the alias cache immediately whenever the Agent Aliases sheet changes,
  // so edits take effect right away instead of waiting up to an hour.
  if (sheetName === 'Agent Aliases') {
    clearAgentAliasCache_();
    return;
  }

  const currentYear = new Date().getFullYear();
  const targetSheetName = currentYear + " Sales";
  
  // Only process edits on the current year's Sales sheet
  if (sheetName !== targetSheetName) return;
  
  const editedColumn = range.getColumn();
  const editedRow = range.getRow();
  
  // Skip header row
  if (editedRow < 2) return;
  
  // Columns that affect Company Net Comm calculation
  const AFFECTED_COLUMNS = [11, 12, 14, 16]; //30 // K(11), L(12), N(14), P(16), AD(30)
  // Developer Comm Rate (K), Company Gross (L), Withholding Tax (N), Agent Comm Rate (P), Cash Advance (AD)
  
  if (AFFECTED_COLUMNS.includes(editedColumn)) {
    // Update Company Net Comm for the edited row
    updateCompanyNetCommForRow(editedRow, sheet);
  }
}


// ── SYSTEM PERMISSIONS CHECK ──
// Verifies the script's current identity (whoever it's "Executing as")
// can actually reach Drive and send email. Since this system runs as
// "Execute as: Me", this should always report the OWNER's access —
// but it's useful to confirm the deployment is live and the folder/
// mail quota are healthy, without digging through Executions logs.
function checkSystemPermissions() {
  const report = {
    timestamp: new Date().toISOString(),
    runningAs: Session.getEffectiveUser().getEmail() || '(hidden by scope)',
    drive: { ok: false },
    email: { ok: false },
    spreadsheet: { ok: false }
  };

  // ── Drive folder check ──
  try {
    const MAIN_FOLDER_ID = COMMISSION_RELEASE_DRIVE_FOLDER_ID;
    const folder = DriveApp.getFolderById(MAIN_FOLDER_ID);
    const trashed = folder.isTrashed();

    report.drive = {
      ok: !trashed,
      folderName: folder.getName(),
      trashed: trashed,
      url: folder.getUrl()
    };

    if (trashed) {
      report.drive.ok = false;
      report.drive.error = 'Folder exists but is in Trash';
    }
  } catch (e) {
    report.drive = { ok: false, error: e.toString() };
  }

  // ── Email sending check ──
  try {
    const remaining = MailApp.getRemainingDailyQuota();
    report.email = {
      ok: remaining > 0,
      remainingQuota: remaining,
      error: remaining <= 0 ? 'Daily email quota exhausted' : null
    };
  } catch (e) {
    report.email = { ok: false, error: e.toString() };
  }

  // ── Spreadsheet check ──
  try {
    const ss = getTargetSpreadsheet();
    report.spreadsheet = {
      ok: true,
      name: ss.getName(),
      url: ss.getUrl()
    };
  } catch (e) {
    report.spreadsheet = { ok: false, error: e.toString() };
  }

  report.allOk = report.drive.ok && report.email.ok && report.spreadsheet.ok;

  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

// Run this manually from the Apps Script editor anytime you want a
// quick health check without digging through Executions.
function testSystemPermissions() {
  const result = checkSystemPermissions();
  Logger.log(result.allOk ? '✅ All systems OK' : '❌ Something is broken — see above');
}


function dailyHealthCheckAndAlert() {
  const report = checkSystemPermissions();
  if (!report.allOk) {
    MailApp.sendEmail({
      to: 'innersparcrealty.finance@gmail.com', // or your own address
      subject: '⚠️ Inner SPARC CMS — system check failed',
      body: 'One or more integrations are broken:\n\n' + JSON.stringify(report, null, 2)
    });
  }
}

function diagnoseCommissionHistory() {
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName("Commission Release History");

  if (!sh) {
    throw new Error("Commission Release History tab not found!");
  }

  const result = {
    spreadsheet: ss.getName(),
    spreadsheetId: ss.getId(),
    sheetName: sh.getName(),
    lastRow: sh.getLastRow(),
    lastColumn: sh.getLastColumn(),
    headers: sh.getRange(
      1, 1, 1, sh.getLastColumn()
    ).getDisplayValues()[0],
    sampleRecords: sh.getLastRow() > 1
      ? sh.getRange(
          2, 1,
          Math.min(3, sh.getLastRow() - 1),
          sh.getLastColumn()
        ).getDisplayValues()
      : []
  };

  Logger.log(JSON.stringify(result, null, 2));
}



