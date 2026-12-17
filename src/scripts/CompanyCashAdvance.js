// Actual paid non-SA advances, grouped by the linked sale.
function companyCashAdvanceTotalsFromRows_(headers, rows) {
  const idCol = headers.indexOf('Sale ID');
  const statusCol = headers.indexOf('Status');
  const linesCol = headers.indexOf('Breakdown JSON');
  if (idCol < 0 || statusCol < 0 || linesCol < 0) {
    throw new Error('Release History is missing Sale ID, Status, or Breakdown JSON');
  }
  const totals = Object.create(null);
  rows.forEach(function(row) {
    const saleId = String(row[idCol] || '').trim();
    if (!saleId || String(row[statusCol] || '').trim().toLowerCase() !== 'released') return;
    const lines = JSON.parse(row[linesCol] || '[]');
    if (!Array.isArray(lines)) throw new Error('Invalid release breakdown for ' + saleId);
    lines.forEach(function(line) {
      const position = String(line.position || '').trim().toUpperCase();
      if (!position || position === 'SA' || !/\b(ca|cash\s*advance)\b/i.test(String(line.particulars || ''))) return;
      const net = Number(line.net);
      if (!Number.isFinite(net) || net < 0) throw new Error('Invalid CA amount for ' + saleId);
      totals[saleId] = (totals[saleId] || 0) + Math.round(net * 100);
    });
  });
  Object.keys(totals).forEach(function(id) { totals[id] /= 100; });
  return totals;
}

function getCompanyCashAdvanceTotals_() {
  const sheet = getTargetSpreadsheet().getSheetByName(SHEET_RELEASE_HISTORY);
  if (!sheet || sheet.getLastRow() < 2) return Object.create(null);
  const values = sheet.getDataRange().getValues();
  return companyCashAdvanceTotalsFromRows_(
    values[0].map(function(h) { return String(h || '').trim(); }), values.slice(1)
  );
}

function attachCompanyCashAdvances_(sales) {
  const totals = getCompanyCashAdvanceTotals_();
  return sales.map(function(sale) {
    sale['Company Cash Advance'] = totals[String(sale['Sale ID'] || '').trim()] || 0;
    return sale;
  });
}
