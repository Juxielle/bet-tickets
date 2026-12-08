# Extension des tickets à 50 matchs

Le protocole historique décrit ici est exploratoire et antérieur au diagnostic des erreurs. Le benchmark courant impose une cohorte de matchs au même horaire dans chaque journée. Voir le [rapport du diagnostic](diagnostic-erreurs.md).

Le [diagnostic avant modification](audit-50-matchs.md) décrit la limite du schéma, l’espace combinatoire et les goulots de la génération d’origine. Il distingue le résultat historique de 9/10 évoqué dans la demande d’un plafond démontré. Pour des sélections de probabilité 0,65 sous indépendance, la réussite intégrale vaut environ 1,35 % à 10 matchs et 4,42 × 10⁻¹⁰ à 50. Ces chiffres illustrent l’effet de la longueur avec un modèle simplifié.

## Algorithmes

| Taille maximale demandée | Mode automatique |
|---|---|
| Jusqu’à 10 | Constructeur existant puis backtracking borné sur petite liste ou recherche locale, selon la méthode et les données |
| 11 à 20 | Beam Search adaptatif puis recherche locale |
| 21 à 35 | Beam Search hiérarchique puis échanges locaux |
| 36 à 50 | Beam Search hiérarchique, budget temporel plus large et mutations de plusieurs sélections |

Les vingt méthodes conservent leurs identifiants. La méthode pondérée utilise toujours la graine et privilégie les probabilités de marché. Sur les tickets longs, son ordre pondéré alimente le Beam. Le recuit simulé, le hill climbing, la recherche taboue et le grand voisinage sont disponibles dans les paramètres avancés. Les algorithmes locaux explicites s’appuient sur le Beam pour initialiser les longues séries. Le benchmark utilise les mêmes matchs, contraintes, méthode et graine.

Le Beam traite d’abord les rencontres comportant peu de marchés ou des écarts de probabilité faibles. Chaque niveau admet une sélection ou la possibilité de passer la rencontre. Il réserve des places aux différentes tailles partielles et explore cinq familles de score. Les finales sont conservées par famille, dédupliquées et reclassées sur l’objectif commun. Le réglage du nombre de candidats peut écarter un scénario admissible. L’élargir augmente le coût et peut aider sur certaines contraintes difficiles.

L’approche hiérarchique parcourt des groupes disjoints et conserve, à chaque frontière de groupe, plusieurs états selon la taille et la cote logarithmique moyenne. Les groupes se définissent par confiance, risque et incertitude, probabilités et disponibilité des marchés, ou compétition. Les états partiels cumulent leurs sélections et contraintes entre groupes. Le regroupement structure l’exploration. Le modèle de tirage des matchs reste indépendant. La recherche locale peut ensuite modifier plusieurs marchés ou échanger des sélections entre tickets, y compris entre groupes.

L’élagage vérifie la capacité restante, les favoris atteignables, les plafonds de marchés, les cotes, l’exposition et le chevauchement avant la validation du ticket complet. Un seuil facultatif de probabilité par sélection permet de refuser les marchés jugés trop fragiles. La diversification du Beam ne bonifie pas un outsider et la recherche locale longue garde une sélection plus probable si le seul remplacement proposé est un outsider inférieur. Des erreurs explicites distinguent plusieurs impossibilités immédiates de l’épuisement du budget heuristique.

## Réglages et mesures

Les modes Rapide, Normal et Approfondi utilisent par défaut 80 000, 240 000 et 650 000 évaluations. Les budgets normaux sont de 3,5 s jusqu’à 35 matchs et 5 s au-delà pour le parcours Beam. Les plafonds sont configurables. La durée est vérifiée périodiquement et la pause de simulation finale dépend du budget restant. Le temps effectif varie avec l’ordinateur et les contraintes. Le nombre de tickets reste limité à 30 par génération.

La génération conserve les mises et verrous lors des changements de méthode globaux. En présence de plusieurs tickets, l’objectif tient compte de la couverture, de la qualité, des similarités et répétitions. Cinq profils d’objectif mettent l’accent sur la réussite intégrale, l’équilibre avec la cote, la réduction du risque, la diversification ou la couverture simulée. La réussite intégrale est évaluée par la somme des logarithmes des probabilités sous indépendance. Le score d’optimisation combine plusieurs dimensions. La cote et le rendement restent des mesures distinctes.

Les compteurs indiquent les candidats proposés, les vérifications effectuées, les éliminations et les finalistes retenus. Les états Beam mesurent le maximum de candidats, frontier et finalistes présents simultanément à un niveau. Ce compteur décrit la pression mémoire du Beam. Il ne représente pas des octets.

## Simulation

Rapide utilise 1 000 tirages, Standard 5 000 et Approfondie 30 000. Le nombre de tirages et la graine restent modifiables. Le worker traite les tirages par lots, publie l’avancement et peut être annulé. Les marchés sont compilés en masques binaires et confrontés à une seule issue 1X2 par match. Les données affichent les distributions de tickets gagnants et de sélections correctes. Les intervalles Wilson à 95 % décrivent l’incertitude Monte-Carlo conditionnelle au modèle. Ils ne quantifient ni les erreurs des probabilités de marché ni les dépendances entre matchs.

## Reproduire les mesures

`npm run bench:long` utilise 60 matchs synthétiques, trois tickets, la graine 129, une chauffe et trois mesures par longueur. Le script affiche la médiane des durées, les évaluations, le maximum d’états Beam et le delta du tas JavaScript entre le début et la fin de l’exécution. Ce dernier dépend du ramasse-miettes et ne mesure pas le pic mémoire du processus.

Le même script fixe le protocole historique avant de lire les résultats. Il compare Favoris avec le glouton et le Beam hiérarchique sur les deux fenêtres du 14–21 septembre et du 28 septembre–5 octobre 2024. Les longueurs testées sont 5, 10, 15, 20, 30, 40 et 50. Les résultats par marché, la distribution des bonnes sélections et les rendements réellement saisis sont accessibles dans le backtesting. Les tickets du protocole historique ne portent aucune mise réelle.

La compilation statique demeure compatible avec Vercel. La procédure figure dans le [README](../README.md).

### Mesures sur le poste de développement

| Matchs par ticket | Temps médian | Évaluations | Pic d’états Beam | Delta de tas |
|---|---:|---:|---:|---:|
| 10 | 89 ms | 5 220 | — | 9,88 Mio |
| 20 | 269 ms | 122 133 | 263 | 8,56 Mio |
| 30 | 463 ms | 237 984 | 254 | 17,63 Mio |
| 40 | 527 ms | 237 440 | 235 | 18,09 Mio |
| 50 | 566 ms | 237 598 | 235 | 4,73 Mio |

Le parcours court précédent a été rejoué dans Chrome. Sur 30 matchs et 24 tickets de quatre sélections, le score est resté à 7,32054 avec 9 484 évaluations. La mesure ponctuelle était de 516 ms contre 561 ms lors du relevé précédent.

Les 5 000 tirages pour la série de trois tickets de 50 matchs ont pris 42 ms, compilation des sélections et agrégation comprises.

### Résultats observés

| Taille | Glouton validés | Beam hiérarchique validés | Bonnes sélections moyennes (glouton / Beam) |
|---|---:|---:|---:|
| 5 | 2/6 | 2/6 | 3,17 / 3,67 |
| 10 | 0/6 | 0/6 | 5,83 / 6,17 |
| 15 | 0/6 | 0/6 | 9,33 / 8,83 |
| 20 | 0/6 | 0/6 | 11,00 / 11,50 |
| 30 | 0/6 | 0/6 | 16,50 / 17,83 |
| 40 | 0/6 | 0/6 | 21,83 / 22,83 |
| 50 | 0/6 | 0/6 | 26,50 / 28,67 |

Chaque cellule agrège deux périodes de trois tickets. Les tickets d’une même période partagent parfois des matchs. Les écarts de bonnes sélections sont descriptifs. Les résultats disponibles sont insuffisants pour établir une hausse du taux de réussite intégrale.

Le build et les 55 tests automatisés passent. Les cas incluent les tailles de 5 à 50 matchs, les verrous, l’insuffisance des rencontres admissibles, les doublons, les plafonds et la simulation par lots. Chrome vérifie également la génération, les distributions simulées, la validation historique, la comparaison des algorithmes et le rendu sur mobile.