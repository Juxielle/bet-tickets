import { optimize } from './optimizer'
import type { HistoricalMatch } from './backtesting'
import { beamPortfolio, budgetFor } from './beam'
import { analyze } from './calculations'
import { kickoffCohorts } from './chronology'
import { exactHitMetrics, portfolioExactHitProbability, prepareExactProfiles, refineExactHits } from './exactHits'
import { makePick, permitted, validateTicket } from './generator'
import { objective } from './portfolio'
import { covers, simulate } from './simulation'
import { defaults, markets, singles, type Config, type Match, type Single, type Ticket } from './types'

const sizes=[3,6,10,20,50]
const thresholds=[20,19,18,17,16]
const candidateBudget=120
export const validationArms=['Initial commun','V7','V8','V8.1'] as const
type Arm=typeof validationArms[number]
const mean=(values:number[])=>values.reduce((s,n)=>s+n,0)/values.length

export function exactValidationConfig(count:number,stress:boolean):Config {
  return {...defaults,count,fixed:20,computeLevel:0,overlap:100,exposure:0,outsiders:true,
    multiMarket:true,pivotAware:true,adaptiveMode:3,beamWidth:stress?18:24,
    pivotStableGap:stress?15:defaults.pivotStableGap,marketCoverageWeight:stress?1.10:1,
    beamDiversity:stress?3:defaults.beamDiversity,timeBudget:30000,evaluationBudget:350000}
}

function bestThreshold(sim:ReturnType<typeof simulate>[number],threshold:number) {
  return sim.maximumDistribution.slice(threshold).reduce((s,p)=>s+p,0)
}

export function searchValidationPortfolio(initial:Ticket[],config:Config,arm:Arm,critical:Map<string,number>) {
  const profiles=prepareExactProfiles(initial,config)
  const grade=arm==='V7' ? objective(profiles.map(r=>r.match),config) :
    (tickets:Ticket[])=>portfolioExactHitProbability(tickets,config)
  const choices=new Map(profiles.map(({match,analysis,profile})=>[match.id,profile==='Stable' ? [] :
    markets.map(m=>makePick(match,m,analysis)).flatMap(p=>p && permitted(p,config)?[p]:[])]))
  const positions=profiles.flatMap(({match})=>initial.flatMap((t,i)=>{
    const index=t.picks.findIndex(p=>p.match.id===match.id && !p.locked)
    return index<0 || !choices.get(match.id)?.length ? [] : [{i,index,id:match.id}]
  }))
  if(arm==='V8.1') positions.sort((a,b)=>(critical.get(b.id) ?? 0)-(critical.get(a.id) ?? 0))
  const marginal=new Map<string,number>()
  let evaluations=0,swaps=0,tickets=initial
  if(arm==='Initial commun') return {tickets,evaluations,swaps,marginal:[]}
  let score=grade(tickets)
  for(let pass=0;pass<8 && evaluations<candidateBudget;pass++) {
    let changed=false
    for(const {i,index,id} of positions) {
      const ticket=tickets[i]
      const pick=ticket.picks[index]
      const others=tickets.filter((_,j)=>j!==i)
      let best=tickets,bestScore=score
      for(const p of choices.get(id) ?? []) {
        if(evaluations>=candidateBudget) break
        if(p.market===pick.market) continue
        const picks=ticket.picks.map((prior,j)=>j===index?p:prior)
        if(validateTicket(picks,{...config,stake:ticket.stake},others)) continue
        const trial=tickets.map((prior,j)=>j===i?{...prior,picks}:prior)
        evaluations++
        const value=grade(trial)
        if(arm!=='V7') for(const outcome of singles) {
          if(!covers(pick.market,outcome) && covers(p.market,outcome)) {
            const key=id+'|'+outcome
            marginal.set(key,Math.max(marginal.get(key) ?? -Infinity,value-score))
          }
        }
        if(value>bestScore+1e-12) {best=trial;bestScore=value}
      }
      if(best!==tickets) {swaps++;changed=true;tickets=best;score=bestScore}
      if(evaluations>=candidateBudget) break
    }
    if(!changed) break
  }
  return {tickets,evaluations,swaps,marginal:[...marginal].map(([key,delta])=>{
    const [matchId,outcome]=key.split('|')
    return {matchId,outcome,delta}
  })}
}

function similarity(tickets:Ticket[]) {
  let equal=0,pairs=0
  for(const [i,t] of tickets.entries()) {
    const own=new Map(t.picks.map(p=>[p.match.id,p.market]))
    for(const other of tickets.slice(i+1)) {
      equal+=other.picks.filter(p=>own.get(p.match.id)===p.market).length/t.picks.length
      pairs++
    }
  }
  return pairs ? equal/pairs : 0
}

function doubleContribution(tickets:Ticket[],actual:Map<string,Single>,config:Config) {
  const result={helped:[0,0,0],hurt:[0,0,0],avoided:0,added:0}
  for(const t of tickets) {
    let hits=0,referenceHits=0
    for(const p of t.picks) {
      const outcome=actual.get(p.match.id)!
      const hit=Number(covers(p.market,outcome))
      const reference=p.market.length>1 ? Number(analyze(p.match,config).favorite===outcome) : hit
      hits+=hit
      referenceHits+=reference
      result.avoided+=Number(hit>reference)
      result.added+=Number(hit<reference)
    }
    for(const [i,n] of thresholds.slice(0,3).entries()) {
      result.helped[i]+=Number(hits>=n && referenceHits<n)
      result.hurt[i]+=Number(hits<n && referenceHits>=n)
    }
  }
  return result
}

function assess(attempt:ReturnType<typeof searchValidationPortfolio>,config:Config,records:HistoricalMatch[],simulation:ReturnType<typeof simulate>[number]) {
  const {tickets,evaluations,swaps,marginal}=attempt
  const actual=new Map(records.map(row=>[row.match.id,row.result]))
  const outcomes=tickets.map(t=>{
    const misses=t.picks.filter(p=>!covers(p.market,actual.get(p.match.id)!)).map(p=>p.match.id)
    return {hits:t.picks.length-misses.length,misses}
  })
  const best=Math.max(...outcomes.map(t=>t.hits))
  const leaders=outcomes.filter(t=>t.hits===best)
  const metrics=exactHitMetrics(tickets,config,simulation)
  const individual=mean(tickets.map(t=>t.picks.reduce((p,s)=>p*s.probability,1)))
  const effective=Math.min(tickets.length,Math.log1p(-metrics.exact)/Math.log1p(-individual))
  const bottlenecks=metrics.markets.flatMap(r=>{
    const frequency=leaders.filter(t=>t.misses.includes(r.match.id)).length/leaders.length
    return frequency?[{match:r.match,frequency,score:frequency/(20-best),critical:r.critical}]:[]
  }).sort((a,b)=>b.score-a.score || b.critical-a.critical)
  const perfectTickets=tickets.flatMap((t,i)=>outcomes[i].hits===20 ? [{
    ticket:i+1,method:t.method,variants:tickets.length,
    matches:t.picks.map(p=>{
      const row=metrics.markets.find(m=>m.match.id===p.match.id)!
      const result=actual.get(p.match.id)!
      return {match:p.match,market:p.market,probability:p.probability,uncertainty:row.uncertainty,
        result,alternatives:row.outcomes}
    }),
  }] : [])
  const profiles=[20,19,18,17].map(hits=>{
    const group=tickets.filter((_,i)=>outcomes[i].hits===hits)
    return {hits,count:group.length,doubles:group.reduce((sum,t)=>sum+t.picks.filter(p=>p.market.length>1).length,0)}
  })
  return {perfectTickets,profiles,model:[metrics.exact,...thresholds.slice(1).map(n=>Math.max(metrics.exact,bestThreshold(simulation,n)))],
    expectedMax:metrics.expectedMax,coverage:metrics.coverage,similarity:similarity(tickets),effective,
    best,meanHits:mean(outcomes.map(t=>t.hits)),histogram:thresholds.map(n=>outcomes.filter(t=>t.hits===n).length),
    bottlenecks,evaluations,swaps,marginal,dc:doubleContribution(tickets,actual,config)}
}

function leytonDiagnostic(tickets:Ticket[],config:Config) {
  const match=tickets[0]?.picks.find(p=>p.match.home==='Leyton Orient' && p.match.away==='Wrexham')?.match
  if(!match) return
  const analysis=analyze(match,config)
  const selected=tickets.map(t=>t.picks.find(p=>p.match.id===match.id)!)
  const baseline=portfolioExactHitProbability(tickets,config)
  const trials=tickets.flatMap((ticket,i)=>markets.flatMap(market=>{
    if(covers(selected[i].market,'X') || !covers(market,'X')) return []
    const option=makePick(match,market,analysis)
    if(!option) return []
    const picks=ticket.picks.map(p=>p.match.id===match.id?option:p)
    const reason=validateTicket(picks,config,tickets.filter((_,j)=>j!==i))
    return [{ticket:i+1,from:selected[i].market,to:market,reason,portfolio:tickets.map((t,j)=>j===i?{...t,picks}:t)}]
  }))
  const valid=trials.filter(t=>!t.reason)
  const [before,...after]=simulate([tickets,...valid.map(t=>t.portfolio)],{iterations:16000,seed:config.seed^90141})
  return {match,probability:analysis.probability,selected:selected.map(p=>p.market),alternatives:valid.map((t,i)=>({
    ticket:t.ticket,from:t.from,to:t.to,delta20:portfolioExactHitProbability(t.portfolio,config)-baseline,
    delta19:bestThreshold(after[i],19)-bestThreshold(before,19),
  })).sort((a,b)=>b.delta20-a.delta20),invalid:trials.filter(t=>t.reason).map(({ticket,to,reason})=>({ticket,to,reason}))}
}

function window20(records:HistoricalMatch[],count:number,stress:boolean) {
  const matches=records.map(r=>r.match)
  const config=exactValidationConfig(count,stress)
  const initial=beamPortfolio(matches,config,budgetFor(config,20),true)[0]
  const simulations=stress?12000:8000
  const seed=config.seed^52981
  const baseline=simulate([initial],{iterations:2000,seed})[0]
  const critical=new Map(exactHitMetrics(initial,config,baseline).markets.map(r=>[r.match.id,r.critical]))
  const attempts=validationArms.map(arm=>searchValidationPortfolio(initial,config,arm,critical))
  const simulated=simulate(attempts.map(a=>a.tickets),{iterations:simulations,seed})
  const comparisons=attempts.map((a,i)=>({arm:validationArms[i],...assess(a,config,records,simulated[i])}))
  return {comparisons}
}

export function reproduceLeyton(records:HistoricalMatch[]) {
  const group=kickoffCohorts(records,Infinity).find(r=>r.date==='2024-09-28')?.games.slice(0,20)
  if(!group || group.length<20) return
  const config={...exactValidationConfig(3,false),beamWidth:0,timeBudget:0,evaluationBudget:0}
  const initial=optimize(group.map(r=>r.match),config,undefined,undefined,false).tickets
  return leytonDiagnostic(refineExactHits(initial,config).tickets,config)
}

export function clusteredInterval(blocks:{estimate:number;weight:number}[],range:[number,number]=[0,1]) {
  const weight=blocks.reduce((s,b)=>s+b.weight,0)
  if(!weight) return undefined
  const value=blocks.reduce((s,b)=>s+b.weight*b.estimate,0)/weight
  const radius=(range[1]-range[0])*Math.sqrt(Math.log(40)*blocks.reduce((s,b)=>s+(b.weight/weight)**2,0)/2)
  return {value,lower:Math.max(range[0],value-radius),upper:Math.min(range[1],value+radius)}
}

function summarize(folds:{date:string;count:number;stress:boolean;period:string;comparisons?:ReturnType<typeof window20>['comparisons']}[]) {
  return ['Validation','Test'].flatMap(period=>sizes.flatMap(count=>[false,true].flatMap(stress=>validationArms.flatMap((arm,index)=>{
    const foldsForArm=folds.filter(f=>f.period===period && f.count===count && f.stress===stress && f.comparisons)
    if(!foldsForArm.length) return []
    const rows=foldsForArm.map(f=>({date:f.date,data:f.comparisons![index],reference:f.comparisons![1]}))
    const block=(metric:(row:typeof rows[number])=>number)=>{
      const days=new Map<string,number[]>()
      for(const row of rows) {
        const day=days.get(row.date) ?? []
        day.push(metric(row))
        days.set(row.date,day)
      }
      return [...days.values()].map(values=>({estimate:mean(values),weight:values.length}))
    }
    return [{period,count,stress,arm,windows:rows.length,dates:new Set(rows.map(r=>r.date)).size,
      thresholds:thresholds.map((hits,i)=>({hits,observed:clusteredInterval(block(r=>Number(r.data.best>=hits)))!,
        difference:clusteredInterval(block(r=>Number(r.data.best>=hits)-Number(r.reference.best>=hits)),[-1,1])!,
        model:mean(rows.map(r=>r.data.model[i])),
        brier:mean(rows.map(r=>(r.data.model[i]-Number(r.data.best>=hits))**2))})),
      meanMax:mean(rows.map(r=>r.data.best)),meanHits:mean(rows.map(r=>r.data.meanHits)),
      similarity:mean(rows.map(r=>r.data.similarity)),effective:mean(rows.map(r=>r.data.effective)),
      swaps:rows.reduce((s,r)=>s+r.data.swaps,0),evaluations:rows.reduce((s,r)=>s+r.data.evaluations,0),
      dc:thresholds.slice(0,3).map((hits,i)=>({hits,helped:rows.reduce((s,r)=>s+r.data.dc.helped[i],0),hurt:rows.reduce((s,r)=>s+r.data.dc.hurt[i],0)})),
      errorsAvoided:rows.reduce((s,r)=>s+r.data.dc.avoided,0),errorsAdded:rows.reduce((s,r)=>s+r.data.dc.added,0)}]
  }))))
}

export function benchmarkExactValidation(records:HistoricalMatch[],progress:(value:number)=>void=()=>{}) {
  const days=kickoffCohorts(records,Infinity).filter(r=>r.games.length>=20)
  const split=Math.ceil(days.length/2)
  const cases=days.flatMap(({date,games},d)=>{
    const period=d<split?'Validation':'Test'
    const anchors=sizes.filter(count=>count!==6).map(count=>({date,period,count,offset:0,stress:false,games:games.slice(0,20)}))
    const rolling=Array.from({length:games.length-19},(_,offset)=>({date,period,count:6,offset,stress:false,games:games.slice(offset,offset+20)}))
    return [...rolling,...anchors,{date,period,count:6,offset:0,stress:true,games:games.slice(0,20)}]
  })
  const folds=cases.map(({date,period,count,offset,stress,games},i)=>{
    try {
      const {comparisons}=window20(games,count,stress)
      return {date,period,count,offset,stress,comparisons}
    } catch(error) {
      return {date,period,count,offset,stress,error:String(error)}
    } finally {progress((i+1)/cases.length)}
  })
  const bottlenecks=new Map<string,{match:Match;windows:number;frequency:number;score:number}>()
  for(const fold of folds.filter(f=>f.period==='Test' && f.count===6 && !f.stress)) {
    for(const row of fold.comparisons?.[3].bottlenecks ?? []) {
      const value=bottlenecks.get(row.match.id) ?? {match:row.match,windows:0,frequency:0,score:0}
      value.windows++
      value.frequency+=row.frequency
      value.score+=row.score
      bottlenecks.set(row.match.id,value)
    }
  }
  return {folds,summary:summarize(folds),candidateBudget,dates:days.length,
    bottlenecks:[...bottlenecks.values()].sort((a,b)=>b.score-a.score),leyton:reproduceLeyton(records)}
}
