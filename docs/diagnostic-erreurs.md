# Diagnostic des erreurs de prévision

## Défauts corrigés

- Le backtest acceptait les cotes des saisies manuelles après connaissance du résultat. Le corpus admissible utilise désormais les archives de clôture ou la première capture locale horodatée avant le coup d’envoi et assortie d’un résultat. Les prévisions révisées sont ajoutées au journal sans réécrire la capture précédente.
- Le benchmark par longueur pouvait associer les cotes de clôture de plusieurs jours et horaires. Il utilise maintenant le plus grand groupe de coups d’envoi simultanés, du même pays, pour chaque journée. Le choix du groupe dépend du calendrier et de la disponibilité des cotes. Les résultats sont joints après la construction des tickets.
- Les issues intégrées sont prioritaires sur les saisies locales de même identifiant. Les générations existantes restent consultables. Les dates passées sans preuve de capture préalable sont affichées comme rejeu, rétrospective ou horodatage non vérifiable, selon les données disponibles.

Les captures s’appuient sur l’horloge locale de l’application. Un horaire à fuseau explicite est comparé directement. Pour une date sans fuseau, seule une capture avant la première heure plausible du jour permet le classement avant-match. Les cotes archivées n’ont pas d’horodatage de publication par prix. Le rejeu suppose que la cote de clôture était disponible avant le coup d’envoi correspondant.

## Erreurs et biais descriptifs

La référence est le premier rang 1X2 sur les 160 rencontres archivées. Elle valide 82 sélections (51,25 %) et en manque 78. Parmi ces erreurs, 41 sont des nuls non anticipés et 37 des victoires de l’autre équipe. Les étiquettes secondaires peuvent se chevaucher. Un résultat isolé n’établit pas la cause de l’échec.

| Événement | Probabilité moyenne de marché | Fréquence observée | Observé − attendu |
|---|---:|---:|---:|
| Premier rang 1X2 | 49,18 % | 51,25 % | +2,07 pts |
| Nul | 25,57 % | 25,63 % | +0,05 pt |
| Dernier rang 1X2 | 23,54 % | 21,25 % | −2,29 pts |

La référence n’indique aucune surestimation systématique des favoris ni de sous-estimation systématique des nuls dans cet échantillon. L’issue de dernier rang est un rang 1X2 et peut être le nul. Les groupes ne sont donc pas mutuellement exclusifs. Les archives n’incluent pas de prix double chance. Le diagnostic liste les contrefactuels cotés lorsqu’ils existent dans les données utilisateur, et les distingue d’une couverture théorique. Les fréquences de sélection, les tranches de cote et les groupes de confiance permettent de localiser des écarts, sans identifier à eux seuls un biais de l’algorithme.

## Calibration avant et après essai

81 rencontres d’entraînement jusqu’au 21 septembre 2024, 39 de validation le 28 septembre et 40 de test le 5 octobre. Les estimateurs sont ajustés par classe 1X2, puis renormalisés. Platt utilise une régression logistique régularisée sur le logit. L’isotonique utilise PAV puis un mélange monotone avec le marché. Les intervalles de dix points utilisent un lissage vers le marché. Les hyperparamètres et le candidat sont choisis sur le log loss de validation. Les probabilités de marché servent de référence.

| Modèle | Log loss validation | Brier test | Log loss test |
|---|---:|---:|---:|
| Marché | 0,9655 | 0,6159 | 1,0194 |
| Platt | 0,9692 | 0,6223 | 1,0308 |
| Isotonique | 0,9668 | 0,6200 | 1,0252 |
| Intervalles | 0,9642 | 0,6307 | 1,0440 |

L’essai par intervalles a été retenu en validation et dégrade les deux scores en test. Les deux autres essais dégradent aussi ces scores. Les probabilités et seuils de production restent ceux du marché et de la configuration existante. Pour proposer une validation prospective d’un candidat, l’application exige au moins 200 matchs d’entraînement, 150 matchs sur huit dates de test, une meilleure validation et des intervalles bootstrap appariés par date favorables sur les deux métriques. Ces seuils sont des garde-fous opérationnels, pas une garantie statistique. Les quatre dates archivées ne permettent pas d’estimer ces intervalles.

## Backtest par longueur

Le plus grand groupe simultané compte respectivement 30, 32, 29 et 31 rencontres sur les quatre dates. Les moyennes ci-dessous utilisent uniquement les dates où les deux algorithmes ont produit trois tickets, méthode Favoris et configuration de référence.

| Longueur | Dates communes | Moyenne glouton | Moyenne Beam hiérarchique | Tickets intégralement corrects |
|---|---:|---:|---:|---|
| 10 | 4 | 5,17 | 5,42 | 0/12 pour chaque algorithme |
| 20 | 4 | 10,00 | 10,83 | 0/12 pour chaque algorithme |
| 30 | 2 | 17,00 | 17,17 | 0/6 pour chaque algorithme |
| 40 | 0 | — | — | Cohorte insuffisante |
| 50 | 0 | — | — | Cohorte insuffisante |

Le Beam a construit trois tickets supplémentaires de 30 matchs sur une date où le glouton a échoué. Ces tickets restent consultables dans le tableau par journée. Le bootstrap par période demande au moins cinq périodes et de la variabilité. Les tickets d’une même journée peuvent se chevaucher. Les comparaisons sont descriptives et ne reproduisent pas les séries particulières de 9/10 et 16/20 évoquées dans la demande.

## Vérifications

Les tests couvrent l’immuabilité des captures, l’exclusion des observations rétrospectives, la priorité des résultats archivés, les doubles chances, l’indépendance du choix des hyperparamètres vis-à-vis du test et les intervalles historiques sur des périodes informatives. Le parcours Chrome couvre le détail d’une erreur, la courbe de calibration, les cohortes insuffisantes et le rendu mobile.
