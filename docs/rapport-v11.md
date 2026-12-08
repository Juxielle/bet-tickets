# V11 · Optimisation adaptative selon la taille

**La référence reste le réglage par défaut.** Global V11 gagne un peu en moyenne à 5, 6, 10 et 15 matchs dans ce rejeu. À 20 matchs, il conserve les mêmes fréquences observées aux seuils 80 %, 90 % et 100 %. Aucun 20/20 n’a été observé. Le pivot adaptatif obtient trois tickets parfaits à huit matchs, mais perd les quatre tickets parfaits du pivot classique à cinq matchs. L’échantillon est trop court pour choisir un remplacement général.

## Diagnostic et construction

L’audit préalable décrit le classement, la sélection, la diversité et l’élagage des 20 méthodes et des variantes V7/V8. Même en gardant la même qualité par sélection, la probabilité d’un ticket parfait décroît avec la longueur. À 20 matchs, le portefeuille utilise une part importante du pool et les erreurs sont plus souvent partagées. [Audit technique](audit-v11.md)

Le pivot classique bonifie fortement le favori de ses ancres sélectionnées par probabilité et alterne les autres scénarios. Dans le rejeu à quatre matchs, il obtient 4/4, 4/4, 3/4 et 2/4 le 28 septembre, puis 3/4, 3/4, 1/4 et 4/4 le 5 octobre. Il gagne sur les deux journées et cumule trois tickets parfaits sur huit. Cela ne reproduit pas l’observation de trois gagnants sur quatre rapportée par l’utilisateur. Le rejeu ne dispose pas du portefeuille et de la configuration qui ont produit cette observation.

V11 classe les matchs à partir des trois issues exactes, de l’écart entre les deux premières, de l’incertitude de Shannon, de la qualité disponible et du désaccord avec les doubles chances cotées. Un pilier est un match stable doté d’un favori admissible. Le raffinement préserve ses sélections déjà présentes et les verrous. L’exposition et le chevauchement restent soumis aux contraintes de l’utilisateur.

- **Matchs pivots adaptatif** utilise l’ancrage des pivots à la génération et raffine ensuite les marchés du portefeuille.
- **Optimiseur global** reprend la méthode choisie et peut remplacer une rencontre fragile par une rencontre mieux classée dès cinq matchs. Les recherches locales sont bornées par longueur et nombre de tickets. Le score tient compte des sélections fragiles, de la fiabilité, du risque quadratique, des piliers et des erreurs partagées. Pour limiter le coût, la recherche utilise un indicateur de seuil par ticket lorsque le calcul joint serait trop coûteux. Le portefeuille final est comparé à son point de départ avec des tirages communs et le calcul exact du seuil parfait jusqu’à huit tickets.
- Les doubles chances sont évaluées selon la masse d’issues réellement couvertes, avec leurs cotes et les contraintes du générateur. Aucun quota supplémentaire n’est introduit. Le tableau distingue le taux de réussite des marchés exacts et celui des sélections à deux issues.

Les trois profils de recherche sont Parfait, Équilibre et Robustesse. Parmi ces profils prédéfinis, le moteur choisit sur les journées antérieures admissibles de même longueur, avec priorité aux seuils 100 %, 90 %, 80 %, puis au meilleur score moyen. Il faut deux observations par profil. En dessous, il utilise Parfait jusqu’à quatre matchs, Équilibre jusqu’à dix et Robustesse ensuite. Ce sont des hypothèses de recherche. Les probabilités d’entrée restent celles du modèle Marché ou du modèle V10.1 sélectionné. Le rejeu présenté ici utilise Marché. La calibration historique de la qualité est disponible si elle est activée et suffisamment documentée. Les archives de ce rejeu ne suffisent pas à la valider.

## Protocole et résultats par taille

Les quatre bras utilisent les mêmes cotes et le même pool simultané de chaque journée, soit 30, 32, 29 et 31 matchs. Ils génèrent chacun quatre tickets de la longueur demandée. Le modèle actuel représente V7 Multi-Market. La version Matchs pivots conserve le parcours classique, avec les doubles chances disponibles dans les deux cas. Les résultats des journées du 14 et 21 septembre 2024 servent à initialiser le choix des profils. Le test commence le 28 septembre. Lors du walk-forward, une journée ne peut servir à une journée suivante qu’après disponibilité de ses résultats. Le test couvre deux journées par taille, sauf à 30 matchs où une seule est admissible. Les données ont permis 35 exécutions sur quatre journées, dont 17 en test.

Le tableau indique, pour chaque seuil, **le nombre de tickets**, puis **la fréquence des portefeuilles qui atteignent le seuil**, puis **la probabilité modélisée de l’atteindre**. L’arrondi supérieur peut faire coïncider les seuils, par exemple à quatre matchs où 80 % et 90 % exigent aussi 4/4. Les portefeuilles parfaits sont évalués sous indépendance des matchs, avec une issue commune à tous les tickets. Les autres probabilités viennent de 2 048 tirages. Les enjeux et les rendements réels ne sont pas mesurés.

| Matchs | Stratégie | Hits moyens / max | Réussite | À un hit du parfait | 100 % | 90 % | 80 % |
|---:|---|---:|---:|---:|---:|---:|---:|
| 3 | Modèle actuel | 2,50 / 3 | 83,3 % | 2 | 5 · 100 % · 87,08 % | 5 · 100 % · 87,08 % | 5 · 100 % · 87,08 % |
| 3 | Matchs pivots | 2,38 / 3 | 79,2 % | 3 | 4 · 100 % · 76,56 % | 4 · 100 % · 76,56 % | 4 · 100 % · 76,56 % |
| 3 | Matchs pivots V11 | 2,75 / 3 | 91,7 % | 2 | 6 · 100 % · 88,96 % | 6 · 100 % · 88,96 % | 6 · 100 % · 88,96 % |
| 3 | Global V11 | 2,63 / 3 | 87,5 % | 3 | 5 · 100 % · 88,85 % | 5 · 100 % · 88,85 % | 5 · 100 % · 88,85 % |
| 4 | Modèle actuel | 3,38 / 4 | 84,4 % | 3 | 4 · 100 % · 77,56 % | 4 · 100 % · 77,56 % | 4 · 100 % · 77,56 % |
| 4 | Matchs pivots | 3,00 / 4 | 75,0 % | 3 | 3 · 100 % · 66,49 % | 3 · 100 % · 66,49 % | 3 · 100 % · 66,49 % |
| 4 | Matchs pivots V11 | 3,38 / 4 | 84,4 % | 3 | 4 · 100 % · 78,95 % | 4 · 100 % · 78,95 % | 4 · 100 % · 78,95 % |
| 4 | Global V11 | 3,63 / 4 | 90,6 % | 3 | 5 · 100 % · 79,19 % | 5 · 100 % · 79,19 % | 5 · 100 % · 79,19 % |
| 5 | Modèle actuel | 4,25 / 5 | 85,0 % | 2 | 4 · 100 % · 66,46 % | 4 · 100 % · 66,46 % | 6 · 100 % · 98,24 % |
| 5 | Matchs pivots | 4,13 / 5 | 82,5 % | 2 | 4 · 100 % · 52,43 % | 4 · 100 % · 52,43 % | 6 · 100 % · 91,26 % |
| 5 | Matchs pivots V11 | 4,00 / 4 | 80,0 % | 8 | 0 · 0 % · 66,31 % | 0 · 0 % · 66,31 % | 8 · 100 % · 98,22 % |
| 5 | Global V11 | 4,50 / 5 | 90,0 % | 4 | 4 · 100 % · 69,55 % | 4 · 100 % · 69,55 % | 8 · 100 % · 97,02 % |
| 6 | Modèle actuel | 5,13 / 6 | 85,4 % | 3 | 3 · 100 % · 53,29 % | 3 · 100 % · 53,29 % | 6 · 100 % · 95,61 % |
| 6 | Matchs pivots | 5,00 / 6 | 83,3 % | 4 | 2 · 100 % · 42,52 % | 2 · 100 % · 42,52 % | 6 · 100 % · 86,25 % |
| 6 | Matchs pivots V11 | 4,88 / 6 | 81,3 % | 3 | 2 · 50 % · 54,19 % | 2 · 50 % · 54,19 % | 5 · 100 % · 95,14 % |
| 6 | Global V11 | 5,25 / 6 | 87,5 % | 2 | 4 · 100 % · 57,38 % | 4 · 100 % · 57,38 % | 6 · 100 % · 92,48 % |
| 8 | Modèle actuel | 6,50 / 8 | 81,3 % | 3 | 1 · 50 % · 33,94 % | 1 · 50 % · 33,94 % | 4 · 100 % · 82,03 % |
| 8 | Matchs pivots | 5,75 / 7 | 71,9 % | 2 | 0 · 0 % · 22,95 % | 0 · 0 % · 22,95 % | 2 · 50 % · 67,60 % |
| 8 | Matchs pivots V11 | 6,50 / 8 | 81,3 % | 1 | 3 · 100 % · 33,37 % | 3 · 100 % · 33,37 % | 4 · 100 % · 82,54 % |
| 8 | Global V11 | 6,38 / 8 | 79,7 % | 3 | 1 · 50 % · 41,11 % | 1 · 50 % · 41,11 % | 4 · 100 % · 85,23 % |
| 10 | Modèle actuel | 8,13 / 10 | 81,3 % | 1 | 1 · 50 % · 24,54 % | 2 · 100 % · 70,83 % | 7 · 100 % · 95,04 % |
| 10 | Matchs pivots | 7,13 / 9 | 71,3 % | 3 | 0 · 0 % · 12,97 % | 3 · 100 % · 47,90 % | 4 · 100 % · 82,93 % |
| 10 | Matchs pivots V11 | 8,25 / 9 | 82,5 % | 4 | 0 · 0 % · 25,12 % | 4 · 100 % · 71,07 % | 6 · 100 % · 95,39 % |
| 10 | Global V11 | 8,38 / 10 | 83,8 % | 3 | 1 · 50 % · 30,62 % | 4 · 100 % · 74,29 % | 6 · 100 % · 95,17 % |
| 15 | Modèle actuel | 12,38 / 15 | 82,5 % | 2 | 1 · 50 % · 7,14 % | 3 · 100 % · 34,67 % | 5 · 100 % · 92,97 % |
| 15 | Matchs pivots | 11,75 / 13 | 78,3 % | 0 | 0 · 0 % · 6,42 % | 0 · 0 % · 31,88 % | 5 · 100 % · 91,14 % |
| 15 | Matchs pivots V11 | 12,38 / 14 | 82,5 % | 1 | 0 · 0 % · 7,28 % | 1 · 50 % · 33,79 % | 7 · 100 % · 92,63 % |
| 15 | Global V11 | 12,50 / 15 | 83,3 % | 2 | 1 · 50 % · 8,30 % | 3 · 100 % · 36,21 % | 6 · 100 % · 91,63 % |
| 20 | Modèle actuel | 15,63 / 19 | 78,1 % | 1 | 0 · 0 % · 1,21 % | 3 · 100 % · 30,05 % | 5 · 100 % · 86,01 % |
| 20 | Matchs pivots | 15,63 / 18 | 78,1 % | 0 | 0 · 0 % · 1,29 % | 2 · 100 % · 29,47 % | 3 · 100 % · 83,25 % |
| 20 | Matchs pivots V11 | 15,88 / 19 | 79,4 % | 1 | 0 · 0 % · 1,41 % | 2 · 50 % · 31,76 % | 4 · 100 % · 84,86 % |
| 20 | Global V11 | 15,75 / 19 | 78,8 % | 1 | 0 · 0 % · 1,49 % | 3 · 100 % · 32,84 % | 5 · 100 % · 85,77 % |
| 30 | Modèle actuel | 22,00 / 26 | 73,3 % | 0 | 0 · 0 % · 0,03 % | 0 · 0 % · 8,64 % | 1 · 100 % · 71,00 % |
| 30 | Matchs pivots | 21,25 / 24 | 70,8 % | 0 | 0 · 0 % · 0,03 % | 0 · 0 % · 8,15 % | 1 · 100 % · 63,18 % |
| 30 | Matchs pivots V11 | 23,25 / 28 | 77,5 % | 0 | 0 · 0 % · 0,05 % | 1 · 100 % · 10,11 % | 2 · 100 % · 72,02 % |
| 30 | Global V11 | 22,25 / 25 | 74,2 % | 0 | 0 · 0 % · 0,06 % | 0 · 0 % · 12,16 % | 1 · 100 % · 75,63 % |

## Erreurs et limites

À vingt matchs, les quatre variantes ont davantage d’erreurs brutes dans la classe « Assez stable ». Cette classe est aussi très présente dans les tickets et le comptage brut ne suffit pas à démontrer qu’elle est plus risquée. Pour V7, les 35 erreurs se répartissent en 1 stable, 23 assez stables, 5 incertaines et 6 pièges. Pour Global V11, les 34 erreurs comprennent 1 stable, 26 assez stables, 4 incertaines et 3 pièges. La concentration modélisée des erreurs de Global V11 augmente sur les deux dates face à V7 malgré la hausse de P(parfait). Le panneau présente les probabilités individuelles, les rangs des issues réelles et les doubles chances qui auraient couvert chaque erreur, ainsi que la matrice et la contribution marginale de chaque ticket.

Le gain modélisé du Global V11 à 20 matchs ne se traduit pas en ticket parfait dans les données observées. À 30 matchs, le pivot adaptatif atteint 28/30 contre 26/30 pour V7 et 24/30 pour le pivot classique, sur une seule journée. Les variantes restent expérimentales. Les 17 exécutions ne représentent que deux dates de test indépendantes, et les mêmes matchs se retrouvent à plusieurs tailles. Le benchmark ne permet ni une déclaration de supériorité statistique ni une conclusion de rentabilité.

## Utilisation et reproduction

Dans **Générateur → V11 · Optimisation adaptative**, choisissez un mode expérimental et une taille fixe. Les résultats affichent les piliers, la matrice, la qualité du portefeuille et la contribution marginale. Dans **Backtesting → V11 · Optimisation adaptative**, lancez la comparaison et choisissez une fenêtre pour examiner les tickets perdants.

Reproduire avec **node scripts/bench-v11.mjs rapport-v11.json**. Les modules [sizeAdaptive.ts](../src/sizeAdaptive.ts), [sizeAdaptiveBenchmark.ts](../src/sizeAdaptiveBenchmark.ts) et [V11BenchmarkPanel.tsx](../src/pages/V11BenchmarkPanel.tsx) portent le moteur, le rejeu et le panneau. Les tests couvrent l’arrondi des seuils, la sélection chronologique du profil, la génération de quatre tickets de taille fixe et la préservation des cotes et des contraintes.
