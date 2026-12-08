# Correctif du chemin des doubles chances

L’[audit avant modification](audit-doubles-chances.md) retrace le pipeline et identifie les causes. Sur les archives intégrées, les trois prix manquent et les marchés correspondants ne peuvent entrer dans un ticket. Sur des rencontres cotées, les deux blocages corrigés sont l’autorisation qui pouvait rester inactive après Automatique et la coupe prématurée du Beam hors V6. La régénération historique pouvait également perdre les prix ajoutés en rechargeant la ligne source.

## Corrections

- **Historique.** Le rejeu et la régénération relisent les cotes double chance saisies pour le même identifiant, les mêmes équipes et la même date. Les cotes 1X2 de clôture et les scores de référence sont préservés. Les sources archivées restent intactes. L’absence de prix et l’exclusion par les réglages sont affichées séparément.
- **Autorisation.** Le bouton Automatique réactive les doubles chances et réinitialise le masque de marché. Les plafonds explicitement définis, l’exposition, la cote totale et le nombre d’issues par ticket continuent de s’appliquer. Pour une génération historique existante, l’option d’autorisation est explicite dès qu’un prix double chance est disponible.
- **Construction.** Chaque marché coté et admissible est proposé au Beam, pour V6 et pour les méthodes historiques. Les anciens choix de taille du Beam et de budget continuent de régir les états conservés. La règle est une sélection par match, qu’il s’agisse d’un 1X2 ou d’une double chance.
- **Recherche locale.** Un passage sur les six marchés du même match teste les substitutions dans les deux sens. Il conserve une substitution uniquement quand la validation passe et que le score global augmente. Les sélections verrouillées restent en place. L’optimiseur n’impose aucun quota de doubles chances.
- **Évaluation.** Les probabilités 1X2 et les sommes des doubles chances sont inchangées. evaluateMarketCandidate expose séparément cote, implicite, probabilité théorique, gain attendu, valeur indicative, couverture, diversification et risque. Le score de pivot expose les éléments de stabilité et la masse additionnelle couverte. Dans le portefeuille V6, la diversité des marchés est calculée sur les sélections des mêmes matchs et s’ajoute à la couverture et aux co-défaillances.

## Diagnostic développeur

Dans **Générateur → Diagnostic développeur · doubles chances**, activez l’enregistrement de la trace ou lancez un **test forcé** sur un match et un marché. Le test crée une nouvelle génération et verrouille la sélection dans le premier ticket. Il exige une cote fournie et respecte les contraintes. Les points de contrôle sont l’admission, le Beam, la recherche locale et le ticket final enregistré.

Dans **Résultats → Diagnostic des marchés**, la grille affiche les six candidats et les marchés effectivement retenus. Les événements indiquent les propositions et les rejets observés, ainsi que les contraintes rencontrées. Une candidature peut apparaître dans un état rejeté et dans un autre état accepté. Un candidat proposé sans rejet précis peut avoir disparu lors d’une coupe du Beam, par manque de place ou par classement. La trace ne lui attribue pas de cause inventée. Les six comparaisons directes indiquent les gains de probabilité, les cotes et l’écart global si les deux substitutions sont admissibles.

**Backtesting → Benchmark Multi-Market V6** conserve l’ablation en trois variantes sur les mêmes journées cotées et affiche désormais moyenne, médiane, minimum, maximum, variance, seuils et nombre de sélections des six marchés. Les archives intégrées sans prix double chance ne permettent pas de mesurer le gain historique de B ou C. Un contrôle synthétique avec des prix et des résultats de référence vérifie que les pipelines A, B et C sont exécutables. Les fréquences sur un événement qui couvre deux issues ne se comparent pas directement à la rentabilité d’un 1X2.

## Fichiers

- Noyau et trace dans `generator.ts` (makePick, marketRejection, validateTicket, generate), `beam.ts` (beamPortfolio), `optimizer.ts` (optimize), `marketSearch.ts` (improveMarkets), `marketTrace.ts` et `multiMarket.ts`.
- Scoring de portefeuille et pivots dans `portfolio.ts` et `pivots.ts`. Calcul des cotes synthétiques de benchmark uniquement dans les scripts.
- Cotes historiques dans `historical.ts` (archiveWithQuotedDoubles), `HistoricalExamples.tsx` et `pages/Results.tsx`.
- Interface et persistance dans `MarketSettings.tsx`, `pages/Generator.tsx`, `pages/MarketDebug.tsx`, `pages/MarketDecision.tsx`, `worker.ts`, `types.ts` et `store.ts`.
- Mesures et tests dans `multiMarketBenchmark.ts`, `pages/MarketBenchmarkPanel.tsx`, `doubleChancePipeline.test.ts` et `scripts/bench-doubles.mjs`.

## Vérification avant/après sur le même contrôle

Deux tickets par longueur, 62 rencontres synthétiques aux six prix, objectif Robust, graine 42. La colonne 1X2 rejoue la situation dans laquelle Automatique avait laissé l’interrupteur double chance désactivé. La colonne six marchés active l’autorisation corrigée et laisse les contraintes restantes identiques. Expected Hits est une espérance par ticket. Aucun résultat réel ne participe à cette mesure.

| Matchs par ticket | 1X2 seul, choix 1 / X / 2 | Six marchés, choix 1 / X / 2 / 1X / X2 / 12 | Expected Hits 1X2 / six marchés |
|---:|---|---|---:|
| 10 | 19 / 0 / 1 | 0 / 0 / 0 / 7 / 1 / 12 | 4,63 / 7,56 |
| 20 | 33 / 3 / 4 | 0 / 0 / 0 / 10 / 0 / 30 | 8,75 / 15,10 |
| 30 | 54 / 1 / 5 | 0 / 0 / 0 / 17 / 0 / 43 | 13,14 / 22,38 |
| 40 | 74 / 1 / 5 | 0 / 0 / 0 / 24 / 0 / 56 | 17,40 / 29,40 |
| 50 | 86 / 0 / 14 | 0 / 0 / 0 / 32 / 6 / 62 | 21,57 / 36,17 |

Le contrôle Robust préfère les doubles chances sur ces cotes synthétiques. Un autre test passe par le même optimiseur avec un favori stable et un match équilibré et produit un ticket mixte contenant 1 et 12. Les trois tests forcés vérifient séparément la présence de 1X, X2 et 12 dans le premier ticket, avec passage par le Beam, la recherche locale et la sortie. Aucun prix double chance ne peut être déduit du benchmark pour les archives réelles.

L’ablation préexistante a été rejouée sur deux cohortes synthétiques aux six prix, six tickets par variante. À 10 matchs, la moyenne observée est de 6,83 pour A (1X2), 8,83 pour B (double chance) et 9,00 pour C (mixte autorisé). À 20 matchs, elle est de 12,50 / 17,17 / 17,17. À 30 matchs, elle est de 17,17 / 25,17 / 25,33. C utilise respectivement 55, 118 et 178 doubles chances sur 60, 120 et 180 sélections. Ces essais valident le pipeline et le benchmark. Ils ne mesurent pas une amélioration sur des paris réels.

Le parcours Chrome vérifie l’autorisation Automatique, les trois marchés forcés, les six comparaisons directes, la saisie d’un prix double chance par le formulaire Matchs, sa présence dans un ticket historique et sa conservation lors d’une régénération verrouillée.