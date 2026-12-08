import { dayStart, knownBefore, matchDay } from './temporalForm'
import { allowedMarket } from './multiMarket'
import type { HistoricalMatch } from './backtesting'
import { analyze, coverage } from './calculations'
import { scoreScenarios } from './scoring'
import { doubles, singles, type Config, type Market, type Match, type Pick, type Single, type Ticket } from './types'

export const adaptiveModes=['Référence V2','Précision','Couverture','Équilibre','Max Hit'] as const
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
export const covered = (market:Market, outcome:Single) => market===outcome ||
  (market in coverage && (coverage[market as keyof typeof coverage] as readonly Single[]).includes(outcome))

export interface ComparableEvidence { count:number; averageForecast:number; observedRate:number }
export function qualityOfMatch(match:Match,c:Config,a=analyze(match,c),history?:ComparableEvidence) {
  const discrepancies=doubles.flatMap(key=>match.odds[key]===undefined ? [] : [Math.abs(a.probability[key]-1/match.odds[key]!)])
  const priceAgreement=discrepancies.length ? 1-discrepancies.reduce((sum,n)=>sum+n,0)/discrepancies.length : undefined
  // A bounded rate perturbation represents a sensitivity check, not a time series of prices.
  const stress=c.qualityStress/100
  const stability=clamp((a.probability[a.favorite]*(1-stress)-a.probability[a.alternative]*(1+stress)+stress)/(2*stress || 1))
  const comparable=history && history.count>=100 ? 1-Math.abs(history.averageForecast-history.observedRate) : undefined
  const components=[
    {label:'Marge des cotes',value:clamp(1-Math.abs(a.margin)),weight:c.qualityMargin},
    {label:'Séparation 1X2',value:a.gap,weight:c.qualityGap},
    {label:'Stabilité sous perturbation',value:stability,weight:c.qualityStability},
    {label:'Cohérence double chance',value:priceAgreement,weight:c.qualityAgreement},
    {label:'Concentration des issues',value:1-a.uncertainty,weight:c.qualityCertainty},
    {label:'Historique comparable',value:comparable,weight:c.qualityHistory},
  ]
  const applicable=components.filter((v):v is typeof v & {value:number}=>v.value!==undefined && v.weight>0)
  const score=applicable.length ? applicable.reduce((sum,q)=>sum+q.value*q.weight,0)/applicable.reduce((sum,q)=>sum+q.weight,0) : 0
  const grade=score*100>=c.qualityA ? 'A' : score*100>=c.qualityB ? 'B' : 'C'
  return {score,grade,components,risk:a.risk,uncertainty:a.uncertainty}
}
export function scenarioMatrix(matches:Match[],c:Config,history?:Map<string,ComparableEvidence>) {
  const distinct=new Map<string,Match>()
  for(const match of matches) if(!distinct.has(match.id)) distinct.set(match.id,match)
  return [...distinct.values()].map((match,index)=>{
    const analysis=analyze(match,c)
    const quality=qualityOfMatch(match,c,analysis,history?.get(analysis.profile))
    const scenarios=scoreScenarios(match,c,analysis)
    return {match,index,analysis,quality,scenarios,principal:analysis.favorite,alternative:analysis.alternative,
      protection:doubles.filter(m=>match.odds[m]!==undefined)}
  })
}
export type ScenarioRow=ReturnType<typeof scenarioMatrix>[number]
export function adaptiveWidth(c:Config,rows:ScenarioRow[],size:number) {
  if(c.beamWidth) return c.beamWidth
  const uncertainty=rows.reduce((s,r)=>s+r.quality.uncertainty,0)/(rows.length || 1)
  const branching=rows.reduce((s,r)=>s+r.scenarios.filter(x=>x.odds!==undefined).length,0)/(rows.length || 1)
  const scale=[.65,1,1.65][c.computeLevel]
  const budget=Math.min(c.evaluationBudget || [80000,240000,650000][c.computeLevel],c.timeBudget ? c.timeBudget*90 : Infinity)
  const cap=Math.max(5,Math.floor(budget/(Math.max(1,rows.length*c.count*Math.min(branching+1,5)*5*1.4))))
  return Math.max(5,Math.min(100,cap,Math.floor((12+size*.6+uncertainty*10+branching)*scale/Math.max(1,c.count/5))))
}
export function hitStats(picks:Pick[]) {
  return {expected:picks.reduce((n,p)=>n+p.probability,0),variance:picks.reduce((n,p)=>n+p.probability*(1-p.probability),0),
    risk:picks.length ? picks.reduce((n,p)=>n+1-p.probability,0)/picks.length : 0}
}
export function hitCovariance(a:Pick[], b:Pick[],matrix:Map<string,ScenarioRow>) {
  const right=new Map(b.map(p=>[p.match.id,p]))
  return a.reduce((sum,p)=>{
    const q=right.get(p.match.id), row=matrix.get(p.match.id)
    if(!q || !row) return sum
    const both=singles.reduce((total,outcome)=>total+(covered(p.market,outcome)&&covered(q.market,outcome) ? row.analysis.probability[outcome] : 0),0)
    return sum+both-row.analysis.probability[p.market]*row.analysis.probability[q.market]
  },0)
}
function ticketsToCover(row:ScenarioRow,plausible:Single[],target:number,c:Config) {
  if(!target) return undefined
  const eligible=row.scenarios.filter(s=>allowedMarket(s.market,c) && s.odds!==undefined &&
    s.probability*100>=c.minSelectionProbability &&
    ((c.outsiders && c.maxOutsiders>0) || s.market!==row.analysis.outsider) &&
    (s.market!=="X" || (c.draws>0 && (c.method!==9 || s.probability*100>=c.drawProbability))) &&
    (s.market.length===1 || (c.double && c.maxDoubles>0)))
  const best=new Map<number,number>([[0,0]])
  for(const s of eligible) {
    const mask=plausible.reduce((n,outcome,i)=>n+(covered(s.market,outcome)?1<<i:0),0)
    for(const [state,cost] of [...best]) best.set(state|mask,Math.min(best.get(state|mask)??Infinity,cost+1))
  }
  return [...best].reduce<number|undefined>((min,[mask,cost])=>
    plausible.filter((_,i)=>mask&(1<<i)).length>=target ? Math.min(min??Infinity,cost) : min,undefined)
}
export function portfolioRisk(tickets:Ticket[],matrix:Map<string,ScenarioRow>,c:Config,withCorrelation=true) {
  const byMatch=new Map<string,Pick[]>()
  for(const t of tickets) for(const pick of t.picks) {
    const picks=byMatch.get(pick.match.id)
    if(picks) picks.push(pick)
    else byMatch.set(pick.match.id,[pick])
  }
  const size=tickets.length||1
  const rows=[...byMatch].flatMap(([id,picks])=>{
    const row=matrix.get(id)
    if(!row) return []
    const exposure=picks.length/size
    const states=singles.map(outcome=>{
      const failure=picks.reduce((sum,p)=>sum+Number(!covered(p.market,outcome)),0)
      return {outcome,failure,p:row.analysis.probability[outcome]}
    })
    const concentration=states.reduce((s,r)=>s+r.p*(r.failure/size)**2,0)
    const shared=states.reduce((s,r)=>s+r.p*r.failure*(r.failure-1)/(size*Math.max(1,size-1)),0)
    const expectedFailures=states.reduce((s,r)=>s+r.p*r.failure,0)
    const importance=exposure*row.quality.uncertainty
    const plausible=states.filter(s=>s.p*100>=c.riskFloor)
    const target=picks.length>=2 && importance>=.25 && c.pivotCoverage>0 ? Math.min(plausible.length,picks.length,Math.max(1,Math.ceil(plausible.length*c.pivotCoverage/100))) : 0
    const coveredOutcomes=plausible.filter(s=>s.failure<picks.length).length
    const coverageProbability=states.reduce((s,r)=>s+(r.failure<picks.length?r.p:0),0)
    const recommendedTickets=withCorrelation ? ticketsToCover(row,plausible.map(s=>s.outcome),target,c) : undefined
    return [{match:row.match,exposure,importance,uncertainty:row.quality.uncertainty,concentration,shared,expectedFailures,target,coveredOutcomes,coverageProbability,recommendedTickets}]
  })
  let correlations=0,count=0
  const variance=(ticket:Ticket)=>ticket.picks.reduce((sum,p)=>{
    const probability=matrix.get(p.match.id)?.analysis.probability[p.market] ?? p.probability
    return sum+probability*(1-probability)
  },0)
  const variances=withCorrelation ? new Map(tickets.map(ticket=>[ticket,variance(ticket)])) : new Map<Ticket,number>()
  if(withCorrelation) tickets.forEach((a,i)=>tickets.slice(i+1).forEach(b=>{
    const den=Math.sqrt(variances.get(a)!*variances.get(b)!)
    if(den>0) {correlations+=hitCovariance(a.picks,b.picks,matrix)/den;count++}
  }))
  const picks=tickets.flatMap(t=>t.picks)
  return {rows,pivots:rows.filter(r=>r.target>0).sort((a,b)=>b.importance-a.importance),hitCorrelation:count?correlations/count:undefined,
    failureConcentration:rows.reduce((s,r)=>s+r.shared,0)/(rows.length||1),
    weak:picks.filter(p=>p.probability*100<c.riskFloor).length}
}

export function evidenceByProfile(records:HistoricalMatch[]) {
  const evidence=new Map<string,{count:number;forecast:number;hits:number;days:Set<string>}>()
  for(const {match,result} of records) {
    const a=analyze(match)
    const entry=evidence.get(a.profile) ?? {count:0,forecast:0,hits:0,days:new Set<string>()}
    entry.count++;entry.forecast+=a.probability[a.favorite];entry.hits+=Number(a.favorite===result)
    entry.days.add(match.date.slice(0,10));evidence.set(a.profile,entry)
  }
  return new Map<string,ComparableEvidence>([...evidence].flatMap(([profile,r])=>r.days.size>=5 && r.count>=100 ?
    [[profile,{count:r.count,averageForecast:r.forecast/r.count,observedRate:r.hits/r.count}]] : []))
}
export function priorEvidence(matches:Match[],records:HistoricalMatch[]) {
  const days=matches.map(matchDay)
  if(!days.length || days.some(day=>!day)) return undefined
  return evidenceByProfile(knownBefore(records,dayStart(days.sort()[0])))
}