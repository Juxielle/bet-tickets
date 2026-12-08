import { marketCandidates } from './multiMarket'
import { analyze, implied } from './calculations'
import { markets, type Match, type Market, type Config } from './types'

export const profiles = ['Personnalisé','Prudent','Équilibré','Diversifié']
export function scoreScenarios(match: Match, config: Config, analysis = analyze(match,config)) {
  const multi=config.multiMarket ? new Map(marketCandidates(match,config,analysis).map(row=>[row.market,row])) : undefined
  const weights = [
    [config.probability,config.marketConfidence,config.riskPenalty,config.marketQuality,config.payout],
    [6,2,3,1,0], [4,1,2,1,1], [3,1,2,2,1],
  ][config.profile]
  return markets.map(market => {
    const probability = analysis.probability[market]
    const odds = match.odds[market]
    const risk = 1-probability
    const confidence = Math.min(1,(1-analysis.uncertainty+analysis.gap+probability)/3)
    const difference = odds === undefined ? undefined : probability-implied(odds)
    const theoreticalReturn = odds === undefined ? undefined : probability*odds-1
    const quality = odds === undefined ? 0 : 1-Math.min(1,Math.abs(analysis.margin))
    const candidate=multi?.get(market)
    const score = candidate?.score ?? (weights[0]*probability + weights[1]*confidence - weights[2]*risk + weights[3]*quality +
      weights[4]*Math.max(-1,Math.min(1,theoreticalReturn ?? 0)))
    const type = market===analysis.favorite ? 'Principal' : market.length>1 ? 'Couverture' : 'Alternatif'
    const explanation = type+', risque '+(risk*100).toFixed(1)+' %, score '+score.toFixed(2)+
      (difference === undefined ? ' · cote absente' : ' · écart de prix '+(difference*100).toFixed(1)+' pts')
    const justification=candidate?.protection!==undefined ? explanation+' · Protection '+candidate.protectedMarket+' · gain '+((candidate.probabilityGain ?? 0)*100).toFixed(1)+' pts · coût log '+candidate.priceCost?.toFixed(2) : explanation
    return {market,odds,probability,risk,confidence,difference,theoreticalReturn,score,type,explanation:justification}
  }).sort((a,b)=>b.score-a.score).map((scenario,index)=>({...scenario,rank:index+1}))
}
export type MarketScenario = ReturnType<typeof scoreScenarios>[number]
export const selectionKey = (id:string,market:Market) => JSON.stringify([id,market])
