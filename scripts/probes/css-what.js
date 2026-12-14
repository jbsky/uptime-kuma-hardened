// Sonde : css-what (via cheerio-select / css-select) analyse et applique de
// vrais selecteurs CSS. Charge la copie que cheerio resout, pas une autre.
"use strict";
const path = require("path");
const cheerio = require("cheerio");
const base = path.dirname(require.resolve("cheerio"));
const cssWhat = require(require.resolve("css-what", { paths: [base, require.resolve("cheerio-select", { paths: [base] })] }));
const ast = cssWhat.parse("div > p.x, a[href^='http']:not(.y)");
if (ast.length !== 2) throw new Error(`css-what.parse : ${ast.length} groupes au lieu de 2`);
const $ = cheerio.load("<div><p class='x'>a</p><p>b</p></div><a href='http://z'>l</a>");
const n = $("div > p.x").length + $("a[href^='http']:not(.y)").length;
if (n !== 2) throw new Error(`cheerio : ${n} correspondances au lieu de 2`);
console.log("css-what : analyse et selection de selecteurs");
