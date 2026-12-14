// Sonde : nodemailer envoie un vrai mail (SMTP en clair) a un faux serveur
// local, comme le fait la notification SMTP de Kuma. Lue sur stdin, lancee
// dans l'image avec cwd=/app : resout le nodemailer de l'image.
"use strict";
const net = require("net");
const nodemailer = require("nodemailer");

const recu = { rcpt: [], data: "" };
const serveur = net.createServer((s) => {
    let enData = false;
    let tampon = "";
    s.write("220 sonde ESMTP\r\n");
    s.on("data", (b) => {
        tampon += b.toString();
        if (enData) {
            if (!tampon.includes("\r\n.\r\n")) return;
            recu.data = tampon;
            tampon = "";
            enData = false;
            s.write("250 2.0.0 OK\r\n");
            return;
        }
        let i;
        while ((i = tampon.indexOf("\r\n")) >= 0) {
            const l = tampon.slice(0, i);
            tampon = tampon.slice(i + 2);
            if (/^EHLO|^HELO/i.test(l)) s.write("250 sonde\r\n");
            else if (/^MAIL FROM/i.test(l)) s.write("250 OK\r\n");
            else if (/^RCPT TO/i.test(l)) { recu.rcpt.push(l); s.write("250 OK\r\n"); }
            else if (/^DATA/i.test(l)) { s.write("354 go\r\n"); enData = true; break; }
            else if (/^QUIT/i.test(l)) { s.end("221 bye\r\n"); }
            else s.write("250 OK\r\n");
        }
    });
});

serveur.listen(0, "127.0.0.1", async () => {
    try {
        const t = nodemailer.createTransport({
            host: "127.0.0.1", port: serveur.address().port, secure: false, ignoreTLS: true,
        });
        const r = await t.sendMail({
            from: "Kuma <kuma@example.test>", to: "admin@example.test",
            subject: "sonde de porte", text: "corps de la sonde", html: "<p>corps</p>",
        });
        if (!recu.rcpt.some((l) => l.includes("admin@example.test"))) throw new Error("destinataire non recu");
        if (!recu.data.includes("sonde de porte")) throw new Error("sujet absent du message recu");
        if (!r.accepted || r.accepted.length !== 1) throw new Error(`accepted = ${JSON.stringify(r.accepted)}`);
        console.log("nodemailer : mail envoye et recu par le faux SMTP");
        process.exit(0);
    } catch (e) {
        console.error(`nodemailer : ${e.stack || e}`);
        process.exit(1);
    }
});
setTimeout(() => { console.error("nodemailer : delai depasse"); process.exit(1); }, 20000).unref();
