import { LastMileTracePanel } from './LastMilePanel'
import { lazy, Suspense, useMemo, useState } from 'react'
import { covers } from '../simulation'
import { builderModes, type BuilderTrace } from '../longTicketBuilder'
import { builderLabels, builderSizes, type BuilderBenchmark } from '../longTicketBenchmark'
import { calibrationRecords } from '../predictionAudit'
import { historicalResults } from '../historical'
import { methods } from '../strategies'
import { useLab } from '../store'
import { useLabWorker } from '../useLabWorker'
import { fmt, pct } from '../io'
import { Panel } from '../ui'

const Curve=lazy(()=>import('./BuilderCurve'))
const probability=(n:number)=>fmt(n*100,3)+' %'

export function BuilderTracePanel({trace}:{trace:BuilderTrace}) {
  return <section>
    <p>{builderModes[trace.mode]} · Base {trace.seed} matchs · {trace.protection==='strict'?'Base préservée':'Piliers préservés'} · {trace.evaluations} extensions et échanges évalués.</p>
    {!!trace.root?.length && <details><summary>Sélections de la base</summary><ul>
      {trace.root.map(t=><li key={t.ticket}>{t.ticket} · {t.picks.map(p=>p.label+' '+p.market+' ('+pct(p.p)+')').join(' · ')}</li>)}
    </ul></details>}
    <div className="scroll"><table><thead><tr><th>Taille</th><th>Qualité</th><th>P(parfait) du portefeuille</th><th>Hits attendus</th><th>Couverture</th><th>Concentration</th></tr></thead>
      <tbody>{trace.steps.map(step=><tr key={step.size}><td>{step.size}</td><td>{fmt(step.score,4)}</td>
        <td>{probability(step.perfect)}{!step.exact && ' · borne par meilleur ticket'}</td><td>{fmt(step.meanHits,2)}</td>
        <td>{pct(step.portfolioCoverage)}</td><td>{pct(step.concentration)}</td></tr>)}</tbody></table></div>
    {trace.steps.filter(s=>s.additions.length).map(step=><details key={step.size}><summary>Extensions à {step.size} matchs</summary>
      <ul>{step.additions.map((a,i)=><li key={i}>{a.ticket} · {a.label} · {a.market} ({pct(a.probability)}) · cote {fmt(a.odds,2)} ·
        incertitude {pct(a.uncertainty)} · coût {fmt(a.damage,4)} · qualité {fmt(a.scoreBefore,4)} → {fmt(a.scoreAfter,4)} ·
        perte P(ticket parfait) {fmt(a.perfectLoss*100,3)} pts · perte P(portefeuille parfait) {fmt(a.portfolioLoss*100,3)} pts · Δ couverture {fmt(a.complementarity*100,3)} pts · concentration {pct(a.errorConcentration)}
        {a.replacement && ' · remplace '+a.replacement.matchId+' '+a.replacement.market}</li>)}</ul>
    </details>)}
  </section>
}

export function BuilderBenchmarkPanel({lastMile=false}:{lastMile?:boolean}) {
  const {runs,observed}=useLab()
  const task=useLabWorker()
  const [report,setReport]=useState<BuilderBenchmark>()
  const [size,setSize]=useState(20)
  const [dateIndex,setDateIndex]=useState(0)
  const [label,setLabel]=useState<typeof builderLabels[number]>(lastMile?'V12.1 complet':'Progressive 4')
  const [measure,setMeasure]=useState('accuracy')
  const rows=report?.summary.filter(r=>r.period==='Test' && r.size===size) ?? []
  const windows=report?.folds.filter(f=>f.period==='Test' && f.size===size) ?? []
  const fold=windows[dateIndex]
  const arm=fold?.comparisons.find(r=>r.label===label) ?? fold?.comparisons[0]
  const curveLabels=lastMile?['Direct','Progressive 4','Progressive + Couverture','V12.1 complet']:builderLabels.slice(0,4)
  const sizes=lastMile?[4,5,6,8,10,15,20,30]:builderSizes
  const curve=sizes.map(size=>({size,...Object.fromEntries(curveLabels.map(name=>{
    const row=report?.summary.find(r=>r.period==='Test' && r.size===size && r.label===name)
    return [name,row ? 100*(measure==='accuracy'?row.accuracy:measure==='observed'?row.thresholds[0].observed:row.thresholds[0].modeled):null]
  }))}))
  const historic=useMemo(()=>runs.flatMap(run=>run.tickets.flatMap((ticket,i)=>{
    const results=ticket.picks.map(p=>historicalResults.get(p.match.id)?.result ?? observed[p.match.id]?.result)
    return ticket.picks.length>0 && ticket.picks.every((p,j)=>results[j] && covers(p.market,results[j]!))?
      [{id:run.id+'-'+i,date:run.date,ticket,index:i+1,results}]:[]
  })),[runs,observed])
  return <Panel title={lastMile?'V12.1 · Last Mile / Portfolio Optimizer':'V12 · Construction progressive des tickets longs'}>
    <p>Les variantes partagent les mêmes pools, cotes et quatre tickets par journée. Le coût marginal compare deux états du portefeuille pendant sa construction. Les résultats réels interviennent après génération.</p>
    <button disabled={task.progress!==undefined} onClick={()=>{
      setReport(undefined);setDateIndex(0)
      task.run({kind:'longBuilder',records:calibrationRecords(runs,observed),lastMile},reply=>{if('longBuilder' in reply)setReport(reply.longBuilder)})
    }}>Lancer le backtest {lastMile?'V12.1':'V12'}</button>
    {task.progress!==undefined && <div className="actions"><progress max={1} value={task.progress} aria-label="Progression V12"/><button onClick={task.cancel}>Annuler</button></div>}
    {task.error && <p role="alert">{task.error}</p>}
    {report && <>
      <label className="field">Courbe<select value={measure} onChange={e=>setMeasure(e.target.value)}>
        <option value="accuracy">Réussite par sélection</option><option value="observed">Fréquence du parfait</option><option value="modeled">Probabilité modélisée du parfait</option>
      </select></label>
      <Suspense fallback={<p>Chargement de la courbe…</p>}><Curve data={curve} labels={[...curveLabels]}/></Suspense>
      <label className="field">Matchs par ticket<select value={size} onChange={e=>{setSize(+e.target.value);setDateIndex(0)}}>
        {sizes.map(n=><option key={n}>{n}</option>)}</select></label>
      {rows.length?<div className="scroll"><table><thead><tr><th>Stratégie</th><th>Dates / tickets</th><th>Max / moyenne / médiane</th><th>Exactitude</th>{lastMile && <><th>P(meilleur ticket individuel)</th><th>Hits attendus</th><th>1X2 / doubles chances</th></>}
        <th>100 %</th><th>90 %+</th><th>80 %+</th><th>N−1+</th><th>Diversité</th><th>Concentration modèle / réelle</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.label}><th>{r.label}</th><td>{r.days} / {r.tickets}</td>
          <td>{r.max} / {fmt(r.mean,2)} / {fmt(r.median,1)}</td><td>{pct(r.accuracy)}</td>{lastMile && <><td>{probability(r.individual)}</td><td>{fmt(r.expected,2)}</td><td>{r.exactHits}/{r.exactPicks} · {r.doubleHits}/{r.doublePicks}</td></>}
          {r.thresholds.map((t,i)=><td key={i}>{t.count} tickets · {pct(t.observed)} réel · {probability(t.modeled)} modèle</td>)}
          <td>{pct(r.diversity)}</td><td>{pct(r.concentration)} / {pct(r.realizedConcentration)}</td></tr>)}</tbody></table></div>:<p>Aucune journée entièrement comparable à cette taille.</p>}
      {fold && arm && <>
        <label className="field">Journée<select value={dateIndex} onChange={e=>setDateIndex(+e.target.value)}>
          {windows.map((f,i)=><option key={f.date} value={i}>{f.date}</option>)}</select></label>
        <label className="field">Construction<select value={arm.label} onChange={e=>setLabel(e.target.value as typeof label)}>
          {fold.comparisons.map(r=><option key={r.label}>{r.label}</option>)}</select></label>
        {arm.error && <p role="status">{arm.error}</p>}
        {arm.results && <p>Scores {arm.results.join(' / ')} · sélections exactes {arm.exactHits}/{arm.exactPicks} · doubles chances {arm.doubleHits}/{arm.doublePicks}.</p>}
        {arm.allocation && <LastMileTracePanel trace={arm.allocation}/>}
        {arm.builder && <BuilderTracePanel trace={arm.builder}/>}
        {arm.portfolio && <details><summary>Couverture et matrice du portefeuille</summary>
          <p>Couverture {pct(arm.portfolio.coverage)} · similarité {pct(arm.portfolio.similarity)} · concentration {pct(arm.portfolio.concentration)}.
            Contribution marginale au parfait {arm.portfolio.marginal.map((p,i)=>'T'+(i+1)+' '+fmt(p*100,3)+' pts').join(' · ')}.</p>
          <div className="scroll"><table><thead><tr><th>Match</th>{arm.results!.map((_,i)=><th key={i}>T{i+1}</th>)}<th>Issues couvertes</th></tr></thead>
            <tbody>{arm.portfolio.matrix.map(r=><tr key={r.id}><td>{r.label}</td>{r.selections.map((m,i)=><td key={i}>{m ?? '—'}</td>)}<td>{r.distinct}/3</td></tr>)}</tbody></table></div>
        </details>}
        {arm.lastMile && arm.lastMile.length>0 && <details><summary>Dernières erreurs · tickets de 18 à 20 hits</summary>
          {arm.lastMile.map(t=><section key={t.ticket}><h3>T{t.ticket} · {t.hits}/20 · score d’erreur {fmt(t.score,3)}{t.firstFailure!==undefined && ' · première erreur étape '+t.firstFailure}</h3>
            {!t.errors.length?<p>Ticket parfait.</p>:<ul>{t.errors.map(e=><li key={e.matchId}>{e.match} · {e.market} → {e.result} ({pct(e.p)}, rang {e.rank}) ·
              {e.reassigned?' réallocation finale ·':e.stage?' ajouté à '+e.stage+' matchs ·':''} {e.covered} tickets couvrants · DC {e.double ?? '—'} · autres méthodes {e.elsewhere.join(', ') || '—'}</li>)}</ul>}
          </section>)}
        </details>}
        {!!arm.perfect?.length && <details><summary>Tickets parfaits et conservation des combinaisons</summary>{arm.perfect.map(t=><section key={t.ticket}>
          <h3>T{t.ticket} · {methods[t.method]}</h3><p>{t.markets.map(m=>m.label+' '+m.market+' ('+pct(m.probability)+')').join(' · ')}</p>
          <ul>{t.retention.map(r=><li key={r.label}>{r.label} · {r.common}/{size} sélections identiques avec son ticket le plus proche · {r.hits}/{size} hits</li>)}</ul>
        </section>)}</details>}
      </>}
    </>}
    <details><summary>Tickets parfaits enregistrés ({historic.length})</summary>
      {historic.map(t=><details key={t.id}><summary>{t.date.slice(0,10)} · T{t.index} · {t.ticket.picks.length}/{t.ticket.picks.length} · {methods[t.ticket.method]}</summary>
        <ul>{t.ticket.picks.map((p,i)=><li key={p.match.id}>{p.match.home} – {p.match.away} · {p.market} {pct(p.probability)} · réel {t.results[i]}</li>)}</ul>
      </details>)}
    </details>
  </Panel>
}
