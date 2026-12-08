import { type ComparableEvidence } from './adaptive'
import { ticketStats } from './calculations'
import { hitDistribution } from './ceilingRefinement'
import { portfolioExactHitProbability } from './exactHits'
import { validateTicket } from './generator'
import { marketPortfolio } from './multiMarket'
import { optimize, type OptimizationResult } from './optimizer'
import { checkConfig } from './schemas'
import { covers, simulate } from './simulation'
import { classifyV11, v11Candidates } from './sizeAdaptive'
import { singles, type Config, type Match, type Pick, type Ticket } from './types'

export const builderModes=['Construction directe','Progressive 4 → N','Progressive 5 → N','Progressive 8 → N',
  'Progressive + Pivot','Progressive + Global Optimizer'] as const
export type BuilderMode=1|2|3|4|5
export type SeedProtection='strict'|'pillars'
export type BuilderOrder='individual'|'marginal'|'coverage'
export interface BuilderOptions {order:BuilderOrder; protectLeader?:boolean}

export interface BuilderChange {
  ticket:string; matchId:string; label:string; market:Pick['market']; probability:number; uncertainty:number;
  damage:number; perfectLoss:number; portfolioLoss:number; scoreBefore:number; scoreAfter:number;
  errorConcentration:number; complementarity:number; odds:number; replacement?:{matchId:string;market:Pick['market']}
}
export interface BuilderStep {
  size:number; score:number; perfect:number; exact:boolean; meanHits:number;
  portfolioCoverage:number; concentration:number; chances:{ticket:string;probability:number}[];
  additions:BuilderChange[];
}
export interface BuilderTrace {mode:BuilderMode;seed:number;protection:SeedProtection;evaluations:number;steps:BuilderStep[]; root:{ticket:string;picks:{matchId:string;label:string;market:Pick['market'];p:number}[]}[]}
type MatchRows=ReturnType<typeof classifyV11>
type State={tickets:Ticket[];score:ReturnType<typeof evaluate>;changes:BuilderChange[]; priority?:number}
const mean=(values:number[])=>values.length?values.reduce((sum,p)=>sum+p,0)/values.length:0
const tail=(mass:number[],n:number)=>mass.slice(n).reduce((sum,p)=>sum+p,0)

function evaluate(tickets:Ticket[],rows:Map<string,MatchRows[number]>,config:Config) {
  const size=mean(tickets.map(t=>t.picks.length))
  const distributions=tickets.map(t=>hitDistribution(t.picks.map(p=>p.probability)))
  const chances=tickets.map((t,i)=>({ticket:t.id,probability:distributions[i].at(-1)!}))
  const exact=tickets.length<=5
  const perfect=exact?portfolioExactHitProbability(tickets,config):Math.max(...chances.map(p=>p.probability))
  const portfolio=marketPortfolio(tickets,rows)
  const near=(fraction:number)=>Math.max(...distributions.map((mass,i)=>tail(mass,Math.ceil(tickets[i].picks.length*fraction))))
  const floor=mean(tickets.map(t=>Math.min(...t.picks.map(p=>p.probability))))
  const priced=mean(tickets.flatMap(t=>t.picks.map(p=>Math.tanh(Math.log(p.odds*p.probability)))))
  const uncertainty=mean(tickets.flatMap(t=>t.picks.map(p=>rows.get(p.match.id)?.analysis.uncertainty ?? 0)))
  // The root gives rare exact probabilities a comparable scale as the depth changes.
  const quality=.61*perfect**(1/size)+.13*near(.95)+.10*near(.90)+.06*near(.80)+
    .12*portfolio.expected/size+.06*floor+.06*portfolio.marketCoverage+.05*priced-.19*portfolio.failureConcentration-.045*uncertainty
  return {quality,perfect,exact,expected:portfolio.expected,coverage:portfolio.marketCoverage,
    concentration:portfolio.failureConcentration,chances}
}

function partial(config:Config,size:number,target:number) {
  const shared=Math.floor(config.overlap*target/100+1e-9)
  return {...config,fixed:size,minOdds:size===target?config.minOdds:0,
    favorites:Math.max(0,config.favorites-(target-size)),
    maxDoubles:Math.min(100,config.maxDoubles*target/size),
    overlap:shared===0?0:100,
    overlapCount:Math.min(shared,config.overlapCount || shared)};
}

function finalScore(tickets:Ticket[],rows:Map<string,MatchRows[number]>,config:Config,sim:ReturnType<typeof simulate>[number]) {
  const size=tickets[0].picks.length
  const m=evaluate(tickets,rows,config)
  const perfect=m.exact?m.perfect:sim.any
  const at=(fraction:number)=>Math.ceil(size*fraction)===size ? perfect :
    Math.max(perfect,tail(sim.maximumDistribution,Math.ceil(size*fraction)))
  return .64*perfect**(1/size)+.14*at(.95)+.10*at(.90)+.07*at(.80)+
    .12*sim.meanCorrect/size+.06*m.coverage-.19*m.concentration
}

export function buildLongTickets(matches:Match[],config:Config,mode:BuilderMode,history?:Map<string,ComparableEvidence>,
  previous?:Ticket[],protection:SeedProtection=mode===5?'pillars':'strict',withSimulation=true,options?:BuilderOptions):OptimizationResult {
  const started=performance.now()
  if(!config.fixed) throw new Error('V12 nécessite une taille fixe.')
  const count=previous?.length ?? config.count
  const settings={...config,count,method:mode===4?5:config.method,pivotAware:mode>=4 || config.pivotAware}
  const invalid=checkConfig(settings)
  if(invalid) throw new Error(invalid)
  const length=settings.fixed
  const pool=[...new Map(matches.map(m=>[m.id,m])).values()]
  if(pool.length<length) throw new Error('V12 nécessite '+length+' matchs distincts.')
  if(settings.budget && (previous?.reduce((s,t)=>s+t.stake,0) ?? settings.stake*count)>settings.budget+1e-9) throw new Error('Budget du portefeuille dépassé.')
  const seed=Math.min(length,mode===2?5:mode===3?8:4)
  if(previous?.some(t=>t.picks.filter(p=>p.locked).length>seed)) throw new Error('La taille de départ V12 est inférieure au nombre de sélections verrouillées.')
  const rows=new Map(classifyV11(pool,settings,history).map(r=>[r.match.id,r]))
  const available=[...rows.values()].flatMap(r=>r.options)
  const beamWidth=mode===5?3:2
  let evaluations=0
  const limit=settings.evaluationBudget || 16000
  const deadline=settings.timeBudget?performance.now()+settings.timeBudget:Infinity

  function record(score:State['score'],size:number,additions:BuilderChange[]):BuilderStep {
    return {size,score:score.quality,perfect:score.perfect,exact:score.exact,meanHits:score.expected,
      portfolioCoverage:score.coverage,concentration:score.concentration,chances:score.chances,additions}
  }
  function advance(initial:OptimizationResult) {
    const root=initial.tickets
    const protectedIds=root.map(t=>new Set(t.picks.filter(p=>p.locked || protection==='strict' || rows.get(p.match.id)?.pillar).map(p=>p.match.id)))
    const leader=root.reduce((a,b)=>ticketStats(b).chance>ticketStats(a).chance?b:a).id
    const first=evaluate(root,rows,settings)
    let frontier:State[]=[{tickets:root,score:first,changes:[]}]
    const steps=[record(first,seed,[])]
    for(let size=seed+1;size<=length;size++) {
      const target=partial(settings,size,length)
      for(let position=0;position<count;position++) {
        const i=(position+size-seed-1)%count
        const next:State[]=[]
        const seen=new Set<string>()
        for(const state of frontier) {
          const ticket=state.tickets[i]
          const others=state.tickets.filter((_,j)=>j!==i)
          const occupied=new Set(ticket.picks.map(p=>p.match.id))
          const onOther=new Map<string,Pick[]>()
          for(const t of others) for(const p of t.picks) onOther.set(p.match.id,[...(onOther.get(p.match.id) ?? []),p])
          const rank=(p:Pick)=>{
            const row=rows.get(p.match.id)!
            const extra=singles.reduce((s,o)=>s+(covers(p.market,o) && !(onOther.get(p.match.id) ?? [])
              .some(q=>covers(q.market,o))?row.analysis.probability[o]:0),0)
            const base=.65*p.probability+.14*row.reliability+.09*extra+.09*Math.tanh(Math.log(p.odds*p.probability))
            if(options?.order==='individual') return p.probability
            return base+(mode===4 && row.pillar && p.market===row.analysis.favorite ? .06:0)
          }
          const candidates=available.filter(p=>!occupied.has(p.match.id)).map(p=>({p,merit:rank(p)})).sort((a,b)=>b.merit-a.merit)
          if(options?.protectLeader && ticket.id===leader) candidates.sort((a,b)=>b.p.probability-a.p.probability || b.merit-a.merit)
          let accepted=0,leaderProbability=0
          for(const {p} of candidates) {
            if(evaluations>=limit || performance.now()>=deadline) throw new Error('Budget V12 épuisé à '+size+' matchs.')
            const picks=[...ticket.picks,p]
            if(validateTicket(picks,{...target,stake:ticket.stake},others)) continue
            if(options?.protectLeader && ticket.id===leader) {
              leaderProbability=Math.max(leaderProbability,p.probability)
              if(p.probability<leaderProbability*.98) continue
            }
            const tickets=state.tickets.map((t,j)=>j===i?{...t,picks}:t)
            const score=evaluate(tickets,rows,settings)
            evaluations++
            const perfectLoss=ticketStats(ticket).chance-ticketStats(tickets[i]).chance
            const signature=tickets.map(t=>t.picks.map(q=>q.match.id+'|'+q.market).sort().join(',')).join(';')
            if(!seen.has(signature)) {
              seen.add(signature)
              const priority=options?.order==='individual' ? (state.priority ?? 0)+Math.log(p.probability) :
                options?.order==='coverage' ? score.perfect : score.quality
              next.push({tickets,score,priority,changes:[...state.changes,{ticket:ticket.id,matchId:p.match.id,label:p.match.home+' – '+p.match.away,
                market:p.market,probability:p.probability,uncertainty:rows.get(p.match.id)!.analysis.uncertainty,
                damage:state.score.quality-score.quality,perfectLoss,portfolioLoss:state.score.perfect-score.perfect,
                scoreBefore:state.score.quality,scoreAfter:score.quality,errorConcentration:score.concentration,
                complementarity:score.coverage-state.score.coverage,odds:p.odds}]})
            }
            if(++accepted>=8) break
          }
        }
        if(!next.length) throw new Error('Aucune extension admissible à '+size+' matchs pour le ticket '+(i+1)+'.')
        frontier=next.sort((a,b)=>(b.priority ?? b.score.quality)-(a.priority ?? a.score.quality) || b.score.quality-a.score.quality).slice(0,beamWidth)
      }
      if(protection==='pillars') for(const state of frontier) {
        for(const [i,ticket] of state.tickets.entries()) {
          if(evaluations>=limit || performance.now()>=deadline) break
          const weak=[...ticket.picks].filter(p=>!p.locked && !protectedIds[i].has(p.match.id))
            .sort((a,b)=>a.probability-b.probability)[0]
          if(!weak) continue
          const others=state.tickets.filter((_,j)=>j!==i)
          let accepted=0
          for(const option of available.filter(p=>p.probability>weak.probability && !ticket.picks.some(q=>q.match.id===p.match.id) &&
            rows.get(p.match.id)!.reliability>=rows.get(weak.match.id)!.reliability).sort((a,b)=>b.probability-a.probability)) {
            const picks=ticket.picks.map(p=>p===weak?option:p)
            if(validateTicket(picks,{...target,stake:ticket.stake},others)) continue
            const trial=state.tickets.map((t,j)=>j===i?{...t,picks}:t)
            const score=evaluate(trial,rows,settings)
            evaluations++
            if(score.quality>state.score.quality+1e-12) {
              state.changes.push({ticket:ticket.id,matchId:option.match.id,label:option.match.home+' – '+option.match.away,
                market:option.market,odds:option.odds,probability:option.probability,uncertainty:rows.get(option.match.id)!.analysis.uncertainty,
                damage:state.score.quality-score.quality,perfectLoss:ticketStats(ticket).chance-ticketStats(trial[i]).chance,
                portfolioLoss:state.score.perfect-score.perfect,scoreBefore:state.score.quality,scoreAfter:score.quality,
                errorConcentration:score.concentration,complementarity:score.coverage-state.score.coverage,
                replacement:{matchId:weak.match.id,market:weak.market}})
              state.tickets=trial;state.score=score
              break
            }
            if(++accepted>=3 || evaluations>=limit || performance.now()>=deadline) break
          }
        }
      }
      frontier.sort((a,b)=>(b.priority ?? b.score.quality)-(a.priority ?? a.score.quality) || b.score.quality-a.score.quality)
    }
    const finals=frontier.filter(state=>state.tickets.every((t,i)=>!validateTicket(t.picks,{...settings,stake:t.stake},state.tickets.filter((_,j)=>j!==i))))
    if(!finals.length) throw new Error('Aucun portefeuille V12 ne satisfait les contraintes finales.')
    const simulations=simulate(finals.map(s=>s.tickets),{iterations:Math.min(2048,settings.simulations),seed:settings.seed^87841})
    const scores=finals.map((s,i)=>finalScore(s.tickets,rows,settings,simulations[i]))
    const winner=options?.order==='individual' || options?.order==='coverage' ? 0 : scores.reduce((a,n,i)=>n>scores[a]?i:a,0)
    const selected=finals[winner]
    let path=root
    for(let size=seed+1,offset=0;size<=length;size++) {
      let additions=0
      const changes:BuilderChange[]=[]
      while(offset<selected.changes.length) {
        const change=selected.changes[offset]
        if(additions===count && !change.replacement) break
        offset++
        additions+=Number(!change.replacement)
        changes.push(change)
        const p=rows.get(change.matchId)!.options.find(p=>p.market===change.market)!
        path=path.map(t=>t.id!==change.ticket?t:{...t,picks:change.replacement?
          t.picks.map(q=>q.match.id===change.replacement!.matchId?p:q):[...t.picks,p]})
      }
      steps.push(record(evaluate(path,rows,settings),size,changes))
    }
    const sim=withSimulation?simulate([selected.tickets],{iterations:settings.simulations,seed:settings.seed^15973})[0]:undefined
    return {...initial,tickets:selected.tickets,algorithm:'V12 · '+builderModes[mode],score:scores[winner],
      elapsed:performance.now()-started,evaluated:initial.evaluated+evaluations,
      builder:{mode,seed,protection,evaluations,steps,root:root.map(t=>({ticket:t.id,picks:t.picks.map(p=>({
        matchId:p.match.id,label:p.match.home+' – '+p.match.away,market:p.market,p:p.probability,
      }))}))},
      simulation:sim && {any:sim.any,none:sim.none,iterations:sim.iterations,anyInterval:sim.anyInterval,
        thresholds:sim.thresholds.map(ts=>ts.map(({hits,rate})=>({hits,rate})))}}
  }

  let failure:unknown
  for(let attempt=0;attempt<2;attempt++) {
    try {
      const seedConfig={...partial(settings,seed,length),seed:(settings.seed+attempt)>>>0}
      const global=mode===5?v11Candidates(pool,seedConfig,2,history,previous):undefined
      const initial=global?{...global.initial,tickets:global.plans.find(plan=>plan.policy==='Parfait')!.tickets}:
        optimize(pool,seedConfig,previous,history,false)
      return advance(initial)
    } catch(error) {
      failure=error
      if(evaluations>=limit || performance.now()>=deadline) break
    }
  }
  throw failure
}
