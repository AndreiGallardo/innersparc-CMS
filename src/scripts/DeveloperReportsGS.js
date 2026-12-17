// Read-only Developer Reports API. No sale IDs, formulas or sheet formatting are changed.
function includeDeveloperReports() {
  return HtmlService.createHtmlOutputFromFile('DeveloperReports').getContent();
}

function getDeveloperReportData(year) {
  const ss = getTargetSpreadsheet();
  const sheets = ss.getSheets().filter(s => /^\d{4}\s+Sales$/i.test(s.getName()));
  const years = sheets.map(s => s.getName().match(/^\d{4}/)[0]).sort().reverse();
  const selected = String(year || years[0] || 'all');
  if (selected !== 'all' && years.indexOf(selected) === -1) throw new Error('Sales year not found.');
  // Use one roster spelling for case variants in filters and sales totals.
  const developers = new Map();
  const canonicalDeveloper = value => {
    const name = String(value || '').trim();
    const key = name.toLowerCase();
    if (name && !developers.has(key)) developers.set(key, name);
    return developers.get(key) || '';
  };
  const master = ss.getSheetByName('Developers');
  if (master && master.getLastRow() > 1) {
    master.getRange(2, 1, master.getLastRow() - 1, 1).getValues().forEach(r => {
      canonicalDeveloper(r[0]);
    });
  }
  // Scope project names to each developer; preserve the first display spelling.
  const projects = new Map();
  const canonicalProject = (developer, value) => {
    const name = String(value || '').trim().replace(/\s+/g, ' ') || 'Unspecified project';
    const key = JSON.stringify([developer.toLowerCase(), name.toLowerCase()]);
    if (!projects.has(key)) projects.set(key, name);
    return projects.get(key);
  };
  const sales = [];
  const warnings = [];
  sheets.filter(s => selected === 'all' || s.getName().startsWith(selected)).forEach(sheet => {
    const values = sheet.getDataRange().getValues();
    const headers = (values.shift() || []).map(h => String(h).replace(/\*+$/, '').trim().toLowerCase());
    const col = names => headers.findIndex(h => names.indexOf(h) !== -1);
    const dev = col(['developer', 'developer name']);
    const project = col(['project', 'project name']);
    const date = col(['reservation date']);
    const tcp = col(['tcp', 'active sales amount', 'active sales amount (₱)']);
    const status = col(['commission status', 'commission status label', 'sale status', 'sales status', 'status']);
    if (dev < 0 || project < 0 || date < 0 || tcp < 0) {
      throw new Error(sheet.getName() + ': required Developer, Project, Reservation Date or TCP column is missing.');
    }
    if (status < 0) warnings.push(sheet.getName() + ': no cancellation status column; these records are counted as non-cancelled.');
    values.forEach(row => {
      const developerName = String(row[dev] || '').trim();
      if (!developerName || !row[date]) return;
      const developer = canonicalDeveloper(developerName);
      const rawDate = row[date];
      const parsed = rawDate instanceof Date ? rawDate : new Date(rawDate);
      const valid = !isNaN(parsed.getTime());
      const state = status < 0 ? '' : String(row[status] || '').trim().toUpperCase();
      const amount = typeof row[tcp] === 'number' ? row[tcp] : Number(String(row[tcp] || '').replace(/[₱,\s]/g, ''));
      sales.push({developer, project: canonicalProject(developer, row[project]),
        month: valid ? Utilities.formatDate(parsed, ss.getSpreadsheetTimeZone(), 'yyyy-MM') : '',
        cancelled: /^(CANCELLED|CANCELED)$/.test(state), tcp: Number.isFinite(amount) ? amount : 0});
    });
  });
  return {years, year: selected, developers: Array.from(developers.values()).sort((a, b) => a.localeCompare(b)), sales, warnings,
    updatedAt: new Date().toISOString()};
}
