import { analyze, coverage } from './calculations'
import { doubles, singles, type Config, type Pick } from './types'
export const methods = ['', 'Favoris', 'Favoris protégés', 'Scénarios alternatifs', 'Branches', 'Matchs pivots', 'Répartition par confiance', 'Couverture 1X2', 'Couverture des doubles chances', 'Couverture des nuls', 'Scénarios globaux', 'Diversification par exposition', 'Minimisation des chevauchements', 'Diversification des scénarios', 'Couverture équilibrée', 'Portefeuille optimisé', 'Hybride', 'Aléatoire pondérée', 'Optimisation combinatoire', 'Optimisation par recherche locale', 'Optimisation par simulation Monte-Carlo']
export function preference(p: Pick, a: ReturnType<typeof analyze>, slot: number, index: number, pivot: boolean, c: Config) {
  const favorite = p.market === a.favorite
  const alternative = p.market === a.alternative
  const prudent = p.market === a.protectedMarket
  const double = p.market in coverage
  const draw = p.market === 'X'
  const group = a.probability[a.favorite]*100 >= c.high ? 0 : a.probability[a.favorite]*100 >= c.medium ? 1 : 2
  const global = [favorite, draw && a.gap < .12 || favorite && a.gap >= .12, p.market === a.outsider || alternative, favorite || prudent][slot % 4]
  switch(c.method) {
    case 1: return favorite ? 6 : prudent && a.gap < .12 ? 5 : 0
    case 2: return prudent ? 9 : favorite ? 3 : 0
    case 3: return favorite || alternative ? 5 : 0
    case 4: return (slot > 0 && (slot + index)%3 === 0 ? alternative : favorite) ? 6 : 0
    case 5: return pivot ? (favorite ? 12 : 0) : (slot % 2 ? alternative : favorite) ? 4 : 1
    case 6: return favorite ? 4 : 0
    case 7: return double ? 0 : 5 + 2*Number(p.market === singles[(slot+index)%3])
    case 8: return double ? 6 + 2*Number(p.market === doubles[(slot+index)%3]) : 0
    case 9: return draw && a.gap < .12 ? 8 : favorite ? 3 : 0
    case 10: return global ? 6 : 0
    case 14: return p.probability >= .18 ? 2 : 0
    case 16: return 6*Number(pivot && favorite) + 2*Number(global) + Number(group === slot%3) + 2*Number((slot+index)%3 === 0 && alternative)
    default: return 0
  }
}
