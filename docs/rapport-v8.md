# V8 · Fréquence des tickets 20/20

La probabilité modélisée d’obtenir au moins un 20/20 passe de **0,674 % à 1,075 %** sur le test chronologique, soit **+0,402 point** avant arrondi. Aucun 20/20 n’a été observé dans les deux versions. V8 est disponible à titre expérimental dans Backtesting. Les données actuelles ne justifient pas son activation pour la génération habituelle.

## Protocole

Le benchmark utilise 33 tickets par stratégie sur 11 séries, dont 15 tickets par stratégie sur cinq séries de test, toutes longueurs confondues. Les séries de 20 matchs totalisent 80 matchs et 12 tickets par stratégie, dont 40 matchs distincts et six tickets par stratégie sur les deux dates de test. Les six stratégies utilisent exactement les mêmes matchs par série et trois emplacements de tickets. A réplique le meilleur ticket individuel obtenu. B effectue trois recherches indépendantes avec des graines différentes. Elles ont convergé vers des tickets identiques dans ces essais, ce que la colonne des doublons rend visible.

Les 14 et 21 septembre 2024 servent de validation. Les 28 septembre et 5 octobre restent réservés au test. Les objectifs et contraintes sont fixes, sans ajustement sur les issues. Les probabilités sont calculées à partir du 1X2 pré-match. Les doubles couvrent explicitement deux des trois issues et seules les cotes existantes sont admissibles à la génération.

V8 part du portefeuille Multi-Market construit par Beam Search et teste des substitutions sur ses matchs incertains. Chaque modification est évaluée sur tout le portefeuille. Le calcul exact sous indépendance propage la masse des scénarios et regroupe les chemins qui laissent le même sous-ensemble de tickets encore parfaits. Les scénarios couverts par plusieurs tickets ne sont comptés qu’une fois. Ce calcul préserve le signal de recherche pour les événements trop rares pour être estimés précisément avec quelques milliers de tirages. Les égalités sont départagées par les seuils N−1 et N−2, le maximum attendu et les hits moyens sur 1 024 tirages communs. Les indicateurs finaux des seuils voisins et du maximum attendu utilisent 20 000 tirages séparés. La criticité est le gain contrefactuel de probabilité parfaite si toutes les issues du match étaient couvertes par tous les tickets.

Les principales contraintes de génération, les sélections stables et les verrous sont conservés. Chaque remplacement doit améliorer l’objectif global par ordre de priorité. Les doublons exacts sont écartés par la validation du générateur. Les cotes combinées restent soumises aux bornes de la configuration. Aucun quota de doubles chances n’a été ajouté.

## Résultats à 20 matchs sur les dates de test

Probabilité modélisée qu’au moins un ticket du portefeuille atteigne le seuil, moyennée sur les deux journées.

| Stratégie | P(20/20) | P(19+) | P(18+) | P(17+) | P(16+) | Max. attendu | Max. observé moyen / médian |
|---|---:|---:|---:|---:|---:|---:|---:|
| A · Meilleur individuel | 0,428 % | 3,095 % | 10,860 % | 26,260 % | 46,568 % | 15,245 | 17 / 17 |
| B · Indépendants | 0,428 % | 3,095 % | 10,860 % | 26,260 % | 46,568 % | 15,245 | 17 / 17 |
| C · Hybride diversifié | 0,858 % | 6,255 % | 22,345 % | 49,915 % | 77,032 % | 16,482 | 17 / 17 |
| D · V8 Exact-Hit | **1,075 %** | **7,295 %** | **23,043 %** | 46,578 % | 70,305 % | 16,294 | **18 / 18** |
| E · Multi-Market V7 | 0,674 % | 5,372 % | 20,595 % | 47,393 % | 76,455 % | 16,431 | 17 / 17 |
| F · Monte Carlo V7.1 | 0,716 % | 5,725 % | 21,775 % | 49,140 % | 77,695 % | 16,477 | 16,5 / 16,5 |

| Mesure observée ou structurelle | V7 | V8 |
|---|---:|---:|
| Tickets parfaits | 0/6 | 0/6 |
| Séries avec ≥19 hits | 0/2 | 1/2 |
| Séries avec ≥18 hits | 1/2 | 1/2 |
| Séries avec ≥17 hits | 1/2 | 2/2 |
| Séries avec ≥16 hits | 2/2 | 2/2 |
| Doublons exacts moyens par portefeuille | 0 | 0 |
| Couverture moyenne d’au moins un ticket par issue et par match | 99,39 % | 90,04 % |
| Doubles chances moyennes par ticket | 19 | 19 |
| Swaps acceptés en test | 0 | 59 |

V8 progresse de **0,540 % à 0,919 %** sur la première journée de test et de **0,807 % à 1,231 %** sur la seconde. Elle concentre davantage la masse couverte sur des combinaisons cohérentes de 20 issues, avec une baisse de la couverture marginale et du maximum attendu. Le passage observé de 18/20 à 19/20 sur une date et de 16/20 à 17/20 sur l’autre ne valide pas une hausse de fréquence des 20/20. Les tickets partageant les mêmes matchs, les unités de test indépendantes sont les deux journées.

## Autres tailles

| Matchs | Tickets de test par stratégie | P(parfait) V7 → V8 | P(N−1 ou mieux) | P(N−2 ou mieux) | Max. attendu | Max. observé moyen |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 6 | 14,394 % → 16,697 % | 54,170 % → 54,808 % | 88,502 % → 85,938 % | 8,556 → 8,544 | 8,5 → 8,5 |
| 30 | 3 | 0,031 % → 0,063 % | 0,325 % → 0,690 % | 1,990 % → 3,005 % | 24,061 → 23,886 | 26 → 25 |

## Derniers matchs manqués et cas historiques

Le 28 septembre, le portefeuille V8 termine à 15, 17 et 19 hits. Le ticket à 19/20 manque **Leyton Orient–Wrexham**. Les trois tickets sélectionnent **12**, ce qui laisse le nul sans couverture malgré une probabilité pré-match de **29,86 %**. Ce match arrive en tête de la criticité du portefeuille. Le résultat historique sert à établir ce diagnostic après génération.

Le 5 octobre, V8 atteint 16, 17 et 14 hits. Charlton–Birmingham, Coventry–Sheffield Wednesday et Swansea–Stoke reviennent chacun deux fois parmi les erreurs des tickets de 16 à 19 hits de cette série.

Aucune des six stratégies ne produit de 20/20 sur les quatre séries de 20 matchs de l’archive rejouée. Les tickets stockés dans le navigateur de l’utilisateur peuvent être examinés dans le panneau V8 dès que les 20 résultats sont renseignés. Le panneau présente la méthode, le nombre de doubles, les 20 probabilités, l’incertitude et le nombre de tickets concurrents qui couvraient chaque issue réelle.

Reproduction avec **node scripts/bench-v8.mjs rapport-v8.json**. Le fichier de sortie comprend les séries, les scores individuels, les six marchés, les matrices de couverture et les swaps.
