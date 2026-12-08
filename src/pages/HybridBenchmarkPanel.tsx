import { useState } from 'react'
import { predictionLabels } from '../hybridForecast'
import type { HybridBenchmark } from '../hybridBenchmark'
import { fmt, pct } from '../io'
import { calibrationRecords } from '../predictionAudit'
import { useLab } from '../store'
import { Panel } from '../ui'
import { useLabWorker } from '../useLabWorker'

export function HybridBenchmarkPanel() {
  const {runs,observed}=useLab()
  const [report,setReport]=useState<HybridBenchmark>()
  const worker=useLabWorker()
  return <Panel title="V10.1 · Marché, forme, hybride et automatique">
    <p>Validation chronologique par journée. La meilleure double chance cotée est évaluée séparément de l’issue exacte de premier rang. Les tickets sont évalués sur les mêmes séries de 20 matchs.</p>
    <button disabled={worker.progress!==undefined} onClick={()=>{
      setReport(undefined)
      worker.run({kind:'hybrid',records:calibrationRecords(runs,observed)},reply=>{if('hybrid' in reply)setReport(reply.hybrid)})
    }}>Lancer le backtest V10.1</button>
    {worker.progress!==undefined && <div className="actions"><progress aria-label="Progression V10.1" max={1} value={worker.progress}/><button onClick={worker.cancel}>Annuler</button></div>}
    {worker.error && <p role="alert">{worker.error}</p>}
    {report && <>
      <div className="scroll"><table><thead><tr><th>Mode</th><th>Matchs / ajustés</th><th>Exact 1X2</th><th>Brier 1X2</th><th>Log loss</th><th>Double chance</th><th>Tickets</th><th>20 / 19 / 18</th><th>Portefeuilles parfaits</th></tr></thead>
        <tbody>{report.summary.map(r=><tr key={r.mode}><th>{predictionLabels[r.mode]}</th><td>{r.matches} / {r.active}</td><td>{pct(r.accuracy)}</td>
          <td>{fmt(r.brier,4)}</td><td>{fmt(r.logLoss,4)}</td><td>{r.dc===undefined?'—':pct(r.dc)+' ('+r.dcMatches+')'}</td>
          <td>{r.tickets}</td><td>{r.counts.join(' / ')}</td><td>{r.perfectFrequency===undefined?'—':pct(r.perfectFrequency)+' ('+r.portfolios+' séries)'}</td></tr>)}</tbody>
      </table></div>
      {report.summary.map(r=><details key={r.mode}><summary>Calibration · {predictionLabels[r.mode]}</summary>
        <ul>{r.calibration.filter(c=>c.n).map(c=><li key={c.band}>{c.band*10}–{c.band*10+10} % · {c.n} issues · prévu {pct(c.probability/c.n)} · observé {pct(c.actual/c.n)}</li>)}</ul>
      </details>)}
      <details><summary>Détail par journée</summary><ul>{report.folds.flatMap(f=>f.rows.map(r=><li key={f.date+r.mode}>
        {f.date} · {predictionLabels[r.mode]} · {r.predictions.filter(p=>p.weight>0).length} ajustés · {r.counts.join(' / ') || r.error || 'Série de tickets indisponible'}
      </li>))}</ul></details>
    </>}
  </Panel>
}
