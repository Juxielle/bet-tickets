import { scenarioMatrix, type ComparableEvidence } from './adaptive'
import { makePick, permitted, validateTicket } from './generator'
import { hitDistribution } from './ceilingRefinement'
import { portfolioExactHitProbability } from './exactHits'
import { marketPortfolio } from './multiMarket'
import { optimize, type OptimizationResult } from './optimizer'
import { covers, simulate } from './simulation'
import { defaults, doubles, markets, singles, type Config, type Match, type Pick, type Single, type Ticket } from './types'

export const v11Sizes=[3,4,5,6,8,10,15,20,30]
export const v11Modes=['Référence','Matchs pivots adaptatif','Optimiseur global'] as const
export const v11Policies=['Parfait','Équilibre','Robustesse'] as const
type Policy=typeof v11Policies[number]
export type V11Mode=1|2
const mean=(ns:number[])=>ns.length?ns.reduce((sum,n)=>sum+n,0)/ns.length:0
export const lengthThresholds=(size:number)=>[size,Math.ceil(9*size/10),Math.ceil(8*size/10)]

export function classifyV11(matches:Match[],config:Config,history?:Map<string,ComparableEvidence>) {
  return scenarioMatrix(matches,config,history).map(row=>{
    const {analysis:a,match,quality}=row
    const published=row.scenarios.filter(s=>s.market.length>1 && s.odds!==undefined)
    const disagreement=published.length ? mean(published.map(s=>Math.abs(s.difference ?? 0))) : 0
    const stable=a.probability[a.favorite]>=config.pivotStableProbability/100 && a.gap>=config.pivotStableGap/100
    const kind=disagreement>=.2 || (a.probability[a.favorite]<config.pivotTrapProbability/100 && a.gap<config.pivotTrapGap/100) ? 'Piège' :
      stable?'Stable':a.gap>=config.moderateGap/100?'Assez stable':'Incertain'
    const options=markets.map(m=>makePick(match,m,a)).filter((p):p is Pick=>!!p&&permitted(p,config))
    const principal=options.find(p=>p.market===a.favorite)
    return {...row,kind,reliability:quality.score,disagreement,quotedDoubles:published.length,options,principal,
      pillar:kind==='Stable' && !!principal, diversify:kind==='Incertain' || kind==='Piège'}
  }).sort((a,b)=>b.reliability-a.reliability || a.match.id.localeCompare(b.match.id))
}

type Classified=ReturnType<typeof classifyV11>
export function v11Miss(pick:Pick,result:Single,row:Classified[number]) {
  if(covers(pick.market,result)) return
  const {analysis,kind}=row
  const ranking=[analysis.favorite,analysis.alternative,analysis.outsider]
  return {id:pick.match.id,label:pick.match.home+' – '+pick.match.away,market:pick.market,result,ranking,
    actualRank:ranking.indexOf(result)+1,actualProbability:analysis.probability[result],pickProbability:pick.probability,
    kind,risk:1-pick.probability,doubles:doubles.filter(m=>pick.match.odds[m]!==undefined && covers(m,result))}
}
function stats(tickets:Ticket[],rows:Classified) {
  const reference=new Map(rows.map(row=>[row.match.id,row]))
  const table=marketPortfolio(tickets,reference)
  const qualities=tickets.map(t=>mean(t.picks.map(p=>p.probability*(.5+.5*(reference.get(p.match.id)?.reliability ?? .5)))))
  const floor=mean(tickets.map(t=>Math.min(...t.picks.map(p=>p.probability))))
  const weak=Math.max(...tickets.map(t=>t.picks.filter(p=>p.probability<.5).length/t.picks.length))
  const fragile=mean(tickets.map(t=>t.picks.reduce((s,p)=>s+(1-p.probability)**2,0)/t.picks.length))
  const count=tickets.length
  const pairs=tickets.flatMap((t,i)=>tickets.slice(i+1).map(u=>{
    const byId=new Map(u.picks.map(p=>[p.match.id,p.market]))
    return t.picks.filter(p=>byId.get(p.match.id)===p.market).length/Math.max(t.picks.length,u.picks.length)
  }))
  const pillarDivergence=mean(rows.filter(r=>r.pillar).map(r=>{
    const picks=tickets.flatMap(t=>t.picks.filter(p=>p.match.id===r.match.id))
    return picks.length ? 1-Math.max(...markets.map(m=>picks.filter(p=>p.market===m).length))/picks.length : 0
  }))
  return {coverage:table.marketCoverage,concentration:table.failureConcentration,
    distinct:table.counts,similarity:mean(pairs),quality:mean(qualities),floor,weak,fragile,
    expected:table.expected,pillarDivergence,sharedRisk:table.worst,count}
}

function localScore(tickets:Ticket[],rows:Classified,length:number,policy:Policy) {
  const metrics=stats(tickets,rows)
  const thresholds=lengthThresholds(length)
  const distributions=tickets.map(t=>hitDistribution(t.picks.map(p=>p.probability)))
  const tails=thresholds.map((n,i)=>i===0 && tickets.length<=5 && length<=10 ?
    portfolioExactHitProbability(tickets,{...v11Reference,fixed:length}) :
    Math.max(...distributions.map(m=>m.slice(n).reduce((sum,p)=>sum+p,0))))
  // Rescale the rare-event signal per selection without changing any probability.
  return portfolioScore(tails,metrics,length,policy)
}

function portfolioScore(tails:number[],metrics:ReturnType<typeof stats>,length:number,policy:Policy) {
  const perfect=Math.pow(tails[0],1/length)
  const penalty=(.10+.14*Math.max(0,Math.min(1,(length-4)/16)))*(metrics.fragile+metrics.concentration+metrics.weak)
  const safety=.12*metrics.quality+.08*metrics.floor-.08*metrics.pillarDivergence
  if(policy==='Parfait') return .7*perfect+.12*tails[1]+.06*tails[2]+safety-penalty
  if(policy==='Robustesse') return .30*perfect+.18*tails[1]+.17*tails[2]+.13*metrics.expected/length+safety-penalty
  return .48*perfect+.17*tails[1]+.10*tails[2]+.09*metrics.expected/length+safety-penalty
}

export const v11Reference={...defaults,count:4,overlap:100,exposure:0,outsiders:true,computeLevel:0,
  multiMarket:true,pivotAware:true,adaptiveMode:3}
export function v11Configs(config:Config,mode:V11Mode) {
  return mode===1?{...config,method:5,pivotAware:true,adaptiveMode:Math.max(1,config.adaptiveMode)}:
    {...config,pivotAware:true,adaptiveMode:Math.max(1,config.adaptiveMode)}
}

export function v11Candidates(matches:Match[],config:Config,mode:V11Mode,history?:Map<string,ComparableEvidence>,previous?:Ticket[]) {
  const settings=v11Configs(config,mode)
  const rows=classifyV11(matches,settings,history)
  const length=settings.fixed||settings.max
  const start=performance.now()
  const ordered=rows.map(r=>r.match)
  const initial=optimize(ordered,settings,previous,history,false)
  // Mixed-length portfolios retain the original search. The thresholds below require a common length.
  if(initial.tickets.some(t=>t.picks.length!==length)) return {initial,settings,rows,plans:v11Policies.map(policy=>({policy,tickets:initial.tickets,swaps:0,evaluations:0})),start}
  const byId=new Map(rows.map(r=>[r.match.id,r]))
  const strongest=rows.slice(0,Math.min(rows.length,length+6))
  const plans=v11Policies.map(policy=>{
    let tickets=initial.tickets
    let score=localScore(tickets,rows,length,policy)
    const slots=tickets.flatMap((t,i)=>t.picks.flatMap((p,j)=>p.locked || byId.get(p.match.id)?.pillar?[]:[{i,j}]))
    slots.sort((a,b)=>tickets[a.i].picks[a.j].probability-tickets[b.i].picks[b.j].probability)
    let evaluations=0,swaps=0
    const budget=Math.min(180,32+length*tickets.length*2)
    for(let pass=0;pass<2 && evaluations<budget;pass++) {
      let changed=false
      for(const {i,j} of slots) {
        const t=tickets[i]
        const pick=t.picks[j]
        const row=byId.get(pick.match.id)
        const others=tickets.filter((_,k)=>k!==i)
        const replacements=mode===2 && length>=5 ? strongest.filter(r=>!t.picks.some(p=>p.match.id===r.match.id))
          .slice(0,length>=15?3:2).flatMap(r=>[...r.options].sort((a,b)=>b.probability-a.probability).slice(0,2)) : []
        let best=tickets,bestScore=score
        for(const option of [...(row?.options ?? []),...replacements]) {
          if(evaluations>=budget) break
          if(option.match.id===pick.match.id && option.market===pick.market) continue
          if(row?.kind==='Assez stable' && option.match.id===pick.match.id && option.probability<pick.probability && !row.diversify) continue
          const picks=t.picks.map((p,k)=>k===j?option:p)
          if(validateTicket(picks,{...settings,stake:t.stake},others)) continue
          const trial=tickets.map((prior,k)=>k===i?{...prior,picks}:prior)
          const value=localScore(trial,rows,length,policy)
          evaluations++
          if(value>bestScore+1e-12) {best=trial;bestScore=value}
        }
        if(best!==tickets) {tickets=best;score=bestScore;swaps++;changed=true}
        if(evaluations>=budget) break
      }
      if(!changed) break
    }
    const [initialSim,trialSim]=simulate([initial.tickets,tickets],{iterations:1024,seed:settings.seed^8177})
    const finalScore=(portfolio:Ticket[],simulation:typeof initialSim)=>{
      const exact=portfolio.length<=8?portfolioExactHitProbability(portfolio,settings):simulation.any
      const model=lengthThresholds(length).map(n=>n===length?exact:Math.max(exact,simulation.maximumDistribution.slice(n).reduce((s,p)=>s+p,0)))
      return portfolioScore(model,stats(portfolio,rows),length,policy)
    }
    if(finalScore(tickets,trialSim)<finalScore(initial.tickets,initialSim)) return {policy,tickets:initial.tickets,swaps:0,evaluations}
    return {policy,tickets,swaps,evaluations}
  })
  return {initial,settings,rows,plans,start}
}

export function v11Portfolio(tickets:Ticket[],rows:Classified,config:Config,iterations=2048) {
  const lengths=tickets.map(t=>t.picks.length)
  const size=lengths[0]
  const sameLength=lengths.every(n=>n===size)
  const [sim]=simulate([tickets],{iterations,seed:config.seed^8177})
  const mass=sim.maximumDistribution
  const exact=tickets.length<=8 ? portfolioExactHitProbability(tickets,config) : sim.any
  const marginal=tickets.map((_,i)=>tickets.length<=8 ? Math.max(0,exact-portfolioExactHitProbability(tickets.filter((_,j)=>j!==i),config)) :
    sim.uniqueWins[i])
  const observedModel=lengthThresholds(size).map(n=>n===size ? exact : sameLength?
    Math.max(exact,mass.slice(n).reduce((s,p)=>s+p,0)):undefined)
  return {...stats(tickets,rows),exact,modeledExact:tickets.length<=8,modeled:observedModel,marginal,
    expectedMax:mass.reduce((sum,p,i)=>sum+p*i,0),sim,matrix:rows.flatMap(r=>{
      const selections=tickets.map(t=>t.picks.find(p=>p.match.id===r.match.id)?.market)
      if(!selections.some(Boolean)) return []
      return [{id:r.match.id,label:r.match.home+' – '+r.match.away,selections,distinct:singles.filter(o=>selections.some(m=>m!==undefined && covers(m,o))).length}]
    })}
}

export function chooseV11Policy(observations:{policy:Policy;max:number;size:number}[],size:number):Policy {
  // Each observation is the best ticket of an earlier, independent day-sized portfolio.
  const policies=v11Policies.map(policy=>{
    const previous=observations.filter(r=>r.policy===policy && r.size===size)
    const [perfect,near,good]=lengthThresholds(size)
    return {policy,count:previous.length,rank:[perfect,near,good].map(n=>previous.filter(r=>r.max>=n).length)
      .concat(mean(previous.map(r=>r.max)))}
  })
  if(policies.some(p=>p.count<2)) return size<=4?'Parfait':size<=10?'Équilibre':'Robustesse'
  return policies.reduce((best,next)=>{
    const i=next.rank.findIndex((n,i)=>n!==best.rank[i])
    return i>=0 && next.rank[i]>best.rank[i]?next:best
  }).policy
}

export function finishV11(bundle:ReturnType<typeof v11Candidates>,policy:Policy):OptimizationResult {
  const {tickets,evaluations}=bundle.plans.find(plan=>plan.policy===policy)!
  const size=bundle.settings.fixed||bundle.settings.max
  const result=v11Portfolio(tickets,bundle.rows,bundle.settings,bundle.settings.simulations)
  const simulation=result.sim
  return {...bundle.initial,tickets,elapsed:performance.now()-bundle.start,evaluated:bundle.initial.evaluated+evaluations,
    algorithm:'V11 · '+policy,score:localScore(tickets,bundle.rows,size,policy),
    simulation:{any:simulation.any,none:simulation.none,iterations:simulation.iterations,anyInterval:simulation.anyInterval,
      thresholds:simulation.thresholds.map(row=>row.map(({hits,rate})=>({hits,rate})))}}
}
