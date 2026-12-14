// Sonde : @azure/msal-node se charge et construit une application
// confidentielle (flux client credentials de l'auth AAD de mssql), sans reseau.
"use strict";
const path = require("path");
// Copie de @azure/identity (celle que charge mssql), pas une autre.
const id = path.dirname(require.resolve("@azure/identity"));
const msal = require(require.resolve("@azure/msal-node", { paths: [id] }));
const app = new msal.ConfidentialClientApplication({
    auth: { clientId: "00000000-0000-0000-0000-000000000000", clientSecret: "x",
        authority: "https://login.microsoftonline.com/common" },
});
if (typeof app.acquireTokenByClientCredential !== "function") throw new Error("acquireTokenByClientCredential absent");
console.log("@azure/msal-node : application confidentielle construite");
