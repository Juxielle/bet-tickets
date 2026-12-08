import { useMemo, useState } from 'react'
import { fmt, pct } from '../io'
import { calibrationRecords } from '../predictionAudit'
import { gapFeatures, gapWeights, weightNames, type GapWeights } from '../perfectGap'
import { analyzePerfectGap, gapCauses, type GapDiagnosis } from '../perfectGapAnalysis'
import { gapCounts, type PerfectGapBenchmark } from '../perfectGapBenchmark'
import { useLab } from '../store'
import { markets, type Config, type Match, type Single, type Ticket } from '../types'
import { Panel } from '../ui'
import { useLabWorker } from '../useLabWorker'

type Settled=Extract<GapDiagnosis,{settled:true}>
const distance=(n?:number|null)=>n==null || !Number.isFinite(n)?'Au-delà de 3 ou impossible':String(n)

function GapErrors({diagnosis,size}:{diagnosis:Omit<Settled,'rows'>;size:number}) {
  const {best,near,perfect}=diagnosis
  const diagnostics=near.some(t=>t.index===best.index)?near:[best,...near]
  return <>
    <p>{perfect?'Ticket parfait observé':'Meilleur ticket'} · Ticket {best.index+1} · {best.hits}/{size} · Distance minimale {distance(diagnosis.distance)}</p>
    {perfect && <p>Le ticket de référence couvre chaque issue réelle. Les indicateurs de couverture et de similarité décrivent sa stratégie à l’échelle du portefeuille.</p>}
    {diagnostics.filter(t=>t.errors.length).map(t=><details key={t.index} open={t.index===best.index && !perfect}>
      <summary>Ticket {t.index+1} · {t.hits}/{size} · Correction avec les marchés joués {distance(t.portfolioDistance)} · Avec tous les marchés admissibles {distance(t.marketDistance)}</summary>
      <div className="scroll"><table><thead><tr><th>Position et match</th><th>Choisi / réel</th><th>P(réel) et rang</th><th>DC admissible</th>
        <th>Couverture réelle / Top 2 / DC</th><th>Criticité</th><th>Score de correction</th><th>Diagnostic</th></tr></thead>
        <tbody>{t.errors.map(e=><tr key={e.position}><td>{e.position} · {e.label}</td><td>{e.pick} / {e.actual}</td>
          <td>{pct(e.probability)} · #{e.rank}</td><td>{e.dc?e.dc+' · '+pct(e.dcProbability!):'—'}</td>
          <td>{e.covered} / {e.alternativeCovered} / {e.dcTickets} sur {e.exposure}</td>
          <td>{pct(e.criticality)}</td><td>{pct(e.correctionScore)}</td>
          <td>{e.primary} · {gapCauses[e.primary]}{e.causes.filter(c=>c!==e.primary).map(c=>' · '+gapCauses[c])}
            {e.replacement && ' · Candidat rétrospectif '+e.replacement}</td></tr>)}</tbody></table></div>
    </details>)}
  </>
}

function GapMatrix({rows,tickets}:{rows:GapDiagnosis['rows'];tickets:Ticket[]}) {
  return <details><summary>Matrice des scénarios et couverture Top 1, Top 2, Top 3</summary>
    <p className="muted">Les colonnes Top 1 à Top 3 indiquent combien de tickets couvrent chacune des trois issues classées par probabilité. Les colonnes 1 à 12 comptent les marchés effectivement joués.</p>
    <div className="scroll"><table><thead><tr><th>Match</th>{tickets.map((t,i)=><th key={i}>T{i+1}</th>)}
      {markets.map(m=><th key={m}>{m}</th>)}<th>Top 1</th><th>Top 2</th><th>Top 3</th><th>Criticité</th><th>Gap</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.match.id}><th scope="row">{r.match.home} – {r.match.away}</th>
        {tickets.map((t,i)=><td key={i}>{t.picks.find(p=>p.match.id===r.match.id)?.market ?? '—'}</td>)}
        {markets.map(m=><td key={m}>{r.counts[m]}</td>)}
        {r.hitCounts.map((n,i)=><td key={i}>{r.ranked[i]} · {n}/{r.exposure}</td>)}
        <td>{pct(r.criticality)}</td><td>{pct(r.missing)}</td></tr>)}</tbody>
    </table></div>
  </details>
}

export function SavedPerfectGap({tickets,outcomes,config,pool}:{tickets:Ticket[];outcomes:ReadonlyMap<string,Single>;config:Config;pool:Match[]}) {
  const [threshold,setThreshold]=useState(15)
  const size=tickets[0]?.picks.length ?? 0
  const diagnosis=useMemo(()=>size && tickets.every(t=>t.picks.length===size)?
    analyzePerfectGap(tickets,outcomes,{...config,fixed:size},pool,threshold/100):undefined,[tickets,outcomes,config,pool,size,threshold])
  if(!diagnosis) return null
  return <Panel title="V14 · Diagnostic du portefeuille">
    <p>Parfait modélisé {pct(diagnosis.metrics.perfect)} · Top 2 {pct(diagnosis.metrics.top2)} · Gap {pct(diagnosis.metrics.gap)}</p>
    <label className="field">Seuil de prédiction difficile (%)<input type="number" min={0} max={100} step={1} value={threshold}
      onChange={e=>setThreshold(Math.min(100,Math.max(0,+e.target.value)))}/></label>
    {diagnosis.settled?<GapErrors diagnosis={diagnosis} size={size}/>:<p>Le diagnostic rétrospectif attend tous les résultats du portefeuille.</p>}
    <GapMatrix rows={diagnosis.rows} tickets={tickets}/>
  </Panel>
}

export function PerfectGapBenchmarkPanel() {
  const {runs,observed}=useLab()
  const task=useLabWorker()
  const [report,setReport]=useState<PerfectGapBenchmark>()
  const [weights,setWeights]=useState<GapWeights>(gapWeights)
  const [threshold,setThreshold]=useState(15)
  const [period,setPeriod]=useState('Test')
  const [size,setSize]=useState(10)
  const [count,setCount]=useState(4)
  const [group,setGroup]=useState('Modèles')
  const [date,setDate]=useState('')
  const [model,setModel]=useState('Current')
  const rows=report?.summary.filter(r=>r.period===period && r.size===size && r.count===count && r.group===group) ?? []
  const folds=report?.folds.filter(f=>f.period===period && f.size===size && f.count===count) ?? []
  const fold=folds.find(f=>f.date===date) ?? folds[0]
  const arms=fold?.arms.filter(a=>a.group===group) ?? []
  const arm=arms.find(a=>a.model===model) ?? arms[0]
  return <Panel title="V14 · Perfect Ticket Gap Analyzer">
    <details><summary>Poids du moteur expérimental</summary><div className="fields">
      {weightNames.map(name=><label className="field" key={name}>{name}
        <input type="number" min={name==='perfect'?1:0} max={name==='perfect'?10:1} step={.01} value={weights[name]}
          onChange={e=>setWeights({...weights,[name]:Math.min(name==='perfect'?10:1,Math.max(name==='perfect'?1:0,+e.target.value))})}/>
      </label>)}
      <label className="field">Seuil de prédiction difficile (%)<input type="number" min={0} max={100} value={threshold}
        onChange={e=>setThreshold(Math.min(100,Math.max(0,+e.target.value)))}/></label>
    </div></details>
    <button type="button" disabled={task.progress!==undefined} onClick={()=>task.run({kind:'perfectGap',
      records:calibrationRecords(runs,observed),weights,threshold:threshold/100},
      result=>{if('perfectGap' in result)setReport(result.perfectGap)})}>Lancer le benchmark V14</button>
    {task.progress!==undefined && <div className="actions"><progress max={1} value={task.progress} aria-label="Progression V14"/>
      <button type="button" onClick={task.cancel}>Annuler</button></div>}
    {task.error && <p role="alert">{task.error}</p>}
    {report && <>
      <p>Pool simultané maximal · {report.maxPool} matchs. Chaque seuil affiche le taux observé puis le taux modélisé.</p>
      <div className="fields">
        <label className="field">Période<select value={period} onChange={e=>setPeriod(e.target.value)}><option>Test</option><option>Validation</option></select></label>
        <label className="field">Matchs<select value={size} onChange={e=>{setSize(+e.target.value);setCount(4);setGroup('Modèles')}}>
          {[8,10,12].map(n=><option key={n}>{n}</option>)}</select></label>
        <label className="field">Tickets<select value={count} onChange={e=>setCount(+e.target.value)}>
          {(size===10?gapCounts:[4]).map(n=><option key={n}>{n}</option>)}</select></label>
        <label className="field">Comparaison<select value={group} onChange={e=>setGroup(e.target.value)}>
          {(size===10?['Modèles','Ablations','Allocations','Transferts']:['Modèles']).map(g=><option key={g}>{g}</option>)}</select></label>
      </div>
      {rows.length>0 && <div className="scroll"><table><thead><tr><th>Modèle</th><th>Jours</th>
        {rows[0].thresholds.map(t=><th key={t.hits}>≥{t.hits}/{size}</th>)}
        <th>Meilleur moyen</th><th>Distances par jour</th><th>Part à une erreur</th><th>Top 2</th><th>DC</th><th>Gap</th><th>Similarité</th><th>Profil gagnant</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.model}><td>{r.model}</td><td>{r.dates}</td>
          {r.thresholds.map(t=><td key={t.hits}>{pct(t.observed)} / {pct(t.modeled)}</td>)}
          <td>{fmt(r.best,2)}</td><td>{r.distances.map(distance).join(' · ')}</td><td>{pct(r.lastMatch)}</td>
          <td>{pct(r.top2)}</td><td>{pct(r.dc)}</td><td>{pct(r.gap)}</td><td>{pct(r.similarity)}</td><td>{r.patternScore===undefined?'—':pct(r.patternScore)}</td></tr>)}</tbody>
      </table></div>}
      {fold && arms.length>0 && <>
        <div className="fields">
          <label className="field">Journée<select value={fold.date} onChange={e=>setDate(e.target.value)}>{folds.map(f=><option key={f.date}>{f.date}</option>)}</select></label>
          <label className="field">Diagnostic du modèle<select value={arm?.model ?? ''} onChange={e=>setModel(e.target.value)}>{arms.map(a=><option key={a.model}>{a.model}</option>)}</select></label>
        </div>
        <details><summary>Profil gagnant sur les journées antérieures</summary>
          <p>{fold.patterns.winners} portefeuilles parfaits · {fold.patterns.others} portefeuilles sans ticket parfait.</p>
          <ul>{gapFeatures.map(f=><li key={f}>{f} · {fmt(100*fold.patterns.deltas[f],2)} points</li>)}</ul>
        </details>
        {arm?.error && <p role="alert">{arm.error}</p>}
        {arm?.diagnosis && <GapErrors diagnosis={arm.diagnosis} size={size}/>}
        {arm?.rows && arm.tickets && <GapMatrix rows={arm.rows} tickets={arm.tickets}/>}
      </>}
    </>}
  </Panel>
}
