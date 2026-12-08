# BET TICKET LAB

Application React et TypeScript en français pour analyser des cotes saisies manuellement et construire des portefeuilles de tickets complémentaires. Les matchs, les réglages et les générations sont conservés dans le stockage local du navigateur.

## Démarrer

Prérequis. Node.js 22 et npm.

```sh
npm ci
npm run dev
```

Ouvrez l’adresse affichée par Vite. Depuis le tableau de bord, **Charger les matchs fictifs** ajoute huit rencontres de démonstration. Passez ensuite au générateur, puis ouvrez le comparateur dans les résultats.

```sh
npm run test
npm run build
npm run preview
```

## Déployer sur Vercel

1. Poussez les sources vers un dépôt Git et importez-le dans Vercel.
2. Sélectionnez le préréglage **Vite** et Node.js **22.x**. Utilisez `npm ci` pour l’installation et `npm run build` pour le build.
3. Choisissez `dist` comme répertoire de sortie et lancez le déploiement.

Consultez aussi la [documentation Vite sur Vercel](https://vercel.com/docs/frameworks/frontend/vite) et les [versions de Node.js prises en charge](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).

Le site est statique et fonctionne entièrement dans le navigateur. Aucune variable d’environnement ni aucun secret ne sont requis. Chaque origine et chaque profil de navigateur disposent de leur propre stockage local.

## Données et navigation

- **Tableau de bord** — matchs récents, marge moyenne, graphique des marchés de la dernière génération et accès aux données fictives.
- **Matchs** — grille avec plusieurs lignes, saisie individuelle des six marchés, modification, duplication, suppression, import et export CSV/JSON. Pour Excel, collez des lignes séparées par des tabulations dans la grille ou le champ dédié.
- **Analyse des cotes** — probabilités brutes et normalisées, marge, profil, classement des issues et comparaison des doubles chances.
- **Générateur** — 20 méthodes, dont Hybride, contraintes facultatives, pondération avancée et simulation des trois niveaux de diversification.
- **Résultats** — cartes de tickets, matrices de matchs et de marchés, modification du marché d’une sélection, verrous et régénération individuelle. Copie texte et export PDF, CSV et JSON.
- **Historique** — réouverture des générations et comparaison de deux séries sur les cotes, les matchs couverts, la distance et le chevauchement.

Le format court pour un collage sans en-tête suit l’ordre `domicile;extérieur;1;X;2;1X;X2;12`. Le CSV avec en-tête et le JSON suivent les formats exportés. Les cotes acceptent la virgule ou le point décimal. L’identifiant du match est généré lorsqu’il est absent. Un import réutilisant un identifiant remplace la rencontre correspondante.

## Exemple historique

Le tableau de bord présente quatre dates de la saison anglaise 2024–2025, soit 160 rencontres en Premier League, Championship, League One et League Two. Ouvrez une date pour voir les cotes et les scores. Le bouton de génération sélectionne uniquement des rencontres de cette date et enregistre quatre tickets. La taille de chaque ticket, la mise et la méthode sont réglables avant la génération. Les résultats affichent ensuite les sélections validées par les scores réels.

Les données intégrées sont extraites des archives Football-Data [E0](https://www.football-data.co.uk/mmz4281/2425/E0.csv), [E1](https://www.football-data.co.uk/mmz4281/2425/E1.csv), [E2](https://www.football-data.co.uk/mmz4281/2425/E2.csv) et [E3](https://www.football-data.co.uk/mmz4281/2425/E3.csv). Les colonnes AvgCH, AvgCD et AvgCA correspondent aux cotes 1X2 moyennes de clôture. Les scores FTHG et FTAG servent uniquement après la génération.

## Calculs et recherche

Le 1X2 est normalisé en divisant chaque inverse de cote par leur somme. La marge estimée est cette somme diminuée de 1. Une double chance additionne les probabilités normalisées des issues couvertes. En l’absence d’une cote fournie, la double chance apparaît dans l’analyse avec sa probabilité théorique et reste indisponible pour la génération.

Le chevauchement divise le nombre de matchs communs par la taille du plus petit ticket. La distance de Hamming normalisée divise le nombre de marchés différents ou absents par la taille de l’union des matchs.

La recherche traite les petits ensembles par backtracking élagué et utilise une construction gloutonne à priorités variables pour les ensembles plus grands, puis examine des échanges de sélections. Une graine pilote les variations et les tirages. La méthode aléatoire pondérée classe les candidatures par tirage pondéré, puis applique les contraintes et le score de diversité. Le moteur tourne dans un Web Worker.

Le score par ticket additionne la préférence de la méthode et les termes configurables suivants.

- Probabilité de marché moyenne des sélections.
- Fraîcheur moyenne des issues couvertes, calculée par `1 / (1 + apparitions précédentes)`. Les doubles chances alimentent les compteurs de leurs deux issues.
- Contribution moyenne de la cote, mesurée par son logarithme plafonné.
- Distance minimale par rapport aux autres tickets, multipliée par le niveau de diversification.
- Pénalités moyennes de chevauchement et d’exposition.

Les méthodes d’exposition, de chevauchement, de diversification des scénarios et de couverture équilibrée renforcent leur terme correspondant. Le score s’applique aux candidatures valides. Le moteur compare des portefeuilles complets par un objectif commun. Les remplacements et échanges de sélections tiennent compte des autres tickets et de leurs contraintes. Le budget de recherche est borné et un échec de recherche heuristique peut survenir même lorsqu’une combinaison existe. Les incompatibilités simples et les contraintes les plus souvent rejetées sont signalées dans le générateur. Une duplication manuelle crée une copie exacte, que les futures régénérations traiteront comme un ticket existant.

La cote combinée est le produit des cotes. Les montants utilisent l’unité saisie pour la mise. Le produit des probabilités suppose l’indépendance des événements et les corrélations peuvent modifier cette estimation. Les probabilités représentent le marché, et le score mesure les critères du portefeuille. Un gain reste incertain.

## Architecture

- `src/types.ts`, `schemas.ts` — contrats et validation Zod.
- `src/calculations.ts`, `strategies.ts`, `generator.ts`, `worker.ts` — analyse, préférences, contraintes, recherche et traitement en arrière-plan.
- `src/store.ts`, `io.ts` — Zustand, données fictives, import, export et formatage français.
- `src/main.tsx`, `src/pages/`, `ui.tsx`, `style.css` — écrans accessibles, Lucide, Recharts et Tailwind CSS.
- `src/engine.test.ts` — tests Vitest des calculs, contraintes, stratégies, verrous et imports.

## Optimisation avancée

Dans le Générateur, le mode expert expose les algorithmes, les profils de notation, les contraintes d’exposition, le budget, les cotes cibles et les seuils de l’analyse. Les trois nouvelles méthodes utilisent respectivement la recherche combinatoire, la recherche locale et la comparaison par simulation. Une recherche bornée peut échouer malgré l’existence d’une combinaison valide.

Dans les Résultats, la méthode peut être changée pour toute la génération. Le comparateur présente la similarité et l’exposition. La simulation Monte-Carlo, également disponible dans Simulation et méthodes, permet de comparer des générations et d’interrompre les tirages. Backtesting permet de saisir les issues observées, de mesurer les performances et de comparer la calibration au marché sur des dates ultérieures. Les tirages utilisent le modèle indépendant et partagent une issue par rencontre entre tous les tickets.

Le [diagnostic technique](docs/audit-moteur.md) décrit les 17 méthodes initiales. Le [rapport d’optimisation](docs/rapport-optimisation.md) documente les 20 méthodes, les poids, les limites et les mesures.
## Tickets longs

Le Générateur accepte jusqu’à 50 matchs par ticket. Le niveau de calcul et l’objectif s’affichent dans les réglages principaux. Le mode expert permet de choisir le Beam Search, la recherche hiérarchique, la recherche taboue ou le grand voisinage, ainsi que la largeur, la profondeur et le budget. La **probabilité minimale par sélection** permet de refuser les marchés plus fragiles. Les limites de chevauchement et d’exposition s’appliquent aussi aux tickets longs.

Dans **Simulation et méthodes**, utilisez **Comparer les algorithmes** pour comparer les recherches avec les mêmes contraintes. Dans **Backtesting**, la validation par longueur répartit les archives en périodes disjointes. `npm run bench:long` reproduit les mesures et les résultats historiques. Consultez le [diagnostic](docs/audit-50-matchs.md) et le [rapport des tickets longs](docs/rapport-50-matchs.md).
## Diagnostic des erreurs

L’écran **Diagnostic des erreurs** sépare les captures avant match, les rejeux de cotes archivées, les analyses après match et les horodatages non vérifiables. Il affiche les biais par marché, profil, confiance et cote. Dépliez une erreur pour voir les six scénarios et les doubles chances cotées qui auraient couvert son issue. Le volet calibration compare le marché, Platt, l’isotonique et le lissage par intervalles sur une période ultérieure. La génération conserve les probabilités de marché.

Le benchmark historique par longueur utilise désormais une cohorte de coups d’envoi simultanés par journée. Le [rapport de diagnostic](docs/diagnostic-erreurs.md) détaille les résultats, le protocole et ses limites.
## Optimisation adaptative V3

Dans **Optimisation avancée**, choisissez Précision, Couverture ou Équilibre. La matrice des scénarios apparaît dans Analyse des cotes. Résultats affiche les bonnes sélections attendues, les pivots, les échecs partagés et les seuils simulés. Dans Backtesting, **Comparer V2 et V3** lance le walk-forward sur les mêmes cohortes chronologiques. `npm run bench:v3` reproduit les mesures sur les tickets de 10 à 50 matchs.

Consultez [l’audit préalable](docs/audit-v3.md) et le [rapport V3](docs/v3-optimisation.md).
## Pivots universels V4

Dans **Optimisation avancée**, activez la couche de pivots avec la méthode de votre choix ou sélectionnez **Max Hit**. L’analyse classe les matchs en stables, pivots et pièges. Les résultats affichent les cibles et choix réalisés. **Backtesting → Benchmark Pivot-Aware** compare les six variantes sur les mêmes cohortes. `npm run bench:v4` reproduit les chiffres.

Consultez [l’audit V4](docs/audit-v4.md) et le [rapport des pivots universels](docs/v4-pivots.md).
## V6 Multi-Market

Dans **Générateur → Marchés autorisés**, activez V6 et choisissez l’objectif et les marchés. La matrice distingue le prix de la probabilité théorique et les Résultats expliquent les substitutions. Le benchmark compare les versions disponibles et l’ablation 1X2, double chance et hybride lorsque les cotes existent. `npm run bench:v6` reproduit les mesures.

Consultez [l’audit V6](docs/audit-v6.md) et le [rapport Multi-Market](docs/v6-multi-market.md).
Pour diagnostiquer un marché, utilisez **Générateur → Diagnostic développeur · doubles chances**. Le test forcé vérifie la présence réelle du marché dans le premier ticket. Le [rapport du correctif](docs/correctif-doubles-chances.md) explique les blocages, le rejeu des cotes saisies et le benchmark `npm run bench:doubles`.
### Cotes double chance des archives anglaises

Les quatre journées couvrent 160 rencontres et 480 cotes double chance 1X, X2 et 12. Chaque triplet correspond à la ligne 1xBet publiée avant match par TipsterArea. Les fiches et heures de collecte publiées sont dans `src/historical-double-chance.json` et sont accessibles depuis le tableau de bord. Les cotes 1X2 de clôture de Football-Data et les scores restent les références initiales. Les mesures des anciens rapports reflètent leur ancien corpus.