import type { HistoricalMatch } from './backtesting'
import { analyze } from './calculations'
import { makePick, permitted, validateTicket } from './generator'
import { portfolioExactHitProbability } from './exactHits'
import { scoreScenarios } from './scoring'
import { covers } from './simulation'
import { defaults, doubles, singles, type Config, type Pick, type Ticket } from './types'

export const autopsyCauses={
  A:'Issue de faible probabilité',B:'Issue du Top 2 non couverte',C:'Double chance disponible non utilisée',
  D:'Issue couverte par un autre ticket',E:'Marché couvrant moins bien classé',
  F:'Substitution bloquée par les contraintes',G:'Couverture commune insuffisante',
}

export function portfolioStructure(tickets:Ticket[],config:Config) {
  const pairs=tickets.flatMap((ticket,i)=>{
    const own=new Map(ticket.picks.map(p=>[p.match.id,p.market]))
    return tickets.slice(i+1).map(t=>t.picks.filter(p=>own.get(p.match.id)===p.market).length/Math.max(t.picks.length,ticket.picks.length))
  })
  const similarity=pairs.length ? pairs.reduce((sum,n)=>sum+n,0)/pairs.length : 0
  const exact=portfolioExactHitProbability(tickets,config)
  const single=tickets.reduce((sum,t)=>sum+t.picks.reduce((p,q)=>p*q.probability,1),0)/Math.max(tickets.length,1)
  return {similarity,maxSimilarity:Math.max(0,...pairs),diversity:pairs.length?1-similarity:0,
    effective:single>0 && single<1 ? Math.min(tickets.length,Math.log1p(-exact)/Math.log1p(-single)) : tickets.length}
}

function correction(ticket:Ticket,others:Ticket[],options:{index:number;picks:Pick[]}[],config:Config,exact:number) {
  const expectedLog=ticket.picks.reduce((s,p)=>s+Math.log(p.odds),0)
  const stack:{picks:Pick[];changes:{id:string;from:Pick['market'];to:Pick['market'];probability:number}[]}[]=[
    {picks:ticket.picks,changes:[]},
  ]
  for(const {index,picks} of options) {
    for(const prior of [...stack]) for(const p of picks) stack.push({
      picks:prior.picks.map((q,i)=>i===index?p:q),
      changes:[...prior.changes,{id:p.match.id,from:ticket.picks[index].market,to:p.market,probability:p.probability}],
    })
  }
  let oneSwap=false
  let best:{changes:typeof stack[number]['changes'];probability:number;cost:number;impact:number}|undefined
  for(const {picks,changes} of stack) {
    if(!changes.length) continue
    if(validateTicket(picks,{...config,stake:ticket.stake},others)) continue
    if(changes.length===1) oneSwap=true
    if(best && changes.length<best.changes.length) continue
    const probability=picks.reduce((p,q)=>p*q.probability,1)
    const cost=expectedLog-picks.reduce((s,p)=>s+Math.log(p.odds),0)
    const impact=portfolioExactHitProbability([...others,{...ticket,picks}],config)-exact
    if(!best || changes.length>best.changes.length || impact>best.impact+1e-12 ||
      (Math.abs(impact-best.impact)<=1e-12 && cost<best.cost)) best={changes,probability,cost,impact}
  }
  return {best,oneSwap}
}

export function autopsy20(tickets:Ticket[],records:Record<string,HistoricalMatch>,settings:Config) {
  const config={...defaults,...settings}
  const settled=tickets.filter(t=>t.picks.length===20 && t.picks.every(p=>records[p.match.id]))
  const source=[...new Map(settled.flatMap(t=>t.picks.map(p=>[p.match.id,p.match] as const))).values()]
  const exact=tickets.some(t=>!t.picks.length)?0:portfolioExactHitProbability(tickets,config)
  const matches=source.map(match=>{
    const a=analyze(match,config)
    const result=records[match.id].result
    const selections=tickets.map(t=>t.picks.find(p=>p.match.id===match.id)?.market)
    const covering=selections.filter(m=>m!==undefined && covers(m,result)).length
    const present=selections.filter(m=>m!==undefined).length
    const candidates=scoreScenarios(match,config,a).map(s=>{
      const p=makePick(match,s.market,a)
      return {...s,covers:covers(s.market,result),admissible:!!p && permitted(p,config)}
    })
    const exactRank=[...singles].sort((x,y)=>a.probability[y]-a.probability[x]).indexOf(result)+1
    const coveringRank=candidates.findIndex(c=>c.covers)+1
    const admittedRank=candidates.findIndex(c=>c.covers && c.admissible)+1
    const uncertainty=a.uncertainty>=.97?'Élevée':a.uncertainty>=.85?'Moyenne':'Faible'
    return {match,result,selections,covering,present,missing:present-covering,probability:a.probability[result],
      probabilities:a.probability,exactRank,coveringRank,admittedRank,uncertainty,entropy:a.uncertainty,candidates}
  })
  const byId=new Map(matches.map(m=>[m.match.id,m]))
  const rows=settled.map(t=>{
    const wrong=t.picks.flatMap((p,index)=>covers(p.market,byId.get(p.match.id)!.result)?[]:[{p,index,row:byId.get(p.match.id)!}])
    const hits=20-wrong.length
    const id=tickets.indexOf(t)+1
    if(hits<18 || !wrong.length) return {id,hits,errors:[],best:undefined,oneSwap:false}
    const others=tickets.filter(other=>other!==t)
    const options=wrong.map(({p,index,row})=>({index,picks:p.locked ? [] : row.candidates.flatMap(c=>
      c.covers && c.admissible ? [makePick(p.match,c.market)!] : [])}))
    const {best,oneSwap}=correction(t,others,options,config,exact)
    const errors=wrong.map(({p,row},i)=>{
      const alternative=row.candidates.find(c=>c.covers && c.admissible)
      const double=row.candidates.find(c=>c.covers && c.admissible && doubles.some(m=>m===c.market))
      const canChange=best?.changes.some(c=>c.id===p.match.id) || options[i].picks.some(option=>
        !validateTicket(t.picks.map(q=>q===p?option:q),{...config,stake:t.stake},others))
      const tags:(keyof typeof autopsyCauses)[]=[]
      if(row.probability<config.pivotPlausibility/100) tags.push('A')
      if(row.exactRank<=2 && !row.covering) tags.push('B')
      if(double && !row.selections.includes(double.market)) tags.push('C')
      if(row.covering) tags.push('D')
      if(alternative && alternative.rank>(row.candidates.find(c=>c.market===p.market)?.rank ?? 0)) tags.push('E')
      if(!canChange) tags.push('F')
      if(!row.covering && canChange) tags.push('G')
      return {matchId:p.match.id,market:p.market,alternative:alternative?.market,double:double?.market,tags}
    })
    return {id,hits,errors,best,oneSwap}
  })
  const bestHits=Math.max(0,...rows.map(r=>r.hits))
  const misses=rows.filter(r=>r.hits===18 || r.hits===19).flatMap(r=>r.errors.map(e=>byId.get(e.matchId)!))
  const oracle=Array.from({length:6},(_,i)=>({
    k:i+1,total:misses.length,theoretical:misses.filter(e=>e.coveringRank<=i+1).length,
    available:misses.filter(e=>e.admittedRank>0 && e.admittedRank<=i+1).length,
  }))
  return {rows,matches,bestHits,oracle,settled:settled.length,structure:tickets.every(t=>t.picks.length)?portfolioStructure(tickets,config):undefined}
}
