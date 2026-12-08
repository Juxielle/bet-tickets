import { useMemo, useState } from 'react'
import type { HistoricalMatch } from '../backtesting'
import { historicalPerfect20, type benchmarkExactHits } from '../exactHitBenchmark'
import { fmt, pct } from '../io'
import { calibrationRecords } from '../predictionAudit'
import { methods } from '../strategies'
import { useLab } from '../store'
import { Panel } from '../ui'
import { useLabWorker } from '../useLabWorker'

const probability=(n:number)=>fmt(n*100,3)+' %'

export function ExactHitPanel({records}:{records:Record<string,HistoricalMatch>}) {
  const {runs,observed}=useLab()
  const [report,setReport]=useState<ReturnType<typeof benchmarkExactHits>>()
  const [size,setSize]=useState(20)
  const [index,setIndex]=useState(0)
  const [strategy,setStrategy]=useState(3)
  const worker=useLabWorker()
  const perfect=useMemo(()=>runs.flatMap(run=>historicalPerfect20(run.tickets,records,run.config)
    .map(ticket=>({...ticket,run:run.id,date:run.date}))),[records,runs])
  const folds=report?.folds.filter(f=>f.size===size) ?? []
  const fold=folds[index]
  const result=fold?.assessments[strategy]
  const summary=report?.summary.filter(r=>r.period==='Test' && r.size===size) ?? []
  return <Panel title="V8 · Fréquence des tickets parfaits">
    <p>Un scénario donne une seule issue par match, partagée par tous les tickets. Le calcul du ticket parfait additionne la masse des scénarios couverts sans la compter deux fois. Les seuils voisins et le meilleur score attendu sont estimés par simulation. Le modèle suppose les matchs indépendants.</p>
    <button disabled={worker.progress!==undefined} onClick={()=>{
      setReport(undefined)
      setIndex(0)
      worker.run({kind:'exactHits',records:calibrationRecords(runs,observed)},reply=>{if('exactHits' in reply) setReport(reply.exactHits)})
    }}>Lancer le benchmark V8</button>
    {worker.progress!==undefined && <div className="actions"><progress aria-label="Progression V8" max={1} value={worker.progress}/><button onClick={worker.cancel}>Annuler</button></div>}
    {worker.error && <p role="alert">{worker.error}</p>}
    {report && <>
      <label className="field">Matchs par ticket<select value={size} onChange={e=>{setSize(Number(e.target.value));setIndex(0)}}>
        {[10,20,30].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
      {summary.length===0 ? <p>Aucune série de test admissible.</p> : <div className="scroll"><table><thead><tr><th>Stratégie</th><th>Séries / tickets</th><th>Tickets parfaits</th>
        {summary[0].thresholds.map(t=><th key={t.hits}>≥{t.hits} · modèle / test</th>)}
        <th>Max. attendu</th><th>Max. observé moyen / médian</th><th>Doublons</th><th>Couverture</th><th>Doubles / ticket</th><th>Swaps</th>
      </tr></thead><tbody>{summary.map(r=><tr key={r.strategy}>
        <th>{r.strategy}</th><td>{r.series} / {r.tickets}</td><td>{r.perfectTickets}</td>
        {r.thresholds.map(t=><td key={t.hits}>{probability(t.modeled)} / {pct(t.observed)}</td>)}
        <td>{fmt(r.expectedMax,2)}</td><td>{fmt(r.meanMax,2)} / {fmt(r.medianMax,2)}</td><td>{fmt(r.duplicates,2)}</td>
        <td>{pct(r.coverage)}</td><td>{fmt(r.doubles,2)}</td><td>{r.swaps}</td>
      </tr>)}</tbody></table></div>}
      {fold && result && <>
        <label className="field">Série<select value={index} onChange={e=>setIndex(Number(e.target.value))}>
          {folds.map((f,i)=><option key={f.date} value={i}>{f.date} · {f.period}</option>)}</select></label>
        <label className="field">Stratégie<select value={strategy} onChange={e=>setStrategy(Number(e.target.value))}>
          {fold.assessments.map((r,i)=><option key={r.strategy} value={i}>{r.strategy}</option>)}</select></label>
        <p>Scores observés · {result.observed.map(t=>t.hits+'/'+size).join(' · ')}</p>
        <details><summary>Couverture, criticité et marchés pré-match</summary>
          <p>La criticité mesure le gain de probabilité parfaite si ce match était couvert quelle que soit son issue.</p>
          <div className="scroll"><table><thead><tr><th>Match</th><th>Criticité</th><th>Incertitude</th><th>Couverture par issue 1 / X / 2</th>
            {result.observed.map(t=><th key={t.ticket}>Ticket {t.ticket}</th>)}</tr></thead><tbody>
            {[...result.metrics.markets].sort((a,b)=>b.critical-a.critical).map(r=><tr key={r.match.id}>
              <th><details><summary>{r.match.home} – {r.match.away}</summary>
                <ul>{r.candidates.map(c=><li key={c.market}>{c.market} · Cote {c.odds ?? '—'} · Probabilité {pct(c.probability)} · Sécurité {pct(c.safety)} · Score {fmt(c.score,2)} · Couvre {c.outcomes.join('/')}</li>)}</ul>
              </details></th>
              <td>{probability(r.critical)}</td><td>{pct(r.uncertainty)}</td>
              <td>{r.outcomes.map(o=>o.count+' ('+pct(o.probability)+')').join(' / ')}</td>
              {r.selections.map((m,i)=><td key={i}>{m ?? '—'}</td>)}
            </tr>)}
          </tbody></table></div>
        </details>
        <details><summary>Matchs décisifs après résultat</summary>
          {result.bottlenecks.length ? <ul>{result.bottlenecks.map(r=><li key={r.match.id}>{r.match.home} – {r.match.away} · {r.misses} erreur(s)</li>)}</ul> : <p>Aucun échec dans les quatre points du score parfait.</p>}
          {result.observed.filter(t=>t.hits>=size-4 && t.hits<size).map(t=><p key={t.ticket}>Ticket {t.ticket} · {t.hits}/{size} · {t.misses.map(id=>{
            const match=result.metrics.markets.find(r=>r.match.id===id)!.match
            return match.home+' – '+match.away
          }).join(' · ')}</p>)}
        </details>
        {strategy===3 && <details><summary>{fold.swaps.length} swaps V8 · {fold.converged?'Convergence atteinte':'Limite de passages atteinte'}</summary>
          <ul>{fold.swaps.map((s,i)=><li key={i}>Ticket {s.ticket} · {result.metrics.markets.find(r=>r.match.id===s.matchId)?.match.home} · {s.from} → {s.to} · Δ parfait {probability(s.deltaExact)} · Δ N−1 {probability(s.delta19Plus)} · Δ N−2 {probability(s.delta18Plus)} · Δ hits {fmt(s.deltaExpected,3)} · Δ couverture {probability(s.deltaCoverage)}</li>)}</ul>
        </details>}
      </>}
    </>}
    <details><summary>20/20 constatés dans les tickets enregistrés ({perfect.length})</summary>
      {perfect.length===0 ? <p>Aucun 20/20 avec résultats complets dans les tickets accessibles.</p> : perfect.map(r=><details key={r.run+r.ticket}>
        <summary>{r.date.slice(0,10)} · Ticket {r.ticket} · {methods[r.method]} · {r.doubles} doubles et {20-r.doubles} simples · P(20/20) {probability(r.perfect)}</summary>
        <div className="scroll"><table><thead><tr><th>Match</th><th>Sélection</th><th>P(sélection)</th><th>Réel</th><th>P(réel)</th><th>Incertitude</th><th>Tickets couvrants</th></tr></thead>
          <tbody>{r.matches.map(m=><tr key={m.match.id}><td>{m.match.home} – {m.match.away}</td><td>{m.market}</td><td>{pct(m.selectedProbability)}</td>
            <td>{m.result}</td><td>{pct(m.actualProbability)}</td><td>{pct(m.uncertainty)}</td><td>{m.covered}</td></tr>)}</tbody></table></div>
      </details>)}
    </details>
  </Panel>
}
