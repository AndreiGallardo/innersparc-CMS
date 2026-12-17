// ============================================================
// CommissionsGS.gs — Commissions Register, Cash Advance & Releases
// ============================================================

// ── Get Commissions Data for a Specific Year using Column Indexing ──
function getCommissionsForYear(year) {
  const sheetName = year + " Sales";
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(sheetName);
  
  if (!sh || sh.getLastRow() < 2) return [];
  
  // Read columns A-U (21 columns)
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 21).getValues();
  
  return rows.map(row => {
    // Column Index Mapping (0-based):
    // 0: Reservation Date, 1: Sales Agent, 2: Developer, 3: Project, 4: Unit ID
    // 5: Buyer's Name, 6: DP Term, 7: ACTIVE SALES AMOUNT, 8: Agent ID
    // 9: Computed TSP, 10: Developer Comm Rate (%), 11: Company Gross Comm (₱)
    // 12: Net VAT (₱), 13: Withholding Tax (Company) (₱), 14: Company Net Comm (₱)
    // 15: Agent Comm Rate (%), 16: Agent Gross Comm (₱), 17: VAT Share (Agent) (₱)
    // 18: Withholding Tax (Agent) (₱), 19: Agent Net Comm (₱), 20: Sale ID
    
    let reservationDate = row[0];
    if (reservationDate instanceof Date) {
      reservationDate = Utilities.formatDate(reservationDate, Session.getScriptTimeZone(), "MM/dd/yyyy");
    }
    
    const agentNetComm = parseFloat(row[19]) || 0;
    let releasedAmount = 0;
    let receivablesAmount = 0;
    let commissionPercentage = '0%';
    
    // Try to get released commission from column V (index 21) if it exists
    // Otherwise, we'll calculate from available data
    try {
      // Check if column V exists (index 21)
      const allColumns = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
      if (allColumns.length > 21) {
        // Column V exists (index 21)
        const fullRow = sh.getRange(targetRow + 1, 1, 1, sh.getLastColumn()).getValues()[0];
        releasedAmount = parseFloat(fullRow[21]) || 0;
      }
    } catch (e) {
      // Column V doesn't exist, use default
      releasedAmount = 0;
    }
    
    receivablesAmount = agentNetComm - releasedAmount;
    
    if (agentNetComm > 0) {
      const percentValue = (releasedAmount / agentNetComm) * 100;
      commissionPercentage = percentValue.toFixed(1) + '%';
      if (percentValue === 100) commissionPercentage = '100%';
    }
    
    return {
      'Sale ID': row[20] || '',
      'Reservation Date': reservationDate || '',
      'Sales Agent': row[1] || '',
      'Developer': row[2] || '',
      'Project': row[3] || '',
      'Unit ID': row[4] || '',
      'DP Term': row[6] || '',
      'Computed TSP': parseFloat(row[9]) || 0,
      'Developer Comm Rate (%)': parseFloat(row[10]) || 0,
      'Company Gross Comm (₱)': parseFloat(row[11]) || 0,
      'Net VAT (₱)': parseFloat(row[12]) || 0,
      'Withholding Tax (Company) (₱)': parseFloat(row[13]) || 0,
      'Company Net Comm (₱)': parseFloat(row[14]) || 0,
      'Agent Comm Rate (%)': parseFloat(row[15]) || 0,
      'Agent Gross Comm (₱)': parseFloat(row[16]) || 0,
      'VAT Share (Agent) (₱)': parseFloat(row[17]) || 0,
      'Withholding Tax (Agent) (₱)': parseFloat(row[18]) || 0,
      'Agent Net Comm (₱)': agentNetComm,
      'Milestone Ratio': '--',
      'DP Tranche': '--',
      'Loan Takeout Tranche': '--',
      'Released Commission': releasedAmount,
      'Receivables': receivablesAmount,
      'Commission Status': commissionPercentage,
      'DP Release Amounts': '',
      'Loan Takeout Amount': 0,
      'Cash Advance': 0
    };
  }).filter(c => c['Sale ID']);
}


// ── Commissions ──
function getCommissions(year) {
  if (String(year).toLowerCase() === 'all') {
    const years = getAvailableYears();
    let all = [];

    years.forEach(y => {
      all = all.concat(getCommissionsForOneYear_(y));
    });

    return attachCompanyCashAdvances_(all);
  }

  return attachCompanyCashAdvances_(
    getCommissionsForOneYear_(year)
  );
}


// ── Get Commissions for One Year ──
function getCommissionsForOneYear_(year) {
  const sheetName = year + " Sales";
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(sheetName);

  if (!sh) return [];
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];

  const timeZone = Session.getScriptTimeZone();
  const columnCount = Math.min(32, sh.getMaxColumns());
  const rows = sh.getRange(2, 1, lastRow - 1, columnCount).getValues();

  return rows.map(row => {

    // 0-based column mapping:
    // 0: A  - Reservation Date
    // 1: B  - Sales Agent
    // 2: C  - Developer
    // 3: D  - Project
    // 4: E  - Unit ID
    // 5: F  - Buyer's Name
    // 6: G  - DP Term
    // 7: H  - ACTIVE SALES AMOUNT
    // 8: I  - Agent ID
    // 9: J  - Computed TSP
    // 10: K - Developer Comm Rate (%)
    // 11: L - Company Gross Comm (₱)
    // 12: M - Net VAT (₱)
    // 13: N - Withholding Tax (Company) (₱)
    // 14: O - Company Net Comm (₱)
    // 15: P - Agent Comm Rate (%)
    // 16: Q - Agent Gross Comm (₱)
    // 17: R - VAT Share (Agent) (₱)
    // 18: S - Withholding Tax (Agent) (₱)
    // 19: T - Agent Net Comm (₱)
    // 20: U - Sale ID
    // 21: V - Milestone Ratio
    // 22: W - DP Tranche
    // 23: X - Loan Takeout Tranche
    // 24: Y - Released Commission
    // 25: Z - Receivables
    // 26: AA - Commission Status (%)
    // 27: AB - DP Release Amount
    // 28: AC - Loan Takeout Release Amount
    // 29: AD - Cash Advance
    // 30: AE - Commission Status

    const agentNetComm = parseFloat(row[19]) || 0;

    // Released Commission — Column Y
    const releasedAmount = parseFloat(row[24]) || 0;

    // Receivables — Column Z
    let receivablesAmount = parseFloat(row[25]) || 0;

    // Commission Status — Column AA
    let commissionPercentage = row[26] || '0%';

    // DP Release Amounts — Column AB
    let dpReleaseAmounts = [];

    const dpReleaseRaw = row[27] || '';

    if (dpReleaseRaw) {
      dpReleaseAmounts = dpReleaseRaw
        .toString()
        .split(',')
        .map(v => parseFloat(v.trim()));
    }

    // Loan Takeout Amount — Column AC
    const loanTakeoutAmount = parseFloat(row[28]) || 0;

    // Cash Advance — Column AD
    const cashAdvance = parseFloat(row[29]) || 0;

    // If status is missing but we have released amount,
    // calculate the percentage.
    if (
      !commissionPercentage ||
      commissionPercentage === '0%' ||
      commissionPercentage === ''
    ) {
      if (agentNetComm > 0) {
        const percentValue =
          (releasedAmount / agentNetComm) * 100;

        commissionPercentage =
          percentValue.toFixed(1) + '%';

        if (percentValue >= 99.99) {
          commissionPercentage = '100%';
        }
      }
    }

    // If receivables is 0 but we have released amount,
    // calculate the remaining amount.
    if (
      receivablesAmount === 0 &&
      agentNetComm > 0
    ) {
      receivablesAmount =
        agentNetComm - releasedAmount;
    }

    return {
      'Sales Year': String(year),
      'Sale ID': row[20] || '',

      'Reservation Date':
        row[0] instanceof Date
          ? Utilities.formatDate(
              row[0],
              timeZone,
              "MM/dd/yyyy"
            )
          : row[0] || '',

      'Sales Agent': row[1] || '',
      'Developer': row[2] || '',
      'Project': row[3] || '',
      'Unit ID': row[4] || '',
      "Buyer's Name": row[5] || '',
      'DP Term': row[6] || '',

      'Computed TSP':
        parseFloat(row[9]) || 0,

      'Developer Comm Rate (%)':
        parseFloat(row[10]) || 0,

      'Company Gross Comm (₱)':
        parseFloat(row[11]) || 0,

      'Net VAT (₱)':
        parseFloat(row[12]) || 0,

      'Withholding Tax (Company) (₱)':
        parseFloat(row[13]) || 0,

      'Company Net Comm (₱)':
        parseFloat(row[14]) || 0,

      'Agent Comm Rate (%)':
        parseFloat(row[15]) || 0,

      'Agent Gross Comm (₱)':
        parseFloat(row[16]) || 0,

      'VAT Share (Agent) (₱)':
        parseFloat(row[17]) || 0,

      'Withholding Tax (Agent) (₱)':
        parseFloat(row[18]) || 0,

      'Agent Net Comm (₱)':
        agentNetComm,

      'Milestone Ratio':
        row[21] || '--',

      'DP Tranche':
        row[22] || '--',

      'Loan Takeout Tranche':
        row[23] || '--',

      'Released Commission':
        releasedAmount,

      'Receivables':
        receivablesAmount,

      'Commission Status':
        commissionPercentage,

      'DP Release Amounts':
        dpReleaseAmounts,

      'Loan Takeout Amount':
        loanTakeoutAmount,

      'Cash Advance':
        cashAdvance,

      'Company Released Commission': row[31] || 0,
      'Commission Status Label': String(row[30] || '').trim().toUpperCase()
    };

  }).filter(c => c['Sale ID']);
}

// ── CORE FUNCTION: Update Company Net Comm for a specific row ──
function updateCompanyNetCommForRow(row, sheet) {
  try {
    // Column definitions (1-based indices)
    const COL_COMPANY_GROSS = 12;      // Column L
    const COL_WITHHOLDING = 14;        // Column N
    const COL_CASH_ADVANCE = 30;       // Column AD
    const COL_COMPANY_NET = 15;        // Column O

    const rowValues = sheet.getRange(row, 1, 1, COL_CASH_ADVANCE).getValues()[0];
    const companyGross = parseFloat(rowValues[COL_COMPANY_GROSS - 1]) || 0;
    const withholding = parseFloat(rowValues[COL_WITHHOLDING - 1]) || 0;
    const cashAdvance = parseFloat(rowValues[COL_CASH_ADVANCE - 1]) || 0;
    
    // Calculate base Company Net Comm (Gross - Withholding)
    let baseNet = companyGross - withholding;
    
    // Deduct the FULL cash advance from Company Net Comm
    // let finalNet = baseNet - cashAdvance;
        // Payments do not reduce earned commission.
    let finalNet = baseNet;
    finalNet = Math.max(0, Math.round(finalNet * 100) / 100);
    
    // Update the cell
    sheet.getRange(row, COL_COMPANY_NET).setValue(finalNet);
    
    return {
      success: true,
      row: row,
      baseNet: baseNet,
      cashAdvance: cashAdvance,
      finalNet: finalNet
    };
  } catch (error) {
    console.error(`Error updating row ${row}:`, error.toString());
    return { success: false, error: error.toString() };
  }
}

// ── Update Cash Advance (preserved for HTML interface calls) ──
// function updateCashAdvance(saleId, cashAdvance) {
//   try {
//     const currentYear = new Date().getFullYear();
//     const sheetName = currentYear + " Sales";
//     const ss = SpreadsheetApp.openById(TARGET_SHEET_ID);
//     const sh = ss.getSheetByName(sheetName);
    
//     if (!sh) {
//       return { success: false, error: "Sales sheet not found" };
//     }
    
//     const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
//     const saleIdColumnIndex = findCol(headers, 'Sale ID');
//     const cashAdvanceIndex = findCol(headers, 'Cash Advance');
//     const devCommRateIndex = findCol(headers, 'Developer Comm Rate (%)');
//     const agentCommRateIndex = findCol(headers, 'Agent Comm Rate (%)');
    
//     if (saleIdColumnIndex === -1 || cashAdvanceIndex === -1) {
//       return { success: false, error: "Required columns not found" };
//     }
    
//     const lastRow = sh.getLastRow();
//     let targetRow = -1;
    
//     for (let i = 2; i <= lastRow; i++) {
//       const id = sh.getRange(i, saleIdColumnIndex + 1).getValue();
//       if (id === saleId) {
//         targetRow = i;
//         break;
//       }
//     }
    
//     if (targetRow === -1) {
//       return { success: false, error: "Sale not found" };
//     }
    
//     const devCommRate = parseFloat(sh.getRange(targetRow, devCommRateIndex + 1).getValue()) || 0;
//     const agentCommRate = parseFloat(sh.getRange(targetRow, agentCommRateIndex + 1).getValue()) || 0;
    
//     // Calculate agent's cash advance portion (what actually gets deducted from agent's commission)
//     let agentCashAdvance = 0;
//     let companyCashAdvance = 0;
    
//     if (devCommRate > 0 && cashAdvance > 0) {
//       agentCashAdvance = (cashAdvance / devCommRate) * agentCommRate;
//       agentCashAdvance = Math.round(agentCashAdvance * 100) / 100;
//       companyCashAdvance = cashAdvance - agentCashAdvance;
//     } else {
//       agentCashAdvance = cashAdvance;
//       companyCashAdvance = 0;
//     }
    
//     // Update cash advance amount
//     sh.getRange(targetRow, cashAdvanceIndex + 1).setValue(cashAdvance);
    
//     // Store agent cash advance for tracking
//     const agentCAIndex = findCol(headers, 'Agent Cash Advance');
//     if (agentCAIndex !== -1) {
//       sh.getRange(targetRow, agentCAIndex + 1).setValue(agentCashAdvance);
//     }
    
//     // Update Company Net Comm (deduct the company portion only)
//     const companyGrossIndex = findCol(headers, 'Company Gross Comm (₱)');
//     const withholdingIndex = findCol(headers, 'Withholding Tax (Company) (₱)');
//     const companyNetIndex = findCol(headers, 'Company Net Comm (₱)');
    
//     let finalCompanyNet = 0;
    
//     if (companyGrossIndex !== -1 && withholdingIndex !== -1 && companyNetIndex !== -1) {
//       const companyGross = parseFloat(sh.getRange(targetRow, companyGrossIndex + 1).getValue()) || 0;
//       const withholding = parseFloat(sh.getRange(targetRow, withholdingIndex + 1).getValue()) || 0;
      
//       // Calculate base Company Net Comm (Gross - Withholding)
//       let baseCompanyNet = companyGross - withholding;
      
//       // Deduct ONLY the company portion from Company Net Comm
//       finalCompanyNet = baseCompanyNet - companyCashAdvance;
//       finalCompanyNet = Math.max(0, Math.round(finalCompanyNet * 100) / 100);
      
//       // Update Company Net Comm
//       sh.getRange(targetRow, companyNetIndex + 1).setValue(finalCompanyNet);
//     }
    
//     // Recalculate DP and Loan amounts (deduct ONLY agent portion from first DP release)
//     const milestoneRatioIndex = findCol(headers, 'Milestone Ratio');
//     const dpTrancheIndex = findCol(headers, 'DP Tranche');
//     const agentNetCommIndex = findCol(headers, 'Agent Net Comm (₱)');
//     const dpReleaseAmountIndex = findCol(headers, 'DP Release Amount');
//     const loanTakeoutAmountIndex = findCol(headers, 'Loan Takeout Release Amount');
    
//     // Agent Net Comm remains unchanged
//     const agentNetComm = parseFloat(sh.getRange(targetRow, agentNetCommIndex + 1).getValue()) || 0;
//     const milestoneRatio = sh.getRange(targetRow, milestoneRatioIndex + 1).getValue() || '80/20';
//     const dpTranche = parseInt(sh.getRange(targetRow, dpTrancheIndex + 1).getValue()) || 4;
    
//     const [dpPercent, loanPercent] = milestoneRatio.split('/').map(p => parseFloat(p));
//     const dpTotalAmount = agentNetComm * (dpPercent / 100);
//     const loanAmount = agentNetComm * (loanPercent / 100);
    
//     let dpPerInstallment = dpTotalAmount / dpTranche;
//     let dpReleaseAmounts = Array(dpTranche).fill(dpPerInstallment);
    
//     // Deduct ONLY the AGENT portion from the first DP release
//     if (dpTranche > 0 && agentCashAdvance > 0) {
//       dpReleaseAmounts[0] = dpPerInstallment - agentCashAdvance;
//       if (dpReleaseAmounts[0] < 0) dpReleaseAmounts[0] = 0;
//     }
    
//     // Round all amounts to 2 decimal places
//     dpReleaseAmounts = dpReleaseAmounts.map(amt => Math.round(amt * 100) / 100);
    
//     const dpReleaseFormatted = dpReleaseAmounts.map(v => v.toFixed(2)).join(', ');
    
//     console.log(`DP Release Amounts: ${dpReleaseFormatted}`);
//     console.log(`Agent Cash Advance Deducted: ${agentCashAdvance}`);
    
//     if (dpReleaseAmountIndex !== -1) {
//       sh.getRange(targetRow, dpReleaseAmountIndex + 1).setValue(dpReleaseFormatted);
//     }
//     if (loanTakeoutAmountIndex !== -1) {
//       let finalLoanAmount = loanAmount;
//       if (dpTranche === 0 && agentCashAdvance > 0) {
//         finalLoanAmount = loanAmount - agentCashAdvance;
//         if (finalLoanAmount < 0) finalLoanAmount = 0;
//       }
//       sh.getRange(targetRow, loanTakeoutAmountIndex + 1).setValue(finalLoanAmount);
//     }
    
//     return { 
//       success: true, 
//       agentCashAdvance: agentCashAdvance,
//       companyCashAdvance: companyCashAdvance,
//       finalCompanyNet: finalCompanyNet || 0,
//       agentNetComm: agentNetComm
//     };
//   } catch (error) {
//     return { success: false, error: error.toString() };
//   }
// }


function updateCashAdvance(saleId, cashAdvance, saleYear) {
  try {

    // Find the sale across all year sheets instead of
    // looking only in the current year's Sales sheet.
    const ss = getTargetSpreadsheet();

    const found = findSaleRowAcrossYearSheets_(ss, saleId, saleYear);

    if (!found) {
      return {
        success: false,
        error: "Sale not found"
      };
    }

    const sh = found.sheet;
    const headers = found.headers;
    const targetRow = found.row;

    const saleIdColumnIndex = findCol(headers, 'Sale ID');
    const cashAdvanceIndex = findCol(headers, 'Cash Advance');
    const devCommRateIndex = findCol(headers, 'Developer Comm Rate (%)');
    const agentCommRateIndex = findCol(headers, 'Agent Comm Rate (%)');

    if (
      saleIdColumnIndex === -1 ||
      cashAdvanceIndex === -1
    ) {
      return {
        success: false,
        error: "Required columns not found"
      };
    }

    /*
     * Get commission rates
     */
    const devCommRate =
      devCommRateIndex !== -1
        ? parseFloat(
            sh.getRange(
              targetRow,
              devCommRateIndex + 1
            ).getValue()
          ) || 0
        : 0;

    const agentCommRate =
      agentCommRateIndex !== -1
        ? parseFloat(
            sh.getRange(
              targetRow,
              agentCommRateIndex + 1
            ).getValue()
          ) || 0
        : 0;


    /*
     * Calculate Cash Advance portions
     *
     * Agent Cash Advance =
     *     Cash Advance / Developer Comm Rate
     *     × Agent Comm Rate
     *
     * Company Cash Advance =
     *     Total Cash Advance - Agent Cash Advance
     */
    let agentCashAdvance = 0;
    let companyCashAdvance = 0;

    if (devCommRate > 0 && cashAdvance > 0) {

      agentCashAdvance =
        (cashAdvance / devCommRate) * agentCommRate;

      agentCashAdvance =
        Math.round(agentCashAdvance * 100) / 100;

      companyCashAdvance =
        cashAdvance - agentCashAdvance;

    } else {

      agentCashAdvance = cashAdvance;
      companyCashAdvance = 0;

    }


    /*
     * Update Cash Advance
     */
    sh.getRange(
      targetRow,
      cashAdvanceIndex + 1
    ).setValue(cashAdvance);


    /*
     * Update Agent Cash Advance
     */
    const agentCAIndex =
      findCol(headers, 'Agent Cash Advance');

    if (agentCAIndex !== -1) {

      sh.getRange(
        targetRow,
        agentCAIndex + 1
      ).setValue(agentCashAdvance);

    }


    /*
     * Update Company Net Comm
     *
     * Deduct ONLY the company portion
     * of the Cash Advance.
     */
    const companyGrossIndex =
      findCol(headers, 'Company Gross Comm (₱)');

    const withholdingIndex =
      findCol(headers, 'Withholding Tax (Company) (₱)');

    const companyNetIndex =
      findCol(headers, 'Company Net Comm (₱)');

    let finalCompanyNet = 0;

    if (
      companyGrossIndex !== -1 &&
      withholdingIndex !== -1 &&
      companyNetIndex !== -1
    ) {

      const companyGross =
        parseFloat(
          sh.getRange(
            targetRow,
            companyGrossIndex + 1
          ).getValue()
        ) || 0;

      const withholding =
        parseFloat(
          sh.getRange(
            targetRow,
            withholdingIndex + 1
          ).getValue()
        ) || 0;


      // Base Company Net Comm
      const baseCompanyNet =
        companyGross - withholding;


      // Deduct ONLY company Cash Advance
      finalCompanyNet =
        baseCompanyNet - companyCashAdvance;

      finalCompanyNet =
        Math.max(
          0,
          Math.round(finalCompanyNet * 100) / 100
        );


      // Save Company Net Comm
      // sh.getRange(
      //   targetRow,
      //   companyNetIndex + 1
      // ).setValue(finalCompanyNet);

      // Read the existing earned total without overwriting its formula.
      finalCompanyNet = parseFloat(
        sh.getRange(
          targetRow,
          companyNetIndex + 1
        ).getValue()
      ) || 0;

    }


    /*
     * Recalculate DP and Loan amounts
     *
     * ONLY the agent portion of the Cash Advance
     * is deducted from the first DP release.
     */
    const milestoneRatioIndex =
      findCol(headers, 'Milestone Ratio');

    const dpTrancheIndex =
      findCol(headers, 'DP Tranche');

    const agentNetCommIndex =
      findCol(headers, 'Agent Net Comm (₱)');

    const dpReleaseAmountIndex =
      findCol(headers, 'DP Release Amount');

    const loanTakeoutAmountIndex =
      findCol(headers, 'Loan Takeout Release Amount');


    /*
     * Agent Net Comm remains unchanged.
     */
    const agentNetComm =
      agentNetCommIndex !== -1
        ? parseFloat(
            sh.getRange(
              targetRow,
              agentNetCommIndex + 1
            ).getValue()
          ) || 0
        : 0;


    /*
     * Get milestone information.
     */
    const milestoneRatio =
      milestoneRatioIndex !== -1
        ? sh.getRange(
            targetRow,
            milestoneRatioIndex + 1
          ).getValue() || '80/20'
        : '80/20';

    const parsedDpTranche =
      dpTrancheIndex !== -1
        ? parseInt(
            sh.getRange(
              targetRow,
              dpTrancheIndex + 1
            ).getValue(),
            10
          )
        : NaN;

    const dpTranche = Number.isFinite(parsedDpTranche)
      ? Math.max(0, parsedDpTranche)
      : 4;


    /*
     * Calculate DP and Loan amounts.
     */
    const [dpPercent, loanPercent] =
      String(milestoneRatio)
        .split('/')
        .map(p => parseFloat(p) || 0);

    const dpTotalAmount =
      agentNetComm * (dpPercent / 100);

    const loanAmount =
      agentNetComm * (loanPercent / 100);


    /*
     * Divide DP amount among installments.
     */
    let dpPerInstallment = 0;

    if (dpTranche > 0) {
      dpPerInstallment =
        dpTotalAmount / dpTranche;
    }


    let dpReleaseAmounts =
      Array(dpTranche).fill(dpPerInstallment);


    /*
     * Deduct ONLY Agent Cash Advance
     * from the FIRST DP release.
     */
        // Deduct CA from the earliest DP installments, then loan takeout.
    const netSchedule = deductCashAdvanceFromSchedule_(
      dpReleaseAmounts,
      loanAmount,
      agentCashAdvance
    );

    dpReleaseAmounts = netSchedule.dpAmounts;


    /*
     * Round DP amounts to 2 decimals.
     */
    dpReleaseAmounts =
      dpReleaseAmounts.map(
        amt =>
          Math.round(amt * 100) / 100
      );


    const dpReleaseFormatted =
      dpReleaseAmounts
        .map(v => v.toFixed(2))
        .join(', ');


    console.log(
      `DP Release Amounts: ${dpReleaseFormatted}`
    );

    console.log(
      `Agent Cash Advance Deducted: ${agentCashAdvance}`
    );


    /*
     * Save DP Release Amount.
     */
    if (dpReleaseAmountIndex !== -1) {

      sh.getRange(
        targetRow,
        dpReleaseAmountIndex + 1
      ).setValue(dpReleaseFormatted);

    }


    /*
     * Save Loan Takeout Release Amount.
     *
     * If there are no DP tranches, deduct
     * Agent Cash Advance from the Loan amount.
     */
    if (loanTakeoutAmountIndex !== -1) {

      const finalLoanAmount = netSchedule.loanAmount;


      sh.getRange(
        targetRow,
        loanTakeoutAmountIndex + 1
      ).setValue(finalLoanAmount);

    }


    /*
     * Return results.
     */
    return {
      success: true,
      agentCashAdvance: agentCashAdvance,
      companyCashAdvance: companyCashAdvance,
      finalCompanyNet: finalCompanyNet || 0,
      agentNetComm: agentNetComm
    };


  } catch (error) {

    return {
      success: false,
      error: error.toString()
    };

  }
}


function getCashAdvanceBreakdown() {
  const currentYear = new Date().getFullYear();
  const sheetName = currentYear + " Sales";
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(sheetName);
  
  if (!sh) {
    console.log(`Sheet ${sheetName} not found`);
    return;
  }
  
  const lastRow = sh.getLastRow();
  
  console.log("\n=== CASH ADVANCE BREAKDOWN ===\n");
  console.log("Row | Sale ID | Agent | Cash Advance | Agent CA | Company CA");
  console.log("-".repeat(80));

  if (lastRow < 2) {
    console.log("\n✅ Done!");
    return;
  }

  const rows = sh.getRange(2, 1, lastRow - 1, 30).getValues();
  
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const sheetRow = i + 2;
    const cashAdvance = parseFloat(row[29]) || 0; // Column AD
    
    if (cashAdvance > 0) {
      const saleId = row[20]; // Column U
      const agent = row[1]; // Column B
      const devRate = parseFloat(row[10]) || 0; // Column K
      const agentRate = parseFloat(row[15]) || 0; // Column P
      
      let agentCA = 0;
      let companyCA = 0;
      
      if (devRate > 0) {
        agentCA = (cashAdvance / devRate) * agentRate;
        agentCA = Math.round(agentCA * 100) / 100;
        companyCA = cashAdvance - agentCA;
      } else {
        agentCA = cashAdvance;
        companyCA = 0;
      }
      
      console.log(`${sheetRow} | ${saleId} | ${agent} | ₱${cashAdvance} | ₱${agentCA} | ₱${companyCA}`);
    }
  }
  
  console.log("\n✅ Done!");
}

// ── Milestone functions (updateMilestoneConfig, initializeDPReleaseAmounts,
//    getDPReleaseAmounts, updateDPReleaseAmounts, updateLoanTakeoutAmount)
//    now live in MilestoneGS.gs ──

function initializeReleasedAndReceivables() {
  const currentYear = new Date().getFullYear();
  const sheetName = currentYear + " Sales";
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(sheetName);
  
  if (!sh) return { success: false, error: "Sheet not found" };
  
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const releasedColIndex = findCol(headers, 'Released Commission');
  const receivablesColIndex = findCol(headers, 'Receivables');
  const statusColIndex = findCol(headers, 'Commission Status (%)');
  const agentNetCommIndex = findCol(headers, 'Agent Net Comm (₱)');
  
  if (releasedColIndex === -1 || receivablesColIndex === -1 ||
      statusColIndex === -1 || agentNetCommIndex === -1) {
    return { success: false, error: "Columns not found" };
  }
  
  const lastRow = sh.getLastRow();
  if (lastRow < 2) {
    return { success: true, updatedCount: 0 };
  }

  const rows = sh.getRange(2, 1, lastRow - 1, sh.getLastColumn()).getValues();
  const receivablesValues = [];
  const statusValues = [];

  rows.forEach(row => {
    const agentNetComm = parseFloat(row[agentNetCommIndex]) || 0;
    const releasedAmount = parseFloat(row[releasedColIndex]) || 0;
    const receivablesAmount = agentNetComm - releasedAmount;
    
    let percentage = '0%';
    if (agentNetComm > 0) {
      const percentValue = (releasedAmount / agentNetComm) * 100;
      percentage = percentValue.toFixed(1) + '%';
      if (percentValue === 100) percentage = '100%';
    }

    receivablesValues.push([receivablesAmount]);
    statusValues.push([percentage]);
  });

  sh.getRange(2, receivablesColIndex + 1, receivablesValues.length, 1).setValues(receivablesValues);
  sh.getRange(2, statusColIndex + 1, statusValues.length, 1).setValues(statusValues);
  
  return { success: true, updatedCount: rows.length };
}

function updateCommissionRelease(saleId, releaseType, amount, isReleased, saleYear) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId, saleYear);

    if (!found) {
      return { success: false, error: "Sale not found: " + saleId };
    }

    const sh = found.sheet;
    const targetRow = found.row;

    // Get headers to find column indices
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const agentNetCommIndex = findCol(headers, 'Agent Net Comm (₱)');
    
    // Find the columns we need - if they don't exist, we'll create them
    let releasedColIndex = findCol(headers, 'Released Commission');
    let receivablesColIndex = findCol(headers, 'Receivables');
    let statusColIndex = findCol(headers, 'Commission Status (%)');
    
    if (agentNetCommIndex === -1) {
      return { success: false, error: "Required columns not found" };
    }
    
    // If columns don't exist, add them
    if (releasedColIndex === -1) {
      const lastCol = sh.getLastColumn();
      sh.getRange(1, lastCol + 1).setValue('Released Commission');
      releasedColIndex = lastCol;
    }
    if (receivablesColIndex === -1) {
      const lastCol = sh.getLastColumn();
      sh.getRange(1, lastCol + 1).setValue('Receivables');
      receivablesColIndex = lastCol;
    }
    if (statusColIndex === -1) {
      const lastCol = sh.getLastColumn();
      sh.getRange(1, lastCol + 1).setValue('Commission Status (%)');
      statusColIndex = lastCol;
    }
    
    // Get Agent Net Comm
    const agentNetComm = parseFloat(sh.getRange(targetRow, agentNetCommIndex + 1).getValue()) || 0;
    
    // Get current released amount
    let currentReleased = parseFloat(sh.getRange(targetRow, releasedColIndex + 1).getValue()) || 0;

    const writeReleaseColumns = (released, receivables, status) => {
      const columns = [
        [releasedColIndex, released],
        [receivablesColIndex, receivables],
        [statusColIndex, status]
      ];
      const firstCol = Math.min(releasedColIndex, receivablesColIndex, statusColIndex);
      const lastCol = Math.max(releasedColIndex, receivablesColIndex, statusColIndex);

      if (lastCol - firstCol === columns.length - 1) {
        const values = new Array(columns.length);
        columns.forEach(([column, value]) => { values[column - firstCol] = value; });
        sh.getRange(targetRow, firstCol + 1, 1, columns.length).setValues([values]);
        return;
      }

      sh.getRange(targetRow, releasedColIndex + 1).setValue(released);
      sh.getRange(targetRow, receivablesColIndex + 1).setValue(receivables);
      sh.getRange(targetRow, statusColIndex + 1).setValue(status);
    };
    
    if (releaseType === 'full') {
      // Release all commissions at once
      currentReleased = Math.max(0, Math.min(amount, agentNetComm));
      const receivables = agentNetComm - currentReleased;
      const statusText = '100%';
      
      writeReleaseColumns(currentReleased, receivables, statusText);
      
      return { 
        success: true, 
        released: currentReleased, 
        receivables: receivables,
        percentage: statusText
      };
    }
    
    // Handle regular releases (dp, loan, cashadvance)
    if (isReleased) {
      currentReleased += amount;
    } else {
      currentReleased -= amount;
    }
    
    // Ensure no negative values and not exceeding total commission
    currentReleased = Math.max(0, Math.min(currentReleased, agentNetComm));
    
    // Calculate receivables
    const receivables = agentNetComm - currentReleased;
    
    // Calculate percentage
    let statusText = '0%';
    if (agentNetComm > 0) {
      const percentage = (currentReleased / agentNetComm) * 100;
      statusText = percentage.toFixed(1) + '%';
      if (percentage >= 99.99) statusText = '100%';
    }
    
    // Update all columns
    writeReleaseColumns(currentReleased, receivables, statusText);
    
    return { 
      success: true, 
      released: currentReleased, 
      receivables: receivables,
      percentage: statusText
    };
  } catch (error) {
    console.error('Error in updateCommissionRelease:', error);
    return { success: false, error: error.toString() };
  }
}



function generateCommissionSlip(saleId) {
  try {
    const currentYear = new Date().getFullYear();
    const sheetName = currentYear + " Sales";
    const commissions = getCommissions(currentYear);
    const sale = commissions.find(s => s['Sale ID'] === saleId);
    
    if (!sale) {
      return { success: false, error: "Sale not found: " + saleId };
    }
    
    const slipData = {
      success: true,
      slip: {
        saleId: sale['Sale ID'],
        reservationDate: sale['Reservation Date'],
        salesAgent: sale['Sales Agent'],
        developer: sale['Developer'],
        unitId: sale['Unit ID'],
        computedTSP: sale['Computed TSP'] || 0,
        companyGrossComm: sale['Company Gross Comm (₱)'] || 0,
        vatAmount: sale['Net VAT (₱)'] || 0,
        companyWithholdingTax: sale['Withholding Tax (Company) (₱)'] || 0,
        companyNetComm: sale['Company Net Comm (₱)'] || 0,
        agentGrossComm: sale['Agent Gross Comm (₱)'] || 0,
        vatShareAmount: sale['VAT Share (Agent) (₱)'] || 0,
        agentWithholdingTax: sale['Withholding Tax (Agent) (₱)'] || 0,
        agentNetComm: sale['Agent Net Comm (₱)'] || 0
      }
    };
    
    return slipData;
  } catch (error) {
    console.error("Error in generateCommissionSlip:", error.toString());
    return { success: false, error: error.toString() };
  }
}


function getAllCommissions() {
  const allSales = getAllSalesAcrossYears();
  
  // Transform sales data into commission format
  return allSales.map(sale => {
    const agentNetComm = parseFloat(sale['Agent Net Comm (₱)']) || 0;
    let releasedAmount = parseFloat(sale['Released Commission']) || 0;
    
    let receivablesAmount = agentNetComm - releasedAmount;
    let commissionPercentage = '0%';
    
    if (agentNetComm > 0) {
      const percentValue = (releasedAmount / agentNetComm) * 100;
      commissionPercentage = percentValue.toFixed(1) + '%';
      if (percentValue === 100) commissionPercentage = '100%';
    }
    
    let dpReleaseAmounts = [];
    const dpReleaseRaw = sale['DP Release Amount'] || '';
    if (dpReleaseRaw) {
      dpReleaseAmounts = dpReleaseRaw.toString().split(',').map(v => parseFloat(v.trim()));
    }
    
    const loanTakeoutAmount = parseFloat(sale['Loan Takeout Release Amount']) || 0;
    const cashAdvance = parseFloat(sale['Cash Advance']) || 0;
    
    return {
      'Sale ID': sale['Sale ID'] || '',
      'Reservation Date': sale['Reservation Date'] || '',
      'Sales Agent': sale['Sales Agent'] || '',
      'Developer': sale['Developer'] || '',
      'Project': sale['Project'] || '',
      'Unit ID': sale['Unit ID'] || '',
      'DP Term': sale['DP Term'] || '',
      'Computed TSP': sale['Computed TSP'] || 0,
      'Developer Comm Rate (%)': sale['Developer Comm Rate (%)'] || 0,
      'Company Gross Comm (₱)': sale['Company Gross Comm (₱)'] || 0,
      'Net VAT (₱)': sale['Net VAT (₱)'] || 0,
      'Withholding Tax (Company) (₱)': sale['Withholding Tax (Company) (₱)'] || 0,
      'Company Net Comm (₱)': sale['Company Net Comm (₱)'] || 0,
      'Agent Comm Rate (%)': sale['Agent Comm Rate (%)'] || 0,
      'Agent Gross Comm (₱)': sale['Agent Gross Comm (₱)'] || 0,
      'VAT Share (Agent) (₱)': sale['VAT Share (Agent) (₱)'] || 0,
      'Withholding Tax (Agent) (₱)': sale['Withholding Tax (Agent) (₱)'] || 0,
      'Agent Net Comm (₱)': agentNetComm,
      'Milestone Ratio': sale['Milestone Ratio'] || '--',
      'DP Tranche': sale['DP Tranche'] || '--',
      'Loan Takeout Tranche': sale['Loan Takeout Tranche'] || '--',
      'Released Commission': releasedAmount,
      'Receivables': receivablesAmount,
      'Commission Status': commissionPercentage,
      'DP Release Amounts': dpReleaseAmounts,
      'Loan Takeout Amount': loanTakeoutAmount,
      'Cash Advance': cashAdvance
    };
  });
}


function isCashAdvanceLine_(l) {
  return String(l.position || '').toUpperCase().trim() === 'SA' &&
         /\b(ca|cash\s*advance)\b/i.test(String(l.particulars || ''));
}

// Called when a CRH row flips Pending <-> Released.
// Each released CA row ADDS to col AD; reverting to Pending SUBTRACTS it.
function syncCashAdvanceFromRelease_(saleId, lines, isNowReleased, saleYear) {
  const caLines = (lines || []).filter(isCashAdvanceLine_);
  if (!caLines.length) return { skipped: true };

  const ss = getTargetSpreadsheet();
  const found = findSaleRowAcrossYearSheets_(ss, saleId, saleYear);
  if (!found) return { success: false, error: 'Sale not found: ' + saleId };

  const sh = found.sheet, row = found.row, h = found.headers;
  const adCol = findCol(h, 'Cash Advance');
  const devCol = findCol(h, 'Developer Comm Rate (%)');
  const agCol = findCol(h, 'Agent Comm Rate (%)');
  if (adCol === -1) return { success: false, error: 'Cash Advance column not found' };

  const devRate = parseFloat(sh.getRange(row, devCol + 1).getValue()) || 0;
  const agentRate = parseFloat(sh.getRange(row, agCol + 1).getValue()) || 0;

  // Agent net on this row -> dev-rate-level CA (what col AD stores)
  const saNet = caLines.reduce((s, l) => s + (parseFloat(l.net) || 0), 0);
  const thisRowCA = (devRate > 0 && agentRate > 0)
    ? Math.round((saNet / agentRate * devRate) * 100) / 100
    : saNet;

  const current = parseFloat(sh.getRange(row, adCol + 1).getValue()) || 0;
  const newTotal = isNowReleased
    ? Math.round((current + thisRowCA) * 100) / 100
    : Math.max(0, Math.round((current - thisRowCA) * 100) / 100);

  return updateCashAdvance(saleId, newTotal, saleYear);
}
