// ============================================================
// Config.gs — Centralized Spreadsheet, Drive & Domain Constants
// ============================================================

// ── Target Spreadsheet ─────────────────────────────────────
// TEMPORARY: pointed at a test spreadsheet while connecting the Milestone
// tracker to the Commission Release Template (submit-by-Sale-ID flow), so
// testing doesn't write into the real production data below.
// Original production ID — restore this once testing is done:
const TARGET_SHEET_ID = "17woAyRfBJgQMhZ_SYarjKZwRNpO_2xlV49sQmzHrF6c";
// const TARGET_SHEET_ID = "1TJVunI2XHpUEBqqGn0jrJLAOkJpDjq0G4ZOFQwXzxqg";

const _spreadsheetByIdCache_ = new Map();

function getSpreadsheetById_(id) {
  if (!_spreadsheetByIdCache_.has(id)) {
    _spreadsheetByIdCache_.set(id, SpreadsheetApp.openById(id));
  }
  return _spreadsheetByIdCache_.get(id);
}

let _targetSs_ = null;
function getTargetSpreadsheet() {
  if (!_targetSs_) _targetSs_ = getSpreadsheetById_(TARGET_SHEET_ID);
  return _targetSs_;
}

// ── Chunked cache (CacheService caps each value at ~100KB) ──
const CACHE_CHUNK_ = 30000;

// ── Sheet Name Constants ────────────────────────────────────
const SHEET_DEVELOPERS = "Developers";
const SHEET_AGENTS = "Agents";


// ── Commission Release History sheet name ──
const SHEET_RELEASE_HISTORY = "Commission Release History";


const SALES_SHEET_ID = "1A-oSVCbEdDjwSREOo4jP2sVaby9Wsun-D_YbKQu9cgI";
const ALLOWED_TEAMS = [
  "Blazing SPARCS - Inhouse",
  "Flameborn Champions",
  "Shining Phoenix",
  "Feisty Heroine",
  "Fiery Achievers"
];


const INNER_SPARC_TEAMS = [
  'Blazing SPARCS - Inhouse',
  'Feisty Heroine',
  'Fiery Achievers',
  'Flameborn Champions',
  'Shining Phoenix'
];

/**
 * Gets the spreadsheet ID and sheet name for a given year (Report Card).
 * @param {string} year The year (2020-2026).
 * @return {object} An object containing spreadsheetId and sheetName.
 */

const AGENT_PORTAL_SALES_SHEET_ID = "1A-oSVCbEdDjwSREOo4jP2sVaby9Wsun-D_YbKQu9cgI";


const COMMISSION_RELEASE_DRIVE_FOLDER_ID = '1HXrNR3Osxq1cX51UhM8s3FxFVZM_mEtK'; //'1RjtI8rgqLc9cQCgJHLMqD2RRVizgZ9Y8'; //Commission Released


