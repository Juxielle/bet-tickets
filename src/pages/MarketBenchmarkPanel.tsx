import { useState } from 'react'
import { calibrationRecords } from '../predictionAudit'
import { useLab } from '../store'
import { useLabWorker } from '../useLabWorker'
import type { MarketBenchmark } from '../multiMarketBenchmark'
import { fmt,pct } from '../io'
import { Panel } from '../ui'

export function MarketBenchmarkPanel() {
  const {config,runs,observed}=useLab()
  const [report,setReport]=useState<MarketBenchmark>()
  const worker=useLabWorker()
  return <Panel title="Benchmark Multi-Market V6">
    <p>Les expériences A, B et C utilisent les mêmes matchs simultanés avec une double chance réellement cotée et les mêmes contraintes. Les scores réels sont joints après génération.</p>
    <button className="primary" disabled={worker.progress!==undefined} onClick={()=>{
      setReport(undefined)
      worker.run({kind:'multiMarket',records:calibrationRecords(runs,observed),config},reply=>{if('multiMarket' in reply)setReport(reply.multiMarket)})
    }}>Comparer les versions et les marchés</button>
    {worker.progress!==undefined && <div className="actions"><progress aria-label="Progression du benchmark Multi-Market" max={1} value={worker.progress}/><button onClick={worker.cancel}>Annuler</button></div>}
    {worker.error && <p role="alert" className="alert">{worker.error}</p>}
    {report && <>
      <p>{report.doubleQuoted} matchs avec au moins une double chance cotée. La V5 est indisponible dans le projet.</p>
      <div className="scroll"><table><thead><tr><th>Longueur</th><th>Variante</th><th>Dates comparables</th><th>Moyenne / médiane</th><th>Min. / max. / variance</th><th>Expected Hits</th><th>Accuracy</th><th>Brier / log loss</th><th>Tickets entiers</th><th>Seuils</th><th>Composition</th><th>Marchés sélectionnés</th></tr></thead>
        <tbody>{report.summary.map(row=>{
          const total=row.result?.groups[0]
          return <tr key={row.size+row.label}><td>{row.size}</td><th scope="row">{row.label}</th><td>{row.days}</td>{row.result && total ? <>
            <td>{fmt(row.result.mean)} / {fmt(row.result.median)}{row.reference && ' · écart '+fmt(row.result.mean-row.reference.mean)}</td><td>{row.result.min} / {row.result.max} / {fmt(row.result.variance)}</td><td>{fmt(total.expectedHits!)}</td>
            <td>{pct(total.accuracy!)}</td><td>{fmt(total.brier!,4)} / {fmt(total.logLoss!,4)}</td><td>{row.result.full} / {row.result.totalTickets}</td>
            <td>{row.result.thresholds.map(t=>'≥ '+t.n+' : '+t.count).join(' · ')}</td><td>{row.result.composition.map(c=>c.label+' '+c.n).join(' · ')}</td><td>{Object.entries(row.result.counts).map(([m,n])=>m+' : '+n).join(' · ')}</td>
          </> : <td colSpan={9}>Comparaison indisponible</td>}</tr>
        })}</tbody></table></div>
      <details><summary>Performance par famille de marchés sélectionnés</summary>
        {report.summary.filter(r=>r.result).map(r=><p key={r.size+r.label}>{r.size} · {r.label} · {r.result!.groups.slice(1).map(g=>g.label+' '+g.n+' sélections'+(g.n ? ' · '+pct(g.accuracy!)+' · Brier '+fmt(g.brier!,4)+' · log loss '+fmt(g.logLoss!,4) : '')).join(' | ')}</p>)}
      </details>
      <details><summary>Performance des tickets 1X2, double chance et hybrides</summary>
        <div className="scroll"><table><thead><tr><th>Longueur</th><th>Variante</th><th>Type de ticket</th><th>Tickets</th><th>Accuracy</th><th>Tickets entiers</th><th>Erreurs couvertes par un autre marché coté</th></tr></thead><tbody>
        {report.summary.flatMap(r=>r.result?.composition.filter(c=>c.n).map(c=><tr key={r.size+r.label+c.label}>
          <td>{r.size}</td><td>{r.label}</td><td>{c.label}</td><td>{c.n}</td><td>{pct(c.accuracy!)}</td><td>{c.full}</td><td>{c.coverableMisses} / {c.misses}</td>
        </tr>) ?? [])}
        </tbody></table></div>
        <p className="muted">Les couvertures d’erreur sont des constats après match. Le calcul ne vérifie pas si une substitution aurait respecté toutes les contraintes du ticket.</p>
      </details>
      <details><summary>Détails et indisponibilités par date</summary><ul>{report.folds.map(f=><li key={f.date+f.size}>{f.date} · {f.size} matchs · {f.comparisons.map(row=>row.label+' : '+(row.result ? row.result.full+' / '+row.result.tickets+' tickets entiers' : row.error)).join(' | ')}</li>)}</ul></details>
      <p className="muted">Les scores binaires portent sur les marchés choisis. Une double chance couvre deux issues et son taux de réussite brut ne mesure pas sa rentabilité.</p>
    </>}
  </Panel>
}
