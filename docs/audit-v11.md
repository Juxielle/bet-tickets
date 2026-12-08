# V11 · Audit avant modification du moteur

La réussite complète décroît mécaniquement avec la longueur. À probabilité constante de 75 % par sélection, sous indépendance, un ticket de quatre matchs a une probabilité de 31,64 % de réussir, contre 5,63 % à dix et 0,317 % à vingt. Des tickets qui partagent les mêmes sélections échouent souvent ensemble. Une bonne moyenne de hits peut donc coexister avec peu de tickets parfaits.

## Parcours des méthodes existantes

Les 20 méthodes partagent le classement des issues exactes à partir des probabilités de marché ou de l’instantané V10.1. Les doubles chances couvrent deux issues, sont proposées seulement avec une cote, et restent soumises aux contraintes du générateur. Le score, la confiance, l’incertitude et le classement des six marchés proviennent des mêmes fonctions.

| Méthodes | Différence de classement et de construction |
|---|---|
| Favoris et Favoris protégés | Priment le favori exact ou sa couverture. Le coût en cote et les contraintes viennent du moteur commun. |
| Scénarios alternatifs, Branches | Bonifient les deux premières issues ou alternent certains choix selon la position du ticket. |
| Matchs pivots | Sélectionne les ancres selon la probabilité du favori, bonifie fortement son issue et varie les alternatives sur les autres matchs. |
| Répartition par confiance | Applique des classes et cibles de composition qui varient entre tickets. |
| Couverture 1X2, des doubles chances et des nuls | Priment respectivement les marchés simples, les protections cotées et les nuls admissibles sur les matchs serrés. |
| Scénarios globaux | Alterne des familles de scénarios selon le ticket. |
| Diversification par exposition, Minimisation des chevauchements, Diversification des scénarios | Augmentent les pénalités de répétition et de chevauchement ou la récompense de diversité. |
| Couverture équilibrée, Portefeuille optimisé, Hybride | Renforcent la nouveauté des issues, limitent le départage aléatoire ou combinent ancrage, classe de confiance et familles de scénarios. |
| Aléatoire pondérée, Combinatoire, Recherche locale, Monte-Carlo | Changent le parcours des candidats ou leur sélection finale. Combinatoire est bornée, Monte-Carlo classe des finalistes partagés par tirage. |
| Pivots universels, Max Hit et Error Coverage | Ajustent les quotas par profil, maximisent surtout les hits attendus ou mesurent la masse d’erreurs du favori couverte. |
| Beam et Multi-Market V7 | Construisent des états partiels, élaguent par largeur et famille, puis classent les portefeuilles complets avec prix, couverture et co-défaillance. |
| V8 | Raffine des finalistes de V7 selon la probabilité exacte d’au moins un ticket parfait et utilise les seuils voisins pour le départage. |

Les méthodes héritent des limites de taille, du budget d’évaluation et des mêmes validations de cotes, d’exposition, de chevauchement et d’unicité. La diversité des tickets est mesurée selon les matchs et marchés communs. Elle ne garantit pas une complémentarité des issues couvertes.

## Hypothèses à vérifier

- Le parcours automatique bascule vers Beam aux grandes tailles. Les candidats élagués ne peuvent plus gagner ensuite, et le nombre de variantes explose. Le même écart de qualité local peut coûter davantage sur un ticket long.
- Le nombre de pivots classiques est fixe par défaut. À quatre matchs, une ancre représente une part importante du ticket. À vingt, la même règle laisse la plupart des matchs au classement général.
- L’alternance par emplacement et les scores moyens peuvent préserver des tickets différents tout en accumulant des erreurs partagées. La couverture d’un résultat sur un autre ticket ne garantit pas qu’elle se combine avec les autres bonnes issues.
- Le choix du pool devient important. Quand le ticket occupe presque tous les matchs disponibles, les possibilités de retirer une rencontre incertaine disparaissent. Les optimisations restantes changent alors principalement les marchés.
- L’écart observé par l’utilisateur entre quatre et plus de quatre matchs ne permet pas à lui seul de conclure. Le rejeu doit mesurer les seuils 80 %, 90 % et 100 %, les scores bruts et les probabilités par période.

Le rejeu V11 fixe le protocole avant l’évaluation et conserve les sorties V7 et Matchs pivots comme références.
