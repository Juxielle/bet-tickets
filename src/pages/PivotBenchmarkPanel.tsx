import { useState } from 'react'
import { useLab } from '../store'
import { useLabWorker } from '../useLabWorker'
import { calibrationRecords } from '../predictionAudit'
import type { PivotBenchmark } from '../pivotBenchmark'
import { fmt,pct } from '../io'
import { Panel } from '../ui'

export function PivotBenchmarkPanel() {
  const {config,runs,observed}=useLab()
  const [report,setReport]=useState<PivotBenchmark>()
  const task=useLabWorker()
  return <Panel title="Benchmark Pivot-Aware">
    <p>Les six variantes utilisent les mêmes cotes et la même graine. La référence V2 utilise Hybride. Les réglages de pivots saisis sont figés au lancement de la comparaison. Les résultats réels sont joints après génération.</p>
    <button className="primary" disabled={task.progress!==undefined} onClick={()=>{
      setReport(undefined)
      task.run({kind:'pivots',records:calibrationRecords(runs,observed),config},reply=>{if('pivots' in reply)setReport(reply.pivots)})
    }}>Comparer Pivot, V2 et les modes V4</button>
    {task.progress!==undefined && <div className="actions"><progress aria-label="Progression du benchmark Pivot" max={1} value={task.progress}/><span>{pct(task.progress)}</span><button onClick={task.cancel}>Annuler</button></div>}
    {task.error && <p role="alert" className="alert">{task.error}</p>}
    {report && <>
      <p className="muted">Chaque ligne compare les dates où le moteur et V2 ont tous deux produit des tickets. Le drawdown mesure le recul maximal du cumul des écarts entre l’accuracy et l’accuracy attendue par journée.</p>
      <div className="scroll"><table><thead><tr><th>Taille</th><th>Moteur</th><th>Dates</th><th>Accuracy</th><th>Expected Hits</th><th>Médiane</th><th>Variance</th><th>Drawdown</th><th>Échecs partagés</th><th>Couverture des pivots</th><th>Couverture portefeuille</th><th>Fréquences aux seuils</th><th>Écart à V2</th></tr></thead><tbody>
        {report.summary.map(row=><tr key={row.size+row.label}><td>{row.size}</td><th scope="row">{row.label}</th><td>{row.days}</td>{row.result && row.base ? <>
          <td>{pct(row.result.accuracy)}</td><td>{fmt(row.result.expected)}</td><td>{fmt(row.result.median,1)}</td><td>{fmt(row.result.variance)}</td><td>{fmt(row.result.drawdown,3)}</td>
          <td>{pct(row.result.failure)}</td><td>{row.result.pivotCoverage===undefined?'—':pct(row.result.pivotCoverage)}</td><td>{pct(row.result.portfolioCoverage)}</td>
          <td>{row.result.thresholds.map(t=>'≥ '+t.threshold+' : '+pct(t.count/row.result!.tickets)).join(' · ')}</td>
          <td>{fmt(row.result.average-row.base.average)}{row.interval?' · IC '+row.interval.map(n=>fmt(n)).join(' à '):' · IC indisponible'}</td>
        </> : <td colSpan={10}>Comparaison indisponible pour cette longueur</td>}</tr>)}
      </tbody></table></div>
      <details><summary>Détail des journées et incidents</summary><ul>{report.folds.map(fold=><li key={fold.date+fold.size}>
        {fold.date} · {fold.size} matchs · {fold.variants.map(row=>row.label+' : '+(row.result ? pct(row.result.accuracy) : row.error)).join(' | ')}
      </li>)}</ul></details>
      <p className="muted">Il faut au moins huit dates communes avec de la variabilité pour publier un intervalle apparié. Une occurrence de 10/10 ne suffit pas à trancher les hypothèses d’amélioration générale, d’effet propre aux données et de hasard.</p>
    </>}
  </Panel>
}
