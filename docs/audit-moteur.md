# Diagnostic du moteur avant évolution

React et Zustand pilotent les matchs et générations locales. Le worker appelle le même moteur TypeScript que les exemples historiques. Les résultats historiques sont des scores archivés associés aux identifiants.

| Méthode existante | Critère observé |
|---|---|
| 1 Favoris | Rang 1X2 et couverture des matchs serrés |
| 2 Favoris protégés | Double chance couvrant le favori et le nul |
| 3 Scénarios alternatifs | Deux premiers rangs 1X2 |
| 4 Branches | Alternance selon le rang du ticket et du match |
| 5 Matchs pivots | Forte probabilité du favori et alternance hors pivots |
| 6 Répartition par confiance | Proportions cibles de trois groupes |
| 7 Couverture 1X2 | Rotation des marchés simples |
| 8 Couverture des doubles chances | Rotation des marchés doubles |
| 9 Couverture des nuls | Écart réduit et seuil du nul |
| 10 Scénarios globaux | Préférences favoris, nuls, surprises et prudent |
| 11 Diversification par exposition | Pénalité d’apparition |
| 12 Minimisation des chevauchements | Pénalité des matchs communs |
| 13 Diversification des scénarios | Distance minimale renforcée |
| 14 Couverture équilibrée | Seuil de plausibilité et fraîcheur renforcée |
| 15 Portefeuille optimisé | Comparaison de six assemblages séquentiels |
| 16 Hybride | Pivots, groupes, branches et profils de journée |
| 17 Aléatoire pondérée | Tirage pondéré filtré par contraintes |

Toutes utilisent les cotes comme seule information probabiliste. Les historiques servent à constater les résultats. La normalisation 1X2 et les sommes propres aux doubles chances sont justes. Le départage des égalités est stable mais arbitraire. Une cote de couverture absente reste indisponible.

Le moteur évalue surtout les ajouts à un préfixe de portefeuille. Même la méthode 15 agrège des scores dépendants de l’ordre et ne modifie plus les premiers tickets. Le bonus de fraîcheur peut favoriser les doubles chances ou ignorer la faible plausibilité d’un scénario. Les explications sont limitées au rang. Les limites d’exposition portent sur les matchs et le rapprochement sur la taille minimale. Aucun tirage conjoint ne mesure les événements de réussite.

## Plan et régressions à surveiller

1. Étendre les diagnostics de match et créer un score commun explicite.
2. Ajouter contraintes, métriques symétriques et recherche sur portefeuilles complets.
3. Simuler une issue par match et partager les tirages entre méthodes.
4. Conserver les résultats réels séparément et évaluer la calibration chronologiquement.
5. Intégrer des commandes expertes et tester les parcours.

Les anciens identifiants de méthodes, imports sans doubles chances, éditions, verrous et générations locales doivent rester lisibles. Tester également les possibilités de faux échecs dus au budget de recherche et la séparation des résultats observés des entrées de génération.
