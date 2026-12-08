# Audit avant V6

La saisie et les imports acceptent déjà les six cotes. Le calcul 1X2 normalise les trois inverses. Les doubles chances additionnent deux probabilités d’issues. Elles sont indisponibles à la génération si leur cote est absente. La simulation vérifie chaque marché à partir de l’issue unique du match.

La matrice V4 contient déjà les six marchés, mais Beam coupe la liste à quatre candidats par défaut. Le score V4 favorise certaines issues ou quotas selon la méthode et ne compare pas explicitement le gain de couverture à la baisse de cote. Les réglages antérieurs séparent permission de double chance et contraintes globales. Le comparateur peut déjà mettre en évidence des marchés cotés après une erreur.

Les 160 lignes intégrées sont des archives anglaises et ne contiennent que les prix 1X2. Aucun marché double chance ne doit leur être ajouté. Le dépôt contient le moteur courant et les chemins V2 à V4, mais aucune implémentation V5 ni artefact de référence V5. Les benchmarks doivent expliciter ces deux limites. Les tests synthétiques servent à vérifier les mécanismes, sans servir de preuve de performance historique.
