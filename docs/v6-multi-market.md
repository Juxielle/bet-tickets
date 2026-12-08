# V6 · Optimiseur multi-marchés

L’[audit préalable](audit-v6.md) décrit la limite à quatre candidats du Beam, les doubles chances dans les calculs existants et les limites des archives.

## Activer et vérifier les choix

Dans **Générateur → Marchés autorisés**, activez **Optimiseur Multi-Market V6**. Automatique laisse les six marchés en lice. Les cases filtrent chaque marché individuellement. Activer V6 autorise les doubles chances et ramène le minimum hérité d’un favori à zéro s’il valait un. Le minimum et les plafonds restent réglables dans les contraintes. Un marché sans cote est visible dans l’analyse, mais exclu des tickets.

Le constructeur, le Beam, les pivots et les remplacements évaluent simultanément les marchés cotés admissibles. Le Beam V6 conserve jusqu’à six candidats par match. Les familles, les plafonds et le budget de recherche continuent de borner les combinaisons partielles. Les contraintes de marché et l’unicité par match sont validées pour toute sélection d’un ticket. Aucun quota minimum de doubles chances n’est imposé.

Dans **Analyse des cotes**, la matrice V6 sépare la probabilité théorique, l’implicite brute du prix, le score et le risque. Dans **Résultats**, ouvrez **Comparer les marchés du ticket**. Les remplacements affichent leur incompatibilité éventuelle ou leur variation de score calculée sur la série affichée. La recherche est heuristique et un remplacement admissible peut encore améliorer le score.

## Calculs et objectifs

La probabilité théorique des doubles chances additionne la masse 1X2 normalisée des issues couvertes. Les prix restent distincts et leur probabilité implicite est leur inverse. Les doubles chances se chevauchent et leurs probabilités ne sont jamais normalisées ensemble.

MarketScore combine la probabilité théorique, le logarithme plafonné du prix, la couverture marginale, le risque, la confiance et l’écart entre probabilité théorique et inverse du prix. Une double chance est comparée à l’issue la plus probable qu’elle couvre. Le terme de protection mesure le gain de probabilité, puis retranche un coût proportionnel à log(cote simple / cote double). Le terme est renforcé lorsque le match est stable. Le favori stable bénéficie en parallèle d’un bonus explicite dans les objectifs autres que Max Hit. Le bonus est souple. Un autre marché peut l’emporter si son prix, sa couverture ou la composition du portefeuille le justifient.

| Objectif | Priorité |
|---|---|
| Précision | Probabilité et prix, avec ancrage du favori stable |
| Max Hit | Nombre attendu de sélections correctes, le prix ayant un rôle secondaire |
| Robust | Réduction du risque et protection utile |
| Couverture | Couverture supplémentaire et complémentarité des pivots |
| Équilibre | Compromis entre probabilité, prix, protection et risque commun |

Les poids de probabilité, prix, couverture, risque, confiance, écart de prix, protection et co-défaillance sont configurables. Le coût de protection initial est 0,8 et le bonus stable 0,64. Ce sont des points de départ pour le benchmark. Ils ne sont pas des coefficients estimés ni des ajustements aux probabilités.

Expected Hits est la moyenne de la somme des probabilités par ticket. Robustness est la moyenne géométrique des probabilités des sélections. Error Coverage est la proportion moyenne de la masse hors favori couverte par la sélection. Market Coverage mesure l’union des issues couvertes pour chaque match du portefeuille, puis moyenne cette masse. Failure Concentration mesure l’échec commun de paires de tickets sur une même rencontre. Worst Shared Failure indique le plus grand nombre de tickets affectés par une issue possible, avec la probabilité théorique de cette issue. La corrélation porte sur les nombres de sélections correctes et tient compte de l’issue commune par match.

## Benchmark

Dans **Backtesting → Benchmark Multi-Market V6**, les versions sont comparées sur une même cohorte simultanée par journée. La référence est la configuration par défaut antérieure à V6. V4 correspond au mode Équilibre avec pivots universels. V5 est marquée indisponible en l’absence de code ou d’artefact correspondant.

Les ablations A, B et C utilisent le même groupe simultané le plus fourni avec au moins une double chance cotée par rencontre. A autorise le 1X2, B les doubles chances, C les six marchés. Les contraintes et la graine sont identiques. Les moyennes d’ablation n’utilisent que les dates où les trois expériences aboutissent. La variante C peut produire des tickets 1X2, uniquement doubles ou mixtes. Les comparaisons rapportent les bonnes sélections, Expected Hits, Brier, log loss, seuils cumulatifs, tickets entiers, familles de marchés et composition. L’analyse après match compte aussi les erreurs qu’une autre double chance cotée aurait couvertes. Cet indicateur n’implique pas qu’un remplacement était admissible avant le match.

Les archives intégrées comportent 160 rencontres et aucune cote double chance. Le benchmark A/B/C réel ne dispose donc d’aucune cohorte commune. Pour l’alimenter, saisissez ou importez les six prix disponibles, conservez des captures admissibles avant le match et ajoutez ensuite les résultats observés. Le script `npm run bench:v6` exécute aussi un contrôle sur des cotes et résultats synthétiques. Les différences du contrôle reflètent en partie le fait qu’un marché double couvre deux issues. Elles ne démontrent aucun gain réel ni avantage financier.

## Fichiers

- Ajouts dans `src/multiMarket.ts`, `src/multiMarketBenchmark.ts`, `src/multiMarket.test.ts`, `scripts/bench-v6.mjs` et `src/MarketSettings.tsx`.
- Nouveaux écrans dans `src/pages/MarketDecision.tsx` et `src/pages/MarketBenchmarkPanel.tsx`.
- Moteur modifié dans `adaptive.ts`, `beam.ts`, `generator.ts`, `optimizer.ts`, `pivots.ts`, `portfolio.ts`, `schemas.ts`, `scoring.ts`, `types.ts` et `lab.worker.ts`.
- Interfaces existantes modifiées dans Analyse, Backtesting, Générateur et Résultats.

## Résultats mesurés

Protocole de référence avec graine 42, trois tickets par date, chevauchement autorisé à 100 %, outsiders permis et recherche rapide. Le test compare les moyennes sur les mêmes dates admissibles.

| Matchs par ticket | Tickets par version | Moteur avant V6 | V4 Équilibre | V6 Équilibre | Tickets entiers |
|---:|---:|---:|---:|---:|---|
| 10 | 12 | 5,58 | 5,42 | 5,83 | 0 pour les trois |
| 20 | 12 | 11,17 | 10,17 | 10,50 | 0 pour les trois |
| 30 | 9 | 14,78 | 14,22 | 14,78 | 0 pour les trois |
| 40 / 50 | — | — | — | — | Cohortes simultanées insuffisantes |

Toutes ces sélections historiques sont des 1X2. Aucune erreur des archives ne peut être réévaluée sur un prix double chance disponible dans les données initiales. Le Brier et le log loss de la V6 sont respectivement de 0,2147 et 0,6186 à 10 matchs, 0,2263 et 0,6433 à 20, puis 0,2353 et 0,6627 à 30. Ils mesurent les sélections retenues par cette variante. Les écarts historiques ont des signes différents selon la longueur et ne mesurent pas un effet des doubles chances.

### Contrôle synthétique des ablations

Deux cohortes de 32 matchs aux six prix synthétiques, six tickets par cellule. Les résultats sont tirés avec une graine distincte de la génération, à partir des probabilités du jeu de contrôle.

| Longueur | A 1X2 | B double chance | C hybride autorisé | Tickets entiers A / B / C |
|---:|---:|---:|---:|---|
| 10 | 7,00 | 9,00 | 9,00 | 0 / 2 / 1 |
| 20 | 12,83 | 17,33 | 17,17 | 0 / 0 / 0 |
| 30 | 17,17 | 24,17 | 25,33 | 0 / 0 / 0 |

La variante C a choisi 59, 119 et 178 doubles chances sur 60, 120 et 180 sélections respectivement. Ce contrôle démontre que les marchés autorisés influencent la construction et que les doubles chances ne sont pas ajoutées après coup.

La compilation et les 89 tests passent, dont les générations de 10, 20, 30, 40 et 50 matchs. Chrome a vérifié le filtre des marchés, l’optimisation avec doubles chances uniquement, la matrice, l’explication des substitutions et le benchmark lorsque les cotes sont absentes.