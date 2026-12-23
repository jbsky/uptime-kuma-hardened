# Securite

## Signaler une vulnerabilite

Par un [avis de securite prive GitHub](https://github.com/jbsky/uptime-kuma-hardened/security/advisories/new),
pas par une issue publique.

Une vulnerabilite d'Uptime Kuma lui-meme (serveur, frontend, dependances npm)
releve de l'amont : <https://github.com/louislam/uptime-kuma/security>. Elle est
corrigee ici par une montee de version dans `versions.json`.

## Ce que la CI bloque, et ce qu'elle rapporte seulement

| Perimetre | Scanne | Effet |
|---|---|---|
| Paquets Alpine copies dans l'image (node, OpenSSL, SQLite, ICU...) | Trivy sur le stage `prep`, a chaque build | **bloque** sur un CRITICAL corrigeable |
| Dependances npm de Kuma (`/app/node_modules`) | Trivy sur l'image finale a chaque publication ; Trivy + Grype chaque mardi | rapport SARIF + une issue tenue a jour |

## Dependances npm d'Uptime Kuma : overrides et derogations

**Decision du 2026-10-06**, qui renverse celle du 2026-09-19 (« seule une
montee de Kuma corrige ») : en 2.5.5, derniere version de l'amont, l'audit
restait rouge sur 42 alertes HIGH/CRITICAL corrigeables, toutes dans le
`package-lock.json` d'Uptime Kuma (issue #8). Attendre l'amont laissait des
correctifs publies hors de l'image pendant des semaines.

### Overrides (`npm-overrides.json`)

Le stage `deps` reprend le lockfile de l'amont, puis force une version
corrigee pour chaque paquet liste, dans la **meme majeure** (correctif ou
mineure). Chaque entree nomme les avis qu'elle corrige. Deux gardes, au build
(`scripts/npm-overrides.js`) :

- `apply` echoue si l'amont a rattrape la version epinglee (ou si le paquet a
  disparu) : l'override se retire, il ne retrograde jamais ;
- `verify` echoue si une copie visee est **sous** la version de l'override
  apres `npm install` (au-dessus : correctif plus recent, sain).

Quand les copies d'un meme paquet ne sont pas au meme niveau dans le lockfile
de l'amont (2.5.11 : `qs` 6.16.2 sous `express`, 6.14.3 a la racine, correctif
6.16.1), `apply` epingle la **plus haute** des deux : epingler 6.16.1 aurait
fait redescendre les copies saines, que npm laisse en place, et l'ancien
`verify` (egalite stricte) cassait le build. Teste par
`scripts/test_npm_overrides.js`.

Le `.npmrc` de l'amont reste en vigueur : `min-release-age=14`, aucune version
publiee depuis moins de 14 jours n'entre dans l'image. Ecart le plus large :
`mysql2` 3.11 -> 3.24 (stockage MariaDB seulement ; en SQLite il n'est pas
charge).

Le prix accepte : Kuma tourne sur un arbre de dependances que l'amont n'a pas
teste tel quel. `scripts/test.sh` et le deploiement le valident ici.

### Derogations (`.trivyignore`, `.grype.yaml`)

Ce qui n'a de correctif que dans une nouvelle majeure n'est pas force :

| Paquet | Correctif | Pourquoi la derogation |
|---|---|---|
| `nodemailer` 7.0.13 | 8.x a 10.x | charge (notifications et sonde SMTP), mais Kuma n'utilise ni l'option `raw` ni OAuth2, et les adresses analysees viennent de la configuration admin. Risque accepte : un deni de service par le serveur SMTP configure, s'il devient hostile |
| `glob` 10.5.0, `minimatch` 9.0.9 | 14.x, 11.x | charges par `redbean-node`, qui liste un dossier fixe sans aucune option : ni pattern externe, ni `ignore`, ni `signal` |
| `mongodb` 4.17.2 | 7.8.0 | critique mais limite a `mongodb+srv://` avec un DNS controle par l'attaquant ; seule la sonde de type mongodb le charge, et le parc n'en a aucune. A rejustifier si une sonde mongodb apparait |
| `tedious` 19.2.2 | 20.4.1 | charge a chaque demarrage par `mssql` (un retrait casserait Kuma), mais l'avis exige une connexion a un serveur SQL Server hostile, donc une sonde sqlserver ; le parc n'en a aucune. `mssql` >= 12.7 accepte tedious 20 : correctif a porter en amont. A rejustifier si une sonde sqlserver apparait |
| `parse5` 7.3.0 | 8.1.1 | seul `cheerio` le charge, pour la page de statut, sur l'`index.html` de Kuma et des champs saisis par l'admin, jamais sur du HTML d'un site surveille. Aucune version de `cheerio` n'accepte encore parse5 8. A rejustifier si cheerio analyse une source externe |
| `domutils` 3.2.2 | 4.1.0 | meme chaine `cheerio` que `parse5`, sur le meme HTML. `removeSubsets()` exige un document geant ou tres imbrique ; `getFeed()` analyse des flux RSS/Atom, ce que le serveur ne fait jamais avec cette bibliotheque. `cheerio` 1.2.0 exige encore domutils 3.x |
| `@azure/msal-node` 5.6.0 | 7.1.0 | tire par `@azure/identity` (authentification AAD de mssql). L'avis porte sur le flux « authorization code » ; Kuma ne fait aucune redirection navigateur, donc jamais ce flux |
| `@tootallnate/once` 1.1.2 | 2.0.1 | tire par `http-proxy-agent`, utilise seulement par les moniteurs passant par un proxy. Avis LOW (CVSS 3.3) |

Les entrees de `.trivyignore` expirent le **2027-01-06** : passe cette date,
l'audit redevient rouge et la derogation se rejustifie ou tombe. Grype n'a
pas d'expiration ; les deux listes se retirent ensemble. Toute alerte
nouvelle sur ces paquets reste visible (derogation par identifiant, pas par
paquet).

### Derogation courte : correctif trop recent pour `min-release-age`

Le `.npmrc` de l'amont impose `min-release-age=14`. Quand le correctif d'une
CVE vient de sortir, l'override `npm-overrides.json` echoue au build
(`ETARGET`) tant que la fenetre n'est pas passee -- ce n'est pas qu'il
n'existe pas, juste qu'il n'est pas encore pris. Derogation a echeance
courte (la date d'ouverture de la fenetre, pas 2027-01-06), le temps de
reposer l'override :

| CVE | Paquet | Correctif | Publie le | Repasser l'override apres |
|---|---|---|---|---|
| CVE-2026-111181 | `body-parser` 1.20.8 | 1.20.9 | 2026-10-22 | 2026-11-05 |
| CVE-2026-109869 | `undici@6` 6.28.1 | 6.29.1 | 2026-10-15 | 2026-10-29 |
