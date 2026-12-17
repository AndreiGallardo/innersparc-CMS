// ============================================================
// TSP_Formula.gs — Unified TSP Formula Copier for "<year> Sales" Sheets
// Consolidates the former per-year 2022/2023/2025/2026_TSP.gs scripts.
// ============================================================

/**
 * Applies row-adjusted TSP formulas from Column I into Column J across
 * all "<year> Sales" sheets (or a single sheet if targetYear is provided).
 * @param {number|string} [targetYear] Optional 4-digit year to scope the update.
 */
function applyFormulasAcrossSalesSheets(targetYear) {
  const ss = getTargetSpreadsheet();
  const yearFilter = targetYear != null && String(targetYear).trim() !== ""
    ? String(targetYear).trim() + " Sales"
    : null;

  ss.getSheets().forEach(function(sheet) {
    const name = sheet.getName();
    if (yearFilter ? name !== yearFilter : !/^\d{4} Sales$/.test(name)) return;

    const lastRow = sheet.getLastRow();
    for (let r = 2; r <= lastRow; r++) {
      const formulaText = sheet.getRange(r, 9).getValue(); // Column I
      if (formulaText && formulaText.toString().trim().startsWith("=")) {
        // Replace plain H references with H{row}, skipping locked $H$2
        const adjustedFormula = formulaText.replace(/(?<!\$)H(\d*)/g, "H" + r);
        sheet.getRange(r, 10).setFormula(adjustedFormula); // Column J
      }
    }
  });
}

/**
 * Copies Column I formulas to Column J when Column I is edited on any "<year> Sales" sheet.
 * Invoked from the single unified onEdit(e) trigger in Code.gs.
 */
function handleTspFormulaEdit_(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  const name = sheet.getName();
  const col = e.range.getColumn();
  const row = e.range.getRow();

  if (/^\d{4} Sales$/.test(name) && col == 9 && row > 1) {
    const formulaText = e.range.getValue();
    if (formulaText && formulaText.toString().trim().startsWith("=")) {
      sheet.getRange(row, 10).setFormula(formulaText);
    }
  }
}
