# V4 · Pivots universels

Le [rapport d’audit](audit-v4.md) détaille la méthode historique, ses ancrages forts et son alternance sur les autres rencontres. Un résultat intégral isolé ne permet pas de savoir quel mécanisme a contribué à sa réussite.

## Utilisation

Dans **Optimisation avancée**, activez **Pivots universels V4** pour appliquer cette couche à la méthode choisie. La méthode fournit toujours son propre signal de préférence. Les mêmes contraintes de mise, de cote, d’exposition, de marchés, de chevauchement et de verrouillage s’appliquent. **Max Hit** active la couche et donne la priorité à la somme des probabilités, avec des termes secondaires bornés pour la cohérence, les pivots et les échecs partagés. Il n’attribue aucun bonus à la cote ou à la diversité seule. Référence V2, Précision, Couverture et Équilibre conservent leur fonctionnement lorsque la couche est désactivée.

La page **Analyse des cotes** donne la classe, le PivotScore et le détail des composantes. **Résultats** montre les allocations cibles et effectives, ainsi que les fréquences simulées pour chaque seuil entier à partir de 80 %. Les résultats réels servent à l’évaluation rétrospective uniquement.

## Score et allocation

PivotScore est une moyenne pondérée de huit composantes sur [0, 1] : plausibilité des deux premiers scénarios, proximité des deux premiers rangs, entropie, risque du principal, exposition, concentration des scénarios, couverture cotée et masse non couverte pondérée par exposition. Les poids initiaux sont égaux. Cette convention évite d’attribuer une importance statistique aux poids sans validation. Tous les poids et seuils sont réglables en mode expert et utilisables par le benchmark. Aucun terme ne modifie les probabilités de marché.

- **Stable** si le principal atteint 59 % et l’écart au deuxième rang atteint 13 points. Le principal reçoit un bonus de cohérence.
- **Piège** si le principal est sous 42 % et l’écart sous 7 points, ou si moins de deux issues sont plausibles. Une couverture cotée admissible est favorisée ou l’exposition est pénalisée.
- **Pivot** dans les autres cas où plusieurs issues atteignent le seuil de plausibilité. Le seuil initial est de 15 %. La classe ne dépend pas de la méthode.

Les quotas sont souples. Ils attribuent d’abord une place au principal, puis à l’alternative si elle est admissible et que la couverture est activée. À partir de quatre places, une couverture cotée admissible peut être réservée. À partir de cinq, une troisième issue plausible et autorisée peut obtenir une place si la cible de couverture atteint 50 %. Les places exactes restantes sont réparties selon l’écart entre allocation effective et part proportionnelle aux probabilités. Une double chance reste un marché chevauchant plusieurs issues. Elle occupe une place distincte et ne constitue pas une quatrième issue 1X2. Les contraintes peuvent empêcher d’atteindre un quota.

Le constructeur glouton utilise le signal de quota et le Beam conserve des variantes ayant des marchés de pivot différents. La fonction globale combine qualité des allocations, masse couverte et risque de co-défaillance. La recherche locale essaie en priorité les marchés des pivots présents et valide la série complète après chaque modification. Les budgets de la V3 restent applicables aux portefeuilles longs. Une expiration de budget peut faire manquer une solution.

## Validation

**Backtesting → Benchmark Pivot-Aware** compare sur les mêmes cohortes V2 Hybride, Pivot historique et les quatre modes V4. Les réglages sont capturés au lancement. Les essais sur le même historique après ajustement des poids sont exploratoires et demandent une validation indépendante. Le bootstrap apparié utilise des dates entières et requiert au moins huit dates communes avec de la variabilité. Les seules données d’entrées sont les cotes disponibles avant le coup d’envoi selon la provenance du corpus.

Le tableau affiche l’accuracy, la médiane, les bonnes sélections attendues, les seuils cumulatifs, la variance théorique, la couverture moyenne des pivots, la couverture simulée du portefeuille et le drawdown du cumul des écarts entre accuracy observée et attendue par date. Il ne s’agit pas d’un rendement financier. Deux stratégies peuvent choisir des marchés différents. Les doubles chances augmentent mécaniquement la proportion de sélections correctes et n’établissent pas un meilleur rendement.

`npm run bench:v4` calcule les temps médians et les métriques historiques. Le delta du tas JavaScript est mesuré après calcul par rapport au début, avec collecte avant chaque mesure. Il dépend du ramasse-miettes et ne constitue pas un pic mémoire. Le compteur d’états Beam renseigne le pic des états de recherche.

## Fichiers

- Nouveaux modules `src/pivots.ts`, `src/pivotBenchmark.ts`, `src/pivots.test.ts`, `src/pages/PivotBenchmarkPanel.tsx` et `scripts/bench-v4.mjs`.
- Moteur modifié dans `generator.ts`, `beam.ts`, `portfolio.ts`, `optimizer.ts`, `adaptive.ts`, `simulation.ts`, `types.ts`, `schemas.ts` et le worker du laboratoire.
- Réglages et résultats intégrés dans `AdaptiveSettings.tsx`, `pages/Generator.tsx`, `pages/Analysis.tsx`, `pages/Results.tsx`, `pages/Lab.tsx` et `pages/Backtest.tsx`.

## Résultats de référence

Moyenne des bonnes sélections mesurées par ticket. Les longueurs de 10 et 20 utilisent quatre dates et 12 tickets par mode. La longueur de 30 utilise trois dates et neuf tickets par mode.

| Longueur | V2 Hybride | Pivot historique | V4 Précision | V4 Couverture | V4 Équilibre | V4 Max Hit |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 5,67 | 5,33 | 5,75 | 5,67 | 5,42 | 6,33 |
| 20 | 10,75 | 11,17 | 10,33 | 10,25 | 10,17 | 10,92 |
| 30 | 14,78 | 15,11 | 13,56 | 13,56 | 13,56 | 15,22 |
| 40 | — | — | — | — | — | — |
| 50 | — | — | — | — | — | — |

Aucun ticket intégralement correct n’a été observé. Le meilleur résultat à 10 est de 9 pour chaque variante. Pivot historique a atteint 17 à 20, contre 16 pour V2 et 15 pour Max Hit. Max Hit a obtenu une moyenne plus élevée que V2 sur les trois longueurs mesurables, avec une co-défaillance estimée plus importante, par exemple 21,4 % contre 1,0 % sur 10 matchs. À 30 matchs, Précision, Couverture et Équilibre ont produit les mêmes métriques agrégées sur cet échantillon, sous le budget rapide. Les cohortes simultanées comptaient de 29 à 32 rencontres, ce qui empêche le backtest à 40 et 50. Les effectifs sont insuffisants pour distinguer amélioration générale, effet propre à ces dates et hasard. V4 est proposée comme option, le réglage existant est préservé.

### Performance synthétique

68 matchs disponibles, mode Équilibre avec V4, graine 31, 1 000 tirages par portefeuille et médiane de trois mesures après chauffe.

| Longueur | Tickets | Temps | États Beam au pic | Évaluations | Delta du tas |
|---:|---:|---:|---:|---:|---:|
| 10 | 2 | 110 ms | 141 | 32 541 | 2,46 Mio |
| 20 | 4 | 212 ms | 163 | 73 570 | 12,18 Mio |
| 30 | 10 | 541 ms | 91 | 102 030 | 3,25 Mio |
| 40 | 10 | 723 ms | 113 | 116 610 | 15,94 Mio |
| 50 | 20 | 1 703 ms | 88 | 125 444 | 9,65 Mio |

La compilation et les 79 tests automatisés passent. Les tests exercent les 20 méthodes avec la couche V4, les cinq longueurs, les séries de 2, 4, 10 et 20 tickets, les contraintes, le seuil de temps, la mémoire de recherche, la reproductibilité, les cotations manquantes et les portefeuilles distincts.