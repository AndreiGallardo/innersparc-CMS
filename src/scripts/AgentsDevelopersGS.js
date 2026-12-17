// ============================================================
// AgentsDevelopersGS.gs — Agents & Developers Master Data
// ============================================================

function countDevelopers_() {
  const sh = getTargetSpreadsheet().getSheetByName(SHEET_DEVELOPERS);
  if (!sh || sh.getLastRow() < 2) return 0;
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues()
    .filter(r => String(r[0] || '').trim() !== '').length;
}


// ── Agents ──
function getAgents() {
  try {
    const ss = getTargetSpreadsheet();
    let sh = ss.getSheetByName(SHEET_AGENTS);
    
    if (!sh) {
      console.log("Agents sheet not found, creating it...");
      sh = ss.insertSheet(SHEET_AGENTS);
      const headers = ["Agent ID", "Full Name", "Email", "Phone", "License No.", "Date Hired", "Status"];
      sh.getRange(1, 1, 1, headers.length).setValues([headers])
        .setFontWeight("bold").setBackground("#222689").setFontColor("#ffffff");
      sh.setFrozenRows(1);
      sh.appendRow(["AGT-001", "Sample Agent", "agent@example.com", "09123456789", "PRC-12345", new Date().toLocaleDateString(), "Active"]);
    }
    
    if (sh.getLastRow() < 2) return [];
    
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    
    return rows.map(row => {
      const agent = {};
      headers.forEach((header, index) => {
        let value = row[index];
        if (value instanceof Date) {
          value = Utilities.formatDate(value, Session.getScriptTimeZone(), "MM/dd/yyyy");
        }
        if (header === 'Phone' && typeof value === 'number') {
          value = '0' + value.toString();
        }
        agent[header] = value;
      });
      return agent;
    });
  } catch (error) {
    console.error("Error in getAgents:", error.toString());
    return [];
  }
}

// ── Developers ──
// Ensures the Developers sheet physically has at least `neededCols` columns
// (A..L = 12) before we read/write that far. Without this, getRange()/
// setValue() throw "The number of columns in the range must be at most N"
// if the sheet was ever trimmed to its previously-used width.
function ensureDeveloperColumns(sh, neededCols) {
  const maxCols = sh.getMaxColumns();
  if (maxCols < neededCols) {
    sh.insertColumnsAfter(maxCols, neededCols - maxCols);
  }
}

function getDevelopers() {
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(SHEET_DEVELOPERS);
  
  if (!sh) return [];
  
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  
  // Get all columns including new columns (A through L)
  const neededCols = 12;
  const availableCols = Math.min(neededCols, sh.getMaxColumns());
  const rows = sh.getRange(2, 1, lastRow - 1, availableCols).getValues();
  
  // return rows.map((row, index) => ({
  //   'Developer ID': 'DEV-' + (index + 1).toString().padStart(3, '0'),
  //   'Developer Name': row[0] || '',
  //   'Developer Comm Rate (%)': row[1] || 0,
  //   'Agent Comm Rate (%)': row[2] || 0,
  //   'TSP Formula': row[5] || '',
  //   'VAT (%)': row[6] || 0,
  //   'Withholding Tax (%)': row[7] || 0,
  //   'LMF (%)': row[8] || 0,
  //   'TIN': row[9] || '',
  //   'Developer Address': row[10] || '',
  //   'Milestone Ratio (DP:LTO)': '', //no column
  //   'DP Term (Months)': 0, //no column
  //   'DP Release Frequency': 0, //no column
  //   'Project': row[0] || ''
  // }));

  return rows.map((row, index) => ({
    'Developer ID': 'DEV-' + (index + 1).toString().padStart(3, '0'),
    'Developer Name': row[0] || '',
    'Developer Comm Rate (%)': row[1] || 0,
    'Agent Comm Rate (%)': row[2] || 0,
    'TSP Formula': row[3] || '',
    'VAT (%)': row[4] || 0,
    'Withholding Tax (%)': row[5] || 0,
    'LMF (%)': row[6] || 0,
    'TIN': row[7] || '',
    'Developer Address': row[8] || '',
    'Milestone Ratio (DP:LTO)': row[9] || '',
    'DP Term (Months)': row[10] || '',
    'DP Release Frequency': row[11] || '',
    'Project': row[0] || ''
  }));
}

// ── ALL KNOWN AGENTS (Roster + Sales-derived) ──
// The Agents sheet is a thin, manually-maintained roster (often just a
// placeholder row) that doesn't reflect everyone who has actually
// transacted. The real source of truth for "who has sold something" is the
// per-year Sales sheets. This merges both so chatbot lookups can find any
// agent that appears in sales, even if nobody ever added them to the roster.
function getAllKnownAgents(allSales) {
  const roster = getAgents();
  const rosterNames = new Set(
    roster.map(a => (a['Full Name'] || '').toLowerCase().trim()).filter(Boolean)
  );

  const sales = allSales || getAllSalesAcrossYears();
  const salesOnlyNames = new Set();
  sales.forEach(s => {
    const name = (s['Sales Agent'] || '').toString().trim();
    if (name && !rosterNames.has(name.toLowerCase())) {
      salesOnlyNames.add(name);
    }
  });

  const synthetic = Array.from(salesOnlyNames).map(name => ({
    'Agent ID': 'N/A',
    'Full Name': name,
    'Email': '',
    'Phone': 'N/A',
    'License No.': 'N/A',
    'Date Hired': '',
    'Status': 'Active (from sales records)',
    'Team': 'N/A'
  }));

  return roster.concat(synthetic);
}

// ── ALL KNOWN DEVELOPERS (Roster + Sales-derived) ──
// Same idea as getAllKnownAgents(): the Developers sheet may be missing
// developers that already appear in actual sales transactions.
function getAllKnownDevelopers(allSales) {
  const roster = getDevelopers();
  const rosterNames = new Set(
    roster.map(d => (d['Developer Name'] || '').toLowerCase().trim()).filter(Boolean)
  );

  const sales = allSales || getAllSalesAcrossYears();
  const salesOnlyNames = new Set();
  sales.forEach(s => {
    const name = (s['Developer'] || '').toString().trim();
    if (name && !rosterNames.has(name.toLowerCase())) {
      salesOnlyNames.add(name);
    }
  });

  const synthetic = Array.from(salesOnlyNames).map(name => ({
    'Developer ID': 'N/A',
    'Developer Name': name,
    'Developer Comm Rate (%)': 0,
    'Agent Comm Rate (%)': 0,
    'TSP Formula': '',
    'VAT (%)': 0,
    'Withholding Tax (%)': 0,
    'LMF (%)': 0,
    'TIN': '',
    'Developer Address': '',
    'Milestone Ratio (DP:LTO)': '',
    'DP Term (Months)': '',
    'DP Release Frequency': '',
    'Project': name
  }));

  return roster.concat(synthetic);
}

function updateDeveloper(data) {
  try {
    const ss = getTargetSpreadsheet();
    const sh = ss.getSheetByName(SHEET_DEVELOPERS);
    
    if (!sh) {
      return { success: false, error: "Developers sheet not found" };
    }
    
    const lastRow = sh.getLastRow();
    let targetRow = -1;

    if (lastRow >= 2) {
      const developerNames = sh.getRange(2, 1, lastRow - 1, 1).getValues();

      // Find the row by original developer name
      for (let i = 0; i < developerNames.length; i++) {
        if (developerNames[i][0] === data.originalName) {
          targetRow = i + 2;
          break;
        }
      }

      if (targetRow === -1) {
        // If not found by original name, try by new name
        for (let i = 0; i < developerNames.length; i++) {
          if (developerNames[i][0] === data.developerName) {
            targetRow = i + 2;
            break;
          }
        }
      }
    }
    
    if (targetRow === -1) {
      return { success: false, error: "Developer not found" };
    }
    
    ensureDeveloperColumns(sh, 12);
    
    sh.getRange(targetRow, 1, 1, 3).setValues([[
      data.developerName,
      data.devCommRate,
      data.agentCommRate
    ]]);

    // Column 4 (D: TSP Formula) intentionally remains unchanged.
    sh.getRange(targetRow, 5, 1, 8).setValues([[
      data.vatRate,
      data.withholdingRate,
      data.lmfRate,
      data.tin || '',
      data.developerAddress || '',
      data.milestoneRatio || '',
      data.dpTermMonths || '',
      data.dpReleaseFrequency || ''
    ]]);
    
    return { success: true };
  } catch (error) {
    console.error("Error in updateDeveloper:", error.toString());
    return { success: false, error: error.toString() };
  }
}

function addDeveloper(data) {
  try {
    const ss = getTargetSpreadsheet();
    const sh = ss.getSheetByName(SHEET_DEVELOPERS);
    if (!sh) {
      return { success: false, error: "Developers sheet not found" };
    }
    ensureDeveloperColumns(sh, 12);
    sh.appendRow([
      data.developerName,      // A
      data.devCommRate,        // B
      data.agentCommRate,      // C
      "",                      // D: TSP Formula (empty)
      data.vatRate,            // E
      data.withholdingRate,    // F
      data.lmfRate,            // G
      data.tin || '',          // H: TIN
      data.address || '',      // I: Developer Address
      data.milestoneRatio || '',      // J: Milestone Ratio (DP:LTO)
      data.dpTermMonths || '',        // K: DP Term (Months)
      data.dpReleaseFrequency || ''   // L: DP Release Frequency
    ]);
    return { success: true };
  } catch (error) {
    console.error("Error in addDeveloper:", error.toString());
    return { success: false, error: error.toString() };
  }
}

function deleteDeveloper(devName) {
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(SHEET_DEVELOPERS);
  const data = sh.getDataRange().getValues();
  
  for (let i = data.length - 1; i >= 1; i--) {
    if (data[i][0] === devName) {
      sh.deleteRow(i + 1);
      return { success: true };
    }
  }
  return { success: false, error: "Developer not found" };
}

