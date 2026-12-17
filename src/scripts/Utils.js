// ============================================================
// Utils.gs — Shared Cache, Sheet, ID & Agent Alias/Email Helpers
// ============================================================


function cachePutJson_(key, obj, ttl) {
  try {
    const json = JSON.stringify(obj);
    const n = Math.ceil(json.length / CACHE_CHUNK_) || 1;
    const entries = {};
    for (let i = 0; i < n; i++) entries[key + ':' + i] = json.substr(i * CACHE_CHUNK_, CACHE_CHUNK_);
    entries[key + ':n'] = String(n);
    CacheService.getScriptCache().putAll(entries, ttl);
  } catch (e) { console.warn('cachePutJson_ ' + key + ': ' + e); }
}

function cacheGetJson_(key) {
  try {
    const cache = CacheService.getScriptCache();
    const n = parseInt(cache.get(key + ':n'), 10);
    if (!n) return null;
    const keys = [];
    for (let i = 0; i < n; i++) keys.push(key + ':' + i);
    const parts = cache.getAll(keys);
    let json = '';
    for (let i = 0; i < n; i++) {
      const p = parts[key + ':' + i];
      if (p == null) return null;
      json += p;
    }
    return JSON.parse(json);
  } catch (e) { return null; }
}

function cacheRemoveJson_(key) {
  const cache = CacheService.getScriptCache();
  const n = parseInt(cache.get(key + ':n'), 10) || 0;
  const keys = [key + ':n'];
  for (let i = 0; i < n; i++) keys.push(key + ':' + i);
  cache.removeAll(keys);
}

// Version stamp: bumping it invalidates every dashboard cache entry at once.
function salesCacheVer_() {
  const cache = CacheService.getScriptCache();
  let v = cache.get('sales_ver');
  if (!v) { v = String(Date.now()); cache.put('sales_ver', v, 21600); }
  return v;
}
function clearSalesCaches_() {
  const cache = CacheService.getScriptCache();
  cache.put('sales_ver', String(Date.now()), 21600);
  cache.remove('avail_years');
}


// ── Shared: find which "<year> Sales" sheet + row holds a given Sale ID ──
// Every Milestone/Commission-Release update function used to hardcode
// `new Date().getFullYear() + " Sales"` as the sheet to search — which only
// works when the sale being released happens to sit in the CURRENT
// calendar year's tab. "Load from Existing Sale" (and the Milestone tab's
// own year selector) lets a sale from ANY year (2020–current) be loaded,
// so releasing a prior year's sale silently failed to find its row and
// never updated Milestone progress — the update functions would return
// "Sale not found" (swallowed by the caller's try/catch) while the
// Commission Release History row still got saved, making it look like
// "submit worked but nothing changed."
//
// This scans every sheet actually named "<yyyy> Sales" (skipping any
// "Copy of ..." / "... copy" duplicates, which don't match that exact
// pattern) for the matching Sale ID, checking the current year's sheet
// first since that's the common case. Callers no longer need to guess or
// hardcode which year a sale lives in.
function findSaleRowAcrossYearSheets_(ss, saleId, saleYear) {
  const wanted = String(saleId).trim();
  if (!wanted) return null;

  const year = String(saleYear == null ? '' : saleYear).trim();
  if (year && !/^\d{4}$/.test(year)) throw new Error('Invalid Sales Year: ' + year);
  const currentYearSheetName = new Date().getFullYear() + " Sales";
  const sheets = ss.getSheets()
    .filter(s => /^\d{4}\s+Sales$/i.test(s.getName()))
    .filter(s => !year || s.getName().match(/^\d{4}/)[0] === year)
    .sort((a, b) => {
      if (a.getName() === currentYearSheetName) return -1;
      if (b.getName() === currentYearSheetName) return 1;
      return 0;
    });

  let scopedMatch = null;
  for (const sh of sheets) {
    const lastRow = sh.getLastRow();
    if (lastRow < 2) continue;

    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const saleIdColIndex = findCol(headers, 'Sale ID');
    if (saleIdColIndex === -1) continue;

    const ids = sh.getRange(2, saleIdColIndex + 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      const val = ids[i][0];
      if (val !== '' && val !== null && String(val).trim() === wanted) {
        const match = { sheet: sh, row: i + 2, headers: headers, saleIdColIndex: saleIdColIndex };
        if (!year) return match;
        if (scopedMatch) throw new Error('Duplicate Sale ID ' + wanted + ' in ' + year + ' Sales.');
        scopedMatch = match;
      }
    }
  }
  return scopedMatch;
}


// ── Helper Functions ──
/**
 * Finds the 0-based column index matching a header name (trimmed, exact first then case-insensitive).
 */
function findCol(headers, name) {
  if (!Array.isArray(headers)) return -1;
  const target = String(name || '').trim();
  if (!target) return -1;
  const exact = headers.findIndex(h => String(h || '').trim() === target);
  if (exact !== -1) return exact;
  const lower = target.toLowerCase();
  return headers.findIndex(h => String(h || '').trim().toLowerCase() === lower);
}

function getSheetData(sheetName, startRow = 2) {
  try {
    const ss = getTargetSpreadsheet();
    const sh = ss.getSheetByName(sheetName);
    if (!sh) {
      console.error(`Sheet ${sheetName} not found`);
      return [];
    }
    
    const lastRow = sh.getLastRow();
    if (lastRow < startRow) return [];
    
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const rows = sh.getRange(startRow, 1, lastRow - startRow + 1, sh.getLastColumn()).getValues();
    
    return rows.map(row => {
      const obj = {};
      headers.forEach((h, i) => {
        let value = row[i];
        if (value instanceof Date) {
          value = Utilities.formatDate(value, Session.getScriptTimeZone(), "MM/dd/yyyy");
        }
        const cleanHeader = String(h || '').trim();
        obj[cleanHeader] = value;
      });
      return obj;
    });
  } catch (error) {
    console.error(`Error reading sheet ${sheetName}:`, error.toString());
    return [];
  }
}

function appendRow(sheetName, rowData) {
  const ss = getTargetSpreadsheet();
  const sh = ss.getSheetByName(sheetName);
  sh.appendRow(rowData);
}

function generateId(prefix) {
  return prefix + "-" + new Date().getTime().toString().slice(-6);
}


function extractYearFromDateStr_(str) {
  if (!str) return '';
  str = String(str).trim();
  let m = str.match(/^(\d{4})-\d{2}-\d{2}/);   // yyyy-MM-dd (native <input type="date">)
  if (m) return m[1];
  m = str.match(/\/(\d{4})$/);                  // MM/dd/yyyy
  if (m) return m[1];
  m = str.match(/(\d{4})/);                     // fallback: first 4-digit run
  return m ? m[1] : '';
}

// Called when Commission Release Template's "Submit Release" button fires.
// Writes a permanent history row, and — if a Sale ID was linked via
// "Load from Existing Sale" — adds the SA portion onto the sale's agent-side
// Released Commission and the non-SA portion onto its company-side
// Company Released Commission, reusing the same additive functions the
// Milestone tab itself uses, so both views can never disagree.


// ── Agent Alias Resolution ──
// Maps any known name variant (different formatting, nicknames, team-credit
// strings like "VIOLENTA, MANNY & ANNALYN") to one canonical agent name, read
// from the "Agent Aliases" sheet. Used everywhere an agent name is used as a
// lookup/grouping key (Drive folder name, Agent Portal picture lookup) so all
// variants of the same agent land in the same place.

// function normalizeAgentKey_(name) {
//   return String(name || '')
//     .toUpperCase()
//     .replace(/[.,]/g, '')
//     .replace(/\s+/g, ' ')
//     .trim();
// }

function normalizeAgentKey_(name) {
  return String(name || '')
    .toUpperCase()
    .replace(/[.,\/&\-'’]/g, ' ')   // treat all punctuation as a space
    .replace(/\s+/g, ' ')
    .trim();
}

// function getAgentAliasMap_() {
//   const cache = CacheService.getScriptCache();
//   const cached = cache.get('agent_alias_map_v1');
//   if (cached) {
//     try { return JSON.parse(cached); } catch (e) { /* fall through and rebuild */ }
//   }

//   const map = {};
//   try {
//     const ss = getTargetSpreadsheet();
//     const sh = ss.getSheetByName('Agent Aliases');
//     if (sh && sh.getLastRow() >= 2) {
//       const data = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
//       data.forEach(row => {
//         const canonical = String(row[0] || '').trim();
//         if (!canonical) return;
//         // canonical name maps to itself too
//         map[normalizeAgentKey_(canonical)] = canonical;
//         String(row[1] || '').split(',').forEach(a => {
//           const alias = a.trim();
//           if (alias) map[normalizeAgentKey_(alias)] = canonical;
//         });
//       });
//     }
//   } catch (e) {
//     console.error('getAgentAliasMap_ failed:', e.toString());
//   }

//   cache.put('agent_alias_map_v1', JSON.stringify(map), 3600); // 1 hour
//   return map;
// }

// function getAgentAliasMap_() {
//   const cache = CacheService.getScriptCache();
//   const cached = cache.get('agent_alias_map_v1');
//   if (cached) {
//     try { return JSON.parse(cached); } catch (e) { /* fall through and rebuild */ }
//   }

//   const map = {};
//   try {
//     const ss = getTargetSpreadsheet();
//     const sh = ss.getSheetByName('Agent Aliases');
//     if (sh && sh.getLastRow() >= 2) {
//       const data = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
//       data.forEach(row => {
//         const canonical = String(row[0] || '').trim();
//         if (!canonical) return;
//         map[normalizeAgentKey_(canonical)] = canonical;
//         // Split on semicolons — some aliases (e.g. "VIOLENTA, MANNY & ANNALYN")
//         // legitimately contain commas, so comma can't be the delimiter.
//         String(row[1] || '').split(';').forEach(a => {
//           const alias = a.trim();
//           if (alias) map[normalizeAgentKey_(alias)] = canonical;
//         });
//       });
//     }
//   } catch (e) {
//     console.error('getAgentAliasMap_ failed:', e.toString());
//   }

//   cache.put('agent_alias_map_v1', JSON.stringify(map), 3600);
//   return map;
// }

// ── Agent Alias Resolution (multi-person aware) ──
// A single alias phrase (e.g. "Charlene/Leo Dellosa") can legitimately be
// listed under more than one canonical name's alias column when a sale is
// jointly credited to two people. getAgentAliasMap_ now stores an ARRAY of
// canonical names per normalized alias key, so both people are found
// instead of only the last one processed.
function getAgentAliasMap_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('agent_alias_map_v2');
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* fall through and rebuild */ }
  }

  const map = {}; // normalized key -> array of canonical names (deduped)
  function addEntry(key, canonical) {
    if (!key || !canonical) return;
    if (!map[key]) map[key] = [];
    if (map[key].indexOf(canonical) === -1) map[key].push(canonical);
  }

  try {
    const ss = getTargetSpreadsheet();
    const sh = ss.getSheetByName('Agent Aliases');
    if (sh && sh.getLastRow() >= 2) {
      const data = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
      data.forEach(row => {
        const canonical = String(row[0] || '').trim();
        if (!canonical) return;
        addEntry(normalizeAgentKey_(canonical), canonical);
        // Split on semicolons — some aliases (e.g. "VIOLENTA, MANNY & ANNALYN")
        // legitimately contain commas, so comma can't be the delimiter.
        String(row[1] || '').split(';').forEach(a => {
          const alias = a.trim();
          if (alias) addEntry(normalizeAgentKey_(alias), canonical);
        });
      });
    }
  } catch (e) {
    console.error('getAgentAliasMap_ failed:', e.toString());
  }

  cache.put('agent_alias_map_v2', JSON.stringify(map), 3600);
  return map;
}

// ── Agent Email Resolution (Agent Aliases sheet, Column C) ──
// Reads Column A (canonical name) + Column C (Email) from "Agent Aliases".
// Cached the same way as the alias map, and cleared together with it.
function getAgentEmailMap_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('agent_email_map_v1');
  if (cached) {
    try { return JSON.parse(cached); } catch (e) { /* fall through and rebuild */ }
  }

  const map = {};
  try {
    const ss = getTargetSpreadsheet();
    const sh = ss.getSheetByName('Agent Aliases');
    if (sh && sh.getLastRow() >= 2) {
      // Column C = Email (index 2)
      const data = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
      data.forEach(row => {
        const canonical = String(row[0] || '').trim();
        const email = String(row[2] || '').trim();
        if (!canonical || !email) return;
        map[normalizeAgentKey_(canonical)] = email;
      });
    }
  } catch (e) {
    console.error('getAgentEmailMap_ failed:', e.toString());
  }

  cache.put('agent_email_map_v1', JSON.stringify(map), 3600);
  return map;
}

// Resolves a Sales Agent's email: canonicalizes the name via the alias
// map, then looks up that canonical name's email. Returns '' if the agent
// has no email on file (caller should fall back to the default recipient).
function getAgentEmail_(rawName) {
  const canonical = resolveCanonicalAgentName_(String(rawName || '').trim());
  if (!canonical) return '';
  const map = getAgentEmailMap_();
  return map[normalizeAgentKey_(canonical)] || '';
}


// Call this after editing the Agent Aliases sheet so changes take effect
// immediately instead of waiting up to an hour for the cache to expire.
// function clearAgentAliasCache_() {
//   CacheService.getScriptCache().remove('agent_alias_map_v1');
//   CacheService.getScriptCache().remove('agent_email_map_v1');
// }

function clearAgentAliasCache_() {
  CacheService.getScriptCache().remove('agent_alias_map_v2');
  CacheService.getScriptCache().remove('agent_email_map_v1');
}


// Usage: testWhereEmailToSend("Violeta Reyes")
//        testWhereEmailToSend("Violeta Reyes", "2026")   // optional sale year
// Logs the email address AND profile picture link for that name.
// NOTHING is sent.
function testWhereEmailToSend(name = "Leniza Flores Pasion", saleYear) {
  const DEFAULT_RELEASE_RECIPIENT = 'carvajal.innersparc@gmail.com'; // same fallback as sendReleaseCongratulationsEmail

  const raw = String(name || '').trim();
  if (!raw) {
    Logger.log('❌ Please pass a name, e.g. testWhereEmailToSend("Juan Dela Cruz")');
    return;
  }

  clearAgentAliasCache_(); // pick up recent edits to the Agent Aliases sheet

  // A name can resolve to more than one person (joint credit like "Charlene/Leo Dellosa")
  const canonicalNames = resolveCanonicalAgentNames_(raw);

  Logger.log('============================================');
  Logger.log('Input name: "' + raw + '"');
  Logger.log('Resolved to ' + canonicalNames.length + ' person(s)');
  Logger.log('--------------------------------------------');

  canonicalNames.forEach(function (canonical) {
    const email = getAgentEmail_(canonical);
    const pictureUrl = getAgentPortalPicture_(canonical, saleYear || String(new Date().getFullYear()));

    // ── Email ──
    if (email) {
      Logger.log('✅ ' + canonical + '  →  email would be sent to: ' + email);
    } else {
      Logger.log('❌ ' + canonical + '  →  NO EMAIL on file (Agent Aliases sheet, column C)');
      Logger.log('   The release email would go to the default address: ' + DEFAULT_RELEASE_RECIPIENT);
      Logger.log('   (For SM/OM/Founder recipients, they would be skipped and finance would be alerted instead.)');
    }

    // ── Profile picture ──
    if (pictureUrl) {
      Logger.log('🖼️ Profile pic: ' + pictureUrl);
    } else {
      Logger.log('🖼️ Profile pic: ❌ NOT FOUND (no picture in Form Responses, column X)');
      Logger.log('   The email would be sent without the agent photo.');
    }

    Logger.log('--------------------------------------------');
  });

  Logger.log('============================================');
}

// Resolves a raw name to EVERY canonical person it could refer to. Returns
// an array — usually length 1, but length 2+ for a jointly-credited name
// like "Charlene/Leo Dellosa" that appears in more than one person's alias
// list. Falls back to [raw] if nothing matches at all.
function resolveCanonicalAgentNames_(name) {
  const raw = String(name || '').trim();
  if (!raw) return [];
  const map = getAgentAliasMap_();
  const matches = map[normalizeAgentKey_(raw)];
  if (matches && matches.length) return matches.slice();
  return [raw];
}

// function resolveCanonicalAgentName_(name) {
//   const raw = String(name || '').trim();
//   if (!raw) return raw;
//   const map = getAgentAliasMap_();
//   const resolved = map[normalizeAgentKey_(raw)];
//   return resolved || raw; // no alias found → use the name as typed
// }

// Single-name convenience wrapper, kept for every existing caller that only
// ever needs one name (Agent Portal picture lookup, etc.) — returns the
// first canonical match.
function resolveCanonicalAgentName_(name) {
  const names = resolveCanonicalAgentNames_(name);
  return names.length ? names[0] : String(name || '').trim();
}

//testAgentAliasResolution("LIBACAO, GABRIEL JR.");
function testAgentAliasResolution(rawName) {
  clearAgentAliasCache_();
  const map = getAgentAliasMap_();
  Logger.log('Alias map has ' + Object.keys(map).length + ' entries');
  Logger.log('Raw input: "' + rawName + '"');
  const key = normalizeAgentKey_(rawName);
  Logger.log('Normalized key: "' + key + '"');
  Logger.log('Map has this key: ' + (map.hasOwnProperty(key)));
  const resolved = resolveCanonicalAgentName_(rawName);
  Logger.log('Resolved to: "' + resolved + '"');
  return resolved;
}




/// test sept 28
