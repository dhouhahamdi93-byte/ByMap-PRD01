# ByMap PRD-01 — Console de modération

Mini console web de modération réalisée dans le cadre du **Test de sélection – Stage PFE 2027 chez ByMap (PRD-01)**. ByMap est une application tunisienne qui relie les habitants aux lieux, commerces et offres de leur ville ; ce projet reproduit une partie du back-office de pilotage : traitement des signalements de publications, traçabilité complète des décisions et statistiques d'activité.

Les données utilisées sont **entièrement synthétiques** et générées localement par un script de seed (villes tunisiennes : Tunis, Sfax, Sidi Bouzid). Aucune donnée personnelle réelle ni aucun accès aux systèmes de ByMap n'est nécessaire.

## Project Preview

A quick visual tour of the ByMap moderation console interface.

### 1. Login Page
Secure sign-in screen for authorized moderation staff, with a branded workspace overview.

![Login Page](docs/screenshots/01-login.png)

### 2. Moderation Queue
Main moderation workspace listing reported publications with status, reason, city filters, and review actions.

![Moderation Queue](docs/screenshots/02-moderation-queue.png)

### 3. Report Details
Detailed report view showing publication context and moderation decisions with a required justification.

![Report Details](docs/screenshots/03-report-details.png)

### 4. Audit Log
Read-only audit trail recording each moderation action with actor, target, timestamp, and before/after details.

![Audit Log](docs/screenshots/04-audit-log.png)

### 5. Statistics Dashboard
Analytics dashboard summarizing received/resolved reports, average processing time, and city-level activity.

![Statistics Dashboard](docs/screenshots/05-statistics.png)

### 6. Moderator Role Interface
Moderator-scoped view of the console, limited to the moderation queue according to role permissions.

![Moderator Role Interface](docs/screenshots/06-moderator-role.png)

## Objectifs et fonctionnalités principales

- **Jeu de démonstration reproductible** : 3 villes, 10 zones, 50 utilisateurs, 200 publications et 60 signalements (20 par ville) répartis sur 30 jours, avec 4 motifs (`SPAM`, `SCAM`, `HATE_SPEECH`, `OTHER`).
- **File de modération** : liste paginée, filtres par statut, motif et ville, tri du plus ancien au plus récent, consultation du détail d'un signalement avec sa publication, son auteur, sa ville, sa zone et son signalleur.
- **Quatre décisions** avec justification écrite obligatoire (5 à 1000 caractères) : `DISMISS` (classer sans suite), `REMOVE_PUBLICATION` (retirer la publication), `WARN_AUTHOR` (avertir l'auteur), `SUSPEND_AUTHOR` (suspendre l'auteur, **ADMIN uniquement**). Le retrait d'une publication clôt tous ses signalements encore ouverts.
- **Sécurité** : authentification par JWT Bearer, rôles `ADMIN` / `MODERATOR` / `USER`, contrôle des permissions côté API et côté interface.
- **Journal d'audit en lecture seule** : acteur, action, cible, horodatage, état avant/après et justification ; aucune route API de modification ou suppression, et hooks Mongoose qui rejettent toute mutation.
- **Statistiques** : signalements reçus et traités par jour (UTC) et par ville, nombre total de résolutions et délai moyen de traitement.

## Architecture générale

```text
Angular 20 (SPA)  --HTTP/JSON + Bearer JWT-->  Express 5 (API REST)  --Mongoose-->  MongoDB
```

- Le frontend est une application Angular autonome (standalone components) avec gardes de route, service HTTP et intercepteur qui ajoute le token JWT.
- Le backend expose une API REST sans état ; chaque requête protégée vérifie le JWT, charge l'utilisateur en base et contrôle son rôle et son statut (un compte suspendu ne peut pas s'authentifier ni utiliser un token existant).
- MongoDB stocke les six collections métier ; les références utilisent des `ObjectId` Mongoose.

## Technologies utilisées et rôle

| Technologie | Rôle |
| --- | --- |
| Node.js 22 / npm | Exécution du serveur et gestion des dépendances |
| Express 5 | Routage HTTP, middlewares d'authentification et de gestion d'erreurs |
| Mongoose 9 / MongoDB | Modélisation des collections, requêtes et agrégations |
| bcryptjs | Hachage des mots de passe (coût 12) |
| jsonwebtoken | Signature et vérification des tokens JWT |
| dotenv | Chargement de la configuration locale depuis `backend/.env` |
| Jest + Supertest + mongodb-memory-server | Tests automatisés de l'API sur une base MongoDB temporaire isolée |
| Angular 20 / TypeScript / RxJS | Interface web, signaux, routage et appels HTTP |
| Jasmine / Karma | Structure de test unitaire incluse dans le projet Angular (`app.spec.ts`) |

## Prérequis

- **Node.js 20.19+** (Node.js 22 recommandé) et npm.
- **MongoDB** accessible en local sur le port `27017` (ou une URI compatible).
- PowerShell pour les commandes ci-dessous ; le projet est attendu dans `C:\Users\hamdi\ByMap-PRD01`.

## Structure des dossiers principaux

```text
ByMap-PRD01/
├── README.md
├── .gitignore                 # exclut .env, node_modules, dist, caches
├── backend/
│   ├── .env.example           # modèle de configuration sans secret réel
│   ├── .gitignore
│   ├── package.json
│   ├── server.js              # point d'entrée Express
│   ├── config/database.js     # connexion Mongoose
│   ├── middleware/auth.js     # authenticate (JWT) et authorize (rôles)
│   ├── models/                # City, Zone, User, Publication, Report, AuditLog
│   ├── routes/                # auth, cities, reports, users, auditLogs, statistics
│   ├── controllers/           # logique métier et agrégations
│   ├── services/auditLogService.js
│   ├── seed/                  # seedData.js, seed.js, migrateTunisia.js
│   └── tests/                 # suites Jest/Supertest + fixtures et sondes de test
└── frontend/
    ├── package.json / angular.json
    ├── src/environments/environment.ts   # URL de base de l'API
    └── src/app/
        ├── core/              # api.service, auth.service, guards, interceptor, models
        └── pages/             # login, queue, audit, statistics
```

## 1. Installation et lancement du Backend

```powershell
cd C:\Users\hamdi\ByMap-PRD01\backend
npm install
```

Créer `backend/.env` à partir de `backend/.env.example`, puis renseigner un `JWT_SECRET` aléatoire et long (voir section Configuration). Le fichier `.env` ne doit **jamais** être commité.

Démarrer MongoDB, puis générer les données de démonstration (une seule fois, ou à tout moment : le seed est idempotent) :

```powershell
npm run seed
```

Lancer l'API :

```powershell
npm run dev      # avec rechargement automatique (nodemon)
# ou
npm start        # lancement simple
```

L'API écoute sur `http://localhost:5000` (port configurable via `PORT`) et répond sur `http://localhost:5000/api`.

## 2. Installation et lancement du Frontend Angular

```powershell
cd C:\Users\hamdi\ByMap-PRD01\frontend
npm install
npm start
```

Ouvrir `http://localhost:4200`. Le client appelle `http://localhost:5000/api` par défaut ; cette URL se configure dans `frontend/src/environments/environment.ts`.

Production build :

```powershell
npm run build
```

Les fichiers générés sont placés dans `frontend/dist/frontend/browser`.

## 3. Configuration des variables d'environnement

Copier `backend/.env.example` vers `backend/.env` et adapter les valeurs locales. **Aucune valeur secrète n'est fournie dans le dépôt** : le modèle contient uniquement des valeurs d'exemple et un placeholder pour le secret JWT.

| Variable | Rôle | Valeur d'exemple (non secrète) |
| --- | --- | --- |
| `PORT` | Port d'écoute de l'API | `5000` |
| `MONGO_URI` | URI de connexion MongoDB | `mongodb://127.0.0.1:27017/bymap_db` |
| `JWT_SECRET` | Secret de signature des JWT (à remplacer par une chaîne aléatoire locale) | `replace-with-a-long-random-secret` |
| `JWT_EXPIRES_IN` | Durée de validité du token | `8h` |
| `FRONTEND_ORIGIN` | Origine(s) autorisée(s) par CORS, séparées par des virgules | `http://localhost:4200` |
| `SEED_DEMO_PASSWORD` | Optionnel : surcharge le mot de passe des comptes de démo **à leur création initiale** | non défini dans `.env.example` |

Le script `npm run seed` refuse les hôtes MongoDB distants sauf activation explicite de `SEED_ALLOW_REMOTE=true`. Il utilise des identifiants stables et des upserts (`$setOnInsert`) : il ne crée pas de doublons et ne modifie pas les décisions de modération ni les mots de passe existants. Pour une base de développement créée avec l'ancien jeu marocain, `npm run migrate:tunisia` assure une conversion sur place protégée (elle abandonne si un historique de modération existe).

## 4. Comptes de démonstration

Tous les comptes de démonstration sont **synthétiques** et utilisent le mot de passe de démonstration `ByMapDemo2027!` (valeur par défaut du seed ; à ne pas utiliser en production).

| Email | Rôle | Nom affiché |
| --- | --- | --- |
| `admin@bymap.local` | `ADMIN` | Dhouha Hamdi |
| `moderator@bymap.local` | `MODERATOR` | Nama Moderator |
| `user@bymap.local` | `USER` | Sara Member |

Les mots de passe sont stockés uniquement sous forme de hash bcrypt ; aucune valeur en clair n'est persistée en base.

## 5. Collections MongoDB et relations

| Collection | Champs principaux | Relations |
| --- | --- | --- |
| `City` | `name` (unique), `code` (unique), `createdAt`, `updatedAt` | Une ville possède plusieurs `Zone` et `Publication` |
| `Zone` | `name`, `cityId`, timestamps | `cityId → City` ; index unique `(name, cityId)` |
| `User` | `name`, `email` (unique), `password` (hash, `select: false`), `role` (`ADMIN`/`MODERATOR`/`USER`), `isSuspended`, `warnings[]`, timestamps | Auteur de `Publication`, signalleur et/ou auteur cible de `Report`, acteur de `AuditLog` |
| `Publication` | `title`, `description`, `authorId`, `cityId`, `zoneId`, `status` (`PUBLISHED`/`REMOVED`), timestamps | `authorId → User`, `cityId → City`, `zoneId → Zone` ; une publication peut être signalée plusieurs fois |
| `Report` | `publicationId`, `reporterId`, `cityId`, `reason`, `status` (`OPEN`/`RESOLVED`), `decision`, `decisionReason`, `processedBy`, `processedAt`, `createdAt` | `publicationId → Publication`, `reporterId → User`, `cityId → City`, `processedBy → User` |
| `AuditLog` | `actorId`, `action`, `targetType`, `targetId`, `before`, `after`, `reason`, `createdAt`, `updatedAt` | `actorId → User` ; `targetId` référence polymorphe vers `Report`, `Publication` ou `User` |

Indexes notables : filtres de la file `(status, reason, cityId, createdAt)`, recherche par publication, unicité des emails/villes/zones, chronologie de l'audit.

## 6. Endpoints REST principaux

Toutes les routes sont préfixées par `/api` ; sauf `POST /api/auth/login`, elles exigent `Authorization: Bearer <token>`.

| Méthode et chemin | Accès | Description |
| --- | --- | --- |
| `POST /api/auth/login` | Public | Valide les identifiants et renvoie `{ token, user }` (sans hash de mot de passe) |
| `GET /api/auth/me` | Authentifié | Profil public de l'utilisateur courant |
| `GET /api/cities` | Authentifié | Liste des villes pour les filtres |
| `GET /api/reports` | `ADMIN`, `MODERATOR` | Liste paginée ; paramètres `status`, `reason`, `cityId` (ou `city`), `page`, `limit` (≤ 100), `sort=newest\|oldest` |
| `GET /api/reports/:id` | `ADMIN`, `MODERATOR` | Détail d'un signalement avec publication, auteur, ville, zone, signalleur et traitement |
| `POST /api/reports/:id/decision` | `ADMIN`, `MODERATOR` | Body `{ "decision": "DISMISS"\|"REMOVE_PUBLICATION"\|"WARN_AUTHOR"\|"SUSPEND_AUTHOR", "reason": "..." }` ; `SUSPEND_AUTHOR` réservé à `ADMIN` |
| `POST /api/users/:id/suspend` | `ADMIN` | Suspend directement un utilisateur avec `{ "reason": "..." }` |
| `GET /api/audit-logs` | `ADMIN` | Historique paginé en lecture seule ; filtres `action`, `targetType` |
| `GET /api/stats` | `ADMIN` | Agrégations de statistiques décrites ci-dessous |

## 7. Fonctionnement de la modération et des rôles

- **`ADMIN`** : accès à toutes les actions de modération, suspension d'utilisateur, journal d'audit et statistiques.
- **`MODERATOR`** : consulte et traite les signalements avec `DISMISS`, `REMOVE_PUBLICATION` et `WARN_AUTHOR` ; ne peut ni suspendre un utilisateur ni lire le journal d'audit ou les statistiques (API → `403 Forbidden`).
- **`USER`** : aucun accès aux routes de modération (`403 Forbidden`).
- **Non authentifié** : `401 Unauthorized` sur toute route protégée.

La justification écrite (5 à 1000 caractères) est exigée par le backend pour chaque décision et suspension. Retirer une publication passe son statut à `REMOVED` et clôt **tous** ses signalements encore `OPEN` avec le même `processedBy` et le même `processedAt`. Chaque action crée une entrée `AuditLog` (acteur, action, type/id de cible, état avant/après, motif, date). Il n'existe **aucune** route de modification ou de suppression de l'audit, et les hooks Mongoose bloquent `update*`, `delete*`, `replace*` et `bulkWrite` sur cette collection.

Dans l'interface, la décision s'effectue en **trois clics au plus** depuis la file : « Review » → choix de l'action → « Submit decision » (après saisie du motif). Le bouton « Suspend author » est masqué pour le Moderator, mais cette protection est aussi appliquée côté API.

## 8. Statistiques

`GET /api/stats` (ADMIN) calcule les indicateurs depuis MongoDB avec une fenêtre UTC explicite **`[minuit UTC il y a 30 jours, minuit UTC demain)`** (30 jours complets + journée courante, 31 buckets journaliers) appliquée de façon identique aux `$match` et aux buckets générés :

- `daily[]` : `{ date, received, resolved }` par jour UTC ; le KPI « Reports received » de l'interface est la somme de `daily[].received`, ce qui garantit la cohérence entre le KPI et le graphique.
- `byCity[]` : `{ city, count }` = nombre total historique de signalements **reçus** par ville, sans filtre de dates ; conservé à l'identique pour la compatibilité avec les clients existants et le KPI « Cities reporting ».
- `receivedByCity[]` : `{ city, count }` = nombre de signalements **reçus** par ville sur la même fenêtre UTC que `daily[].received` (`createdAt` dans `[startInclusive, endExclusive)`).
- `resolvedByCity[]` : `{ city, count }` = nombre de signalements **résolus** par ville sur la même fenêtre UTC que `daily[].resolved` (`status: "RESOLVED"` et `processedAt` dans `[startInclusive, endExclusive)`).
- Pour `byCity`, `receivedByCity` et `resolvedByCity`, **toutes** les villes de la collection `City` sont présentes, y compris celles dont le compte est `0`. L'interface affiche, pour chaque ville, « X received · Y resolved » avec deux barres bleu/vert reprenant la légende du graphique journalier.
- `resolvedCount` : nombre total de signalements résolus enregistrés.
- `averageProcessingTimeMs` / `averageProcessingTimeHours` : **délai moyen de traitement réellement calculé** par `$avg(processedAt - createdAt)` sur les signalements `RESOLVED` disposant d'un `processedAt`. Les signalements non traités sont exclus et une valeur `0` est renvoyée lorsqu'il n'y a aucune résolution (aucune division par zéro). L'interface affiche ce résultat dans la carte « Avg. processing time » de la page Statistics.

## 9. Commandes de test et résultats exécutés

```powershell
# Suite complète de l'API (Jest + Supertest, base MongoDB temporaire isolée)
cd C:\Users\hamdi\ByMap-PRD01\backend
npm test

# Suite dédiée au contrôle d'accès « Suspend Author »
npx jest tests/suspendAuthorRbac.test.js --runInBand

# Build de production Angular
cd C:\Users\hamdi\ByMap-PRD01\frontend
npm run build
```

Les tests n'utilisent **jamais** la base de développement `bymap_db` : chaque suite démarre un `MongoMemoryServer` dédié. Au premier lancement, `mongodb-memory-server` télécharge un binaire MongoDB de test (~600 Mo sur cet environnement Windows).

**Résultats réellement exécutés lors de l'audit final :**

- Backend `npm test` : **4 suites réussies / 4**, **39 tests réussis / 39**, **0 échec** — couvre l'authentification, les permissions `ADMIN`/`MODERATOR`/`USER`, les 4 décisions et la justification obligatoire, la clôture des signalements après retrait d'une publication, l'audit (création, accès, immuabilité), les statistiques et les bornes de dates UTC (y compris `processedAt`, `receivedByCity`, `resolvedByCity` et les villes à zéro résolution), l'intégrité du seed tunisien (3/10/50/200/60, motifs 15/15/15/15), les filtres par ville et la migration protégée.
- Build frontend `npm run build` : **réussi** (Angular 20, bundle initial 370,13 kB, généré dans `frontend/dist/frontend`).

## 10. Limites connues et hypothèses techniques

- Projet de démonstration local : pas d'inscription publique, pas de refresh token, pas d'envoi réel de notifications ni de configuration de déploiement production.
- Les extensions au choix du sujet PDF (campagne de notifications simulée, groupe témoin, GitHub Actions) et la commande Docker Compose (bonus) ne sont pas implémentées ; le socle obligatoire est complet.
- La mise à jour de modération et l'insertion de l'audit sont deux opérations MongoDB distinctes : MongoDB standalone ne prend pas en charge les transactions multi-documents. Pour une exploitation réelle, utiliser un replica set et envelopper ces écritures dans une transaction.
- L'autorisation est appliquée à la fois par les gardes Angular et par l'API ; le masquage d'un bouton ou d'une route dans le frontend n'est jamais considéré comme une frontière de sécurité.
- Choix d'interprétation des statistiques : la fenêtre UTC de 31 jours (30 jours complets + journée courante) s'applique aux indicateurs temporels `daily`, `receivedByCity` et `resolvedByCity` ; `byCity` reste un total historique non filtré pour assurer la rétrocompatibilité, tandis que `resolvedCount` et le délai moyen couvrent l'ensemble des résolutions enregistrées.
- La suite Karma/Jasmine du frontend (`app.spec.ts`) est présente mais n'a pas été exécutée lors de cet audit ; la validation automatisée porte sur les 39 tests backend et le build de production.

## 11. Usage de l'IA

Des assistants IA (Copilot dans VS Code et Claude via OpenCode) ont été utilisés pour l'inspection du code, la conception et la correction de l'agrégation des statistiques, l'ajout de tests automatisés de permissions et de bornes de dates, ainsi que la rédaction de cette documentation. Chaque modification a été vérifiée par l'exécution effective de `npm test` et de `npm run build` ; les choix techniques (fenêtre UTC, immuabilité de l'audit, séparation des rôles, seed idempotent) restent à expliquer en entretien.

## 12. Sources et licences des ressources externes

- Les données de démonstration sont **générées de façon synthétique** par `backend/seed/seedData.js` : aucun jeu de données externe ni aucune donnée personnelle réelle n'est utilisé.
- Aucune police, image ou bibliothèque graphique hébergée sur un CDN externe n'est chargée par l'interface. L'unique icône (`frontend/public/favicon.ico`) provient du modèle généré par Angular CLI (licence MIT) ; les feuilles de style sont locales.
- Les dépendances tiers sont installées via npm sous leurs licences respectives (notamment Express, Mongoose, bcryptjs, jsonwebtoken, Angular, Jest, Supertest) ; le détail des licences du bundle frontend est généré dans `frontend/dist/frontend/3rdpartylicenses.txt` lors du build.
- Source des exigences fonctionnelles : sujet officiel `Test-PFE-ByMap-PRD-01.pdf` fourni par ByMap ; documentation officielle d'Angular, Express, Mongoose, Node.js et Jest pour les choix d'implémentation.
