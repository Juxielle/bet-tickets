# Audit des doubles chances avant correction

Le chemin observé est saisie ou import → analyze → scoreScenarios / marketCandidates → makePick → permitted → classement glouton ou Beam → validateTicket → recherche locale dans optimize → stockage et affichage de pick.market. Analyze normalise uniquement le 1X2. Les trois doubles chances sont des unions de deux issues et leurs probabilités théoriques totalisent 200 %. Aucune conversion du marché retenu vers le 1X2 n’existe dans le stockage ou le rendu des tickets.

## Causes vérifiables

1. Les 160 rencontres intégrées n’ont aucune cote double chance. Dans ce parcours, makePick retourne undefined pour 1X, X2 et 12, avant le classement. Le formulaire historique imposait de surcroît double=false. Changer une méthode depuis les résultats rechargeait les cotes archivées d’origine même lorsqu’un prix double chance avait été saisi dans Matchs, et conservait l’interdiction historique.
2. Une liste avec de vraies cotes peut encore perdre les trois candidats à permitted quand l’interrupteur double chance est désactivé ou que le masque ne contient que 1X2. Dans l’interface, Automatique réinitialisait le masque mais ne réactivait pas l’interrupteur. L’état visuel suggérait alors que les six marchés étaient autorisés.
3. Le Beam antérieur à V6 tronque les candidats selon candidatesPerMatch (quatre par défaut). Cette coupe s’applique avant de tester la combinaison et favorise les préférences immédiates. Le chemin Multi-Market V6 accepte déjà six candidats. Le minimum hérité d’un favori exclut un ticket entièrement composé de doubles chances sans exclure toutes les doubles chances. Il reste une contrainte explicite.
4. Les préférences Favoris ou Couverture 1X2 peuvent légitimement écarter les doubles chances. À l’inverse, le voisinage local possède déjà les six marchés, mais son échantillonnage substitue parfois un autre match et ne garantit pas de tester les voisins restants sur chaque match.

Dans les archives intégrées, la cause décisive est la cote absente, indépendamment du score. Sur des données cotées, il faut distinguer un verrou de configuration, la coupe des candidats du Beam et la décision de portefeuille. Le correctif doit conserver les vrais prix fournis, aligner Automatique et l’autorisation des doubles chances, examiner les six choix admissibles et laisser une piste observable de la décision.
