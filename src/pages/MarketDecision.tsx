import { useMemo, useState } from 'react'
import { makePick,validateTicket } from '../generator'
import { objective } from '../portfolio'
import { marketCandidates,marketObjectives } from '../multiMarket'
import { fmt,pct } from '../io'
import { Badge } from '../ui'
import type { Config,Ticket } from '../types'

export function MarketDecision({ticket,tickets,config,initialMatchId}:{ticket:Ticket;tickets:Ticket[];config:Config;initialMatchId?:string}) {
  const [matchId,setMatchId]=useState(initialMatchId ?? ticket.picks[0]?.match.id)
  const grade=useMemo(()=>objective(tickets.flatMap(t=>t.picks.map(p=>p.match)),config),[tickets,config])
  const current=ticket.picks.find(p=>p.match.id===matchId) ?? ticket.picks[0]
  if(!current) return null
  const score=grade(tickets)
  const candidates=marketCandidates(current.match,config).sort((a,b)=>b.score-a.score)
  const others=tickets.filter(t=>t.id!==ticket.id)
  return <div className="ticket-settings">
    <div className="field"><label htmlFor={'decision-'+ticket.id}>Rencontre à examiner</label>
      <select id={'decision-'+ticket.id} value={current.match.id} onChange={e=>setMatchId(e.target.value)}>
        {ticket.picks.map(p=><option key={p.match.id} value={p.match.id}>{p.match.home} – {p.match.away}</option>)}
      </select>
    </div>
    <p>Marché retenu <Badge market={current.market}/> · Objectif {marketObjectives[config.marketObjective]}</p>
    <div className="scroll"><table><thead><tr><th>Marché</th><th>Cote</th><th>Théorique</th><th>Implicite brute</th><th>Score</th><th>Risque</th><th>Protection</th><th>Effet du remplacement</th></tr></thead>
      <tbody>{candidates.map(c=>{
        const next=makePick(current.match,c.market)
        const same=c.market===current.market
        const picks=ticket.picks.map(p=>p===current&&next?next:p)
        const reason=same?'Retenu':!next?'Cote absente':current.locked?'Sélection verrouillée':validateTicket(picks,config,others)
        const delta=!reason ? grade(tickets.map(t=>t.id===ticket.id?{...ticket,picks}:t))-score : undefined
        return <tr key={c.market}><td><Badge market={c.market}/></td><td>{c.odds===undefined?'—':fmt(c.odds)}</td>
          <td>{pct(c.theoreticalProbability)}</td><td>{c.marketProbability===undefined?'—':pct(c.marketProbability)}</td>
          <td>{fmt(c.score,3)}</td><td>{pct(c.risk)}</td><td>{c.protection===undefined?'—':c.protectedMarket+' · +'+pct(c.probabilityGain!)+' · coût log '+fmt(c.priceCost!,3)}</td>
          <td>{reason || 'Écart de score '+fmt(delta!,4)}</td></tr>
      })}</tbody></table></div>
      <p className="muted">Écart local recalculé à partir des tickets affichés et de leurs cotes enregistrées. Un écart positif signale un remplacement admissible à examiner.</p>
  </div>
}
