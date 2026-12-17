// ============================================================
// Commission Release Template — Server Include
// Extracted from Code.gs. Serves CommissionReleaseTemplate.html
// (its markup, styles, and inline script) to the client on demand,
// mirroring how includeSalesDashboard() serves SalesDashboard.html.
// ============================================================

// ── Include CommissionReleaseTemplate.html ──
//
// Wrapped in try/catch on purpose: google.script.run calls give the client
// NO error and hang the "Loading…" spinner forever if this throws (e.g. the
// HTML file was renamed/deleted, or getContent() fails for some other
// reason). Catching it here means the client's .then() still receives a
// value — an inline error message instead of the real template — so the
// spinner always resolves to *something* visible instead of hanging.
//
// NOTE: this only protects against failures inside this function. If the
// spinner is still stuck after this change, the far more common cause is a
// syntax/parse error somewhere else in the Apps Script project — GAS won't
// run ANY google.script.run call (including this one) if the project fails
// to compile, and it does so silently on the client. Open the Apps Script
// editor and run any function manually (e.g. select
// includeCommissionReleaseTemplate and click Run) — if the project has a
// compile error anywhere, it will surface immediately there.
function getCommissionRecipientSuggestions() {
  const sheet = getTargetSpreadsheet().getSheetByName('Agent Aliases');
  if (!sheet) throw new Error('Agent Aliases sheet was not found.');
  if (sheet.getLastRow() < 2) return [];
  const names = new Map();
  sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getDisplayValues().forEach(row => {
    const name = String(row[0] || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (!names.has(key)) names.set(key, { name: name, aliases: [] });
    String(row[1] || '').split(';').forEach(value => {
      const alias = value.trim();
      if (alias && names.get(key).aliases.indexOf(alias) === -1) names.get(key).aliases.push(alias);
    });
  });
  return Array.from(names.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function includeCommissionReleaseTemplate() {
  try {
    var html = HtmlService.createHtmlOutputFromFile('CommissionReleaseTemplate').getContent();
    if (!html) {
      throw new Error('CommissionReleaseTemplate.html returned empty content.');
    }
    return html;
  } catch (err) {
    Logger.log('includeCommissionReleaseTemplate failed: ' + err);
    return '<p style="color:red;padding:20px;">' +
      'Error loading Commission Release Template: ' + err.message +
      '<br><br>Check the Apps Script project — the HTML file may have been ' +
      'renamed or removed, or another file in the project has a compile error.' +
      '</p>';
  }
}

function debugSalesTabs() {
  const ss = getTargetSpreadsheet();
  const out = [];

  ss.getSheets().forEach(sh => {
    const name = sh.getName();
    if (!/\d{4}/.test(name)) return;          // only tabs that mention a year
    const exact = /^\d{4} Sales$/.test(name);
    out.push({
      tab: JSON.stringify(name),              // quotes reveal stray spaces
      exactMatch: exact,
      dataRows: Math.max(0, sh.getLastRow() - 1),
      columns: sh.getMaxColumns()
    });
  });
  Logger.log(JSON.stringify(out, null, 2));

  for (let y = 2020; y <= new Date().getFullYear(); y++) {
    let sales = -1, comm = -1;
    try { sales = getSales(y).length; } catch (e) { sales = 'ERR ' + e; }
    try { comm = getCommissions(String(y)).length; } catch (e) { comm = 'ERR ' + e; }
    Logger.log(y + ' -> getSales: ' + sales + ' | getCommissions: ' + comm);
  }
}

function debugBuyer_(buyerPart, year) {
  const q = String(buyerPart).toLowerCase();
  const hit = r => JSON.stringify(r).toLowerCase().indexOf(q) !== -1;

  const sales = getSales(year).filter(hit);
  Logger.log('getSales matches: ' + sales.length + '\n' + JSON.stringify(sales, null, 2));

  const comm = getCommissions(String(year)).filter(hit);
  Logger.log('getCommissions matches: ' + comm.length + '\n' + JSON.stringify(comm, null, 2));
}

function runDebugBuyer() {
  debugBuyer_('allado', 2024);   // change the name or year as needed
}
// NOTE: submitCommissionRelease(...) is implemented in Code.gs and
// registered on the client's `API` object (index.html). crtSubmitRelease()
// in CommissionReleaseTemplate.html calls it, which appends a row to the
// "Commission Release History" sheet and, when a Sale ID is linked, updates
// that sale's Milestone release progress too.
