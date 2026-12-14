// Sonde : glob et minimatch, copies de redbean-node (chemin reel de Kuma :
// glob.sync sur un dossier local fixe).
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const rb = path.dirname(require.resolve("redbean-node"));
const glob = require(require.resolve("glob", { paths: [rb] }));
const minimatch = require(require.resolve("minimatch", { paths: [rb] }));
const mm = minimatch.minimatch || minimatch;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sonde-"));
fs.writeFileSync(path.join(dir, "a.js"), "");
fs.writeFileSync(path.join(dir, "b.js"), "");
fs.writeFileSync(path.join(dir, "c.txt"), "");
const sync = glob.globSync || glob.sync;
const trouves = sync(`${dir}/*.js`);
if (trouves.length !== 2) throw new Error(`glob : ${trouves.length} fichiers au lieu de 2`);
if (!mm("a/b.js", "a/*.js") || mm("a/b.txt", "a/*.js")) throw new Error("minimatch : correspondances fausses");
fs.rmSync(dir, { recursive: true, force: true });
console.log("glob/minimatch : listage local et correspondance");
