//   node scripts/test_npm_retraits.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { retirer, RETRAITS, APPELANTS } = require('./npm-retraits.js');

function arbre() {
  const racine = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'retraits-')), 'node_modules');
  const ecrit = (f, s) => { const p = path.join(racine, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
  for (const n of RETRAITS) ecrit(`${n}/index.js`, "require('tar')");
  for (const a of APPELANTS) ecrit(a, a.endsWith('.mjs') ? "import { x } from 'foreground-child';" : "const tar = require('tar')");
  ecrit('a/node_modules/tar/index.js', '');
  ecrit('a/index.js', "require('tarn'); require('./tar')");
  return { racine, ecrit };
}
let failures = 0;
function t(nom, fn) { try { fn(); console.log(`ok   ${nom}`); } catch (e) { failures++; console.log(`FAIL ${nom}\n     ${e.message}`); } }

t('retire les paquets, copies imbriquees comprises', () => {
  const { racine } = arbre(); retirer(racine);
  for (const n of [...RETRAITS, 'a/node_modules/tar']) assert.ok(!fs.existsSync(path.join(racine, n)), n);
  assert.ok(fs.existsSync(path.join(racine, 'a/index.js')));
});
for (const [nom, code] of [['require', "require('tar')"], ['sous-chemin', 'require("tar/lib/x")'], ['import', "import t from 'tar'"], ['import nu', "import 'cross-spawn'"], ['import dynamique', "await import('tar')"]]) {
  t(`refuse un nouvel appelant (${nom})`, () => {
    const { racine, ecrit } = arbre(); ecrit('neuf/index.js', code);
    assert.throws(() => retirer(racine), /neuf\/index\.js/);
  });
}
t('refuse un appelant connu disparu', () => {
  const { racine, ecrit } = arbre(); ecrit(APPELANTS[0], '');
  assert.throws(() => retirer(racine), /liste perimee/);
});
t('refuse un paquet deja absent', () => {
  const { racine } = arbre(); fs.rmSync(path.join(racine, 'tar'), { recursive: true });
  assert.throws(() => retirer(racine), /a sortir de RETRAITS/);
});
if (failures) process.exit(1);
