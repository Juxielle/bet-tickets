import { gapCoverage, gapMarkets, gapMetrics } from './perfectGap'
import { validateTicket } from './generator'
import { covers } from './simulation'
import { type Config, type Match, type Pick, type Single, type Ticket } from './types'

export const gapCauses={
  A:'Prédiction difficile',B:'Top 2 absent',C:'Double chance disponible mais absente',D:'Répartition entre tickets',
  E:'Match risqué remplaçable',F:'Variantes concentrées sur les issues secondaires',G:'Marché répété',
  H:'Issue très improbable sans double chance admissible',
}

export function correctionDistance(ticket:Ticket,others:Ticket[],outcomes:ReadonlyMap<string,Single>,config:Config,portfolioOnly=false) {
  const failed=ticket.picks.map(p=>!covers(p.market,outcomes.get(p.match.id)!))
  if(!failed.some(Boolean)) return 0
  if(failed.filter(Boolean).length>3 || ticket.picks.some((p,i)=>failed[i] && p.locked)) return undefined
  const options=ticket.picks.map(p=>{
    if(p.locked) return []
    const offered=gapMarkets(p.match,{...config,method:ticket.method}).available
    const observed=new Set(others.flatMap(t=>t.picks.filter(q=>q.match.id===p.match.id).map(q=>q.market)))
    return offered.filter(q=>q.market!==p.market && covers(q.market,outcomes.get(p.match.id)!) &&
      (!portfolioOnly || observed.has(q.market)))
  })
  if(options.some((markets,i)=>failed[i] && !markets.length)) return undefined
  const picks=[...ticket.picks]
  const remaining=failed.map((_,i)=>failed.slice(i).filter(Boolean).length)
  const validate={...config,method:ticket.method,stake:ticket.stake}
  function search(i:number,left:number):boolean {
    if(i===picks.length) return left===0 && !validateTicket(picks,validate,others)
    if(remaining[i]>left) return false
    if(!failed[i] && search(i+1,left)) return true
    if(left<1) return false
    for(const pick of options[i]) {
      picks[i]=pick
      if(search(i+1,left-1)) return true
    }
    picks[i]=ticket.picks[i]
    return false
  }
  for(let distance=remaining[0];distance<=3;distance++) if(search(0,distance)) return distance
}

// POST_MATCH_ANALYSIS is the only analysis entry point consuming settled outcomes.
export function analyzePerfectGap(tickets:Ticket[],outcomes:ReadonlyMap<string,Single>,config:Config,
  pool:Match[]=[],threshold=.15) {
  const structure=gapMetrics(tickets,config)
  const {rows,...metrics}=structure
  const coverageById=new Map(rows.map(r=>[r.match.id,r]))
  const settled=tickets.map((ticket,index)=>ticket.picks.every(p=>outcomes.has(p.match.id))?
    {ticket,index,hits:ticket.picks.filter(p=>covers(p.market,outcomes.get(p.match.id)!)).length}:undefined)
  if(!settled.length || !settled.every(row=>row!==undefined)) return {metrics,rows,settled:false as const}
  const ordered=settled.sort((a,b)=>b.hits-a.hits || a.index-b.index)
  const best=ordered[0]
  const perfect=best.hits===config.fixed
  const selected=new Set(rows.map(r=>r.match.id))
  const alternatives=pool.filter(m=>!selected.has(m.id) && outcomes.has(m.id)).flatMap(m=>{
    const {analysis,available}=gapMarkets(m,config)
    return available.some(p=>p.market===analysis.favorite) && outcomes.get(m.id)===analysis.favorite?
      [{match:m,probability:analysis.probability[analysis.favorite]}]:[]
  }).sort((a,b)=>b.probability-a.probability)
  function detail({ticket,index,hits}:typeof best) {
    const others=tickets.filter((_,i)=>i!==index)
    const errors=ticket.picks.flatMap((pick,position)=>{
      const actual=outcomes.get(pick.match.id)!
      if(covers(pick.market,actual)) return []
      const row=coverageById.get(pick.match.id)!
      const {analysis,available}=gapMarkets(pick.match,{...config,method:ticket.method})
      const probability=row.probability[actual]
      const rank=row.ranked.indexOf(actual)+1
      const dc=available.filter(p=>p.market.length>1 && covers(p.market,actual)).sort((a,b)=>b.probability-a.probability)[0]
      const covered=row.hitCounts[rank-1]
      const alternativeCovered=row.hitCounts[1]
      const replacement=analysis.uncertainty>=.85 ? alternatives.find(p=>p.probability>=analysis.probability[analysis.favorite]+.12):undefined
      const causes:(keyof typeof gapCauses)[]=[]
      if(probability<threshold) causes.push('A')
      if(rank<=2 && !covered) causes.push('B')
      if(dc && !row.counts[dc.market] && !row.available.some(m=>m.length>1 && row.counts[m] && covers(m,actual))) causes.push('C')
      if(covered) causes.push('D')
      if(replacement) causes.push('E')
      if(!covered && rank<=2 && row.hitCounts[2]>0 && row.exposure>2) causes.push('F')
      if(!covered && rank<=2 && row.counts[pick.market]>=2) causes.push('G')
      if(probability<threshold/2 && !dc && !covered) causes.push('H')
      const primary:keyof typeof gapCauses=causes.includes('H')?'H':covered?'D':causes.find(c=>c==='B'||c==='C'||c==='A'||c==='E') ?? 'A'
      if(!causes.length) causes.push(primary)
      const correctionScore=.35*Math.min(1,probability/.35)+.20*Number(rank<=2)+.25*(dc?.probability ?? 0)
        +.20*Number(covered>0)
      return [{position:position+1,label:pick.match.home+' – '+pick.match.away,pick:pick.market,actual,probability,rank,
        dc:dc?.market,dcProbability:dc?.probability,dcTickets:dc?row.counts[dc.market]:0,covered,alternativeCovered,
        exposure:row.exposure,criticality:row.criticality,correctionScore,primary,causes,
        replacement:replacement && replacement.match.home+' – '+replacement.match.away}]
    })
    return {index,hits,errors,marketDistance:correctionDistance(ticket,others,outcomes,config),
      portfolioDistance:correctionDistance(ticket,others,outcomes,config,true)}
  }
  const near=ordered.filter(t=>t.hits===config.fixed-1).map(detail)
  const bestDetail=near.find(t=>t.index===best.index) ?? detail(best)
  return {metrics,rows,settled:true as const,perfect,best:bestDetail,near,hits:ordered.map(t=>t.hits),
    distance:Math.min(...ordered.map(t=>t===best?bestDetail.marketDistance ?? Infinity:
      near.find(n=>n.index===t.index)?.marketDistance ?? correctionDistance(t.ticket,tickets.filter((_,i)=>i!==t.index),outcomes,config) ?? Infinity))}
}

export type GapDiagnosis=ReturnType<typeof analyzePerfectGap>
export type GapCoverage=ReturnType<typeof gapCoverage>
