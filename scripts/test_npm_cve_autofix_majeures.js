// Ce que l'autofix taisait au 2026-12-06 : onze CVE de tar corrigees seulement
// en 8.x (`skip` muet, audit rouge sans issue), toutes les CVE d'un paquet
// jugees sur le correctif de la premiere, et #80 recommentee chaque jour.
//
//   node scripts/test_npm_cve_autofix_majeures.js
'use strict';
const assert = require('assert');
const { decide, pickFixMajeure, pickFix, groupByPackage, partager, renderMajeureAdvice, syncIssue } = require('./npm-cve-autofix.js');

let failures = 0;
function t(name, fn) {
  try { fn(); console.log(`ok   ${name}`); } catch (e) { failures++; console.log(`FAIL ${name}\n     ${e.message}`); }
}
const vuln = (id, pkg, v, fixed) => ({ VulnerabilityID: id, PkgName: pkg, InstalledVersion: v, FixedVersion: fixed });
const groupe = (...v) => Object.values(groupByPackage({ Results: [{ Class: 'lang-pkgs', Type: 'node-pkg', Vulnerabilities: v }] }))[0];

t('pickFix : jamais une version anterieure a celle installee', () => {
  assert.strictEqual(pickFix('7.5.0', '7.1.0, 7.6.2'), '7.6.2');
  assert.strictEqual(pickFix('7.5.0', '7.1.0'), null);
});
t('partager : le correctif couvre toutes les CVE de la majeure', () => {
  const p = partager(groupe(vuln('CVE-1', 'x', '1.0.0', '1.0.1'), vuln('CVE-2', 'x', '1.0.0', '1.0.3')));
  assert.deepStrictEqual(p, { fix: '1.0.3', ids: ['CVE-1', 'CVE-2'], majeures: [], saut: null });
});
t('partager : une CVE en nouvelle majeure ne cache pas celle qui se corrige', () => {
  const p = partager(groupe(vuln('CVE-1', 'x', '1.0.0', '2.0.0'), vuln('CVE-2', 'x', '1.0.0', '1.0.3')));
  assert.deepStrictEqual(p, { fix: '1.0.3', ids: ['CVE-2'], majeures: ['CVE-1'], saut: '2.0.0' });
});
t('partager : tar, nouvelle majeure seule', () => {
  const p = partager(groupe(vuln('CVE-9', 'tar', '6.2.1', '8.0.2'), vuln('CVE-8', 'tar', '6.2.1', '8.0.0')));
  assert.deepStrictEqual(p, { fix: null, ids: [], majeures: ['CVE-8', 'CVE-9'], saut: '8.0.2' });
});
t('renderMajeureAdvice : nomme chaque CVE, et ne change pas d\'un jour a l\'autre', () => {
  const s = renderMajeureAdvice('tar', '6.2.1', ['CVE-8', 'CVE-9'], ['GHSA-a', null]);
  for (const x of ['`tar` 6.2.1', 'CVE-8 exp:', 'CVE-9 exp:', 'GHSA-a']) assert.ok(s.includes(x), x);
  assert.ok(!/20\d\d-\d\d-\d\d/.test(s), 'une date ferait recommenter chaque jour');
});

t('pickFixMajeure : la majeure superieure la plus proche, jamais deux sauts', () => {
  assert.strictEqual(pickFixMajeure('6.2.1', '7.1.0, 7.0.2, 8.0.0'), '7.0.2');
  assert.strictEqual(pickFixMajeure('6.2.1', '6.2.5'), null);
});
t('partager : correctifs sur deux majeures differentes -> pas de saut automatique', () => {
  const p = partager(groupe(vuln('CVE-1', 'x', '1.0.0', '2.0.0'), vuln('CVE-2', 'x', '1.0.0', '3.0.0')));
  assert.strictEqual(p.saut, null);
});
t('decide autoMajeure : override apres la fenetre, derogation avant', () => {
  const base = { installedVersion: '6.2.2', fixedVersionsCsv: '7.0.1', overrideVersion: null, derogationExpiry: null,
    publishDate: '2026-12-01T00:00:00Z', minReleaseAgeDays: 14, autoMajeure: true };
  assert.strictEqual(decide({ ...base, today: '2026-12-20T00:00:00Z' }).action, 'override');
  assert.strictEqual(decide({ ...base, today: '2026-12-05T00:00:00Z' }).action, 'derogate');
  assert.strictEqual(decide({ ...base, overrideVersion: '7.0.1', today: '2026-12-20T00:00:00Z' }).action, 'none');
});
t('decide sans autoMajeure : un correctif de majeure superieure reste ignore', () => {
  assert.strictEqual(decide({ installedVersion: '6.2.2', fixedVersionsCsv: '7.0.1', overrideVersion: null,
    derogationExpiry: null, publishDate: '2026-12-01T00:00:00Z', minReleaseAgeDays: 14, today: '2026-12-20T00:00:00Z' }).action, 'skip');
});

const CORPS = (b) => `${b}\n\ncc @jbsky`;
function joue(blocs, issue) {
  const faits = [];
  syncIssue(blocs, (args) => {
    if (args[1] === 'list') return JSON.stringify(issue ? [issue] : []);
    faits.push(args[1]);
    return '';
  });
  return faits.join(',');
}
t('issue : creee si absente', () => assert.strictEqual(joue(['a'], null), 'create'));
t('issue : meme contenu -> silence', () => assert.strictEqual(joue(['a'], { number: 1, body: CORPS('a') }), ''));
t('issue : fins de ligne de GitHub -> silence', () =>
  assert.strictEqual(joue(['a'], { number: 1, body: CORPS('a').replace(/\n/g, '\r\n') }), ''));
t('issue : contenu change -> corps reecrit et un commentaire', () =>
  assert.strictEqual(joue(['b'], { number: 1, body: CORPS('a') }), 'edit,comment'));
t('issue : plus rien a faire -> fermee', () => assert.strictEqual(joue([], { number: 1, body: CORPS('a') }), 'close'));
t('issue : rien a faire, rien d\'ouvert -> rien', () => assert.strictEqual(joue([], null), ''));

if (failures) { console.error(`${failures} echec(s)`); process.exit(1); }
