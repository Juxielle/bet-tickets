# Audit de la méthode Matchs pivots avant V4

La méthode 5 retient les favoris 1X2 les plus probables, dans la limite du nombre ou de la proportion de pivots demandés. Le scénario principal et le deuxième scénario proviennent du classement des inverses de cotes normalisés. Le bonus est de 12 pour le favori des pivots. Hors pivots, les tickets pairs favorisent le principal et les impairs le deuxième scénario, avec bonus de 4 contre 1. Les pivots historiques jouent donc le rôle d’ancrages, tandis que les variations portent surtout sur les autres matchs. Les doubles chances restent admissibles quand elles sont cotées et autorisées, mais n’ont pas de bonus propre à cette méthode. Les scénarios interdits, l’exposition, l’unicité, les cotes totales et le chevauchement sont contrôlés par les mêmes règles que pour les autres méthodes.

| Comparaison | Signal déterminant avant V4 |
|---|---|
| Favoris | Bonus au premier rang et parfois à la double chance sur un match serré |
| Favoris protégés | Bonus à la double chance du favori et du nul |
| Branches | Alternance proportionnelle aux indices de match et de ticket |
| Couverture | Rotation des marchés simples ou doubles |
| Beam | Plusieurs familles et état partiel par taille, avec bonus de nouveauté V3 |
| Portefeuille | Qualité, diversité, chevauchement et concentration calculés sur la série |
| Hybride | Ancrages et plusieurs stratégies combinées, sans quotas pondérés par scénario |

Le 10/10 mentionné ne permet pas d’identifier un effet causal. Les mécanismes vérifiables à extraire sont l’ancrage sur les rencontres lisibles, l’alternance sur les autres rencontres, la recherche à l’échelle du portefeuille et le respect des contraintes communes. La V4 sépare les matchs stables, les pivots de couverture et les matchs pièges. Elle mesurera les effets sur les mêmes cohortes, à côté de la méthode Pivot historique et du moteur de référence. Les résultats réels restent hors du constructeur.
