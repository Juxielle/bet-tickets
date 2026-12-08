import { useState } from 'react'
import type { HistoricalMatch } from '../backtesting'
import { calibrationRecords } from '../predictionAudit'
import { historicalMatches } from '../historical'
import { lengthIntervals, type AlgorithmBenchmark, type LengthBenchmark } from '../longBenchmark'
import { algorithms } from '../optimizer'
import { fmt,pct } from '../io'
import { useLab } from '../store'
import { useLabWorker } from '../useLabWorker'
import { Panel } from '../ui'

function BenchmarkProgress({progress,error,cancel}:{progress?:number;error:string;cancel:()=>void}) {
  return <>{progress!==undefined && <div className="actions"><progress aria-label="Progression du benchmark" max={1} value={progress}/><span>{pct(progress)}</span><button onClick={cancel}>Annuler</button></div>}
    {error && <p role="alert" className="alert">{error}</p>}</>
}
export function AlgorithmBenchmarks() {
  const {matches,config,runs,observed}=useLab()
  const [selected,setSelected]=useState([1,3,4,5,6,7,8,9])
  const [report,setReport]=useState<AlgorithmBenchmark>()
  const [group,setGroup]=useState(config.grouping)
  const task=useLabWorker()
  return <Panel title="Benchmark des algorithmes">
    <p className="muted">Même méthode, mêmes matchs, même graine et mêmes contraintes. Les scores réels servent uniquement à mesurer les tickets produits.</p>
    <div className="fields">{algorithms.map((name,id)=><label className="check" key={name}><input type="checkbox" checked={selected.includes(id)} disabled={task.progress!==undefined}
      onChange={e=>setSelected(e.target.checked?[...selected,id]:selected.filter(n=>n!==id))}/>{name}</label>)}</div>
    <div className="actions archive-actions"><label className="field">Regroupement des algorithmes hiérarchiques<select value={group} onChange={e=>setGroup(+e.target.value)} disabled={task.progress!==undefined}>
      <option value={0}>Confiance</option><option value={1}>Risque</option><option value={2}>Probabilités proches</option><option value={3}>Compétition</option>
    </select></label>
    <button className="primary" disabled={!matches.length||!selected.length||task.progress!==undefined} onClick={()=>{
      setReport(undefined)
      task.run({kind:'benchmark',matches,config:{...config,grouping:group},algorithms:selected,records:mergedRecords(observed),formRecords:mergedRecords(observed),trainingRecords:calibrationRecords(runs,observed)},
        reply=>{if('algorithms' in reply)setReport(reply.algorithms)})
    }}>Comparer les algorithmes</button></div>
    <BenchmarkProgress {...task}/>
    {report && <div className="scroll"><table><thead><tr><th>Algorithme</th><th>Score</th><th>Probabilité géométrique</th><th>Diversité</th><th>Durée</th><th>Évalués</th><th>États Beam</th><th>Réussite observée</th></tr></thead><tbody>
      {report.map(row=><tr key={row.algorithm}><th scope="row">{algorithms[row.algorithm]}</th>{row.result ? <>
        <td>{fmt(row.result.score)}</td><td>{row.result.meanLogProbability < Math.log(.0001) ? '10^'+fmt(row.result.meanLogProbability/Math.LN10,2) : pct(Math.exp(row.result.meanLogProbability))}</td><td>{pct(row.result.diversity)}</td>
        <td>{fmt(row.result.elapsed,0)} ms</td><td>{row.result.evaluated}</td><td>{row.result.search?.peakStates ?? '—'}</td>
        <td>{row.result.historical.settled ? row.result.historical.won+' / '+row.result.historical.settled : '—'}</td>
        </> : <td colSpan={7}>{row.error}</td>}</tr>)}
    </tbody></table></div>}
  </Panel>
}
function mergedRecords(observed:Record<string,HistoricalMatch>) {
  return [...new Map([...Object.values(observed),...historicalMatches].map(row=>[row.match.id,row])).values()]
}
export function LengthBenchmarks() {
  const {config,observed,runs}=useLab()
  const [report,setReport]=useState<LengthBenchmark>()
  const task=useLabWorker()
  const records=calibrationRecords(runs,observed)
  return <Panel title="Validation historique par longueur">
    <p className="muted">Pour chaque journée, le benchmark utilise le plus grand groupe de matchs au même horaire et du même pays. Les cotes de clôture des matchs plus tardifs restent hors du groupe. Le protocole compare Favoris avec le glouton et avec le Beam hiérarchique, à réglages identiques. Les résultats ne participent pas à la génération.</p>
    <button className="primary" disabled={task.progress!==undefined} onClick={()=>{
      setReport(undefined)
      task.run({kind:'lengths',config,records},reply=>{if('lengths' in reply)setReport(reply.lengths)})
    }}>Évaluer les longueurs de 5 à 50 matchs</button>
    <BenchmarkProgress {...task}/>
    {report && <div className="scroll"><table><thead><tr><th>Période</th><th>Matchs</th><th>Algorithme</th><th>Tickets validés</th><th>Bonnes sélections moy. / médiane</th><th>Distribution</th><th>Marchés</th><th>Durée</th></tr></thead><tbody>
      {report.map(row=><tr key={row.date+row.size+row.algorithm}><td>{row.date}</td><td>{row.size}</td><td>{algorithms[row.algorithm]}</td>{row.result ? <>
        <td>{row.result.won} / {row.result.settled} · {pct(row.result.won/row.result.settled)}</td><td>{fmt(row.result.average)} / {fmt(row.result.median)} · {pct(row.result.accuracy)}</td>
        <td>{Object.entries(row.result.distribution).map(([hits,n])=>hits+' : '+n).join(' · ')}</td>
        <td>{row.result.markets.map(m=>m.market+' '+m.hits+'/'+m.total).join(' · ')}</td><td>{fmt(row.elapsed,0)} ms</td>
        </> : <td colSpan={5}>{row.error}</td>}</tr>)}
    </tbody></table></div>}
    {report && <details><summary>Incertitude par longueur</summary>
      <p>Bootstrap par période. Il faut au moins cinq périodes et une variabilité observée pour calculer un intervalle exploratoire.</p>
      <div className="scroll"><table><thead><tr><th>Longueur</th><th>Algorithme</th><th>Périodes</th><th>Tickets validés</th><th>IC 95 %</th></tr></thead><tbody>
      {lengthIntervals(report).map(row=><tr key={row.size+'-'+row.algorithm}><td>{row.size}</td><td>{algorithms[row.algorithm]}</td><td>{row.periods}</td><td>{pct(row.rate)}</td><td>{row.interval ? row.interval.map(pct).join(' à ') : 'Échantillon insuffisant'}</td></tr>)}
      </tbody></table></div>
    </details>}
    <p className="muted">{runs.flatMap(run=>run.tickets).filter(t=>t.received!==undefined).length} ticket(s) avec gain encaissé saisi. Le rendement encaissé figure dans le tableau des performances observées.</p>
  </Panel>
}
