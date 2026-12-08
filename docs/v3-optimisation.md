# BET TICKET LAB V3

Le [rapport d’audit préalable](audit-v3.md) décrit les calculs, contraintes et redondances relevés avant les changements.

## Qualité et matrice

La matrice conserve pour chaque match les probabilités normalisées d’origine, le principal, le deuxième 1X2, les couvertures cotées et les six évaluations. La qualité est une moyenne pondérée des composantes disponibles. Elle utilise la marge absolue, la séparation entre les deux premiers rangs, la stabilité sous perturbation relative, l’accord entre probabilités théoriques et inverses des prix double chance, et le complément de l’entropie. En option, l’historique comparable décrit l’écart entre fréquence du favori et probabilité moyenne dans le même profil. Il demande au moins 100 observations sur cinq dates antérieures par profil. Les composantes absentes sont exclues du dénominateur. Les classes A, B et C sont descriptives et dépendent de deux seuils configurables.

Les poids initiaux de marge, séparation, stabilité, accord, concentration et historique sont respectivement 1, 2, 1, 1, 2 et 0. Les seuils initiaux sont 53 et 33, et la perturbation relative vaut 7 %. Ce sont des réglages de sélection explicites, avec une composante historique désactivée par défaut. Aucun de ces paramètres ne modifie les probabilités utilisées en simulation.

## Modes et optimisation globale

Le tableau de bord permet de choisir **Précision**, **Couverture** ou **Équilibre**. Référence V2 conserve le parcours de génération précédent et reste le défaut des configurations existantes. Les modes V3 utilisent un score commun contenant qualité des sélections, bonnes sélections attendues, cohérence, couverture, diversité, risques partagés, sélections faibles, répétitions et écart à la cote cible. Les multiplicateurs relatifs qualité/couverture valent 2/0,25, 0,55/2 et 1,25/1,25. Les poids de qualité, de fragilité et d’échec partagé sont éditables. La tolérance comprend un seuil de fragilité descriptif et un seuil minimal de probabilité qui joue le rôle de contrainte dure.

Les pivots sont les matchs récurrents dont l’incertitude et l’exposition combinées dépassent le seuil de repérage. La cible est une fraction configurable des issues plausibles. Le nombre de tickets minimum est calculé à partir des unions d’issues des marchés disponibles. C’est un minimum local qui peut devenir irréalisable avec les contraintes de l’ensemble du portefeuille. La concentration compte, par match, la probabilité que deux tickets tirés parmi le portefeuille échouent tous deux sur cette rencontre, puis moyenne ce résultat sur les matchs. Les lignes montrent aussi l’échec attendu et, si l’issue est enregistrée, le nombre de tickets effectivement touchés.

En mode automatique, la V3 utilise le Beam adaptatif à 10 matchs, puis la construction hiérarchique avec groupes d’environ cinq à partir de 20, et d’environ dix à partir de 36. La largeur tient compte de la taille, des marchés cotés, de l’entropie moyenne, du nombre de tickets et des plafonds. À partir de 40, la recherche locale teste des mouvements de blocs entre tickets en plus des remplacements et échanges unitaires. Le score est évalué sur la série complète et garde les améliorations admissibles. À 50, la simulation peut aussi départager plusieurs portefeuilles finalistes. La recherche reste bornée et les contraintes existantes s’appliquent toujours.

## Indicateurs après génération

Expected Hits est la somme des probabilités des sélections. La variance affichée somme p(1−p) sous indépendance entre matchs. La corrélation entre nombres de bonnes sélections tient compte de l’issue commune pour les matchs partagés, et suppose l’indépendance des autres matchs. La simulation finale utilise une graine distincte de celle du départage et affiche les seuils 80 %, 90 % et 100 % par ticket. Les seuils sont arrondis au nombre de sélections supérieur. La simulation reste conditionnelle au modèle et ne donne aucune garantie de résultat.

Le diagnostic conserve le rang du résultat réel, l’écart principal–alternatif et les couvertures disponibles dans chaque profil d’erreur. Les tableaux de contexte couvrent le championnat, la catégorie, l’heure, le profil, le nul, l’écart de cote et le type de marché. Les intervalles exploratoires utilisent des blocs de dates et demandent au moins 50 observations sur huit dates. Les comparaisons de groupes qui se recoupent restent descriptives.

## Walk-forward

Le corpus contient uniquement le rejeu d’archives ou les captures avant match admissibles du diagnostic précédent. La première date amorce l’historique, puis les fenêtres avancent d’une date. À chaque étape, les statistiques comparables utilisent strictement les dates antérieures, les deux moteurs reçoivent les mêmes rencontres simultanées et les issues réelles sont jointes après génération. Les deux moteurs conservent les probabilités du marché. Les réglages du protocole sont fixes. Le benchmark présente les médianes, extrêmes, bonnes sélections attendues, taux aux seuils et mesures Brier/log loss. Les métriques des sélections sont binaires et peuvent reposer sur des marchés différents. Les métriques du marché de référence sont multiclasses. L’intervalle avant/après demande au moins huit dates comparables et une variabilité observée.

## Fichiers et vérifications

Nouveaux modules de calcul et de test dans `adaptive.ts`, `chronology.ts`, `walkForward.ts` et `adaptive.test.ts`. Les composants `AdaptiveSettings.tsx` et `pages/WalkForwardPanel.tsx` exposent les réglages et le benchmark. Les modules existants Beam, portefeuille, optimiseur, simulation, diagnostic, backtesting, stockage et workers ont été étendus. Les méthodes et contraintes existantes restent en place.

Lancez `npm run bench:v3` pour reproduire les mesures sur 60 matchs synthétiques, trois tickets, 1 000 tirages finaux et une médiane de trois exécutions après chauffe. Le script produit ensuite le comparatif chronologique sur les archives.

### Résultats mesurés

| Matchs par ticket | Temps médian | Évaluations | Pic des états Beam |
|---:|---:|---:|---:|
| 10 | 204 ms | 108 063 | 229 |
| 20 | 262 ms | 122 771 | 257 |
| 30 | 316 ms | 128 844 | 273 |
| 40 | 345 ms | 128 422 | 264 |
| 50 | 421 ms | 128 038 | 264 |

| Longueur | Dates communes | Tickets par mode | Moyenne V2 | Moyenne V3 Équilibre | Seuils V2 / V3 |
|---:|---:|---:|---:|---:|---|
| 10 | 3 | 9 | 6,44 | 6,00 | ≥ 8 : 2/2 · ≥ 9 : 2/0 · 10 : 0/0 |
| 20 | 3 | 9 | 11,89 | 11,22 | ≥ 16 : 2/0 · ≥ 18 : 0/0 · 20 : 0/0 |
| 30 | 2 | 6 | 16,67 | 16,00 | ≥ 24, ≥ 27 et 30 : 0/0 |
| 40 | 0 | — | — | — | Cohortes insuffisantes |
| 50 | 0 | — | — | — | Cohortes insuffisantes |

Les seuils donnent les nombres de tickets atteignant chaque niveau, dans l’ordre V2 puis V3. Le mode Équilibre n’améliore pas la moyenne sur cet échantillon. Le nombre de dates ne permet ni d’estimer l’intervalle apparié ni de généraliser à d’autres périodes. Aucun profil historique n’a franchi le seuil d’apprentissage dans ces fenêtres.

La compilation et les 69 tests passent. Les vérifications automatisées couvrent la matrice, la covariance sur un match commun, le score, les pivots, les seuils Monte-Carlo, les tickets de 10 à 50 matchs, le budget et le walk-forward. Le parcours Chrome couvre le mode Couverture à 50 matchs, la matrice, les seuils et les écrans historiques.

### Inventaire

- Nouveaux fichiers de calcul et de test : adaptive.ts, chronology.ts, walkForward.ts, adaptive.test.ts.
- Nouveaux écrans et outils : AdaptiveSettings.tsx, pages/WalkForwardPanel.tsx, scripts/bench-v3.mjs.
- Fichiers du moteur modifiés : beam.ts, optimizer.ts, portfolio.ts, simulation.ts, longBenchmark.ts, predictionAudit.ts, schemas.ts, types.ts, store.ts, worker.ts et lab.worker.ts.
- Interface et configuration modifiées : main.tsx, pages/Analysis.tsx, pages/Generator.tsx, pages/Results.tsx, pages/Lab.tsx, pages/Backtest.tsx, pages/PredictionDiagnosis.tsx, package.json et README.md.