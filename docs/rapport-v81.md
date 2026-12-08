# V8.1 · Validation de la fréquence des 20/20

**V7 reste le moteur de production.** V8.1 a obtenu un 20/20 avec 50 tickets le 28 septembre. À 20 tickets, V7 en a obtenu un sur la même journée et V8.1 aucun. Avec six tickets, aucune version n’a produit de ticket parfait et V8.1 obtient moins de 19+ et de 18+ que V7. Les deux dates indépendantes de test ne permettent pas de valider une amélioration.

## Données et équité du test

Le benchmark parcourt les 160 matchs des archives intégrées. Les plus grands groupes de matchs simultanés des quatre journées contiennent 30, 32, 29 et 31 matchs. Le test à six tickets fait glisser une fenêtre de 20 matchs d’un match à la fois dans chaque groupe. Il couvre 46 fenêtres, dont 22 de test. Les autres tailles et le test de robustesse utilisent la première fenêtre de chaque journée. Le total est de 66 exécutions, dont 32 de test, sans échec. Les fenêtres se recoupent et ne représentent que quatre journées, dont deux réservées au test. Les archives intégrées ne permettent donc pas une validation massive en journées indépendantes.

Les 14 et 21 septembre 2024 forment la période de validation, les 28 septembre et 5 octobre la période de test. Les critères sont fixes. Chaque stratégie reçoit les mêmes cotes, les mêmes vingt matchs, la même génération Beam Search initiale et le même plafond de 120 évaluations valides de substitutions. La comparaison V7 utilise le score Multi-Market de V7. V8 utilise l’objectif parfait du portefeuille avec l’ordre de parcours de référence. V8.1 examine d’abord les matchs à forte criticité pré-match. Cette mise à budget égal compare les objectifs de raffinement sur un même point de départ. Elle ne reproduit pas le budget complet du benchmark V8 précédent. Le coût CPU d’une évaluation dépend de son objectif. Les trois raffinements ont chacun utilisé 2 640 évaluations sur les 22 fenêtres de test à six tickets.

Les probabilités restent celles du 1X2 avant match. Le modèle partage une issue entre tous les tickets et suppose les matchs indépendants. La probabilité de 20/20 est calculée exactement sous ce modèle, y compris à 50 tickets. Les seuils suivants sont estimés sur 8 000 tirages communs par fenêtre. L’intervalle empirique à 95 % utilise une borne de Hoeffding pondérée par journée, avec regroupement intégral des fenêtres de la même date. L’intervalle apparié applique le même calcul aux différences entre stratégies. Ces intervalles supposent l’indépendance entre les journées. Les observations ne servent qu’à évaluer les tickets et diagnostiquer leurs erreurs.

## Résultats empiriques V7 → V8.1

| Tickets par portefeuille | Fenêtres de test | ≥20 | ≥19 | ≥18 | Meilleur score moyen |
|---:|---:|---:|---:|---:|---:|
| 3 | 2 | 0 % → 0 % | 0 % → 50 % | 50 % → 50 % | 17,00 → 18,00 |
| 6 | 22 | 0 % → 0 % | 13,64 % → 4,55 % | 45,45 % → 18,18 % | 17,45 → 17,18 |
| 10 | 2 | 0 % → 0 % | 50 % → 50 % | 100 % → 100 % | 18,50 → 18,50 |
| 20 | 2 | 50 % → 0 % | 50 % → 50 % | 100 % → 100 % | 19,00 → 18,50 |
| 50 | 2 | 0 % → 50 % | 50 % → 50 % | 100 % → 100 % | 18,50 → 19,00 |

Les tailles 3, 10, 20 et 50 font l’objet d’un test de sensibilité sur les deux fenêtres d’ancrage. Leurs taux observés utilisent chacune un dénominateur de deux. La ligne à six tickets utilise toutes les fenêtres chevauchantes. Elle ne peut pas servir à isoler l’effet de la taille sans restreindre la comparaison aux mêmes fenêtres.

### Six tickets sur toutes les fenêtres de test

| Stratégie | P20 modèle / réel | P19+ modèle / réel | P18+ modèle / réel | P17+ réel | P16+ réel | Similarité / taille effective |
|---|---:|---:|---:|---:|---:|---:|
| Initial commun | 1,032 % / 0 % | 7,219 % / 0 % | 23,998 % / 27,27 % | 86,36 % | 100 % | 54,15 % / 4,17 |
| V7 | 1,112 % / 0 % | 7,955 % / 13,64 % | 26,226 % / 45,45 % | 86,36 % | 100 % | 48,42 % / 5,30 |
| V8 | 1,264 % / 0 % | 8,626 % / 4,55 % | 27,322 % / 31,82 % | 86,36 % | 100 % | 52,61 % / 5,34 |
| V8.1 | 1,275 % / 0 % | 8,691 % / 4,55 % | 27,405 % / 18,18 % | 95,45 % | 100 % | 52,83 % / 5,41 |

La similarité est la proportion moyenne de sélections identiques par paire. La taille effective est le nombre de tickets indépendants de probabilité individuelle moyenne qui donnerait la même probabilité d’au moins un succès, plafonné au nombre de tickets. Il s’agit d’un indicateur modèle. Il ne mesure pas le nombre d’observations statistiques.

À six tickets, les IC empiriques à 95 % de V7, V8 et V8.1 couvrent **0 à 96,43 %** pour P20 et **0 à 100 %** pour P19+ et P18+. Les IC appariés pour V8.1 moins V7 couvrent **−100 à +100 points** sur ces trois seuils. L’absence de 20/20 est compatible avec une probabilité aussi faible sur deux dates. Le diagnostic de calibration et les scores de Brier figurent dans l’interface. Le faible nombre de dates interdit une conclusion de sous-calibration ou de sur-calibration fiable.

### Robustesse

La perturbation commune aux stratégies modifie la largeur du Beam (24 → 18), le seuil d’écart stable (13 → 15), le poids de couverture (1 → 1,10), le réglage de diversité du Beam (2 → 3) et le nombre de simulations (8 000 → 12 000). Sur les mêmes fenêtres d’ancrage à six tickets, V7 et V8.1 obtiennent chacun 0/2 à 20, 1/2 à 19+ et 1/2 à 18+ avec les réglages standards. Sous perturbation, les deux passent à 0/2, 0/2 et 2/2. La supériorité empirique de V8.1 n’est pas établie.

## Valeur marginale et Leyton Orient–Wrexham

Le rejeu du portefeuille V8 historique donne T1 = 12, T2 = 12, T3 = 12. P(1) = 35,14 %, P(X) = 29,86 %, P(2) = 35,00 %. Les couvertures sont P(1X) = 65,00 %, P(X2) = 64,86 % et P(12) = 70,14 %. Une substitution suffit pour couvrir le nul sur un ticket. Les neuf substitutions possibles sont faisables et réduisent P20 sous le modèle.

| Ticket et remplacement | Δ P20, points | Δ P19+, points |
|---|---:|---:|
| T3 → 1X | −0,01068 | −0,00625 |
| T3 → X2 | −0,01113 | −0,02500 |
| T1 → 1X | −0,01232 | +0,17500 |
| T1 → X2 | −0,01295 | −0,03125 |
| T2 → 1X | −0,01313 | +0,05625 |
| T2 → X2 | −0,01370 | −0,03750 |
| T3 → X | −0,13243 | −0,68750 |
| T2 → X | −0,16695 | −0,76250 |
| T1 → X | −0,18079 | −0,75000 |

Les Δ P19+ sont estimés sur 16 000 tirages communs. Les écarts les plus faibles restent sensibles à la simulation. Le correctif n’impose pas de couverture en fonction d’un seuil de probabilité du nul. La valeur marginale affichée correspond au meilleur Δ P20 trouvé parmi les substitutions admissibles examinées dans le budget de la fenêtre. Les issues sans substitution examinée restent sans estimation.

Sur les 22 fenêtres à six tickets, Charlton–Birmingham revient dans les erreurs des meilleurs tickets V8.1 sur 11 fenêtres, Bolton–Shrewsbury sur sept et Oxford–Burnley sur six. Le score pondère la part des meilleurs tickets à égalité qui manquent le match par l’inverse du nombre d’erreurs qui séparent leur meilleur score de 20. La fréquence décrit des fenêtres et recoupe souvent les mêmes issues.

## Doubles chances et tickets parfaits

Sur les fenêtres à six tickets, le contrefactuel remplace chaque double par le favori exact 1X2, avec les autres sélections figées. V8.1 obtient grâce aux doubles **0 ticket à 20, 1 ticket à 19+ et 5 tickets à 18+**. Les doubles évitent 815 erreurs et en ajoutent 12 face à ce contrefactuel. V7 obtient respectivement 0, 3 et 10 tickets supplémentaires, 815 erreurs évitées et 36 ajoutées. Les volumes répètent les matchs présents dans plusieurs fenêtres et ne mesurent pas un effet isolé du prix ou du rendement.

Le panneau V8 existant continue d’analyser les tickets historiques à 20/20 enregistrés dans le navigateur. Les deux réussites du nouveau test, V7 avec 20 tickets et V8.1 avec 50, partagent la même journée. Elles ne suffisent pas à dégager un profil reproductible.

Reproduction avec **node scripts/bench-v81.mjs rapport-v81.json**. Le rapport détaillé est accessible dans **Backtesting → V8.1 · Validation des 20/20**.
