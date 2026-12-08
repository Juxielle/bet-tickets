import type { LastMileTrace } from './portfolioLastMile'
import type { BuilderTrace } from './longTicketBuilder'
import type { MatchForm } from './temporalForm'
import type { MarketDebugReport } from './marketTrace'
import type { Prediction } from './predictionAudit'
import type { MarketScenario } from './scoring'
export const singles = ['1', 'X', '2'] as const
export const doubles = ['1X', 'X2', '12'] as const
export const markets = [...singles, ...doubles] as const
export const MAX_TICKET_MATCHES = 50
export type Single = typeof singles[number]
export type Market = typeof markets[number]
export const predictionModes=['market','form','hybrid','auto'] as const
export type PredictionMode=typeof predictionModes[number]
export interface MatchForecast {
  mode:PredictionMode; day:string; cutoff:string; market:Record<Single,number>; probability:Record<Single,number>;
  reliability:number; weight:number; reason:string
}
export interface Match {
  forecast?:MatchForecast
  id: string
  sport: string
  country: string
  league: string
  category: string
  date: string
  home: string
  away: string
  odds: Record<Single, number> & Partial<Record<Market, number>>
}
export type Scenario = 'Favori' | 'Alternatif' | 'Surprise' | 'Prudent'
export interface Pick {
  match: Match
  market: Market
  odds: number
  probability: number
  scenario: Scenario
  explanation: string
  locked?: boolean
}
export interface Ticket { id: string; picks: Pick[]; method: number; stake: number; received?: number }
export const defaults = {
  predictionMode: 'market' as PredictionMode, sizeAdaptive: 0, longBuilder: 0, lastMile: 0, matchSelection: 0,
  count: 4, min: 3, max: 4, fixed: 0, method: 16, diversity: 2,
  pivots: 1, pivotPercent: 0, overlap: 75, overlapCount: 0, exposure: 4, alternatives: 3,
  favorites: 1, draws: 2, drawProbability: 20, outsiders: false, double: true,
  minOdds: 0, maxOdds: 0, stake: 0, seed: 42, medium: 42, high: 58,
  profile: 0, algorithm: 0, maxOutsiders: 30, maxDoubles: 100, maxScenarioExposure: 0, budget: 0,
  strongFavorite: 65, evenGap: 5, moderateGap: 12, uncertaintyThreshold: 98,
  marketConfidence: 1, marketQuality: 1, riskPenalty: 1, oddsTarget: 0, oddsPenalty: 1, violationPenalty: 10,
  simulations: 5000,
  multiMarket: false, marketMask: 0, marketObjective: 4, protectionCost: .8, marketStableBonus: .64,
  marketProbabilityWeight: 1, marketPriceWeight: 1, marketCoverageWeight: 1, marketRiskWeight: 1,
  marketConfidenceWeight: 1, marketGapWeight: 1, marketProtection: 1, marketSharedRisk: 1,
  pivotAware: false, pivotWeight: 2, pivotStableBonus: 1, pivotTrapPenalty: 1, pivotPlausibility: 15,
  pivotStableProbability: 59, pivotStableGap: 13, pivotTrapProbability: 42, pivotTrapGap: 7,
  pivotWeightProbability: 1, pivotWeightGap: 1, pivotWeightUncertainty: 1, pivotWeightRisk: 1,
  pivotWeightExposure: 1, pivotWeightDiversity: 1, pivotWeightCover: 1, pivotWeightImpact: 1,
  adaptiveMode: 0, qualityMargin: 1, qualityGap: 2, qualityStability: 1, qualityAgreement: 1, qualityCertainty: 2, qualityHistory: 0,
  qualityStress: 7, qualityA: 53, qualityB: 33, pivotCoverage: 70, riskFloor: 25,
  adaptiveQuality: 2, adaptiveFailure: 3, adaptiveWeak: 2,
  computeLevel: 1, beamWidth: 0, beamDepth: 50, candidatesPerMatch: 4, beamFinals: 12,
  minSelectionProbability: 0,
  evaluationBudget: 0, timeBudget: 0, beamDiversity: 2, grouping: 0, goal: 0, localIterations: 0,
  probability: 3, variation: 3, coverage: 2, shared: 2, repetition: 1, payout: 1,
}
export type Config = typeof defaults & { disableAdaptivePivot?:boolean }
export interface SearchStats { generated:number; eliminated:number; finalists:number; peakStates:number; stop?:string }
export interface SavedSimulation { any:number; none:number; iterations:number; anyInterval:readonly [number,number]; thresholds:{hits:number;rate:number}[][] }
export interface ReplayInput { pool:Match[]; entry?:'competition'; selectedDay?:string; forced?:import('./marketTrace').MarketForce }
export interface Run { dynamic?:import('./dynamicSnapshot').DynamicSnapshot; replay?:ReplayInput; forms?:Record<string,MatchForm>; predictions?: Prediction[]; analyses?: Record<string, MarketScenario[]>; optimization?: { evaluated:number; elapsed:number; algorithm:string; score:number; search?:SearchStats; simulation?:SavedSimulation; builder?:BuilderTrace; lastMile?:LastMileTrace; selection?:import('./matchSelection').SelectionTrace; marketDebug?:MarketDebugReport }; id: string; date: string; tickets: Ticket[]; config: Config }
