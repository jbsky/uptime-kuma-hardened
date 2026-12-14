// Sonde : http-proxy-agent (et @tootallnate/once, ou son remplacant) fait
// reellement passer une requete HTTP par un proxy local -- le chemin des
// moniteurs configures avec un proxy. Aucun reseau sortant.
"use strict";
const http = require("http");
const m = require("http-proxy-agent");
const Agent = m.HttpProxyAgent || m.default || m;

const vu = [];
const proxy = http.createServer((req, res) => {
    vu.push(req.url);
    res.end("via-proxy");
});
proxy.listen(0, "127.0.0.1", () => {
    const agent = new Agent(`http://127.0.0.1:${proxy.address().port}`);
    http.get("http://cible.example.test/sonde", { agent }, (res) => {
        let corps = "";
        res.on("data", (d) => (corps += d));
        res.on("end", () => {
            if (corps !== "via-proxy" || !vu.some((u) => u.includes("cible.example.test"))) {
                console.error(`proxy-agent : corps=${corps} vu=${JSON.stringify(vu)}`);
                process.exit(1);
            }
            console.log("http-proxy-agent : requete relayee par le proxy");
            process.exit(0);
        });
    }).on("error", (e) => { console.error(`proxy-agent : ${e.stack || e}`); process.exit(1); });
});
setTimeout(() => { console.error("proxy-agent : delai depasse"); process.exit(1); }, 20000).unref();
