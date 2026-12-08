# V9 · Autopsie des 18/20

**Le rejeu conserve V7 en production.** V7 produit un 20/20 dans une des deux fenêtres à 20 tickets. V8 et les deux variantes V9 n’en produisent aucun. V8 atteint toutefois 19/20 sur cette même journée. Les six fenêtres à six tickets dont V8 culmine à 18/20 sont toutes des découpes chevauchantes du 28 septembre. Le phénomène est réel dans ce lot, avec une seule journée source pour ces six fenêtres.

## Avant et après sur les mêmes matchs

Le benchmark utilise les archives intégrées, avec 50 exécutions sur quatre journées. Les deux premières journées servent de validation et les deux dernières de test. À six tickets, 22 fenêtres de test de 20 matchs sont construites par décalage d’un match. À 20 tickets, les deux fenêtres de test sont les premiers groupes de 20 matchs des mêmes journées. Les fenêtres chevauchantes ne sont pas des journées indépendantes. Les deux résultats du test à 20 tickets ne permettent pas de distinguer une différence systématique de la variabilité normale des scores.

V7 et V8 correspondent aux bras à budget comparable du benchmark V8.1. Ils partent du même Beam Multi-Market, avec les mêmes matchs, cotes et contraintes. V7 privilégie le score de portefeuille existant et V8 la probabilité modélisée de couvrir entièrement au moins un ticket. Les variantes V9 partent du même Beam. La baseline prend les marchés admissibles de plus forte probabilité, respecte le minimum de favoris, puis crée des alternatives à un changement.

V9 Conservative fige les choix très probables et les matchs stables, limite à deux changements par ticket, refuse une perte de plus de deux points de probabilité individuelle pour la sélection et exige un gain relatif d’au moins 1 % de P20. V9 Diversification contrôlée fige les matchs stables, protège la masse couverte sur les matchs incertains ou pièges et limite à 2,5 points la perte de masse sur les autres. Elle départage les gains équivalents sur P20 par les seuils 19+, 18+, 17+ et le maximum attendu. Les seuils ont été définis comme hypothèses de comparaison. Les résultats réels interviennent après génération.

| Portefeuille | Version | P20 réel | P19+ réel | P18+ réel | P17+ réel | Max | Max. moyen | Distance moyenne |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 6 | Baseline | 0 % | 0 % | 9,09 % | 77,27 % | 18 | 16,77 | 3,89 |
| 6 | V7 | 0 % | 13,64 % | 45,45 % | 86,36 % | 19 | 17,45 | 4,46 |
| 6 | V8 | 0 % | 4,55 % | 31,82 % | 86,36 % | 19 | 17,23 | 4,24 |
| 6 | V9 Conservative | 0 % | 0 % | 22,73 % | 59,09 % | 18 | 16,73 | 4,55 |
| 6 | V9 Diversification contrôlée | 0 % | 0 % | 27,27 % | 81,82 % | 18 | 17,09 | 4,34 |
| 20 | Baseline | 0 % | 0 % | 100 % | 100 % | 18 | 18,00 | 3,15 |
| 20 | V7 | 50 % | 50 % | 100 % | 100 % | 20 | 19,00 | 3,88 |
| 20 | V8 | 0 % | 50 % | 100 % | 100 % | 19 | 18,50 | 4,05 |
| 20 | V9 Conservative | 0 % | 50 % | 100 % | 100 % | 19 | 18,50 | 4,10 |
| 20 | V9 Diversification contrôlée | 0 % | 0 % | 100 % | 100 % | 18 | 18,00 | 4,00 |

Les fréquences s’appliquent aux portefeuilles. À 20 tickets, 50 % correspond à **une fenêtre sur deux**. À six tickets, V8 augmente la moyenne par ticket de 15,54 à 15,76 et garde la médiane à 16. Le meilleur ticket moyen par fenêtre recule de 17,45 à 17,23. La distance médiane est de quatre erreurs pour les cinq méthodes à six tickets. Pour V8, la distribution de distance de zéro à huit erreurs est **0, 1, 11, 36, 30, 25, 21, 6, 2**, sur 132 tickets.

Dans le modèle pré-match, V8 augmente P20 de 1,11 % à 1,26 % à six tickets et de 3,29 % à 3,54 % à 20 tickets. Le maximum attendu à six tickets passe de 16,626 à 16,636. Les valeurs correspondantes pour Conservative et Diversification contrôlée sont 16,623 et 16,622. Les probabilités sont calculées sous indépendance des matchs, avec une même issue partagée par tous les tickets. P20 est calculée exactement sous cette hypothèse. Les seuils voisins utilisent 8 000 tirages communs par fenêtre.

## Le 20/20 de V7 retrouvé

Le 28 septembre, avec 20 tickets, le ticket 3 fait **20/20 sous V7 et 19/20 sous V8**. Les deux tickets conservent 19 doubles chances. Sur Brentford–West Ham, V8 passe de **1X à 12**, ce qui exclut le nul, évalué à **26,91 %**, troisième issue exacte. Sept autres tickets V8 couvrent ce nul, mais aucun n’assemble les vingt issues correctes sur cette fenêtre. V8 passe aussi de 1X à X2 sur Oxford–Burnley et couvre toujours le nul. Le produit des probabilités de sélection du ticket passe de **0,189 % à 0,250 %**. Le risque s’est déplacé vers un scénario différent et le résultat historique a favorisé le ticket V7.

À 20 tickets, la similarité moyenne passe de 57,28 % à 58,17 % et la taille effective modélisée de 12,08 à 12,68. À six tickets, la similarité moyenne passe de 48,42 % à 52,61 %, le maximum de 95 % à 85 % et la taille effective de 5,30 à 5,34. La taille effective exprime le nombre équivalent de tickets indépendants sous le modèle et ne mesure pas la taille de l’échantillon historique.

## Autopsie V8 à six tickets

V8 produit **11 tickets à 18/20, un à 19/20 et aucun à 20/20** sur les 22 fenêtres de test. Tous les 18/20 peuvent passer à 19/20 par une substitution et à 20/20 par deux substitutions admissibles. Le 19/20 peut aussi être corrigé en une substitution. Aucun des 11 tickets à 18/20 n’a d’erreur sur une issue sous le seuil de plausibilité pré-match de 15 %. À 20 tickets, V8 produit quatre 18/20 et deux 19/20, tous rétrospectivement corrigeables.

Le sous-ensemble des fenêtres où V8 plafonne exactement à 18 comprend **neuf tickets leaders et dix-huit erreurs**. Toutes les issues manquées étaient couvertes par un autre ticket, et un marché couvrant admissible était toujours présent dans les deux premiers marchés au score. L’oracle couvrant vaut **8/18 en Top 1**, puis **18/18 de Top 2 à Top 6**. Deux erreurs portent sur une issue 1X2 du Top 2. Dix marchés couvrants sont moins bien classés que le marché retenu. Ces observations distinguent un enjeu d’assemblage du portefeuille d’une surprise à faible probabilité.

| Fenêtre du 28 septembre · décalage / ticket | Deux substitutions rétrospectives | Δ P20 portefeuille, points |
|---|---|---:|
| 0 / T1 | Shrewsbury 12 → X2, Leyton Orient 12 → 1X | −0,01778 |
| 0 / T3 | Brentford 12 → 1X, Oxford 12 → X2 | −0,01453 |
| 2 / T1 | Wigan 12 → 1X, Leyton Orient 12 → 1X | −0,01938 |
| 2 / T3 | Bromley 12 → X2, Oxford 12 → X2 | −0,03536 |
| 2 / T5 | Oxford 12 → X2, Leyton Orient 12 → 1X | +0,00195 |
| 3 / T5 | Oxford 12 → X2, Leyton Orient 12 → 1X | +0,00176 |
| 4 / T5 | Oxford 12 → X2, Leyton Orient 12 → 1X | +0,00176 |
| 5 / T5 | Oxford 12 → X2, Leyton Orient 12 → 1X | +0,00163 |
| 6 / T3 | Bromley 12 → X2, Carlisle 1X → 12 | −0,00293 |

Les quatre petites hausses répètent la même paire d’issues sur des fenêtres chevauchantes. Cinq corrections rétrospectives réduisent P20 dans le modèle. Le panneau donne les probabilités des issues et des sélections, les rangs, le nombre de tickets couvrants, la probabilité du ticket corrigé et le coût en variation de log-cote combinée. Les remplacements respectent les contraintes du portefeuille et ses verrous.

Face au contrefactuel qui remplace les doubles chances par les favoris 1X2 à sélections restantes constantes, les doubles procurent à V7 **0 / 3 / 10** tickets supplémentaires aux seuils 20 / 19+ / 18+ à six tickets. V8 obtient **0 / 1 / 12**. Le gain à 18+ ne se traduit pas par davantage de tickets parfaits. Aucun quota de doubles chances n’a été ajouté.

## Réponses et décision

1. **Pourquoi 18/20 ?** Dans ce lot, V8 a souvent réparti les bonnes couvertures entre plusieurs tickets. Les sélections manquées étaient plausibles et disponibles avant match. Le meilleur score atteint aussi 19/20 sur une autre fenêtre.
2. **Le 20/20 de V7 prouve-t-il un meilleur moteur ?** Le rejeu identifie exactement le swap qui change l’issue du ticket. Un succès sur deux journées ne permet pas d’attribuer la différence à une supériorité reproductible.
3. **La prédiction ou la construction ?** Pour les dix-huit erreurs des leaders à 18/20 étudiés, les données pointent vers l’assemblage des marchés sur les tickets. Chaque issue était couverte ailleurs, et les deux corrections étaient admissibles.
4. **Que conserver ?** Conserver V7 Multi-Market en production, ses contraintes de portefeuille et l’évaluation des six marchés. Conserver aussi le diagnostic exact de P20 et des corrections rétrospectives pour comparer les stratégies sans fuite.
5. **Que réduire dans V8 ?** Garder les raffinements guidés par P20 modélisée dans le benchmark. Les contraintes Conservative et Diversification contrôlée n’ont pas amélioré les fréquences observées. Les résultats ne permettent pas de choisir un nouveau seuil de swap ou une nouvelle règle de répartition pour la production.

Reproduire avec **node scripts/bench-v9.mjs rapport-v9.json**. L’option **--diagnostic** limite le rejeu à V7 et V8. Le panneau **Backtesting → V9 · Autopsie des 18/20** examine aussi les tickets enregistrés et leurs résultats.
