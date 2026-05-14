#!/usr/bin/env node
const assert = require('assert');

const url = process.argv[2] || 'https://kwik-command-center.netlify.app/';
const requiredMarkers = [
  'kwik-command-center-version',
  'estimator-proposal-pin-schema-2026-05-06',
  'Estimator + Proposal',
  'renderEstimateProposal',
  'sbSelectOptional',
  'sbInsertOptional',
  'persistRolePin',
  'roles PIN schema SQL'
];

async function main() {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'KWIK Command Center deploy verifier (+https://kwik-command-center.netlify.app/)'
    }
  });
  assert(res.ok, `Expected HTTP 2xx from ${url}, got ${res.status}`);
  const html = await res.text();
  for (const marker of requiredMarkers) {
    assert(html.includes(marker), `Live deploy missing marker: ${marker}`);
  }
  console.log(`Live deploy verified: ${url}`);
  console.log(`Checked ${requiredMarkers.length} markers in ${html.length.toLocaleString()} bytes of HTML.`);
}

main().catch((err) => {
  console.error('Live deploy verification failed:', err.message);
  process.exit(1);
});
