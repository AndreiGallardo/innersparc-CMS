// ═══════════════════════════════════════════════════════════════
//  MilestoneGS.gs
//  Server-side functions for the Milestone Scheduler component
//  (Milestone.html). Mirrors the pattern used for SalesDashboard
//  and CommissionReleaseTemplate: the component's markup/CSS/JS
//  lives in its own .html file, and its Apps Script functions
//  live in this .gs file.
// ═══════════════════════════════════════════════════════════════

// ── Include Milestone.html ──
const MILESTONE_ADJUSTMENT_SPREADSHEET_ID = '17woAyRfBJgQMhZ_SYarjKZwRNpO_2xlV49sQmzHrF6c';

function milestoneAdjustmentDays_(value) {
  const days = Number(value);
  if (value === '' || value == null || !Number.isInteger(days) || days < 0 || days > 36500) {
    throw new Error('Adjustment days must be a whole number from 0 to 36500.');
  }
  return days;
}

function milestoneAdjustmentSheet_() {
  const sheet = getSpreadsheetById_(MILESTONE_ADJUSTMENT_SPREADSHEET_ID)
    .getSheetByName('Adjusted Release Date');
  if (!sheet) throw new Error('Sheet "Adjusted Release Date" was not found.');
  if (sheet.getLastRow() > 0) {
    const extra = sheet.getRange(1, 4, 1, 2).getValues()[0];
    if ((extra[0] && extra[0] !== 'Sales Year') || (extra[1] && extra[1] !== 'Developer')) {
      throw new Error('Columns D and E must be Sales Year and Developer.');
    }
    const headers = sheet.getRange(1, 1, 1, 3).getValues()[0];
    if (headers.join('|') !== 'Sale ID|Adjustment Days|Updated At') {
      throw new Error('Adjusted Release Date needs headers: Sale ID, Adjustment Days, Updated At.');
    }
  }
  return sheet;
}

function milestoneAdjustmentIdentity_(salesYear, developer) {
  const year = String(salesYear || '').trim();
  const name = String(developer || '').trim();
  if (!/^\d{4}$/.test(year) || !name) throw new Error('Sales year and developer are required.');
  return { year, developer: name };
}

function getMilestoneReleaseAdjustments() {
  const sheet = milestoneAdjustmentSheet_();
  const count = sheet.getLastRow();

  if (count < 2) return [];

  return sheet.getRange(2, 1, count - 1, 5).getValues()
    .filter(row =>
      row[0] &&
      /^\d{4}$/.test(String(row[3]).trim()) &&
      row[4]
    )
    .map(row => ({
      saleId: String(row[0]).trim(),
      year: String(row[3]).trim(),
      developer: String(row[4]).trim(),
      days: milestoneAdjustmentDays_(row[1])
    }));
}

function getMilestoneReleaseAdjustment(saleId, salesYear, developer) {
  const identity = milestoneAdjustmentIdentity_(salesYear, developer);
  saleId = String(saleId || '').trim();
  if (!saleId) throw new Error('Sale ID is required.');
  const sheet = milestoneAdjustmentSheet_();
  const count = sheet.getLastRow();
  if (count < 2) return 0;
  const rows = sheet.getRange(2, 1, count - 1, 5).getValues();
  const match = rows.find(row => String(row[0]).trim() === saleId &&
    String(row[3]).trim() === identity.year && String(row[4]).trim() === identity.developer);
  return match ? milestoneAdjustmentDays_(match[1]) : 0;
}

function saveMilestoneReleaseAdjustment(saleId, value, salesYear, developer) {
  const identity = milestoneAdjustmentIdentity_(salesYear, developer);
  saleId = String(saleId || '').trim();
  if (!saleId) throw new Error('Sale ID is required.');
  const days = milestoneAdjustmentDays_(value);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sheet = milestoneAdjustmentSheet_();
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, 3).setValues([['Sale ID', 'Adjustment Days', 'Updated At']]);
    }
    sheet.getRange(1, 4, 1, 2).setValues([['Sales Year', 'Developer']]);
    const count = sheet.getLastRow();
    const ids = count > 1 ? sheet.getRange(2, 1, count - 1, 5).getValues() : [];
    const index = ids.findIndex(row => String(row[0]).trim() === saleId &&
      String(row[3]).trim() === identity.year && String(row[4]).trim() === identity.developer);
    const row = index < 0 ? count + 1 : index + 2;
    sheet.getRange(row, 1, 1, 5).setValues([[saleId, days, new Date(), identity.year, identity.developer]]);
    SpreadsheetApp.flush();
    return { success: true, days };
  } finally {
    lock.releaseLock();
  }
}

function includeMilestone() {
  return HtmlService.createHtmlOutputFromFile('Milestone').getContent();
}

// ── Get a single sale's commission row (lightweight, avoids full-sheet fetch) ──
function getSingleCommission(saleId) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId);
    if (!found) return null;

    const { sheet, row, headers } = found;
    const values = sheet.getRange(row, 1, 1, headers.length).getValues()[0];
    const obj = {};
    headers.forEach((h, i) => obj[h] = values[i]);
    return attachCompanyCashAdvances_([obj])[0];
  } catch (error) {
    console.error("Error in getSingleCommission:", error.toString());
    return null;
  }
}

// ── Update Milestone Configuration ──
function updateMilestoneConfig(saleId, ratio, dpTranche, loanTranche) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId);

    if (!found) {
      return { success: false, error: "Sale not found: " + saleId };
    }

    const sh = found.sheet;
    const targetRow = found.row;
    const headers = found.headers;

    const agentNetCommIdx = findCol(headers, 'Agent Net Comm (₱)');
    const cashAdvanceIdx = findCol(headers, 'Cash Advance');
    const devCommRateIdx = findCol(headers, 'Developer Comm Rate (%)');
    const agentCommRateIdx = findCol(headers, 'Agent Comm Rate (%)');
    const companyGrossIdx = findCol(headers, 'Company Gross Comm (₱)');
    const withholdingIdx = findCol(headers, 'Withholding Tax (Company) (₱)');
    const companyNetIdx = findCol(headers, 'Company Net Comm (₱)');
    const milestoneRatioIdx = findCol(headers, 'Milestone Ratio');
    const dpTrancheIdx = findCol(headers, 'DP Tranche');
    const loanTrancheIdx = findCol(headers, 'Loan Takeout Tranche');
    const dpReleaseAmountIdx = findCol(headers, 'DP Release Amount');
    const loanTakeoutAmountIdx = findCol(headers, 'Loan Takeout Release Amount');

    if (agentNetCommIdx === -1 || companyNetIdx === -1 || milestoneRatioIdx === -1 ||
        dpTrancheIdx === -1 || loanTrancheIdx === -1 || dpReleaseAmountIdx === -1 ||
        loanTakeoutAmountIdx === -1) {
      return { success: false, error: "Required columns not found on sheet '" + sh.getName() + "'" };
    }

    const rowValues = sh.getRange(targetRow, 1, 1, headers.length).getValues()[0];

    // Agent Net Comm
    const agentNetComm = parseFloat(rowValues[agentNetCommIdx]) || 0;

    // Parse ratio
    const [dpPercent, loanPercent] = ratio.split('/').map(p => parseFloat(p));
    const dpTotalAmount = agentNetComm * (dpPercent / 100);
    let loanAmount = agentNetComm * (loanPercent / 100);

    // Cash advance
    let cashAdvance = cashAdvanceIdx === -1 ? 0 :
      (parseFloat(rowValues[cashAdvanceIdx]) || 0);

    // Calculate agent's cash advance portion
    let agentCashAdvance = 0;
    if (cashAdvance > 0) {
      const devCommRate = devCommRateIdx === -1 ? 0 :
        (parseFloat(rowValues[devCommRateIdx]) || 0);
      const agentCommRate = agentCommRateIdx === -1 ? 0 :
        (parseFloat(rowValues[agentCommRateIdx]) || 0);

      if (devCommRate > 0) {
        agentCashAdvance = (cashAdvance / devCommRate) * agentCommRate;
        agentCashAdvance = Math.round(agentCashAdvance * 100) / 100;
      } else {
        agentCashAdvance = cashAdvance;
      }
    }

    // Calculate DP per installment
    let dpPerInstallment = dpTranche > 0 ? dpTotalAmount / dpTranche : 0;
    let dpReleaseAmounts = Array(dpTranche).fill(dpPerInstallment);

    // Deduct CA from the earliest DP installments, then loan takeout.
    const netSchedule = deductCashAdvanceFromSchedule_(
      dpReleaseAmounts,
      loanAmount,
      agentCashAdvance
    );

    dpReleaseAmounts = netSchedule.dpAmounts;
    loanAmount = netSchedule.loanAmount;


    // Round all amounts
    dpReleaseAmounts = dpReleaseAmounts.map(amt => Math.round(amt * 100) / 100);
    const dpReleaseFormatted = dpReleaseAmounts.map(v => v.toFixed(2)).join(', ');

    // Update Company Net Comm (deduct company portion only)
    const companyGross = companyGrossIdx === -1 ? 0 :
      (parseFloat(rowValues[companyGrossIdx]) || 0);
    const withholding = withholdingIdx === -1 ? 0 :
      (parseFloat(rowValues[withholdingIdx]) || 0);
    const companyCashAdvance = cashAdvance - agentCashAdvance;

    let baseCompanyNet = companyGross - withholding;
    let finalCompanyNet = baseCompanyNet - companyCashAdvance;
    finalCompanyNet = Math.max(0, Math.round(finalCompanyNet * 100) / 100);
    // Preserve earned commission and its formula when saving the schedule.
    //sh.getRange(targetRow, companyNetIdx + 1).setValue(finalCompanyNet);

    // Save milestone configuration
    sh.getRange(targetRow, milestoneRatioIdx + 1).setValue(ratio);
    sh.getRange(targetRow, dpTrancheIdx + 1).setValue(dpTranche);
    sh.getRange(targetRow, loanTrancheIdx + 1).setValue(loanTranche);
    sh.getRange(targetRow, dpReleaseAmountIdx + 1).setValue(dpReleaseFormatted);
    sh.getRange(targetRow, loanTakeoutAmountIdx + 1).setValue(loanAmount);

    // Also update the Agent Cash Advance column, if it exists
    const agentCashAdvanceIdx = findCol(headers, 'Agent Cash Advance');
    if (agentCashAdvanceIdx !== -1) {
      sh.getRange(targetRow, agentCashAdvanceIdx + 1).setValue(agentCashAdvance);
    }

    return { success: true };
  } catch (error) {
    console.error("Error in updateMilestoneConfig:", error.toString());
    return { success: false, error: error.toString() };
  }
}

// ── Initialize DP Release Amounts (bulk, all rows) ──
function initializeDPReleaseAmounts() {
  const currentYear = new Date().getFullYear();
  const sheetName = currentYear + " Sales";
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(sheetName);
  
  if (!sh) return { success: false, error: "Sheet not found" };
  
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const agentNetCommIndex = findCol(headers, 'Agent Net Comm (₱)');
  const milestoneRatioIndex = findCol(headers, 'Milestone Ratio');
  const dpTrancheIndex = findCol(headers, 'DP Tranche');
  const dpReleaseAmountIndex = findCol(headers, 'DP Release Amount');
  const loanTakeoutAmountIndex = findCol(headers, 'Loan Takeout Release Amount');
  
  if (agentNetCommIndex === -1 || milestoneRatioIndex === -1 || dpTrancheIndex === -1 ||
      dpReleaseAmountIndex === -1 || loanTakeoutAmountIndex === -1) {
    return { success: false, error: "Required columns not found" };
  }
  
  const lastRow = sh.getLastRow();
  if (lastRow < 2) {
    return { success: true, updatedCount: 0 };
  }

  const rows = sh.getRange(2, 1, lastRow - 1, sh.getLastColumn()).getValues();
  const dpReleaseValues = [];
  const loanTakeoutValues = [];

  rows.forEach(row => {
    const agentNetComm = parseFloat(row[agentNetCommIndex]) || 0;
    const milestoneRatio = row[milestoneRatioIndex] || '80/20';
    const dpTranche = parseInt(row[dpTrancheIndex]) || 4;
    
    let dpPercent = 80;
    let loanPercent = 20;
    if (milestoneRatio !== '--' && milestoneRatio.includes('/')) {
      const parts = milestoneRatio.split('/');
      dpPercent = parseInt(parts[0]) || 80;
      loanPercent = parseInt(parts[1]) || 20;
    }
    
    const dpTotalAmount = agentNetComm * (dpPercent / 100);
    const loanTakeoutAmount = agentNetComm * (loanPercent / 100);
    const perInstallment = dpTotalAmount / dpTranche;
    
    dpReleaseValues.push([Array(dpTranche).fill(perInstallment).map(v => v.toFixed(2)).join(', ')]);
    loanTakeoutValues.push([loanTakeoutAmount]);
  });

  sh.getRange(2, dpReleaseAmountIndex + 1, dpReleaseValues.length, 1).setValues(dpReleaseValues);
  sh.getRange(2, loanTakeoutAmountIndex + 1, loanTakeoutValues.length, 1).setValues(loanTakeoutValues);
  
  return { success: true, updatedCount: rows.length };
}

// ── Get DP Release Amounts for a single sale ──
function getDPReleaseAmounts(saleId) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId);

    if (!found) {
      return { success: false, error: "Sale not found: " + saleId };
    }

    const dpReleaseAmountIndex = findCol(found.headers, 'DP Release Amount');
    if (dpReleaseAmountIndex === -1) {
      return { success: false, error: "Required columns not found" };
    }

    let releaseAmounts = [];
    const existingValue = found.sheet.getRange(found.row, dpReleaseAmountIndex + 1).getValue();
    if (existingValue) {
      releaseAmounts = existingValue.toString().split(',').map(v => parseFloat(v.trim()));
    }
    
    return { success: true, amounts: releaseAmounts };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

// ── Update DP Release Amounts for a single sale ──
function updateDPReleaseAmounts(saleId, amounts) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId);

    if (!found) {
      return { success: false, error: "Sale not found: " + saleId };
    }

    const dpReleaseAmountIndex = findCol(found.headers, 'DP Release Amount');
    if (dpReleaseAmountIndex === -1) {
      return { success: false, error: "Required columns not found" };
    }
    
    const formattedValues = amounts.map(v => v.toFixed(2)).join(', ');
    found.sheet.getRange(found.row, dpReleaseAmountIndex + 1).setValue(formattedValues);
    
    return { success: true };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

// ── Update Loan Takeout Amount for a single sale ──
function updateLoanTakeoutAmount(saleId, amount) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId);

    if (!found) {
      return { success: false, error: "Sale not found: " + saleId };
    }

    const loanTakeoutAmountIndex = findCol(found.headers, 'Loan Takeout Release Amount');
    if (loanTakeoutAmountIndex === -1) {
      return { success: false, error: "Required columns not found" };
    }
    
    found.sheet.getRange(found.row, loanTakeoutAmountIndex + 1).setValue(amount);
    
    return { success: true };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
}

// ── Shared: compute the company's commission pool ──
// The company milestone pool is Gross Commission less Company WHT.
// Company Net Comm may already be adjusted elsewhere (for example, when
// saving Cash Advance data), so Gross - WHT is the authoritative pool.
// Falls back to Company Net Comm when Gross/WHT are unavailable or produce 0.
function computeCompanyPool_(sh, headers, row) {
  const g = findCol(headers, 'Company Gross Comm (₱)');
  const w = findCol(headers, 'Withholding Tax (Company) (₱)');
  const n = findCol(headers, 'Company Net Comm (₱)');

  const gross = g === -1 ? 0 :
    (parseFloat(sh.getRange(row, g + 1).getValue()) || 0);
  const wht = w === -1 ? 0 :
    (parseFloat(sh.getRange(row, w + 1).getValue()) || 0);

  const base = Math.round((gross - wht) * 100) / 100;
  if (base > 0) return base;

  return n === -1 ? 0 :
    (parseFloat(sh.getRange(row, n + 1).getValue()) || 0);
}

// ── Shared: compute the company's share of a sale's Cash Advance ──
// Mirrors the calculation in updateMilestoneConfig() and the client-side
// copy in Milestone.html: the developer's total Cash Advance is split
// between agent and company using Developer Comm Rate vs Agent Comm Rate,
// and only the company's remainder is tracked by the Whole Milestone CA
// Stage (the agent's share is netted out elsewhere). Centralized here so
// updateCompanyCashAdvanceRelease() and releaseAllWholeCommission() always
// cap/report against the same figure.
function computeCompanyCashAdvanceAmount(sh, headers, targetRow) {
  const idCol = findCol(headers, 'Sale ID');

  if (idCol < 0) {
    throw new Error('Sale ID column not found');
  }

  const saleId = String(
    sh.getRange(targetRow, idCol + 1).getValue() || ''
  ).trim();

  return getCompanyCashAdvanceTotals_()[saleId] || 0;
}

// ── Release ALL Whole Milestone (company-wide) commission at once ──
// Mirrors the 'full' releaseType branch of updateCommissionRelease().
function releaseAllWholeCommission(saleId) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId);

    if (!found) {
      return { success: false, error: "Sale not found: " + saleId };
    }

    const sh = found.sheet;
    const targetRow = found.row;
    const headers = found.headers;
    const companyNetCommIndex = findCol(headers, 'Company Net Comm (₱)');
    let companyReleasedColIndex = findCol(headers, 'Company Released Commission');
    
    if (companyNetCommIndex === -1) {
      return { success: false, error: "Required columns not found" };
    }
    
    if (companyReleasedColIndex === -1) {
      const lastCol = sh.getLastColumn();
      sh.getRange(1, lastCol + 1).setValue('Company Released Commission');
      companyReleasedColIndex = lastCol;
    }
    
    const companyNetComm = computeCompanyPool_(sh, headers, targetRow);
    
    if (companyNetComm <= 0) {
      return { success: false, error: "Invalid company commission amount" };
    }
    
    sh.getRange(targetRow, companyReleasedColIndex + 1).setValue(companyNetComm);

    // Also mark the CA Stage (if any) as fully released, since "Release All"
    // is meant to cover every stage shown on the Whole Milestone tab. Stamp
    // the actual numeric CA amount (not a boolean) — 'Company CA Released'
    // is a running amount now, same as 'Company Released Commission'.
    let companyCAReleasedColIndex = findCol(headers, 'Company CA Released');
    if (companyCAReleasedColIndex === -1) {
      const lastCol = sh.getLastColumn();
      sh.getRange(1, lastCol + 1).setValue('Company CA Released');
      companyCAReleasedColIndex = lastCol;
    }
    const fullCompanyCashAdvance = computeCompanyCashAdvanceAmount(sh, headers, targetRow);
    sh.getRange(targetRow, companyCAReleasedColIndex + 1).setValue(fullCompanyCashAdvance);
    
    return { success: true, released: companyNetComm, remaining: 0, percentage: '100%' };
  } catch (error) {
    console.error("Error in releaseAllWholeCommission:", error.toString());
    return { success: false, error: error.toString() };
  }
}
// ── Update Whole Milestone (company-wide) Release Status ──
// Mirrors updateCommissionRelease() but tracks a single cumulative amount
// against Company Net Comm instead of Agent Net Comm, in its own
// 'Company Released Commission' column (auto-created, like 'Released
// Commission' is for the agent side).
//
// deltaAmount is the amount actually released *this time* for whichever DP
// installment or Loan Takeout stage the client's prompt was answered for —
// it can be a partial amount (e.g. ₱2,000 released out of a ₱2,400 stage),
// not just the stage's full amount. It's added to (isReleased=true) or
// subtracted from (isReleased=false) the running total below; the client
// (Milestone.html's computeStageAllocation()) is what turns this single
// running total back into each stage's own honest completion % and carries
// any shortfall forward into the next stage.
function updateWholeCommissionRelease(saleId, deltaAmount, isReleased, saleYear) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId, saleYear);

    if (!found) {
      return { success: false, error: "Sale not found: " + saleId };
    }

    const sh = found.sheet;
    const targetRow = found.row;
    const headers = found.headers;
    const companyNetCommIndex = findCol(headers, 'Company Net Comm (₱)');
    let companyReleasedColIndex = findCol(headers, 'Company Released Commission');
    
    if (companyNetCommIndex === -1) {
      return { success: false, error: "Required columns not found" };
    }
    
    // Auto-create the column if it doesn't exist yet
    if (companyReleasedColIndex === -1) {
      const lastCol = sh.getLastColumn();
      sh.getRange(1, lastCol + 1).setValue('Company Released Commission');
      companyReleasedColIndex = lastCol;
    }
    
    const companyNetComm = computeCompanyPool_(sh, headers, targetRow);
    let currentReleased = parseFloat(sh.getRange(targetRow, companyReleasedColIndex + 1).getValue()) || 0;
    
    const delta = Math.abs(parseFloat(deltaAmount)) || 0;
    if (isReleased) {
      currentReleased += delta;
    } else {
      currentReleased -= delta;
    }
    
    // Ensure no negative values and not exceeding the whole company commission
    currentReleased = Math.max(0, Math.min(currentReleased, companyNetComm));
    
    sh.getRange(targetRow, companyReleasedColIndex + 1).setValue(currentReleased);
    
    const percentage = companyNetComm > 0 ? (currentReleased / companyNetComm) * 100 : 0;
    
    return {
      success: true,
      released: currentReleased,
      remaining: companyNetComm - currentReleased,
      percentage: percentage.toFixed(1) + '%'
    };
  } catch (error) {
    console.error("Error in updateWholeCommissionRelease:", error.toString());
    return { success: false, error: error.toString() };
  }
}
// ── Update Whole Milestone (company-wide) Cash Advance Release Status ──
// Companion to updateWholeCommissionRelease(), for the CA Stage row added to
// the Whole Milestone tab (mirrors the CA Stage row already shown on the
// Agent's Milestone tab). Tracked as its own running amount in a 'Company CA
// Released' column (auto-created), separate from the 'Company Released
// Commission' running total used for the DP/Loan stages — the Cash Advance
// is already netted out of 'Company Net Comm (₱)' upstream in
// updateMilestoneConfig(), so it must not be folded into that same
// cumulative accumulator (which is capped at Company Net Comm and would
// therefore never have room for it).
//
// deltaAmount is the amount actually released *this time* (can be partial,
// e.g. ₱2,000 out of a ₱2,400 CA Stage) — added to (isReleased=true) or
// subtracted from (isReleased=false) the running total, then capped between
// 0 and the sale's full company Cash Advance (computed via
// computeCompanyCashAdvanceAmount()).
//
// Backward compatibility: this column used to hold a boolean TRUE/FALSE
// flag. The first time this runs against such a row, an existing TRUE is
// read as "fully released" and FALSE/blank as "nothing released yet" —
// then it's overwritten below with the new numeric running amount, same as
// every row going forward.
function updateCompanyCashAdvanceRelease(saleId, deltaAmount, isReleased) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId);

    if (!found) {
      return { success: false, error: "Sale not found: " + saleId };
    }

    const sh = found.sheet;
    const targetRow = found.row;
    const headers = found.headers;
    let companyCAReleasedColIndex = findCol(headers, 'Company CA Released');

    // Auto-create the column if it doesn't exist yet
    if (companyCAReleasedColIndex === -1) {
      const lastCol = sh.getLastColumn();
      sh.getRange(1, lastCol + 1).setValue('Company CA Released');
      companyCAReleasedColIndex = lastCol;
    }

    const companyCashAdvance = computeCompanyCashAdvanceAmount(sh, headers, targetRow);

    const rawExisting = sh.getRange(targetRow, companyCAReleasedColIndex + 1).getValue();
    let currentReleased;
    if (rawExisting === true || rawExisting === 'TRUE' || rawExisting === 'Released') {
      currentReleased = companyCashAdvance; // legacy boolean: fully released
    } else if (rawExisting === false || rawExisting === 'FALSE' || rawExisting === '' ||
               rawExisting === null || rawExisting === undefined) {
      currentReleased = 0; // legacy boolean: not released yet
    } else {
      currentReleased = parseFloat(rawExisting) || 0;
    }

    const delta = Math.abs(parseFloat(deltaAmount)) || 0;
    if (isReleased) {
      currentReleased += delta;
    } else {
      currentReleased -= delta;
    }

    // Ensure no negative values and not exceeding the company's Cash Advance
    currentReleased = Math.max(0, Math.min(currentReleased, companyCashAdvance));

    sh.getRange(targetRow, companyCAReleasedColIndex + 1).setValue(currentReleased);

    const percentage = companyCashAdvance > 0 ? (currentReleased / companyCashAdvance) * 100 : 0;

    return {
      success: true,
      released: currentReleased,
      remaining: Math.max(0, companyCashAdvance - currentReleased),
      percentage: percentage.toFixed(1) + '%'
    };
  } catch (error) {
    console.error("Error in updateCompanyCashAdvanceRelease:", error.toString());
    return { success: false, error: error.toString() };
  }
}






//sept 29, 2026
// ── Due Releases per Developer → PDF (base64) ──
// ── Logo used on the billing PDFs ──
const BILLING_LOGO_URL = 'https://i.imgur.com/TcCQCER.png';

function getBillingLogoSrc_() {
  try {
    const resp = UrlFetchApp.fetch(BILLING_LOGO_URL, { muteHttpExceptions: true });
    if (resp.getResponseCode() === 200) {
      const blob = resp.getBlob();
      return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    }
  } catch (e) {
    console.error('Billing logo fetch failed:', e.toString());
  }
  return SLIP_LOGO_SRC; // fallback to the old logo
}

// ── Due Releases per Developer → one PDF per developer (base64) ──
function getDeveloperDueReportPdfsBase64(payload) {
  try {
    const rows = (payload && payload.rows) || [];
    if (!rows.length) return { success: false, error: 'No rows to export.' };

    // Group by developer
    const devMap = {};
    rows.forEach(r => {
      const k = r.developer || '—';
      (devMap[k] = devMap[k] || []).push(r);
    });

    const logoSrc = getBillingLogoSrc_();
    const tz = Session.getScriptTimeZone();
    const statementDate = Utilities.formatDate(new Date(), tz, 'MMMM dd, yyyy');

    const usedNames = {};
    const files = Object.keys(devMap).sort((a, b) => a.localeCompare(b)).map(devName => {
      const list = devMap[devName].sort((x, y) => (x.dateSort || 0) - (y.dateSort || 0));

      const html = buildDeveloperBillingHtml_(devName, list, payload, logoSrc, statementDate);
      const blob = HtmlService.createHtmlOutput(html).getBlob().getAs('application/pdf');

      // File name = developer name (illegal characters replaced)
      let base = String(devName).replace(/[\\\/:*?"<>|]+/g, '-').trim() || 'Developer';
      if (usedNames[base]) {
        usedNames[base]++;
        base = base + ' (' + usedNames[base] + ')';
      } else {
        usedNames[base] = 1;
      }

      return {
        developer: devName,
        fileName: base + '.pdf',
        base64: Utilities.base64Encode(blob.getBytes())
      };
    });

    return { success: true, files: files };
  } catch (error) {
    console.error('getDeveloperDueReportPdfsBase64:', error.toString());
    return { success: false, error: error.toString() };
  }
}

function buildDeveloperBillingHtml_(devName, list, payload, logoSrc, statementDate) {
  const peso = v => '₱ ' + fmtSlip_(v);
  const total = list.reduce((s, r) => s + (parseFloat(r.due) || 0), 0);
  const totalStage = list.reduce((s, r) => s + (parseFloat(r.amount) || 0), 0);
  const totalReleased = list.reduce((s, r) => s + (parseFloat(r.released) || 0), 0);

  const statusColor = t =>
    t === 'overdue' ? '#dc2626' : (t === 'today' ? '#F28C18' : '#222689');

  const bodyRows = list.map((r, i) => `
    <tr>
      <td class="c">${i + 1}</td>
      <td class="nowrap">${escSlip_(r.releaseDate)}</td>
      <td>${escSlip_(r.agent)}</td>
      <td>${escSlip_(r.buyer)}</td>
      <td>${escSlip_(r.unit)}</td>
      <td>${escSlip_(r.stage)}</td>
      <td class="nowrap" style="color:${statusColor(r.statusType)};font-weight:700;">${escSlip_(r.statusText)}</td>
      <td class="amt">${peso(r.amount)}</td>
      <td class="amt">${peso(r.released)}</td>
      <td class="amt due">${peso(r.due)}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
  <html>
  <head>
  <meta charset="UTF-8">
  <style>
    @page { size: A4 landscape; margin: 0.4in; }
    html, body {
      margin: 0; padding: 0; background: #fff; color: #111;
      font-family: "Century Gothic","CenturyGothic","Apple Gothic",AppleGothic,"Jost",Arial,Helvetica,sans-serif;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }

    /* Letterhead */
    .letterhead { width:100%; border-collapse:collapse; border-bottom:4px solid #222689; margin-bottom:12px; }
    .letterhead td { vertical-align:middle; padding:0 0 8px 0; }
    .lh-logo { width:150px; }
    .lh-logo img { width:140px; height:auto; display:block; }
    .lh-info { text-align:center; }
    .lh-info h2 { margin:0 0 3px 0; font-size:20px; font-weight:800; font-style:italic; color:#222689; }
    .lh-info p { margin:0; font-size:10.5px; line-height:1.5; color:#222689; }
    .lh-info .fb { font-weight:700; margin-top:3px; }
    .lh-info .fb img { width:11px; height:11px; vertical-align:middle; margin-right:4px; }
    .lh-spacer { width:150px; }

    /* Billing title */
    .bill-title { text-align:center; font-size:20px; font-weight:800; letter-spacing:2px; color:#222689; margin:6px 0 12px 0; }

    /* Bill-to / statement info */
    .info { width:100%; border-collapse:collapse; margin-bottom:12px; }
    .info td { vertical-align:top; padding:0; font-size:11.5px; }
    .bill-to { width:60%; }
    .bill-to .lbl, .meta .lbl { font-size:9.5px; text-transform:uppercase; letter-spacing:.8px; color:#666; }
    .bill-to .name { font-size:16px; font-weight:800; color:#222689; margin:2px 0; }
    .meta table { border-collapse:collapse; margin-left:auto; }
    .meta td { padding:2px 0 2px 14px; font-size:11.5px; }
    .meta td.k { font-weight:700; color:#222689; text-align:right; }

    /* Items table */
    .rep-table { width:100%; border-collapse:collapse; font-size:10.5px; }
    .rep-table thead { display:table-header-group; }
    .rep-table th {
      background:#222689; color:#fff; text-align:left;
      padding:7px 8px; border:1px solid #222689; font-size:10px; font-weight:700;
    }
    .rep-table td { padding:6px 8px; border:1px solid #cfd3e8; vertical-align:middle; }
    .rep-table tr { page-break-inside:avoid; }
    .rep-table tbody tr:nth-child(even) td { background:#f7f8fc; }
    .rep-table .amt { text-align:right; white-space:nowrap; }
    .rep-table .c { text-align:center; }
    .rep-table .nowrap { white-space:nowrap; }
    .rep-table td.due { font-weight:700; color:#b45309; }
    .rep-table tr.totals td { background:#e8e9f8 !important; font-weight:800; border-top:2px solid #222689; color:#222689; }

    /* Total due box */
    .due-wrap { width:100%; border-collapse:collapse; margin-top:12px; page-break-inside:avoid; }
    .due-wrap td { vertical-align:top; padding:0; }
    .note { font-size:10.5px; color:#444; line-height:1.6; width:60%; padding-right:20px !important; }
    .due-box { width:100%; border-collapse:collapse; border:3px solid #222689; }
    .due-box td { padding:10px 14px; font-size:13px; font-weight:800; color:#222689; }
    .due-box td.r { text-align:right; color:#F28C18; font-size:17px; }

    /* Signatures 
    .sigs { width:100%; border-collapse:collapse; margin-top:26px; page-break-inside:avoid; }
    .sigs td { width:33%; font-size:11px; vertical-align:bottom; padding-right:20px; }
    .sig-line { border-top:1.5px solid #000; margin-top:32px; padding-top:3px; font-weight:700; }
    .sig-role { font-size:10px; color:#555; } */

    
    /* Signatures */
    .sigs { width:100%; border-collapse:collapse; margin-top:26px; page-break-inside:avoid; }
    .sigs td { width:33%; font-size:11px; vertical-align:bottom; padding-right:20px; }
    .sig-line { border-top:1.5px solid #000; padding-top:3px; font-weight:700; }
    .sig-role { font-size:10px; color:#555; } 
    .sig-image-wrap { height:32px; }
    .sig-image {
      display: block;
      width: auto;
      height: auto;
      max-width: 100%;
      max-height: 50px;
    }

    .footer { margin-top:16px; text-align:center; font-size:9.5px; color:#222689; font-style:italic; }
  </style>
  </head>
  <body>

    <table class="letterhead">
      <tr>
        <td class="lh-logo"><img src="${logoSrc}" alt="Inner SPARC logo" /></td>
        <td class="lh-info">
          <h2>Inner SPARC Realty Corporation</h2>
          <p>Main Office: Block 26 Lot 4 Phase 3 Avida Residences Sta. Catalina,<br/>
            Salawag, Dasmariñas, Cavite 4114</p>
          <p>🌐📱0917-853-4875 / 63999-994-3304</p>
          <p>☎️ (046)458-0706</p>
        </td>
        <td class="lh-spacer"></td>
      </tr>
    </table>

    <div class="bill-title">BILLING STATEMENT</div>

    <table class="info">
      <tr>
        <td class="bill-to">
          <div class="lbl">Billed To</div>
          <div class="name">${escSlip_(devName)}</div>
          <div>Re: Commissions due to Inner SPARC Realty Corporation</div>
        </td>
        <td class="meta">
          <table>
            <tr><td class="k">Statement Date:</td><td>${escSlip_(statementDate)}</td></tr>
            <tr><td class="k">Release Period:</td><td>${escSlip_(payload.monthText || 'All months')}</td></tr>
            <tr><td class="k">Coverage:</td><td>${escSlip_(payload.scopeText || '')}</td></tr>
            <tr><td class="k">No. of Items:</td><td>${list.length}</td></tr>
          </table>
        </td>
      </tr>
    </table>

    <table class="rep-table">
      <thead>
        <tr>
          <th class="c">#</th>
          <th>Release Date</th>
          <th>Sales Agent</th>
          <th>Buyer's Name</th>
          <th>Unit ID</th>
          <th>Stage / Particulars</th>
          <th>Status</th>
          <th class="amt">Commission Amount</th>
          <th class="amt">Released</th>
          <th class="amt">Balance Due</th>
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
        <tr class="totals">
          <td colspan="7">TOTAL</td>
          <td class="amt">${peso(totalStage)}</td>
          <td class="amt">${peso(totalReleased)}</td>
          <td class="amt">${peso(total)}</td>
        </tr>
      </tbody>
    </table>

    <table class="due-wrap">
      <tr>
        <td class="note">
          Kindly settle the total amount due stated in this statement.
          For questions or clarifications regarding this billing, please contact our office
          using the numbers above.
        </td>
        <td>
          <table class="due-box">
            <tr>
              <td>TOTAL AMOUNT DUE</td>
              <td class="r">${peso(total)}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <table class="sigs">
      <tr>
        <td>
          <div class="sig-image-wrap">
            <img class="sig-image"
                src="https://i.imgur.com/os9eiOd.png"
                alt="Prepared signature" />
          </div>
          <div class="sig-line">Sheila Mae F. Fajutagana</div>
          <div class="sig-role">Prepared by: Accounting Officer</div>
        </td>
        <td>
          <div class="sig-image-wrap">
            <img class="sig-image"
                src="https://i.imgur.com/U3ERF9g.png"
                alt="Checked signature" />
          </div>
          <div class="sig-line">Gabriel V. Libacao Jr.</div>
          <div class="sig-role">Checked by: Chief Executive Officer</div>
        </td>
        <td>
          <div class="sig-image-wrap"></div>
          <div class="sig-line">&nbsp;</div>
          <div class="sig-role">
            Received by: Signature over printed name / Date
          </div>
        </td>
      </tr>
    </table>

    <div class="footer">
      ***This is a system-generated statement from the Inner SPARC Commission Monitoring System.***
    </div>

  </body>
  </html>`;
}
