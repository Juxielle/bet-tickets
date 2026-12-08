import { useState } from 'react'
import { fmt, pct } from '../io'
import { selectionCounts, selectionSizes, type SelectionTrace } from '../matchSelection'
import { calibrationRecords } from '../predictionAudit'
import type { SelectionBenchmark } from '../selectionBenchmark'
import { covers } from '../simulation'
import { singles } from '../types'
import { useLab } from '../store'
import { Panel } from '../ui'
import { useLabWorker } from '../useLabWorker'

export function SelectionTracePanel({trace,collapsible=false}:{trace:SelectionTrace;collapsible?:boolean}) {
  const selected=trace.rows.filter(r=>r.selected)
  return <Panel collapsible={collapsible} title="V13 · Matchs retenus et écartés">
    <p>{trace.strategy} · {selected.length} sur {trace.analyzed} analysés · Score {fmt(trace.metrics.score,4)}
      {trace.stability!==undefined && ' · Stabilité des ensembles à ±2 % '+pct(trace.stability)}</p>
    <div className="scroll"><table><thead><tr><th>Rang</th><th>Match</th><th>Classe</th><th>Qualité</th><th>1 / X / 2</th><th>Favori / Exact / DC / Alternative</th><th>Incertitude</th><th>Contribution</th><th>Meilleur échange forcé</th><th>Décision</th></tr></thead>
    {[selected,trace.rows.filter(r=>!r.selected).slice(0,5)].filter(list=>list.length).map(list=><tbody key={String(list[0].selected)}>
      <tr><th colSpan={10}>{list[0].selected?'Pourquoi ces matchs ?':'Pourquoi ces matchs ont-ils été exclus ?'}</th></tr>
      {list.map(r=><tr key={r.matchId}>
      <td>{r.rank}</td><td>{r.label}</td><td>{r.kind}</td><td>{fmt(r.quality,3)}</td>
      <td>{pct(r.probability['1'])} / {pct(r.probability.X)} / {pct(r.probability['2'])}</td>
      <td>{[r.favorite+' ('+pct(r.probability[r.favorite])+')',r.bestExact,r.bestDC && r.bestDC+' ('+pct(singles.reduce((p,outcome)=>p+(covers(r.bestDC!,outcome)?r.probability[outcome]:0),0))+')',r.alternative].filter(Boolean).join(' / ')}</td><td>{pct(r.entropy)}</td><td>{r.marginal===undefined?'—':fmt(r.marginal,4)}</td>
      <td>{r.swap?r.swap.label+' · '+fmt(r.swap.delta,4):'—'}</td><td>{r.selected?'Retenu. ':'Écarté. '}{r.reason}</td>
    </tr>)}</tbody>)}</table></div>
  </Panel>
}

export function SelectionBenchmarkPanel() {
  const {runs,observed}=useLab()
  const task=useLabWorker()
  const [report,setReport]=useState<SelectionBenchmark>()
  const [period,setPeriod]=useState('Test')
  const [size,setSize]=useState(20)
  const [count,setCount]=useState(4)
  const [group,setGroup]=useState('Stratégies')
  const [label,setLabel]=useState('Set Optimizer')
  const [date,setDate]=useState('')
  const rows=report?.summary.filter(r=>r.period===period && r.size===size && r.count===count && r.group===group) ?? []
  const folds=report?.folds.filter(f=>f.period===period && f.size===size && f.count===count) ?? []
  const fold=folds.find(f=>f.date===date) ?? folds[0]
  const arms=fold?.arms.filter(a=>a.group===group) ?? []
  const arm=arms.find(a=>a.label===label) ?? arms[0]
  const curve=report?.folds.filter(f=>f.period===period && f.count===count && f.date===fold?.date)
    .flatMap(f=>f.arms.flatMap(a=>a.label===arm?.label && a.trace?[{size:f.size,score:a.trace.metrics.score}]:[])) ?? []
  return <Panel title="V13 · Comparaison chronologique">
    <button type="button" disabled={task.progress!==undefined} onClick={()=>task.run(
      {kind:'matchSelection',records:calibrationRecords(runs,observed)},
      reply=>{if('matchSelection' in reply)setReport(reply.matchSelection)})}>Lancer le benchmark V13</button>
    {task.progress!==undefined && <div className="actions"><progress max={1} value={task.progress} aria-label="Progression V13"/><button type="button" onClick={task.cancel}>Annuler</button></div>}
    {task.error && <p role="alert">{task.error}</p>}
    {report && <>
      <p>{report.days} journées exploitables · Au plus {report.maxPool} matchs simultanés.</p>
      <div className="fields">
        <label className="field">Période<select value={period} onChange={e=>setPeriod(e.target.value)}><option>Test</option><option>Validation</option></select></label>
        <label className="field">Matchs<select value={size} onChange={e=>setSize(+e.target.value)}>{selectionSizes.map(n=><option key={n}>{n}</option>)}</select></label>
        <label className="field">Tickets<select value={count} onChange={e=>setCount(+e.target.value)}>{selectionCounts.map(n=><option key={n}>{n}</option>)}</select></label>
        <label className="field">Comparaison<select value={group} onChange={e=>setGroup(e.target.value)}>
          {['Stratégies','Références','Ablation','Forme'].map(g=><option key={g}>{g}</option>)}</select></label>
      </div>
      {rows.length ? <div className="scroll"><table><thead><tr><th>Méthode</th><th>Journées · pool</th><th>Hits attendus</th><th>Meilleur observé</th>
        {rows[0].thresholds.map((t,i)=><th key={i}>≥{t.hits}/{size} observé / modèle</th>)}
        <th>Concentration</th><th>Diversité</th><th>Tickets effectifs</th><th>Stabilité</th><th>1X2 réussis</th><th>DC réussies</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.label}><td>{r.label}</td><td>{r.dates} · {r.minPool}–{r.maxPool}</td>
          <td>{fmt(r.expected,2)}</td><td>{fmt(r.best,2)}</td>{r.thresholds.map((t,i)=><td key={i}>{pct(t.observed)} / {pct(t.model)}</td>)}
          <td>{pct(r.concentration)}</td><td>{pct(r.diversity)}</td><td>{fmt(r.effective,2)}</td><td>{r.stability===undefined?'—':pct(r.stability)}</td>
          <td>{r.exactHits}/{r.exactPicks}</td><td>{r.dcHits}/{r.dcPicks}</td></tr>)}</tbody></table></div>
        : <p className="muted">Aucune comparaison complète pour ces réglages. Les références utilisent 4 tickets. Les ablations et la forme utilisent 4 tickets de 4 ou 20 matchs.</p>}
      {fold && arms.length>0 && <div className="fields">
        <label className="field">Journée<select value={fold.date} onChange={e=>setDate(e.target.value)}>{folds.map(f=><option key={f.date}>{f.date}</option>)}</select></label>
        <label className="field">Méthode détaillée<select value={arm?.label ?? ''} onChange={e=>setLabel(e.target.value)}>{arms.map(a=><option key={a.label}>{a.label}</option>)}</select></label>
      </div>}
      {arm?.error && <p role="alert">{arm.error}</p>}
      {!!arm?.trace?.rows.length && <SelectionTracePanel trace={arm.trace}/>}
      {curve.length>1 && <details><summary>Score et variation par longueur</summary>
        <ul>{curve.map(({size,score},i)=><li key={size}>{size} matchs · {fmt(score,4)}{i>0 && ' · Variation '+fmt(score-curve[i-1].score,4)}</li>)}</ul>
      </details>}
    </>}
  </Panel>
}
