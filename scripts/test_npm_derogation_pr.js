// node scripts/test_npm_derogation_pr.js
'use strict';
const assert = require('assert');
const { appliquer, addDays } = require('./npm-derogation-pr.js');
let failures = 0;
function t(n, fn) { try { fn(); console.log(`ok   ${n}`); } catch (e) { failures++; console.log(`FAIL ${n}\n     ${e.message}`); } }
const prop = [{ pkg: 'css-what', version: '6.2.2', ids: ['CVE-1', 'CVE-2'], ghsas: ['GHSA-a', null] }];
t('ecrit trivyignore + grype, avec TODO de justification', () => {
  const r = appliquer('X exp:2027-01-01\n', '  - { a }\n', prop, '2027-02-01');
  assert.ok(r.trivyignore.includes('CVE-1 exp:2027-02-01') && r.trivyignore.includes('TODO justification'));
  assert.ok(r.grype.includes('GHSA-a') && !r.grype.includes('null'));
  assert.strictEqual(r.ajoutes, 2);
});
t('idempotent : ids deja presents -> rien', () => {
  assert.strictEqual(appliquer('CVE-1 exp:2027-01-01\nCVE-2 exp:2027-01-01\n', '', prop, '2027-02-01'), null);
});
t('refuse une valeur suspecte', () => {
  assert.throws(() => appliquer('', '', [{ pkg: 'x; rm', version: '1', ids: ['A'], ghsas: [] }], 'd'));
});
t('addDays', () => assert.strictEqual(addDays('2026-12-12', 30), '2027-01-11'));
process.exit(failures ? 1 : 0);
