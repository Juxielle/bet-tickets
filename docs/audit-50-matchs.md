# Diagnostic avant extension à 50 matchs

La taille est plafonnée à 30 dans le schéma et dans le formulaire historique. Les méthodes utilisent le même constructeur séquentiel. Il teste 140 assemblages gloutons par ticket et une recherche locale par échange unitaire. Le backtracking existant ne traite que les petites listes. Aucune recherche Beam n’est présente.

Avec n rencontres, k sélections et au plus m marchés par rencontre, l’espace brut est de l’ordre de C(n,k) × m^k. Sur 50 matchs imposés avec trois scénarios chacun, cela représente 3^50, avant même de comparer les tickets. Le glouton retient une seule trajectoire par échantillon. Les échanges unitaires peuvent rester bloqués quand deux changements simultanés sont nécessaires pour respecter les contraintes. La recherche locale recalcule des métriques de portefeuille après chaque modification admissible.

La simulation partage déjà une issue entre tous les marchés d’un match. Elle recompte chaque sélection séparément et ne donne que la moyenne des bonnes sélections. Les produits de probabilités ne donnent pas de mesure stable à afficher pour un événement rare. Il faut conserver leur logarithme et quantifier l’incertitude des tirages.

Un 9/10 historique ne démontre aucun plafond du modèle. Sous indépendance et à probabilité constante de 0,65 par sélection, la réussite intégrale de dix sélections vaut environ 1,35 %. L’ancien moteur maximise un compromis entre qualité, chevauchement et couverture. Les cotes peuvent aussi être mal calibrées et des contraintes peuvent imposer l’exposition à des matchs difficiles. Seuls des lots chronologiques séparés permettent d’estimer l’effet de la recherche.

L’extension conserve le parcours court et introduit une recherche Beam par familles, une composition de groupes, des voisinages multiples, des budgets mesurables et des tirages compilés par masques. Les contraintes, méthodes, verrous et mises restent les points de régression prioritaires.
