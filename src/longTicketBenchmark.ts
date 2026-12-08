import { buildLastMile, failureIntroduction } from './portfolioLastMile'
import { autopsy20 } from './autopsy20'
import type { HistoricalMatch } from './backtesting'
import { kickoffCohorts } from './chronology'
import { buildLongTickets, type BuilderMode, type SeedProtection } from './longTicketBuilder'
import { optimize, type OptimizationResult } from './optimizer'
import { covers } from './simulation'
import { chooseV11Policy, classifyV11, lengthThresholds, v11Candidates, v11Portfolio, v11Reference } from './sizeAdaptive'
import { dayStart, knownBefore } from './temporalForm'
import type { Config, Market, Single, Ticket } from './types'

export const builderSizes=[4,5,6,7,8,10,12,15,20,25,30]
export const builderLabels=['Direct','Matchs pivots','Global V11','Progressive 4','Progressive 5','Progressive 8',
  'Progressive + Pivot','Progressive + Global','Progressive 4 · Piliers seuls','Progressive + Last Mile','Progressive + Couverture','V12.1 complet','Progressive · Ordre individuel'] as const
const mean=(xs:number[])=>xs.length?xs.reduce((s,n)=>s+n,0)/xs.length:0
const tail=(xs:number[],p:number)=>xs.slice(p).reduce((s,n)=>s+n,0)
const threshold=(size:number)=>[...lengthThresholds(size),size-1]
function hits(ticket:Ticket,actual:Map<string,Single>) {
  return ticket.picks.filter(p=>covers(p.market,actual.get(p.match.id)!)).length
}
type Plan={label:typeof builderLabels[number];result?:OptimizationResult;error?:string}

function evaluateArm(plan:Plan,config:Config,games:HistoricalMatch[],peers:Plan[]) {
  if(!plan.result) return {label:plan.label,error:plan.error}
  const {tickets,builder,lastMile:allocation}=plan.result
  const actual=new Map(games.map(g=>[g.match.id,g.result]))
  const size=tickets[0].picks.length
  const results=tickets.map(t=>hits(t,actual))
  const matrix=classifyV11(games.map(r=>r.match),config)
  const {sim,...metrics}=v11Portfolio(tickets,matrix,config,2048)
  const pairCount=tickets.length*(tickets.length-1)/2
  const sharedMisses=metrics.matrix.map(row=>{
    const wrong=row.selections.filter(m=>m!==undefined && !covers(m,actual.get(row.id)!)).length
    return wrong*(wrong-1)/2
  })
  const realizedConcentration=pairCount?mean(sharedMisses)/pairCount:0
  const profiles=new Map(matrix.map(r=>[r.match.id,r]))
  const indexed=Object.fromEntries(games.map(g=>[g.match.id,g]))
  const autopsy=size===20?autopsy20(tickets,indexed,config):undefined
  const joined=(ticket:Ticket)=>new Map(ticket.picks.map(p=>[p.match.id,p.market]))
  const perfect=tickets.flatMap((t,i)=>{
    if(results[i]!==size) return []
    const original=joined(t)
    return [{ticket:i+1,method:t.method,markets:t.picks.map(p=>({
      id:p.match.id,label:p.match.home+' – '+p.match.away,market:p.market,probability:p.probability,real:actual.get(p.match.id)!,
    })),retention:peers.filter(p=>p.label!==plan.label && p.result).map(other=>{
      const scores=other.result!.tickets.map(q=>({common:q.picks.filter(p=>original.get(p.match.id)===p.market).length,hits:hits(q,actual)}))
      const nearest=scores.sort((a,b)=>b.common-a.common || b.hits-a.hits)[0]
      return {label:other.label,...nearest}
    })}]
  })
  const stepByTicket=new Map<string,Map<string,number>>()
  for(const step of builder?.steps ?? []) for(const add of step.additions) {
    const map=stepByTicket.get(add.ticket) ?? new Map()
    map.set(add.matchId,step.size)
    stepByTicket.set(add.ticket,map)
  }
  const lastMile=autopsy?.rows.filter(r=>r.hits>=18).map(r=>{
    const t=tickets[r.id-1]
    const errors=r.errors.map(e=>{
      const details=autopsy.matches.find(m=>m.match.id===e.matchId)!
      const elsewhere=peers.flatMap(other=>other.label!==plan.label && other.result?.tickets.some(ticket=>
        ticket.picks.some(p=>p.match.id===e.matchId && covers(p.market,details.result)))?[other.label]:[])
      const origin=failureIntroduction(builder,allocation,t.id,e.matchId,details.result)

      return {...e,stage:origin?.stage,reassigned:origin?.reallocation,match:details.match.home+' – '+details.match.away,p:details.probability,
        result:details.result,rank:details.exactRank,coveringRank:details.admittedRank,
        covered:details.covering,elsewhere,kind:profiles.get(e.matchId)?.kind,
        score:details.probability*(1+Number(details.exactRank<=2)+Number(details.covering>0))}
    })
    return {ticket:r.id,hits:r.hits,errors,firstFailure:errors.length && errors.some(e=>e.stage!==undefined)?Math.min(...errors.flatMap(e=>e.stage===undefined?[]:[e.stage])):undefined,score:mean(errors.map(e=>e.score)),correction:r.best}
  }) ?? []
  let exactHits=0,exactPicks=0,doubleHits=0,doublePicks=0
  for(const t of tickets) for(const p of t.picks) {
    const correct=Number(covers(p.market,actual.get(p.match.id)!))
    if(p.market.length===1) {exactHits+=correct;exactPicks++}
    else {doubleHits+=correct;doublePicks++}
  }
  const probabilities=tickets.map(t=>t.picks.map(p=>p.probability).sort((a,b)=>b-a))
  const early=builder?.root.flatMap(t=>t.picks) ?? []
  const late=tickets.flatMap(t=>t.picks.filter(p=>stepByTicket.get(t.id)?.has(p.match.id)))
  return {label:plan.label,results,builder,allocation,individual:Math.max(...tickets.map(t=>t.picks.reduce((s,p)=>s*p.probability,1))),portfolio:metrics,realizedConcentration,perfect,lastMile,exactHits,exactPicks,doubleHits,doublePicks,
    modeled:threshold(size).map(n=>n===size?metrics.exact:Math.max(metrics.exact,tail(sim.maximumDistribution,n))),
    best:Math.max(...results),firstFour:mean(probabilities.map(values=>mean(values.slice(0,4)))),
    rest:size>4?mean(probabilities.map(values=>mean(values.slice(4)))):undefined,
    traceEarly:early.length?mean(early.map(p=>p.p)):undefined,
    traceLate:late.length?mean(late.map(p=>p.probability)):undefined,
    traceEarlyHit:early.length?mean(early.map(p=>Number(covers(p.market,actual.get(p.matchId)!)))):undefined,
    traceLateHit:late.length?mean(late.map(p=>Number(covers(p.market,actual.get(p.match.id)!)))):undefined}
}

export function benchmarkBuilder(records:HistoricalMatch[],progress:(value:number)=>void=()=>{},lastMileSuite=false) {
  const cohorts=kickoffCohorts(records,Infinity).filter(c=>c.games.length>=4)
  const split=Math.ceil(cohorts.length/2)
  const sizes=lastMileSuite?[4,5,6,8,10,15,20,30]:builderSizes
  const windows=cohorts.flatMap(({date,games},i)=>sizes.filter(size=>games.length>=size)
    .map(size=>({date,size,games,period:i<split?'Validation':'Test'})))
  const learned:{policy:ReturnType<typeof chooseV11Policy>;size:number;max:number;ids:string[]}[]=[]
  const folds=windows.map(({date,size,games,period},i)=>{
    const config={...v11Reference,fixed:size,simulations:2048}
    const matches=games.map(g=>g.match)
    const attempt=(label:Plan['label'],run:()=>OptimizationResult):Plan=>{
      try {return {label,result:run()}} catch(error) {return {label,error:String(error)}}
    }
    const plans:Plan[]=[
      attempt('Direct',()=>optimize(matches,config,undefined,undefined,false)),
      ...(!lastMileSuite?[attempt('Matchs pivots',()=>optimize(matches,{...config,method:5,multiMarket:false,pivotAware:false,adaptiveMode:0},undefined,undefined,false))]:[]),
    ]
    let v11:ReturnType<typeof v11Candidates>|undefined
    if(!lastMileSuite) plans.push(attempt('Global V11',()=>{
      v11=v11Candidates(matches,config,2)
      const history=new Set(knownBefore(records,dayStart(date)).map(row=>row.match.id))
      const policy=chooseV11Policy(learned.filter(o=>o.ids.every(id=>history.has(id))),size)
      return {...v11.initial,tickets:v11.plans.find(plan=>plan.policy===policy)!.tickets}
    }))
    const progressive:[Plan['label'],BuilderMode,SeedProtection?][]=[['Progressive 4',1]]
    if(lastMileSuite) progressive.push(['Progressive 5',2],['Progressive 8',3],['Progressive + Pivot',4])
    else if(size===20) progressive.push(['Progressive 5',2],['Progressive 8',3],['Progressive + Pivot',4],
      ['Progressive + Global',5],['Progressive 4 · Piliers seuls',1,'pillars'])
    for(const [label,mode,protection] of progressive) {
      plans.push(attempt(label,()=>buildLongTickets(matches,config,mode,undefined,undefined,protection,false)))
    }
    if(lastMileSuite) {
      plans.push(attempt('Progressive + Last Mile',()=>buildLastMile(matches,config,1,undefined,undefined,false)),
        attempt('Progressive + Couverture',()=>buildLastMile(matches,config,2,undefined,undefined,false)),
        attempt('V12.1 complet',()=>buildLastMile(matches,config,3,undefined,undefined,false)),
        attempt('Progressive · Ordre individuel',()=>buildLastMile(matches,config,4,undefined,undefined,false)))
    }
    // Join the real outcomes after generation of every arm for this day and size.
    if(v11) {
      const actual=new Map(games.map(g=>[g.match.id,g.result]))
      learned.push(...v11.plans.map(plan=>({policy:plan.policy,size,
        max:Math.max(...plan.tickets.map(t=>hits(t,actual))),ids:[...new Set(plan.tickets.flatMap(t=>t.picks.map(p=>p.match.id)))]})))
    }
    const comparable=plans.every(p=>p.result?.tickets.length===config.count)
    const comparisons=plans.map(plan=>evaluateArm(plan,config,games,plans))
    progress((i+1)/windows.length)
    return {date,size,period,comparable,comparisons}
  })
  const summary=['Validation','Test'].flatMap(period=>builderSizes.flatMap(size=>builderLabels.flatMap(label=>{
    const eligible=folds.filter(f=>f.period===period && f.size===size && f.comparable)
    const rows=eligible.flatMap(f=>f.comparisons.flatMap(r=>r.label===label && r.results?[r]:[]))
    if(!rows.length) return []
    const results=rows.flatMap(r=>r.results!)
    const ordered=[...results].sort((a,b)=>a-b)
    return [{period,size,label,days:rows.length,tickets:results.length,max:ordered.at(-1)!,
      mean:mean(results),median:(ordered[Math.floor((ordered.length-1)/2)]+ordered[Math.floor(ordered.length/2)])/2,
      expected:mean(rows.map(r=>r.portfolio!.expected)),individual:mean(rows.map(r=>r.individual!)),
      exactHits:rows.reduce((n,r)=>n+r.exactHits!,0),exactPicks:rows.reduce((n,r)=>n+r.exactPicks!,0),
      doubleHits:rows.reduce((n,r)=>n+r.doubleHits!,0),doublePicks:rows.reduce((n,r)=>n+r.doublePicks!,0),
      accuracy:mean(results)/size,diversity:1-mean(rows.map(r=>r.portfolio!.similarity)),
      concentration:mean(rows.map(r=>r.portfolio!.concentration)),realizedConcentration:mean(rows.map(r=>r.realizedConcentration!)),coverage:mean(rows.map(r=>r.portfolio!.coverage)),
      firstFour:mean(rows.map(r=>r.firstFour!)),rest:size>4?mean(rows.map(r=>r.rest!)):undefined,
      thresholds:threshold(size).map((hits,i)=>({hits,count:results.filter(v=>v>=hits).length,
        observed:mean(rows.map(r=>Number(r.best!>=hits))),modeled:mean(rows.map(r=>r.modeled![i]))}))}]
  })))
  return {folds,summary}
}
export type BuilderBenchmark=ReturnType<typeof benchmarkBuilder>
