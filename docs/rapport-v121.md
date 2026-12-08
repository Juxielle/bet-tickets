# V12.1 · Portfolio Last-Mile Optimizer

**V12.1 reste expérimentale.** À vingt matchs, les changements retenus augmentent la probabilité modélisée d’un portefeuille parfait par rapport à leur point de départ. Ils ne produisent aucun 20/20 dans l’échantillon. Le mode complet perd même le seul 19/20 de Progressive 4.

## Diagnostic avant implémentation

Le rejeu de Swindon–Harrogate a précédé les modifications. Le nul était estimé à 24,03 %, deuxième issue exacte. T1 et T2 avaient 12. T3 et T4 avaient 1X. Sur T1, la substitution 12 → 1X ne change pas la masse couverte au niveau du match, déjà complète avec les autres tickets. Elle change les combinaisons globales admissibles et fait passer P20 de 1,90153 % à 1,92550 %. Le T1 rétrospectif obtient 20/20 au lieu de 19/20. Les échanges avec T3 ou T4 étaient aussi faisables, au prix d’un hit sur le ticket qui cède 1X. Ce résultat situe le problème dans l’allocation et le choix de marché. Il n’isole pas un effet causal de l’étape 12. [Audit Swindon–Harrogate et scénarios testés](audit-v121.md)

Pour les 18/20 du rejeu V12, les erreurs apparaissaient à la base et aux étapes 15, 16 et 17. Le point d’introduction suit donc le ticket à travers la construction. Un changement de marché qui reste incorrect conserve l’étape d’origine. Une couverture auparavant correcte qui devient incorrecte est attribuée à la réallocation en cause.

## Mécanisme

Les variantes A, B et C commencent sur une base commune de quatre matchs, ou sur la taille cible si elle est inférieure. A classe les extensions par probabilité individuelle. B reprend le coût marginal V12. C privilégie la probabilité qu’au moins un ticket reste parfait sur la structure partielle. Les parcours gardent les contraintes de prix, d’exposition, de doublons, de chevauchement et de matchs verrouillés. Aucun marché de double chance ne reçoit de quota. La couverture d’un marché double est la somme de ses deux issues.

Last Mile protège le ticket dominant en comparant ses ajouts admissibles au meilleur disponible. Le mode complet utilise également l’ordre portefeuille. La réallocation évalue les changements de marché, les échanges entre tickets et, pour le mode complet, les remplacements par une rencontre au moins aussi fiable dans le pool. Elle conserve les piliers et verrous. Un candidat dont le meilleur ticket est moins probable que celui du portefeuille initial peut être écarté avant la simulation. Les finalistes sont comparés lexicographiquement par P(parfait), P(19+), P(18+), hits attendus, couverture, concentration puis diversité. Les seuils 90 % et 80 % remplacent 19 et 18 aux autres longueurs. Les essais sont bornés à trois passages et 192 propositions admissibles au maximum. Les solutions les plus intéressantes selon la qualité individuelle, les hits attendus, la diversité et P(parfait) restent consultables.

P(parfait) est calculée exactement sous indépendance jusqu’à huit tickets dans la réallocation. La construction progressive utilise le calcul exact jusqu’à cinq tickets, avec une borne individuelle au-delà. Les autres métriques de la réallocation utilisent des scénarios communs de matchs, avec 2 048 tirages. Une même issue simulée est partagée entre tous les tickets. Le tableau des six marchés distingue la variation de masse couverte sur un match et la variation de P(parfait) pour le portefeuille. Les cotes publiées et les probabilités V10.1 éventuelles restent les entrées du moteur.

## Protocole et résultats

Le rejeu compare les huit stratégies demandées et l’ordre individuel, soit neuf bras. Il couvre 31 fenêtres date–longueur et deux dates de test indépendantes. Les 15 fenêtres de test combinent ces dates et huit longueurs, dont une seule date admissible à 30 matchs. Chaque bras reçoit les mêmes matchs simultanés et quatre tickets. Aucun résultat de la journée ne sert à l’optimisation. Les résultats du tableau sont évalués après génération. Les prévisions utilisent les cotes archivées et les paramètres prédéfinis, sans recalibration sur les dates de test.

Les seuils affichés correspondent à 100 %, 90 % et 80 % arrondis à l’entier supérieur, puis au parfait moins un hit. Les taux observés sont la proportion de journées où au moins un ticket atteint le seuil. Les colonnes 1X2 et DC comptent respectivement les sélections exactes réussies et les sélections à deux issues réussies.

| Matchs | Stratégie | Dates | Max / moyenne / médiane | P20 ou parfait modèle | Parfait réel | 90 %+ réel | 80 %+ réel | N−1+ réel | Hits attendus | 1X2 / DC réussies | Concentration réelle | Diversité |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|
| 4 | Direct | 2 | 4 / 3,38 / 3,5 | 77,563 % | 100 % | 100 % | 100 % | 100 % | 3,00 | 5/8 · 22/24 | 0,00 % | 100,00 % |
| 4 | Progressive 4 | 2 | 4 / 3,38 / 3,5 | 77,563 % | 100 % | 100 % | 100 % | 100 % | 3,00 | 5/8 · 22/24 | 0,00 % | 100,00 % |
| 4 | Progressive 5 | 2 | 4 / 3,38 / 3,5 | 77,563 % | 100 % | 100 % | 100 % | 100 % | 3,00 | 5/8 · 22/24 | 0,00 % | 100,00 % |
| 4 | Progressive 8 | 2 | 4 / 3,38 / 3,5 | 77,563 % | 100 % | 100 % | 100 % | 100 % | 3,00 | 5/8 · 22/24 | 0,00 % | 100,00 % |
| 4 | Progressive + Pivot | 2 | 4 / 3,50 / 4,0 | 79,852 % | 100 % | 100 % | 100 % | 100 % | 3,12 | 7/8 · 21/24 | 0,00 % | 93,75 % |
| 4 | Progressive + Last Mile | 2 | 4 / 3,38 / 3,0 | 78,696 % | 50 % | 50 % | 50 % | 100 % | 3,01 | 5/8 · 22/24 | 0,00 % | 100,00 % |
| 4 | Progressive + Couverture | 2 | 4 / 3,38 / 3,5 | 77,563 % | 100 % | 100 % | 100 % | 100 % | 3,00 | 5/8 · 22/24 | 0,00 % | 100,00 % |
| 4 | V12.1 complet | 2 | 4 / 3,38 / 3,5 | 81,593 % | 100 % | 100 % | 100 % | 100 % | 3,09 | 5/8 · 22/24 | 0,00 % | 95,83 % |
| 4 | Progressive · Ordre individuel | 2 | 4 / 3,38 / 3,5 | 77,563 % | 100 % | 100 % | 100 % | 100 % | 3,00 | 5/8 · 22/24 | 0,00 % | 100,00 % |
| 5 | Direct | 2 | 5 / 4,25 / 4,5 | 66,459 % | 100 % | 100 % | 100 % | 100 % | 3,76 | 6/8 · 28/32 | 0,00 % | 100,00 % |
| 5 | Progressive 4 | 2 | 5 / 4,50 / 5,0 | 72,086 % | 100 % | 100 % | 100 % | 100 % | 3,91 | 8/8 · 28/32 | 0,00 % | 91,67 % |
| 5 | Progressive 5 | 2 | 5 / 4,25 / 4,5 | 66,459 % | 100 % | 100 % | 100 % | 100 % | 3,76 | 6/8 · 28/32 | 0,00 % | 100,00 % |
| 5 | Progressive 8 | 2 | 5 / 4,25 / 4,5 | 66,459 % | 100 % | 100 % | 100 % | 100 % | 3,76 | 6/8 · 28/32 | 0,00 % | 100,00 % |
| 5 | Progressive + Pivot | 2 | 5 / 4,38 / 4,5 | 72,090 % | 100 % | 100 % | 100 % | 100 % | 3,92 | 8/8 · 27/32 | 0,00 % | 90,00 % |
| 5 | Progressive + Last Mile | 2 | 5 / 4,50 / 4,5 | 72,070 % | 100 % | 100 % | 100 % | 100 % | 3,92 | 8/8 · 28/32 | 0,00 % | 90,00 % |
| 5 | Progressive + Couverture | 2 | 5 / 4,50 / 5,0 | 72,086 % | 100 % | 100 % | 100 % | 100 % | 3,91 | 8/8 · 28/32 | 0,00 % | 91,67 % |
| 5 | V12.1 complet | 2 | 5 / 4,50 / 5,0 | 74,572 % | 100 % | 100 % | 100 % | 100 % | 3,98 | 8/8 · 28/32 | 0,00 % | 88,33 % |
| 5 | Progressive · Ordre individuel | 2 | 5 / 4,50 / 5,0 | 69,149 % | 100 % | 100 % | 100 % | 100 % | 3,95 | 8/8 · 28/32 | 0,00 % | 78,33 % |
| 6 | Direct | 2 | 6 / 5,13 / 5,0 | 53,295 % | 100 % | 100 % | 100 % | 100 % | 4,48 | 6/8 · 35/40 | 0,00 % | 100,00 % |
| 6 | Progressive 4 | 2 | 6 / 5,50 / 6,0 | 62,705 % | 100 % | 100 % | 100 % | 100 % | 4,76 | 8/8 · 36/40 | 0,00 % | 88,89 % |
| 6 | Progressive 5 | 2 | 6 / 5,38 / 5,5 | 60,225 % | 100 % | 100 % | 100 % | 100 % | 4,67 | 8/8 · 35/40 | 0,00 % | 87,50 % |
| 6 | Progressive 8 | 2 | 6 / 5,13 / 5,0 | 53,295 % | 100 % | 100 % | 100 % | 100 % | 4,48 | 6/8 · 35/40 | 0,00 % | 100,00 % |
| 6 | Progressive + Pivot | 2 | 6 / 5,38 / 5,5 | 63,160 % | 100 % | 100 % | 100 % | 100 % | 4,77 | 8/8 · 35/40 | 0,00 % | 87,50 % |
| 6 | Progressive + Last Mile | 2 | 6 / 5,50 / 6,0 | 62,601 % | 100 % | 100 % | 100 % | 100 % | 4,77 | 8/8 · 36/40 | 0,00 % | 87,50 % |
| 6 | Progressive + Couverture | 2 | 6 / 5,25 / 5,5 | 63,058 % | 100 % | 100 % | 100 % | 100 % | 4,73 | 6/8 · 36/40 | 0,00 % | 93,06 % |
| 6 | V12.1 complet | 2 | 6 / 5,25 / 5,5 | 64,985 % | 100 % | 100 % | 100 % | 100 % | 4,78 | 6/8 · 36/40 | 0,00 % | 88,89 % |
| 6 | Progressive · Ordre individuel | 2 | 6 / 5,50 / 6,0 | 60,489 % | 100 % | 100 % | 100 % | 100 % | 4,78 | 8/8 · 36/40 | 0,00 % | 81,94 % |
| 8 | Direct | 2 | 8 / 6,50 / 6,5 | 33,942 % | 50 % | 50 % | 100 % | 100 % | 5,95 | 6/8 · 46/56 | 0,00 % | 98,96 % |
| 8 | Progressive 4 | 2 | 8 / 6,75 / 7,0 | 43,389 % | 100 % | 100 % | 100 % | 100 % | 6,32 | 6/8 · 48/56 | 0,46 % | 86,46 % |
| 8 | Progressive 5 | 2 | 8 / 6,88 / 7,0 | 41,796 % | 100 % | 100 % | 100 % | 100 % | 6,25 | 6/8 · 49/56 | 1,25 % | 87,50 % |
| 8 | Progressive 8 | 2 | 8 / 6,50 / 6,5 | 33,942 % | 50 % | 50 % | 100 % | 100 % | 5,95 | 6/8 · 46/56 | 0,00 % | 98,96 % |
| 8 | Progressive + Pivot | 2 | 8 / 7,00 / 7,0 | 43,417 % | 100 % | 100 % | 100 % | 100 % | 6,33 | 6/8 · 50/56 | 0,00 % | 83,33 % |
| 8 | Progressive + Last Mile | 2 | 8 / 6,75 / 7,0 | 43,652 % | 50 % | 50 % | 100 % | 100 % | 6,33 | 6/8 · 48/56 | 1,04 % | 83,33 % |
| 8 | Progressive + Couverture | 2 | 8 / 6,88 / 7,0 | 42,700 % | 100 % | 100 % | 100 % | 100 % | 6,29 | 7/8 · 48/56 | 0,00 % | 87,50 % |
| 8 | V12.1 complet | 2 | 8 / 6,88 / 7,0 | 45,543 % | 100 % | 100 % | 100 % | 100 % | 6,36 | 7/8 · 48/56 | 0,64 % | 80,21 % |
| 8 | Progressive · Ordre individuel | 2 | 8 / 7,38 / 8,0 | 40,015 % | 100 % | 100 % | 100 % | 100 % | 6,39 | 8/8 · 51/56 | 0,52 % | 60,42 % |
| 10 | Direct | 2 | 10 / 8,13 / 8,0 | 24,539 % | 50 % | 100 % | 100 % | 100 % | 7,65 | 7/8 · 58/72 | 0,29 % | 96,67 % |
| 10 | Progressive 4 | 2 | 10 / 8,50 / 8,5 | 27,631 % | 50 % | 100 % | 100 % | 100 % | 7,87 | 6/8 · 62/72 | 0,81 % | 77,50 % |
| 10 | Progressive 5 | 2 | 10 / 8,63 / 9,0 | 27,359 % | 100 % | 100 % | 100 % | 100 % | 7,84 | 6/8 · 63/72 | 0,38 % | 78,33 % |
| 10 | Progressive 8 | 2 | 10 / 8,25 / 8,0 | 25,672 % | 100 % | 100 % | 100 % | 100 % | 7,72 | 7/8 · 59/72 | 0,00 % | 89,17 % |
| 10 | Progressive + Pivot | 2 | 10 / 8,25 / 8,0 | 27,696 % | 100 % | 100 % | 100 % | 100 % | 7,88 | 6/8 · 60/72 | 1,67 % | 75,00 % |
| 10 | Progressive + Last Mile | 2 | 10 / 8,88 / 9,0 | 27,788 % | 100 % | 100 % | 100 % | 100 % | 7,89 | 7/8 · 64/72 | 0,44 % | 73,33 % |
| 10 | Progressive + Couverture | 2 | 10 / 8,38 / 8,5 | 27,941 % | 100 % | 100 % | 100 % | 100 % | 7,88 | 6/8 · 61/72 | 0,42 % | 75,00 % |
| 10 | V12.1 complet | 2 | 10 / 8,50 / 9,0 | 28,194 % | 50 % | 100 % | 100 % | 100 % | 7,88 | 6/8 · 62/72 | 1,04 % | 74,17 % |
| 10 | Progressive · Ordre individuel | 2 | 10 / 9,00 / 9,0 | 23,611 % | 100 % | 100 % | 100 % | 100 % | 7,97 | 6/8 · 66/72 | 1,04 % | 44,17 % |
| 15 | Direct | 2 | 15 / 12,38 / 13,0 | 7,145 % | 50 % | 100 % | 100 % | 100 % | 11,50 | 8/8 · 91/112 | 0,57 % | 85,00 % |
| 15 | Progressive 4 | 2 | 14 / 12,38 / 12,5 | 7,297 % | 0 % | 100 % | 100 % | 100 % | 11,59 | 5/8 · 94/112 | 2,52 % | 72,22 % |
| 15 | Progressive 5 | 2 | 15 / 12,50 / 12,5 | 7,367 % | 50 % | 100 % | 100 % | 100 % | 11,61 | 7/8 · 93/112 | 1,58 % | 67,78 % |
| 15 | Progressive 8 | 2 | 13 / 12,13 / 12,0 | 7,043 % | 0 % | 0 % | 100 % | 0 % | 11,54 | 5/8 · 92/112 | 2,04 % | 78,33 % |
| 15 | Progressive + Pivot | 2 | 14 / 12,13 / 12,0 | 7,340 % | 0 % | 50 % | 100 % | 50 % | 11,61 | 3/8 · 94/112 | 3,80 % | 70,00 % |
| 15 | Progressive + Last Mile | 2 | 13 / 12,00 / 12,5 | 7,528 % | 0 % | 0 % | 100 % | 0 % | 11,63 | 2/8 · 94/112 | 4,24 % | 67,22 % |
| 15 | Progressive + Couverture | 2 | 14 / 12,38 / 13,0 | 7,368 % | 0 % | 50 % | 100 % | 50 % | 11,61 | 5/8 · 94/112 | 3,55 % | 67,78 % |
| 15 | V12.1 complet | 2 | 14 / 12,00 / 12,5 | 7,661 % | 0 % | 50 % | 100 % | 50 % | 11,65 | 2/8 · 94/112 | 5,77 % | 62,22 % |
| 15 | Progressive · Ordre individuel | 2 | 13 / 12,38 / 13,0 | 4,828 % | 0 % | 0 % | 100 % | 0 % | 11,75 | 5/8 · 94/112 | 12,46 % | 19,44 % |
| 20 | Direct | 2 | 19 / 15,63 / 16,5 | 1,214 % | 0 % | 100 % | 100 % | 50 % | 14,96 | 11/12 · 114/148 | 1,90 % | 83,33 % |
| 20 | Progressive 4 | 2 | 19 / 15,75 / 16,0 | 1,573 % | 0 % | 50 % | 100 % | 50 % | 15,25 | 5/8 · 121/152 | 5,01 % | 67,50 % |
| 20 | Progressive 5 | 2 | 18 / 15,88 / 16,0 | 1,570 % | 0 % | 50 % | 100 % | 0 % | 15,24 | 5/8 · 122/152 | 3,69 % | 68,75 % |
| 20 | Progressive 8 | 2 | 17 / 15,38 / 15,5 | 1,545 % | 0 % | 0 % | 100 % | 0 % | 15,21 | 3/8 · 120/152 | 4,60 % | 74,17 % |
| 20 | Progressive + Pivot | 2 | 17 / 15,63 / 16,0 | 1,622 % | 0 % | 0 % | 100 % | 0 % | 15,27 | 5/8 · 120/152 | 5,56 % | 66,25 % |
| 20 | Progressive + Last Mile | 2 | 18 / 15,75 / 16,0 | 1,711 % | 0 % | 50 % | 100 % | 0 % | 15,30 | 5/8 · 121/152 | 5,95 % | 62,08 % |
| 20 | Progressive + Couverture | 2 | 17 / 15,50 / 15,5 | 1,668 % | 0 % | 0 % | 100 % | 0 % | 15,30 | 5/8 · 119/152 | 7,89 % | 57,50 % |
| 20 | V12.1 complet | 2 | 18 / 15,63 / 15,5 | 1,699 % | 0 % | 50 % | 100 % | 0 % | 15,31 | 3/8 · 122/152 | 9,72 % | 54,58 % |
| 20 | Progressive · Ordre individuel | 2 | 18 / 15,88 / 16,0 | 0,982 % | 0 % | 50 % | 50 % | 0 % | 15,43 | 5/8 · 122/152 | 18,04 % | 10,42 % |
| 30 | Direct | 1 | 26 / 22,00 / 21,0 | 0,031 % | 0 % | 0 % | 100 % | 0 % | 21,86 | 7/8 · 81/112 | 5,91 % | 75,00 % |
| 30 | Progressive 4 | 1 | 25 / 23,25 / 24,0 | 0,063 % | 0 % | 0 % | 100 % | 0 % | 22,54 | 2/4 · 91/116 | 5,91 % | 60,00 % |
| 30 | Progressive 5 | 1 | 24 / 23,00 / 23,0 | 0,067 % | 0 % | 0 % | 100 % | 0 % | 22,57 | 2/4 · 90/116 | 7,53 % | 58,89 % |
| 30 | Progressive 8 | 1 | 25 / 22,75 / 23,0 | 0,066 % | 0 % | 0 % | 100 % | 0 % | 22,54 | 2/4 · 89/116 | 7,53 % | 61,67 % |
| 30 | Progressive + Pivot | 1 | 25 / 23,25 / 23,0 | 0,068 % | 0 % | 0 % | 100 % | 0 % | 22,58 | 2/4 · 91/116 | 8,06 % | 59,44 % |
| 30 | Progressive + Last Mile | 1 | 26 / 23,75 / 24,5 | 0,073 % | 0 % | 0 % | 100 % | 0 % | 22,61 | 1/4 · 94/116 | 6,99 % | 55,56 % |
| 30 | Progressive + Couverture | 1 | 26 / 24,25 / 24,0 | 0,080 % | 0 % | 0 % | 100 % | 0 % | 22,71 | 2/4 · 95/116 | 11,67 % | 39,44 % |
| 30 | V12.1 complet | 1 | 26 / 24,25 / 24,0 | 0,081 % | 0 % | 0 % | 100 % | 0 % | 22,73 | 2/4 · 95/116 | 11,67 % | 38,33 % |
| 30 | Progressive · Ordre individuel | 1 | 26 / 25,25 / 25,0 | 0,053 % | 0 % | 0 % | 100 % | 0 % | 22,84 | 1/4 · 100/116 | 15,00 % | 8,33 % |

## Comparaison décisive à vingt matchs

| Ordre / réallocation | P(≥20) modèle | P(≥19) modèle | P(≥18) modèle | 20/20 réel | ≥19 réel | ≥18 réel | Hits moyens |
|---|---:|---:|---:|---:|---:|---:|---:|
| Direct | 1,214 % | 9,180 % | 30,054 % | 0/2 | 1/2 | 2/2 | 15,63 |
| A · Probabilité individuelle | 0,982 % | 6,616 % | 20,142 % | 0/2 | 0/2 | 1/2 | 15,88 |
| B · Coût marginal V12 | 1,573 % | 11,133 % | 34,106 % | 0/2 | 1/2 | 1/2 | 15,75 |
| C · Ordre portefeuille | 1,668 % | 11,328 % | 32,764 % | 0/2 | 0/2 | 0/2 | 15,50 |
| B + protection et réallocation | 1,711 % | 11,377 % | 33,667 % | 0/2 | 0/2 | 1/2 | 15,75 |
| V12.1 complet | 1,699 % | 10,498 % | 32,300 % | 0/2 | 0/2 | 1/2 | 15,63 |

Les six réallocations de V12.1 complet font passer sa P20 modélisée moyenne de **1,684 % à 1,699 %**. Le gain est mesurable dans le modèle. La fréquence réelle à 19+ passe de 1/2 pour Progressive 4 à zéro. La concentration réelle est de **5,01 %** pour Progressive 4, **9,72 %** pour V12.1 complet et **18,04 %** pour l’ordre individuel. Le meilleur hit moyen ne suffit donc pas à juger la complémentarité.

Le 5 octobre, le premier ticket du mode complet couvre le nul de Swindon par **1X**, mais finit à **18/20**. Coventry–Sheffield Wednesday et Charlton–Birmingham introduisent les deux erreurs aux étapes **9** et **12**. Ajouter la couverture recherchée a modifié l’ensemble des choix. Le gain rétrospectif mesuré en changeant seulement Swindon sur l’ancien portefeuille ne peut pas être transféré à cette nouvelle construction.

Les deux dates de test ne permettent pas de sélectionner un ordre d’ajout gagnant. Le mode complet privilégie mieux P20 dans son espace local sous le modèle, tout en montrant une dégradation réelle du seuil 19+ dans ce lot. Les protections, l’élitisme et le journal des substitutions sont utiles pour expliquer ce compromis. La génération de référence reste le réglage par défaut.

## Utilisation et vérification

Dans **Générateur → V12.1 · Last Mile / Portfolio Optimizer**, choisir le parcours et une taille fixe. Les résultats montrent l’ordre d’ajout, la réallocation, les solutions conservées, la matrice et le tableau marginal des six marchés. Les erreurs sont datées après le règlement du ticket. Dans **Backtesting → V12.1**, comparer les stratégies et les tailles sur les mêmes fenêtres.

Reproduire avec **node scripts/bench-v12.mjs rapport-v121.json --last-mile**. Les tests ciblés reproduisent Swindon, vérifient les contraintes et les verrous, préservent la probabilité du meilleur ticket initial et distinguent une erreur d’extension d’une erreur de réallocation.
