import { allowedMarket } from './multiMarket'
import { covered, type ScenarioRow } from './adaptive'
import { doubles, singles, type Config, type Market, type Pick, type Ticket } from './types'

export const usesPivots=(c:Config)=>!c.disableAdaptivePivot && (c.multiMarket || c.pivotAware || c.adaptiveMode===4)
export type PivotClass='Stable'|'Pivot'|'Piège'
export function pivotProfile(row:ScenarioRow,c:Config,picks:Pick[]=[],portfolioSize=c.count) {
  const {analysis:a}=row
  const principal=a.probability[a.favorite]
  const floor=c.pivotPlausibility/100
  const admissible=row.scenarios.filter(s=>allowedMarket(s.market,c) && s.odds!==undefined && s.probability*100+1e-9>=c.minSelectionProbability &&
    ((c.outsiders && c.maxOutsiders>0)||s.market!==a.outsider) &&
    (s.market!=='X'||(c.draws>0&&(c.method!==9||s.probability*100>=c.drawProbability))) &&
    (s.market.length===1||c.double&&c.maxDoubles>0))
  const exact=singles.filter(m=>admissible.some(s=>s.market===m)&&a.probability[m]>=floor)
    .sort((x,y)=>a.probability[y]-a.probability[x])
  const cover=doubles.filter(m=>admissible.some(s=>s.market===m)).sort((x,y)=>c.multiMarket ?
    row.scenarios.find(s=>s.market===y)!.score-row.scenarios.find(s=>s.market===x)!.score : a.probability[y]-a.probability[x])
  const stable=principal*100>=c.pivotStableProbability && a.gap*100>=c.pivotStableGap
  const flat=principal*100<c.pivotTrapProbability && a.gap*100<c.pivotTrapGap
  const exposure=picks.length/Math.max(1,portfolioSize)
  const diversity=picks.length ? (new Set(picks.map(p=>p.market)).size-1)/Math.max(1,Math.min(picks.length-1,5)) : 0
  const unprotected=singles.reduce((sum,outcome)=>sum+(picks.length && !picks.some(p=>covered(p.market,outcome)) ? a.probability[outcome] : 0),0)
  const components=[
    {name:'Marge de plausibilité',value:Math.min(principal,a.probability[a.alternative])*2,weight:c.pivotWeightProbability},
    {name:'Proximité des premiers scénarios',value:1-a.gap,weight:c.pivotWeightGap},
    {name:'Incertitude',value:a.uncertainty,weight:c.pivotWeightUncertainty},
    {name:'Risque du scénario principal',value:1-principal,weight:c.pivotWeightRisk},
    {name:'Exposition du portefeuille',value:exposure,weight:c.pivotWeightExposure},
    {name:'Concentration de scénarios',value:picks.length?1-diversity:0,weight:c.pivotWeightDiversity},
    {name:'Couverture cotée',value:cover.length?a.probability[cover[0]]:0,weight:c.pivotWeightCover},
    {name:'Masse non couverte × exposition',value:unprotected*exposure,weight:c.pivotWeightImpact},
  ]
  const total=components.reduce((sum,x)=>sum+x.weight,0)
  const score=total?components.reduce((sum,x)=>sum+x.weight*x.value,0)/total:0
  const plausible=singles.filter(m=>a.probability[m]>=floor).length
  const kind:PivotClass=stable?'Stable':flat?'Piège':plausible>=2?'Pivot':'Piège'
  return {score,kind,exact,cover,exposure,diversity,unprotected,components,principal:a.favorite}
}
export type UniversalPivot=ReturnType<typeof pivotProfile>

// Allocate exact outcomes as a partition. A separately reserved cover is a market choice, not a fourth outcome.
export function pivotQuota(row:ScenarioRow,profile:UniversalPivot,c:Config,slots:number) {
  const n=Math.max(0,Math.floor(slots))
  const quotas=new Map<Market,number>()
  if(!n) return quotas
  const exact=profile.exact
  const add=(m:Market,count=1)=>quotas.set(m,(quotas.get(m)??0)+count)
  if(profile.kind==='Stable') {
    if(exact.length) add(exact[0],n)
    return quotas
  }
  if(profile.kind==='Piège') {
    if(profile.cover.length) add(profile.cover[0],n)
    return quotas
  }
  if(!exact.length) {
    if(c.multiMarket && profile.cover.length) {
      for(let i=0;i<n;i++) {
        const market=profile.cover.reduce((a,b)=>row.analysis.probability[b]/(1+(quotas.get(b)??0))>row.analysis.probability[a]/(1+(quotas.get(a)??0))?b:a)
        add(market)
      }
    }
    return quotas
  }
  let remaining=n
  const reserve=(market:Market)=>{ if(remaining>0) {add(market);remaining--} }
  reserve(exact[0])
  if(exact[1] && c.pivotCoverage && n>=2) reserve(exact[1])
  if(profile.cover.length && c.pivotCoverage && n>=4) reserve(profile.cover[0])
  if(exact[2] && n>=5 && c.pivotCoverage>=50) reserve(exact[2])
  const total=exact.reduce((sum,m)=>sum+row.analysis.probability[m],0)
  const exactSlots=n-(profile.cover.length && c.pivotCoverage && n>=4?1:0)
  while(remaining>0) {
    const preferred=exact.reduce((a,b)=>exactSlots*(row.analysis.probability[b]-row.analysis.probability[a])/total>
      (quotas.get(b)??0)-(quotas.get(a)??0) ? b:a)
    reserve(preferred)
  }
  return quotas
}
export function pivotMarketScore(row:ScenarioRow,profile:UniversalPivot,pick:Pick,prior:Pick[],c:Config) {
  const probability=pick.probability
  const newMass=singles.reduce((sum,outcome)=>sum+(covered(pick.market,outcome)&&!prior.some(p=>covered(p.market,outcome))?row.analysis.probability[outcome]:0),0)
  let score:number
  if(profile.kind==='Stable') score=pick.market===profile.principal ? c.pivotStableBonus : 0
  else if(profile.kind==='Piège') score=profile.cover.some(m=>m===pick.market) ? c.pivotTrapPenalty*probability : -c.pivotTrapPenalty*(1-probability)
  else {
    const slots=Math.min(c.count,c.exposure || c.count)
    const quota=pivotQuota(row,profile,c,slots)
    const count=prior.filter(p=>p.market===pick.market).length
    score=c.pivotWeight*profile.score*(Math.max(0,(quota.get(pick.market)??0)-count)/Math.max(1,slots)+newMass*c.pivotCoverage/100)
  }
  return {score,probability,stability:probability*(1-row.analysis.uncertainty),risk:1-probability,
    objective:row.scenarios.find(s=>s.market===pick.market)?.score,portfolioContribution:newMass}
}
export function pivotPreference(row:ScenarioRow,profile:UniversalPivot,pick:Pick,prior:Pick[],c:Config) {
  return pivotMarketScore(row,profile,pick,prior,c).score
}
export function pivotPortfolio(tickets:Ticket[],rows:Map<string,ScenarioRow>,c:Config) {
  const groups=new Map<string,Pick[]>()
  for(const ticket of tickets) for(const pick of ticket.picks) {
    const group=groups.get(pick.match.id)
    if(group) group.push(pick)
    else groups.set(pick.match.id,[pick])
  }
  return [...groups].flatMap(([id,picks])=>{
    const row=rows.get(id)
    if(!row) return []
    const profile=pivotProfile(row,c,picks,tickets.length)
    const targets=pivotQuota(row,profile,c,picks.length)
    const actual=new Map<Market,number>()
    for(const pick of picks) actual.set(pick.market,(actual.get(pick.market)??0)+1)
    const adherence=[...targets].reduce((sum,[market,count])=>sum+Math.min(count,actual.get(market)??0),0)/picks.length
    const coverage=1-profile.unprotected
    return [{row,profile,targets,actual,adherence,coverage,picks}]
  })
}
