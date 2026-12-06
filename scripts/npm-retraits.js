#!/usr/bin/env node
// npm-retraits.js <dir> -- retire de <dir>/node_modules des paquets que le
// serveur ne charge jamais, et dont les CVE faisaient rougir l'audit :
//   tar, node-gyp                  <- commandes de build de node-pre-gyp
//   cross-spawn, foreground-child  <- l'executable de `glob`
//
// Les fichiers qui les chargent encore doivent etre EXACTEMENT ceux d'APPELANTS,
// tous hors du chemin du serveur. Un de plus : une montee de Kuma s'en sert, le
// build echoue ici et pas en production. Un de moins : la liste est perimee, ou
// la recherche est devenue aveugle.
"use strict";
const fs = require("fs");
const path = require("path");

const RETRAITS = ["tar", "node-gyp", "cross-spawn", "foreground-child"];
const APPELANTS = [
    "@mapbox/node-pre-gyp/lib/install.js",
    "@mapbox/node-pre-gyp/lib/package.js",
    "@mapbox/node-pre-gyp/lib/testpackage.js",
    "@mapbox/node-pre-gyp/lib/util/compile.js",
    "redbean-node/node_modules/glob/dist/esm/bin.mjs",
];
const CHARGE_RE = new RegExp(
    `(?:require(?:\\.resolve)?\\(|\\bfrom|\\bimport\\(?)\\s*["'](?:${RETRAITS.join("|")})(?:/[^"']*)?["']`);

function parcourir(dir, visite) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory() && visite(p, true)) parcourir(p, visite);
        else if (e.isFile()) visite(p, false);
    }
}

function retirer(racine) {
    const absents = RETRAITS.filter((n) => !fs.existsSync(path.join(racine, n)));
    if (absents.length) throw new Error(`absents de l'arbre, a sortir de RETRAITS : ${absents.join(", ")}`);
    const appelants = [];
    parcourir(racine, (p, dossier) => {
        if (!dossier) {
            if (/\.[cm]?js$/.test(p) && CHARGE_RE.test(fs.readFileSync(p, "utf8"))) {
                appelants.push(path.relative(racine, p).split(path.sep).join("/"));
            }
            return false;
        }
        if (path.basename(path.dirname(p)) === "node_modules" && RETRAITS.includes(path.basename(p))) {
            fs.rmSync(p, { recursive: true });
            return false;
        }
        return true;
    });
    const enTrop = appelants.filter((a) => !APPELANTS.includes(a));
    const perdus = APPELANTS.filter((a) => !appelants.includes(a));
    if (enTrop.length) throw new Error(`chargent un paquet retire : ${enTrop.join(", ")}`);
    if (perdus.length) throw new Error(`appelants connus introuvables, liste perimee : ${perdus.join(", ")}`);
}

module.exports = { retirer, RETRAITS, APPELANTS };

if (require.main === module) {
    try {
        retirer(path.resolve(process.argv[2], "node_modules"));
    } catch (e) {
        console.error(`npm-retraits: ${e.message}`);
        process.exit(1);
    }
}
