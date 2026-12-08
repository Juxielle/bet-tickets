import { classifyV11, lengthThresholds } from './sizeAdaptive'
import { ticketStats } from './calculations'
import { portfolioExactHitProbability } from './exactHits'
import { makePick, validateTicket } from './generator'
import { buildLongTickets, type BuilderOrder, type BuilderTrace } from './longTicketBuilder'
import { marketPortfolio } from './multiMarket'
import { covers, independentModel, simulate } from './simulation'
import { markets, singles, type Config, type Market, type Match, type Pick, type Single, type Ticket } from './types'
import type { ComparableEvidence } from './adaptive'
import type { OptimizationResult } from './optimizer'

export const lastMileModes=['Désactivé','Last Mile · protéger et réallouer','Couverture · ordre portefeuille','V12.1 complet','Ordre · probabilité individuelle'] as const
export type LastMileMode=1|2|3|4
type MatchRows=ReturnType<typeof classifyV11>
const average=(xs:number[])=>xs.length?xs.reduce((s,n)=>s+n,0)/xs.length:0
const tail=(xs:number[],k:number)=>xs.slice(k).reduce((s,n)=>s+n,0)
const bestIndividual=(ts:Ticket[])=>Math.max(...ts.map(t=>ticketStats(t).chance))
const exactSignature=(ts:Ticket[])=>JSON.stringify(ts.map(t=>t.picks.map(p=>[p.match.id,p.market]).sort()))

export function scenarioCoverage(tickets:Ticket[],match:Match,probability:Record<Market,number>) {
  const selections=tickets.flatMap(t=>t.picks.filter(p=>p.match.id===match.id).map(p=>p.market))
  return singles.reduce((s,key)=>s+(selections.some(m=>covers(m,key))?probability[key]:0),0)
}

type Measures={perfect:number;individual:number;near:number;good:number;expected:number;coverage:number;concentration:number;diversity:number}
type Change={ticketId:string;fromId:string;fromLabel:string;fromMarket:Market;toId:string;toMarket:Market;label:string}
type Move={tickets:Ticket[];changes:Change[];kind:'Marché'|'Échange'|'Remplacement'}
export interface LastMileTrace {
  mode:LastMileMode; order:BuilderOrder; protection:boolean; exact:boolean;
  protected:{matchId:string;label:string}[]; redistributed:{matchId:string;label:string}[];
  before:Measures; after:Measures; evaluations:number;
  moves:{kind:Move['kind'];changes:Change[];before:Measures;after:Measures}[];
  elites:{label:string;metrics:Measures;tickets:{id:string;selections:{matchId:string;label:string;market:Market}[]}[]}[]
}

function measures(tickets:Ticket[],rows:Map<string,MatchRows[number]>,config:Config,result:ReturnType<typeof simulate>[number]):Measures {
  const size=tickets[0].picks.length
  const perfect=tickets.length<=8?portfolioExactHitProbability(tickets,config):result.any
  const at=(hits:number)=>hits===size?perfect:Math.max(perfect,tail(result.maximumDistribution,hits))
  const [,near,good]=lengthThresholds(size)
  const m=marketPortfolio(tickets,rows)
  return {perfect,individual:bestIndividual(tickets),near:at(size===20?19:near),good:at(size===20?18:good),
    expected:m.expected,coverage:m.marketCoverage,concentration:m.failureConcentration,diversity:m.marketDiversification}
}
const objectives=(m:Measures)=>[m.perfect,m.near,m.good,m.expected,m.coverage,-m.concentration,m.diversity]
function better(a:number[],b:number[]) {
  const i=a.findIndex((v,i)=>Math.abs(v-b[i])>1e-12)
  return i>=0 && a[i]>b[i]
}

function replace(tickets:Ticket[],changes:{i:number;j:number;option:Pick}[],kind:Move['kind']):Move {
  const edits=new Map(changes.map(edit=>[edit.i,edit]))
  return {kind,tickets:tickets.map((t,i)=>{
    const edit=edits.get(i)
    return edit?{...t,picks:t.picks.map((p,j)=>j===edit.j?edit.option:p)}:t
  }),changes:changes.map(({i,j,option})=>{
    const pick=tickets[i].picks[j]
    return {ticketId:tickets[i].id,fromId:pick.match.id,fromLabel:pick.match.home+' – '+pick.match.away,fromMarket:pick.market,toId:option.match.id,toMarket:option.market,
      label:option.match.home+' – '+option.match.away}
  })}
}

export function optimizeLastMile(initial:Ticket[],matches:Match[],config:Config,mode:LastMileMode,
  order:BuilderOrder,history?:Map<string,ComparableEvidence>) {
  const rows=new Map(classifyV11(matches,config,history).map(r=>[r.match.id,r]))
  const limit=Math.min(config.evaluationBudget || 192,192)
  const seed=config.seed^152749
  const protect=mode===1 || mode===3
  const exact=initial.length<=8
  const simulations=2048
  const pool=[...new Map([...matches,...initial.flatMap(t=>t.picks.map(p=>p.match))].map(m=>[m.id,m])).values()].sort((a,b)=>a.id.localeCompare(b.id))
  const positions=new Map(pool.map((m,i)=>[m.id,i]))
  const evaluate=(portfolios:Ticket[][])=>simulate(portfolios,{iterations:simulations,seed},undefined,(used,random)=>{
    const draw=independentModel(pool,random)
    const subset=used.map(m=>positions.get(m.id)!)
    return ()=>{const scenario=draw();return subset.map(i=>scenario[i])}
  })
    .map((sim,i)=>measures(portfolios[i],rows,config,sim))
  const before=evaluate([initial])[0]
  const locked=(p:Pick)=>p.locked || rows.get(p.match.id)?.pillar
  let tickets=initial,current=before,evaluations=0
  const moves:LastMileTrace['moves']=[]
  const archive=[{tickets,metrics:before}]
  const protectedMatches=initial.flatMap(t=>t.picks.filter(locked))
  for(let pass=0;protect && pass<3 && evaluations<limit;pass++) {
    const slots=tickets.flatMap((t,i)=>t.picks.flatMap((p,j)=>locked(p)?[]:[{i,j,p}]))
      .sort((a,b)=>a.p.probability-b.p.probability || b.j-a.j)
    const passLimit=Math.min(limit,evaluations+64)
    const proposals:{move:Move;estimate:number;individual:number;expected:number;coverage:number;concentration:number}[]=[]
    const known=new Set<string>([exactSignature(tickets)])
    const accepts=(move:Move)=>{
      if(evaluations>=passLimit) return
      const signature=exactSignature(move.tickets)
      if(known.has(signature)) return
      known.add(signature)
      if(move.tickets.some((t,i)=>t!==tickets[i] && validateTicket(t.picks,{...config,stake:t.stake},move.tickets.filter((_,j)=>i!==j)))) return
      evaluations++
      // The strongest complete ticket must retain its modeled probability.
      const individual=bestIndividual(move.tickets)
      if(individual<before.individual-1e-12) return
      const estimate=exact?portfolioExactHitProbability(move.tickets,config):bestIndividual(move.tickets)
      const metrics=marketPortfolio(move.tickets,rows)
      proposals.push({move,estimate,individual,expected:metrics.expected,coverage:metrics.marketCoverage,concentration:metrics.failureConcentration})
    }
    for(let i=0;i<slots.length && evaluations<passLimit;i++) {
      const s=slots[i]
      const r=rows.get(s.p.match.id)
      if(!r) continue
      for(const option of r.options) if(option.market!==s.p.market) accepts(replace(tickets,[{...s,option}],'Marché'))
      for(const q of slots.slice(i+1)) {
        if(q.i===s.i || (q.p.match.id===s.p.match.id && q.p.market===s.p.market)) continue
        // Cross-ticket exchanges keep the same number of matches. Final validation handles duplicates and exposure.
        if(q.p.match.id===s.p.match.id || (i<8 && q.j>=tickets[q.i].picks.length-2)) {
          accepts(replace(tickets,[{...s,option:q.p},{...q,option:s.p}],'Échange'))
        }
        if(evaluations>=passLimit) break
      }
      if(mode===3 && i<12) {
        const used=new Set(tickets[s.i].picks.map(p=>p.match.id))
        const options=[...rows.values()].filter(row=>!used.has(row.match.id) && row.reliability>=r.reliability)
          .slice(0,3).flatMap(row=>[...row.options].sort((a,b)=>b.probability-a.probability).slice(0,2))
        for(const option of options) accepts(replace(tickets,[{...s,option}],'Remplacement'))
      }
    }
    const shortlist=[...new Set([
      ...proposals.sort((a,b)=>b.estimate-a.estimate).slice(0,16),
      ...proposals.slice().sort((a,b)=>b.individual-a.individual).slice(0,1),
      ...proposals.slice().sort((a,b)=>b.expected-a.expected).slice(0,1),
      ...proposals.slice().sort((a,b)=>b.coverage-a.coverage || a.concentration-b.concentration).slice(0,1),
    ])]
    if(!shortlist.length) break
    const metrics=evaluate(shortlist.map(s=>s.move.tickets))
    archive.push(...shortlist.map((x,i)=>({tickets:x.move.tickets,metrics:metrics[i]})))
    let best=-1
    for(const [i,m] of metrics.entries()) {
      const baseline=best<0?current:metrics[best]
      if(better(objectives(m),objectives(baseline))) best=i
    }
    if(best<0) break
    const chosen=shortlist[best].move
    moves.push({kind:chosen.kind,changes:chosen.changes,before:current,after:metrics[best]})
    tickets=chosen.tickets;current=metrics[best]
  }
  const preserve=(label:string,entry:typeof archive[number])=>({
    label,metrics:entry.metrics,tickets:entry.tickets.map(t=>({id:t.id,selections:t.picks.map(p=>({
      matchId:p.match.id,label:p.match.home+' – '+p.match.away,market:p.market,
    }))})),
  })
  const elite=(label:string,key:(m:Measures)=>number[])=>{
    const top=archive.reduce((best,candidate)=>better(key(candidate.metrics),key(best.metrics))?candidate:best)
    return preserve(label,top)
  }
  const redistributed=new Set(moves.flatMap(m=>m.changes.map(c=>c.toId)))
  const protectedList=new Map(protectedMatches.map(p=>[p.match.id,{matchId:p.match.id,label:p.match.home+' – '+p.match.away}]))
  const trace:LastMileTrace={mode,order,protection:protect,exact,before,after:current,evaluations,moves,
    protected:[...protectedList.values()],redistributed:[...redistributed].map(id=>({matchId:id,label:rows.get(id)!.match.home+' – '+rows.get(id)!.match.away})),
    elites:[preserve('Portefeuille initial',archive[0]),elite('Meilleur ticket individuel',m=>[m.individual,m.perfect]),
      elite('Portefeuille équilibré',m=>[m.expected,m.near,m.coverage]),
      elite('Portefeuille diversifié',m=>[m.coverage,-m.concentration,m.diversity]),
      elite('Portefeuille P(parfait)',objectives)]}
  return {tickets,trace}
}

export function buildLastMile(matches:Match[],config:Config,mode:LastMileMode,history?:Map<string,ComparableEvidence>,previous?:Ticket[],
  reportSimulation=true):OptimizationResult {
  const start=performance.now()
  const order:BuilderOrder=mode===4?'individual':mode===1?'marginal':'coverage'
  const initial=buildLongTickets(matches,config,1,history,previous,'strict',false,{order,protectLeader:mode===1 || mode===3})
  const result=optimizeLastMile(initial.tickets,matches,config,mode,order,history)
  const [sim]=reportSimulation?simulate([result.tickets],{iterations:config.simulations,seed:config.seed^12773}):[]
  return {...initial,tickets:result.tickets,algorithm:'V12.1 · '+lastMileModes[mode],lastMile:result.trace,
    elapsed:performance.now()-start,evaluated:initial.evaluated+result.trace.evaluations,score:result.trace.after.perfect,
    simulation:sim && {any:sim.any,none:sim.none,iterations:sim.iterations,anyInterval:sim.anyInterval,
      thresholds:sim.thresholds.map(ts=>ts.map(({hits,rate})=>({hits,rate})))}}
}

export function marginalMarkets(tickets:Ticket[],ticketIndex:number,id:string,matches:Match[],config:Config) {
  const match=matches.find(m=>m.id===id)
  const row=match && classifyV11([match],config)[0]
  const ticket=tickets[ticketIndex]
  const index=ticket?.picks.findIndex(p=>p.match.id===id)
  if(!row || !ticket || index===undefined || index<0) return []
  const before=scenarioCoverage(tickets,row.match,row.analysis.probability)
  const exact=tickets.length<=8
  const baseline=exact?portfolioExactHitProbability(tickets,config):undefined
  const candidates=markets.map(market=>{
    const candidate=row.scenarios.find(c=>c.market===market)!
    const option=makePick(row.match,market,row.analysis)
    const picks=option?ticket.picks.map((p,i)=>i===index?option:p):ticket.picks
    const trial=tickets.map((t,i)=>i===ticketIndex?{...t,picks}:t)
    const rejection=!option?'Cote absente':ticket.picks[index].locked && market!==ticket.picks[index].market?
      'Sélection verrouillée':validateTicket(picks,{...config,stake:ticket.stake},tickets.filter((_,i)=>i!==ticketIndex))
    const after=option?scenarioCoverage(trial,row.match,row.analysis.probability):undefined
    return {market,p:candidate.probability,risk:candidate.risk,confidence:candidate.confidence,odds:option?.odds,
      before,after,gain:after===undefined?undefined:after-before,
      deltaPerfect:baseline===undefined || rejection?undefined:portfolioExactHitProbability(trial,config)-baseline,
      rejection,trial}
  })
  if(exact) return candidates.map(({trial,...candidate})=>({...candidate,exact}))
  const values=simulate([tickets,...candidates.map(c=>c.trial)],{iterations:4096,seed:config.seed^4112})
  return candidates.map(({trial,...candidate},i)=>({...candidate,exact,
    deltaPerfect:candidate.rejection?undefined:values[i+1].any-values[0].any}))
}

export function failureIntroduction(builder:BuilderTrace|undefined,trace:LastMileTrace|undefined,
  ticketId:string,matchId:string,result:Single) {
  // Track continuous failure. A later equivalent miss does not erase its original cause.
  let failure:{stage?:number;reallocation?:number}|undefined
  const root=builder?.root.find(t=>t.ticket===ticketId)?.picks.find(p=>p.matchId===matchId)
  if(root && !covers(root.market,result)) failure={stage:builder!.seed}
  for(const step of builder?.steps ?? []) for(const change of step.additions) {
    if(change.ticket!==ticketId) continue
    if(change.replacement?.matchId===matchId && change.matchId!==matchId) failure=undefined
    if(change.matchId===matchId) failure=covers(change.market,result)?undefined:failure ?? {stage:step.size}
  }
  for(const [i,move] of (trace?.moves ?? []).entries()) for(const change of move.changes) {
    if(change.ticketId!==ticketId) continue
    if(change.fromId===matchId && change.toId!==matchId) failure=undefined
    if(change.toId===matchId) failure=covers(change.toMarket,result)?undefined:failure ?? {reallocation:i+1}
  }
  return failure
}