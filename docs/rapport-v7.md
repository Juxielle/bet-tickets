# V7 · Diagnostic du 9/10

Le rejeu de référence Multi-Market produit un **10/10**, un **9/10**, sept **8/10** et trois tickets en dessous. Le seul ticket à 9/10 manque le nul d’**Oxford–Burnley**. La variante qui renforce la couverture des matchs ouverts à nombre de doubles chances constant ne confirme pas de gain à 10 matchs sur les dates de test. Elle reste accessible dans le benchmark V7.

## Protocole

Les archives intégrées contiennent 160 matchs sur quatre journées. Le benchmark prend, pour chaque journée, le plus grand groupe partageant le pays et l’heure de coup d’envoi. Ces groupes contiennent 30, 32, 29 et 31 matchs. Pour chaque taille, toutes les stratégies reçoivent les mêmes premiers matchs du groupe dans l’ordre de l’archive, trois tickets, la même graine et le même niveau de calcul. Les issues sont jointes après génération. Les cotes de clôture des archives permettent un rejeu historique.

Les 14 et 21 septembre 2024 servent à sélectionner une stratégie sur la moyenne du meilleur ticket par série de 10 matchs, avec la moyenne par ticket comme départage. Les 28 septembre et 5 octobre sont réservés au test chronologique. Les probabilités de marché sont calculées directement à partir des cotes pré-match. Aucun ajustement probabiliste n’est appris sur ces dates. Les résultats du test sont descriptifs, avec deux journées indépendantes au maximum par longueur. Les tickets d’une même journée partagent les mêmes issues.

Reproduction avec `node scripts/bench-ceiling.mjs rapport-v7.json`. Le JSON contient les matrices, les classements, les fréquences, les traces et les scores de toutes les stratégies. Le panneau **Backtesting → V7 · Diagnostic du dernier match** accepte aussi les portefeuilles enregistrés dans le navigateur. Les mesures ci-dessous portent sur les archives intégrées.

## Match qui sépare le 9/10 du 10/10

Le 28 septembre, le premier ticket choisit **12** pour Oxford–Burnley. Le réel est **X**, à **26,87 %**, troisième issue exacte. Le premier marché coté qui couvre le nul est **X2**, deuxième au score, avec une cote de 1,29 et une probabilité de couverture de **70,91 %**. Deux tickets prennent 12 et le troisième prend X2. Les remplacements par X2, 1X ou X sont faisables pour le premier ticket à contraintes constantes. Le score de 12 dépasse celui de X2 de 0,12. La trace montre que les deux marchés ont été proposés et retenus dans des branches du Beam. Elle enregistre aussi des rejets en recherche locale. Cette trace agrégée ne permet pas d’attribuer le choix final à Beam, Pivot ou à une opération d’optimisation précise.

| Rang | Marché | Probabilité de couverture | Cote | Score | Couvre le nul |
|---:|---|---:|---:|---:|---|
| 1 | 12 | 73,13 % | 1,29 | 2,222 | Non |
| 2 | X2 | 70,91 % | 1,29 | 2,101 | Oui |
| 3 | 1X | 55,96 % | 1,81 | 1,772 | Oui |
| 4 | 2 | 44,04 % | 2,16 | 1,388 | Non |
| 5 | 1 | 29,09 % | 3,27 | 1,005 | Non |
| 6 | X | 26,87 % | 3,54 | 0,929 | Oui |

| Ticket | Everton | Forest | Brentford | Oxford | Millwall | Hull | Chelsea | Middlesbrough | Leeds | Arsenal | Hits |
|---|---|---|---|---|---|---|---|---|---|---|---:|
| 1 | ✓ 1X | ✓ X2 | ✓ X2 | ✗ 12 | ✓ 1X | ✓ 1X | ✓ 1X | ✓ 1X | ✓ 1X | ✓ 1 | 9 |
| 2 | ✗ X2 | ✗ 1X | ✓ 1X | ✓ X2 | ✓ 12 | ✓ 12 | ✓ 12 | ✓ 12 | ✓ 12 | ✓ 1 | 8 |
| 3 | ✓ 12 | ✓ 12 | ✗ 12 | ✗ 12 | ✓ 1X | ✓ 1X | ✓ 1X | ✓ 1 | ✓ 1X | ✓ 1 | 8 |

## Toutes les erreurs de la référence à 10 matchs

Chaque entrée indique l’issue réelle, son rang 1X2, sa probabilité et le nombre d’erreurs sur trois tickets.

| Série | Scores | Matchs manqués |
|---|---|---|
| 14 septembre | 5, 6, 7 | Fulham–West Ham (X, 3, 28,32 %, 1) · Blackburn–Bristol City (1, 1, 41,72 %, 1) · Sheffield Wednesday–QPR (X, 3, 28,04 %, 2) · Derby–Cardiff (1, 1, 42,09 %, 1) · Plymouth–Sunderland (1, 3, 19,12 %, 2) · Crystal Palace–Leicester (X, 2, 24,16 %, 1) · Middlesbrough–Preston (X, 2, 21,52 %, 1) · Brighton–Ipswich (X, 2, 20,40 %, 1) · Liverpool–Nottingham Forest (2, 3, 7,98 %, 2) |
| 21 septembre | 10, 8, 8 | Fulham–Newcastle (1, 2, 33,30 %, 1) · Southampton–Ipswich (X, 3, 27,96 %, 1) · Leicester–Everton (X, 2, 27,48 %, 1) · Coventry–Swansea (2, 3, 24,84 %, 1) |
| 28 septembre | 9, 8, 8 | Everton–Crystal Palace (1, 2, 34,95 %, 1) · Nottingham Forest–Fulham (2, 2, 31,76 %, 1) · Brentford–West Ham (X, 3, 26,91 %, 1) · Oxford–Burnley (X, 3, 26,87 %, 2) |
| 5 octobre | 8, 8, 8 | Swansea–Stoke (X, 3, 27,39 %, 1) · Plymouth–Blackburn (1, 2, 30,41 %, 1) · Derby–QPR (1, 1, 42,23 %, 1) · Leicester–Bournemouth (1, 2, 27,48 %, 1) · Coventry–Sheffield Wednesday (2, 3, 19,75 %, 2) |

Parmi les 40 matchs, l’issue exacte est première 21 fois (52,5 %) et dans les deux premières 30 fois (75 %). L’oracle sur les marchés couvrants est de **72,5 % en Top-1**, **97,5 % en Top-2** et **100 % de Top-3 à Top-6**. Le chevauchement des couvertures contribue à ces valeurs. Sur Liverpool–Nottingham Forest, la victoire extérieure est au rang 3 avec 7,98 %. Elle illustre un échec très différent du nul d’Oxford.

Sur les **27 sélections manquées**, les règles descriptives signalent 14 écarts de prévision (51,9 %), 8 de diversification (29,6 %), 3 de construction ou contraintes (11,1 %) et 2 issues de faible probabilité (7,4 %). Classement général, classement des doubles chances et cotes manquantes ne sont pas les catégories principales d’une erreur dans ce lot. Ces étiquettes sont une attribution opérationnelle, sans identification causale. Le coefficient phi affiché dans le panneau décrit les co-erreurs par paire et repose ici sur trois tickets par série.

## Comparaison hors échantillon

Les taux sont les fréquences observées par ticket. Pour 10 matchs, les seuils sont 8+, 9+ et 10/10. Pour 20 et 30 matchs, ils sont proportionnels. Le portefeuille équilibré préserve les sélections sur les matchs stables et le nombre maximal de doubles par ticket de départ. Il combine hits attendus, trois seuils, masse de scénarios ouverts non couverte et pénalité de concentration. Les seuils du modèle supposent l’indépendance des matchs. MAX HIT 10 optimise le produit des probabilités du meilleur ticket, sous les contraintes existantes.

| Matchs | Variante | Tickets | Attendu | Moyenne | Médiane | Max. | ≥80 % | ≥90 % | 100 % |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | Multi-Market | 6 | 7,44 | 8,17 | 8 | 9 | 100 % | 16,7 % | 0 % |
| 10 | 1X2 | 6 | 4,53 | 5,17 | 5 | 7 | 0 % | 0 % | 0 % |
| 10 | Hybrid · sélection validation | 6 | 6,74 | 7,67 | 7,5 | 9 | 50 % | 33,3 % | 0 % |
| 10 | MAX HIT 10 | 6 | 7,44 | 8,17 | 8 | 9 | 100 % | 16,7 % | 0 % |
| 10 | Portefeuille équilibré | 6 | 7,59 | 7,83 | 8 | 8 | 83,3 % | 0 % | 0 % |
| 20 | Multi-Market | 6 | 14,75 | 15,67 | 16 | 18 | 66,7 % | 16,7 % | 0 % |
| 20 | 1X2 | 6 | 9,72 | 10,50 | 10,5 | 13 | 0 % | 0 % | 0 % |
| 20 | Hybrid | 6 | 14,97 | 15,67 | 16,5 | 17 | 66,7 % | 0 % | 0 % |
| 20 | Portefeuille équilibré | 6 | 15,07 | 15,83 | 16,5 | 18 | 66,7 % | 16,7 % | 0 % |
| 30 | Multi-Market | 3 | 22,05 | 23,00 | 24 | 26 | 66,7 % | 0 % | 0 % |
| 30 | 1X2 | 3 | 14,65 | 14,00 | 13 | 16 | 0 % | 0 % | 0 % |
| 30 | Hybrid | 3 | 22,29 | 22,67 | 24 | 25 | 66,7 % | 0 % | 0 % |
| 30 | Portefeuille équilibré | 3 | 22,53 | 23,33 | 25 | 26 | 66,7 % | 0 % | 0 % |
| 40 | Toutes | 0 | — | — | — | — | — | — | — |
| 50 | Toutes | 0 | — | — | — | — | — | — | — |

Les objectifs Expected Hits et P(90 %+) donnent ici les mêmes scores observés en test. Leur gain brut atteint +1,67 à 20 matchs et +3,67 à 30 matchs, sur une seule journée pour cette dernière longueur. À 10 matchs, leurs résultats sont identiques à la référence. À cette longueur, Pivot, Max Hit, Robust, Multi-Market, Portfolio Optimizer et MAX HIT 10 culminent à 9. Hybrid donne un meilleur ticket moyen de 9 par journée contre 8,5 pour Multi-Market, mais sa moyenne par ticket est inférieure de 0,50. Le contraste entre seuils et moyenne, la baisse du portefeuille équilibré à 10 matchs et le faible nombre de dates ne justifient pas un changement du moteur de production.

## Gain des doubles chances

La comparaison fait varier l’accès aux doubles chances dans le même moteur Multi-Market. Un remplacement est apparié par rang de ticket et identifiant de match. Un ticket amélioré est un ticket dont le total de hits dépasse celui de son correspondant 1X2. Les marchés doubles augmentent ici la couverture. Cette comparaison porte sur les hits et ne mesure pas la rentabilité des cotes plus basses.

| Matchs | Exactitude 1X2 → Multi | Doubles utilisées | Doubles correctes | Erreurs évitées | Simples corrects remplacés | Dont dégradés | Tickets améliorés |
|---:|---|---:|---:|---:|---:|---:|---:|
| 10 | 51,7 % → 81,7 % | 54 | 43 | 20 | 25 | 2 | 6/6 |
| 20 | 52,5 % → 78,3 % | 114 | 88 | 44 | 60 | 7 | 6/6 |
| 30 | 46,7 % → 76,7 % | 85 | 65 | 31 | 38 | 4 | 3/3 |
