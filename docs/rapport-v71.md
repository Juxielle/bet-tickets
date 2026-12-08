# V7.1 · Allocation des scénarios entre tickets

**V7.1 reste expérimentale.** Elle répartit mieux le risque sur certaines séries, dont Oxford–Burnley. Sur le test chronologique, elle réduit la moyenne des hits aux trois longueurs évaluables. Aucun gain statistiquement significatif n’est établi.

## Périmètre et méthode

Le rejeu compare V7 Multi-Market à V7.1 sur les mêmes tickets initiaux et les mêmes matchs. Il couvre 33 tickets par version sur 11 séries, dont 15 tickets par version sur cinq séries de test. Les séries représentent 210 places de match, dont 90 en test, avec des recouvrements entre longueurs. Le test comprend 50 matchs distincts répartis sur deux dates. Le 30-matchs ne dispose que d’une date de test. Aucune cohorte simultanée n’atteint 40 ou 50 matchs.

Le moteur calcule les probabilités à partir des cotes pré-match. Il fige les sélections stables et verrouillées, teste les marchés cotés et autorisés sur les autres matchs, puis applique le meilleur swap à score strictement croissant sous les contraintes du générateur. Toutes les séries ont convergé avant la limite de 20 balayages. Le nombre de doubles chances découle du score et des contraintes du portefeuille.

Le score combine les hits attendus par ticket, les probabilités que le meilleur ticket franchisse les seuils, la couverture des issues et une récompense décroissante pour les tickets supplémentaires couvrant une même issue sur les matchs ouverts. La concentration mesure la probabilité moyenne que deux tickets manquent la même issue d’un match. La similarité est le Jaccard pondéré par la probabilité des issues couvertes, moyenné sur les paires de tickets.

Les swaps réutilisent les mêmes 2 048 tirages. Les probabilités publiées utilisent 16 384 autres tirages. Le modèle suppose les matchs indépendants et partage la même issue d’un match entre tous les tickets. Les résultats historiques interviennent après la construction. Les deux premières dates restent en validation et les deux dernières en test, conformément au protocole V7.

## Résultats observés sur le test

| Matchs | Tickets par version | Moyenne V7 → V7.1 | Médiane | Maximum | Meilleur ticket moyen par série | ≥80 % | ≥90 % | 100 % |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 6 | 8,17 → 7,83 | 8 → 8 | 9 → 9 | 8,50 → 8,50 | 100 % → 83,3 % | 16,7 % → 16,7 % | 0 % → 0 % |
| 20 | 6 | 15,67 → 15,33 | 16 → 15 | 18 → 18 | 17,00 → 16,50 | 66,7 % → 16,7 % | 16,7 % → 16,7 % | 0 % → 0 % |
| 30 | 3 | 23,00 → 22,00 | 24 → 21 | 26 → 25 | 26,00 → 25,00 | 66,7 % → 33,3 % | 0 % → 0 % | 0 % → 0 % |

Les taux ci-dessus sont des fréquences par ticket. Les seuils du tableau suivant donnent les probabilités simulées qu’au moins un ticket les atteigne, moyennées par série.

| Matchs | Couverture des issues | Similarité | Concentration | P(80 %+) | P(90 %+) | P(total) |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 98,94 % → 98,94 % | 58,86 % → 56,92 % | 6,05 % → 5,66 % | 88,50 % → 88,91 % | 54,31 % → 54,57 % | 14,35 % → 13,73 % |
| 20 | 99,39 % → 99,39 % | 56,51 % → 57,54 % | 5,46 % → 5,93 % | 76,75 % → 77,75 % | 20,33 % → 21,46 % | 0,74 % → 0,80 % |
| 30 | 98,50 % → 99,39 % | 58,69 % → 57,25 % | 6,87 % → 6,25 % | 62,73 % → 66,10 % | 7,09 % → 8,06 % | 0,03 % → 0,04 % |

## Bilan des swaps

| Période | Essayés | Acceptés au score pré-match | Hit gagné | Hit perdu | Hit inchangé | Non retenus |
|---|---:|---:|---:|---:|---:|---:|
| Validation | 4 035 | 46 | 15 | 9 | 22 | 3 989 |
| Test | 4 845 | 62 | 13 | 20 | 29 | 4 783 |
| Total | 8 880 | 108 | 28 | 29 | 51 | 8 772 |

Aucun swap accepté n’a été annulé. Parmi les alternatives non retenues, 8 757 n’amélioraient pas le score et 15 étaient supplantées par un meilleur swap au même emplacement. Les gains observés comparent chaque marché sortant au marché entrant sur le match concerné, au moment du swap.

## Oxford–Burnley

Pour la série de 10 matchs du 28 septembre, le nul valait **26,87 %** avant match. La stabilité du match est de 20,43 % et son incertitude de 91,38 % selon les scores V7.1.

| | Ticket 1 | Ticket 2 | Ticket 3 | Tickets couvrant le nul |
|---|---|---|---|---:|
| V7 | 12 | X2 | 12 | 1 |
| V7.1 | 1X | X2 | 12 | 2 |

Le swap **12 → 1X** sur le ticket 1 ajoute le nul et retire la victoire visiteuse de ce ticket. **X2** reste sur le ticket 2 et continue de couvrir le nul et la victoire visiteuse. Les trois issues passent d’une allocation de 2, 1 et 3 tickets à 2, 2 et 2. La couverture du match était déjà de 100 % et le reste. Aucun swap ultérieur sur le ticket 2 n’a franchi le critère de gain global.

Au moment de ce swap, le score de recherche augmente de 0,00046. Les hits attendus moyens baissent de 0,057, la similarité de 2,96 points et la concentration de 0,90 point. Sur les tirages de recherche, P(8+) augmente de 0,59 point, P(9+) baisse de 1,07 point et P(10) de 0,44 point. Après tous les swaps de la série, les scores observés restent **9, 8, 8**.

Reproduction avec **node scripts/bench-ceiling.mjs rapport-v71.json**. Le détail est accessible dans **Backtesting → V7 · Diagnostic du dernier match → V7.1 · Allocation des scénarios entre les tickets** après exécution du benchmark.
