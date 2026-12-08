# Audit V13 · Sélection des matchs

Le moteur historique ne réduit pas le pool à un ensemble commun de N matchs avant de choisir les marchés.

- [calculations.ts](../src/calculations.ts) normalise les cotes 1X2 ou réutilise la prévision V10.1 disponible. Les doubles chances additionnent deux issues exactes.
- [adaptive.ts](../src/adaptive.ts) assemble la qualité, les scénarios disponibles, le favori, l’alternative et les protections cotées. [multiMarket.ts](../src/multiMarket.ts) évalue la pertinence et le prix des couvertures.
- [generator.ts](../src/generator.ts) classe les couples match–marché, applique les préférences de la méthode et utilise la couverture et l’exposition des tickets déjà retenus. Matchs pivots bonifie certaines ancres. Les candidats de chaque ticket peuvent inclure des matchs différents.
- [beam.ts](../src/beam.ts) ordonne le pool et garde plusieurs états partiels par longueur et famille. Chaque état contient des sélections match–marché. Le choix de la rencontre n’est donc pas indépendant du choix du marché.
- [optimizer.ts](../src/optimizer.ts) choisit le parcours selon la longueur et compare les portefeuilles complétés. Les tickets restent soumis aux mêmes contraintes d’exposition, d’unicité et de prix.
- [longTicketBuilder.ts](../src/longTicketBuilder.ts) étend une base courte avec de nouveaux couples match–marché, sous l’effet du portefeuille déjà construit. [portfolioLastMile.ts](../src/portfolioLastMile.ts) ajoute un raffinement par substitutions et échanges globaux.

Un Top-N fixe permet de tester le rôle du choix des matchs en gardant le même allocateur. V13 ajoute une recherche sur les ensembles de matchs avant de créer la matrice de scénarios puis les tickets. Les archives offrent quatre pools simultanés de 30, 32, 29 et 31 matchs. Regrouper les coups d’envoi de toute une journée ne prouverait pas que toutes les cotes archivées étaient déjà disponibles avant le premier coup d’envoi. Le cas à 40 est donc couvert par un test technique, distinct des mesures empiriques.
