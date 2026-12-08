import { defaults, doubles, singles, type Config, type Market, type Match, type Pick, type Single, type Ticket } from './types'

export const coverage = { '1X': ['1','X'], X2: ['X','2'], '12': ['1','2'] } as const
export const implied = (odds: number) => 1 / odds
export const product = (values: number[]) => values.reduce((total, value) => total * value, 1)
export function analyze(match: Match, config: Config = defaults, useForecast=true) {
  const raw = Object.fromEntries(singles.map(key => [key, implied(match.odds[key])])) as Record<Single, number>
  const sum = singles.reduce((total, key) => total + raw[key], 0)
  const probability = {} as Record<Market, number>
  for (const key of singles) probability[key] = (useForecast ? match.forecast?.probability[key] : undefined) ?? raw[key] / sum
  for (const key of doubles) probability[key] = coverage[key].reduce((total, outcome) => total + probability[outcome], 0)
  const [favorite, alternative, outsider] = [...singles].sort((a, b) => probability[b] - probability[a])
  const gap = probability[favorite] - probability[alternative]
  const spread = probability[favorite] - probability[outsider]
  const protectedMarket: Market | undefined = favorite === '1' ? '1X' : favorite === '2' ? 'X2' : undefined
  const concentration = singles.reduce((total,key)=>total+probability[key]**2,0)
  const balance = (1-concentration)/(2/3)
  const uncertainty = -singles.reduce((total,key)=>total+probability[key]*Math.log(probability[key]),0)/Math.log(3)
  const risk = 1-probability[favorite]
  const profile = probability[favorite]*100 >= config.strongFavorite ? 'Favori très marqué' :
    uncertainty*100 >= config.uncertaintyThreshold ? 'Match à forte incertitude' :
    gap*100 <= config.evenGap ? 'Match très équilibré' :
    gap*100 <= config.moderateGap ? 'Match relativement équilibré' : 'Favori modéré'
  return { raw, sum, overround:sum, margin:sum-1, probability, favorite, alternative, outsider, gap, spread, protectedMarket,
    profile, concentration, balance, uncertainty, risk, tied:gap<1e-12 }
}
export function overlap(a: Pick[], b: Pick[]) {
  const ids = new Set(b.map(pick => pick.match.id))
  const count = a.filter(pick => ids.has(pick.match.id)).length
  return { count, ratio: count / (Math.min(a.length, b.length) || 1) }
}
export function distance(a: Pick[], b: Pick[]) {
  const left = new Map(a.map(pick => [pick.match.id, pick.market]))
  const right = new Map(b.map(pick => [pick.match.id, pick.market]))
  const ids = [...new Set([...left.keys(), ...right.keys()])]
  return ids.filter(id => left.get(id) !== right.get(id)).length / (ids.length || 1)
}
export function ticketStats({picks, stake}: Ticket) {
  const odds = product(picks.map(pick => pick.odds))
  const gross = stake * odds
  const logChance = picks.reduce((sum,pick)=>sum+Math.log(pick.probability),0)
  return { odds, gross, profit: gross - stake, chance: Math.exp(logChance), logChance,
    favorites: picks.filter(pick => pick.scenario === 'Favori').length,
    alternatives: picks.filter(pick => pick.scenario === 'Alternatif').length }
}
