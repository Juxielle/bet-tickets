import { z } from 'zod'
import { defaults, MAX_TICKET_MATCHES, doubles, markets, predictionModes, singles, type Config, type Match } from './types'
export const decimal = (value: unknown) => typeof value === 'string' ? Number(value.trim().replace(',', '.')) : value
const odds = z.preprocess(decimal, z.number().finite().gt(1, 'La cote doit être supérieure à 1'))
const optionalOdds = z.preprocess(value => typeof value === 'string' && !value.trim() || value === null ? undefined : value, odds.optional())
export const matchSchema = z.object({
  id: z.string().min(1).default(() => crypto.randomUUID()),
  sport: z.string().trim().default('Football').transform(value => value || 'Football'),
  country: z.string().trim().default(''), league: z.string().trim().default(''),
  category: z.string().trim().default('Seniors'), date: z.string().trim().default(''),
  home: z.string().trim().min(1, 'Équipe domicile requise'),
  away: z.string().trim().min(1, 'Équipe extérieure requise'),
  odds: z.object({ '1': odds, X: odds, '2': odds, '1X': optionalOdds, X2: optionalOdds, '12': optionalOdds }),
}).refine(match => match.home.toLocaleLowerCase() !== match.away.toLocaleLowerCase(), {path:['away'], message:'Les équipes doivent être distinctes'})
export function parseMatch(value: unknown): Match {
  const result = matchSchema.safeParse(value)
  if (!result.success) throw new Error(result.error.issues.map(issue => issue.path.join('.') + ' — ' + issue.message).join(' · '))
  return result.data
}
export const columns = ['sport', 'country', 'league', 'category', 'date', 'home', 'away', ...markets] as const
export type Row = Record<typeof columns[number], string>
export const emptyRow = (): Row => ({ sport: 'Football', country: '', league: '', category: 'Seniors', date: '', home: '', away: '', '1':'', X:'', '2':'', '1X':'', X2:'', '12':'' })
export const toRow = (match: Match): Row => ({ ...emptyRow(), sport:match.sport, country:match.country, league:match.league, category:match.category, date:match.date, home:match.home, away:match.away, ...Object.fromEntries(markets.map(key => [key, match.odds[key]?.toString().replace('.', ',') ?? ''])) })
export function fromRow(row: Row, id?: string) {
  return parseMatch({ ...row, id, odds:Object.fromEntries([...singles,...doubles].map(key => [key,row[key]])) })
}
export function checkConfig(config: Config) {
  if (![0,1,2,3,4,5,6].includes(config.matchSelection ?? 0)) return "Mode V13 inconnu."
  if (![0,1,2,3,4].includes(config.lastMile ?? 0)) return 'Mode V12.1 inconnu.'
  if (![0,1,2,3,4,5].includes(config.longBuilder ?? 0)) return 'Mode V12 inconnu.'
  if (![0,1,2].includes(config.sizeAdaptive ?? 0)) return 'Mode V11 inconnu.'
  if (!predictionModes.includes(config.predictionMode)) return 'Mode de prédiction inconnu.'
  const decimalKeys = ['protectionCost','marketStableBonus','marketProbabilityWeight','marketPriceWeight','marketCoverageWeight','marketRiskWeight','marketConfidenceWeight','marketGapWeight','marketProtection','marketSharedRisk','pivotWeight','pivotStableBonus','pivotTrapPenalty','pivotWeightProbability','pivotWeightGap','pivotWeightUncertainty','pivotWeightRisk','pivotWeightExposure','pivotWeightDiversity','pivotWeightCover','pivotWeightImpact','qualityMargin','qualityGap','qualityStability','qualityAgreement','qualityCertainty','qualityHistory','qualityStress','qualityA','qualityB','pivotCoverage','riskFloor','adaptiveQuality','adaptiveFailure','adaptiveWeak','minSelectionProbability','budget','maxDoubles','strongFavorite','evenGap','moderateGap','uncertaintyThreshold','marketConfidence','marketQuality','riskPenalty','oddsTarget','oddsPenalty','violationPenalty','minOdds','maxOdds','stake','probability','variation','coverage','shared','repetition','payout','medium','high','drawProbability','pivotPercent','overlap']
  for (const [key, initial] of Object.entries(defaults)) {
    if (typeof initial !== 'number') continue
    const value = config[key as keyof Config]
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (!decimalKeys.includes(key) && !Number.isSafeInteger(value))) return 'Vérifiez les nombres, qui doivent être finis et positifs ou nuls.'
  }
  if (config.seed>4294967295 || config.profile>3 || config.algorithm>9 || config.simulations<100 || config.simulations>100000 || config.maxDoubles>100 || config.strongFavorite>100 || config.evenGap>config.moderateGap || config.moderateGap>100 || config.uncertaintyThreshold>100) return 'Vérifiez les profils, seuils et le nombre de simulations (100 à 100 000).'
  if ([config.pivotPlausibility,config.pivotStableProbability,config.pivotStableGap,config.pivotTrapProbability,config.pivotTrapGap].some(n=>n>100) || config.pivotTrapProbability>config.pivotStableProbability) return 'Seuils de pivots invalides.'
  if (config.marketMask>63 || config.marketObjective>4) return 'Objectif ou filtre multi-marchés invalide.'
  if (config.adaptiveMode>4 || config.qualityStress<=0 || config.qualityStress>50 || config.qualityA>100 || config.qualityB>config.qualityA || config.pivotCoverage>100 || config.riskFloor>100) return 'Paramètres adaptatifs invalides.'
  if (config.minSelectionProbability>100 || config.computeLevel>2 || config.beamWidth>500 || config.beamDepth<1 || config.beamDepth>50 || config.candidatesPerMatch<1 || config.candidatesPerMatch>6 || config.beamFinals<1 || config.beamFinals>100 || config.beamDiversity>5 || config.grouping>3 || config.goal>4 || config.evaluationBudget>2000000 || config.timeBudget>120000 || config.localIterations>10000) return 'Vérifiez les limites du budget et les paramètres du Beam Search.'
  if (config.count < 1 || config.count > 30 || [config.fixed,config.min,config.max].some(size => size > MAX_TICKET_MATCHES) || (!config.fixed && (config.min < 1 || config.max < config.min))) return 'Choisissez 1 à 30 tickets et une taille cohérente de 1 à 50 matchs.'
  if (config.overlap > 100 || config.high > 100 || config.medium > config.high || config.drawProbability > 100 || config.pivotPercent > 100) return 'Vérifiez les pourcentages et les seuils de confiance.'
  if (config.minOdds && config.maxOdds && config.minOdds > config.maxOdds) return 'Inversez ou ajustez les bornes de cote totale.'
  if (config.favorites > (config.fixed || config.max)) return 'Réduisez le minimum de favoris ou augmentez la taille des tickets.'
  return ''
}
