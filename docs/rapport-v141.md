# V14.1 · Audit de régression et Recovery

## Conclusion et capacité de reproduction

Le cas utilisateur comporte cinq matchs par ticket et quatre tickets par modèle. Le pool original, les cotes de chaque marché, les résultats et les réglages d’origine ne figurent pas dans la demande. Les quatre journées de septembre et octobre 2024 sont un test indépendant. Elles ne permettent pas d’attribuer la baisse constatée dans le cas utilisateur à une version précise.

Le répertoire de travail ne contient pas de dépôt Git exploitable. Les comparaisons utilisent les implémentations encore présentes, avec leurs points d’entrée réels. Current est la référence actuelle sans les sélecteurs V12–V14. Une version binaire ou un commit antérieur à V12 reste à fournir pour vérifier les écarts avec ce code ancien.

Dans Backtest → V14.1, le panneau « Vérifier vos tickets enregistrés » évalue les portfolios existants pour lesquels les résultats sont connus. Une nouvelle génération conserve le pool envoyé au moteur, l’origine Générateur ou Compétition et les réglages effectivement appliqués. La Compétition peut exporter en une fois les méthodes comparées et leurs réglages pour un test 5 × 4. L’export du test figé contient `pool`, `configurations`, `outcomes` et, lorsqu’elle a servi, `selectedDay`. Le rejeu valide le format 5 × 4 et appelle le point d’entrée d’origine. Pour une génération enregistrée, il compare aussi chaque marché, cote et probabilité aux valeurs du ticket sauvegardé. Un ancien ticket seul ne permet pas de retrouver les matchs disponibles qui n’ont pas été retenus. Les rejeux exacts avec forme, historique adaptatif ou forçage exigent le contexte d’origine. Les garde-fous du panneau écartent ces dossiers incomplets.

## Interactions vérifiées et correctif

| Module | Fonction et mécanisme | Portée et observation |
| --- | --- | --- |
| V12 | `buildLongTickets` · base courte, extensions, protection de la base, probabilités de ticket parfait et de seuils proches | Le mode Progressive 4 est rejoué avec base stricte. Les modes Pivot et Global disposent de leurs propres branches. Le moteur V12 applique lui-même la méthode Pivot quand le mode correspondant est actif. |
| V12.1 | `buildLastMile` et `optimizeLastMile` · ordre selon couverture, protection du meilleur ticket, refinements et échanges validés | Le parent de l’ablation C conserve exactement l’ordre couverture et l’option de protection utilisés à la construction. Les changements postérieurs à la base sont mesurés séparément. |
| V13 | `selectMatches`, `optimizeScenarios`, `allocateScenarios` · qualité, variété des scénarios, recherche par échanges, allocation sur un ensemble commun | Le branchement dépend de `matchSelection`. La contrainte des matchs communs est inhérente à V13. L’ancienne interface modifiait les paramètres partagés de chevauchement et d’exposition, ce qui pouvait aussi changer Current ou Compétition après avoir désactivé V13. |
| V14 | `optimizeGap` dans le benchmark et `analyzePerfectGap` après match | L’optimisation de V14 n’est pas appelée par le Générateur ou la Compétition. Le diagnostic des résultats ne modifie aucun ticket. |
| Portefeuille et marchés | `optimize`, `improveMarkets`, `usesPivots`, `validateTicket` · portefeuille, raffinement 1X2/DC, allotissement des pivots, limites de cardinalité et d’exposition | Le raffinement des marchés et les pivots adaptatifs ont des ablations indépendantes. Les doubles chances admissibles restent accessibles dans la comparaison D. Le style historique de la méthode « Matchs pivots » est conservé. |

**Correctif confirmé.** L’autorisation de partager les mêmes matchs est maintenant limitée à la session V13 et s’applique seulement aux réglages transmis au moteur. Le sélecteur d’un mode expérimental n’écrit plus implicitement une taille fixe ni une méthode Pivot dans la configuration commune. Le moteur expérimental calcule ses propres réglages lors de l’exécution. Les tailles et nombres choisis explicitement par l’utilisateur sont conservés. Les réglages modifiés par l’ancienne interface ne sont pas déduits ou réinitialisés automatiquement. Le test « Réglages partagés hérités de V13 » mesure l’effet de ces paramètres par rapport au seuil standard de 75 % de chevauchement et quatre expositions.

## Protocole

Les quatre cohortes intégrées ont respectivement 30, 32, 29 et 31 matchs simultanés. Les deux premières journées constituent l’entraînement. Les deux dernières restent hors échantillon. Quatre tickets sont demandés pour chacune des longueurs 5, 4, 6, 10 et 20. Les 20 méthodes de Compétition sont évaluées pour la longueur prioritaire de cinq. Les pools ordonnés, les cotes de chaque match, la graine et les paramètres communs sont figés par journée et longueur. Les cotes sont celles du corpus et seules les doubles chances cotées et autorisées sont utilisées.

Le benchmark emploie le même préréglage de comparaison V11 que les rapports V13/V14. Celui-ci autorise 100 % de matchs communs pour pouvoir comparer V13 aux autres versions. Les tests de réglages hérités mesurent séparément le passage du profil standard à l’autorisation élargie. Les sauts de branches propres aux moteurs sont intentionnels. Les résultats du jour sont lus après avoir construit les portefeuilles.

Avant toute agrégation, le programme vérifie quatre tickets, la longueur exacte, les contraintes de chaque ticket et le budget total. Les cas incomplets ou invalides sont rapportés avec leurs dénominateurs. Le scénario d’une double chance couvre deux résultats 1X2. Les taux exacts 1X2 et DC utilisent donc des dénominateurs distincts. Le parfait de portefeuille est calculé sous hypothèse d’indépendance entre matchs, avec une seule issue partagée par tous les tickets pour chaque match. Les seuils proches sont simulés sur 2 048 tirages. À cinq matchs, 90 % exige également un 5/5 et 80 % exige 4/5.

| Test | Comparaison contrôlée |
| --- | --- |
| A · Sélection | Chaque branche passe exactement N matchs au même allocateur V13. Le témoin prend l’ensemble du premier ticket de Current, l’autre branche utilise Set Optimizer. |
| B · Portefeuille | Constructeur glouton `generate` comparé à `optimize` avec les mêmes marchés et contraintes. |
| C · Last Mile | V12.1 avec ou sans réallocation finale, même construction initiale. |
| D · Doubles chances | Current avec ou sans la passe spécialisée de raffinement 1X2/DC. Les cotes, marchés admissibles et règles de cumul restent en place. |
| E · Pivot adaptatif | Neutralisation du routage, de l’allocation et de la cible de couverture adaptatifs. La méthode historique Pivot reste disponible. |
| F · V14 | Current et Current suivi de V14-H. |
| G · Couches expérimentales | Constructeur glouton avec pivots adaptatifs coupés comme témoin sans sélection V13, réallocation V12.1, raffinement du portefeuille ni V14. |

**Recovery** choisit, par longueur, une implémentation existante parmi Current, V12, V12.1 et V13. Elle compte uniquement les journées d’entraînement achevées avant le jour à traiter avec au moins un parfait. Un candidat doit battre Current strictement, à jours comparables. Sans deux journées admissibles ou en cas d’égalité, Recovery conserve Current. Une fois les journées de test commencées, les données d’entraînement sont figées. L’optimisation et les coefficients du moteur retenu restent ceux de son implémentation.

Reproduction via `node scripts/bench-v141.mjs rapport-v141.json`.

## Résultats

O/M donne le taux de journées observé et la probabilité modélisée. P(un ticket) est la moyenne des probabilités individuelles avant match.

### 5 matchs et 4 tickets · Test · Versions

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | 4/5 | 3/5 | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 4 | 5 | 5,00 | 4,25 | 2 | 2 | 23,9 % | 100,0 % / 66,5 % | 100,0 % / 66,5 % | 100,0 % / 98,2 % | 81,1 % | 0,0 % | 6/8 | 28/32 | 6,00 |
| V12 | 2 | 6 | 5 | 5,00 | 4,50 | 0 | 2 | 29,7 % | 100,0 % / 72,1 % | 100,0 % / 72,1 % | 100,0 % / 98,0 % | 90,6 % | 4,6 % | 8/8 | 28/32 | 6,00 |
| V12.1 | 2 | 5 | 5 | 5,00 | 4,50 | 2 | 1 | 32,3 % | 100,0 % / 74,6 % | 100,0 % / 74,6 % | 100,0 % / 98,7 % | 95,8 % | 6,5 % | 8/8 | 28/32 | 6,00 |
| V13 | 2 | 4 | 5 | 5,00 | 4,38 | 3 | 1 | 36,7 % | 100,0 % / 64,8 % | 100,0 % / 64,8 % | 100,0 % / 94,8 % | 80,0 % | 54,8 % | 8/8 | 27/32 | 6,00 |
| V14-H | 2 | 4 | 5 | 5,00 | 4,25 | 2 | 2 | 23,9 % | 100,0 % / 66,5 % | 100,0 % / 66,5 % | 100,0 % / 98,1 % | 83,8 % | 0,0 % | 6/8 | 28/32 | 6,00 |
| V14.1 Recovery | 2 | 6 | 5 | 5,00 | 4,50 | 0 | 2 | 29,7 % | 100,0 % / 72,1 % | 100,0 % / 72,1 % | 100,0 % / 98,0 % | 90,6 % | 4,6 % | 8/8 | 28/32 | 6,00 |

### 5 matchs et 4 tickets · Entraînement · Versions

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | 4/5 | 3/5 | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 1 | 5 | 4,50 | 3,88 | 5 | 2 | 24,2 % | 50,0 % / 67,7 % | 50,0 % / 67,7 % | 100,0 % / 98,3 % | 74,8 % | 0,0 % | 6/8 | 25/32 | 6,00 |
| V12 | 2 | 2 | 5 | 5,00 | 3,88 | 4 | 1 | 32,6 % | 100,0 % / 76,0 % | 100,0 % / 76,0 % | 100,0 % / 99,0 % | 89,5 % | 3,9 % | 5/8 | 26/32 | 6,00 |
| V12.1 | 2 | 1 | 5 | 4,50 | 3,62 | 4 | 2 | 35,3 % | 50,0 % / 78,4 % | 50,0 % / 78,4 % | 100,0 % / 99,2 % | 95,8 % | 5,6 % | 5/8 | 24/32 | 6,00 |
| V13 | 2 | 0 | 4 | 4,00 | 3,38 | 5 | 1 | 36,8 % | 0,0 % / 64,7 % | 0,0 % / 64,7 % | 100,0 % / 95,0 % | 80,0 % | 54,8 % | 8/8 | 19/32 | 6,00 |
| V14-H | 2 | 1 | 5 | 4,50 | 4,00 | 6 | 1 | 24,4 % | 50,0 % / 68,2 % | 50,0 % / 68,2 % | 100,0 % / 98,3 % | 80,7 % | 0,0 % | 6/8 | 26/32 | 6,00 |
| V14.1 Recovery | 2 | 1 | 5 | 4,50 | 3,88 | 5 | 2 | 24,2 % | 50,0 % / 67,7 % | 50,0 % / 67,7 % | 100,0 % / 98,3 % | 74,8 % | 0,0 % | 6/8 | 25/32 | 6,00 |

### 5 matchs et 4 tickets · Test · Méthodes

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | 4/5 | 3/5 | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Favoris | 2 | 1 | 5 | 4,50 | 3,75 | 5 | 1 | 20,2 % | 50,0 % / 59,8 % | 50,0 % / 59,8 % | 100,0 % / 96,5 % | 60,1 % | 0,0 % | 7/10 | 23/30 | 6,00 |
| Favoris protégés | 2 | 3 | 5 | 5,00 | 4,12 | 3 | 2 | 22,2 % | 100,0 % / 63,5 % | 100,0 % / 63,5 % | 100,0 % / 97,9 % | 65,1 % | 0,0 % | 7/8 | 26/32 | 6,00 |
| Scénarios alternatifs | 2 | 2 | 5 | 5,00 | 3,88 | 3 | 3 | 22,6 % | 100,0 % / 64,7 % | 100,0 % / 64,7 % | 100,0 % / 98,4 % | 75,0 % | 0,0 % | 8/9 | 23/31 | 6,00 |
| Branches | 2 | 1 | 5 | 4,50 | 3,75 | 4 | 3 | 21,0 % | 50,0 % / 61,1 % | 50,0 % / 61,1 % | 100,0 % / 97,7 % | 73,1 % | 0,0 % | 8/10 | 22/30 | 6,00 |
| Matchs pivots | 2 | 4 | 5 | 5,00 | 4,38 | 3 | 1 | 23,5 % | 100,0 % / 65,8 % | 100,0 % / 65,8 % | 100,0 % / 98,5 % | 80,6 % | 0,0 % | 7/8 | 28/32 | 6,00 |
| Répartition par confiance | 2 | 4 | 5 | 5,00 | 4,50 | 4 | 0 | 24,7 % | 100,0 % / 67,0 % | 100,0 % / 67,0 % | 100,0 % / 98,6 % | 84,9 % | 0,0 % | 8/8 | 28/32 | 6,00 |
| Couverture 1X2 | 2 | 1 | 5 | 4,50 | 3,62 | 4 | 2 | 20,7 % | 50,0 % / 60,2 % | 50,0 % / 60,2 % | 100,0 % / 97,6 % | 70,6 % | 0,0 % | 8/11 | 21/29 | 6,00 |
| Couverture des doubles chances | 2 | 2 | 5 | 4,50 | 3,88 | 4 | 1 | 23,1 % | 50,0 % / 65,1 % | 50,0 % / 65,1 % | 100,0 % / 98,0 % | 63,2 % | 0,0 % | 7/8 | 24/32 | 6,00 |
| Couverture des nuls | 2 | 2 | 5 | 5,00 | 3,75 | 3 | 2 | 23,0 % | 100,0 % / 64,9 % | 100,0 % / 64,9 % | 100,0 % / 98,7 % | 74,5 % | 0,0 % | 6/8 | 24/32 | 5,93 |
| Scénarios globaux | 2 | 0 | 4 | 4,00 | 3,75 | 6 | 2 | 18,9 % | 0,0 % / 57,0 % | 0,0 % / 57,0 % | 100,0 % / 97,1 % | 67,5 % | 0,0 % | 6/11 | 24/29 | 6,00 |
| Diversification par exposition | 2 | 3 | 5 | 5,00 | 3,88 | 3 | 1 | 21,1 % | 100,0 % / 62,0 % | 100,0 % / 62,0 % | 100,0 % / 98,0 % | 79,9 % | 0,0 % | 5/8 | 26/32 | 6,00 |
| Minimisation des chevauchements | 2 | 3 | 5 | 5,00 | 4,00 | 3 | 1 | 20,6 % | 100,0 % / 61,4 % | 100,0 % / 61,4 % | 100,0 % / 97,4 % | 78,5 % | 0,0 % | 7/8 | 25/32 | 6,00 |
| Diversification des scénarios | 2 | 3 | 5 | 5,00 | 4,00 | 3 | 1 | 20,6 % | 100,0 % / 61,4 % | 100,0 % / 61,4 % | 100,0 % / 97,4 % | 78,5 % | 0,0 % | 7/8 | 25/32 | 6,00 |
| Couverture équilibrée | 2 | 2 | 5 | 4,50 | 3,88 | 4 | 1 | 21,7 % | 50,0 % / 63,3 % | 50,0 % / 63,3 % | 100,0 % / 98,3 % | 82,7 % | 0,0 % | 6/8 | 25/32 | 6,00 |
| Portefeuille optimisé | 2 | 3 | 5 | 5,00 | 4,12 | 3 | 2 | 20,7 % | 100,0 % / 61,2 % | 100,0 % / 61,2 % | 100,0 % / 97,9 % | 77,8 % | 0,0 % | 7/8 | 26/32 | 6,00 |
| Hybride | 2 | 4 | 5 | 5,00 | 4,25 | 2 | 2 | 23,9 % | 100,0 % / 66,5 % | 100,0 % / 66,5 % | 100,0 % / 98,2 % | 81,1 % | 0,0 % | 6/8 | 28/32 | 6,00 |
| Aléatoire pondérée | 2 | 3 | 5 | 5,00 | 3,75 | 1 | 3 | 16,0 % | 100,0 % / 50,7 % | 100,0 % / 50,7 % | 100,0 % / 96,2 % | 78,4 % | 0,0 % | 4/8 | 26/32 | 6,00 |
| Optimisation combinatoire | 2 | 3 | 5 | 5,00 | 4,00 | 3 | 1 | 20,6 % | 100,0 % / 61,4 % | 100,0 % / 61,4 % | 100,0 % / 97,4 % | 78,5 % | 0,0 % | 7/8 | 25/32 | 6,00 |
| Optimisation par recherche locale | 2 | 3 | 5 | 5,00 | 4,00 | 3 | 1 | 20,6 % | 100,0 % / 61,4 % | 100,0 % / 61,4 % | 100,0 % / 97,4 % | 78,5 % | 0,0 % | 7/8 | 25/32 | 6,00 |
| Optimisation par simulation Monte-Carlo | 2 | 3 | 5 | 5,00 | 4,00 | 3 | 1 | 20,6 % | 100,0 % / 61,4 % | 100,0 % / 61,4 % | 100,0 % / 97,4 % | 78,5 % | 0,0 % | 7/8 | 25/32 | 6,00 |

### 5 matchs et 4 tickets · Test · Ablations

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | 4/5 | 3/5 | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Sans sélection V13 (même allocation) | 2 | 2 | 5 | 5,00 | 4,25 | 6 | 0 | 31,1 % | 100,0 % / 61,2 % | 100,0 % / 61,2 % | 100,0 % / 93,7 % | 80,0 % | 54,8 % | 8/8 | 26/32 | 6,00 |
| A · V13 avec partage | 2 | 4 | 5 | 5,00 | 4,38 | 3 | 1 | 36,7 % | 100,0 % / 64,8 % | 100,0 % / 64,8 % | 100,0 % / 94,8 % | 80,0 % | 54,8 % | 8/8 | 27/32 | 6,00 |
| B · Sans optimisation du portefeuille Current | 2 | 2 | 5 | 4,50 | 4,00 | 4 | 2 | 18,8 % | 50,0 % / 55,8 % | 50,0 % / 55,8 % | 100,0 % / 95,8 % | 60,5 % | 1,9 % | 12/15 | 20/25 | 6,00 |
| C · V12.1 sans réallocation finale | 2 | 6 | 5 | 5,00 | 4,50 | 0 | 2 | 29,9 % | 100,0 % / 71,9 % | 100,0 % / 71,9 % | 100,0 % / 98,1 % | 90,4 % | 5,6 % | 8/8 | 28/32 | 6,00 |
| D · Sans passe de raffinement des marchés | 2 | 3 | 5 | 5,00 | 3,88 | 2 | 2 | 20,4 % | 100,0 % / 58,2 % | 100,0 % / 58,2 % | 100,0 % / 96,6 % | 67,9 % | 1,9 % | 11/14 | 20/26 | 6,00 |
| E · Sans pivots adaptatifs | 2 | 4 | 5 | 5,00 | 4,12 | 2 | 1 | 24,8 % | 100,0 % / 67,5 % | 100,0 % / 67,5 % | 100,0 % / 98,4 % | 78,1 % | 0,0 % | 8/8 | 25/32 | 6,00 |
| F · Sans V14 | 2 | 4 | 5 | 5,00 | 4,25 | 2 | 2 | 23,9 % | 100,0 % / 66,5 % | 100,0 % / 66,5 % | 100,0 % / 98,2 % | 81,1 % | 0,0 % | 6/8 | 28/32 | 6,00 |
| G · Sans couches expérimentales | 2 | 3 | 5 | 5,00 | 4,12 | 3 | 2 | 22,7 % | 100,0 % / 63,9 % | 100,0 % / 63,9 % | 100,0 % / 97,4 % | 71,1 % | 0,0 % | 8/9 | 25/31 | 6,00 |
| Réglages partagés isolés (seuil standard) | 2 | 4 | 5 | 5,00 | 4,25 | 2 | 2 | 23,9 % | 100,0 % / 66,5 % | 100,0 % / 66,5 % | 100,0 % / 98,2 % | 81,1 % | 0,0 % | 6/8 | 28/32 | 6,00 |
| Réglages partagés hérités de V13 | 2 | 4 | 5 | 5,00 | 4,25 | 2 | 2 | 23,9 % | 100,0 % / 66,5 % | 100,0 % / 66,5 % | 100,0 % / 98,2 % | 81,1 % | 0,0 % | 6/8 | 28/32 | 6,00 |

### 5 matchs et 4 tickets · Entraînement · Ablations

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | 4/5 | 3/5 | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Sans sélection V13 (même allocation) | 2 | 4 | 5 | 4,50 | 4,25 | 2 | 2 | 36,5 % | 50,0 % / 63,6 % | 50,0 % / 63,6 % | 100,0 % / 95,4 % | 80,0 % | 54,8 % | 8/8 | 26/32 | 6,00 |
| A · V13 avec partage | 2 | 0 | 4 | 4,00 | 3,38 | 5 | 1 | 36,8 % | 0,0 % / 64,7 % | 0,0 % / 64,7 % | 100,0 % / 95,0 % | 80,0 % | 54,8 % | 8/8 | 19/32 | 6,00 |
| B · Sans optimisation du portefeuille Current | 2 | 2 | 5 | 5,00 | 3,50 | 2 | 2 | 17,4 % | 100,0 % / 53,6 % | 100,0 % / 53,6 % | 100,0 % / 95,5 % | 50,0 % | 0,0 % | 11/17 | 17/23 | 6,00 |
| C · V12.1 sans réallocation finale | 2 | 1 | 5 | 4,50 | 3,88 | 5 | 2 | 32,9 % | 50,0 % / 76,0 % | 50,0 % / 76,0 % | 100,0 % / 98,9 % | 89,5 % | 4,6 % | 5/8 | 26/32 | 6,00 |
| D · Sans passe de raffinement des marchés | 2 | 1 | 5 | 4,50 | 3,62 | 4 | 2 | 19,2 % | 50,0 % / 57,6 % | 50,0 % / 57,6 % | 100,0 % / 97,1 % | 57,0 % | 0,0 % | 10/15 | 19/25 | 6,00 |
| E · Sans pivots adaptatifs | 2 | 2 | 5 | 5,00 | 3,88 | 4 | 1 | 29,4 % | 100,0 % / 73,1 % | 100,0 % / 73,1 % | 100,0 % / 98,9 % | 87,5 % | 0,9 % | 6/8 | 25/32 | 6,00 |
| F · Sans V14 | 2 | 1 | 5 | 4,50 | 3,88 | 5 | 2 | 24,2 % | 50,0 % / 67,7 % | 50,0 % / 67,7 % | 100,0 % / 98,3 % | 74,8 % | 0,0 % | 6/8 | 25/32 | 6,00 |
| G · Sans couches expérimentales | 2 | 2 | 5 | 5,00 | 3,75 | 2 | 4 | 23,8 % | 100,0 % / 66,3 % | 100,0 % / 66,3 % | 100,0 % / 98,3 % | 63,1 % | 0,0 % | 7/10 | 23/30 | 6,00 |
| Réglages partagés isolés (seuil standard) | 2 | 1 | 5 | 4,50 | 3,50 | 3 | 3 | 26,4 % | 50,0 % / 70,4 % | 50,0 % / 70,4 % | 100,0 % / 99,0 % | 85,9 % | 0,0 % | 4/8 | 24/32 | 6,00 |
| Réglages partagés hérités de V13 | 2 | 1 | 5 | 4,50 | 3,88 | 5 | 2 | 24,2 % | 50,0 % / 67,7 % | 50,0 % / 67,7 % | 100,0 % / 98,3 % | 74,8 % | 0,0 % | 6/8 | 25/32 | 6,00 |

### 4 matchs et 4 tickets · Test · Versions

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 4 | 4 | 4,00 | 3,38 | 31,5 % | 100,0 % / 77,6 % | 100,0 % / 77,6 % | 100,0 % / 77,6 % | 76,0 % | 0,0 % | 5/8 | 22/24 | 6,00 |
| V12 | 2 | 4 | 4 | 4,00 | 3,38 | 31,5 % | 100,0 % / 77,6 % | 100,0 % / 77,6 % | 100,0 % / 77,6 % | 76,0 % | 0,0 % | 5/8 | 22/24 | 6,00 |
| V12.1 | 2 | 4 | 4 | 4,00 | 3,38 | 34,9 % | 100,0 % / 81,6 % | 100,0 % / 81,6 % | 100,0 % / 81,6 % | 76,0 % | 2,4 % | 5/8 | 22/24 | 6,00 |
| V13 | 2 | 4 | 4 | 4,00 | 3,38 | 44,5 % | 100,0 % / 74,8 % | 100,0 % / 74,8 % | 100,0 % / 74,8 % | 75,0 % | 46,7 % | 8/8 | 19/24 | 6,00 |
| V14-H | 2 | 4 | 4 | 4,00 | 3,38 | 31,6 % | 100,0 % / 77,8 % | 100,0 % / 77,8 % | 100,0 % / 77,8 % | 82,9 % | 0,0 % | 5/8 | 22/24 | 6,00 |
| V14.1 Recovery | 2 | 4 | 4 | 4,00 | 3,38 | 44,5 % | 100,0 % / 74,8 % | 100,0 % / 74,8 % | 100,0 % / 74,8 % | 75,0 % | 46,7 % | 8/8 | 19/24 | 6,00 |

### 6 matchs et 4 tickets · Test · Versions

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 3 | 6 | 6,00 | 5,12 | 17,3 % | 100,0 % / 53,3 % | 100,0 % / 53,3 % | 100,0 % / 95,5 % | 82,2 % | 0,0 % | 6/8 | 35/40 | 6,00 |
| V12 | 2 | 6 | 6 | 6,00 | 5,50 | 24,7 % | 100,0 % / 62,7 % | 100,0 % / 62,7 % | 100,0 % / 95,7 % | 97,1 % | 6,2 % | 8/8 | 36/40 | 6,00 |
| V12.1 | 2 | 4 | 6 | 6,00 | 5,25 | 25,5 % | 100,0 % / 65,0 % | 100,0 % / 65,0 % | 100,0 % / 97,5 % | 96,4 % | 6,2 % | 6/8 | 36/40 | 6,00 |
| V13 | 2 | 5 | 6 | 6,00 | 5,50 | 29,6 % | 100,0 % / 54,4 % | 100,0 % / 54,4 % | 100,0 % / 89,5 % | 83,3 % | 60,7 % | 8/8 | 36/40 | 6,00 |
| V14-H | 2 | 3 | 6 | 6,00 | 5,00 | 17,4 % | 100,0 % / 53,7 % | 100,0 % / 53,7 % | 100,0 % / 95,8 % | 86,7 % | 0,0 % | 6/8 | 34/40 | 6,00 |
| V14.1 Recovery | 2 | 3 | 6 | 6,00 | 5,12 | 17,3 % | 100,0 % / 53,3 % | 100,0 % / 53,3 % | 100,0 % / 95,5 % | 82,2 % | 0,0 % | 6/8 | 35/40 | 6,00 |

### 10 matchs et 4 tickets · Test · Versions

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 1 | 10 | 9,50 | 8,12 | 6,9 % | 50,0 % / 24,5 % | 100,0 % / 73,2 % | 100,0 % / 96,2 % | 91,2 % | 1,8 % | 7/8 | 58/72 | 6,00 |
| V12 | 2 | 1 | 10 | 9,50 | 8,50 | 8,6 % | 50,0 % / 27,6 % | 100,0 % / 72,0 % | 100,0 % / 94,9 % | 97,6 % | 13,1 % | 6/8 | 62/72 | 6,00 |
| V12.1 | 2 | 1 | 10 | 9,50 | 8,50 | 8,9 % | 50,0 % / 28,2 % | 100,0 % / 72,4 % | 100,0 % / 95,2 % | 100,0 % | 15,3 % | 6/8 | 62/72 | 6,00 |
| V13 | 2 | 1 | 10 | 9,50 | 8,75 | 11,5 % | 50,0 % / 21,8 % | 100,0 % / 59,0 % | 100,0 % / 85,2 % | 90,0 % | 74,2 % | 8/8 | 62/72 | 6,00 |
| V14-H | 2 | 1 | 10 | 9,00 | 8,00 | 7,0 % | 50,0 % / 24,9 % | 50,0 % / 73,7 % | 100,0 % / 96,1 % | 96,6 % | 1,8 % | 7/8 | 57/72 | 6,00 |
| V14.1 Recovery | 2 | 1 | 10 | 9,50 | 8,50 | 8,6 % | 50,0 % / 27,6 % | 100,0 % / 72,0 % | 100,0 % / 94,9 % | 97,6 % | 13,1 % | 6/8 | 62/72 | 6,00 |

### 20 matchs et 4 tickets · Test · Versions

| Modèle | Jours | Tickets parfaits | Meilleur | Meilleur moyen | Moyenne tickets | P(un ticket) | Parfait portefeuille O/M | ≥90 % O/M | ≥80 % O/M | Couverture Top 2 | Similarité | 1X2 corrects | DC couvertes | Marchés admissibles par match |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 2 | 0 | 19 | 18,50 | 15,62 | 0,3 % | 0,0 % / 1,2 % | 100,0 % / 29,8 % | 100,0 % / 86,6 % | 100,0 % | 9,7 % | 11/12 | 114/148 | 6,00 |
| V12 | 2 | 0 | 19 | 17,50 | 15,75 | 0,4 % | 0,0 % / 1,6 % | 50,0 % / 35,1 % | 100,0 % / 86,8 % | 100,0 % | 19,6 % | 5/8 | 121/152 | 6,00 |
| V12.1 | 2 | 0 | 18 | 17,50 | 15,62 | 0,4 % | 0,0 % / 1,7 % | 50,0 % / 31,8 % | 100,0 % / 82,5 % | 100,0 % | 29,7 % | 3/8 | 122/152 | 6,00 |
| V13 | 2 | 0 | 18 | 17,50 | 17,25 | 0,6 % | 0,0 % / 1,3 % | 50,0 % / 22,0 % | 100,0 % / 65,9 % | 95,0 % | 86,1 % | 8/8 | 130/152 | 6,00 |
| V14-H | 2 | 0 | 19 | 18,50 | 15,75 | 0,3 % | 0,0 % / 1,3 % | 100,0 % / 30,9 % | 100,0 % / 86,9 % | 100,0 % | 10,3 % | 10/11 | 116/149 | 6,00 |
| V14.1 Recovery | 2 | 0 | 19 | 18,50 | 15,62 | 0,3 % | 0,0 % / 1,2 % | 100,0 % / 29,8 % | 100,0 % / 86,6 % | 100,0 % | 9,7 % | 11/12 | 114/148 | 6,00 |

### Cinq matchs · Scores des portefeuilles par journée

| Modèle | 2024-09-14 · Entraînement | 2024-09-21 · Entraînement | 2024-09-28 · Test | 2024-10-05 · Test |
| --- | --- | --- | --- | --- |
| Current | 4 / 4 / 4 / 3 | 5 / 4 / 4 / 3 | 5 / 5 / 4 / 3 | 5 / 5 / 4 / 3 |
| V12 | 5 / 4 / 3 / 2 | 5 / 4 / 4 / 4 | 5 / 5 / 5 / 3 | 5 / 5 / 5 / 3 |
| V12.1 | 4 / 3 / 3 / 2 | 5 / 4 / 4 / 4 | 5 / 5 / 5 / 4 | 5 / 5 / 4 / 3 |
| V13 | 4 / 3 / 2 / 2 | 4 / 4 / 4 / 4 | 5 / 5 / 5 / 4 | 5 / 4 / 4 / 3 |
| V14-H | 4 / 4 / 4 / 4 | 5 / 4 / 4 / 3 | 5 / 5 / 4 / 3 | 5 / 5 / 4 / 3 |
| A · Sans sélection V13 (même allocation) | 4 / 4 / 3 / 3 | 5 / 5 / 5 / 5 | 5 / 4 / 4 / 4 | 5 / 4 / 4 / 4 |
| A · V13 avec partage | 4 / 3 / 2 / 2 | 4 / 4 / 4 / 4 | 5 / 5 / 5 / 4 | 5 / 4 / 4 / 3 |
| B · Sans optimisation du portefeuille Current | 5 / 4 / 2 / 2 | 5 / 4 / 3 / 3 | 5 / 5 / 4 / 3 | 4 / 4 / 4 / 3 |
| C · V12.1 sans réallocation finale | 4 / 4 / 3 / 3 | 5 / 4 / 4 / 4 | 5 / 5 / 5 / 3 | 5 / 5 / 5 / 3 |
| D · Sans passe de raffinement des marchés | 4 / 4 / 3 / 2 | 5 / 4 / 4 / 3 | 5 / 5 / 4 / 2 | 5 / 4 / 3 / 3 |
| E · Sans pivots adaptatifs | 5 / 4 / 3 / 2 | 5 / 4 / 4 / 4 | 5 / 5 / 4 / 3 | 5 / 5 / 4 / 2 |
| F · Sans V14 | 4 / 4 / 4 / 3 | 5 / 4 / 4 / 3 | 5 / 5 / 4 / 3 | 5 / 5 / 4 / 3 |
| G · Sans couches expérimentales | 5 / 3 / 3 / 3 | 5 / 4 / 4 / 3 | 5 / 4 / 3 / 3 | 5 / 5 / 4 / 4 |
| Réglages partagés isolés (seuil standard) | 4 / 3 / 3 / 2 | 5 / 4 / 4 / 3 | 5 / 5 / 4 / 3 | 5 / 5 / 4 / 3 |
| Réglages partagés hérités de V13 | 4 / 4 / 4 / 3 | 5 / 4 / 4 / 3 | 5 / 5 / 4 / 3 | 5 / 5 / 4 / 3 |
| Favoris | 4 / 3 / 3 / 3 | 5 / 4 / 4 / 3 | 5 / 4 / 3 / 2 | 4 / 4 / 4 / 4 |
| Favoris protégés | 4 / 3 / 3 / 2 | 4 / 4 / 4 / 4 | 5 / 5 / 4 / 3 | 5 / 4 / 4 / 3 |
| Scénarios alternatifs | 4 / 4 / 3 / 2 | 5 / 5 / 5 / 2 | 5 / 4 / 4 / 3 | 5 / 4 / 3 / 3 |
| Branches | 3 / 3 / 3 / 2 | 5 / 5 / 5 / 4 | 5 / 4 / 4 / 3 | 4 / 4 / 3 / 3 |
| Matchs pivots | 4 / 3 / 3 / 3 | 5 / 5 / 4 / 4 | 5 / 5 / 4 / 3 | 5 / 5 / 4 / 4 |
| Répartition par confiance | 4 / 4 / 3 / 3 | 5 / 5 / 4 / 2 | 5 / 5 / 4 / 4 | 5 / 5 / 4 / 4 |
| Couverture 1X2 | 5 / 4 / 2 / 1 | 5 / 5 / 4 / 2 | 5 / 4 / 4 / 2 | 4 / 4 / 3 / 3 |
| Couverture des doubles chances | 4 / 4 / 4 / 1 | 5 / 5 / 4 / 3 | 4 / 4 / 4 / 3 | 5 / 5 / 4 / 2 |
| Couverture des nuls | 4 / 3 / 3 / 3 | 5 / 5 / 4 / 4 | 5 / 4 / 4 / 2 | 5 / 4 / 3 / 3 |
| Scénarios globaux | 4 / 3 / 3 / 2 | 5 / 5 / 4 / 4 | 4 / 4 / 4 / 3 | 4 / 4 / 4 / 3 |
| Diversification par exposition | 4 / 4 / 3 / 2 | 5 / 5 / 5 / 3 | 5 / 5 / 4 / 1 | 5 / 4 / 4 / 3 |
| Minimisation des chevauchements | 4 / 4 / 3 / 2 | 5 / 5 / 5 / 4 | 5 / 4 / 4 / 2 | 5 / 5 / 4 / 3 |
| Diversification des scénarios | 4 / 4 / 3 / 2 | 5 / 5 / 5 / 4 | 5 / 4 / 4 / 2 | 5 / 5 / 4 / 3 |
| Couverture équilibrée | 4 / 3 / 3 / 3 | 5 / 5 / 5 / 4 | 4 / 4 / 3 / 2 | 5 / 5 / 4 / 4 |
| Portefeuille optimisé | 4 / 4 / 3 / 2 | 5 / 4 / 4 / 3 | 5 / 5 / 3 / 3 | 5 / 4 / 4 / 4 |
| Hybride | 4 / 4 / 4 / 3 | 5 / 4 / 4 / 3 | 5 / 5 / 4 / 3 | 5 / 5 / 4 / 3 |
| Aléatoire pondérée | 4 / 4 / 3 / 3 | 5 / 4 / 4 / 4 | 5 / 5 / 3 / 2 | 5 / 4 / 3 / 3 |
| Optimisation combinatoire | 4 / 4 / 3 / 2 | 5 / 5 / 5 / 4 | 5 / 4 / 4 / 2 | 5 / 5 / 4 / 3 |
| Optimisation par recherche locale | 4 / 4 / 3 / 2 | 5 / 5 / 5 / 4 | 5 / 4 / 4 / 2 | 5 / 5 / 4 / 3 |
| Optimisation par simulation Monte-Carlo | 4 / 4 / 3 / 2 | 5 / 5 / 5 / 4 | 5 / 4 / 4 / 2 | 5 / 5 / 4 / 3 |
| V14.1 Recovery | 4 / 4 / 4 / 3 | 5 / 4 / 4 / 3 | 5 / 5 / 5 / 3 | 5 / 5 / 5 / 3 |

### Tickets perdants à cinq matchs

**2024-09-14** · Entraînement

| Modèle | Meilleur | Match | Joué / réel | P(réel) | DC admissible | Tickets couvrants | Cause principale |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Current | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/1 | PREDICTION_ERROR |
| V12.1 | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/3 | PREDICTION_ERROR |
| V13 | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/4 | PREDICTION_ERROR |
| V14-H | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/1 | PREDICTION_ERROR |
| A · Sans sélection V13 (même allocation) | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/4 | PREDICTION_ERROR |
| A · V13 avec partage | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/4 | PREDICTION_ERROR |
| C · V12.1 sans réallocation finale | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/3 | PREDICTION_ERROR |
| D · Sans passe de raffinement des marchés | 4/5 | Reading – Leyton Orient | 1X / 2 | 23,5 % | 12 · 74,5 % | 0/1 | DOUBLE_CHANCE_ERROR |
| F · Sans V14 | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/1 | PREDICTION_ERROR |
| Réglages partagés isolés (seuil standard) | 4/5 | Rotherham – Burton | 1 / X | 22,5 % | 1X · 81,6 % | 1/2 | PORTFOLIO_ALLOCATION_ERROR |
| Réglages partagés hérités de V13 | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/1 | PREDICTION_ERROR |
| Favoris | 4/5 | Rotherham – Burton | 1 / X | 22,5 % | 1X · 81,6 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Favoris protégés | 4/5 | Middlesbrough – Preston | 1 / X | 21,5 % | 1X · 84,1 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Scénarios alternatifs | 4/5 | Watford – Coventry | 12 / X | 27,9 % | 1X · 65,9 % | 0/1 | DOUBLE_CHANCE_ERROR |
| Branches | 3/5 | Middlesbrough – Preston | 1 / X | 21,5 % | 1X · 84,1 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Branches | 3/5 | Bolton – Huddersfield | 1X / 2 | 30,8 % | 12 · 72,3 % | 1/2 | PORTFOLIO_ALLOCATION_ERROR |
| Matchs pivots | 4/5 | Crystal Palace – Leicester | 1 / X | 24,2 % | 1X · 81,8 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Répartition par confiance | 4/5 | Middlesbrough – Preston | 1 / X | 21,5 % | 1X · 84,1 % | 1/2 | PORTFOLIO_ALLOCATION_ERROR |
| Couverture des doubles chances | 4/5 | Morecambe – Colchester | 12 / X | 28,2 % | X2 · 68,8 % | 0/1 | DOUBLE_CHANCE_ERROR |
| Couverture des nuls | 4/5 | Reading – Leyton Orient | 1X / 2 | 23,5 % | 12 · 74,5 % | 0/1 | DOUBLE_CHANCE_ERROR |
| Scénarios globaux | 4/5 | Bristol Rvs – Wigan | 1 / 2 | 28,2 % | 12 · 71,9 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Diversification par exposition | 4/5 | Rotherham – Burton | 1 / X | 22,5 % | 1X · 81,6 % | 1/2 | PORTFOLIO_ALLOCATION_ERROR |
| Minimisation des chevauchements | 4/5 | Brighton – Ipswich | 1 / X | 20,4 % | 1X · 85,2 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Diversification des scénarios | 4/5 | Brighton – Ipswich | 1 / X | 20,4 % | 1X · 85,2 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Couverture équilibrée | 4/5 | Peterboro – Lincoln | 12 / X | 26,2 % | 1X · 71,1 % | 0/1 | DOUBLE_CHANCE_ERROR |
| Portefeuille optimisé | 4/5 | Brighton – Ipswich | 1 / X | 20,4 % | 1X · 85,2 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Hybride | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/1 | PREDICTION_ERROR |
| Aléatoire pondérée | 4/5 | Middlesbrough – Preston | 12 / X | 21,5 % | 1X · 84,1 % | 1/2 | PORTFOLIO_ALLOCATION_ERROR |
| Optimisation combinatoire | 4/5 | Brighton – Ipswich | 1 / X | 20,4 % | 1X · 85,2 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Optimisation par recherche locale | 4/5 | Brighton – Ipswich | 1 / X | 20,4 % | 1X · 85,2 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Optimisation par simulation Monte-Carlo | 4/5 | Brighton – Ipswich | 1 / X | 20,4 % | 1X · 85,2 % | 0/1 | SCENARIO_SELECTION_ERROR |
| V14.1 Recovery | 4/5 | Liverpool – Nott'm Forest | 1X / 2 | 8,0 % | 12 · 85,8 % | 0/1 | PREDICTION_ERROR |

**2024-09-21** · Entraînement

| Modèle | Meilleur | Match | Joué / réel | P(réel) | DC admissible | Tickets couvrants | Cause principale |
| --- | --- | --- | --- | --- | --- | --- | --- |
| V13 | 4/5 | Huddersfield – Northampton | 1X / 2 | 11,2 % | 12 · 81,1 % | 0/4 | PREDICTION_ERROR |
| A · V13 avec partage | 4/5 | Huddersfield – Northampton | 1X / 2 | 11,2 % | 12 · 81,1 % | 0/4 | PREDICTION_ERROR |
| Favoris protégés | 4/5 | Stockport – Leyton Orient | 1X / 2 | 20,7 % | 12 · 73,4 % | 0/1 | DOUBLE_CHANCE_ERROR |

**2024-09-28** · Test

| Modèle | Meilleur | Match | Joué / réel | P(réel) | DC admissible | Tickets couvrants | Cause principale |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Couverture des doubles chances | 4/5 | Brentford – West Ham | 12 / X | 26,9 % | 1X · 70,0 % | 0/1 | DOUBLE_CHANCE_ERROR |
| Scénarios globaux | 4/5 | Shrewsbury – Rotherham | 12 / X | 28,6 % | X2 · 74,4 % | 1/2 | PORTFOLIO_ALLOCATION_ERROR |
| Couverture équilibrée | 4/5 | Middlesbrough – Stoke | X2 / 1 | 59,3 % | 1X · 81,3 % | 1/2 | PORTFOLIO_ALLOCATION_ERROR |

**2024-10-05** · Test

| Modèle | Meilleur | Match | Joué / réel | P(réel) | DC admissible | Tickets couvrants | Cause principale |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B · Sans optimisation du portefeuille Current | 4/5 | Bolton – Shrewsbury | 1 / X | 19,8 % | 1X · 86,6 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Favoris | 4/5 | Bolton – Shrewsbury | 1 / X | 19,8 % | 1X · 86,6 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Branches | 4/5 | Bolton – Shrewsbury | 1 / X | 19,8 % | 1X · 86,6 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Couverture 1X2 | 4/5 | Bolton – Shrewsbury | 1 / X | 19,8 % | 1X · 86,6 % | 0/1 | SCENARIO_SELECTION_ERROR |
| Scénarios globaux | 4/5 | Bolton – Shrewsbury | 1 / X | 19,8 % | 1X · 86,6 % | 0/1 | SCENARIO_SELECTION_ERROR |

### Décisions issues de l’audit

- **Point de départ de la régression utilisateur.** Indéterminé avec les données livrées. Sur les deux journées hors échantillon, toutes les références versionnées à cinq matchs trouvent au moins un parfait. Le corpus ne reproduit donc pas le constat initial d’un seul modèle gagnant.
- **Changement confirmé.** La fuite des seuils V13 vers les réglages partagés est une régression d’isolation. À cinq matchs, les deux profils de seuils donnent les mêmes scores sur les deux journées de test. L’écart observé à l’entraînement ne permet pas de désigner ce changement comme cause de la baisse chez l’utilisateur.
- **Mécanisme à reprendre.** Recovery choisit Progressive 4 (V12) à cinq matchs d’après l’entraînement. Il produit 6/8 tickets parfaits contre 4/8 pour Current. Le taux d’au moins un parfait reste égal sur les deux journées.
- **Mécanismes à surveiller.** À dix matchs, V14-H réduit le nombre de journées à 9+ par rapport à Current, sans augmenter le nombre de journées parfaites. À vingt matchs, Current atteint 18+ plus souvent que les branches V12, V12.1 et V13. Les longueurs sont évaluées séparément.
- **Pourquoi les perdants échouent.** Les tableaux identifient les issues et leur couverture réelle. Une double chance admissible absente signale une couverture manquante. Une issue couverte ailleurs signale un problème d’assemblage. Les autres étiquettes sont des signaux et ne prouvent pas qu’un correctif pré-match aurait changé le résultat.
- **Déploiement.** Conserver le correctif d’isolation et le moteur Current par défaut. Progressive 4 est le candidat de récupération pour augmenter le nombre de 5/5 par portefeuille sur ce corpus. Il faut le test original puis davantage de journées indépendantes pour valider un gain sur le taux de journées avec au moins un parfait.
