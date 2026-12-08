import { analyze, coverage, implied } from './calculations'
import { markets, singles, type Config, type Market, type Match, type Pick, type Ticket } from './types'

export const marketObjectives=['Précision','Max Hit','Robust','Couverture','Équilibre'] as const
export const marketBit=(market:Market)=>1<<markets.indexOf(market)
export const allowedMarket=(market:Market,c:Config)=>!c.marketMask || Boolean(c.marketMask&marketBit(market))
const outcomeSet=(market:Market):readonly string[]=>market in coverage ? coverage[market as keyof typeof coverage] : [market]
const clamp=(n:number)=>Math.max(-1,Math.min(1,n))
export interface MarketCandidate {
  market:Market; odds?:number; marketProbability?:number; theoreticalProbability:number;
  confidence:number; risk:number; coverage:number; score:number; priceGap?:number;
  protectedMarket?:Market; probabilityGain?:number; priceCost?:number; protection?:number
}
export function marketCandidates(match:Match,c:Config,a=analyze(match,c)):MarketCandidate[] {
  const profiles=[
    [2,.55,.10,.25,.25,.30],[5,.015,.025,.025,.025,.025],[3,.25,1.1,.85,.35,.25],[2,.30,2,.45,.20,.35],[2.8,.55,.75,.55,.25,.55],
  ]
  const [probability,price,cover,riskWeight,trust,gap]=profiles[c.marketObjective]
  return markets.map(market=>{
    const odds=match.odds[market]
    const p=a.probability[market]
    const marketProbability=odds===undefined?undefined:implied(odds)
    const priceGap=marketProbability===undefined?undefined:p-marketProbability
    const events=outcomeSet(market)
    const coveredSingles=singles.filter(e=>events.includes(e)).sort((x,y)=>a.probability[y]-a.probability[x])
    const protectedMarket=events.length>1 ? coveredSingles[0] : undefined
    const base=protectedMarket ? a.probability[protectedMarket] : p
    const gain=p-base
    const basePrice=protectedMarket ? match.odds[protectedMarket] : undefined
    const priceCost=odds!==undefined && basePrice!==undefined ? Math.max(0,Math.log(basePrice/odds)) : undefined
    const protection=priceCost===undefined ? undefined : gain-c.protectionCost*priceCost
    const confidence=Math.min(1,(1-a.uncertainty+a.gap+p)/3)
    const risk=1-p
    const coverageScore=protectedMarket ? gain*(.5+.5*a.uncertainty) : 0
    const stable=a.probability[a.favorite]>=c.pivotStableProbability/100 && a.gap>=c.pivotStableGap/100
    const protectionTerm=protection===undefined ? 0 : (c.marketObjective===1 ? .015 : c.marketProtection)*clamp(protection)*(stable?1.75:.7)
    const stableAnchor=stable && market===a.favorite && c.marketObjective!==1 ? c.marketStableBonus : 0
    const score=c.marketProbabilityWeight*probability*p+c.marketPriceWeight*price*(odds===undefined?0:Math.min(1,Math.log(odds)))+
      c.marketCoverageWeight*cover*coverageScore-c.marketRiskWeight*riskWeight*risk+
      c.marketConfidenceWeight*trust*confidence+c.marketGapWeight*gap*(priceGap??0)+protectionTerm+stableAnchor
    return {market,odds,marketProbability,theoreticalProbability:p,confidence,risk,coverage:coverageScore,score,priceGap,
      protectedMarket,probabilityGain:protectedMarket?gain:undefined, priceCost,protection}
  })
}
export function errorCoverage(pick:Pick,a=analyze(pick.match)) {
  return singles.reduce((sum,x)=>sum+(x!==a.favorite && outcomeSet(pick.market).includes(x)?a.probability[x]:0),0)/Math.max(1e-12,1-a.probability[a.favorite])
}
type Reference={analysis:ReturnType<typeof analyze>}
export function marketPortfolio(tickets:Ticket[],references:Map<string,Reference>) {
  const byMatch=new Map<string,{pick:Pick;i:number}[]>()
  const counts={ '1':0,X:0,'2':0,'1X':0,X2:0,'12':0 }
  const variances=tickets.map((ticket,i)=>ticket.picks.reduce((sum,p)=>{
    const list=byMatch.get(p.match.id)
    if(list)list.push({pick:p,i})
    else byMatch.set(p.match.id,[{pick:p,i}])
    counts[p.market]++
    const probability=references.get(p.match.id)?.analysis.probability[p.market] ?? p.probability
    return sum+probability*(1-probability)
  },0))
  const n=tickets.length
  let count=0,totalP=0,geo=0,errors=0,coveredMass=0,shared=0,correlation=0,marketDiversity=0,sharedMatches=0
  let worst:{match:Match;outcome:string;count:number;probability:number}|undefined
  for(const [id,group] of byMatch) {
    const a=references.get(id)?.analysis ?? analyze(group[0].pick.match)
    const masks=group.map(({pick,i})=>({p:a.probability[pick.market],events:outcomeSet(pick.market),sd:Math.sqrt(variances[i])}))
    if(group.length>1) {
      const tally=new Map<Market,number>()
      for(const {pick} of group) tally.set(pick.market,(tally.get(pick.market)??0)+1)
      const same=[...tally.values()].reduce((sum,n)=>sum+n*(n-1),0)
      marketDiversity+=1-same/(group.length*(group.length-1));sharedMatches++
    }
    for(const {pick} of group) {
      count++; totalP+=pick.probability; geo+=Math.log(pick.probability); errors+=errorCoverage(pick,a)
    }
    for(const outcome of singles) {
      const p=a.probability[outcome]
      let misses=0,centered=0,squares=0
      for(const entry of masks) {
        const valid=entry.events.includes(outcome)
        if(!valid) misses++
        if(entry.sd>0) {
          const deviation=(Number(valid)-entry.p)/entry.sd
          centered+=deviation;squares+=deviation*deviation
        }
      }
      if(misses<masks.length) coveredMass+=p
      shared+=p*misses*(misses-1)
      correlation+=p*(centered*centered-squares)
      if(misses && (!worst || misses>worst.count || (misses===worst.count && p>worst.probability))) {
        worst={match:group[0].pick.match,outcome,count:misses,probability:p}
      }
    }
  }
  const denominator=n*Math.max(1,n-1)
  return {counts,expected:totalP/(n||1),robustness:Math.exp(geo/(count||1)),errorCoverage:errors/(count||1),
    marketCoverage:coveredMass/(byMatch.size||1),failureConcentration:shared/(denominator||1)/(byMatch.size||1),
    marketDiversification:marketDiversity/(sharedMatches||1),correlation:correlation/(denominator||1),worst}
}

export function evaluateMarketCandidate(match:Match,market:Market,context:{config:Config;other?:Pick[];rejectionReason?:string}) {
  const a=analyze(match,context.config)
  const c=marketCandidates(match,context.config,a).find(row=>row.market===market)!
  const others=context.other ?? []
  const added=singles.reduce((sum,key)=>sum+(outcomeSet(market).includes(key) && !others.some(p=>outcomeSet(p.market).includes(key)) ? a.probability[key] : 0),0)
  return {market,probability:c.theoreticalProbability,odds:c.odds,impliedProbability:c.marketProbability,
    normalizedProbability:c.theoreticalProbability,expectedHitContribution:c.theoreticalProbability,
    safetyScore:1-c.risk,valueScore:c.odds===undefined ? undefined : c.odds*c.theoreticalProbability-1,
    coverageScore:c.coverage,diversificationScore:added,finalScore:c.score,risk:c.risk,
    rejectionReason:context.rejectionReason ?? (c.odds===undefined ? 'Cote absente.' : undefined)}
}