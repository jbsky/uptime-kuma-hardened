#!/usr/bin/env node
// npm-derogation-pr.js <propositions.json> <dir-du-depot> -- ouvre une PR
// BROUILLON qui pose les derogations datees (.trivyignore + .grype.yaml) des
// CVE npm corrigees seulement en nouvelle majeure (cf. npm-cve-autofix.js).
//
// Ce que ce script ne fait PAS : decider. La PR est brouillon, la
// justification est un TODO : une derogation n'est valable que justifiee par
// un humain (cf. SECURITY.md « Derogations »), qui complete le texte, passe la
// PR en « prete » et la merge. Ni auto-merge, ni push sur main.
//
// Idempotent : un id deja present dans .trivyignore est saute ; une branche
// ou une PR ouverte pour le meme jeu d'ids ne se recree pas.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DELAI_JOURS = 30;
const SAFE = /^[A-Za-z0-9@._\/-]+$/;
const sur = (v) => { if (!SAFE.test(String(v))) throw new Error(`valeur suspecte : ${v}`); return v; };

function addDays(iso, n) {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

// Pure : textes d'entree -> textes de sortie (ou null si rien a ajouter).
function appliquer(trivyignore, grype, propositions, expiry) {
    let t = trivyignore, g = grype, ajoutes = 0;
    for (const { pkg, version, ids, ghsas } of propositions) {
        sur(pkg); sur(version);
        const nouveaux = ids.filter((id) => !new RegExp(`^${sur(id)}\\b`, "m").test(t));
        if (!nouveaux.length) continue;
        t = `${t.replace(/\n*$/, "\n")}\n# ${pkg} ${version} -- correctif en nouvelle majeure seulement.\n`
            + `# TODO justification (paquet charge ? chemin vulnerable atteignable ?) -- a completer avant merge.\n`
            + nouveaux.map((id) => `${id} exp:${expiry}`).join("\n") + "\n";
        const gh = [...new Set(ghsas.filter(Boolean))].filter((x) => !g.includes(sur(x)));
        if (gh.length) {
            g = `${g.replace(/\n*$/, "\n")}  # ${pkg} ${version} -- cf. .trivyignore\n`
                + gh.map((x) => `  - { vulnerability: ${x}, package: { name: "${pkg}", version: ${version}, type: npm } }`).join("\n") + "\n";
        }
        ajoutes += nouveaux.length;
    }
    return ajoutes ? { trivyignore: t, grype: g, ajoutes } : null;
}

function corps(propositions, expiry) {
    return [
        "PR **brouillon** ouverte automatiquement par `npm-cve-watch` : correctif seulement en nouvelle majeure, hors champ des overrides.",
        "",
        ...propositions.map((p) => `- \`${p.pkg}\` ${p.version} : ${p.ids.join(", ")}`),
        "",
        `Derogation proposee jusqu'au **${expiry}** (${DELAI_JOURS} jours).`,
        "",
        "A faire par un humain avant de merger :",
        "1. Verifier si le paquet est charge par le serveur ; sinon le retirer (cf. `scripts/npm-retraits.js`) plutot que deroger.",
        "2. Remplacer les lignes `# TODO justification` de `.trivyignore` par la vraie justification.",
        "3. Passer la PR en « prete » puis merger. Rien n'est merge automatiquement.",
    ].join("\n");
}

function main(argv, run = (cmd, args, cwd) => require("child_process").execFileSync(cmd, args, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString()) {
    const [file, dir = "."] = argv;
    const propositions = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!propositions.length) return console.log("npm-derogation-pr : rien a proposer.");
    const today = new Date().toISOString().slice(0, 10);
    const expiry = addDays(today, DELAI_JOURS);
    const tPath = path.join(dir, ".trivyignore"), gPath = path.join(dir, ".grype.yaml");
    const r = appliquer(fs.readFileSync(tPath, "utf8"), fs.readFileSync(gPath, "utf8"), propositions, expiry);
    if (!r) return console.log("npm-derogation-pr : derogations deja posees.");

    const cle = crypto.createHash("sha256").update(propositions.flatMap((p) => p.ids).sort().join(",")).digest("hex").slice(0, 10);
    const branche = `npm-cve/derogation-${cle}`;
    const sh = (cmd, args) => run(cmd, args, dir);
    if (sh("gh", ["pr", "list", "--head", branche, "--state", "open", "--json", "number", "--jq", "length"]).trim() !== "0"
        || sh("git", ["ls-remote", "--heads", "origin", branche]).trim()) {
        return console.log(`npm-derogation-pr : ${branche} existe deja, rien a faire.`);
    }
    fs.writeFileSync(tPath, r.trivyignore);
    fs.writeFileSync(gPath, r.grype);
    sh("git", ["config", "user.name", "github-actions[bot]"]);
    sh("git", ["config", "user.email", "github-actions[bot]@users.noreply.github.com"]);
    sh("git", ["checkout", "-b", branche]);
    sh("git", ["add", "--", ".trivyignore", ".grype.yaml"]);
    sh("git", ["commit", "-m", `chore(security): derogation datee ${propositions.map((p) => p.pkg).join(", ")} (a justifier)`]);
    sh("git", ["push", "origin", branche]);
    sh("gh", ["pr", "create", "--draft", "--base", "main", "--head", branche,
        "--title", `[npm-cve] derogation a justifier : ${propositions.map((p) => p.pkg).join(", ")}`,
        "--body", corps(propositions, expiry), "--label", "automated"]);
}

module.exports = { appliquer, corps, addDays, main };
if (require.main === module) main(process.argv.slice(2));
