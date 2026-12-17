// ============================================================
// DashboardGS.gs — Dashboard Overview Aggregation
// ============================================================

// ── Get Dashboard Statistics with CORRECT Tax Formula and Company Net ──
function getDashboardStats(yearFilter) {
  const year = yearFilter === 'all' || !yearFilter ? NaN : parseInt(yearFilter);
  let allSales = Number.isNaN(year)
    ? getAllSalesAcrossYears()
    : getSales(year);

  // Only count rows that represent an actual sale. ensureSaleIds() backfills
  // a Sale ID into every blank row so future entries never collide, but
  // those blank rows have no Reservation Date or Sales Agent and shouldn't
  // count as transactions.
  allSales = allSales.filter(s =>
    String(s['Reservation Date'] || '').trim() !== '' &&
    String(s['Sales Agent'] || '').trim() !== ''
  );

  Logger.log(`Year filter: ${yearFilter}, Sales found: ${allSales.length}`);
  
  if (allSales.length === 0) {
    return {
      totalSales: 0,
      totalCompanyGross: 0,
      totalTax: 0,
      totalNetCommission: 0,  // Changed from totalAgentNet
      totalDevelopers: 0,
      topAgents: [],
      recentSales: []
    };
  }
  
  const developerSheet = getTargetSpreadsheet().getSheetByName(SHEET_DEVELOPERS);
  const totalDevelopers = developerSheet
    ? Math.max(0, developerSheet.getLastRow() - 1)
    : 0;
  
  let totalSales = 0;
  let totalCompanyGross = 0;
  let totalTax = 0;
  let totalNetCommission = 0;  // Changed from totalAgentNet
  const agentMap = {};
  const recentSalesList = [];
  
  allSales.forEach(s => {
    totalSales++;
    
    const gross = parseFloat(s['Company Gross Comm (₱)']) || 0;
    const netVat = parseFloat(s['Net VAT (₱)']) || 0;
    const withholding = parseFloat(s['Withholding Tax (Company) (₱)']) || 0;
    
    // ✅ CORRECTED: Use Company Net Comm (Column O, index 14)
    const companyNet = parseFloat(s['Company Net Comm (₱)']) || 0;
    
    // Get agent net for top agents and recent sales
    const agentNet = parseFloat(s['Agent Net Comm (₱)']) || 0;
    
    totalCompanyGross += gross;
    
    // ✅ CORRECT: Total Tax = (Gross - Net VAT) + Withholding
    const actualVat = gross - netVat;
    totalTax += actualVat + withholding;
    
    // ✅ CORRECTED: Net Commission = Company Net Comm (Column O)
    totalNetCommission += companyNet;
    
    const agentName = s['Sales Agent'];
    if (agentName) {
      if (!agentMap[agentName]) {
        agentMap[agentName] = { name: agentName, net: 0, count: 0 };
      }
      // Top agents should still use Agent Net Comm
      agentMap[agentName].net += agentNet;
      agentMap[agentName].count += 1;
    }
    
    if (s['Reservation Date']) {
      recentSalesList.push({
        'Sales Agent': s['Sales Agent'] || 'Unknown',
        'Project': s['Project'] || s['Developer'] || 'Unknown',
        'Agent Net Comm': agentNet,
        'Reservation Date': s['Reservation Date']
      });
    }
  });
  
  const topAgents = Object.values(agentMap)
    .sort((a, b) => b.net - a.net)
    .slice(0, 5);
  
  const recentSales = recentSalesList
    .sort((a, b) => {
      const dateA = new Date(a['Reservation Date']);
      const dateB = new Date(b['Reservation Date']);
      return dateB - dateA;
    })
    .slice(0, 5)
    .map(s => ({
      'Sales Agent': s['Sales Agent'],
      'Project': s['Project'],
      'Agent Net Comm': s['Agent Net Comm']
    }));
  
  // DEBUG: Log the calculated values
  Logger.log(`=== DASHBOARD CALCULATIONS ===`);
  Logger.log(`Total Sales: ${totalSales}`);
  Logger.log(`Total Gross Comm: ${totalCompanyGross}`);
  Logger.log(`Total Tax (Actual VAT + Withholding): ${totalTax}`);
  Logger.log(`Total Net Commission (Company Net - Column O): ${totalNetCommission}`);
  Logger.log(`Verification: Gross - Tax = ${totalCompanyGross - totalTax}`);
  Logger.log(`Expected Net (Column O sum): ${totalNetCommission}`);
  
  return {
    totalSales: totalSales,
    totalCompanyGross: totalCompanyGross,
    totalTax: totalTax,
    totalNetCommission: totalNetCommission,  // Changed from totalAgentNet
    totalDevelopers,
    topAgents: topAgents,
    recentSales: recentSales
  };
}

// ── Test Function to Verify Tax Calculation using Company Net ──
function testTaxCalculation(year) {
  const data = getDashboardStats(year || '2026');
  
  Logger.log(`=== Tax Calculation Test for ${year || '2026'} ===`);
  Logger.log(`Total Sales: ${data.totalSales}`);
  Logger.log(`Total Gross Comm: ${data.totalCompanyGross}`);
  Logger.log(`Total Tax: ${data.totalTax}`);
  Logger.log(`Total Net Comm (Company - Column O): ${data.totalNetCommission}`);
  
  // Verify: Gross - Tax should equal Company Net
  const calculatedNet = data.totalCompanyGross - data.totalTax;
  const actualNet = data.totalNetCommission;
  const difference = Math.abs(calculatedNet - actualNet);
  
  Logger.log(`Gross - Tax = ${calculatedNet}`);
  Logger.log(`Actual Company Net (Column O sum) = ${actualNet}`);
  Logger.log(`Difference: ${difference}`);
  
  if (difference < 0.01) {
    Logger.log('✅ Tax calculation is CORRECT! (Gross - Tax = Company Net)');
  } else {
    Logger.log('⚠️ Tax calculation may need review');
    Logger.log(`Gross - Tax (${calculatedNet}) does not equal Company Net (${actualNet})`);
  }
  
  return data;
}

