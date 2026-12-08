import { useMemo, useState } from 'react'
import { historicalResults } from '../historical'
import { failureIntroduction, lastMileModes, marginalMarkets, type LastMileTrace } from '../portfolioLastMile'
import { covers } from '../simulation'
import type { Run } from '../types'
import { fmt, pct } from '../io'
import { useLab } from '../store'
import { Panel } from '../ui'

const rate=(n:number)=>fmt(n*100,4)+' %'
const delta=(n:number)=>fmt(n*100,4)+' pts'
export function LastMileTracePanel({trace}:{trace:LastMileTrace}) {
  return <section>
    <p>{lastMileModes[trace.mode]} · Ordre {trace.order==='individual'?'probabilité individuelle':trace.order==='coverage'?'portefeuille':'coût marginal'} · {trace.evaluations} propositions valides, {trace.moves.length} retenues.</p>
    <div className="scroll"><table><thead><tr><th>Indicateur</th><th>Avant</th><th>Après</th></tr></thead><tbody>
      {([
        ['P(portefeuille parfait)',trace.before.perfect,trace.after.perfect],
        ['P(meilleur ticket individuel)',trace.before.individual,trace.after.individual],
        ['P(seuil proche)',trace.before.near,trace.after.near],
        ['P(seuil intermédiaire)',trace.before.good,trace.after.good],
        ['Couverture',trace.before.coverage,trace.after.coverage],
        ['Concentration',trace.before.concentration,trace.after.concentration],
      ] as const).map(([name,a,b])=><tr key={name}><th>{name}</th><td>{rate(a)}</td><td>{rate(b)}</td></tr>)}
      <tr><th>Hits attendus par ticket</th><td>{fmt(trace.before.expected,2)}</td><td>{fmt(trace.after.expected,2)}</td></tr>
    </tbody></table></div>
    <p>Seuil parfait {trace.exact?'calculé exactement sous indépendance des matchs':'estimé par simulation'}.</p>
    <details><summary>Matchs protégés et réalloués</summary>
      <p>Piliers et verrous {trace.protected.map(p=>p.label).join(' · ') || '—'}.</p>
      <p>Scénarios modifiés {trace.redistributed.map(p=>p.label).join(' · ') || '—'}.</p>
      <ul>{trace.moves.map((move,i)=><li key={i}>{move.kind} · {move.changes.map(c=>c.ticketId+' '+(c.fromId===c.toId?c.label+' '+c.fromMarket+' → '+c.toMarket:c.fromLabel+' '+c.fromMarket+' → '+c.label+' '+c.toMarket)).join(' / ')} ·
        Δ P(parfait) {delta(move.after.perfect-move.before.perfect)} · Δ couverture {delta(move.after.coverage-move.before.coverage)}</li>)}</ul>
    </details>
    <details><summary>Solutions conservées</summary>
      {trace.elites.map(elite=><details key={elite.label}><summary>{elite.label} · {rate(elite.metrics.perfect)} parfait · {pct(elite.metrics.coverage)} couvert</summary>
        <ul>{elite.tickets.map(t=><li key={t.id}>{t.id} · {t.selections.map(p=>p.label+' '+p.market).join(' · ')}</li>)}</ul>
      </details>)}
    </details>
  </section>
}

export function LastMileSaved({run}:{run:Run}) {
  const trace=run.optimization?.lastMile
  const builder=run.optimization?.builder
  const observed=useLab(s=>s.observed)
  const [ticketIndex,setTicket]=useState(0)
  const [id,setId]=useState('')
  const ticket=run.tickets[ticketIndex] ?? run.tickets[0]
  const match=ticket.picks.find(p=>p.match.id===id) ?? ticket.picks[0]
  const matches=useMemo(()=>[...new Map(run.tickets.flatMap(t=>t.picks.map(p=>[p.match.id,p.match] as const))).values()],[run])
  const marginal=useMemo(()=>marginalMarkets(run.tickets,Math.min(ticketIndex,run.tickets.length-1),match?.match.id ?? '',matches,run.config),
    [run,ticketIndex,match,matches])
  if(!trace) return null
  const resolved=run.tickets.flatMap(t=>{
    const scored=t.picks.map(p=>({p,outcome:historicalResults.get(p.match.id)?.result ?? observed[p.match.id]?.result}))
    if(!scored.every(r=>r.outcome)) return []
    const errors=scored.filter(r=>!covers(r.p.market,r.outcome!)).map(({p,outcome})=>{
      const origin=failureIntroduction(builder,trace,t.id,p.match.id,outcome!)

      return {id:p.match.id,label:p.match.home+' – '+p.match.away,market:p.market,outcome,stage:origin?.stage,reallocation:origin?.reallocation}
    })
    return [{id:t.id,hits:t.picks.length-errors.length,errors}]
  })
  return <Panel collapsible title="V12.1 · Répartition du portefeuille">
    <LastMileTracePanel trace={trace}/>
    <details><summary>Matrice match × ticket</summary>
      <div className="scroll"><table><thead><tr><th>Match</th>{run.tickets.map(t=><th key={t.id}>{t.id}</th>)}</tr></thead>
        <tbody>{matches.map(m=><tr key={m.id}><th>{m.home} – {m.away}</th>
          {run.tickets.map(t=><td key={t.id}>{t.picks.find(p=>p.match.id===m.id)?.market ?? '—'}</td>)}</tr>)}</tbody></table></div>
    </details>
    <details><summary>Valeur marginale des six marchés</summary>
      <label className="field">Ticket<select value={ticketIndex} onChange={e=>{setTicket(+e.target.value);setId('')}}>
        {run.tickets.map((t,i)=><option value={i} key={t.id}>{t.id}</option>)}</select></label>
      <label className="field">Match<select value={match?.match.id ?? ''} onChange={e=>setId(e.target.value)}>
        {ticket.picks.map(p=><option key={p.match.id} value={p.match.id}>{p.match.home} – {p.match.away}</option>)}</select></label>
      <div className="scroll"><table><thead><tr><th>Marché</th><th>P / confiance / risque</th><th>Cote</th><th>Couverture avant / après</th><th>Δ couverture</th><th>Δ P(parfait){marginal[0] && !marginal[0].exact?' simulée':''}</th></tr></thead>
        <tbody>{marginal.map(row=><tr key={row.market}><th>{row.market}</th><td>{pct(row.p)} / {pct(row.confidence)} / {pct(row.risk)}</td>
          <td>{row.odds ?? '—'}</td><td>{pct(row.before)} / {row.after===undefined?'—':pct(row.after)}</td>
          <td>{row.gain===undefined?'—':delta(row.gain)}</td><td>{row.rejection || (row.deltaPerfect===undefined?'—':delta(row.deltaPerfect))}</td></tr>)}</tbody></table></div>
    </details>
    <details><summary>Point d’introduction des erreurs</summary>
      {!resolved.length && <p>Aucun ticket entièrement réglé.</p>}
      {resolved.map(t=><section key={t.id}><h3>{t.id} · {t.hits}/{t.hits+t.errors.length}</h3>
        {!t.errors.length?<p>Ticket parfait.</p>:<ul>{t.errors.map(e=><li key={e.id}>{e.label} · {e.market} → {e.outcome} · {e.reallocation?'réallocation '+e.reallocation:e.stage?'étape '+e.stage:'origine inconnue'}</li>)}</ul>}
      </section>)}
    </details>
  </Panel>
}
