/**
 * KWIK RESTORE BDM DASHBOARD — Control Layer Setup
 * Creates/updates required engine tabs without deleting existing tabs.
 */

const CFG = {
  SHEETS: {
    NEGLECT: 'NEGLECT_ENGINE',
    PIPELINE: 'PIPELINE_ENGINE',
    ROUTE: 'BDM_ROUTE_MAP',
    ADMIN: 'ADMIN_CONTROL',
    EXEC: 'BDM_EXECUTIVE_DASHBOARD',
    CONTACTS: 'Commercial Contacts'
  },
  OWNERS: ['Brandon Bynum', 'Ben Krejcarek', 'Daniel Falese', 'Unassigned'],
  TERRITORIES: ['IL', 'WI', 'Strategic Exception'],
  TIERS: ['T1', 'T2', 'T3'],
  HEALTH: ['Active', 'At Risk', 'Neglected', 'Stalled', 'Admin Gap'],
  PIPELINE_STAGES: ['Identified', 'Engaged', 'Opportunity Created', 'Scheduled', 'Quoted', 'Active Job', 'Closed Won', 'Closed Lost', 'Stalled'],
  MEANINGFUL_TOUCH: ['Meeting', 'Phone Call', 'Email Response from Contact', 'Lunch & Learn', 'Site Visit', 'Walkthrough', 'Inspection', 'Referral Given', 'Referral Received'],
  NON_MEANINGFUL_TOUCH: ['Contact', 'E-Mail', 'Left Message', 'Drop-In (No Contact)', 'Generic LinkedIn outreach']
};

function setupBDMControlLayer() {
  buildNeglectEngine();
  buildPipelineEngine();
  buildRouteMap();
  buildAdminControl();
  buildExecutiveDashboard();
}

function buildNeglectEngine() {
  const sh = getOrCreateSheet_(CFG.SHEETS.NEGLECT);
  const headers = [
    'Record ID', 'Account Name', 'Contact Name', 'BDM Owner', 'Territory', 'County', 'Tier',
    'Touch Type', 'Last Touch Date', 'Next Action Date', 'Outcome Notes',
    'Days Since Last Touch', 'Health Status', 'Neglect Reason', 'Required Action',
    'User PIN Code', 'Admin Issues',
    'Route Priority', 'Territory Validation', 'Last Updated'
  ];
  standardizeSheet_(sh, headers);

  applyDropdownByHeader_(sh, headers, 'BDM Owner', CFG.OWNERS);
  applyDropdownByHeader_(sh, headers, 'Territory', CFG.TERRITORIES);
  applyDropdownByHeader_(sh, headers, 'Tier', CFG.TIERS);
  applyDropdownByHeader_(sh, headers, 'Health Status', CFG.HEALTH);

  const col = colMap_(headers);
  setFormulaDown_(sh, col['Days Since Last Touch'], '=IF(I2="",,TODAY()-I2)');
  setFormulaDown_(sh, col['Health Status'], '=IFERROR(calculateHealthStatus(G2,L2,"",H2,K2),"")');
  setFormulaDown_(sh, col['Neglect Reason'], '=IFERROR(INDEX(SPLIT(calculateHealthStatus(G2,L2,"",H2,K2),"|"),1,2),"")');
  setFormulaDown_(sh, col['Required Action'], '=IFERROR(INDEX(SPLIT(calculateHealthStatus(G2,L2,"",H2,K2),"|"),1,3),"")');
  setFormulaDown_(sh, col['Admin Issues'], '=generateAdminIssues(B2,C2,D2,E2,F2,G2,J2,H2,K2,"","",P2)');
  setFormulaDown_(sh, col['Route Priority'], '=calculateRoutePriority(M2,G2,"")');
  setFormulaDown_(sh, col['Territory Validation'], '=validateTerritoryOwnership(D2,E2)');
  setFormulaDown_(sh, col['Last Updated'], '=IF(A2="",,NOW())');

  applyHealthConditionalFormatting_(sh, col['Health Status']);
  formatDateColumns_(sh, [col['Last Touch Date'], col['Next Action Date']]);
}

function buildPipelineEngine() {
  const sh = getOrCreateSheet_(CFG.SHEETS.PIPELINE);
  const headers = [
    'Pipeline ID', 'Account Name', 'Opportunity Name', 'BDM Owner', 'Territory', 'County', 'Tier',
    'Pipeline Stage', 'Estimated Value', 'Weight %', 'Weighted Pipeline Value',
    'Last Pipeline Update', 'Next Action Date', 'Touch Type', 'Outcome Notes',
    'Days Since Pipeline Update', 'Health Status', 'Neglect Reason', 'Required Action',
    'User PIN Code', 'Admin Issues', 'Route Priority', 'Territory Validation', 'Last Updated'
  ];
  standardizeSheet_(sh, headers);

  applyDropdownByHeader_(sh, headers, 'BDM Owner', CFG.OWNERS);
  applyDropdownByHeader_(sh, headers, 'Territory', CFG.TERRITORIES);
  applyDropdownByHeader_(sh, headers, 'Tier', CFG.TIERS);
  applyDropdownByHeader_(sh, headers, 'Health Status', CFG.HEALTH);
  applyDropdownByHeader_(sh, headers, 'Pipeline Stage', CFG.PIPELINE_STAGES);

  const col = colMap_(headers);
  setFormulaDown_(sh, col['Days Since Pipeline Update'], '=IF(L2="",,TODAY()-L2)');
  setFormulaDown_(sh, col['Weighted Pipeline Value'], '=IF(OR(I2="",J2=""),,I2*J2)');
  setFormulaDown_(sh, col['Health Status'], '=IFERROR(calculateHealthStatus(G2,"",P2,N2,O2,H2),"")');
  setFormulaDown_(sh, col['Neglect Reason'], '=IFERROR(INDEX(SPLIT(calculateHealthStatus(G2,"",P2,N2,O2,H2),"|"),1,2),"")');
  setFormulaDown_(sh, col['Required Action'], '=IFERROR(INDEX(SPLIT(calculateHealthStatus(G2,"",P2,N2,O2,H2),"|"),1,3),"")');
  setFormulaDown_(sh, col['Admin Issues'], '=generateAdminIssues(B2,C2,D2,E2,F2,G2,M2,N2,O2,H2,P2,T2)');
  setFormulaDown_(sh, col['Route Priority'], '=calculateRoutePriority(Q2,G2,H2)');
  setFormulaDown_(sh, col['Territory Validation'], '=validateTerritoryOwnership(D2,E2)');
  setFormulaDown_(sh, col['Last Updated'], '=IF(A2="",,NOW())');

  applyHealthConditionalFormatting_(sh, col['Health Status']);
  formatDateColumns_(sh, [col['Last Pipeline Update'], col['Next Action Date']]);
  sh.getRange(2, col['Estimated Value'], sh.getMaxRows()-1, 1).setNumberFormat('$#,##0.00');
  sh.getRange(2, col['Weight %'], sh.getMaxRows()-1, 1).setNumberFormat('0%');
  sh.getRange(2, col['Weighted Pipeline Value'], sh.getMaxRows()-1, 1).setNumberFormat('$#,##0.00');
}

function buildRouteMap() {
  const sh = getOrCreateSheet_(CFG.SHEETS.ROUTE);
  const headers = [
    'Route ID', 'BDM Owner', 'Territory', 'County', 'Tier', 'Account Name', 'Contact Name',
    'Touch Type', 'Last Touch Date', 'Next Action Date', 'Health Status', 'Pipeline Stage',
    'Route Priority', 'Stop Type', 'Address/Area', 'Notes', 'Territory Validation', 'Admin Issues'
  ];
  standardizeSheet_(sh, headers);

  applyDropdownByHeader_(sh, headers, 'BDM Owner', CFG.OWNERS);
  applyDropdownByHeader_(sh, headers, 'Territory', CFG.TERRITORIES);
  applyDropdownByHeader_(sh, headers, 'Tier', CFG.TIERS);
  applyDropdownByHeader_(sh, headers, 'Health Status', CFG.HEALTH);
  applyDropdownByHeader_(sh, headers, 'Pipeline Stage', CFG.PIPELINE_STAGES);

  const col = colMap_(headers);
  setFormulaDown_(sh, col['Route Priority'], '=calculateRoutePriority(K2,E2,L2)');
  setFormulaDown_(sh, col['Territory Validation'], '=validateTerritoryOwnership(B2,C2)');
  setFormulaDown_(sh, col['Admin Issues'], '=generateAdminIssues(F2,G2,B2,C2,D2,E2,J2,H2,P2,L2,IF(I2="",,TODAY()-I2))');
  applyHealthConditionalFormatting_(sh, col['Health Status']);
  formatDateColumns_(sh, [col['Last Touch Date'], col['Next Action Date']]);
}

function buildAdminControl() {
  const sh = getOrCreateSheet_(CFG.SHEETS.ADMIN);
  const headers = [
    'Issue ID', 'Source Tab', 'Record ID', 'Account Name', 'BDM Owner', 'Territory', 'County', 'Tier',
    'Health Status', 'Pipeline Stage', 'Issue Type', 'Issue Detail', 'Detected On', 'Resolved',
    'Resolved By', 'Resolved On', 'Resolution Notes'
  ];
  standardizeSheet_(sh, headers);
  sh.getRange(2, colMap_(headers)['Resolved'], sh.getMaxRows()-1, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['No', 'Yes'], true).setAllowInvalid(false).build());
  formatDateColumns_(sh, [colMap_(headers)['Detected On'], colMap_(headers)['Resolved On']]);
}

function buildExecutiveDashboard() {
  const sh = getOrCreateSheet_(CFG.SHEETS.EXEC);
  const headers = ['Metric', 'Value', 'Notes'];
  standardizeSheet_(sh, headers);

  const metrics = [
    ['Total Neglected (All)', '=COUNTIF(NEGLECT_ENGINE!M:M,"Neglected")', 'Includes all tiers'],
    ['Total At Risk (All)', '=COUNTIF(NEGLECT_ENGINE!M:M,"At Risk")', 'Includes all tiers'],
    ['Total Stalled Pipeline', '=COUNTIF(PIPELINE_ENGINE!Q:Q,"Stalled")', 'Active pipeline with >7 days no update'],
    ['Weighted Pipeline Total', '=SUM(PIPELINE_ENGINE!K:K)', 'Uses Estimated Value × Weight %'],
    ['Admin Gaps Open', '=COUNTIF(ADMIN_CONTROL!N:N,"No")', 'Admin issues not marked resolved'],
    ['Brandon IL Records', '=COUNTIFS(NEGLECT_ENGINE!D:D,"Brandon Bynum",NEGLECT_ENGINE!E:E,"IL")', 'Should be IL only'],
    ['Ben WI Records', '=COUNTIFS(NEGLECT_ENGINE!D:D,"Ben Krejcarek",NEGLECT_ENGINE!E:E,"WI")', 'Should be WI only'],
    ['Territory Assignment Exceptions', '=COUNTIF(NEGLECT_ENGINE!R:R,"Wrong Territory Assignment")+COUNTIF(PIPELINE_ENGINE!V:V,"Wrong Territory Assignment")', 'Excludes Strategic Exception']
  ];

  if (sh.getLastRow() < 2) {
    sh.getRange(2, 1, metrics.length, 3).setValues(metrics);
  } else {
    sh.getRange(2, 1, metrics.length, 3).setValues(metrics);
  }
  sh.autoResizeColumns(1, 3);
}

function calculateHealthStatus(tier, daysSinceTouch, daysSincePipelineUpdate, touchType, outcomeNotes, pipelineStage) {
  const tierVal = String(tier || '').trim();
  const dTouch = toNum_(daysSinceTouch);
  const dPipe = toNum_(daysSincePipelineUpdate);
  const stage = String(pipelineStage || '').trim();
  const touch = String(touchType || '').trim();
  const notes = String(outcomeNotes || '').toLowerCase();

  const meaningful = isMeaningfulTouch_(touch, notes);
  if (!tierVal) return 'Admin Gap|Missing Tier|Assign tier and SLA immediately';
  if (!meaningful) return 'Admin Gap|Passive Activity Only|Log a meaningful touch with outcome-based next step';

  if (isOpenPipelineStage_(stage) && dPipe > 7) {
    return 'Stalled|Pipeline Stalled|Update pipeline stage and schedule concrete next action within 24h';
  }

  let status = 'Active';
  if (tierVal === 'T1') {
    if (dTouch >= 15) status = 'Neglected';
    else if (dTouch >= 8) status = 'At Risk';
  } else if (tierVal === 'T2') {
    if (dTouch >= 31) status = 'Neglected';
    else if (dTouch >= 15) status = 'At Risk';
  } else if (tierVal === 'T3') {
    if (dTouch >= 61) status = 'Neglected';
    else if (dTouch >= 31) status = 'At Risk';
  }

  const reasonMap = {
    'Active': 'Within cadence window',
    'At Risk': 'Approaching neglect threshold',
    'Neglected': 'Exceeded cadence threshold'
  };
  const actionMap = {
    'Active': 'Maintain cadence and confirm next action date',
    'At Risk': 'Prioritize outreach within 48 hours',
    'Neglected': 'Escalate for immediate recovery touch and manager review',
    'Stalled': 'Advance or close pipeline after stakeholder follow-up',
    'Admin Gap': 'Complete required fields and meaningful activity log'
  };

  return status + '|' + reasonMap[status] + '|' + actionMap[status];
}

function calculateRoutePriority(healthStatus, tier, pipelineStage) {
  const hs = String(healthStatus || '').trim();
  const t = String(tier || '').trim();
  const ps = String(pipelineStage || '').trim();

  if (hs === 'Neglected' && t === 'T1') return 'P1 - Highest (Neglected T1)';
  if (hs === 'Stalled' || ps === 'Stalled') return 'P1 - High (Stalled Pipeline)';
  if (hs === 'At Risk' && t === 'T1') return 'P2 - High (At Risk T1)';
  if (hs === 'Active' && t === 'T3') return 'P4 - Low (Active T3)';
  if (hs === 'Neglected') return 'P2 - High';
  if (hs === 'At Risk') return 'P3 - Medium';
  return 'P3 - Medium';
}

function validateTerritoryOwnership(owner, territory) {
  const o = String(owner || '').trim();
  const t = String(territory || '').trim();
  if (!o) return 'Missing Owner';
  if (!t) return 'Missing Territory';
  if (t === 'Strategic Exception') return 'Valid - Strategic Exception';
  if (o === 'Brandon Bynum' && t !== 'IL') return 'Wrong Territory Assignment';
  if (o === 'Ben Krejcarek' && t !== 'WI') return 'Wrong Territory Assignment';
  return 'Valid';
}

function generateAdminIssues(accountName, contactName, owner, territory, county, tier, nextActionDate, touchType, outcomeNotes, pipelineStage, daysSincePipelineUpdate, userPinCode) {
  const issues = [];
  const acct = String(accountName || '').trim();
  const ownerV = String(owner || '').trim();
  const terr = String(territory || '').trim();
  const countyV = String(county || '').trim();
  const tierV = String(tier || '').trim();
  const next = nextActionDate instanceof Date ? nextActionDate : (nextActionDate ? new Date(nextActionDate) : null);
  const touch = String(touchType || '').trim();
  const notes = String(outcomeNotes || '').toLowerCase();
  const stage = String(pipelineStage || '').trim();
  const dPipe = toNum_(daysSincePipelineUpdate);

  if (!acct) issues.push('Missing Account Name');
  if (!ownerV) issues.push('Missing Owner');
  if (!terr) issues.push('Missing Territory');
  if (!countyV) issues.push('Missing County');
  if (!tierV) issues.push('Missing Tier');
  if (!nextActionDate) issues.push('Missing Next Action');

  if (next && isFinite(next.getTime())) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    if (next < now) issues.push('Overdue Next Action');
  }

  const terrCheck = validateTerritoryOwnership(ownerV, terr);
  if (terrCheck === 'Wrong Territory Assignment') issues.push('Wrong Territory Assignment');

  if (!isMeaningfulTouch_(touch, notes)) issues.push('Passive Activity Only');
  if (isOpenPipelineStage_(stage) && dPipe > 7) issues.push('Pipeline Stalled');

  // Check for missing User PIN Code (account-linking PIN for role authentication)
  // Only flag when the column is explicitly passed (12th arg); blank = unconfigured
  if (userPinCode !== undefined && userPinCode !== null && String(userPinCode).trim() === '') {
    issues.push('Missing PIN Number');
  }

  return issues.length ? issues.join(' | ') : 'None';
}

function colMap_(headers) {
  return headers.reduce((m, h, i) => (m[h] = i + 1, m), {});
}

function getOrCreateSheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function standardizeSheet_(sheet, headers) {
  const maxCols = Math.max(sheet.getMaxColumns(), headers.length);
  if (sheet.getMaxColumns() < maxCols) sheet.insertColumnsAfter(sheet.getMaxColumns(), maxCols - sheet.getMaxColumns());

  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  const existing = headerRange.getValues()[0];
  const same = headers.every((h, i) => existing[i] === h);
  if (!same) headerRange.setValues([headers]);

  sheet.setFrozenRows(1);
  headerRange
    .setFontWeight('bold')
    .setBackground('#0B1220')
    .setFontColor('#FFFFFF')
    .setHorizontalAlignment('center')
    .setWrap(true);

  sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).setBorder(true, true, true, true, true, true, '#D0D7DE', SpreadsheetApp.BorderStyle.SOLID);
  sheet.autoResizeColumns(1, headers.length);
}

function applyDropdownByHeader_(sheet, headers, headerName, values) {
  const col = colMap_(headers)[headerName];
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(false).build();
  sheet.getRange(2, col, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
}

function setFormulaDown_(sheet, col, formula) {
  sheet.getRange(2, col, sheet.getMaxRows() - 1, 1).setFormula(formula);
}

function formatDateColumns_(sheet, cols) {
  cols.forEach(c => sheet.getRange(2, c, sheet.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd'));
}

function applyHealthConditionalFormatting_(sheet, healthCol) {
  const rules = sheet.getConditionalFormatRules().filter(r => {
    const ranges = r.getRanges();
    return !ranges.some(rr => rr.getSheet().getName() === sheet.getName() && rr.getColumn() === healthCol);
  });

  const rng = sheet.getRange(2, healthCol, sheet.getMaxRows() - 1, 1);
  rules.push(
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Active').setBackground('#D9EAD3').setRanges([rng]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('At Risk').setBackground('#FFF2CC').setRanges([rng]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Neglected').setBackground('#F4CCCC').setRanges([rng]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Stalled').setBackground('#FCE5CD').setRanges([rng]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Admin Gap').setBackground('#D9D2E9').setRanges([rng]).build()
  );
  sheet.setConditionalFormatRules(rules);
}

function isMeaningfulTouch_(touchType, outcomeNotes) {
  const t = String(touchType || '').trim();
  const notes = String(outcomeNotes || '').toLowerCase();
  if (CFG.MEANINGFUL_TOUCH.indexOf(t) >= 0) return true;
  if (t === 'Networking Event') {
    return notes.indexOf('scheduled meeting') >= 0 || notes.indexOf('referral') >= 0;
  }
  if (CFG.NON_MEANINGFUL_TOUCH.indexOf(t) >= 0) return false;
  return false;
}

function isOpenPipelineStage_(stage) {
  return ['Identified', 'Engaged', 'Opportunity Created', 'Scheduled', 'Quoted', 'Active Job', 'Stalled'].indexOf(String(stage || '').trim()) >= 0;
}

function toNum_(v) {
  const n = Number(v);
  return isFinite(n) ? n : 0;
}
