# V15 · Optimisation automatique du portefeuille

## Architecture

| Étape | Implémentation |
| --- | --- |
| Interface indépendante | Générateur → V15. L’onglet Ancien générateur ouvre le même formulaire et le même moteur qu’auparavant. |
| Analyse de la journée | `analyzeDynamicDay` conserve les rencontres horodatées admissibles en direct. Les archives et imports passés sont signalés comme rejeux. Le classement V13 réutilise les profils V11, la marge, l’entropie et les probabilités 1X2. |
| Comparaison des modèles | `modelPerformance` interroge le jour, la longueur et le nombre de tickets. La bibliothèque contient des rejeux datés et des dates de disponibilité. Les branches Current, Pivot, Max Hit, Progressive 4, V12 Global, V12.1, V13, V14 et Recovery réutilisent les implémentations existantes. Recovery compare conditionnellement Current, V12 Global, V12.1 et V13. |
| Budget | `allocateBudget` travaille en centièmes d’unité monétaire. Il rejette les portefeuilles sous la mise minimale, borne la mise à la fois par la mise maximale et par le budget divisé par le nombre de tickets, et affiche le reliquat exact. La cible est la mise préférée ou un quart du budget. La confiance faible réduit la cible à 65 % du budget total lorsque les mises minimales le permettent. |
| Recherche | Les longueurs 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20 et 30 sont présélectionnées avec des nombres abordables jusqu’à 20 tickets. La première passe construit des portefeuilles rapides avec une sélection de qualité et l’allocateur V13. La deuxième évalue Current et les modèles admissibles les mieux soutenus pour les couples retenus. Les autres sont écartés selon la limite choisie. |
| Couverture et simulation | `portfolioForecast` réutilise la couverture marginale, les marchés cotés, la criticité, la similarité et la concentration de V6/V14. Les tirages utilisent une graine stable par match et la même issue pour tous les tickets. La recherche et le backtest s’exécutent hors du rendu React. |
| Historique | Une recommandation acceptée fige la date, l’heure d’enregistrement, les cotes, l’ensemble de matchs disponible, les tickets, la configuration, les métriques et la confiance. Le résultat observé est calculé séparément dans Résultats. Les futures modifications des tickets ne réécrivent pas la recommandation d’origine. |

La forme, désactivée par défaut, utilise le moteur V10.1 Auto et uniquement les résultats dont la disponibilité est antérieure à la journée sélectionnée et, en direct, à l’heure de calcul. Les probabilités DC additionnent exactement deux issues du 1X2. Une DC sans cote apparaît comme couverture théorique dans l’analyse, puis reste exclue des tickets. Le classement V15 n’utilise les scores de la journée qu’après avoir construit ses portefeuilles.

## Sélection conjointe et objectif

Le budget fixe l’espace des couples longueur × tickets. Chaque candidat est asymétrique : un modèle choisit ses matchs et marchés, puis son allocateur vérifie l’unicité et les contraintes. V13 et V14 réutilisent la complémentarité et la couverture marginale. Les autres branches conservent leur stratégie de scénarios. V15 écarte les portefeuilles identiques et une similarité moyenne supérieure à 90 %. Les caches sont limités à la recherche et indexés par la configuration ou la signature des sélections. Les moteurs existants utilisent leur Beam Search lorsque leur algorithme le prévoit. Le nombre maximal d’essais et le plafond de temps sont bornés. Le calcul est annulable depuis l’interface. Jusqu’à quatre portefeuilles retenus sont resimulés à 8 192 tirages après les passes de 384 et 1 536 tirages.

Soit `r` le niveau de risque de 0 à 1. Précision fixe `r=0`, Équilibre `r=0,5`, Couverture `r=1`, et Personnalisé lit le curseur. Le terme modélisé combine le parfait avec un poids `0,76 − 0,27 × r`, les écarts de probabilité 90 % hors parfait (0,12) et 80 % hors 90 % (0,05), la couverture `0,03 + 0,17 × r`, la diversité `0,02 + 0,11 × r` et les hits attendus par match (0,04). Les seuils proches utilisent des masses distinctes, y compris quand plusieurs seuils désignent le même score entier.

Au moins deux journées comparables permettent d’appliquer une correction par le biais empirique du parfait, rétrécie vers zéro et bornée à ±15 points. Le poids historique est `min(0,35, jours / (jours + 10))`. Ce terme combine les fréquences du parfait et des seuils proches ainsi qu’une pénalité de Brier. Le total pénalise la concentration (0,13), la similarité (0,025) et la criticité non couverte (0,04), puis donne un poids de 0,025 à la part du budget effectivement engagée. Sans deux journées, une petite pénalité de 0,012 favorise Current sur les alternatives dont l’avantage est marginal. Les choix n’estiment pas une espérance de bénéfice à partir de la seule probabilité de gagner. Les tableaux détaillent les cotes, le brut et le net du portefeuille si un seul ticket gagne.

**Interprétation.** Le corpus fournit au plus quatre cohortes comparables, donc la confiance affichée reste faible. L’historique conditionnel est incomplet pour certains couples, notamment les grandes longueurs et les nombres de tickets atypiques. Le modèle ne dispose d’aucune dépendance intermatch fiable. Les intervalles de Wilson mesurent uniquement l’incertitude de simulation sous indépendance entre matchs et avec issue partagée entre tickets pour un même match. Les recommandations enregistrées restent consultables après règlement. Elles ne sont pas ajoutées automatiquement à l’étalonnage de référence, afin d’éviter un biais lié au choix des seules recommandations sauvegardées.

## Protocole de backtest

Les cohortes ont 30, 32, 29 et 31 matchs simultanés entre le 14 septembre et le 5 octobre 2024. Les deux premières dates fournissent l’historique initial. Les comparaisons hors échantillon utilisent le 28 septembre et le 5 octobre. Sur chaque journée, tous les portefeuilles, y compris les choix V15, sont construits avant de lire les résultats. Les statistiques d’une journée résolue ne deviennent éligibles que le jour suivant leur disponibilité. Les essais fixes utilisent 100 unités par ticket et la même enveloppe pour chaque modèle du groupe. Les essais libres utilisent les budgets de 200, 400 et 600 avec une mise fixée à 100. Le comparateur Current libre recherche également une longueur et un nombre de tickets, avec son modèle verrouillé. À budget 400, les trois autres objectifs sont vérifiés hors échantillon avec le même corpus.

Reproduction avec `node scripts/bench-v15.mjs rapport-v15.json src/dynamic-evidence.json src/dynamic-results.json`.

## R?sultats hors ?chantillon

Les taux observ?s portent sur deux journ?es. Pour chaque configuration, le parfait mod?lis? est la moyenne des estimations avant match. Le 1X2 et les doubles chances ont des d?nominateurs distincts.

### 4 matchs ? 4 tickets ? Budget 400

| Mod?le | Jours | Parfaits | 90 %+ | 80 %+ | Meilleur moyen | Parfait mod?lis? | 1X2 | DC | Choix V15 par jour |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 76,7 % | 5/8 | 22/24 | ? |
| Pivot | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 79,1 % | 7/8 | 20/24 | ? |
| Max Hit | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 76,7 % | 5/8 | 22/24 | ? |
| Progressive | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 76,7 % | 5/8 | 22/24 | ? |
| V12 | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 79,2 % | 7/8 | 21/24 | ? |
| V12.1 | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 80,9 % | 5/8 | 22/24 | ? |
| V13 | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 74,1 % | 8/8 | 19/24 | ? |
| V14 | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 77,7 % | 5/8 | 22/24 | ? |
| Recovery | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 74,1 % | 8/8 | 19/24 | ? |
| V15 | 2 | 2/2 | 2/2 | 2/2 | 4,00 | 79,1 % | 7/8 | 20/24 | Pivot / Pivot |

### 5 matchs ? 4 tickets ? Budget 400

| Mod?le | Jours | Parfaits | 90 %+ | 80 %+ | Meilleur moyen | Parfait mod?lis? | 1X2 | DC | Choix V15 par jour |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 65,8 % | 6/8 | 28/32 | ? |
| Pivot | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 65,4 % | 7/8 | 28/32 | ? |
| Max Hit | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 65,8 % | 6/8 | 28/32 | ? |
| Progressive | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 72,3 % | 8/8 | 28/32 | ? |
| V12 | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 72,2 % | 7/8 | 28/32 | ? |
| V12.1 | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 74,2 % | 8/8 | 28/32 | ? |
| V13 | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 64,6 % | 8/8 | 27/32 | ? |
| V14 | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 66,0 % | 6/8 | 28/32 | ? |
| Recovery | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 65,8 % | 6/8 | 28/32 | ? |
| V15 | 2 | 2/2 | 2/2 | 2/2 | 5,00 | 73,3 % | 7/8 | 27/32 | Progressive / V12 |

### 6 matchs ? 4 tickets ? Budget 400

| Mod?le | Jours | Parfaits | 90 %+ | 80 %+ | Meilleur moyen | Parfait mod?lis? | 1X2 | DC | Choix V15 par jour |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 2/2 | 2/2 | 2/2 | 6,00 | 52,9 % | 6/8 | 35/40 | ? |
| Pivot | 2 | 1/2 | 1/2 | 2/2 | 5,50 | 54,4 % | 5/8 | 31/40 | ? |
| Max Hit | 2 | 2/2 | 2/2 | 2/2 | 6,00 | 52,9 % | 6/8 | 35/40 | ? |
| Progressive | 2 | 2/2 | 2/2 | 2/2 | 6,00 | 62,0 % | 8/8 | 36/40 | ? |
| V12 | 2 | 2/2 | 2/2 | 2/2 | 6,00 | 60,4 % | 7/8 | 36/40 | ? |
| V12.1 | 2 | 2/2 | 2/2 | 2/2 | 6,00 | 64,5 % | 7/8 | 36/40 | ? |
| V13 | 2 | 2/2 | 2/2 | 2/2 | 6,00 | 54,7 % | 8/8 | 36/40 | ? |
| V14 | 2 | 1/2 | 1/2 | 2/2 | 5,50 | 54,1 % | 6/8 | 34/40 | ? |
| Recovery | 2 | 2/2 | 2/2 | 2/2 | 6,00 | 52,9 % | 6/8 | 35/40 | ? |
| V15 | 2 | 2/2 | 2/2 | 2/2 | 6,00 | 62,0 % | 8/8 | 36/40 | Progressive / Progressive |

### 10 matchs ? 4 tickets ? Budget 400

| Mod?le | Jours | Parfaits | 90 %+ | 80 %+ | Meilleur moyen | Parfait mod?lis? | 1X2 | DC | Choix V15 par jour |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 0/2 | 2/2 | 2/2 | 9,00 | 22,0 % | 7/8 | 57/72 | ? |
| Pivot | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 22,3 % | 8/9 | 56/71 | ? |
| Max Hit | 2 | 0/2 | 2/2 | 2/2 | 9,00 | 22,0 % | 7/8 | 57/72 | ? |
| Progressive | 2 | 2/2 | 2/2 | 2/2 | 10,00 | 27,9 % | 7/8 | 61/72 | ? |
| V12 | 2 | 0/2 | 2/2 | 2/2 | 9,00 | 26,1 % | 5/8 | 61/72 | ? |
| V12.1 | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 28,8 % | 6/8 | 61/72 | ? |
| V13 | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 21,9 % | 8/8 | 62/72 | ? |
| V14 | 2 | 0/2 | 2/2 | 2/2 | 9,00 | 22,0 % | 7/8 | 58/72 | ? |
| Recovery | 2 | 0/2 | 2/2 | 2/2 | 9,00 | 27,3 % | 5/8 | 61/72 | ? |
| V15 | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 28,8 % | 6/8 | 61/72 | V12.1 / V12.1 |

### 10 matchs ? 6 tickets ? Budget 600

| Mod?le | Jours | Parfaits | 90 %+ | 80 %+ | Meilleur moyen | Parfait mod?lis? | 1X2 | DC | Choix V15 par jour |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 0/2 | 2/2 | 2/2 | 9,00 | 29,4 % | 16/18 | 84/102 | ? |
| Pivot | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 30,2 % | 13/14 | 88/106 | ? |
| Max Hit | 2 | 0/2 | 2/2 | 2/2 | 9,00 | 29,4 % | 16/18 | 84/102 | ? |
| Progressive | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 34,9 % | 7/12 | 96/108 | ? |
| V12 | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 32,3 % | 7/12 | 94/108 | ? |
| V12.1 | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 35,6 % | 8/12 | 97/108 | ? |
| V13 | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 28,5 % | 12/12 | 92/108 | ? |
| V14 | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 30,6 % | 14/16 | 86/104 | ? |
| Recovery | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 35,6 % | 8/12 | 97/108 | ? |
| V15 | 2 | 1/2 | 2/2 | 2/2 | 9,50 | 35,6 % | 8/12 | 97/108 | V12.1 / V12.1 |

### 20 matchs ? 4 tickets ? Budget 400

| Mod?le | Jours | Parfaits | 90 %+ | 80 %+ | Meilleur moyen | Parfait mod?lis? | 1X2 | DC | Choix V15 par jour |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 0/2 | 1/2 | 2/2 | 18,00 | 1,2 % | 10/10 | 116/150 | ? |
| Pivot | 2 | 0/2 | 1/2 | 2/2 | 17,50 | 1,2 % | 11/11 | 114/149 | ? |
| Max Hit | 2 | 0/2 | 1/2 | 2/2 | 18,00 | 1,2 % | 10/10 | 116/150 | ? |
| Progressive | 2 | 0/2 | 1/2 | 2/2 | 17,00 | 1,7 % | 6/8 | 121/152 | ? |
| V12 | 2 | 0/2 | 0/2 | 2/2 | 16,50 | 1,5 % | 5/8 | 118/152 | ? |
| V12.1 | 2 | 0/2 | 1/2 | 2/2 | 17,00 | 1,6 % | 4/8 | 121/152 | ? |
| V13 | 2 | 0/2 | 1/2 | 2/2 | 17,50 | 1,1 % | 8/8 | 130/152 | ? |
| V14 | 2 | 0/2 | 1/2 | 2/2 | 18,00 | 1,3 % | 10/10 | 115/150 | ? |
| Recovery | 2 | 0/2 | 1/2 | 2/2 | 18,00 | 1,2 % | 10/10 | 116/150 | ? |
| V15 | 2 | 0/2 | 0/2 | 2/2 | 17,00 | 1,3 % | 11/11 | 113/149 | Pivot / Current |

### Longueur et nombre de tickets libres

? mise constante de 100, la diff?rence de longueur change la difficult? de la r?ussite. Le net ci-dessous est le r?glement th?orique selon les cotes, non un rendement pr?visionnel.

| Journ?e | Objectif | Budget | Comparateur | Mod?le retenu | Matchs ? tickets | Engag? | Restant | Parfait estim? | Meilleur | Net selon scores |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2024-09-28 | Équilibre | 200 | V15 | V13 | 2 ? 2 | 200 | 0 | 79,8 % | 2/2 | 78,40 |
| 2024-09-28 | Équilibre | 200 | Current | Current | 3 ? 2 | 200 | 0 | 72,6 % | 3/3 | 168,09 |
| 2024-09-28 | Équilibre | 400 | V15 | V12 | 2 ? 4 | 400 | 0 | 94,8 % | 2/2 | 117,48 |
| 2024-09-28 | Équilibre | 400 | Current | Current | 2 ? 3 | 300 | 100 | 89,2 % | 2/2 | 201,76 |
| 2024-09-28 | Équilibre | 600 | V15 | Current | 2 ? 5 | 500 | 100 | 97,2 % | 2/2 | 248,53 |
| 2024-09-28 | Équilibre | 600 | Current | Current | 2 ? 5 | 500 | 100 | 97,2 % | 2/2 | 248,53 |
| 2024-09-28 | Précision | 400 | V15 | V12 | 2 ? 4 | 400 | 0 | 94,8 % | 2/2 | 117,48 |
| 2024-09-28 | Couverture | 400 | V15 | V12 | 2 ? 4 | 400 | 0 | 94,8 % | 2/2 | 117,48 |
| 2024-09-28 | Personnalisé | 400 | V15 | V12 | 2 ? 4 | 400 | 0 | 94,8 % | 2/2 | 117,48 |
| 2024-10-05 | Équilibre | 200 | V15 | Pivot | 2 ? 2 | 200 | 0 | 87,8 % | 2/2 | -67,84 |
| 2024-10-05 | Équilibre | 200 | Current | Current | 3 ? 2 | 200 | 0 | 78,6 % | 3/3 | 125,43 |
| 2024-10-05 | Équilibre | 400 | V15 | Pivot | 2 ? 4 | 400 | 0 | 95,4 % | 2/2 | -58,62 |
| 2024-10-05 | Équilibre | 400 | Current | Current | 2 ? 3 | 300 | 100 | 93,3 % | 2/2 | -9,10 |
| 2024-10-05 | Équilibre | 600 | V15 | Pivot | 2 ? 6 | 600 | 0 | 98,7 % | 2/2 | -271,74 |
| 2024-10-05 | Équilibre | 600 | Current | Current | 2 ? 5 | 500 | 100 | 97,9 % | 2/2 | -199,08 |
| 2024-10-05 | Précision | 400 | V15 | Pivot | 2 ? 4 | 400 | 0 | 95,4 % | 2/2 | -58,62 |
| 2024-10-05 | Couverture | 400 | V15 | Pivot | 2 ? 4 | 400 | 0 | 95,4 % | 2/2 | -58,62 |
| 2024-10-05 | Personnalisé | 400 | V15 | Pivot | 2 ? 4 | 400 | 0 | 95,4 % | 2/2 | -58,62 |

### Lecture des ?carts

- ? longueur fixe, V15 atteint un parfait sur les deux journ?es ? 4, 5 et 6 matchs. ? 10 matchs et 4 ou 6 tickets, V15 atteint un parfait sur une journ?e sur deux. ? 20 matchs et 4 tickets, V15 plafonne ? 17/20 sur les deux journ?es.
- En recherche libre, V15 choisit deux matchs avec les trois enveloppes test?es. Le mod?le choisi change selon le budget et la journ?e. V15 et Current libre atteignent tous deux un parfait sur les deux journ?es, pour chacun des trois budgets. Le comparateur Current retient des tickets de trois matchs ? budget 200.
- Les objectifs compar?s ? budget 400 donnent le m?me couple longueur ? tickets sur les deux dates. L??chantillon ne d?montre pas d?avantage reproductible des poids ou de la recherche automatique sur les moteurs historiques.
- Le moteur reste facultatif. Une validation plus large est n?cessaire pour d?partager les objectifs et les mod?les dans les cas o? l??vidence conditionnelle manque.
