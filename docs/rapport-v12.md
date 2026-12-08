# V12 · Long Ticket Builder

V12 construit un portefeuille complet à partir d’une base courte puis conserve plusieurs chemins d’extension. Il reste disponible sur demande. La génération directe demeure le réglage par défaut.

## Audit préalable et hypothèse

La première mesure a été faite sur la génération directe, avant la création de V12. Le rejeu garde le même pool simultané pour toutes les longueurs d’une journée. À quatre matchs, chaque portefeuille choisit seulement une fraction du pool. À 30 matchs, il doit en retenir presque la totalité. Ce changement limite les possibilités d’exclure un match ou d’utiliser des combinaisons différentes.

| Longueur | Réussite par sélection, direct | P(modèle, au moins un parfait) |
|---:|---:|---:|
| 4 | 84,4 % | 77,56 % |
| 5 | 85,0 % | 66,46 % |
| 6 | 85,4 % | 53,29 % |
| 7 | 80,4 % | 41,48 % |
| 8 | 81,3 % | 33,94 % |
| 10 | 81,3 % | 24,54 % |
| 12 | 82,3 % | 15,31 % |
| 15 | 82,5 % | 7,14 % |
| 20 | 78,1 % | 1,21 % |
| 25 | 73,5 % | 0,15 % |
| 30 | 73,3 % | 0,03 % |

Le premier recul visible de la réussite par sélection est de six à sept matchs. La baisse reprend entre 15 et 25. Il n’y a pas de rupture démontrée juste après quatre matchs. À 20 matchs, les quatre sélections de plus forte probabilité du ticket direct valent en moyenne 83,3 %, contre 72,7 % pour les autres sélections. À 25, les deux groupes valent 82,7 % et 71,1 %. Ces groupes sont classés après génération. Ils décrivent le profil du ticket final, sans prétendre retracer son ordre de construction.

Le produit des probabilités explique une grande partie de la baisse du parfait, même si la réussite par sélection restait constante. Les choix moins confiants et le pool disponible peuvent accroître cette baisse. Les mesures avec un ordre de construction explicite et le diagnostic des erreurs proches du parfait permettent de vérifier cette seconde hypothèse.

## Construction progressive

Les variantes initialisent quatre tickets de 4, 5 ou 8 matchs. Elles essaient plusieurs couples match–marché à chaque ajout et font tourner le ticket traité en premier. Deux chemins concurrents sont conservés, ou trois dans le mode Global. Le tri évalue le portefeuille entier. Un marché double peut élargir la couverture tout en réduisant la cote et en répétant les mêmes issues que ses voisins. Les six marchés partagent les probabilités et les contraintes existantes. La base Pivot utilise la méthode Matchs pivots. La base Global utilise le profil Parfait du raffinement global V11 avant extension.

Le coût marginal est la qualité avant moins la qualité après ajout. La qualité combine la probabilité parfaite globale ramenée à l’échelle de la longueur, les seuils 95 %, 90 % et 80 %, les hits attendus, le plancher de probabilité, la couverture, l’incertitude, la concentration des erreurs et un terme de prix. À 20 matchs, 95 % représente 19/20 et 90 % représente 18/20. Les seuils intermédiaires du tri utilisent une borne par le meilleur ticket. Au stade final, les seuils de portefeuille sont évalués sur des tirages communs. Sous indépendance des matchs, le parfait est calculé exactement pendant la construction jusqu’à cinq tickets. Au-delà, la meilleure probabilité individuelle sert de borne pendant le tri, avec simulation au stade final. Un tirage de match est partagé par tous les tickets.

La protection stricte garde tous les choix de la base. La variante des piliers et le mode Global peuvent échanger une sélection non verrouillée contre une rencontre au moins aussi fiable et une sélection plus probable, si la qualité du portefeuille augmente et que les contraintes sont respectées. La taille, les cotes, minimas, plafonds, chevauchements et expositions sont vérifiés sur le portefeuille complet. Certaines contraintes sont exprimées en nombre de sélections admissibles pendant la construction. Une extension infaisable est signalée. Aucun quota supplémentaire de doubles chances et aucun ajustement des probabilités n’ont été introduits.

## Protocole et lecture

Les archives intégrées contiennent quatre journées. Chaque journée utilise son plus grand pool simultané avec les mêmes cotes, quatre tickets par bras et les mêmes contraintes finales. Les deux dernières journées constituent le test. La seule taille à disposer d’une seule journée de test est 30. Les pools contiennent 30, 32, 29 et 31 matchs. Les bras directs, Pivot, Global V11 et Progressive 4 sont comparés à chacune des onze longueurs. À vingt matchs, les bases 5 et 8, la variante Pivot progressive, la variante Global progressive et l’ablation de protection s’ajoutent. La calibration V11 ne sélectionne ses profils qu’avec les résultats disponibles avant la journée cible. Les portefeuilles V12 sont générés avant de consulter les issues.

Les colonnes 100 %, 90 % et 80 % donnent la fréquence **observée par portefeuille**. Le seuil est arrondi à l’entier supérieur et certains seuils coïncident. P(parfait) est la probabilité modélisée d’au moins un ticket parfait. La concentration réelle mesure la part moyenne des paires qui manquent ensemble une rencontre, par rapport aux paires et rencontres du portefeuille. La couverture 1X2 exacte et les doubles chances sont détaillées séparément dans l’interface.

| Matchs | Stratégie | Dates / tickets | Max / moyenne / médiane | 100 % | 90 %+ | 80 %+ | P(parfait) modèle | Diversité | Concentration réelle |
|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 4 | Direct | 2 / 8 | 4 / 3,38 / 3,5 | 100 % | 100 % | 100 % | 77,563 % | 100,00 % | 0,00 % |
| 4 | Matchs pivots | 2 / 8 | 4 / 3,00 / 3,0 | 100 % | 100 % | 100 % | 66,494 % | 75,00 % | 0,00 % |
| 4 | Global V11 | 2 / 8 | 4 / 3,63 / 4,0 | 100 % | 100 % | 100 % | 79,191 % | 100,00 % | 0,00 % |
| 4 | Progressive 4 | 2 / 8 | 4 / 3,38 / 3,5 | 100 % | 100 % | 100 % | 77,563 % | 100,00 % | 0,00 % |
| 5 | Direct | 2 / 8 | 5 / 4,25 / 4,5 | 100 % | 100 % | 100 % | 66,459 % | 100,00 % | 0,00 % |
| 5 | Matchs pivots | 2 / 8 | 5 / 4,13 / 4,5 | 100 % | 100 % | 100 % | 52,432 % | 80,00 % | 0,00 % |
| 5 | Global V11 | 2 / 8 | 5 / 4,50 / 4,5 | 100 % | 100 % | 100 % | 69,553 % | 78,33 % | 0,00 % |
| 5 | Progressive 4 | 2 / 8 | 5 / 4,50 / 5,0 | 100 % | 100 % | 100 % | 72,086 % | 91,67 % | 0,00 % |
| 6 | Direct | 2 / 8 | 6 / 5,13 / 5,0 | 100 % | 100 % | 100 % | 53,295 % | 100,00 % | 0,00 % |
| 6 | Matchs pivots | 2 / 8 | 6 / 5,00 / 5,0 | 100 % | 100 % | 100 % | 42,523 % | 83,33 % | 0,00 % |
| 6 | Global V11 | 2 / 8 | 6 / 5,25 / 5,5 | 100 % | 100 % | 100 % | 57,381 % | 68,06 % | 0,00 % |
| 6 | Progressive 4 | 2 / 8 | 6 / 5,50 / 6,0 | 100 % | 100 % | 100 % | 62,705 % | 88,89 % | 0,00 % |
| 7 | Direct | 2 / 8 | 7 / 5,63 / 6,0 | 50 % | 50 % | 100 % | 41,483 % | 100,00 % | 0,00 % |
| 7 | Matchs pivots | 2 / 8 | 7 / 5,25 / 5,5 | 50 % | 50 % | 100 % | 30,051 % | 85,71 % | 0,00 % |
| 7 | Global V11 | 2 / 8 | 7 / 6,13 / 6,0 | 100 % | 100 % | 100 % | 49,145 % | 64,29 % | 0,49 % |
| 7 | Progressive 4 | 2 / 8 | 7 / 6,25 / 6,5 | 100 % | 100 % | 100 % | 52,418 % | 90,48 % | 0,46 % |
| 8 | Direct | 2 / 8 | 8 / 6,50 / 6,5 | 50 % | 50 % | 100 % | 33,942 % | 98,96 % | 0,00 % |
| 8 | Matchs pivots | 2 / 8 | 7 / 5,75 / 6,0 | 0 % | 0 % | 50 % | 22,947 % | 87,50 % | 0,00 % |
| 8 | Global V11 | 2 / 8 | 8 / 6,38 / 6,5 | 50 % | 50 % | 100 % | 41,109 % | 69,79 % | 2,34 % |
| 8 | Progressive 4 | 2 / 8 | 8 / 6,75 / 7,0 | 100 % | 100 % | 100 % | 43,389 % | 86,46 % | 0,46 % |
| 10 | Direct | 2 / 8 | 10 / 8,13 / 8,0 | 50 % | 100 % | 100 % | 24,539 % | 96,67 % | 0,29 % |
| 10 | Matchs pivots | 2 / 8 | 9 / 7,13 / 7,5 | 0 % | 100 % | 100 % | 12,969 % | 90,00 % | 0,30 % |
| 10 | Global V11 | 2 / 8 | 10 / 8,38 / 8,5 | 50 % | 100 % | 100 % | 30,619 % | 74,17 % | 1,45 % |
| 10 | Progressive 4 | 2 / 8 | 10 / 8,50 / 8,5 | 50 % | 100 % | 100 % | 27,631 % | 77,50 % | 0,81 % |
| 12 | Direct | 2 / 8 | 12 / 9,88 / 10,0 | 50 % | 50 % | 100 % | 15,314 % | 90,97 % | 0,28 % |
| 12 | Matchs pivots | 2 / 8 | 12 / 9,75 / 9,5 | 50 % | 100 % | 100 % | 13,607 % | 89,58 % | 0,30 % |
| 12 | Global V11 | 2 / 8 | 12 / 10,25 / 10,5 | 50 % | 100 % | 100 % | 19,188 % | 71,53 % | 1,19 % |
| 12 | Progressive 4 | 2 / 8 | 11 / 9,88 / 10,0 | 0 % | 50 % | 100 % | 16,338 % | 73,61 % | 1,00 % |
| 15 | Direct | 2 / 8 | 15 / 12,38 / 13,0 | 50 % | 100 % | 100 % | 7,145 % | 85,00 % | 0,57 % |
| 15 | Matchs pivots | 2 / 8 | 13 / 11,75 / 12,0 | 0 % | 0 % | 100 % | 6,416 % | 84,44 % | 0,83 % |
| 15 | Global V11 | 2 / 8 | 15 / 12,50 / 13,0 | 50 % | 100 % | 100 % | 8,303 % | 72,78 % | 1,26 % |
| 15 | Progressive 4 | 2 / 8 | 14 / 12,38 / 12,5 | 0 % | 100 % | 100 % | 7,297 % | 72,22 % | 2,52 % |
| 20 | Direct | 2 / 8 | 19 / 15,63 / 16,5 | 0 % | 100 % | 100 % | 1,214 % | 83,33 % | 1,90 % |
| 20 | Matchs pivots | 2 / 8 | 18 / 15,63 / 15,0 | 0 % | 100 % | 100 % | 1,295 % | 76,67 % | 2,51 % |
| 20 | Global V11 | 2 / 8 | 19 / 15,75 / 16,5 | 0 % | 100 % | 100 % | 1,493 % | 77,50 % | 2,49 % |
| 20 | Progressive 4 | 2 / 8 | 19 / 15,75 / 16,0 | 0 % | 50 % | 100 % | 1,573 % | 67,50 % | 5,01 % |
| 20 | Progressive 5 | 2 / 8 | 18 / 15,88 / 16,0 | 0 % | 50 % | 100 % | 1,570 % | 68,75 % | 3,69 % |
| 20 | Progressive 8 | 2 / 8 | 17 / 15,38 / 15,5 | 0 % | 0 % | 100 % | 1,545 % | 74,17 % | 4,60 % |
| 20 | Progressive + Pivot | 2 / 8 | 17 / 15,63 / 16,0 | 0 % | 0 % | 100 % | 1,622 % | 66,25 % | 5,56 % |
| 20 | Progressive + Global | 2 / 8 | 18 / 15,75 / 16,0 | 0 % | 50 % | 100 % | 1,690 % | 62,08 % | 5,45 % |
| 20 | Progressive 4 · Piliers seuls | 2 / 8 | 17 / 15,75 / 15,5 | 0 % | 0 % | 100 % | 1,642 % | 63,75 % | 5,97 % |
| 25 | Direct | 2 / 8 | 21 / 18,38 / 18,0 | 0 % | 0 % | 100 % | 0,147 % | 81,00 % | 3,87 % |
| 25 | Matchs pivots | 2 / 8 | 22 / 18,75 / 19,0 | 0 % | 0 % | 100 % | 0,200 % | 72,33 % | 6,33 % |
| 25 | Global V11 | 2 / 8 | 23 / 19,13 / 19,0 | 0 % | 50 % | 100 % | 0,274 % | 74,33 % | 5,02 % |
| 25 | Progressive 4 | 2 / 8 | 23 / 19,50 / 20,0 | 0 % | 50 % | 100 % | 0,294 % | 65,00 % | 5,39 % |
| 30 | Direct | 1 / 4 | 26 / 22,00 / 21,0 | 0 % | 0 % | 100 % | 0,031 % | 75,00 % | 5,91 % |
| 30 | Matchs pivots | 1 / 4 | 24 / 21,25 / 21,0 | 0 % | 0 % | 100 % | 0,032 % | 71,67 % | 12,37 % |
| 30 | Global V11 | 1 / 4 | 25 / 22,25 / 21,5 | 0 % | 0 % | 100 % | 0,063 % | 68,33 % | 6,99 % |
| 30 | Progressive 4 | 1 / 4 | 25 / 23,25 / 24,0 | 0 % | 0 % | 100 % | 0,063 % | 60,00 % | 5,91 % |

## Lecture des tickets longs

- À sept matchs, la progression 4 améliore la moyenne de **5,63 à 6,25** et donne au moins un ticket parfait sur **deux dates contre une** pour Direct. À quinze matchs, elle perd le seul 15/15 de Direct. À vingt-cinq matchs, elle atteint 23/25, comme Global V11, et dépasse Direct (21/25). À trente, sa moyenne progresse de 22,00 à 23,25 mais son meilleur ticket recule de 26/30 à 25/30, sur une seule date.
- À vingt matchs, aucun bras ne produit de 20/20. Direct et Global V11 atteignent 18+ sur les deux jours. Progressive 4, Progressive 5 et Progressive + Global le font sur un seul jour. Les variantes 8, Pivot et Piliers seuls ne l’atteignent aucun jour. Toutes atteignent 16+ sur les deux jours.
- À vingt, Progressive 4 relève P(parfait) de **1,214 % à 1,573 %** face à Direct. Sa concentration réelle augmente de **1,90 % à 5,01 %**. Le mode Global atteint **1,690 %** de probabilité modélisée, sans conserver les deux succès observés à 18+. Le compromis entre concentration et chance modélisée explique pourquoi le résultat théorique n’entraîne pas une adoption.
- Le test apparié de protection à vingt compare la même base à quatre sous deux politiques. Le verrouillage strict conserve un maximum de 19/20. Le remplacement des choix non piliers atteint 17/20, malgré une hausse de P(parfait) de **1,573 % à 1,642 %**. La protection stricte conserve donc mieux les résultats sur ce lot, avec deux dates seulement.
- Le Pivot classique exploite sa préférence pour les ancres. Il réussit sur quatre matchs aux deux dates, avec trois parfaits sur huit tickets. Son extension progressive atteint 17/20 au mieux, contre 18/20 pour le Pivot direct. Un bon ancrage court ne garantit pas que les extensions retrouvent les mêmes combinaisons utiles.

## Derniers ajouts et combinaisons parfaites

À vingt matchs, la base stricte à quatre de Progressive 4 réussit **87,5 %** de ses sélections sur les deux dates. Ses ajouts réussissent **76,6 %**. Le modèle donnait en moyenne **78,4 %** à la base et **75,7 %** aux ajouts. L’écart soutient l’hypothèse d’ajouts en moyenne moins solides dans cette variante. Les matchs de base et d’extension sont sélectionnés par le même moteur et leurs scores sont corrélés. Cette comparaison ne permet pas de séparer totalement l’effet de sélection de la variabilité.

Le 19/20 de Progressive 4 manque le nul de **Swindon–Harrogate**, ajouté à l’étape **12**. Le nul était le deuxième résultat exact à **24,03 %** et deux tickets du portefeuille le couvraient. Les autres tickets progressifs de 18/20 ont des erreurs aux étapes **4, 15, 16 et 17**. Un échec du ticket final peut donc venir de la base ou d’une extension intermédiaire. Le diagnostic affiche la disponibilité d’une double chance, le rang et la couverture par les autres méthodes. Le score Last Mile est la moyenne des probabilités des issues manquées, pondérées par leur présence dans le Top 2 et par leur couverture ailleurs dans le portefeuille. Il sert à repérer les issues plausibles mal combinées, après règlement.

Les 21 fenêtres de test contiennent **16 tickets parfaits directs**, aux longueurs courtes et intermédiaires. Progressive 4 reproduit exactement quatre de ces combinaisons, Global V11 aucune. Pour 12 des 16 cas, le ticket le plus proche de chacune de ces deux méthodes reste parfait avec une autre combinaison. Ces observations répètent des journées et des matchs. Elles montrent une perte d’identité des tickets, avec un effet variable sur le résultat. L’interface donne les matchs, probabilités, scénarios et méthodes des tickets parfaits, ainsi que les sélections communes et le score du ticket le plus proche. Les 20/20 plus anciens enregistrés dans le navigateur restent consultables. Le [rapport V9](rapport-v9.md) documente séparément le 20/20 V7 perdu après modification par V8, sur un autre protocole à 20 tickets.

## Conclusion et vérification

Les données appuient une partie de l’hypothèse de construction. Les ajouts sont moins solides dans le rejeu de Progressive 4 à vingt matchs. La protection stricte de la base évite certaines dégradations observées quand les échanges sont permis. En revanche, aucune variante progressive ne confirme une hausse de la fréquence du parfait sur les tickets longs. La concentration réelle peut empirer même quand le score théorique augmente. **V12 reste expérimentale.** Les résultats proviennent de 43 fenêtres définies par une date et une longueur, dont 21 de test, sur seulement deux dates de test indépendantes.

Le panneau **Backtesting → V12** contient la courbe par longueur, la matrice, les coûts marginaux et le diagnostic. **Générateur → V12 · Long Ticket Builder** propose les six modes. Les étapes de génération sont conservées avec le portefeuille. Reproduire les tableaux avec **node scripts/bench-v12.mjs rapport-v12.json**.

Les tests couvrent l’extension étape par étape, la réconciliation de P(parfait) avec le portefeuille final, la conservation de la base, les verrous, les plafonds, le filtrage des doubles chances et les échecs explicites lorsque le pool est trop petit.
