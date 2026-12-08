import { marketPortfolio } from './multiMarket'
import { pivotPortfolio, usesPivots } from './pivots'
import { hitStats, portfolioRisk, scenarioMatrix, type ScenarioRow } from './adaptive'
import { distance, ticketStats } from './calculations'
import { preference } from './strategies'
import { selectionKey } from './scoring'
import type { Config, Match, Pick, Ticket } from './types'

export function similarity(a:Pick[], b:Pick[]) {
  const other = new Map(b.map(p=>[p.match.id,p.market]))
  const common = a.filter(p=>other.has(p.match.id))
  const identical = common.filter(p=>other.get(p.match.id)===p.market).length
  const different = common.length-identical
  return {common:common.length,identical,different,jaccard:common.length/(a.length+b.length-common.length || 1),
    selectionJaccard:identical/(a.length+b.length-identical || 1),hamming:different/(common.length || 1)}
}
export function exposure(tickets:Ticket[]) {
  const counts = new Map<string,{pick:Pick;count:number}>()
  for(const pick of tickets.flatMap(t=>t.picks)) {
    const key=selectionKey(pick.match.id,pick.market)
    counts.set(key,{pick,count:(counts.get(key)?.count ?? 0)+1})
  }
  return [...counts.values()]
}
export const mean = (values:number[]) => values.reduce((a,b)=>a+b,0)/(values.length || 1)
export function pairs(tickets:Ticket[]) {
  return tickets.flatMap((a,i)=>tickets.slice(i+1).map(b=>({
    ...similarity(a.picks,b.picks),distance:distance(a.picks,b.picks)
  })))
}
export function portfolioMetrics(tickets:Ticket[]) {
  const relation=pairs(tickets)
  const odds=tickets.map(t=>ticketStats(t).odds)
  const selections=exposure(tickets)
  return {cost:tickets.reduce((sum,t)=>sum+t.stake,0),odds:mean(odds),minOdds:Math.min(...odds),maxOdds:Math.max(...odds),
    diversity:mean(relation.map(p=>p.distance)),similarity:mean(relation.map(p=>p.selectionJaccard)),covered:selections.length,
    favorites:selections.reduce((n,x)=>n+(x.pick.scenario==='Favori'?x.count:0),0),
    draws:selections.reduce((n,x)=>n+(x.pick.market==='X'?x.count:0),0),
    outsiders:selections.reduce((n,x)=>n+(x.pick.scenario==='Surprise'?x.count:0),0)}
}
export function objective(matches:Match[],con:Config,matrix?:ScenarioRow[]) {
  const scores=new Map<string,number>()
  const rows=matrix ?? scenarioMatrix(matches,con)
  const rowMap=new Map(rows.map(row=>[row.match.id,row]))
  const analyses=new Map(rows.map(({match,analysis,index})=>[match.id,{analysis,index}]))
  for(const row of rows) for(const s of row.scenarios) scores.set(selectionKey(row.match.id,s.market),s.score)
  const pivotCount=con.pivotPercent ? Math.ceil((con.fixed||con.max)*con.pivotPercent/100) : con.pivots
  const pivots=new Set([...analyses].sort(([,a],[,b])=>b.analysis.probability[b.analysis.favorite]-a.analysis.probability[a.analysis.favorite]).slice(0,pivotCount).map(([id])=>id))
  return (tickets:Ticket[],violations=0) => {
    const picks=tickets.flatMap(t=>t.picks)
    const rows=exposure(tickets)
    const relation=pairs(tickets)
    const plausibility=mean(picks.map(p=>p.probability))
    const oddsDistance=con.oddsTarget>0 ? mean(tickets.map(t=>Math.abs(Math.log(ticketStats(t).odds/con.oddsTarget)))) : 0
    const selectionQuality=mean(picks.map(p=>scores.get(selectionKey(p.match.id,p.market)) ?? con.probability*p.probability))
    const fit=mean(tickets.flatMap((ticket,slot)=>ticket.picks.map(p=>{
      const row=analyses.get(p.match.id)
      return row ? preference(p,row.analysis,slot,row.index,pivots.has(p.match.id),con) : 0
    })))
    const confidenceGap=con.method===6 ? mean(tickets.map((ticket,slot)=>{
      const groups=[0,0,0]
      for(const pick of ticket.picks) {
        const a=analyses.get(pick.match.id)?.analysis
        if(!a) continue
        const probability=100*a.probability[a.favorite]
        groups[probability>=con.high ? 0 : probability>=con.medium ? 1 : 2]++
      }
      return groups.reduce((penalty,n,index)=>penalty+Math.abs(n/ticket.picks.length-(index===slot%3 ? .5 : .25)),0)
    })) : 0
    const coherence=mean(tickets.map(t=>Math.exp(mean(t.picks.map(p=>Math.log(p.probability))))))
    const diversity=mean(relation.map(p=>p.distance))
    const coverage=rows.reduce((s,x)=>s+x.pick.probability,0)/(picks.length || 1)
    const repeated=rows.reduce((s,x)=>s+x.count-1,0)/(picks.length || 1)
    const allocation=usesPivots(con) ? pivotPortfolio(tickets,rowMap,con) : []
    if(con.multiMarket) {
      const m=marketPortfolio(tickets,rowMap)
      const quality=mean(picks.map(p=>scores.get(selectionKey(p.match.id,p.market)) ?? 0))
      const pivot=mean(allocation.filter(x=>x.profile.kind==='Pivot').map(x=>x.adherence*x.coverage))
      const weak=mean(picks.map(p=>Math.max(0,con.riskFloor/100-p.probability)))
      const mode=con.marketObjective
      if(mode===1) return m.expected+.035*m.robustness+.01*quality-.01*m.failureConcentration
      const support=[[.15,.10,.10],[0,0,0],[.50,.30,.35],[.25,.55,.65],[.30,.28,.35]][mode]
      return quality+.05*fit+support[0]*m.robustness+support[1]*(m.errorCoverage+m.marketCoverage)+support[2]*(pivot+con.variation/10*m.marketDiversification)
        -con.marketSharedRisk*(m.failureConcentration+.25*Math.max(0,m.correlation))-.8*weak-con.oddsPenalty*oddsDistance
        -.15*con.shared*mean(relation.map(p=>p.jaccard))-con.violationPenalty*violations
    }
    const universalRisk=allocation.length ? portfolioRisk(tickets,rowMap,con,false) : undefined
    const sharedFailures=universalRisk?.failureConcentration ?? 0
    const pivotQuality=mean(allocation.map(({profile,adherence,coverage,picks})=>
      profile.kind==='Stable' ? con.pivotStableBonus*adherence :
      profile.kind==='Piège' ? -con.pivotTrapPenalty*profile.exposure*mean(picks.map(p=>1-p.probability)) :
        con.pivotWeight*profile.score*(adherence+coverage*con.pivotCoverage/100-profile.unprotected)))-.4*con.adaptiveFailure*sharedFailures
    if(con.adaptiveMode===4) {
      const expected=picks.reduce((sum,p)=>sum+p.probability,0)/Math.max(1,tickets.length)
      const risk=universalRisk ?? portfolioRisk(tickets,rowMap,con,false)
      return expected+.10*coherence+.035*Math.max(-1,Math.min(1,pivotQuality))-.06*risk.failureConcentration-
        .002*violations
    }
    if(con.adaptiveMode) {
      const risk=universalRisk ?? portfolioRisk(tickets,rowMap,con,false)
      const q=mean(picks.map(p=>p.probability*(.65+.35*(rowMap.get(p.match.id)?.quality.score ?? 0))))
      const expected=mean(tickets.map(t=>hitStats(t.picks).expected/t.picks.length))
      const pivot=mean(risk.pivots.map(r=>r.coverageProbability*Math.min(1,r.coveredOutcomes/r.target)))
      const goalWeights=[[0,0],[2,.25],[.55,2],[1.25,1.25]][con.adaptiveMode]
      const weakest=mean(picks.map(p=>Math.max(0,con.riskFloor/100-p.probability)))
      return pivotQuality+con.adaptiveQuality*goalWeights[0]*(q+expected)+goalWeights[1]*(con.coverage*(coverage+pivot)+con.variation*diversity*plausibility)
        +coherence+.10*fit-con.adaptiveFailure*goalWeights[1]*risk.failureConcentration-con.adaptiveWeak*weakest
        -.25*con.shared*mean(relation.map(p=>p.jaccard))-.25*con.repetition*repeated-con.oddsPenalty*oddsDistance-con.violationPenalty*violations
    }
    const goal=configuredGoal(tickets,con,coherence,diversity,coverage)
    return pivotQuality+goal+selectionQuality+coherence+fit-5*confidenceGap + (con.variation+(con.method===13?5:0))*con.diversity/2*diversity*plausibility
      +(con.coverage+(con.method===14?5:0))*coverage-(con.shared+(con.method===12?6:0))*mean(relation.map(p=>p.jaccard))
      -(con.repetition+(con.method===11?5:0))*repeated-con.oddsPenalty*oddsDistance-con.violationPenalty*violations
  }
}

function configuredGoal(tickets:Ticket[],c:Config,coherence:number,diversity:number,coverage:number) {
  if((c.fixed||c.max)<=10 && c.goal===0) return 0
  const integral=mean(tickets.map(t=>ticketStats(t).logChance))
  const worst=mean(tickets.map(t=>Math.min(...t.picks.map(p=>p.probability))))
  const balancedOdds=mean(tickets.map(t=>Math.min(1,Math.log(ticketStats(t).odds)/Math.max(1,t.picks.length))))
  return [integral,integral*.35+balancedOdds,integral*.25+5*worst+3*coherence,
    integral*.1+3*diversity*coherence,integral*.2+3*coverage][c.goal]
}