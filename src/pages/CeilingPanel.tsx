import { CoverageComparison } from './CoverageComparison'
import { useMemo, useState } from 'react'
import { auditCeiling } from '../ceilingAudit'
import { baselineCeiling, type CeilingBenchmark } from '../ceilingBenchmark'
import { calibrationRecords } from '../predictionAudit'
import { fmt, pct } from '../io'
import { useLab } from '../store'
import { Panel } from '../ui'
import { useLabWorker } from '../useLabWorker'
import type { HistoricalMatch } from '../backtesting'

const causes = {
  A:'Prévision', B:'Classement', C:'Construction / contraintes', D:'Diversification',
  E:'Classement des doubles chances', F:'Cotes manquantes', G:'Issue de faible probabilité',
}

function CeilingDetails({report}:{report:ReturnType<typeof auditCeiling>}) {
  const {matrix,matches}=report
  if (!matrix.length) return <p>Aucun ticket entièrement renseigné. En attente {report.unsettled}.</p>
  const labels = new Map(matches.map((row,i) => [row.match.id,`M${i+1} · ${row.match.home} – ${row.match.away}`]))
  const misses = matrix.flatMap(t => t.cells.filter(c => !c.hit))
  return <>
    <p>{matrix.length} tickets évalués, {report.unsettled} en attente. Concentration pré-match {pct(report.concentration)}.</p>
    {report.worst && <p>Scénario le plus concentré · {labels.get(report.worst.match.id)} · issue {report.worst.outcome} à {pct(report.worst.probability)} · {report.worst.count} tickets perdraient au moins une sélection.</p>}
    <ul>{[...new Set(matrix.map(t => t.size))].map(size => {
      const group=matrix.filter(t => t.size===size)
      return <li key={size}>{size} matchs · {[size,size-1,size-2].map(n => `${n}/${size} ${group.filter(t => t.hits===n).length}`).join(' · ')} · Moins {group.filter(t => t.hits<size-2).length}</li>
    })}</ul>
    <div className="scroll"><table><thead><tr><th>Ticket</th><th>Hits</th>{matches.map(r => <th key={r.match.id} title={labels.get(r.match.id)}>{labels.get(r.match.id)?.split(' · ')[0]}</th>)}</tr></thead>
    <tbody>{matrix.map(t => <tr key={t.index}><th>{t.index+1}</th><td>{t.hits}/{t.size}</td>{matches.map(r => {
      const cell=t.cells.find(c => c.id===r.match.id)
      return <td key={r.match.id}>{cell ? `${cell.hit?'✓':'✗'} ${cell.market}` : '—'}</td>
    })}</tr>)}</tbody></table></div>
    <h3>Oracle de couverture</h3>
    <p>Le rang 1X2 compare les issues exactes. Le rang sur six marchés utilise le premier marché couvrant l’issue, selon son score pré-match. La couverture théorique inclut les marchés sans cote.</p>
    <div className="scroll"><table><thead><tr><th>Top K</th><th>1X2 exact</th><th>Six marchés</th><th>Marchés admissibles au rang K</th></tr></thead>
      <tbody>{report.coverage.map(r => <tr key={r.k}><td>{r.k}</td><td>{r.k<=3?pct(r.exact/matches.length):'—'}</td><td>{pct(r.theoretical/matches.length)}</td><td>{pct(r.admissible/matches.length)}</td></tr>)}</tbody></table></div>
    <h3>Matchs et marchés pré-match</h3>
    {matches.map(r => <details key={r.match.id}><summary>{labels.get(r.match.id)} · {r.profile} · {r.correct} corrects / {r.errors} erreurs · {pct(r.accuracy)} · Réel {r.result} · P(réel) {pct(r.probability)} · rang 1X2 {r.actualRank} · Favori {r.favorite} · Alternative {r.alternative}</summary>
      <div className="scroll"><table><thead><tr><th>Rang</th><th>Marché</th><th>Probabilité</th><th>Cote</th><th>Sécurité</th><th>Score</th><th>Couvre</th><th>Admissibilité et trace</th></tr></thead><tbody>
        {r.candidates.map(c => <tr key={c.market}><td>{c.rank}</td><td>{c.market}</td><td>{pct(c.probability)}</td><td>{c.odds ?? '—'}</td><td>{pct(1-c.risk)}</td><td>{fmt(c.score,3)}</td><td>{c.hit?'Oui':'Non'}</td><td>{[c.rejection,...(c.events ?? []).map(e => [e.phase,e.result,e.reason].filter(Boolean).join(' · '))].filter(Boolean).join(' / ') || '—'}</td></tr>)}
      </tbody></table></div>
    </details>)}
    <h3>Attribution des erreurs</h3>
    <p>Les catégories sont des indices descriptifs. Un remplacement faisable après match aide à localiser l’erreur. La trace disponible décrit des étapes de recherche et peut concerner plusieurs tickets. Le cas C correspond à une issue sous le seuil de plausibilité, le cas A à l’issue exacte de premier rang et le cas B aux autres issues.</p>
    <ul>{Object.entries(causes).map(([key,label]) => {
      const count=misses.filter(c => c.cause===key).length
      return <li key={key}>{label} · {count} {misses.length>0 && `(${pct(count/misses.length)})`}</li>
    })}</ul>
    {matrix.filter(t => t.hits===t.size-1).map(t => <details key={t.index}><summary>Ticket {t.index+1} · {t.hits}/{t.size}</summary>
      {t.cells.filter(c => !c.hit).map(c => {
        const row=matches.find(r => r.match.id===c.id)!
        return <div key={c.id}><p>{labels.get(c.id)} · {c.market} → {row.result} · Cas {c.scenario} · {causes[c.cause!]}</p>
          <p>{row.candidates.map(m => `${m.market} ${pct(m.probability)}`).join(' · ')}</p>
          <ul>{c.alternatives?.map(a => <li key={a.market}>{a.market} · {a.reason || 'Remplacement faisable à contraintes constantes'}</li>)}</ul></div>
      })}
    </details>)}
    <details><summary>Corrélation des erreurs par paire de matchs</summary>
      <p>Coefficient phi calculé sur les tickets contenant les deux matchs. Une série constante donne un coefficient indéfini.</p>
      <div className="scroll"><table><thead><tr><th>Match</th><th>Match</th><th>Tickets communs</th><th>Deux erreurs</th><th>Phi</th></tr></thead><tbody>
        {report.correlations.map(r => <tr key={JSON.stringify([r.first,r.second])}><td>{labels.get(r.first)}</td><td>{labels.get(r.second)}</td><td>{r.n}</td><td>{r.both}</td><td>{r.phi===null?'—':fmt(r.phi,2)}</td></tr>)}
      </tbody></table></div>
    </details>
  </>
}

export function CeilingPanel({records}:{records:Record<string,HistoricalMatch>}) {
  const {runs,observed}=useLab()
  const [runId,setRunId]=useState('')
  const [benchmark,setBenchmark]=useState<CeilingBenchmark>()
  const [foldIndex,setFoldIndex]=useState(0)
  const worker=useLabWorker()
  const run=runs.find(r => r.id===runId)
  const saved=useMemo(() => run && auditCeiling(run.tickets,Object.values(records),run.config,run.optimization?.marketDebug),[run,records])
  const fold=benchmark?.folds[foldIndex]
  const value=(n:number|null) => n===null?'—':fmt(n,2)
  return <Panel title="V7 · Diagnostic du dernier match">
    <label className="field">Portefeuille enregistré<select value={runId} onChange={e => setRunId(e.target.value)}>
      <option value="">Sélectionner une génération</option>
      {runs.map(r => <option key={r.id} value={r.id}>{r.date} · {r.tickets.length} tickets</option>)}
    </select></label>
    {saved && <CeilingDetails report={saved}/>}
    <p>Le rejeu fixe les réglages et compare les mêmes matchs simultanés. Les premières journées servent à choisir une stratégie et les suivantes à mesurer sa performance. Les résultats sont joints après construction.</p>
    <button disabled={worker.progress!==undefined} onClick={() => {
      setBenchmark(undefined)
      setFoldIndex(0)
      worker.run({kind:'ceiling',records:calibrationRecords(runs,observed)},reply => {if ('ceiling' in reply) setBenchmark(reply.ceiling)})
    }}>Lancer le benchmark V7</button>
    {worker.progress!==undefined && <div className="actions"><progress aria-label="Progression V7" max={1} value={worker.progress}/><button onClick={worker.cancel}>Annuler</button></div>}
    {worker.error && <p role="alert">{worker.error}</p>}
    {benchmark && <>
      <p>Stratégie choisie sur la validation à 10 matchs · {benchmark.chosen ?? 'Échantillon indisponible'}.</p>
      <div className="scroll"><table><thead><tr><th>Période</th><th>Matchs</th><th>Stratégie</th><th>Dates / tickets</th><th>Attendu</th><th>Exactitude</th><th>Moyenne</th><th>Médiane</th><th>Max.</th><th>Meilleur par série, moy.</th><th>≥80 %</th><th>≥90 %</th><th>100 %</th></tr></thead>
        <tbody>{benchmark.summary.filter(r => r.n || r.label===baselineCeiling).map(r => <tr key={r.period+r.size+r.label}>
          <td>{r.period}</td><td>{r.size}</td><td>{r.label}</td><td>{r.dates.length} / {r.n}</td><td>{value(r.expected)}</td><td>{r.accuracy===null?'—':pct(r.accuracy)}</td><td>{value(r.mean)}</td><td>{value(r.median)}</td><td>{r.max ?? '—'}</td><td>{value(r.bestMean)}</td>{r.thresholds.map((n,i) => <td key={i}>{n===null?'—':pct(n)}</td>)}
        </tr>)}</tbody></table></div>
      <label className="field">Série du diagnostic<select value={foldIndex} onChange={e => setFoldIndex(Number(e.target.value))}>
        {benchmark.folds.map((f,i) => <option key={f.date+f.size} value={i}>{f.date} · {f.size} matchs · {f.period}</option>)}
      </select></label>
      <CoverageComparison benchmark={benchmark} foldIndex={foldIndex}/>
      {fold?.doubles && <p>Doubles chances · {fold.doubles.used} utilisées, {fold.doubles.hits} correctes, {fold.doubles.avoided} erreurs évitées, {fold.doubles.replacedCorrect} simples corrects remplacés dont {fold.doubles.worsened} dégradés, {fold.doubles.improvedTickets} tickets améliorés.</p>}
      {fold?.comparisons.filter(c => c.error).map(c => <p key={c.label}>{c.label} · {c.error}</p>)}
      {fold?.comparisons[0].report && <CeilingDetails report={fold.comparisons[0].report}/>}
    </>}
  </Panel>
}
