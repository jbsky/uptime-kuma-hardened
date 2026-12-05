// Tests du commit de scripts/npm-cve-autofix.js : un override npm deplace
// node_modules, donc image.manifest -- la porte de build-push exige les deux
// dans le MEME commit (rouge du 2026-12-03 au 12-05 sans cela). Aucun reseau,
// aucun git : le runner de commandes est injecte et enregistre les appels.
//
//   node scripts/test_npm_cve_autofix_commit.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { commitPushDispatch, writeCommitMsg, readCommitMsg } = require('./npm-cve-autofix.js');

let failures = 0;
function t(name, fn) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL ${name}\n     ${e.message}`);
  }
}

function enregistreur() {
  const appels = [];
  const run = (cmd, args) => { appels.push([cmd, ...args].join(' ')); return ''; };
  return { appels, run };
}

t('commitPushDispatch : image.manifest est indexe avec npm-overrides.json', () => {
  const { appels, run } = enregistreur();
  commitPushDispatch('.', 'sujet', 'corps', run);
  const add = appels.find((a) => a.startsWith('git add'));
  assert.ok(add, `aucun git add dans ${JSON.stringify(appels)}`);
  assert.ok(add.split(' ').includes('npm-overrides.json'), add);
  assert.ok(add.split(' ').includes('image.manifest'), add);
});

t('commitPushDispatch : jamais git add -A ni . (gitlink .hardened-ci)', () => {
  const { appels, run } = enregistreur();
  commitPushDispatch('.', 'sujet', 'corps', run);
  for (const a of appels.filter((x) => x.startsWith('git add'))) {
    assert.ok(!/\s(-A|--all|\.)(\s|$)/.test(a), a);
  }
});

t('commitPushDispatch : ordre add -> commit -> push -> dispatch', () => {
  const { appels, run } = enregistreur();
  commitPushDispatch('.', 'sujet', 'corps', run);
  const i = (p) => appels.findIndex((a) => a.startsWith(p));
  assert.ok(i('git add') < i('git commit'));
  assert.ok(i('git commit') < i('git push'));
  assert.ok(i('git push') < i('gh workflow run build-push.yml'));
});

t('writeCommitMsg / readCommitMsg : aller-retour sans perte (backticks, $())', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'autofix-')), 'commit.json');
  const corps = 'engine.io : 6.6.11 -> 6.6.12\n`x` $(id)';
  writeCommitMsg(f, 'fix(deps): sujet', corps);
  assert.deepStrictEqual(readCommitMsg(f), { sujet: 'fix(deps): sujet', corps });
});

if (failures) {
  console.log(`\n${failures} echec(s)`);
  process.exit(1);
}
console.log('\ntous les tests passent');
