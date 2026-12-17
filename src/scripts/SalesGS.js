// ============================================================
// SalesGS.gs — Sales Records, Year Discovery & Sales Dashboard
// ============================================================

// ── Auto-generate Sale IDs for existing data ──
// Rewritten for performance: the original version issued one
// getRange(row,col).getValue()/.setValue() Apps Script service call PER ROW,
// which is slow at scale. This now does a single batched read of the whole
// Sale ID column and, only if anything is missing, a single batched write.
// It also short-circuits via CacheService so a sheet already confirmed clean
// isn't rescanned on every chatbot message (this gets called from
// getCommissions()/getAllSalesAcrossYears(), which run on every chat turn).
function ensureSaleIds(sheetName) {
  const cache = CacheService.getScriptCache();
  const cacheKey = 'sale_ids_ensured_' + sheetName;
  if (cache.get(cacheKey)) {
    return { success: true, updatedCount: 0, cached: true };
  }

  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(sheetName);

  if (!sh) return { success: false, error: "Sales sheet not found" };

  const lastRow = sh.getLastRow();
  if (lastRow < 2) {
    cache.put(cacheKey, '1', 3600);
    return { success: true, message: "No data rows" };
  }

  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const saleIdColumnIndex = findCol(headers, 'Sale ID');

  if (saleIdColumnIndex === -1) {
    return { success: false, error: "Sale ID column not found" };
  }

  const numRows = lastRow - 1;
  const saleIdRange = sh.getRange(2, saleIdColumnIndex + 1, numRows, 1);
  const saleIdValues = saleIdRange.getValues();

  let updatedCount = 0;
  const ts = new Date().getTime();
  const newValues = saleIdValues.map(row => {
    const val = row[0];
    if (!val || val === '') {
      updatedCount++;
      // ts + updatedCount keeps generated IDs unique even when many rows are
      // backfilled in the same batch (plain generateId() alone can collide
      // if called many times within the same millisecond).
      return ['SALE-' + (ts + updatedCount).toString().slice(-6)];
    }
    return [val];
  });

  if (updatedCount > 0) {
    saleIdRange.setValues(newValues);
  }

  cache.put(cacheKey, '1', 3600); // don't re-check this sheet again for an hour
  return { success: true, updatedCount };
}


// ── Get Sales with Full Commission Data using 0-based Column Indexing ──
// ── Get Sales with Full Commission Data using 0-based Column Indexing ──
function getSales(year) {
  // ALL YEARS
  if (String(year).toLowerCase() === 'all') {
    const years = getAvailableYears();
    let all = [];

    years.forEach(y => {
      all = all.concat(getSalesForYear_(y));
    });

    return all;
  }

  // SINGLE YEAR
  return getSalesForYear_(year);
}


// ── Get Sales for One Year ──
function getSalesForYear_(year) {
  const sheetName = year + " Sales";
  const ss = getTargetSpreadsheet();
  let sh = ss.getSheetByName(sheetName);

  if (!sh) {
    Logger.log(`Sheet ${sheetName} not found`);
    return [];
  }

  ensureSaleIds(sheetName);

  if (sh.getLastRow() < 2) return [];

  // // Read columns A-U (21 columns, indices 0-20)
  // const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 21).getValues();

  // Read columns A-AE (31 columns, indices 0-30)
  const numCols = Math.min(31, sh.getMaxColumns());
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, numCols).getValues();

  return rows.map(row => {
    let reservationDate = row[0];

    if (reservationDate instanceof Date) {
      reservationDate = Utilities.formatDate(
        reservationDate,
        Session.getScriptTimeZone(),
        "MM/dd/yyyy"
      );
    }

    return {
      'Reservation Date': reservationDate || '',
      'Sales Agent': row[1] || '',
      'Developer': row[2] || '',
      'Project': row[3] || '',
      'Unit ID': row[4] || '',
      "Buyer's Name": row[5] || '',
      'DP Term': row[6] || '',
      'ACTIVE SALES AMOUNT': parseFloat(row[7]) || 0,
      'Computed TSP': parseFloat(row[9]) || 0,
      'Company Gross Comm (₱)': parseFloat(row[11]) || 0,
      'Net VAT (₱)': parseFloat(row[12]) || 0,
      'Withholding Tax (Company) (₱)': parseFloat(row[13]) || 0,
      'Company Net Comm (₱)': parseFloat(row[14]) || 0,
      'Agent Gross Comm (₱)': parseFloat(row[16]) || 0,
      'VAT Share (Agent) (₱)': parseFloat(row[17]) || 0,
      'Withholding Tax (Agent) (₱)': parseFloat(row[18]) || 0,
      'Agent Net Comm (₱)': parseFloat(row[19]) || 0,
      'Developer Comm Rate (%)': parseFloat(row[10]) || 0,
      'Agent Comm Rate (%)': parseFloat(row[15]) || 0,
      'Sale ID': row[20] || '',
      'Commission Status': row[30] || ''
    };
  });
}

// ── Update a sale's Commission Status (ONGOING / FULL COMM / CANCELLED / blank) ──
function updateSaleStatus(saleId, newStatus) {
  try {
    const ss = getTargetSpreadsheet();
    const found = findSaleRowAcrossYearSheets_(ss, saleId);
    if (!found) return { success: false, error: 'Sale not found: ' + saleId };

    const allowed = ['ONGOING', 'FULL COMM', 'CANCELLED', ''];
    const status = String(newStatus || '').trim().toUpperCase();
    if (allowed.indexOf(status) === -1) {
      return { success: false, error: 'Invalid status: ' + newStatus };
    }

    // Column AE (31) holds the Commission Status shown in Sales Records
    let colIdx = findCol(found.headers, 'Commission Status');
    if (colIdx === -1) colIdx = 30; // fallback to AE

    found.sheet.getRange(found.row, colIdx + 1).setValue(status);
    return { success: true, status: status };
  } catch (error) {
    return { success: false, error: error.toString() };
  }
}


function recordSale(data) {
  const currentYear = new Date().getFullYear();
  const sheetName = currentYear + " Sales";
  const ss = getTargetSpreadsheet();
  let sh = ss.getSheetByName(sheetName);

  if (!sh) {
    sh = ss.insertSheet(sheetName);
    const headers = ["Reservation Date", "Sales Agent", "Developer", "Project", "Unit ID", "Buyer's Name",
      "DP Term", "ACTIVE SALES AMOUNT", "Agent ID", "Computed TSP", "Developer Comm Rate (%)",
      "Company Gross Comm (₱)", "Net VAT (₱)", "Withholding Tax (Company) (₱)",
      "Company Net Comm (₱)", "Agent Comm Rate (%)", "Agent Gross Comm (₱)",
      "VAT Share (Agent) (₱)", "Withholding Tax (Agent) (₱)", "Agent Net Comm (₱)",
      "Sale ID", "Milestone Ratio", "DP Tranche", "Loan Takeout Tranche"];
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight("bold").setBackground("#222689").setFontColor("#ffffff");
    sh.setFrozenRows(1);
  }

  const tsp = parseFloat(data.computedTSP) || 0;
  const devCommRate = parseFloat(data.devCommRate) || 0;
  const agentCommRate = parseFloat(data.agentCommRate) || 0;
  const vatRate = parseFloat(data.vatRate) || 12;
  const withholdingRate = parseFloat(data.withholdingRate) || 5;

  const companyGross = tsp * devCommRate / 100;
  const vatAmount = companyGross * vatRate / 100;
  const companyWithholdingTax = companyGross * withholdingRate / 100;
  const companyNet = companyGross - vatAmount - companyWithholdingTax;

  const agentGross = tsp * agentCommRate / 100;
  const vatShareAmount = agentGross * vatRate / 100;
  const agentWithholdingTax = agentGross * withholdingRate / 100;
  const agentNet = agentGross - vatShareAmount - agentWithholdingTax;

  const saleId = generateId("SALE");
  const lastRow = sh.getLastRow();
  const nextRow = lastRow + 1;

  const rowData = [
    data.reservationDate,
    data.agentName,
    data.developerName,
    data.project,
    data.unitId,
    data.buyerName,
    data.dpTerm,
    data.activeSalesAmount,
    data.agentId,
    data.computedTSP,
    devCommRate,
    companyGross,
    vatAmount,
    companyWithholdingTax,
    companyNet,
    agentCommRate,
    agentGross,
    vatShareAmount,
    agentWithholdingTax,
    agentNet,
    saleId,
    "--",
    "--",
    "--"
  ];

  sh.getRange(nextRow, 1, 1, rowData.length).setValues([rowData]);

  return {
    success: true,
    saleId,
    companyGross,
    vatAmount,
    companyWithholdingTax,
    companyNet,
    agentGross,
    vatShareAmount,
    agentWithholdingTax,
    agentNet
  };
}


// ── Get ALL Sales Across All Years using 0-based Column Indexing ──
function getAllSalesAcrossYears() {
  const ss = getTargetSpreadsheet();
  const allSheets = ss.getSheets();
  const allSales = [];
  const salesSheetRegex = /^\d{4} Sales$/;

  for (let i = 0; i < allSheets.length; i++) {
    const sheet = allSheets[i];
    const sheetName = sheet.getName();

    if (salesSheetRegex.test(sheetName)) {
      Logger.log(`Reading data from: ${sheetName}`);

      if (sheet.getLastRow() > 1) {
        // Backfill any blank Sale ID cells first — this function only keeps
        // rows where row[20] (Sale ID) is truthy (see `if (row[20])` below),
        // so an un-backfilled sheet would silently omit real transactions.
        ensureSaleIds(sheetName);

        const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 21).getValues();

        rows.forEach(row => {
          let reservationDate = row[0];
          if (reservationDate instanceof Date) {
            reservationDate = Utilities.formatDate(reservationDate, Session.getScriptTimeZone(), "MM/dd/yyyy");
          }

          if (row[20]) {
            allSales.push({
              'Reservation Date': reservationDate || '',
              'Sales Agent': row[1] || '',
              'Developer': row[2] || '',
              'Project': row[3] || '',
              'Unit ID': row[4] || '',
              "Buyer's Name": row[5] || '',
              'DP Term': row[6] || '',
              'ACTIVE SALES AMOUNT': parseFloat(row[7]) || 0,
              'Computed TSP': parseFloat(row[9]) || 0,
              'Company Gross Comm (₱)': parseFloat(row[11]) || 0,
              'Net VAT (₱)': parseFloat(row[12]) || 0,  // Net AFTER VAT deduction
              'Withholding Tax (Company) (₱)': parseFloat(row[13]) || 0,
              'Company Net Comm (₱)': parseFloat(row[14]) || 0,
              'Agent Gross Comm (₱)': parseFloat(row[16]) || 0,
              'VAT Share (Agent) (₱)': parseFloat(row[17]) || 0,
              'Withholding Tax (Agent) (₱)': parseFloat(row[18]) || 0,
              'Agent Net Comm (₱)': parseFloat(row[19]) || 0,
              'Developer Comm Rate (%)': parseFloat(row[10]) || 0,
              'Agent Comm Rate (%)': parseFloat(row[15]) || 0,
              'Sale ID': row[20] || ''
            });
          }
        });
      }
    }
  }

  Logger.log(`Total sales records found: ${allSales.length}`);
  return allSales;
}

/**
 * Gets commissions data from ALL years
 * Returns combined array of commission records
 */

function getYearRange() {
  const ss = getTargetSpreadsheet();
  const allSheets = ss.getSheets();
  const salesSheetRegex = /^\d{4} Sales$/;
  const years = [];

  for (let i = 0; i < allSheets.length; i++) {
    const sheet = allSheets[i];
    const sheetName = sheet.getName();
    if (salesSheetRegex.test(sheetName)) {
      const yearMatch = sheetName.match(/(\d{4})/);
      if (yearMatch) {
        years.push(parseInt(yearMatch[1]));
      }
    }
  }

  if (years.length === 0) return "No data";
  if (years.length === 1) return years[0].toString();

  years.sort((a, b) => a - b);
  return `${years[0]} - ${years[years.length - 1]}`;
}

// ── Get Available Years from Sales Sheets ──
function getAvailableYears() {
  const ss = getTargetSpreadsheet();
  const allSheets = ss.getSheets();
  const salesSheetRegex = /^\d{4} Sales$/;
  const years = [];

  for (let i = 0; i < allSheets.length; i++) {
    const sheet = allSheets[i];
    const sheetName = sheet.getName();
    if (salesSheetRegex.test(sheetName)) {
      const yearMatch = sheetName.match(/(\d{4})/);
      if (yearMatch) {
        years.push(parseInt(yearMatch[1]));
      }
    }
  }

  return years;
}

function initializeSaleIds() {
  const currentYear = new Date().getFullYear();
  const sheetName = currentYear + " Sales";
  const result = ensureSaleIds(sheetName);
  console.log(`Initialized ${result.updatedCount} Sale IDs`);
  return result;
}

function updateSaleFromSlip(data) {
  try {
    const currentYear = new Date().getFullYear();
    const sheetName = currentYear + " Sales";
    const ss = getTargetSpreadsheet();
    const sh = ss.getSheetByName(sheetName);

    if (!sh) {
      return { success: false, error: "Sales sheet not found" };
    }

    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const saleIdColumnIndex = findCol(headers, 'Sale ID');

    if (saleIdColumnIndex === -1) {
      return { success: false, error: "Sale ID column not found" };
    }

    const lastRow = sh.getLastRow();
    let targetRow = -1;

    for (let i = 2; i <= lastRow; i++) {
      const saleId = sh.getRange(i, saleIdColumnIndex + 1).getValue();
      if (saleId === data.saleId) {
        targetRow = i;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, error: "Sale not found: " + data.saleId };
    }

    const updates = [
      { header: 'Reservation Date', value: data.reservationDate },
      { header: 'Sales Agent', value: data.salesAgent },
      { header: 'Developer', value: data.developer },
      { header: 'Unit ID', value: data.unitId },
      { header: 'Computed TSP', value: data.computedTSP },
      { header: 'Company Gross Comm (₱)', value: data.companyGrossComm },
      { header: 'Net VAT (₱)', value: data.vatAmount },
      { header: 'Withholding Tax (Company) (₱)', value: data.companyWithholdingTax },
      { header: 'Company Net Comm (₱)', value: data.companyNetComm },
      { header: 'Agent Gross Comm (₱)', value: data.agentGrossComm },
      { header: 'VAT Share (Agent) (₱)', value: data.vatShareAmount },
      { header: 'Withholding Tax (Agent) (₱)', value: data.agentWithholdingTax },
      { header: 'Agent Net Comm (₱)', value: data.agentNetComm }
    ];

    for (const update of updates) {
      const colIndex = findCol(headers, update.header);
      if (colIndex !== -1) {
        sh.getRange(targetRow, colIndex + 1).setValue(update.value);
      }
    }

    return { success: true };

  } catch (error) {
    console.error("Error in updateSaleFromSlip:", error.toString());
    return { success: false, error: error.toString() };
  }
}

// ── Include SalesDashboard.html ──
function includeSalesDashboard() {
  return HtmlService.createHtmlOutputFromFile('SalesDashboard').getContent();
}

// ── Sales Dashboard Backend Functions ──
// Add these to your CMS code.gs file


function getSalesData(month, year, team) {
  var sheetName = "Form Responses " + year;
  var ss = getSpreadsheetById_(SALES_SHEET_ID);
  var sh = ss.getSheetByName(sheetName);

  if (!sh) {
    return {
      reservationSales: 0,
      activeSales: 0,
      cancelledSales: 0,
      activePercent: "0",
      cancelledPercent: "0"
    };
  }

  var rows = sh.getDataRange().getValues();
  rows.shift(); // Remove header

  var reservation = 0, active = 0, cancelled = 0;

  rows.forEach(function (r) {
    var dateVal = r[2];    // Column C - Reservation Date
    var rowTeam = r[11];   // Column L - Team
    var resVal = parseFloat(r[5]) || 0;  // Column F - Reservation Sales
    var cancelledVal = parseFloat(r[15]) || 0; // Column P - Cancelled
    var activeVal = parseFloat(r[16]) || 0; // Column Q - Active Sales

    var teamMatch = team ? rowTeam === team : ALLOWED_TEAMS.indexOf(rowTeam) !== -1;

    if (dateVal && teamMatch) {
      var date = new Date(dateVal);
      var rowYear = date.getFullYear();

      if (rowYear === year && isMonthMatch(month, date)) {
        reservation += resVal;
        active += activeVal;
        cancelled += cancelledVal;
      }
    }
  });

  var total = active + cancelled;
  var activePct = total ? (active / total) * 100 : 0;
  var cancelledPct = total ? (cancelled / total) * 100 : 0;

  return {
    reservationSales: reservation,
    activeSales: active,
    cancelledSales: cancelled,
    activePercent: activePct.toFixed(1),
    cancelledPercent: cancelledPct.toFixed(1)
  };
}

function getRecentSales(month, year, team) {
  var sheetName = "Form Responses " + year;
  var ss = getSpreadsheetById_(SALES_SHEET_ID);
  var sh = ss.getSheetByName(sheetName);

  if (!sh) return [];

  var rows = sh.getDataRange().getValues();
  rows.shift(); // Remove header

  var results = [];

  rows.forEach(function (r) {
    if (!r[2] || !r[16]) return;
    var activeAmount = parseFloat(r[16]) || 0;
    if (activeAmount <= 0) return;

    var rowTeam = r[11];
    var teamMatch = team ? rowTeam === team : ALLOWED_TEAMS.indexOf(rowTeam) !== -1;
    if (!teamMatch) return;

    var date = new Date(r[2]);
    var rowYear = date.getFullYear();
    if (rowYear === year && isMonthMatch(month, date)) {
      results.push({
        date: Utilities.formatDate(new Date(r[2]), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
        amount: parseFloat(r[16]) || 0,
        project: r[6] || '',
        developer: r[7] || '',
        agent: r[8] || '',
        team: r[11] || '',
        agentPic: r[23] || '',
        projectLogo: r[22] || ''
      });
    }
  });

  results.sort(function (a, b) {
    return new Date(b.date) - new Date(a.date);
  });

  return results.slice(0, 5);
}

function getTopAgents(month, year, team) {
  var sheetName = "Form Responses " + year;
  var ss = getSpreadsheetById_(SALES_SHEET_ID);
  var sh = ss.getSheetByName(sheetName);

  if (!sh) return [];

  var rows = sh.getDataRange().getValues();
  rows.shift();

  var agentMap = {};

  rows.forEach(function (r) {
    if (!r[2]) return;
    var rowTeam = r[11];
    var teamMatch = team ? rowTeam === team : ALLOWED_TEAMS.indexOf(rowTeam) !== -1;
    if (!teamMatch) return;

    var date = new Date(r[2]);
    if (date.getFullYear() !== year || !isMonthMatch(month, date)) return;

    var agent = r[8];
    var amount = parseFloat(r[16]) || 0;
    var picture = r[23];

    if (!agent || amount === 0) return;
    if (!agentMap[agent]) agentMap[agent] = { name: agent, amount: 0, picture: picture };
    agentMap[agent].amount += amount;
  });

  var result = [];
  for (var key in agentMap) {
    result.push(agentMap[key]);
  }
  result.sort(function (a, b) { return b.amount - a.amount; });
  return result.slice(0, 5);
}

function getTopSupervisors(month, year, team) {
  var sheetName = "Form Responses " + year;
  var ss = getSpreadsheetById_(SALES_SHEET_ID);
  var sh = ss.getSheetByName(sheetName);

  if (!sh) return [];

  var rows = sh.getDataRange().getValues();
  rows.shift();

  var supervisorMap = {};

  rows.forEach(function (r) {
    if (!r[2]) return;
    var rowTeam = r[11];
    var teamMatch = team ? rowTeam === team : ALLOWED_TEAMS.indexOf(rowTeam) !== -1;
    if (!teamMatch) return;

    var date = new Date(r[2]);
    if (date.getFullYear() !== year || !isMonthMatch(month, date)) return;

    var supervisor = r[9];
    var amount = parseFloat(r[16]) || 0;
    var picture = r[24];

    if (!supervisor || supervisor.trim() === "" || supervisor === "N/A" || amount === 0) return;
    if (!supervisorMap[supervisor]) supervisorMap[supervisor] = { name: supervisor, amount: 0, picture: picture };
    supervisorMap[supervisor].amount += amount;
  });

  var result = [];
  for (var key in supervisorMap) {
    result.push(supervisorMap[key]);
  }
  result.sort(function (a, b) { return b.amount - a.amount; });
  return result.slice(0, 5);
}

function getTopManagers(month, year, team) {
  var sheetName = "Form Responses " + year;
  var ss = getSpreadsheetById_(SALES_SHEET_ID);
  var sh = ss.getSheetByName(sheetName);

  if (!sh) return [];

  var rows = sh.getDataRange().getValues();
  rows.shift();

  var managerMap = {};

  rows.forEach(function (r) {
    if (!r[2]) return;
    var rowTeam = r[11];
    var teamMatch = team ? rowTeam === team : ALLOWED_TEAMS.indexOf(rowTeam) !== -1;
    if (!teamMatch) return;

    var date = new Date(r[2]);
    if (date.getFullYear() !== year || !isMonthMatch(month, date)) return;

    var manager = r[10];
    var amount = parseFloat(r[16]) || 0;
    var picture = r[25];

    if (!manager || amount === 0) return;
    if (!managerMap[manager]) managerMap[manager] = { name: manager, amount: 0, picture: picture };
    managerMap[manager].amount += amount;
  });

  var result = [];
  for (var key in managerMap) {
    result.push(managerMap[key]);
  }
  result.sort(function (a, b) { return b.amount - a.amount; });
  return result.slice(0, 5);
}

function getTopProjects(month, year, team) {
  var sheetName = "Form Responses " + year;
  var ss = getSpreadsheetById_(SALES_SHEET_ID);
  var sh = ss.getSheetByName(sheetName);

  if (!sh) return [];

  var rows = sh.getDataRange().getValues();
  rows.shift();

  var projectMap = {};

  rows.forEach(function (r) {
    if (!r[2]) return;
    var rowTeam = r[11];
    var teamMatch = team ? rowTeam === team : ALLOWED_TEAMS.indexOf(rowTeam) !== -1;
    if (!teamMatch) return;

    var date = new Date(r[2]);
    if (date.getFullYear() !== year || !isMonthMatch(month, date)) return;

    var project = r[6];
    var amount = parseFloat(r[16]) || 0;
    var picture = r[22];

    if (!project || amount === 0) return;
    if (!projectMap[project]) projectMap[project] = { name: project, amount: 0, picture: picture, homes: 0 };
    projectMap[project].amount += amount;
    projectMap[project].homes += 1;
  });

  var result = [];
  for (var key in projectMap) {
    result.push(projectMap[key]);
  }
  result.sort(function (a, b) { return b.amount - a.amount; });
  return result.slice(0, 5);
}

function getTopDevelopers(month, year, team) {
  var sheetName = "Form Responses " + year;
  var ss = getSpreadsheetById_(SALES_SHEET_ID);
  var sh = ss.getSheetByName(sheetName);

  if (!sh) return [];

  var rows = sh.getDataRange().getValues();
  rows.shift();

  var developerMap = {};

  rows.forEach(function (r) {
    if (!r[2]) return;
    var rowTeam = r[11];
    var teamMatch = team ? rowTeam === team : ALLOWED_TEAMS.indexOf(rowTeam) !== -1;
    if (!teamMatch) return;

    var date = new Date(r[2]);
    if (date.getFullYear() !== year || !isMonthMatch(month, date)) return;

    var developer = r[7];
    var amount = parseFloat(r[16]) || 0;
    var picture = r[21];

    if (!developer || amount === 0) return;
    if (!developerMap[developer]) developerMap[developer] = { name: developer, amount: 0, picture: picture, homes: 0 };
    developerMap[developer].amount += amount;
    developerMap[developer].homes += 1;
  });

  var result = [];
  for (var key in developerMap) {
    result.push(developerMap[key]);
  }
  result.sort(function (a, b) { return b.amount - a.amount; });
  return result.slice(0, 5);
}

function isMonthMatch(month, date) {
  var rowMonth = date.getMonth() + 1;

  if (month === 0) return true; // All Year
  if (month > 0) return rowMonth === month; // Specific month

  if (month === -5) return rowMonth >= 1 && rowMonth <= 6; // January-June
  if (month === -6) return rowMonth >= 7 && rowMonth <= 12; // July-December

  var quarter = -month;
  var startMonth = (quarter - 1) * 3 + 1;
  var endMonth = startMonth + 2;

  return rowMonth >= startMonth && rowMonth <= endMonth;
}

function testDashboardData(year) {
  Logger.log(`=== Testing Dashboard for ${year || 'all'} ===`);
  const data = getDashboardStats(year || 'all');

  Logger.log(`Total Sales: ${data.totalSales}`);
  Logger.log(`Total Gross Comm: ${data.totalCompanyGross}`);
  Logger.log(`Total Tax: ${data.totalTax}`);
  Logger.log(`Total Net Comm: ${data.totalAgentNet}`);
  Logger.log(`Total Developers: ${data.totalDevelopers}`);
  Logger.log(`Top Agents: ${JSON.stringify(data.topAgents)}`);
  Logger.log(`Recent Sales: ${JSON.stringify(data.recentSales)}`);

  return data;
}

function testSalesDashboardData() {
  const year = 2026; // Change to a year with data
  const month = 0; // All Year
  const team = ""; // All Teams

  const data = getSalesData(month, year, team);
  Logger.log("Sales Data: " + JSON.stringify(data));

  const recent = getRecentSales(month, year, team);
  Logger.log("Recent Sales: " + JSON.stringify(recent));

  const agents = getTopAgents(month, year, team);
  Logger.log("Top Agents: " + JSON.stringify(agents));
}

// ══════════════════════════════════════════════════════════
