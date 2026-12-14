// Sonde : le driver mongodb se charge, s'instancie et echoue proprement
// (erreur de selection de serveur) contre un port ferme -- le chemin que
// parcourt une sonde de type mongodb, sans MongoDB. Aucun reseau sortant.
"use strict";
const { MongoClient, ObjectId } = require("mongodb");

(async () => {
    if (!ObjectId.isValid(new ObjectId().toHexString())) throw new Error("ObjectId invalide");
    // L'analyse d'une URI +srv n'ouvre aucune connexion tant que connect() n'est pas appele.
    new MongoClient("mongodb+srv://u:p@cluster.example.test/db");
    const c = new MongoClient("mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=800&directConnection=true");
    try {
        await c.connect();
        throw new Error("connect() a reussi sur un port ferme");
    } catch (e) {
        if (!/ServerSelection|ECONNREFUSED|connect/i.test(`${e.name} ${e.message}`)) throw e;
    } finally {
        await c.close().catch(() => {});
    }
    console.log("mongodb : driver charge, erreur de connexion propre");
})().then(() => process.exit(0), (e) => { console.error(`mongodb : ${e.stack || e}`); process.exit(1); });
setTimeout(() => { console.error("mongodb : delai depasse"); process.exit(1); }, 20000).unref();
