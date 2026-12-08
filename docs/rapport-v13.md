# V13 · Sélection des matchs

## Décision

Conserver le moteur actuel par défaut et le marché comme source de la sélection V13. L’expérience compare des stratégies à réglages fixes. Les coefficients de V13 sont des hypothèses exploratoires et le score collectif sert à chercher des ensembles. La décision repose sur la fréquence observée des portefeuilles parfaits.

## Architecture et calcul

1. **Sélection**. Le moteur analyse chaque match du pool et classe les candidats sur les cotes 1X2 normalisées et les doubles chances cotées. Le profil conserve le favori, l’alternative, les marchés exploitables et la classe V11 (stable, assez stable, incertain, piège). La sortie contient N matchs et leur diagnostic. 
2. **Scénarios**. Le moteur de scénarios existant évalue les marchés sur ces N matchs et applique la configuration du générateur. Les doubles chances couvrent deux issues 1X2 dont on additionne les probabilités. Les trois doubles chances se chevauchent. Une cote absente ne devient pas une cote fictive.
3. **Portefeuille**. Le premier ticket privilégie la probabilité avec un ajustement selon la cote. Les suivants cherchent de la couverture et réduisent les marchés répétés par des changements sur un ou deux matchs. Les contraintes restent vérifiées par le validateur existant. Le moteur standard traite les contraintes complexes sur le même ensemble. Le mode Progressive part d’une base de quatre matchs dans l’ensemble déjà sélectionné. Les N matchs sont communs à tous les tickets V13.

La qualité individuelle est une moyenne pondérée. Les poids sont 0,30 pour la probabilité du favori, 0,08 pour celle de la deuxième issue, 0,14 pour leur écart, 0,12 pour le complément de l’entropie, 0,12 pour la qualité de marge, 0,09 pour la fiabilité V11 et 0,15 pour la double chance quand elle est cotée et admissible. La qualité de marge vaut (1-|marge|), bornée dans [0,1]. La composante DC moyenne sa probabilité de couverture et l’accord avec la probabilité brute impliquée par sa cote.

Pour le score d’ensemble complet, le moteur construit jusqu’à trois profils de marchés provisoires. (P_f) est l’union exacte de leurs événements parfaits par inclusion-exclusion. Un match donné partage la même issue dans tous les profils. (P_{90}) et (P_{80}) prennent le meilleur taux individuel Poisson-binomial ou (P_f) si celui-ci est supérieur. Ces deux termes sont des bornes inférieures de la couverture collective.

| Composante du score d’ensemble | Coefficient ou opération |
|---|---|
| Parfait | +0,57 × racine N-ième de (P_f) |
| Hits attendus par match | +0,16 |
| Bornes 90 % et 80 % | +0,08 et +0,04 |
| Stabilité (écart favori–alternative et complément d’entropie) | +0,10 |
| Risque quadratique moyen et pire risque individuel | −0,10 et −0,035 |
| Part des pièges et variance des risques | −0,035 et −0,025 |
| Paires de même classe et tranche de probabilité, variance d’entropie | −0,07 et −0,03 |
| Couverture des issues et concentration des échecs sur un même match | +0,09 et −0,15 |
| Qualité individuelle moyenne | +0,08 |
| Supplément Hybrid | +0,12 × qualité moyenne +0,08 × stabilité |

Les probabilités modélisées reposent sur l’indépendance entre rencontres. Les pénalités d’exposition, de similarité et de concentration proviennent des scénarios et probabilités disponibles. Les quatre dates ne permettent pas d’estimer une matrice fiable de corrélations entre matchs.

**Recherche.** Quatre ensembles servent de départs (qualité, probabilité du meilleur marché, pivots, diversification). Set Optimizer et Hybrid retiennent le meilleur départ selon leur score puis cherchent jusqu’à deux améliorations par échange. Le pool d’échange est l’union des N+8 meilleurs candidats par qualité et probabilité, des pivots et de la sélection diversifiée. Les diagnostics recalculent le meilleur échange forcé pour chaque match admissible. La contribution marginale compare le score avec et sans le match. Pour les exclus, elle mesure son ajout à l’ensemble courant et l’échange mesure son intégration à taille fixe. La stabilité est la similarité de Jaccard moyenne après deux perturbations conjointes de ±2 % des cinq familles de poids.

## Protocole walk-forward

Les quatre cohortes archivées comprennent 30 matchs le 14 septembre, 32 le 21 septembre, 29 le 28 septembre et 31 le 5 octobre 2024. Les deux premières dates constituent la validation et les deux dernières le test. Pour chaque date, la forme et sa calibration utilisent uniquement les résultats définitifs disponibles avant le début de la journée. Les six stratégies de sélection sont comparées pour 4, 5, 6, 8, 10, 15, 20 et 30 matchs et 1, 2, 4, 6, 10 et 20 tickets, soit **186 combinaisons date × longueur × nombre de tickets**. Les réglages restent fixes entre dates. Les tickets sont construits avant la lecture des issues de leur cohorte. Auto utilise au plus trois cohortes éligibles antérieures au jour à jouer et revient à Top-N qualité quand elles manquent.

La comparaison avec les moteurs de référence utilise quatre tickets avec les mêmes réglages de base. Les ablations et les sources de probabilités sont comparées à 4 et 20 matchs avec quatre tickets. Le parfait modélisé est calculé par états de tickets encore gagnants, sous le modèle d’indépendance entre matchs. Les seuils intermédiaires sont estimés par 512 simulations par portefeuille. Les taux observés comptent les journées avec au moins un ticket au seuil. Les seuils 90 % et 80 % sont arrondis au nombre entier de résultats requis. Les taux 1X2 et DC comptent séparément les sélections réussies de chaque type, répétitions intertickets comprises.

**Le test historique 4 sur 40 reste impossible avec ce corpus**. La taille maximale d’un pool simultané est 32. Le jeu de tests vérifie la sélection et l’allocation sur un pool synthétique de 40, sans y mesurer un avantage historique.

## Résultats

### Quatre tickets, test hors échantillon

Le seuil principal est le parfait. Chaque cellule de seuil donne le taux observé puis la probabilité du modèle.

#### 4 matchs

| Méthode | Dates | Hits attendus | Meilleur moyen | 100 % | 90 % | 80 % | Concentration | Diversité | Tickets effectifs | Stabilité | 1X2 | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top-N qualité | 2 | 3,33 | 4,00 | 100,000 % / 76,402 % | 100,000 % / 76,402 % | 100,000 % / 76,402 % | 10,175 % | 37,500 % | 2,21 | 100,000 % | 8/8 | 23/24 |
| Top-N probabilité | 2 | 3,33 | 4,00 | 100,000 % / 76,402 % | 100,000 % / 76,402 % | 100,000 % / 76,402 % | 10,175 % | 37,500 % | 2,21 | 100,000 % | 8/8 | 23/24 |
| Pivot | 2 | 3,33 | 4,00 | 100,000 % / 76,402 % | 100,000 % / 76,402 % | 100,000 % / 76,402 % | 10,175 % | 37,500 % | 2,21 | 100,000 % | 8/8 | 23/24 |
| Diversification | 2 | 3,32 | 4,00 | 100,000 % / 76,129 % | 100,000 % / 76,129 % | 100,000 % / 76,129 % | 10,362 % | 37,500 % | 2,23 | 100,000 % | 8/8 | 23/24 |
| Set Optimizer | 2 | 3,27 | 4,00 | 100,000 % / 74,807 % | 100,000 % / 74,807 % | 100,000 % / 74,807 % | 11,107 % | 37,500 % | 2,36 | 100,000 % | 8/8 | 19/24 |
| Hybrid | 2 | 3,27 | 4,00 | 100,000 % / 74,807 % | 100,000 % / 74,807 % | 100,000 % / 74,807 % | 11,107 % | 37,500 % | 2,36 | 100,000 % | 8/8 | 19/24 |
| Current Engine | 2 | 3,00 | 4,00 | 100,000 % / 77,563 % | 100,000 % / 77,563 % | 100,000 % / 77,563 % | 0,224 % | 100,000 % | 3,97 | — | 5/8 | 22/24 |
| Matchs pivots | 2 | 2,86 | 4,00 | 100,000 % / 66,494 % | 100,000 % / 66,494 % | 100,000 % / 66,494 % | 1,629 % | 75,000 % | 3,40 | — | 15/20 | 9/12 |
| Progressive 4 | 2 | 3,00 | 4,00 | 100,000 % / 77,563 % | 100,000 % / 77,563 % | 100,000 % / 77,563 % | 0,224 % | 100,000 % | 3,97 | — | 5/8 | 22/24 |
| V12 · Progressive + Global | 2 | 3,03 | 4,00 | 100,000 % / 79,191 % | 100,000 % / 79,191 % | 100,000 % / 79,191 % | 0,308 % | 100,000 % | 3,94 | — | 8/8 | 21/24 |
| V12.1 complet | 2 | 3,09 | 4,00 | 100,000 % / 81,593 % | 100,000 % / 81,593 % | 100,000 % / 81,593 % | 0,223 % | 95,833 % | 3,96 | — | 5/8 | 22/24 |
| V13 · Progressive | 2 | 3,18 | 4,00 | 100,000 % / 78,293 % | 100,000 % / 78,293 % | 100,000 % / 78,293 % | 9,817 % | 60,417 % | 3,21 | 100,000 % | 7/9 | 19/23 |

#### 5 matchs

| Méthode | Dates | Hits attendus | Meilleur moyen | 100 % | 90 % | 80 % | Concentration | Diversité | Tickets effectifs | Stabilité | 1X2 | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top-N qualité | 2 | 4,15 | 5,00 | 100,000 % / 66,181 % | 100,000 % / 66,181 % | 100,000 % / 94,922 % | 11,157 % | 30,000 % | 2,16 | 100,000 % | 8/8 | 31/32 |
| Top-N probabilité | 2 | 4,15 | 5,00 | 100,000 % / 66,181 % | 100,000 % / 66,181 % | 100,000 % / 94,922 % | 11,157 % | 30,000 % | 2,16 | 100,000 % | 8/8 | 31/32 |
| Pivot | 2 | 4,15 | 5,00 | 100,000 % / 66,181 % | 100,000 % / 66,181 % | 100,000 % / 94,922 % | 11,157 % | 30,000 % | 2,16 | 100,000 % | 8/8 | 31/32 |
| Diversification | 2 | 4,12 | 5,00 | 100,000 % / 65,404 % | 100,000 % / 65,404 % | 100,000 % / 94,727 % | 11,552 % | 30,000 % | 2,23 | 100,000 % | 8/8 | 31/32 |
| Set Optimizer | 2 | 4,09 | 5,00 | 100,000 % / 64,841 % | 100,000 % / 64,841 % | 100,000 % / 94,531 % | 11,819 % | 30,000 % | 2,29 | 100,000 % | 8/8 | 27/32 |
| Hybrid | 2 | 4,09 | 5,00 | 100,000 % / 64,841 % | 100,000 % / 64,841 % | 100,000 % / 94,531 % | 11,819 % | 30,000 % | 2,29 | 100,000 % | 8/8 | 27/32 |
| Current Engine | 2 | 3,76 | 5,00 | 100,000 % / 66,459 % | 100,000 % / 66,459 % | 100,000 % / 98,438 % | 0,056 % | 100,000 % | 3,99 | — | 6/8 | 28/32 |
| Matchs pivots | 2 | 3,48 | 5,00 | 100,000 % / 52,432 % | 100,000 % / 52,432 % | 100,000 % / 92,773 % | 1,232 % | 80,000 % | 3,74 | — | 18/24 | 15/16 |
| Progressive 4 | 2 | 3,91 | 5,00 | 100,000 % / 72,086 % | 100,000 % / 72,086 % | 100,000 % / 98,242 % | 0,696 % | 91,667 % | 3,64 | — | 8/8 | 28/32 |
| V12 · Progressive + Global | 2 | 3,99 | 5,00 | 100,000 % / 71,352 % | 100,000 % / 71,352 % | 100,000 % / 96,680 % | 2,072 % | 80,000 % | 3,24 | — | 8/8 | 25/32 |
| V12.1 complet | 2 | 3,98 | 5,00 | 100,000 % / 74,572 % | 100,000 % / 74,572 % | 100,000 % / 97,852 % | 1,358 % | 88,333 % | 3,53 | — | 8/8 | 28/32 |
| V13 · Progressive | 2 | 4,01 | 5,00 | 100,000 % / 69,759 % | 100,000 % / 69,759 % | 100,000 % / 97,559 % | 9,286 % | 70,000 % | 3,04 | 100,000 % | 5/8 | 28/32 |

#### 6 matchs

| Méthode | Dates | Hits attendus | Meilleur moyen | 100 % | 90 % | 80 % | Concentration | Diversité | Tickets effectifs | Stabilité | 1X2 | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top-N qualité | 2 | 4,95 | 6,00 | 100,000 % / 55,429 % | 100,000 % / 55,429 % | 100,000 % / 89,941 % | 12,253 % | 25,000 % | 2,13 | 100,000 % | 8/8 | 40/40 |
| Top-N probabilité | 2 | 4,95 | 6,00 | 100,000 % / 55,477 % | 100,000 % / 55,477 % | 100,000 % / 89,941 % | 12,230 % | 25,000 % | 2,14 | 100,000 % | 8/8 | 40/40 |
| Pivot | 2 | 4,95 | 6,00 | 100,000 % / 55,429 % | 100,000 % / 55,429 % | 100,000 % / 89,941 % | 12,253 % | 25,000 % | 2,13 | 100,000 % | 8/8 | 40/40 |
| Diversification | 2 | 4,95 | 6,00 | 100,000 % / 55,429 % | 100,000 % / 55,429 % | 100,000 % / 89,941 % | 12,253 % | 25,000 % | 2,13 | 100,000 % | 8/8 | 40/40 |
| Set Optimizer | 2 | 4,90 | 6,00 | 100,000 % / 54,389 % | 100,000 % / 54,389 % | 100,000 % / 89,844 % | 12,701 % | 25,000 % | 2,24 | 100,000 % | 8/8 | 36/40 |
| Hybrid | 2 | 4,90 | 6,00 | 100,000 % / 54,389 % | 100,000 % / 54,389 % | 100,000 % / 89,844 % | 12,701 % | 25,000 % | 2,24 | 100,000 % | 8/8 | 36/40 |
| Current Engine | 2 | 4,48 | 6,00 | 100,000 % / 53,295 % | 100,000 % / 53,295 % | 100,000 % / 94,336 % | 0,046 % | 100,000 % | 4,00 | — | 6/8 | 35/40 |
| Matchs pivots | 2 | 4,18 | 6,00 | 100,000 % / 42,523 % | 100,000 % / 42,523 % | 100,000 % / 85,352 % | 1,179 % | 83,333 % | 3,86 | — | 20/26 | 20/22 |
| Progressive 4 | 2 | 4,76 | 6,00 | 100,000 % / 62,705 % | 100,000 % / 62,705 % | 100,000 % / 95,410 % | 1,224 % | 88,889 % | 3,50 | — | 8/8 | 36/40 |
| V12 · Progressive + Global | 2 | 4,78 | 6,00 | 100,000 % / 61,877 % | 100,000 % / 61,877 % | 100,000 % / 95,508 % | 2,997 % | 77,778 % | 3,35 | — | 7/8 | 33/40 |
| V12.1 complet | 2 | 4,78 | 6,00 | 100,000 % / 64,985 % | 100,000 % / 64,985 % | 100,000 % / 96,387 % | 1,512 % | 88,889 % | 3,61 | — | 6/8 | 36/40 |
| V13 · Progressive | 2 | 4,82 | 6,00 | 100,000 % / 62,074 % | 100,000 % / 62,074 % | 100,000 % / 93,652 % | 9,423 % | 66,667 % | 3,20 | 100,000 % | 6/8 | 36/40 |

#### 8 matchs

| Méthode | Dates | Hits attendus | Meilleur moyen | 100 % | 90 % | 80 % | Concentration | Diversité | Tickets effectifs | Stabilité | 1X2 | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top-N qualité | 2 | 6,54 | 7,50 | 50,000 % / 35,960 % | 50,000 % / 35,960 % | 100,000 % / 75,391 % | 14,189 % | 18,750 % | 2,02 | 100,000 % | 8/8 | 50/56 |
| Top-N probabilité | 2 | 6,54 | 7,50 | 50,000 % / 35,960 % | 50,000 % / 35,960 % | 100,000 % / 75,391 % | 14,189 % | 18,750 % | 2,02 | 100,000 % | 8/8 | 50/56 |
| Pivot | 2 | 6,53 | 8,00 | 100,000 % / 36,387 % | 100,000 % / 36,387 % | 100,000 % / 76,074 % | 14,147 % | 18,750 % | 2,07 | 100,000 % | 8/8 | 50/56 |
| Diversification | 2 | 6,54 | 7,50 | 50,000 % / 35,960 % | 50,000 % / 35,960 % | 100,000 % / 75,391 % | 14,189 % | 18,750 % | 2,02 | 100,000 % | 8/8 | 50/56 |
| Set Optimizer | 2 | 6,54 | 7,50 | 50,000 % / 35,960 % | 50,000 % / 35,960 % | 100,000 % / 75,391 % | 14,189 % | 18,750 % | 2,02 | 100,000 % | 8/8 | 50/56 |
| Hybrid | 2 | 6,54 | 7,50 | 50,000 % / 35,960 % | 50,000 % / 35,960 % | 100,000 % / 75,391 % | 14,189 % | 18,750 % | 2,02 | 100,000 % | 8/8 | 50/56 |
| Current Engine | 2 | 5,95 | 7,50 | 50,000 % / 33,942 % | 50,000 % / 33,942 % | 100,000 % / 82,422 % | 0,290 % | 98,958 % | 4,00 | — | 6/8 | 46/56 |
| Matchs pivots | 2 | 5,40 | 6,50 | 0,000 % / 22,947 % | 0,000 % / 22,947 % | 50,000 % / 64,941 % | 0,917 % | 87,500 % | 3,99 | — | 22/33 | 24/31 |
| Progressive 4 | 2 | 6,32 | 8,00 | 100,000 % / 43,389 % | 100,000 % / 43,389 % | 100,000 % / 86,328 % | 1,981 % | 86,458 % | 3,60 | — | 6/8 | 48/56 |
| V12 · Progressive + Global | 2 | 6,34 | 7,50 | 50,000 % / 41,915 % | 50,000 % / 41,915 % | 100,000 % / 85,449 % | 4,369 % | 68,750 % | 3,35 | — | 5/8 | 48/56 |
| V12.1 complet | 2 | 6,36 | 8,00 | 100,000 % / 45,543 % | 100,000 % / 45,543 % | 100,000 % / 86,816 % | 3,195 % | 80,208 % | 3,57 | — | 7/8 | 48/56 |
| V13 · Progressive | 2 | 6,34 | 8,00 | 100,000 % / 42,550 % | 100,000 % / 42,550 % | 100,000 % / 86,230 % | 9,378 % | 69,792 % | 3,38 | 100,000 % | 7/10 | 49/54 |

#### 10 matchs

| Méthode | Dates | Hits attendus | Meilleur moyen | 100 % | 90 % | 80 % | Concentration | Diversité | Tickets effectifs | Stabilité | 1X2 | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top-N qualité | 2 | 8,10 | 9,50 | 50,000 % / 22,813 % | 100,000 % / 61,426 % | 100,000 % / 86,426 % | 15,552 % | 15,000 % | 2,01 | 100,000 % | 8/8 | 59/72 |
| Top-N probabilité | 2 | 8,10 | 9,50 | 50,000 % / 22,482 % | 100,000 % / 60,254 % | 100,000 % / 86,230 % | 15,613 % | 15,000 % | 1,97 | 100,000 % | 8/8 | 62/72 |
| Pivot | 2 | 8,08 | 9,00 | 0,000 % / 22,738 % | 100,000 % / 59,375 % | 100,000 % / 84,082 % | 15,614 % | 15,000 % | 2,04 | 100,000 % | 8/8 | 57/72 |
| Diversification | 2 | 8,08 | 9,50 | 50,000 % / 22,274 % | 100,000 % / 60,254 % | 100,000 % / 85,840 % | 15,759 % | 15,000 % | 2,01 | 100,000 % | 8/8 | 59/72 |
| Set Optimizer | 2 | 8,06 | 9,50 | 50,000 % / 21,818 % | 100,000 % / 58,789 % | 100,000 % / 84,473 % | 15,949 % | 15,000 % | 2,01 | 100,000 % | 8/8 | 62/72 |
| Hybrid | 2 | 8,08 | 9,50 | 50,000 % / 22,729 % | 100,000 % / 59,766 % | 100,000 % / 84,570 % | 15,618 % | 15,000 % | 2,05 | 95,455 % | 8/8 | 63/72 |
| Current Engine | 2 | 7,65 | 9,50 | 50,000 % / 24,539 % | 100,000 % / 71,680 % | 100,000 % / 95,703 % | 0,627 % | 96,667 % | 3,96 | — | 7/8 | 58/72 |
| Matchs pivots | 2 | 6,66 | 9,00 | 0,000 % / 12,969 % | 100,000 % / 46,875 % | 100,000 % / 81,738 % | 1,545 % | 90,000 % | 4,00 | — | 24/40 | 33/40 |
| Progressive 4 | 2 | 7,87 | 9,50 | 50,000 % / 27,631 % | 100,000 % / 73,828 % | 100,000 % / 95,801 % | 2,797 % | 77,500 % | 3,59 | — | 6/8 | 61/72 |
| V12 · Progressive + Global | 2 | 7,89 | 9,00 | 0,000 % / 27,059 % | 100,000 % / 69,336 % | 100,000 % / 93,848 % | 5,046 % | 64,167 % | 3,37 | — | 5/8 | 62/72 |
| V12.1 complet | 2 | 7,88 | 9,50 | 50,000 % / 28,194 % | 100,000 % / 72,266 % | 100,000 % / 94,043 % | 4,311 % | 74,167 % | 3,56 | — | 6/8 | 62/72 |
| V13 · Progressive | 2 | 7,83 | 9,50 | 50,000 % / 26,116 % | 100,000 % / 67,480 % | 100,000 % / 93,457 % | 9,565 % | 68,333 % | 3,59 | 100,000 % | 3/8 | 61/72 |

#### 15 matchs

| Méthode | Dates | Hits attendus | Meilleur moyen | 100 % | 90 % | 80 % | Concentration | Diversité | Tickets effectifs | Stabilité | 1X2 | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top-N qualité | 2 | 11,86 | 13,00 | 0,000 % / 5,999 % | 0,000 % / 25,000 % | 100,000 % / 74,902 % | 18,369 % | 10,000 % | 2,06 | 100,000 % | 8/8 | 94/112 |
| Top-N probabilité | 2 | 11,87 | 13,00 | 0,000 % / 5,983 % | 0,000 % / 25,195 % | 100,000 % / 77,148 % | 18,365 % | 10,000 % | 2,02 | 100,000 % | 8/8 | 93/112 |
| Pivot | 2 | 11,86 | 13,00 | 0,000 % / 6,014 % | 0,000 % / 24,316 % | 100,000 % / 75,879 % | 18,353 % | 10,000 % | 2,06 | 100,000 % | 8/8 | 94/112 |
| Diversification | 2 | 11,82 | 13,50 | 0,000 % / 5,771 % | 50,000 % / 25,293 % | 100,000 % / 76,367 % | 18,574 % | 10,000 % | 2,10 | 100,000 % | 8/8 | 96/112 |
| Set Optimizer | 2 | 11,82 | 13,50 | 0,000 % / 5,658 % | 50,000 % / 24,609 % | 100,000 % / 75,781 % | 18,661 % | 10,000 % | 2,06 | 100,000 % | 8/8 | 94/112 |
| Hybrid | 2 | 11,82 | 13,50 | 0,000 % / 5,658 % | 50,000 % / 24,609 % | 100,000 % / 75,781 % | 18,661 % | 10,000 % | 2,06 | 96,875 % | 8/8 | 94/112 |
| Current Engine | 2 | 11,50 | 14,50 | 50,000 % / 7,145 % | 100,000 % / 34,863 % | 100,000 % / 93,457 % | 1,637 % | 85,000 % | 3,97 | — | 8/8 | 91/112 |
| Matchs pivots | 2 | 11,38 | 12,50 | 0,000 % / 6,416 % | 0,000 % / 32,129 % | 100,000 % / 91,016 % | 2,387 % | 84,444 % | 3,95 | — | 13/14 | 81/106 |
| Progressive 4 | 2 | 11,59 | 14,00 | 0,000 % / 7,297 % | 100,000 % / 36,816 % | 100,000 % / 91,797 % | 3,860 % | 72,222 % | 3,84 | — | 5/8 | 94/112 |
| V12 · Progressive + Global | 2 | 11,61 | 14,00 | 50,000 % / 7,416 % | 50,000 % / 32,324 % | 100,000 % / 88,867 % | 5,249 % | 62,778 % | 3,73 | — | 6/8 | 92/112 |
| V12.1 complet | 2 | 11,65 | 13,50 | 0,000 % / 7,661 % | 50,000 % / 33,887 % | 100,000 % / 88,867 % | 6,558 % | 62,222 % | 3,70 | — | 2/8 | 94/112 |
| V13 · Progressive | 2 | 11,51 | 13,00 | 0,000 % / 6,294 % | 50,000 % / 29,297 % | 100,000 % / 89,160 % | 10,310 % | 63,889 % | 3,82 | 100,000 % | 4/8 | 89/112 |

#### 20 matchs

| Méthode | Dates | Hits attendus | Meilleur moyen | 100 % | 90 % | 80 % | Concentration | Diversité | Tickets effectifs | Stabilité | 1X2 | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top-N qualité | 2 | 15,55 | 16,50 | 0,000 % / 1,340 % | 50,000 % / 23,828 % | 50,000 % / 64,746 % | 20,302 % | 7,500 % | 2,07 | 100,000 % | 8/8 | 122/152 |
| Top-N probabilité | 2 | 15,55 | 16,50 | 0,000 % / 1,338 % | 50,000 % / 22,754 % | 50,000 % / 65,820 % | 20,291 % | 7,500 % | 2,05 | 100,000 % | 8/8 | 122/152 |
| Pivot | 2 | 15,55 | 16,50 | 0,000 % / 1,340 % | 50,000 % / 23,828 % | 50,000 % / 64,746 % | 20,302 % | 7,500 % | 2,07 | 100,000 % | 8/8 | 122/152 |
| Diversification | 2 | 15,48 | 17,50 | 0,000 % / 1,251 % | 50,000 % / 21,680 % | 100,000 % / 64,258 % | 20,574 % | 7,500 % | 2,13 | 100,000 % | 8/8 | 129/152 |
| Set Optimizer | 2 | 15,51 | 17,50 | 0,000 % / 1,279 % | 50,000 % / 22,949 % | 100,000 % / 65,332 % | 20,454 % | 7,500 % | 2,08 | 100,000 % | 8/8 | 130/152 |
| Hybrid | 2 | 15,53 | 17,00 | 0,000 % / 1,287 % | 0,000 % / 23,438 % | 100,000 % / 65,527 % | 20,410 % | 7,500 % | 2,04 | 97,619 % | 8/8 | 127/152 |
| Current Engine | 2 | 14,96 | 18,50 | 0,000 % / 1,214 % | 100,000 % / 29,688 % | 100,000 % / 86,816 % | 3,026 % | 83,333 % | 3,98 | — | 11/12 | 114/148 |
| Matchs pivots | 2 | 14,98 | 18,00 | 0,000 % / 1,295 % | 100,000 % / 27,832 % | 100,000 % / 81,152 % | 4,677 % | 76,667 % | 3,93 | — | 17/18 | 108/142 |
| Progressive 4 | 2 | 15,25 | 17,50 | 0,000 % / 1,574 % | 50,000 % / 32,812 % | 100,000 % / 87,012 % | 6,079 % | 67,500 % | 3,95 | — | 5/8 | 121/152 |
| V12 · Progressive + Global | 2 | 15,26 | 17,50 | 0,000 % / 1,690 % | 50,000 % / 32,227 % | 100,000 % / 84,766 % | 7,161 % | 62,083 % | 3,93 | — | 6/8 | 120/152 |
| V12.1 complet | 2 | 15,31 | 17,50 | 0,000 % / 1,699 % | 50,000 % / 30,664 % | 100,000 % / 81,152 % | 9,748 % | 54,583 % | 3,84 | — | 3/8 | 122/152 |
| V13 · Progressive | 2 | 15,19 | 17,50 | 0,000 % / 1,461 % | 50,000 % / 34,473 % | 100,000 % / 85,645 % | 10,490 % | 62,083 % | 3,90 | 100,000 % | 6/8 | 123/152 |

#### 30 matchs

| Méthode | Dates | Hits attendus | Meilleur moyen | 100 % | 90 % | 80 % | Concentration | Diversité | Tickets effectifs | Stabilité | 1X2 | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Top-N qualité | 1 | 22,99 | 26,00 | 0,000 % / 0,069 % | 0,000 % / 9,180 % | 100,000 % / 55,273 % | 21,986 % | 5,000 % | 2,14 | 100,000 % | 4/4 | 100/116 |
| Top-N probabilité | 1 | 22,99 | 26,00 | 0,000 % / 0,069 % | 0,000 % / 9,180 % | 100,000 % / 55,273 % | 21,986 % | 5,000 % | 2,14 | 100,000 % | 4/4 | 100/116 |
| Pivot | 1 | 22,96 | 26,00 | 0,000 % / 0,066 % | 0,000 % / 9,570 % | 100,000 % / 55,469 % | 22,095 % | 5,000 % | 2,14 | 100,000 % | 4/4 | 100/116 |
| Diversification | 1 | 22,98 | 26,00 | 0,000 % / 0,067 % | 0,000 % / 8,789 % | 100,000 % / 54,492 % | 22,041 % | 5,000 % | 2,13 | 100,000 % | 4/4 | 100/116 |
| Set Optimizer | 1 | 22,99 | 26,00 | 0,000 % / 0,069 % | 0,000 % / 9,180 % | 100,000 % / 55,273 % | 21,986 % | 5,000 % | 2,14 | 100,000 % | 4/4 | 100/116 |
| Hybrid | 1 | 22,99 | 26,00 | 0,000 % / 0,069 % | 0,000 % / 9,180 % | 100,000 % / 55,273 % | 21,986 % | 5,000 % | 2,14 | 100,000 % | 4/4 | 100/116 |
| Current Engine | 1 | 21,86 | 26,00 | 0,000 % / 0,031 % | 0,000 % / 9,570 % | 100,000 % / 68,945 % | 6,982 % | 75,000 % | 4,00 | — | 7/8 | 81/112 |
| Matchs pivots | 1 | 21,69 | 24,00 | 0,000 % / 0,032 % | 0,000 % / 7,227 % | 100,000 % / 59,961 % | 11,589 % | 71,667 % | 4,00 | — | 10/19 | 75/101 |
| Progressive 4 | 1 | 22,55 | 25,00 | 0,000 % / 0,063 % | 0,000 % / 12,500 % | 100,000 % / 71,680 % | 10,186 % | 60,000 % | 3,99 | — | 2/4 | 91/116 |
| V12 · Progressive + Global | 1 | 22,64 | 25,00 | 0,000 % / 0,074 % | 0,000 % / 12,891 % | 100,000 % / 76,172 % | 10,387 % | 56,667 % | 3,99 | — | 2/4 | 89/116 |
| V12.1 complet | 1 | 22,73 | 26,00 | 0,000 % / 0,081 % | 0,000 % / 13,477 % | 100,000 % / 66,211 % | 15,966 % | 38,333 % | 3,90 | — | 2/4 | 95/116 |
| V13 · Progressive | 1 | 22,60 | 24,00 | 0,000 % / 0,070 % | 0,000 % / 14,453 % | 100,000 % / 73,633 % | 11,552 % | 56,111 % | 3,99 | 100,000 % | 1/4 | 90/116 |

### Effet du nombre de tickets en validation et en test

Chaque cellule donne **jours parfaits / journées évaluées**, en validation puis en test. La grille complète, les seuils proches et le détail des journées sont consultables dans Backtest → V13 ou dans la sortie JSON du script.


#### Validation

| Matchs | Stratégie | 1 ticket | 2 | 4 | 6 | 10 | 20 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 4 | Top-N qualité | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Top-N probabilité | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Pivot | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Diversification | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Set Optimizer | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Hybrid | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 5 | Top-N qualité | 0/2 | 0/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| 5 | Top-N probabilité | 0/2 | 0/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| 5 | Pivot | 0/2 | 0/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| 5 | Diversification | 0/2 | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 |
| 5 | Set Optimizer | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 | 1/2 |
| 5 | Hybrid | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 | 1/2 |
| 6 | Top-N qualité | 0/2 | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 |
| 6 | Top-N probabilité | 0/2 | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 |
| 6 | Pivot | 0/2 | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 |
| 6 | Diversification | 0/2 | 0/2 | 0/2 | 2/2 | 2/2 | 2/2 |
| 6 | Set Optimizer | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 | 1/2 |
| 6 | Hybrid | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 | 1/2 |
| 8 | Top-N qualité | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 8 | Top-N probabilité | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 8 | Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 8 | Diversification | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 8 | Set Optimizer | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 8 | Hybrid | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 10 | Top-N qualité | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 10 | Top-N probabilité | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 10 | Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 10 | Diversification | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 10 | Set Optimizer | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 10 | Hybrid | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| 15 | Top-N qualité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 |
| 15 | Top-N probabilité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 15 | Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 |
| 15 | Diversification | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 |
| 15 | Set Optimizer | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 15 | Hybrid | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Top-N qualité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Top-N probabilité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Diversification | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Set Optimizer | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Hybrid | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 30 | Top-N qualité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 30 | Top-N probabilité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 30 | Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 30 | Diversification | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 30 | Set Optimizer | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 30 | Hybrid | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |

#### Test

| Matchs | Stratégie | 1 ticket | 2 | 4 | 6 | 10 | 20 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 4 | Top-N qualité | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Top-N probabilité | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Pivot | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Diversification | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Set Optimizer | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 4 | Hybrid | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 5 | Top-N qualité | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 5 | Top-N probabilité | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 5 | Pivot | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 5 | Diversification | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 5 | Set Optimizer | 2/2 | 1/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 5 | Hybrid | 2/2 | 1/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 6 | Top-N qualité | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 6 | Top-N probabilité | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 6 | Pivot | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 6 | Diversification | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 6 | Set Optimizer | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 6 | Hybrid | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 8 | Top-N qualité | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| 8 | Top-N probabilité | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| 8 | Pivot | 1/2 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 |
| 8 | Diversification | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| 8 | Set Optimizer | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| 8 | Hybrid | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| 10 | Top-N qualité | 0/2 | 1/2 | 1/2 | 1/2 | 1/2 | 1/2 |
| 10 | Top-N probabilité | 0/2 | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| 10 | Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 10 | Diversification | 0/2 | 1/2 | 1/2 | 1/2 | 1/2 | 1/2 |
| 10 | Set Optimizer | 0/2 | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| 10 | Hybrid | 0/2 | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| 15 | Top-N qualité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 15 | Top-N probabilité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 15 | Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 15 | Diversification | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 15 | Set Optimizer | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 15 | Hybrid | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Top-N qualité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Top-N probabilité | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Diversification | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Set Optimizer | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 20 | Hybrid | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| 30 | Top-N qualité | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 |
| 30 | Top-N probabilité | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 |
| 30 | Pivot | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 |
| 30 | Diversification | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 |
| 30 | Set Optimizer | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 |
| 30 | Hybrid | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 | 0/1 |

### Ablations et forme hors échantillon

#### 4 matchs

| Variante | Dates | Meilleur moyen | 100 % obs. | 90 % obs. | 80 % obs. | 100 % modèle | Stabilité |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ablation · probability | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 76,402 % | 100,000 % |
| Ablation · dc | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 76,402 % | 100,000 % |
| Ablation · risk | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 76,402 % | 100,000 % |
| Ablation · diversity | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 76,129 % | 100,000 % |
| Ablation · portfolio | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 74,807 % | 100,000 % |
| Ablation · all | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 74,807 % | 100,000 % |
| Source · market | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 74,807 % | 100,000 % |
| Source · form | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 74,304 % | 100,000 % |
| Source · hybrid | 2 | 4,00 | 100,000 % | 100,000 % | 100,000 % | 74,807 % | 100,000 % |

#### 20 matchs

| Variante | Dates | Meilleur moyen | 100 % obs. | 90 % obs. | 80 % obs. | 100 % modèle | Stabilité |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ablation · probability | 2 | 16,50 | 0,000 % | 50,000 % | 50,000 % | 1,340 % | 100,000 % |
| Ablation · dc | 2 | 16,50 | 0,000 % | 50,000 % | 50,000 % | 1,338 % | 100,000 % |
| Ablation · risk | 2 | 16,50 | 0,000 % | 50,000 % | 50,000 % | 1,340 % | 100,000 % |
| Ablation · diversity | 2 | 17,50 | 0,000 % | 50,000 % | 100,000 % | 1,304 % | 100,000 % |
| Ablation · portfolio | 2 | 17,00 | 0,000 % | 50,000 % | 100,000 % | 1,333 % | 100,000 % |
| Ablation · all | 2 | 17,50 | 0,000 % | 50,000 % | 100,000 % | 1,279 % | 100,000 % |
| Source · market | 2 | 17,50 | 0,000 % | 50,000 % | 100,000 % | 1,279 % | 100,000 % |
| Source · form | 2 | 17,50 | 0,000 % | 50,000 % | 100,000 % | 1,281 % | 100,000 % |
| Source · hybrid | 2 | 17,50 | 0,000 % | 50,000 % | 100,000 % | 1,279 % | 100,000 % |

### Sélection, exclusions et coût d’ajout

**2024-09-28** · 4 échanges par rapport à Top-N.

- Entrées dans Set Optimizer · Watford – Sunderland, Doncaster – Chesterfield, Cheltenham – Fleetwood Town, Stevenage – Charlton.
- Sorties de Top-N · Carlisle – Grimsby, Oxford – Burnley, Wigan – Exeter, Brentford – West Ham.

| Rang | Exclu | Qualité | Meilleur remplacement forcé | DeltaSetScore |
| --- | --- | --- | --- | --- |
| 13 | Carlisle – Grimsby | 0,4730 | Bromley – Milton Keynes Dons | -0,00002 |
| 18 | Oxford – Burnley | 0,4613 | Bristol Rvs – Wycombe | -0,00083 |
| 19 | Wigan – Exeter | 0,4576 | Bromley – Milton Keynes Dons | -0,00084 |
| 20 | Brentford – West Ham | 0,4575 | Bristol Rvs – Wycombe | -0,00209 |
| 22 | Gillingham – Barrow | 0,4468 | Bromley – Milton Keynes Dons | -0,00157 |

| Taille | Score collectif | Variation précédente |
| --- | --- | --- |
| 4 | 0,88284 | — |
| 5 | 0,85768 | -0,02517 |
| 6 | 0,83360 | -0,02408 |
| 8 | 0,79850 | -0,03510 |
| 10 | 0,78064 | -0,01786 |
| 15 | 0,72639 | -0,05425 |
| 20 | 0,69446 | -0,03192 |

**2024-10-05** · 3 échanges par rapport à Top-N.

- Entrées dans Set Optimizer · Mansfield – Blackpool, Swansea – Stoke, Burton – Bristol Rvs.
- Sorties de Top-N · Watford – Middlesbrough, Colchester – Carlisle, Rotherham – Reading.

| Rang | Exclu | Qualité | Meilleur remplacement forcé | DeltaSetScore |
| --- | --- | --- | --- | --- |
| 16 | Watford – Middlesbrough | 0,4825 | Sheffield United – Luton | -0,00039 |
| 19 | Colchester – Carlisle | 0,4725 | Stockport – Wigan | -0,00036 |
| 20 | Rotherham – Reading | 0,4705 | Stockport – Wigan | -0,00056 |
| 21 | Accrington – Morecambe | 0,4598 | Stockport – Wigan | -0,00102 |
| 22 | Lincoln – Leyton Orient | 0,4521 | Stockport – Wigan | -0,00178 |

| Taille | Score collectif | Variation précédente |
| --- | --- | --- |
| 4 | 0,89815 | — |
| 5 | 0,89620 | -0,00195 |
| 6 | 0,87151 | -0,02469 |
| 8 | 0,83070 | -0,04081 |
| 10 | 0,81691 | -0,01379 |
| 15 | 0,75226 | -0,06465 |
| 20 | 0,72114 | -0,03112 |
| 30 | 0,66656 | -0,05458 |

### Lecture et recommandations

- À 4 matchs et 4 tickets, les stratégies enregistrent des portefeuilles parfaits sur les deux dates de test. Le corpus ne les départage pas et le test porte sur des pools de 29 et 31 matchs.
- À 20 matchs et 4 tickets, Set Optimizer améliore le meilleur score moyen de Top-N qualité de 16,5 à 17,5. Le moteur actuel atteint 18,5 et 18/20 sur les deux dates. Les versions comparées ont zéro 20/20.
- Avec 15 matchs et 4 tickets, le moteur actuel atteint au moins un 15/15 sur une date de test sur deux. Set Optimizer et Hybrid restent à zéro. À 20 matchs, Set Optimizer atteint 18/20 une fois contre deux pour le moteur actuel.
- Une double chance couverte reste un résultat différent d’un 1X2 exact. À 20 matchs, Set Optimizer joue 152 DC sur 160 sélections. Les comparaisons 1X2/DC sont descriptives et dépendent du mélange de marchés.
- La forme seule, le marché et l’hybride montrent les mêmes fréquences observées aux deux longueurs testées. Conserver le marché pour la sélection V13.
- Les échanges avec un faible DeltaSetScore signalent plusieurs ensembles proches. La stabilité locale et les deux jours hors échantillon ne suffisent pas à mesurer la robustesse sur plusieurs saisons ou à isoler l’effet d’un match.
- Conserver V13 comme expérience. La décision de remplacer le moteur exige davantage de journées simultanées avec des cotes horodatées, dont des pools réels de 40 matchs.

Reproduction avec les archives intégrées via `node scripts/bench-v13.mjs rapport-v13.json`.
