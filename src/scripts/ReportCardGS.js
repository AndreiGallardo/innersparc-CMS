// ============================================================
// ReportCardGS.gs — Agent/Supervisor/Manager Report Card Analytics
// ============================================================

// ── Report Card Backend Functions ──
// ══════════════════════════════════════════════════════════

// Define the full list of teams for the Inner SPARC group report card.

const REPORT_CARD_2027_MONTHLY_TARGETS = new Map([
  ['GABRIEL', 5000000],
  ['CYNTHIA', 4000000],
  ['PEARL', 3000000],
  ['LUZVIMINDA', 5000000],
  ['ANNALYN & MANNY', 7000000],
  ['LENIZA', 3000000],
  ['GABCYROSE', 3000000],
  ['SHEILA', 3000000],
  ['ERWIN', 2000000],
  ['ROMEO', 2000000]
]);

function reportCard2027AgentKey_(name) {
  const words = String(name || '').toUpperCase().match(/[A-Z]+/g) || [];
  const key = words.includes('ANNALYN') && words.includes('MANNY')
    ? 'ANNALYN & MANNY'
    : words[0];
  return REPORT_CARD_2027_MONTHLY_TARGETS.has(key) ? key : null;
}

function reportCardNameMatches_(storedName, name, position, year) {
  const targetKey = year === '2027' && position === 'Agent'
    && REPORT_CARD_2027_MONTHLY_TARGETS.has(name) ? name : null;
  return targetKey ? reportCard2027AgentKey_(storedName) === targetKey : storedName === name;
}

function getDataSource(year) {
  // Recent report cards use the active sales spreadsheet.
  if (year === '2025' || year === '2026' || year === '2027') {
    return {
      spreadsheetId: '1A-oSVCbEdDjwSREOo4jP2sVaby9Wsun-D_YbKQu9cgI',
      sheetName: `Form Responses ${year}`
    };
  }

  // For 2020-2024, use the archive spreadsheet ID
  return {
    spreadsheetId: '1Qo2twILiv-jrggqZoCljhyqG4XP8hzJdfzw7glCrN2s',
    sheetName: `Form Responses ${year}`
  };
}

/**
 * Retrieves a sorted, unique list of names based on position and team filters (Report Card).
 *
 * @param {string} position The position to filter by ('Agent', 'Supervisor', 'Manager', 'Inner SPARC').
 * @param {string} year The year to filter by ('2020' through '2026').
 * @return {string} A JSON string containing the list of names.
 */
function getNames(position, year) {
  if (position === 'Inner SPARC') {
    return JSON.stringify([]);
  }

  const { spreadsheetId, sheetName } = getDataSource(year);
  const sheet = getSpreadsheetById_(spreadsheetId).getSheetByName(sheetName);

  const showTargetAgents = year === '2027' && position === 'Agent';
  const data = sheet ? sheet.getDataRange().getValues() : [];

  const allowedTeams = [
    'Blazing SPARCS - Inhouse',
    'Feisty Heroine',
    'Fiery Achievers',
    'Flameborn Champions'
  ];

  let nameColumnIndex;
  if (position === 'Agent') {
    nameColumnIndex = 8;
  } else if (position === 'Supervisor') {
    nameColumnIndex = 9;
  } else if (position === 'Manager') {
    nameColumnIndex = 10;
  } else {
    return JSON.stringify([]);
  }

  const names = data.slice(1)
    .filter(row => {
      const team = row[11];
      const isTeamAllowed = allowedTeams.includes(team);
      const nameValue = row[nameColumnIndex];
      const isNameValid = nameValue && nameValue !== 'N/A';
      const isColumnCNotNull = row[2] !== null && row[2] !== '';
      const salesAmount = row[16];
      const isSalesAmountValid = typeof salesAmount === 'number' && salesAmount > 0;
      return isTeamAllowed && isNameValid && isColumnCNotNull && isSalesAmountValid;
    })
    .map(row => showTargetAgents
      ? reportCard2027AgentKey_(row[nameColumnIndex]) || row[nameColumnIndex]
      : row[nameColumnIndex])
    .filter(name => name)
    .reduce((unique, name) => {
      if (!unique.includes(name)) {
        unique.push(name);
      }
      return unique;
    }, []);

  if (showTargetAgents) {
    return JSON.stringify([...new Set([...names, ...REPORT_CARD_2027_MONTHLY_TARGETS.keys()])].sort());
  }
  if (position === 'Agent') {
    const known = new Set(names.map(rcGoalKey_));
    rcYearGoals_(year).forEach((goal, key) => {
      if (!known.has(key)) names.push(goal.name);
    });
  }
  return JSON.stringify(names.sort());
}

/**
 * Calculates the leading price range for a selected person/group based on their sales count (Report Card).
 *
 * @param {string} name The name of the person (ignored if position is 'Inner SPARC').
 * @param {string} position The position of the person/group.
 * @param {string} year The year to filter by ('2020' through '2026').
 * @return {string} A JSON string containing the leading range label and all range counts.
 */
function getLeadingPriceRange(name, position, year) {
  const { spreadsheetId, sheetName } = getDataSource(year);
  const sheet = getSpreadsheetById_(spreadsheetId).getSheetByName(sheetName);

  if (!sheet) {
    return JSON.stringify({ leadingRange: "No Data", rangeCounts: {}, sortedRanges: [] });
  }

  const data = sheet.getDataRange().getValues();

  let dataToProcess;

  if (position === 'Inner SPARC') {
    dataToProcess = data.slice(1).filter(row => {
      const team = row[11];
      const isTeamAllowed = INNER_SPARC_TEAMS.includes(team);
      const isColumnCNotNull = row[2] !== null && row[2] !== '';
      const salesAmount = row[16];
      const isAmountValid = typeof salesAmount === 'number' && salesAmount > 0;
      return isTeamAllowed && isColumnCNotNull && isAmountValid;
    });
  } else {
    let nameColumnIndex;
    if (position === 'Agent') {
      nameColumnIndex = 8;
    } else if (position === 'Supervisor') {
      nameColumnIndex = 9;
    } else if (position === 'Manager') {
      nameColumnIndex = 10;
    } else {
      return JSON.stringify({ leadingRange: "Invalid Position", rangeCounts: {}, sortedRanges: [] });
    }

    dataToProcess = data.slice(1)
      .filter(row => {
        const isNameMatch = reportCardNameMatches_(row[nameColumnIndex], name, position, year);
        const isColumnCNotNull = row[2] !== null && row[2] !== '';
        const salesAmount = row[16];
        const isAmountValid = typeof salesAmount === 'number' && salesAmount > 0;
        return isNameMatch && isColumnCNotNull && isAmountValid;
      });
  }

  const salesAmounts = dataToProcess.map(row => row[16]);

  if (salesAmounts.length === 0) {
    return JSON.stringify({ leadingRange: "No Valid Sales Data", rangeCounts: {}, sortedRanges: [] });
  }

  const priceRanges = [
    { label: 'Below 1M', min: 0, max: 999999 },
    { label: '1M-2M', min: 1000000, max: 2000000 },
    { label: '2M-3M', min: 2000001, max: 3000000 },
    { label: '3M-4M', min: 3000001, max: 4000000 },
    { label: '4M-5M', min: 4000001, max: 5000000 },
    { label: 'Above 5M', min: 5000001, max: Infinity }
  ];

  const rangeCounts = {};
  priceRanges.forEach(range => rangeCounts[range.label] = 0);

  salesAmounts.forEach(amount => {
    const saleValue = amount;

    for (let i = 0; i < priceRanges.length; i++) {
      const range = priceRanges[i];

      if (range.label === 'Below 1M' && saleValue < range.max) {
        rangeCounts[range.label]++;
        break;
      }

      if (range.label === 'Above 5M' && saleValue >= range.min) {
        rangeCounts[range.label]++;
        break;
      }

      if (saleValue >= range.min && saleValue < range.max) {
        rangeCounts[range.label]++;
        break;
      }
    }
  });

  let leadingRangeLabel = 'N/A';
  let maxCount = 0;

  const rangeEntries = Object.entries(rangeCounts);

  if (rangeEntries.length > 0) {
    maxCount = rangeEntries.reduce((max, [, count]) => Math.max(max, count), 0);
  }

  if (maxCount > 0) {
    leadingRangeLabel = rangeEntries
      .filter(([, count]) => count === maxCount)
      .map(([label]) => label)[0];
  }

  const sortedRanges = rangeEntries
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  return JSON.stringify({
    leadingRange: leadingRangeLabel,
    rangeCounts: rangeCounts,
    sortedRanges: sortedRanges
  });
}

/**
 * Retrieves all report data for a selected person/group, including profile, sales, and top metrics (Report Card).
 *
 * @param {string} name The name of the person (ignored if position is 'Inner SPARC').
 * @param {string} position The position of the person/group.
 * @param {string} year The year to filter by ('2020' through '2026').
 * @return {string} A JSON string containing all report data.
 */
function getReportData(name, position, year) {
  const { spreadsheetId, sheetName } = getDataSource(year);
  const spreadsheet = getSpreadsheetById_(spreadsheetId);
  const sheet = spreadsheet.getSheetByName(sheetName);
  const monthlyTarget = position === 'Agent' ? (rcYearGoals_(year).get(rcGoalKey_(name))?.amount ?? null) : null;

  if (!sheet && monthlyTarget === null) {
    return JSON.stringify(null);
  }

  const data = sheet ? sheet.getDataRange().getValues() : [];

  let filteredData;
  const profile = {};

  if (position === 'Inner SPARC') {
    filteredData = data.slice(1).filter(row => {
      const team = row[11];
      const isTeamAllowed = INNER_SPARC_TEAMS.includes(team);
      const isColumnCNotNull = row[2] !== null && row[2] !== '';
      const salesAmount = row[16];
      const isAmountValid = typeof salesAmount === 'number' && salesAmount > 0;
      return isTeamAllowed && isColumnCNotNull && isAmountValid;
    });

    profile.name = 'Inner SPARC Realty Corporation';
    profile.position = '--';
    profile.team = '--';
    profile.picture = 'https://i.imgur.com/hKnqT9Y.png';
  } else {
    let nameColumnIndex;
    if (position === 'Agent') {
      nameColumnIndex = 8;
    } else if (position === 'Supervisor') {
      nameColumnIndex = 9;
    } else if (position === 'Manager') {
      nameColumnIndex = 10;
    } else {
      return JSON.stringify(null);
    }

    filteredData = data.slice(1).filter(row => {
      const isNameMatch = reportCardNameMatches_(row[nameColumnIndex], name, position, year);
      const isColumnCNotNull = row[2] !== null && row[2] !== '';
      const salesAmount = row[16];
      const isAmountValid = typeof salesAmount === 'number' && salesAmount > 0;
      return isNameMatch && isColumnCNotNull && isAmountValid;
    });

    let profileRow = filteredData[0];
    if (!profileRow && monthlyTarget !== null && String(year) === '2027') {
      const priorSheet = spreadsheet.getSheetByName('Form Responses 2026');
      profileRow = priorSheet?.getDataRange().getValues().slice(1)
        .find(row => reportCardNameMatches_(row[nameColumnIndex], name, position, year));
    }
    if (profileRow || monthlyTarget !== null) {
      profile.name = profileRow?.[nameColumnIndex] || name;
      profile.position = position;
      profile.team = profileRow?.[11] || '--';

      if (position === 'Agent') {
        profile.picture = profileRow?.[23];
      } else if (position === 'Supervisor') {
        profile.picture = profileRow?.[24];
      } else if (position === 'Manager') {
        profile.picture = profileRow?.[25];
      }
    }
  }

  if (filteredData.length === 0 && monthlyTarget === null) {
    return JSON.stringify(null);
  }

  const monthlySales = {
    Jan: 0, Feb: 0, Mar: 0, Apr: 0, May: 0, Jun: 0, Jul: 0, Aug: 0, Sep: 0, Oct: 0, Nov: 0, Dec: 0
  };
  let totalSales = 0;
  let rawProjects = {};
  let rawDevelopers = {};
  let topSources = {};

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  filteredData.forEach(row => {
    const date = new Date(row[2]);
    const month = months[date.getMonth()];
    const salesAmount = typeof row[16] === 'number' ? row[16] : 0;

    monthlySales[month] += salesAmount;
    totalSales += salesAmount;

    const project = row[6];
    const projectLogo = row[22];
    if (project) {
      rawProjects[project] = rawProjects[project] || { units: 0, sales: 0, logo: projectLogo };
      rawProjects[project].units++;
      rawProjects[project].sales += salesAmount;
    }

    const developer = row[7];
    const developerLogo = row[21];
    if (developer) {
      rawDevelopers[developer] = rawDevelopers[developer] || { units: 0, sales: 0, logo: developerLogo };
      rawDevelopers[developer].units++;
      rawDevelopers[developer].sales += salesAmount;
    }

    const source = row[12];
    if (source) {
      topSources[source] = (topSources[source] || 0) + 1;
    }
  });

  let potentialIncome = 0;
  let potentialIncome2;

  if (position === 'Agent') {
    potentialIncome = totalSales * 0.03;
  } else if (position === 'Supervisor') {
    potentialIncome = totalSales * 0.005;
  } else if (position === 'Manager') {
    potentialIncome = totalSales * 0.005;
    potentialIncome2 = totalSales * 0.01;
  }

  const monthlySalesArray = Object.values(monthlySales);

  const highestSaleAmount = Math.max(...monthlySalesArray);
  const highestSaleMonth = highestSaleAmount > 0 ? months[monthlySalesArray.indexOf(highestSaleAmount)] : '';

  const nonZeroSales = monthlySalesArray.filter(sale => sale > 0);
  let lowestSaleAmount;
  let lowestSaleMonth = '';

  if (nonZeroSales.length > 0) {
    lowestSaleAmount = Math.min(...nonZeroSales);
    const lowestSaleIndex = monthlySalesArray.indexOf(lowestSaleAmount);
    if (lowestSaleIndex !== -1) {
      lowestSaleMonth = months[lowestSaleIndex];
    }
  } else {
    lowestSaleAmount = 0;
    lowestSaleMonth = '';
  }

  const averageSale = totalSales / 12;

  const sortedProjects = Object.entries(rawProjects).sort((a, b) => b[1].sales - a[1].sales);
  const topProjects = sortedProjects.slice(0, 3).map(entry => ({
    name: entry[0],
    units: entry[1].units,
    sales: entry[1].sales,
    logo: entry[1].logo || 'https://placehold.co/100x30/F0F8FF/222689?text=N%2FA'
  }));

  while (topProjects.length < 3) {
    topProjects.push({
      name: 'N/A',
      units: 0,
      sales: 0,
      logo: 'https://placehold.co/100x30/dddddd/666666?text=N%2FA'
    });
  }

  const sortedDevelopers = Object.entries(rawDevelopers).sort((a, b) => b[1].sales - a[1].sales);
  const topDevelopers = sortedDevelopers.slice(0, 3).map(entry => ({
    name: entry[0],
    units: entry[1].units,
    sales: entry[1].sales,
    logo: entry[1].logo || 'https://placehold.co/100x30/F0F8FF/1C7D38?text=N%2FA'
  }));

  while (topDevelopers.length < 3) {
    topDevelopers.push({
      name: 'N/A',
      units: 0,
      sales: 0,
      logo: 'https://placehold.co/100x30/dddddd/666666?text=N%2FA'
    });
  }

  const sortedSources = Object.entries(topSources).sort((a, b) => b[1] - a[1]);
  const allSources = sortedSources;

  return JSON.stringify({
    profile: profile,
    monthlySales: monthlySales,
    monthlyTarget: monthlyTarget,
    salesSheetAvailable: Boolean(sheet),
    totalSales: totalSales,
    potentialIncome: potentialIncome,
    potentialIncome2: potentialIncome2,
    averageSale: averageSale,
    highestSale: {
      amount: highestSaleAmount,
      month: highestSaleMonth
    },
    lowestSale: {
      amount: lowestSaleAmount,
      month: lowestSaleMonth
    },
    topProjects: topProjects,
    topDevelopers: topDevelopers,
    topSources: allSources
  });
}
// ════════════════════════════════════════════════════════════════


// Optional monthly overrides by year. Use full sales names and numeric pesos.
// Example format inside the object: '2025': [['Full Name', 1000000]],
const RC_YEAR_GOALS_ = {};
function rcGoalKey_(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').toUpperCase();
}
function rcYearGoals_(year) {
  const goals = new Map();
  const y = String(year);
  if (!/^20\d{2}$/.test(y)) return goals;
  function add(name, amount) {
    // Match the 2026 goal labels to the partnership names used in sales.
    // Only translate goals. Sales rows and other years retain their original names.
    if (y === '2026') {
      switch (rcGoalKey_(name)) {
        case 'ANNALYN VIOLENTA': name = 'Annalyn/Manny Violenta'; break;
        case 'LEONARDO DELLOSA': name = 'Charlene/Leo Dellosa'; break;
      }
    }
    const key = rcGoalKey_(name);
    if (key && typeof amount === 'number' && Number.isFinite(amount) && amount >= 0) {
      goals.set(key, {name: String(name).trim(), amount});
    }
  }
  if (y === '2027') {
    REPORT_CARD_2027_MONTHLY_TARGETS.forEach((amount, name) => add(name, amount));
  } else {
    try {
      const book = getSpreadsheetById_(getDataSource('2026').spreadsheetId);
      const tab = book.getSheetByName('SALES GOAL ' + y);
      if (tab && tab.getLastRow() > 1) {
        const rows = tab.getRange(1, 1, tab.getLastRow(), tab.getLastColumn()).getValues();
        const headers = rows.shift().map(rcGoalKey_);
        const agent = headers.indexOf('SALES AGENT');
        const goal = headers.indexOf('MONTHLY SALES GOAL');
        if (agent >= 0 && goal >= 0) rows.forEach(row => add(row[agent], row[goal]));
      }
    } catch (err) { console.warn('Report Card goals unavailable for ' + y, err.message); }
  }
  (RC_YEAR_GOALS_[y] || []).forEach(pair => add(pair[0], pair[1]));
  return goals;
}
