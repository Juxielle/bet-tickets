import { parseFrozenRegression } from '../regressionReplay'
import { calibrationRecords } from '../predictionAudit'
import { historicalMatches } from '../historical'
import { historicalFormRecords } from '../temporalForm'
import { usesPivots } from '../pivots'
import { AlgorithmBenchmarks } from './LongBenchmarks'
import { useState } from 'react'
import type { CompetitionResult } from '../competition'
import { simulationLevels, type SimulationResult } from '../simulation'
import { useLabWorker } from '../useLabWorker'
import { methods } from '../strategies'
import { useLab } from '../store'
import { file,fmt,message,pct,stamp } from '../io'
import { Badge, Empty, Panel } from '../ui'
import type { Run,Ticket } from '../types'

const assumption='Une issue 1X2 est tirée par match et partagée entre les tickets. Le modèle suppose l’indépendance entre matchs. Les fréquences sont conditionnelles aux probabilités de marché saisies. En cas de cotes différentes pour un même match, la première génération sélectionnée fournit le prix de référence du tirage.'
function WorkStatus({progress,error,cancel}:{progress?:number;error:string;cancel:()=>void}) {
  return <>{progress!==undefined && <div className="actions"><progress aria-label="Progression des calculs" max={1} value={progress}/><span>{pct(progress)}</span><button type="button" onClick={cancel}>Annuler</button></div>}
    {error && <p className="alert" role="alert">{error}</p>}</>
}
export function SimulationPanel({sources,selected,onComplete,collapsible=false}:{collapsible?:boolean;sources:Run[];selected:string[];onComplete?:(result:SimulationResult,tickets:Ticket[])=>void}) {
  const config=useLab(state=>state.config)
  const [iterations,setIterations]=useState(config.simulations)
  const [results,setResults]=useState<{label:string;value:SimulationResult;tickets:Ticket[]}[]>([])
  const worker=useLabWorker()
  const ready=selected.flatMap(id=>sources.find(r=>r.id===id && r.tickets.length) ?? [])
  return <Panel collapsible={collapsible} title="Simulation Monte-Carlo">
    <p className="muted">{assumption}</p>
    <form onSubmit={e=>{
      e.preventDefault()
      const data=new FormData(e.currentTarget)
      setResults([])
      worker.run({kind:'simulation',portfolios:ready.map(r=>r.tickets),config:{iterations:Number(data.get('iterations')),seed:Number(data.get('seed')),denseThresholds:ready.some(run=>usesPivots(run.config))}},reply=>{
        if(!('simulations' in reply)) return
        setResults(reply.simulations.map((value,i)=>({value,label:stamp(ready[i].date),tickets:ready[i].tickets})))
        if(ready.length===1) onComplete?.(reply.simulations[0],ready[0].tickets)
      })
    }}>
      <fieldset disabled={worker.progress!==undefined}>
        <div className="fields"><label className="field">Niveau de simulation<select value={simulationLevels.some(level=>level.iterations===iterations)?iterations:0} onChange={e=>{if(+e.target.value)setIterations(+e.target.value)}}><option value={0}>Personnalisé</option>{simulationLevels.map(level=><option key={level.label} value={level.iterations}>{level.label}</option>)}</select></label><label className="field">Nombre de tirages<input name="iterations" type="number" min="100" max="100000" required value={iterations} onChange={e=>setIterations(+e.target.value)}/></label>
        <label className="field">Graine de simulation<input name="seed" type="number" min="0" max="4294967295" required defaultValue={config.seed}/></label></div>
        <button className="primary" disabled={!ready.length}>Simuler les portefeuilles sélectionnés</button>
      </fieldset>
      <WorkStatus {...worker}/>
    </form>
    {results.filter(result=>ready.some(run=>run.tickets===result.tickets)).map(({label,value},i)=><details key={i} open><summary>{results.length===1?'Résultats simulés':label} · Au moins un {pct(value.any)}</summary>
      <p>Aucun {pct(value.none)} · Plusieurs {pct(value.multiple)} · Sélections correctes par ticket {fmt(value.meanCorrect)} · Rendement simulé {value.returnRate===null?'—':pct(value.returnRate)}</p>
      <p>IC Monte-Carlo à 95 % pour au moins un ticket · {value.anyInterval.map(p=>pct(p)).join(" à ")}. Un taux nul peut refléter un événement rare et un nombre de tirages insuffisant.</p>
      <p><strong>Réussite par ticket</strong> · {value.tickets.map((n,i)=>'T'+(i+1)+' '+pct(n)+' ['+value.ticketIntervals[i].map(p=>pct(p)).join(' à ')+']').join(' · ')}</p>
      <details><summary>Seuils de bonnes sélections par ticket</summary><ul>
        {value.thresholds.map((rows,j)=><li key={j}>Ticket {j+1} · {rows.map(r=>'≥ '+r.hits+' : '+pct(r.rate)).join(' · ')}</li>)}
      </ul></details>
      <p><strong>Nombre de tickets validés</strong> · {value.distribution.map((n,i)=>i+' : '+pct(n)).join(' · ')}</p>
      <details><summary>Distribution des sélections correctes</summary><p>{value.correctDistribution.map((p,i)=>({p,i})).filter(r=>r.p>0).map(r=>r.i+" : "+pct(r.p)).join(" · ")}</p></details>
      <details><summary>Couverture des issues</summary><div className="scroll"><table><thead><tr><th>Match</th><th>Issue</th><th>Probabilité de marché</th><th>Tickets couvrants</th></tr></thead>
      <tbody>{value.coverage.map(r=><tr key={r.match.id+r.outcome}><td>{r.match.home} – {r.match.away}</td><td><Badge market={r.outcome}/></td><td>{pct(r.probability)}</td><td>{r.count}</td></tr>)}</tbody></table></div></details>
    </details>)}
  </Panel>
}
export function Lab({open}:{open:()=>void}) {
  const {matches,config,runs,observed,addRun}=useLab()
  const [selected,setSelected]=useState<number[]>([1,16,18,19,20])
  const [runIds,setRunIds]=useState<string[]>([])
  const [report,setReport]=useState<CompetitionResult>()
  const [exportError,setExportError]=useState('')
  const task=useLabWorker()
  return <>
    <Panel title="Compétition entre méthodes">
      <p className="muted">Même liste de matchs, mêmes contraintes et mêmes tirages pour toutes les méthodes. {assumption}</p>
      <div className="fields">{methods.slice(1).map((name,index)=><label className="check" key={name}>
        <input type="checkbox" checked={selected.includes(index+1)} disabled={task.progress!==undefined} onChange={e=>setSelected(e.target.checked?[...selected,index+1]:selected.filter(n=>n!==index+1))}/>{name}
      </label>)}</div>
      <div className="actions archive-actions"><button className="primary" disabled={!matches.length||!selected.length||task.progress!==undefined} onClick={()=>{
        setReport(undefined);setExportError('')
        task.run({kind:'competition',matches,config,methods:selected,formRecords:historicalFormRecords(historicalMatches,observed),trainingRecords:calibrationRecords(runs,observed)},reply=>{if('competition' in reply)setReport(reply.competition)})
      }}>Comparer les méthodes</button></div>
      <WorkStatus {...task}/>
    </Panel>
    {report && <Panel title="Portefeuilles comparés">
      {report.config.count===4 && (report.config.fixed===5 || !report.config.fixed && report.config.min===5 && report.config.max===5) &&
        <button type="button" onClick={()=>{
          try {
            const records=new Map([...Object.values(observed),...historicalMatches].map(r=>[r.match.id,r]))
            const outcomes=Object.fromEntries(report.pool.flatMap(m=>{
              const record=records.get(m.id)
              return record && (!record.status || record.status==='final')?[[m.id,record.result]]:[]
            }))
            const configurations=[...report.rows,...report.errors].map(({method})=>({
              label:methods[method],config:{...report.config,method},entry:'competition',
            }))
            const frozen=parseFrozenRegression({pool:report.pool,configurations,outcomes})
            file('reference-v141-5x4.json',JSON.stringify(frozen,null,2),'application/json')
            setExportError('')
          } catch(e) {setExportError(message(e))}
        }}>Exporter ce test figé 5 × 4</button>}
      {exportError && <p role="alert">{exportError}</p>}
      <p className="muted">Temps total {fmt(report.elapsed,0)} ms · {fmt(report.config.simulations,0)} tirages partagés</p>
      {!!report.errors.length && <ul className="alert">{report.errors.map(e=><li key={e.method}>{methods[e.method]} · {e.message}</li>)}</ul>}
      {!!report.rows.length && <div className="scroll"><table><thead><tr><th>Méthode</th><th>Au moins un</th><th>Aucun</th><th>Cotes min. / moy. / max.</th><th>Similarité</th><th>Diversité</th><th>Favoris / nuls / outsiders</th><th>Scénarios couverts</th><th>Calcul</th><th>Action</th></tr></thead><tbody>
      {report.rows.map(({method,tickets,metrics:m,simulation:s,evaluated,elapsed,algorithm,score,search,simulation})=><tr key={method}>
        <th scope="row">{methods[method]}</th><td>{pct(s.any)}</td><td>{pct(s.none)}</td><td>{fmt(m.minOdds)} / {fmt(m.odds)} / {fmt(m.maxOdds)}</td>
        <td>{pct(m.similarity)}</td><td>{pct(m.diversity)}</td><td>{m.favorites} / {m.draws} / {m.outsiders}</td><td>{m.covered}</td>
        <td>{fmt(elapsed,0)} ms · {fmt(evaluated,0)} évaluations</td><td><button onClick={()=>{addRun(tickets,{...report.config,method},{evaluated,elapsed,algorithm,score,search,simulation},undefined,{pool:report.pool,entry:'competition'});open()}}>Conserver</button></td>
      </tr>)}</tbody></table></div>}
    </Panel>}
    <AlgorithmBenchmarks/>
    <Panel title="Générations à simuler">
      {runs.some(r=>r.tickets.length) ? <div className="fields">{runs.filter(r=>r.tickets.length).map(run=><label key={run.id} className="check">
        <input type="checkbox" checked={runIds.includes(run.id)} onChange={e=>setRunIds(e.target.checked?[...runIds,run.id]:runIds.filter(id=>id!==run.id))}/>
        {stamp(run.date)} · {methods[run.config.method]} · {run.tickets.length} tickets</label>)}</div> : <Empty>Aucune génération enregistrée.</Empty>}
    </Panel>
    <SimulationPanel sources={runs} selected={runIds}/>
  </>
}
