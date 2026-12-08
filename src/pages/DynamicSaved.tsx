import { useMemo } from 'react'
import type { HistoricalMatch } from '../backtesting'
import { settleDynamic } from '../dynamicPortfolio'
import type { DynamicSnapshot } from '../dynamicSnapshot'
import { historicalResults } from '../historical'
import { fmt, pct, stamp } from '../io'
import { Panel } from '../ui'

export function DynamicSaved({snapshot,recorded}:{snapshot:DynamicSnapshot;recorded:Record<string,HistoricalMatch>}) {
  const {decision,budget,archived,day,recordedAt,pool}=snapshot
  const {configuration:c,forecast:f,tickets}=decision
  const settlement=useMemo(()=>{
    const outcomes=new Map(tickets.flatMap(t=>t.picks.flatMap(p=>{
      const r=historicalResults.get(p.match.id) ?? recorded[p.match.id]
      return r && (!r.status || r.status==='final')?[[p.match.id,r.result] as const]:[]
    })))
    return settleDynamic(tickets,outcomes)
  },[tickets,recorded])
  const final=settlement.every(s=>s.settled)
  const gross=settlement.reduce((s,r)=>s+r.gross,0)
  return <Panel collapsible title="V15 · Recommandation enregistrée">
    <p>{day} · {archived?'Rejeu historique':'Prévision enregistrée'} · {stamp(recordedAt)} · {pool.length} matchs dans le relevé original</p>
    <p>{c.modelId} · {c.matchCount} matchs × {c.ticketCount} tickets · {fmt(c.stakePerTicket)} par ticket · Budget {fmt(budget)} · Engagé {fmt(c.totalStake)} · Restant {fmt(decision.remaining)}</p>
    <p>Prévision au moment du calcul · Parfait {pct(f.perfect)} · 90 %+ {pct(f.high)} · 80 %+ {pct(f.near)} · Confiance {c.confidenceLevel.toLowerCase()}</p>
    {final?<p>{settlement.filter(s=>s.hits===c.matchCount).length} tickets parfaits · Brut selon le règlement {fmt(gross)} · Net {fmt(gross-c.totalStake)}</p>:
      <p>Résultats disponibles pour {settlement.filter(s=>s.settled).length} ticket(s) complet(s).</p>}
    <details><summary>Résultats des tickets d’origine</summary><div className="scroll"><table>
      <thead><tr><th>Ticket</th><th>Statut</th><th>Hits</th><th>1X2 exacts</th><th>Doubles chances couvertes</th><th>Écarts</th></tr></thead>
      <tbody>{settlement.map((r,i)=><tr key={i}><td>{i+1}</td><td><strong>{r.errors.length?'Ticket perdu':r.settled?'Ticket gagné':'En attente'}</strong></td><td>{r.settled?r.hits+'/'+c.matchCount:'En cours'}</td><td>{r.exact}</td><td>{r.dc}</td>
        <td>{r.errors.map(e=>e.match+' '+e.pick+' → '+e.actual).join(' · ') || '—'}</td></tr>)}</tbody>
    </table></div></details>
  </Panel>
}
