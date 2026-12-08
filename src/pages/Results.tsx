import { DynamicSaved } from './DynamicSaved'
import { SavedPerfectGap } from './PerfectGapPanel'
import { SelectionTracePanel } from './SelectionPanel'
import { LastMileSaved } from './LastMilePanel'
import { BuilderTracePanel } from './BuilderBenchmarkPanel'
import { V11SavedPortfolio } from './V11BenchmarkPanel'
import { historicalFormRecords } from '../temporalForm'
import { FormDetails } from './TeamFormPanel'
import { MarketDebug } from './MarketDebug'
import { MarketDecision } from './MarketDecision'
import { marketPortfolio } from '../multiMarket'
import { pivotPortfolio, usesPivots } from '../pivots'
import { calibrationRecords } from '../predictionAudit'
import { covered, hitStats, portfolioRisk, scenarioMatrix } from '../adaptive'
import { useEffect, useRef, useState } from 'react'
import { Copy, Download, Lock, LockOpen, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { distance, overlap, ticketStats } from '../calculations'
import { archiveWithQuotedDoubles, historicalMatches, historicalResults } from '../historical'
import { makePick, permitted, validateTicket } from '../generator'
import { exportTickets, fmt, message, pct, stamp, ticketText } from '../io'
import { useLab } from '../store'
import { exposure, portfolioMetrics, similarity } from '../portfolio'
import { SimulationPanel } from './Lab'
import type { SimulationResult } from '../simulation'
import { methods } from '../strategies'
import { markets, type Market, type Run, type Ticket } from '../types'
import { Badge, Empty, Panel } from '../ui'
export function Comparison({tickets}:{tickets:Ticket[]}) {
  const matches=[...new Map(tickets.flatMap(t=>t.picks.map(p=>[p.match.id,p.match] as const))).values()]
  const metrics=tickets.map(ticketStats)
  const distinct = new Set(tickets.map(t=>JSON.stringify(t.picks.map(p=>[p.match.id,p.market]).sort()))).size
  return <>
    <Panel collapsible title="Matrice des sélections" action={<span className="pill">{distinct} scénarios de tickets distincts</span>}><div className="scroll"><table><thead>
      <tr><th>Rencontre</th>{tickets.map((t,i)=><th key={t.id}>T{i+1}</th>)}<th>Exposition</th><th>Marchés distincts</th></tr>
      </thead><tbody>{matches.map(m=>{
        const picks=tickets.map(t=>t.picks.find(p=>p.match.id===m.id))
        return <tr key={m.id}><th scope="row">{m.home} – {m.away}</th>{picks.map((p,i)=><td key={tickets[i].id}>{p ? <Badge market={p.market}/> : '—'}</td>)}<td>{picks.filter(Boolean).length} / {tickets.length}</td><td>{new Set(picks.flatMap(p=>p?[p.market]:[])).size}</td></tr>
      })}</tbody></table></div></Panel>
    <Panel collapsible title="Chevauchement des tickets"><p className="muted">Chaque cellule indique le nombre de matchs communs et sa part du ticket le plus court.</p><div className="scroll"><table><thead><tr><th>Ticket</th>{tickets.map((t,i)=><th key={t.id}>T{i+1}</th>)}</tr></thead><tbody>
      {tickets.map((t,i)=><tr key={t.id}><th scope="row">T{i+1}</th>{tickets.map(q=>{const o=overlap(t.picks,q.picks);return <td key={q.id}>{o.count} · {pct(o.ratio)}</td>})}</tr>)}
    </tbody></table></div></Panel>
    <Panel collapsible title="Matrice de similarité"><p className="muted">Chaque cellule indique le Jaccard des sélections, les sélections identiques et la distance de Hamming sur les matchs communs.</p><div className="scroll"><table><thead><tr><th>Ticket</th>{tickets.map((t,i)=><th key={t.id}>T{i+1}</th>)}</tr></thead><tbody>
    {tickets.map((t,i)=><tr key={t.id}><th scope="row">T{i+1}</th>{tickets.map(q=>{const s=similarity(t.picks,q.picks);return <td key={q.id}>{pct(s.selectionJaccard)} · {s.identical} · {s.common ? pct(s.hamming) : "—"}</td>})}</tr>)}
    </tbody></table></div><details><summary>Exposition par sélection</summary><ul>{exposure(tickets).map(({pick,count})=><li key={JSON.stringify([pick.match.id,pick.market])}>{pick.match.home} – {pick.match.away} <Badge market={pick.market}/> · {count}</li>)}</ul></details></Panel>
    <Panel collapsible title="Récapitulatif des tickets"><div className="scroll"><table><thead><tr><th>Ticket</th><th>Cote totale</th><th>Prob. indicative</th><th>Favoris</th><th>Alternatives</th><th>Nuls</th><th>Outsiders</th><th>Doubles chances</th></tr></thead><tbody>
      {tickets.map((t,i)=><tr key={t.id}><th scope="row">T{i+1}</th><td>{fmt(metrics[i].odds)}</td><td>{pct(metrics[i].chance)}</td><td>{metrics[i].favorites}</td><td>{metrics[i].alternatives}</td><td>{t.picks.filter(p=>p.market==='X').length}</td><td>{t.picks.filter(p=>p.scenario==='Surprise').length}</td><td>{t.picks.filter(p=>p.scenario==='Prudent').length}</td></tr>)}
    </tbody></table></div></Panel>
  </>
}
export function Results({notice,openBacktest}:{notice:(text:string,error?:boolean)=>void;openBacktest:()=>void}) {
  const {runs,active,matches,setTickets,observed:recorded}=useLab()
  const [simulation,setSimulation]=useState<{result:SimulationResult;tickets:Ticket[]}>()
  const [editing,setEditing]=useState('')
  const [explained,setExplained]=useState<string[]>([])
  const [gapOpen,setGapOpen]=useState(false)
  const [decision,setDecision]=useState<string>()
  const [expanded,setExpanded]=useState<string[]>([])
  const [tab,setTab]=useState<'tickets'|'compare'>('tickets')
  const [pending,setPending]=useState('')
  const worker=useRef<Worker>()
  useEffect(()=>()=>worker.current?.terminate(),[])
  const run=runs.find(r=>r.id===active)
  if(!run?.tickets.length) return <Panel><Empty>Aucun ticket dans cette génération.</Empty></Panel>
  const {tickets,config}=run
  const outcomeFor=(id:string)=>{
    const archive=historicalResults.get(id)
    const outcome=recorded[id]
    return archive ?? (outcome && (!outcome.status || outcome.status==='final')?{result:outcome.result,score:undefined}:undefined)
  }
  const statuses=tickets.map(ticket=>{
    const outcomes=ticket.picks.map(p=>outcomeFor(p.match.id))
    const known=outcomes.filter(Boolean).length
    const correct=ticket.picks.filter((p,i)=>{
      const outcome=outcomes[i]
      return outcome && covered(p.market,outcome.result)
    }).length
    return {outcomes,known,correct,state:correct<known?'Ticket perdu':known===ticket.picks.length?'Ticket gagné':'En attente'}
  })
  const savedSelection=run.optimization?.selection
  const simulated=simulation?.tickets===tickets ? simulation.result : undefined
  const portfolio=portfolioMetrics(tickets)
  const matrix=new Map(scenarioMatrix(tickets.flatMap(t=>t.picks.map(p=>p.match)),config).map(row=>[row.match.id,row]))
  const riskDiagnosis=portfolioRisk(tickets,matrix,config)
  const marketStats=marketPortfolio(tickets,matrix)
  const pivotPlans=usesPivots(config) ? pivotPortfolio(tickets,matrix,config) : []
  const simulationSummary=simulated ?? run.optimization?.simulation
  const failures=(id:string)=>{
    const outcome=historicalResults.get(id)?.result ?? recorded[id]?.result
    if(!outcome) return undefined
    return tickets.filter(ticket=>ticket.picks.some(p=>p.match.id===id && !covered(p.market,outcome))).length
  }
  const archiveDays=new Set(tickets.flatMap(t=>t.picks.map(p=>historicalResults.get(p.match.id)?.day)))
  const [archiveDay]=archiveDays
  const archiveScope=archiveDays.size===1 && archiveDay
  const pool=archiveScope ? archiveWithQuotedDoubles(archiveScope,[...tickets.flatMap(t=>t.picks.map(p=>p.match)),...matches]).map(row=>row.match) : matches
  const hasArchiveQuotes=Boolean(archiveScope && pool.some(m=>m.odds['1X'] || m.odds.X2 || m.odds['12']))
  const update=(ticket:Ticket)=>setTickets(tickets.map(t=>t.id===ticket.id ? ticket : t))
  const download=(list:Ticket[],format:'csv'|'json'|'pdf')=>void exportTickets(list,format).catch(error=>notice(message(error),true))
  function regenerate(ticket?:Ticket, method=config.method, allowDoubles=config.double) {
    const other=tickets.filter(t=>t.id!==ticket?.id)
    const base={...config,double:allowDoubles}
    const targetConfig=ticket ? {...base,method:ticket.method,stake:ticket.stake} : {...base,method}
    const current=new Worker(new URL('../worker.ts',import.meta.url),{type:'module'})
    worker.current=current
    setPending(ticket?.id ?? 'portfolio')
    const clear=()=>{current.terminate();worker.current=undefined;setPending('')}
    current.onmessage=({data})=>{
      clear()
      if('error' in data){notice(data.error,true);return}
      if(ticket) update({...data.tickets[0][0],id:ticket.id})
      else setTickets(data.tickets[0],targetConfig,data.optimization?.[0])
      setEditing('')
      notice(ticket ? 'Ticket régénéré.' : 'Méthode appliquée à tous les tickets.')
    }
    current.onerror=()=>{clear();notice('La régénération a échoué.',true)}
    current.postMessage({
      matches:ticket && savedSelection ? ticket.picks.map(p=>p.match) : pool,formRecords:targetConfig.predictionMode!=='market' ? historicalFormRecords(historicalMatches,recorded) : undefined, records:targetConfig.matchSelection===6 || targetConfig.sizeAdaptive || targetConfig.predictionMode!=='market' || targetConfig.adaptiveMode && targetConfig.qualityHistory ? calibrationRecords(runs,recorded) : undefined, configurations:[ticket ? {...targetConfig,seed:(config.seed+Date.now())>>>0} : targetConfig],
      ...(ticket ? {existing:other,locks:ticket.picks.filter(p=>p.locked),limit:1,excluded:ticket} : {portfolio:tickets})
    })
  }
  const exportButtons=(list:Ticket[])=><div className="actions">{(['pdf','csv','json'] as const).map(format=><button key={format} onClick={()=>download(list,format)}><Download size={14}/>{format.toUpperCase()}</button>)}</div>
  return <>
    <Panel collapsible title="Statut des tickets">
      <div className="scroll"><table><thead><tr><th>Ticket</th><th>Statut</th><th>Sélections validées</th><th>Résultats connus</th></tr></thead>
      <tbody>{statuses.map((status,i)=><tr key={tickets[i].id}><th scope="row">Ticket {i+1}</th><td><strong>{status.state}</strong></td>
        <td>{status.correct} / {tickets[i].picks.length}</td><td>{status.known} / {tickets[i].picks.length}</td></tr>)}</tbody></table></div>
      {statuses.some((status,i)=>status.known<tickets[i].picks.length) && <p>Les archives utilisent leurs résultats intégrés. Pour les autres matchs, <button type="button" onClick={openBacktest}>saisir les résultats réels</button>.</p>}
    </Panel>
    {run.dynamic && <DynamicSaved snapshot={run.dynamic} recorded={recorded}/>}
    <details onToggle={e=>setGapOpen(e.currentTarget.open)}><summary>V14 · Diagnostic des tickets</summary>
      {gapOpen && <SavedPerfectGap tickets={tickets} config={config} pool={pool} outcomes={new Map([...pool,...tickets.flatMap(t=>t.picks.map(p=>p.match))].flatMap(m=>{
        const result=historicalResults.get(m.id) ?? recorded[m.id]
        return result && (!result.status || result.status==='final')?[[m.id,result.result] as const]:[]
      }))}/>}
    </details>
    {run.optimization?.selection && <>
      <Panel collapsible title="V13 · De la sélection aux tickets">
        <p>{run.optimization.selection.analyzed} matchs analysés → {tickets[0].picks.length} matchs sélectionnés → Scénarios admissibles → Portefeuille de {tickets.length} tickets</p>
        <details><summary>Scénarios disponibles par match</summary><ul>
          {run.optimization.selection.rows.filter(r=>r.selected).map(r=><li key={r.matchId}>{r.label} {r.multiple.join(' / ')}</li>)}
        </ul></details>
      </Panel>
      <SelectionTracePanel collapsible trace={run.optimization.selection}/>
    </>}
    {run.optimization?.lastMile && <LastMileSaved run={run}/>}
    {run.optimization?.builder && <Panel collapsible title="V12 · Étapes de construction"><BuilderTracePanel trace={run.optimization.builder}/></Panel>}
    {!!run.config.sizeAdaptive && !run.optimization?.builder && <V11SavedPortfolio run={run}/>}
    {!!Object.keys(run.forms ?? {}).length && <Panel collapsible title="V10 · Forme enregistrée à la génération">
      {[...new Map(run.tickets.flatMap(t=>t.picks.map(p=>[p.match.id,p.match] as const))).values()].map(match=>{
        const form=run.forms?.[match.id]
        return form ? <details key={match.id}><summary>{match.home} – {match.away} · {form.day}</summary><FormDetails form={form}/></details> : null
      })}
    </Panel>}
    <div className="toolbar"><div className="actions"><button className={tab==='tickets'?'selected':''} aria-pressed={tab==='tickets'} onClick={()=>setTab('tickets')}>Tickets</button><button className={tab==='compare'?'selected':''} aria-pressed={tab==='compare'} onClick={()=>setTab('compare')}>Comparateur</button></div>{exportButtons(tickets)}</div>
    <Panel collapsible title="Méthode de la génération">
      <form key={run.id+'-'+config.method+'-'+config.double} onSubmit={event=>{
        event.preventDefault()
        const form=new FormData(event.currentTarget)
        const method=Number(form.get('method'))
        const allowDoubles=hasArchiveQuotes ? form.has('allowDouble') : config.double
        if (method===config.method && allowDoubles===config.double && tickets.every(ticket=>ticket.method===method)) return
        try {regenerate(undefined,method,allowDoubles)} catch(error) {notice(message(error),true)}
      }}>
        <fieldset disabled={!!pending}>
          <div className="fields"><div className="field">
            <label htmlFor="results-method">Méthode</label>
            <select id="results-method" name="method" defaultValue={config.method}>
              {methods.slice(1).map((label,index)=>{
                const id=index+1
                const unavailable=!config.double && !hasArchiveQuotes && (id===2 || id===8) && id!==config.method
                return <option key={id} value={id} disabled={unavailable}>{label}{unavailable ? ' · doubles chances désactivées' : ''}</option>
              })}
            </select>
          </div></div>
          {hasArchiveQuotes && <label className="check"><input type="checkbox" name="allowDouble" defaultChecked={config.double}/> Autoriser les doubles chances cotées</label>}
          <p className="muted">La méthode s’applique à tous les tickets de cette génération. Leurs mises et sélections verrouillées sont conservées.</p>
          <button type="submit" className="primary">Appliquer à tous les tickets</button>
        </fieldset>
        {pending==='portfolio' && <p role="status">Régénération de la série en cours…</p>}
      </form>
    </Panel>
    <Panel collapsible title="Portefeuille">
      <p>{tickets.length} tickets · Coût total {fmt(portfolio.cost)} · Cote moyenne {fmt(portfolio.odds)} · Diversité {pct(portfolio.diversity)} · Similarité {pct(portfolio.similarity)}</p>
      {run.optimization && <p className="muted">{run.optimization.algorithm} · Score {fmt(run.optimization.score)} · {fmt(run.optimization.evaluated,0)} évaluations · {fmt(run.optimization.elapsed,0)} ms</p>}
      {run.optimization?.search && <p className="muted">{fmt(run.optimization.search.generated,0)} candidats générés · {fmt(run.optimization.search.eliminated,0)} éliminés · {fmt(run.optimization.search.finalists,0)} finalistes {run.optimization.search.stop ? "· "+run.optimization.search.stop : ""}</p>}
      <p>Pivots {riskDiagnosis.pivots.length} · Sélections fragiles {riskDiagnosis.weak} · Échecs partagés estimés {pct(riskDiagnosis.failureConcentration)}
        {' '}· Corrélation moyenne des nombres de bonnes sélections {riskDiagnosis.hitCorrelation===undefined?'—':fmt(riskDiagnosis.hitCorrelation)}</p>
      {simulationSummary && <p>Au moins un ticket validé {pct(simulationSummary.any)} · Aucun {pct(simulationSummary.none)} · {fmt(simulationSummary.iterations,0)} tirages</p>}
      <details><summary>Statistiques Multi-Market</summary>
        <p>1X2 {marketStats.counts['1']+marketStats.counts.X+marketStats.counts['2']} · 1X {marketStats.counts['1X']} · X2 {marketStats.counts.X2} · 12 {marketStats.counts['12']}</p>
        <p>Expected Hits {fmt(marketStats.expected)} par ticket · Robustness {pct(marketStats.robustness)} · Error Coverage {pct(marketStats.errorCoverage)} · Market Coverage {pct(marketStats.marketCoverage)} · Diversité des marchés {pct(marketStats.marketDiversification)}</p>
        <p>Failure Concentration {pct(marketStats.failureConcentration)} · Corrélation moyenne {fmt(marketStats.correlation)}.</p>
        {marketStats.worst && <p>Worst Shared Failure · {marketStats.worst.match.home} – {marketStats.worst.match.away} · issue {marketStats.worst.outcome} ({pct(marketStats.worst.probability)}) · {marketStats.worst.count} / {tickets.length} tickets affectés.</p>}
      </details>
      {!!pivotPlans.length && <details><summary>Plan des pivots V4</summary><div className="scroll"><table><thead><tr><th>Match</th><th>Classe</th><th>PivotScore</th><th>Allocation cible</th><th>Allocation réelle</th><th>Couverture des issues</th></tr></thead>
        <tbody>{pivotPlans.map(({row,profile,targets,actual,coverage})=><tr key={row.match.id}><th scope="row">{row.match.home} – {row.match.away}</th><td>{profile.kind}</td><td>{pct(profile.score)}</td>
          <td>{[...targets].map(([market,n])=>market+' : '+n).join(' · ') || '—'}</td><td>{[...actual].map(([market,n])=>market+' : '+n).join(' · ')}</td><td>{pct(coverage)}</td></tr>)}</tbody></table></div>
        <p className="muted">Les cibles de répartition sont indicatives. Les plafonds, les cotes disponibles et les verrous priment.</p>
      </details>}
      {usesPivots(config) && tickets.every(ticket=>ticket.picks.some(p=>p.probability*100<config.riskFloor)) &&
        <p className="alert">Chaque ticket contient au moins une sélection sous le seuil de fragilité configuré.</p>}
      <details><summary>Pivots et concentration des erreurs</summary><div className="scroll"><table><thead><tr><th>Rencontre</th><th>Exposition</th><th>Importance</th><th>Incertitude</th><th>Échecs attendus</th><th>Échecs observés</th><th>Issues couvertes / cible</th><th>Tickets minimum pour la cible</th><th>Marchés</th></tr></thead><tbody>
        {[...riskDiagnosis.rows].sort((a,b)=>b.concentration-a.concentration).map(row=><tr key={row.match.id}><th scope="row">{row.match.home} – {row.match.away}</th>
          <td>{pct(row.exposure)}</td><td>{pct(row.importance)}</td><td>{pct(row.uncertainty)}</td><td>{fmt(row.expectedFailures)}</td><td>{failures(row.match.id) ?? '—'}</td><td>{row.target ? row.coveredOutcomes+' / '+row.target : '—'}</td><td>{row.recommendedTickets ?? '—'}</td>
          <td>{tickets.flatMap(t=>t.picks.filter(p=>p.match.id===row.match.id)).map((p,j)=><Badge key={j} market={p.market}/>)}</td></tr>)}
      </tbody></table></div></details>
    </Panel>
    <MarketDebug key={run.id} run={run}/>
    <SimulationPanel collapsible key={run.id} sources={[run]} selected={[run.id]} onComplete={(result,tickets)=>setSimulation({result,tickets})}/>
    <Panel collapsible title="Probabilités de marché"><p>Le produit des probabilités suppose l’indépendance des événements. Des corrélations entre matchs ou compétitions peuvent modifier cette estimation.</p></Panel>
    {tab==='compare' ? <Comparison tickets={tickets}/> : <div className="two-col">{tickets.map((ticket,i)=>{
      const visibleMatchLimit=5
      const isExpanded=expanded.includes(ticket.id)
      const remainingMatches=ticket.picks.length-visibleMatchLimit
      const s=ticketStats(ticket)
      const hits=hitStats(ticket.picks)
      const protects=ticket.picks.filter(p=>p.market.length>1).length
      const pivotAlternatives=ticket.picks.filter(p=>p.scenario!=='Favori'&&riskDiagnosis.pivots.some(row=>row.match.id===p.match.id)).length
      const ticketConfig={...config,method:ticket.method,stake:ticket.stake}
      const {outcomes:observed,correct:successes,known,state}=statuses[i]
      const others=tickets.filter(t=>t.id!==ticket.id)
      const diversification=others.length ? others.reduce((sum,t)=>sum+distance(t.picks,ticket.picks),0)/others.length : 0
      return <Panel key={ticket.id} title={'Ticket '+(i+1)} action={<span className="pill">{methods[ticket.method]}</span>}>
        <div className="ticket-odds"><span>Cote combinée</span><strong>{fmt(s.odds)}</strong></div>
        <p className="muted">{ticket.picks.length} matchs · {s.favorites} favoris · {s.alternatives} alternatives · Diversification {others.length ? pct(diversification) : '—'}</p>
        <div className="ticket-values"><span>Mise <b>{fmt(ticket.stake)}</b></span><span>Gain brut potentiel <b>{fmt(s.gross)}</b></span><span>Bénéfice potentiel <b>{fmt(s.profit)}</b></span></div>
        <label className="field">Probabilité indicative {s.logChance<Math.log(.0001) ? (s.logChance<Math.log(Number.MIN_VALUE) ? "10^"+fmt(s.logChance/Math.LN10,1) : (s.chance*100).toExponential(2).replace(".",",")+" %") : pct(s.chance)}<progress max={1} value={s.chance}/></label>
        {config.multiMarket && <details onToggle={e=>{const open=e.currentTarget.open;if(open)setDecision(ticket.id);else if(decision===ticket.id)setDecision(undefined)}}>
          <summary>Comparer les marchés du ticket</summary>
          {decision===ticket.id && <MarketDecision ticket={ticket} tickets={tickets} config={ticketConfig}/>}
        </details>}
        <p>Expected Hits {fmt(hits.expected)} / {ticket.picks.length} · Variance sous indépendance {fmt(hits.variance)} · Risque moyen {pct(hits.risk)}</p>
        {simulationSummary?.thresholds[i] && <p>{simulationSummary.thresholds[i].map(row=>"≥ "+row.hits+" : "+pct(row.rate)).join(" · ")}</p>}
        <p>Risque indicatif {pct(1-s.chance)}{simulated && " · Réussite simulée "+pct(simulated.tickets[i])}</p>
        <details onToggle={e=>{
          const open=e.currentTarget.open
          setExplained(previous=>open ? previous.includes(ticket.id) ? previous : [...previous,ticket.id] : previous.filter(id=>id!==ticket.id))
        }}><summary>Pourquoi ce ticket ?</summary><p>{protects} couverture(s) cotée(s) · {pivotAlternatives} sélection(s) non favorites sur des pivots.</p><p>{methods[ticket.method]} · {s.favorites} scénario(s) principal(aux) · {s.alternatives} alternative(s) · Distance moyenne {others.length ? pct(diversification) : "—"}.</p><ul>
        {explained.includes(ticket.id) && ticket.picks.map(p=>{
          const ranking=run.analyses?.[p.match.id]?.find(scenario=>scenario.market===p.market)
          const draw=makePick(p.match,'X')
          const reason=p.market!=='X' && draw ? validateTicket(ticket.picks.map(q=>q===p ? draw : q),ticketConfig,others) : ''
          return <li key={p.match.id}>{p.match.home} – {p.match.away} · {p.market} · {p.explanation}
            {matrix.get(p.match.id)?.quality.grade && <small>Classe {matrix.get(p.match.id)?.quality.grade} · {riskDiagnosis.pivots.some(row=>row.match.id===p.match.id) ? "Pivot de couverture" : "Match hors pivots"}</small>}
            {ranking && <small>Rang {ranking.rank} sur 6 · Confiance {pct(ranking.confidence)} · Risque {pct(ranking.risk)}</small>}
            {' '}Match utilisé dans {tickets.filter(t=>t.picks.some(q=>q.match.id===p.match.id)).length} ticket(s).
            {p.market!=='X' && draw && <small>{reason ? 'Remplacement par le nul refusé. '+reason : 'Nul envisageable à '+pct(draw.probability)+' selon le marché. La sélection retenue est à '+pct(p.probability)+'.'}</small>}
          </li>
        })}
        </ul></details>
        <p className={state==='Ticket perdu'?'alert':'info'}>
          <strong>{state}</strong> · {successes} / {ticket.picks.length} sélections validées · {known} résultats connus
        </p>
        {editing===ticket.id && <form className="ticket-settings" key={ticket.method+'-'+ticket.stake} onSubmit={event=>{
          event.preventDefault()
          const data=new FormData(event.currentTarget)
          const raw=String(data.get('stake') ?? '').trim().replace(',', '.')
          const stake=Number(raw)
          if (!/^\d+(\.\d+)?$/.test(raw) || !Number.isFinite(stake*s.odds)) {
            notice('Saisissez une mise positive ou nulle, par exemple 12,50.',true)
            return
          }
          if(config.budget && portfolio.cost-ticket.stake+stake>config.budget+1e-9) {
            notice('La mise dépasse le budget total de cette génération.',true)
            return
          }
          update({...ticket,stake,received:stake===ticket.stake ? ticket.received : undefined})
          setEditing('')
          notice('Mise enregistrée.')
        }}>
          <fieldset disabled={!!pending}>
            <div className="fields">
              <label className="field">Mise par ticket<input name="stake" inputMode="decimal" defaultValue={String(ticket.stake).replace('.',',')} required/></label>
            </div>
            <button className="primary" type="submit">Enregistrer la mise</button>
          </fieldset>
        </form>}
        {ticket.picks.length>=20 && <details><summary>Sélections les plus fragiles</summary><ul>{[...ticket.picks].sort((a,b)=>a.probability-b.probability).slice(0,5).map(p=><li key={p.match.id}>{p.match.home} – {p.match.away} · {p.market} · {pct(p.probability)}</li>)}</ul></details>}
        <ul className="picks">{(isExpanded ? ticket.picks : ticket.picks.slice(0,visibleMatchLimit)).map((p,j)=><li key={p.match.id}>
          <Badge market={p.market}/><div><strong>{p.match.home} – {p.match.away}</strong><small>{p.scenario} · {pct(p.probability)} · {p.explanation}</small>{observed[j] && <small>{observed[j]?.score && "Score final "+observed[j]?.score+" · "}Issue {observed[j]?.result}</small>}
          {editing===ticket.id && <select aria-label={'Marché '+p.match.home} disabled={!!p.locked||!!pending} value={p.market} onChange={e=>{
            const pick=makePick(p.match,e.target.value as Market)
            if(!pick)return
            const replacement=ticket.picks.map((original,k)=>j===k ? pick : original)
            const error=validateTicket(replacement,ticketConfig,others)
            if(error) notice(error,true);else update({...ticket,picks:replacement,received:undefined})
          }}>{markets.filter(m=>{const pick=makePick(p.match,m);return m===p.market || pick && permitted(pick,ticketConfig)}).map(m=><option key={m}>{m}</option>)}</select>}
          </div><b>{fmt(p.odds)}</b><button className="icon" disabled={!!pending} aria-label={p.locked?'Déverrouiller':'Verrouiller'} aria-pressed={!!p.locked} onClick={()=>update({...ticket,picks:ticket.picks.map((pick,k)=>j===k ? {...pick,locked:!pick.locked} : pick)})}>{p.locked?<Lock size={15}/>:<LockOpen size={15}/>}</button>
        </li>)}</ul>
        {remainingMatches>0 && <button type="button" aria-expanded={isExpanded} onClick={()=>setExpanded(ids=>ids.includes(ticket.id)?ids.filter(id=>id!==ticket.id):[...ids,ticket.id])}>
          {isExpanded ? "Afficher les 5 premiers matchs" : `Afficher ${remainingMatches} match${remainingMatches===1 ? "" : "s"} de plus`}
        </button>}
        <div className="actions">
          <button onClick={async()=>{try{await navigator.clipboard.writeText(ticketText(ticket));notice('Ticket copié.')}catch(error){notice(message(error),true)}}}><Copy size={15}/> Copier</button>
          <button disabled={!!pending} aria-pressed={editing===ticket.id} onClick={()=>setEditing(editing===ticket.id?'':ticket.id)}><Pencil size={15}/> {editing===ticket.id?'Terminer':'Modifier'}</button>
          <button disabled={!!pending} onClick={()=>{try{regenerate(ticket)}catch(error){notice(message(error),true)}}}><RefreshCw size={15}/> {pending===ticket.id?'Recherche…':'Régénérer'}</button>
          <button disabled={!!pending} onClick={()=>{setTickets([...tickets,{...ticket,id:crypto.randomUUID(),received:undefined,picks:ticket.picks.map(p=>({...p}))}]);notice('Copie ajoutée. Les contraintes de génération s’appliquent lors des prochaines recherches.')}}>Dupliquer</button>
          <button className="icon danger" disabled={!!pending} aria-label="Supprimer le ticket" onClick={()=>setTickets(others)}><Trash2 size={15}/></button>
        </div>
        {exportButtons([ticket])}
      </Panel>
    })}</div>}
  </>
}
function summary(run: Run) {
  const odds=run.tickets.map(ticketStats)
  const pairs=run.tickets.flatMap((t,i)=>run.tickets.slice(i+1).map(q=>({distance:distance(t.picks,q.picks),overlap:overlap(t.picks,q.picks).ratio})))
  const matches=new Set(run.tickets.flatMap(t=>t.picks.map(p=>p.match.id)))
  return [<span>{methods[run.config.method]}</span>,run.tickets.length,matches.size,odds.length?fmt(odds.reduce((s,t)=>s+t.odds,0)/odds.length):'—',pairs.length?pct(pairs.reduce((s,p)=>s+p.distance,0)/pairs.length):'—',pairs.length?pct(pairs.reduce((s,p)=>s+p.overlap,0)/pairs.length):'—']
}
export function History({open}:{open:()=>void}) {
  const {runs,setActive}=useLab()
  const [chosen,setChosen]=useState<string[]>([])
  const selected=chosen.flatMap(id=>runs.find(run=>run.id===id) ?? [])
  return <>
    <Panel title="Générations enregistrées">{runs.length ? <div className="scroll"><table><thead><tr><th>Comparer</th><th>Date</th><th>Méthode</th><th>Tickets</th><th>Actions</th></tr></thead><tbody>{runs.map(run=><tr key={run.id}>
      <td><input type="checkbox" aria-label={'Comparer '+stamp(run.date)} checked={chosen.includes(run.id)} disabled={chosen.length===2&&!chosen.includes(run.id)} onChange={e=>setChosen(e.target.checked?[...chosen,run.id]:chosen.filter(id=>id!==run.id))}/></td><td>{stamp(run.date)}</td><td>{methods[run.config.method]}</td><td>{run.tickets.length}</td><td><button onClick={()=>{setActive(run.id);open()}}>Ouvrir</button></td>
    </tr>)}</tbody></table></div> : <Empty>Aucune génération enregistrée.</Empty>}</Panel>
    {selected.length===2 && <Panel title="Comparaison des générations"><div className="scroll"><table><thead><tr><th>Mesure</th>{selected.map(run=><th key={run.id}>{stamp(run.date)}</th>)}</tr></thead><tbody>{['Méthode','Tickets','Matchs couverts','Cote moyenne','Distance moyenne','Chevauchement moyen'].map((label,i)=><tr key={label}><th scope="row">{label}</th>{selected.map(run=><td key={run.id}>{summary(run)[i]}</td>)}</tr>)}</tbody></table></div></Panel>}
  </>
}
