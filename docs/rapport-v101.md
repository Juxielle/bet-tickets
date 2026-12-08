# V10.1 · Prévisions calibrées par la forme

Le déclenchement est explicite. **Marché** reste le mode par défaut. **Forme**, **Hybride** et **Automatique** sont expérimentaux. Sur le rejeu, Forme modifie les probabilités de 19 matchs et le score observé de deux tickets sur la dernière journée, sans gain aux seuils de 18 à 20 hits.

## Audit et intégration

- [temporalForm.ts](../src/temporalForm.ts) sélectionne les dix rencontres admissibles selon la journée et la coupure V10. Les buts proviennent de [historical.ts](../src/historical.ts). La difficulté est estimée à partir des cotes 1X2 pré-match de l’adversaire. Les champs sont facultatifs dans [backtesting.ts](../src/backtesting.ts).
- [hybridForecast.ts](../src/hybridForecast.ts) prépare les sous-scores, calibre le modèle et crée une prévision indépendante des cotes. [types.ts](../src/types.ts) porte son instantané et [schemas.ts](../src/schemas.ts) valide le mode.
- [calculations.ts](../src/calculations.ts) est le point commun des méthodes. Le générateur, le Beam, les pivots, le score Multi-Market, Error Coverage, la recherche V7/V8 et Monte-Carlo utilisent les probabilités transmises avec les matchs. Les cotes réelles restent dans les sélections et les contraintes de prix. Les doubles chances sont les sommes des deux issues exactes couvertes. Leurs trois probabilités ne sont pas normalisées ensemble.
- [worker.ts](../src/worker.ts) prépare les prévisions avant génération et recalcul. [lab.worker.ts](../src/lab.worker.ts) fait de même pour les compétitions de méthodes, les comparaisons d’algorithmes et les exemples historiques. Les anciens benchmarks V7–V9 restent des comparaisons de référence.
- Les réglages et diagnostics sont dans [Generator.tsx](../src/pages/Generator.tsx), [Analysis.tsx](../src/pages/Analysis.tsx), [TeamFormPanel.tsx](../src/pages/TeamFormPanel.tsx), [ForecastDetails.tsx](../src/pages/ForecastDetails.tsx) et [PredictionModeField.tsx](../src/pages/PredictionModeField.tsx). [DailyFixtures.tsx](../src/pages/DailyFixtures.tsx) transmet les cotes du calendrier à l’analyse. [Results.tsx](../src/pages/Results.tsx), [Lab.tsx](../src/pages/Lab.tsx), [LongBenchmarks.tsx](../src/pages/LongBenchmarks.tsx) et [HistoricalExamples.tsx](../src/HistoricalExamples.tsx) fournissent les historiques à leurs points d’entrée. [predictionAudit.ts](../src/predictionAudit.ts) garde les instantanés distincts et retire la prévision dérivée du jeu de calibration du marché.
- [hybridBenchmark.ts](../src/hybridBenchmark.ts), [HybridBenchmarkPanel.tsx](../src/pages/HybridBenchmarkPanel.tsx) et [Backtest.tsx](../src/pages/Backtest.tsx) exposent le rejeu comparatif. [hybridForecast.test.ts](../src/hybridForecast.test.ts) vérifie les marchés, le passage à la génération et à Monte-Carlo, le repli et la protection temporelle.

## Modèle et calibration

Les cinq sous-scores sont bornés entre 0 et 1. La forme combine les points pondérés sur dix et cinq rencontres. La pondération a une demi-vie de 35 jours. L’attaque et la défense utilisent les buts, avec un plafonnement à quatre par match. La régularité combine la fréquence de marquer et celle d’encaisser au plus un but. Le score de lieu privilégie le domicile pour l’équipe locale et l’extérieur pour la visiteuse. Les observations manquantes ramènent le sous-score vers une valeur neutre. La fiabilité baisse avec le nombre de matchs, leur ancienneté et l’absence de scores détaillés.

Les écarts domicile–extérieur et le signal de nul alimentent une régression multinomiale régularisée. L’ajustement utilise 220 itérations au pas de 0,25 et une pénalité L2 de 0,08 sur les coefficients hors intercept. La fonction softmax produit trois probabilités dont la somme vaut 1. Pour chaque date cible, l’entraînement précède les journées de validation, elles-mêmes antérieures à la cible. Il faut au moins 12 exemples d’entraînement et huit en validation, avec de la forme disponible des deux côtés. La calibration exclut les résultats qui n’étaient pas connus au moment de chaque coupure.

| Mode | Règle |
|---|---|
| Marché | Inverse des cotes 1X2 normalisé. |
| Forme | Distribution statistique calibrée si chaque équipe a au moins trois matchs et une fiabilité minimale de 25 %. |
| Hybride | Poids choisi sur la log loss de validation parmi 0, 25, 50 et 75 %, puis multiplié par la fiabilité des deux équipes. |
| Automatique | Retient une source de forme admissible seulement si le gain sur le marché atteint au moins 0,005 en log loss de validation. |

## Résultats chronologiques

Les quatre journées couvrent 160 matchs pour les métriques par match. Les tickets utilisent pour chaque date les mêmes vingt matchs simultanés, soit quatre portefeuilles et douze tickets par mode. Toutes les prévisions et générations d’une journée précèdent le rapprochement avec les résultats de cette journée. La double chance est évaluée séparément, sur la meilleure couverture cotée par probabilité.

| Mode | Matchs ajustés | Accuracy 1X2 | Brier | Log loss | Accuracy doubles | 20 / 19 / 18 | Portefeuilles parfaits |
|---|---:|---:|---:|---:|---:|---:|---:|
| Marché | 0/160 | 51,25 % | 0,5975 | 1,0012 | 78,75 % | 0 / 0 / 3 | 0/4 |
| Forme | 19/160 | 51,88 % | 0,5966 | 1,0005 | 77,50 % | 0 / 0 / 3 | 0/4 |
| Hybride | 0/160 | 51,25 % | 0,5975 | 1,0012 | 78,75 % | 0 / 0 / 3 | 0/4 |
| Automatique | 0/160 | 51,25 % | 0,5975 | 1,0012 | 78,75 % | 0 / 0 / 3 | 0/4 |

La seule journée où les probabilités changent est le 5 octobre 2024. Elle utilise 31 exemples d’entraînement et 37 de validation. La log loss du marché sur la validation vaut 0,9942. Aucun mélange de la grille ne la bat. Sur les 19 matchs ajustés, Forme obtient 11 issues exactes contre 10 pour Marché, un Brier de 0,6050 contre 0,6122 et une log loss de 1,0116 contre 1,0168. Les trois tickets de cette date passent de 16 / 13 / 16 à 15 / 14 / 16. Une seule journée avec un signal actif ne démontre pas de gain général. Les scores détaillés sont disponibles dans les archives. Les résultats saisis sans buts restent utilisables pour la forme, avec des sous-scores de buts moins renseignés.

La calibration par tranche et les résultats par journée sont consultables dans Backtesting. Rejeu reproductible avec **node scripts/bench-v101.mjs rapport-v101.json**.
