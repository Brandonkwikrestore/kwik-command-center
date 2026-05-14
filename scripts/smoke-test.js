#!/usr/bin/env node
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const read = (path) => fs.readFileSync(path, 'utf8');
const index = read('index.html');
const netlify = read('netlify.toml');
const deploy = read('NETLIFY_DEPLOY.md');
const proposalsSql = read('supabase/migrations/20260506000000_create_proposals.sql');
const rolesSql = read('supabase/migrations/20260506000001_repair_roles_pin_schema.sql');

function assertIncludes(haystack, needle, label) {
  assert(haystack.includes(needle), `${label} missing: ${needle}`);
}

function extractBetween(source, startNeedle, endNeedle) {
  const start = source.indexOf(startNeedle);
  assert(start >= 0, `Missing start marker: ${startNeedle}`);
  const end = source.indexOf(endNeedle, start);
  assert(end > start, `Missing end marker after ${startNeedle}: ${endNeedle}`);
  return source.slice(start, end);
}

// Static deploy checks: this repo is intentionally a static Netlify publish.
assertIncludes(netlify, 'publish = "."', 'Netlify publish root');
assertIncludes(netlify, 'Cache-Control = "public, max-age=0, must-revalidate"', 'Netlify HTML cache header');
assertIncludes(deploy, 'Netlify deploys do **not** run Supabase migrations automatically', 'deploy migration warning');

// Supabase schema checks: both runtime tables must be represented in repo SQL.
assertIncludes(proposalsSql, 'create table if not exists public.proposals', 'proposals table');
assertIncludes(proposalsSql, "status text not null default 'draft' check", 'proposal status constraint');
assertIncludes(rolesSql, 'create table if not exists public.roles', 'roles table');
assertIncludes(rolesSql, 'alter table public.roles add column if not exists pin text', 'roles pin repair column');
assertIncludes(rolesSql, "roles_pin_4_digit", 'roles pin constraint');
assertIncludes(rolesSql, "select 'B1'", 'B1 seed');
assertIncludes(rolesSql, "select 'B2'", 'B2 seed');
assertIncludes(rolesSql, "select 'D1'", 'D1 seed');

// Route and legacy alias checks.
assertIncludes(index, "function renderConsultation(el) { return renderEstimateProposal(el); }", 'consultation alias');
assertIncludes(index, "function renderPricing(el) { return renderEstimateProposal(el); }", 'pricing alias');
assertIncludes(index, "function renderConsultation_legacy", 'legacy consultation renderer');
assertIncludes(index, "function renderPricing_legacy", 'legacy pricing renderer');
assertIncludes(index, "nav('estimate-proposal',this)", 'unified navigation');
assertIncludes(index, "sbSelectOptional('proposals'", 'optional proposal select');
assertIncludes(index, "sbInsertOptional('proposals'", 'optional proposal insert');
assertIncludes(index, 'kwik-command-center-version', 'deploy version marker');

// Execute the estimator module with a browser/localStorage shim and exercise required scenarios.
const lineItemsSource = extractBetween(index, 'var LINE_ITEMS = ', '// Unified estimator/proposal state');
const estimatorSource = extractBetween(index, '// Unified estimator/proposal state', "var pricingCat = 'Extraction';");
const store = {};
const sandbox = {
  console,
  window: {},
  location: { protocol: 'file:' },
  __ls: {
    getItem: (key) => Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null,
    setItem: (key, value) => { store[key] = String(value); },
    removeItem: (key) => { delete store[key]; }
  },
  key: (suffix) => `smoke_${suffix}`,
  esc: (value) => String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
  val: (id) => ({
    ep_client: 'Acme Property Management',
    ep_address: '123 Main St',
    ep_loss_type: 'Water / Mold',
    ep_overview: 'Pipe break with microbial concern',
    ep_conditions: 'Wet drywall and elevated moisture',
    ep_scope: 'Extract, dry, contain, and remediate',
    ep_closing: 'Thank you for the opportunity.'
  }[id] || ''),
  document: { getElementById: () => null },
  ROLES: { B1: { name: 'Brandon Bynum', pin: '9999' }, B2: { name: 'Ben Krejcarek' }, D1: { name: 'Dan Falese' } },
  ROLE: 'B1',
  estimateLines: [],
  pricingRate: 'dh',
  toast: () => {},
  alertProposalReady: () => {},
  renderEstimateProposal: () => {},
  getPricingData: () => JSON.parse(store.smoke_pricing || '[]'),
  setPricingData: (value) => { store.smoke_pricing = JSON.stringify(value); }
};
vm.createContext(sandbox);
vm.runInContext(`${lineItemsSource}\nvar pricingCat = 'Extraction'; var pricingRate = 'dh'; var estimateLines = [];\n${estimatorSource}`, sandbox);
sandbox.renderEstimateProposal = () => {};

for (const category of ['Water', 'Mold', 'Fire/Smoke', 'Reconstruction']) {
  sandbox.estimateProposalActiveCat = category;
  if (!sandbox.estimateProposalCategories.includes(category)) sandbox.estimateProposalCategories.push(category);
  const catalog = sandbox.estimateCatalogForCategory(category);
  if (category === 'Water' || category === 'Reconstruction') {
    assert(catalog.length > 0, `${category} should use LINE_ITEMS catalog`);
    const first = catalog[0];
    sandbox.addEstimateCatalogLine(category, first.code, first.desc, first.unit, first.dh, false);
  } else {
    assert.strictEqual(catalog.length, 0, `${category} should allow custom-only lines when no catalog exists`);
    const lines = sandbox.getEstimateProposalLines();
    lines.push(sandbox.normalizeEstimateLine({ category, description: `${category} custom service`, qty: 1, unit: 'each', rate: 100, isCustom: true }));
    sandbox.setEstimateProposalLines(lines);
  }
}
const totals = sandbox.estimateProposalTotals();
assert.strictEqual(totals.lines.length, 4, 'expected Water, Mold, Fire/Smoke, and Reconstruction lines');
assert(totals.total > 0, 'total should be positive');
const proposal = sandbox.buildProposalText(sandbox.estimateDetails(), totals);
for (const section of ['Client Info', 'Property Info', 'Situation Overview', 'Conditions Observed', 'Recommended Scope of Work', 'Line Item Breakdown', 'Totals', 'Closing Statement']) {
  assertIncludes(proposal, section, `proposal section ${section}`);
}

// Security: safeDesc/safeUnit must strip backticks and backslashes to prevent onclick injection.
const safeDescLine = index.split('\n').find(l => l.includes('var safeDesc'));
assert(safeDescLine && safeDescLine.includes('`'), 'safeDesc strip pattern must include backtick (XSS fix)');

// Validation: negative custom line rate must be rejected before line is pushed.
assertIncludes(index, "if(rate < 0){ toast('Rate must be 0 or greater','err'); return; }", 'negative rate guard');

// Validation: whitespace-only client/address must be rejected.
assertIncludes(index, "if(!details.client.trim() && !details.address.trim())", 'whitespace trim in saveProposal');

// Schema: RLS must be enabled on both tables.
assertIncludes(proposalsSql, 'alter table public.proposals enable row level security', 'proposals RLS enabled');
assertIncludes(rolesSql, 'alter table public.roles enable row level security', 'roles RLS enabled');

// Schema: UNIQUE constraint on role_code must exist.
assertIncludes(rolesSql, 'roles_code_unique', 'roles unique constraint');

// Runtime: addCustomEstimateLine must not add a line when rate is negative.
const lineCountBefore = sandbox.getEstimateProposalLines().length;
const origVal = sandbox.val;
sandbox.val = (id) => ({ ep_custom_desc: 'Neg test', ep_custom_qty: '1', ep_custom_unit: 'each', ep_custom_rate: '-99' }[id] || '');
let toastCalled = false;
const origToast = sandbox.toast;
sandbox.toast = () => { toastCalled = true; };
sandbox.addCustomEstimateLine();
sandbox.val = origVal;
sandbox.toast = origToast;
assert.strictEqual(sandbox.getEstimateProposalLines().length, lineCountBefore, 'negative rate must not add a line item');
assert(toastCalled, 'negative rate must trigger toast error');

// Execute the PIN block and verify local > roster > defaults priority.
const pinSource = extractBetween(index, '// Default PINs — Admin can change in Access & Passcodes', '// ── SETTINGS FUNCTIONS');
const pinStore = {};
const pinSandbox = {
  console,
  location: { protocol: 'file:' },
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_KEY: 'anon',
  __ls: {
    getItem: (key) => Object.prototype.hasOwnProperty.call(pinStore, key) ? pinStore[key] : null,
    setItem: (key, value) => { pinStore[key] = String(value); }
  },
  ROLES: { B1: { pin: '9999' }, B3: { pin: '4444' } },
  fetch: async () => ({ ok: true })
};
vm.createContext(pinSandbox);
vm.runInContext(pinSource, pinSandbox);
assert.strictEqual(pinSandbox.getPin('B3'), '4444', 'custom roster PIN should be used');
assert.strictEqual(pinSandbox.getPin('D1'), '1111', 'D1 default PIN should exist');
pinSandbox.setPin('B1', '1234');
assert.strictEqual(pinSandbox.getPin('B1'), '1234', 'local PIN should override roster/default');
assert.strictEqual(pinSandbox.ROLES.B1.pin, '1234', 'in-memory role PIN should update');

console.log('Smoke tests passed: Netlify config, Supabase SQL, estimator scenarios, proposal text, and PIN fallback.');
