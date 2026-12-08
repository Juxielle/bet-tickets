# V14 · Perfect Ticket Gap Analyzer

## Deux pipelines

**Avant match.** V14 expérimental part d’un portefeuille produit par Current. Les tickets sont évalués avec leurs cotes et leurs scénarios admissibles. Pour chaque match, V14 compte séparément les marchés joués et le nombre de tickets qui couvrent chaque issue 1X2. Top 1, Top 2 et Top 3 désignent ces issues dans l’ordre de probabilité. Une double chance contribue à la couverture de deux issues. Son apport est la masse nouvelle couverte, après déduction de la masse perdue en retirant la sélection remplacée. L’optimiseur écarte le passage de l’exact à la double chance quand cet apport net est nul ou négatif.

La criticité combine l’exposition au match avec 35 % d’incertitude, 35 % de risque moyen des sélections jouées et 30 % de masse admissible non couverte parmi les deux premières issues. Le Portfolio Gap est la moyenne par match de cette masse manquante. La couverture DC utilise l’union des issues couvertes par les doubles chances jouées sur chaque match. La similarité est le Jaccard moyen des couples match–marché. La concentration mesure la probabilité que plusieurs tickets échouent sur un même résultat.

V14-H utilise la probabilité exacte du parfait sous l’hypothèse d’indépendance entre rencontres, en partageant une seule issue par match entre tous les tickets. Elle reçoit par défaut le poids 1, suivi du Top 2 (0,10), de la couverture DC (0,06), du gap (−0,12), de la masse manquante pondérée par la criticité (−0,10), des hits attendus par match (0,025), de la concentration (−0,06) et de la similarité (−0,035). Les poids sont réglables dans le backtest. La recherche évalue les meilleurs remplacements admissibles en deux passes, avec conservation des verrous et validation de toutes les contraintes du ticket modifié.

**Après match.** V14 lit les résultats définitifs et examine le meilleur ticket et chaque ticket à une erreur. Pour chaque échec, il affiche l’issue, sa probabilité et son rang avant match, la meilleure double chance admissible, la couverture ailleurs, la criticité et un score de corrigeabilité. Ce score combine la probabilité de l’issue (35 %), son appartenance au Top 2 (20 %), la probabilité couverte par la meilleure DC disponible (25 %) et l’existence d’une couverture ailleurs (20 %). Le diagnostic peut associer plusieurs causes par erreur. Les causes de sélection, de diversification et d’issue très improbable sont des signaux explicables, sans attribution causale.

Le test de correction essaie exactement un, deux puis trois changements admissibles, avec les verrous et contraintes en vigueur. Il le fait d’abord avec les marchés déjà joués dans les autres tickets, puis avec l’ensemble des marchés cotés et admissibles. Quand aucune correction ne passe, l’interface indique « au-delà de 3 ou impossible ». La correction est exclusivement rétrospective et ne modifie aucun ticket.

## Protocole

Le backtest rejoue 32 configurations sur les journées de septembre et octobre 2024. Pour la longueur prioritaire de dix matchs, il compare 1, 2, 4, 6, 10 et 20 tickets. Des contrôles à huit et douze matchs utilisent quatre tickets. Les premières dates servent à former les profils et les dernières à l’évaluation. Les profils V14-G peuvent exploiter uniquement des portefeuilles antérieurs dont tous les résultats étaient disponibles avant le début de la journée. Le score compare les caractéristiques des portefeuilles gagnants et des autres. Quand un profil ne fournit aucun contraste, les variantes gardent une base pré-match. Les issues de la journée en cours sont consultées après la génération de tous les portefeuilles comparés.

Current, Pivot, Progressive 4, V12 Global, V12.1 et V13 constituent les références. Les baselines utilisent soit un tirage reproductible de matchs et marchés admissibles, soit exclusivement les favoris avec plusieurs ensembles de matchs. V14-A cible les matchs critiques à partir de leurs cotes. B ajoute le Top 2, C la DC, D le gap, E combine Top 2 et DC, F ajoute le gap, G réutilise les profils historiques et H active l’objectif complet. Les modes Precision, Top2, DC et Hybrid et les sept transferts sont testés séparément. Precision ajoute un poids de 0,10 à la couverture du Top 1. Le taux parfait observé est le nombre de journées où au moins un ticket est parfait divisé par les journées évaluées. Les autres seuils modélisés utilisent 512 simulations par portefeuille.

Les archives comptent quatre journées et au plus 32 matchs simultanés. Les résultats signalés dans la demande concernent les générations de l’utilisateur. Le diagnostic de ces portefeuilles est accessible dans Résultats dès que les issues ont été renseignées. Le rapport numérique ci-dessous utilise les archives intégrées.

Reproduction via `node scripts/bench-v14.mjs rapport-v14.json`.

## Résultats

Le parfait est la métrique de décision. Chaque seuil donne le taux observé / la probabilité du modèle. La part à une erreur rapporte les tickets à N−1 aux tickets générés. Les distances sont données par journée. « >3 ou impossible » signale l’absence de correction admissible dans la fenêtre explorée.

### 8 matchs et 4 tickets · Modèles

| Modèle | Jours | 8+ | 7+ | 6+ | 5+ | Meilleur moyen | Distance | À une erreur | Top 2 | DC | Gap | Similarité |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 50,0 % / 33,9 % | 100,0 % / 84,6 % | 100,0 % / 98,7 % | 100,0 % / 100,0 % | 7,50 | 1 · 0 | 37,5 % | 86,5 % | 76,7 % | 3,8 % | 0,6 % |
| V13 | 2 | 50,0 % / 36,0 % | 100,0 % / 76,5 % | 100,0 % / 94,8 % | 100,0 % / 99,5 % | 7,50 | 0 · 1 | 50,0 % | 87,5 % | 79,5 % | 1,6 % | 68,9 % |
| Baseline Random | 2 | 0,0 % / 1,1 % | 0,0 % / 12,7 % | 0,0 % / 45,9 % | 100,0 % / 85,1 % | 5,00 | 3 · 3 | 0,0 % | 53,3 % | 38,9 % | 31,0 % | 4,4 % |
| Baseline Top1 | 2 | 0,0 % / 3,8 % | 50,0 % / 19,2 % | 50,0 % / 46,8 % | 100,0 % / 76,5 % | 6,00 | 1 · 3 | 25,0 % | 0,0 % | 0,0 % | 22,6 % | 77,8 % |
| V14-H | 2 | 50,0 % / 34,4 % | 100,0 % / 84,6 % | 100,0 % / 99,0 % | 100,0 % / 99,9 % | 7,50 | 1 · 0 | 37,5 % | 92,3 % | 76,8 % | 2,1 % | 0,6 % |

### 10 matchs et 4 tickets · Modèles

| Modèle | Jours | 10+ | 9+ | 8+ | 7+ | Meilleur moyen | Distance | À une erreur | Top 2 | DC | Gap | Similarité |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 50,0 % / 24,5 % | 100,0 % / 72,6 % | 100,0 % / 96,5 % | 100,0 % / 99,9 % | 9,50 | 0 · 1 | 12,5 % | 91,2 % | 82,2 % | 2,5 % | 1,8 % |
| Pivot | 2 | 0,0 % / 14,3 % | 0,0 % / 52,7 % | 100,0 % / 86,0 % | 100,0 % / 97,7 % | 8,00 | 2 · 2 | 0,0 % | 60,7 % | 49,8 % | 10,6 % | 5,3 % |
| Progressive | 2 | 50,0 % / 27,6 % | 100,0 % / 73,0 % | 100,0 % / 94,9 % | 100,0 % / 99,6 % | 9,50 | 1 · 0 | 37,5 % | 97,6 % | 82,7 % | 0,6 % | 13,1 % |
| V12 | 2 | 0,0 % / 27,1 % | 100,0 % / 69,1 % | 100,0 % / 93,0 % | 100,0 % / 98,9 % | 9,00 | 1 · 1 | 50,0 % | 100,0 % | 83,9 % | 0,0 % | 22,6 % |
| V12.1 | 2 | 50,0 % / 28,2 % | 100,0 % / 72,3 % | 100,0 % / 94,8 % | 100,0 % / 99,7 % | 9,50 | 0 · 1 | 50,0 % | 100,0 % | 86,6 % | 0,0 % | 15,3 % |
| V13 | 2 | 50,0 % / 21,8 % | 100,0 % / 57,1 % | 100,0 % / 83,7 % | 100,0 % / 96,4 % | 9,50 | 0 · 1 | 50,0 % | 90,0 % | 79,3 % | 1,3 % | 74,2 % |
| Baseline Random | 2 | 0,0 % / 0,1 % | 0,0 % / 1,7 % | 0,0 % / 9,4 % | 0,0 % / 33,0 % | 6,00 | >3 ou impossible · >3 ou impossible | 0,0 % | 60,4 % | 37,6 % | 31,7 % | 2,2 % |
| Baseline Top1 | 2 | 0,0 % / 1,1 % | 0,0 % / 7,8 % | 50,0 % / 25,2 % | 50,0 % / 48,1 % | 7,00 | 2 · >3 ou impossible | 0,0 % | 0,0 % | 0,0 % | 23,2 % | 81,8 % |
| V14-H | 2 | 50,0 % / 24,9 % | 50,0 % / 73,8 % | 100,0 % / 97,0 % | 100,0 % / 99,9 % | 9,00 | 0 · 2 | 0,0 % | 96,6 % | 82,3 % | 0,9 % | 1,8 % |

### 10 matchs et 4 tickets · Ablations

| Modèle | Jours | 10+ | 9+ | 8+ | 7+ | Meilleur moyen | Distance | À une erreur | Top 2 | DC | Gap | Similarité |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| V14-A | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| V14-B | 2 | 50,0 % / 25,1 % | 100,0 % / 73,8 % | 100,0 % / 96,4 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 94,8 % | 81,8 % | 1,4 % | 2,7 % |
| V14-C | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| V14-D | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| V14-E | 2 | 50,0 % / 25,1 % | 100,0 % / 73,8 % | 100,0 % / 96,4 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 94,8 % | 81,8 % | 1,4 % | 2,7 % |
| V14-F | 2 | 50,0 % / 24,9 % | 50,0 % / 73,4 % | 100,0 % / 96,6 % | 100,0 % / 99,8 % | 9,00 | 0 · 2 | 0,0 % | 96,6 % | 82,0 % | 0,9 % | 2,2 % |
| V14-G | 2 | 50,0 % / 25,7 % | 100,0 % / 67,4 % | 100,0 % / 90,4 % | 100,0 % / 98,0 % | 9,50 | 0 · 1 | 37,5 % | 88,1 % | 80,6 % | 2,6 % | 32,5 % |

### 10 matchs et 4 tickets · Allocations

| Modèle | Jours | 10+ | 9+ | 8+ | 7+ | Meilleur moyen | Distance | À une erreur | Top 2 | DC | Gap | Similarité |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Precision | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| Top2 | 2 | 50,0 % / 25,1 % | 100,0 % / 73,8 % | 100,0 % / 96,4 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 94,8 % | 81,8 % | 1,4 % | 2,7 % |
| DC | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| Hybrid | 2 | 50,0 % / 24,9 % | 50,0 % / 73,8 % | 100,0 % / 97,0 % | 100,0 % / 99,9 % | 9,00 | 0 · 2 | 0,0 % | 96,6 % | 82,3 % | 0,9 % | 1,8 % |

### 10 matchs et 4 tickets · Transferts

| Modèle | Jours | 10+ | 9+ | 8+ | 7+ | Meilleur moyen | Distance | À une erreur | Top 2 | DC | Gap | Similarité |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Transfert · top2 | 2 | 50,0 % / 25,1 % | 100,0 % / 73,8 % | 100,0 % / 96,4 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 94,8 % | 81,8 % | 1,4 % | 2,7 % |
| Transfert · dc | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| Transfert · gap | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| Transfert · concentration | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| Transfert · selection | 2 | 0,0 % / 26,8 % | 100,0 % / 72,6 % | 100,0 % / 94,4 % | 100,0 % / 99,6 % | 9,00 | 1 · 1 | 37,5 % | 95,0 % | 94,7 % | 0,6 % | 24,7 % |
| Transfert · pivot | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |
| Transfert · similarity | 2 | 50,0 % / 25,4 % | 100,0 % / 72,7 % | 100,0 % / 96,2 % | 100,0 % / 99,8 % | 9,50 | 0 · 1 | 25,0 % | 91,2 % | 81,5 % | 2,5 % | 3,2 % |

### 12 matchs et 4 tickets · Modèles

| Modèle | Jours | 12+ | 11+ | 10+ | 9+ | Meilleur moyen | Distance | À une erreur | Top 2 | DC | Gap | Similarité |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 50,0 % / 15,3 % | 50,0 % / 57,6 % | 100,0 % / 89,3 % | 100,0 % / 98,4 % | 11,00 | 0 · 2 | 12,5 % | 93,1 % | 85,1 % | 2,1 % | 4,9 % |
| V13 | 2 | 50,0 % / 12,8 % | 100,0 % / 41,3 % | 100,0 % / 72,8 % | 100,0 % / 90,9 % | 11,50 | 0 · 1 | 37,5 % | 91,7 % | 78,8 % | 1,1 % | 78,0 % |
| Baseline Random | 2 | 0,0 % / 0,0 % | 0,0 % / 0,3 % | 0,0 % / 5,0 % | 0,0 % / 22,7 % | 7,00 | >3 ou impossible · >3 ou impossible | 0,0 % | 59,0 % | 46,3 % | 25,1 % | 4,2 % |
| Baseline Top1 | 2 | 0,0 % / 0,3 % | 0,0 % / 2,1 % | 0,0 % / 11,0 % | 50,0 % / 27,5 % | 7,50 | 3 · >3 ou impossible | 0,0 % | 0,0 % | 0,0 % | 23,7 % | 84,6 % |
| V14-H | 2 | 50,0 % / 15,5 % | 50,0 % / 57,5 % | 100,0 % / 91,0 % | 100,0 % / 98,8 % | 11,00 | 0 · 2 | 12,5 % | 100,0 % | 85,2 % | 0,0 % | 4,9 % |

### Dix matchs · Journées avec au moins un parfait · Validation

| Modèle | 1 | 2 | 4 | 6 | 10 | 20 |
| --- | --- | --- | --- | --- | --- | --- |
| Current | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Pivot | 0/2 | 0/2 | 0/2 | 1/2 | 0/2 | 2/2 |
| Progressive | 0/2 | 0/2 | 1/2 | 1/2 | 1/2 | 1/2 |
| V12 | 0/2 | 0/2 | 1/2 | 0/2 | 1/2 | 1/1 |
| V12.1 | 0/2 | 0/2 | 1/2 | 1/2 | 1/2 | 1/1 |
| V13 | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Baseline Random | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| Baseline Top1 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| V14-H | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| V14-A | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| V14-B | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| V14-C | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| V14-D | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| V14-E | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| V14-F | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| V14-G | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Precision | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Top2 | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| DC | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Hybrid | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Transfert · top2 | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Transfert · dc | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Transfert · gap | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Transfert · concentration | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Transfert · selection | 0/2 | 1/2 | 1/2 | 0/2 | 1/2 | 1/2 |
| Transfert · pivot | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |
| Transfert · similarity | 0/2 | 0/2 | 0/2 | 0/2 | 1/2 | 1/2 |

### Dix matchs · Journées avec au moins un parfait · Test

| Modèle | 1 | 2 | 4 | 6 | 10 | 20 |
| --- | --- | --- | --- | --- | --- | --- |
| Current | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Pivot | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| Progressive | 0/2 | 2/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| V12 | 0/2 | 0/2 | 0/2 | 1/2 | 2/2 | 2/2 |
| V12.1 | 0/2 | 0/2 | 1/2 | 2/2 | 2/2 | 2/2 |
| V13 | 0/2 | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Baseline Random | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| Baseline Top1 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| V14-H | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| V14-A | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| V14-B | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| V14-C | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| V14-D | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| V14-E | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| V14-F | 0/2 | 0/2 | 1/2 | 1/2 | 1/2 | 2/2 |
| V14-G | 0/2 | 1/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Precision | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Top2 | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| DC | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Hybrid | 0/2 | 0/2 | 1/2 | 1/2 | 1/2 | 2/2 |
| Transfert · top2 | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Transfert · dc | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Transfert · gap | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Transfert · concentration | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Transfert · selection | 0/2 | 0/2 | 0/2 | 0/2 | 2/2 | 0/2 |
| Transfert · pivot | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |
| Transfert · similarity | 0/2 | 0/2 | 1/2 | 1/2 | 2/2 | 2/2 |

### Détail des journées de test · Dix matchs, quatre tickets

**2024-09-28** · 29 matchs simultanés.

| Modèle | Meilleur ticket /10 | Correction portefeuille / marchés | Diagnostic du meilleur ticket | Top 2 | DC | Profil historique |
| --- | --- | --- | --- | --- | --- | --- |
| Current | 10 | 0 / 0 | Toutes les issues couvertes | 96,2 % | 84,7 % | 86,3 % |
| Pivot | 8 | >3 ou impossible / 2 | Carlisle – Grimsby 1 → 2 (C, 26,7 %) · Portsmouth – Sheffield United 2 → X (D, 24,2 %) | 64,3 % | 50,9 % | 65,0 % |
| Progressive | 9 | 2 / 2 | Portsmouth – Sheffield United 2 → X (D, 24,2 %) | 100,0 % | 84,3 % | 86,4 % |
| V12 | 9 | >3 ou impossible / 1 | Bromley – Milton Keynes Dons 12 → X (C, 25,6 %) | 100,0 % | 84,9 % | 85,6 % |
| V12.1 | 10 | 0 / 0 | Toutes les issues couvertes | 100,0 % | 86,0 % | 86,6 % |
| V13 | 10 | 0 / 0 | Toutes les issues couvertes | 90,0 % | 78,0 % | 73,3 % |
| Baseline Random | 6 | >3 ou impossible / >3 ou impossible | Middlesbrough – Stoke X → 1 (B, 59,3 %) · Gillingham – Barrow X2 → 1 (D, 41,8 %) · Nott'm Forest – Fulham 1 → 2 (B, 31,8 %) · Millwall – Preston 2 → 1 (B, 48,3 %) | 59,3 % | 42,1 % | 59,8 % |
| Baseline Top1 | 8 | >3 ou impossible / 2 | Portsmouth – Sheffield United 2 → X (B, 24,2 %) · Morecambe – Notts County 2 → X (C, 23,8 %) | 0,0 % | 0,0 % | 19,1 % |
| V14-H | 10 | 0 / 0 | Toutes les issues couvertes | 100,0 % | 84,8 % | 87,6 % |

Profil disponible avant cette journée · 3 portefeuilles parfaits, 9 sans parfait.

| Caractéristique | Écart gagnants − autres |
| --- | --- |
| top2 | 10,38 points |
| dc | 9,96 points |
| gap | 2,43 points |
| concentration | 1,20 points |
| selection | 5,11 points |
| pivot | 0,00 points |
| similarity | 4,43 points |

**2024-10-05** · 31 matchs simultanés.

| Modèle | Meilleur ticket /10 | Correction portefeuille / marchés | Diagnostic du meilleur ticket | Top 2 | DC | Profil historique |
| --- | --- | --- | --- | --- | --- | --- |
| Current | 9 | >3 ou impossible / 1 | Coventry – Sheffield Weds 1X → 2 (C, 19,8 %) | 86,2 % | 79,8 % | 67,6 % |
| Pivot | 8 | >3 ou impossible / 2 | Charlton – Birmingham X2 → 1 (C, 22,2 %) · Coventry – Sheffield Weds 1X → 2 (C, 19,8 %) | 57,1 % | 48,7 % | 48,1 % |
| Progressive | 10 | 0 / 0 | Toutes les issues couvertes | 95,2 % | 81,2 % | 73,1 % |
| V12 | 9 | >3 ou impossible / 1 | Charlton – Birmingham X2 → 1 (C, 22,2 %) | 100,0 % | 82,8 % | 76,8 % |
| V12.1 | 9 | 1 / 1 | Coventry – Sheffield Weds 1X → 2 (D, 19,8 %) | 100,0 % | 87,3 % | 77,1 % |
| V13 | 9 | >3 ou impossible / 1 | Coventry – Sheffield Weds 1X → 2 (C, 19,8 %) | 90,0 % | 80,5 % | 80,3 % |
| Baseline Random | 6 | >3 ou impossible / >3 ou impossible | Milton Keynes Dons – Tranmere 1 → X (B, 24,7 %) · Rotherham – Reading X → 1 (B, 45,9 %) · Watford – Middlesbrough 2 → 1 (B, 27,2 %) · Bolton – Shrewsbury 2 → X (D, 19,8 %) | 61,5 % | 33,0 % | 40,9 % |
| Baseline Top1 | 6 | >3 ou impossible / >3 ou impossible | Bolton – Shrewsbury 1 → X (B, 19,8 %) · Swindon – Harrogate 1 → X (B, 24,0 %) · Milton Keynes Dons – Tranmere 1 → X (B, 24,7 %) · Coventry – Sheffield Weds 1 → 2 (C, 19,8 %) | 0,0 % | 0,0 % | 25,1 % |
| V14-H | 8 | 2 / 2 | Swindon – Harrogate 12 → X (D, 24,0 %) · Bolton – Shrewsbury 12 → X (D, 19,8 %) | 93,1 % | 79,9 % | 70,0 % |

Profil disponible avant cette journée · 6 portefeuilles parfaits, 12 sans parfait.

| Caractéristique | Écart gagnants − autres |
| --- | --- |
| top2 | 8,45 points |
| dc | 8,72 points |
| gap | 2,21 points |
| concentration | -1,03 points |
| selection | 2,43 points |
| pivot | 0,42 points |
| similarity | -3,55 points |

### Propriétés des gagnants et causes récurrentes

5 portefeuilles modèle × journée ont un parfait, contre 9 sans parfait. Les scores de gap, de concentration et de similarité utilisent leur complément pour comparer les profils.

| Caractéristique | Parfaits | Sans parfait | Écart |
| --- | --- | --- | --- |
| top2 | 96,3 % | 87,9 % | 8,42 points |
| dc | 82,9 % | 75,4 % | 7,49 points |
| gap | 99,2 % | 96,9 % | 2,35 points |
| concentration | 94,8 % | 96,0 % | -1,25 points |
| pivot | 100,0 % | 99,4 % | 0,56 points |
| similarity | 78,9 % | 81,9 % | -3,05 points |
| selection | 52,7 % | 53,5 % | -0,79 points |

| Cause principale | Erreurs sur les meilleurs tickets |
| --- | --- |
| C | 7 |
| D | 5 |

### Configurations impossibles ou incomplètes

| Tickets | Modèle | Erreur | Journées |
| --- | --- | --- | --- |
| 20 | V12 | Durée maximale atteinte. Aucun portefeuille complet trouvé. | 1 |
| 20 | V12.1 | Durée maximale atteinte. Aucun portefeuille complet trouvé. | 1 |

### Recommandation

- Avec quatre tickets de dix matchs, le taux parfait observé est de 50,0 % pour Current et 50,0 % pour V14-H. Le taux 9+ passe de 100,0 % à 50,0 %.
- À 8 matchs, le taux parfait observé passe de 50,0 % à 50,0 % sur 2 dates de test.
- À 12 matchs, le taux parfait observé passe de 50,0 % à 50,0 % sur 2 dates de test.
- Les portefeuilles parfaits de cet essai couvrent davantage le Top 2 et les doubles chances. Parmi les erreurs des meilleurs tickets, la double chance absente et la mauvaise répartition sont les diagnostics les plus fréquents. Les ablations Top 2 et DC prises isolément n’augmentent pas le taux de 10/10 avec quatre tickets.
- Garder la matrice de couverture et les deux distances de correction pour expliquer les 9/10. Ces mesures distinguent un scénario absent d’une combinaison de scénarios déjà présents.
- Maintenir les poids et les transferts en expérimentation. Les caractéristiques communes et les différences entre ablations servent à formuler des hypothèses. Quatre journées, dont deux hors échantillon, ne permettent pas d’isoler une cause stable ou de généraliser à de nouveaux pools.
- Conserver le moteur par défaut. Le transfert de sélection restreint Current aux matchs retenus par V13. Le scénario et l’allocation restent ceux de Current.
