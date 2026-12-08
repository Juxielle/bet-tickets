import { useMemo, useState } from 'react'
import { historicalMatches } from '../historical'
import { file, fmt, message, pct, stamp } from '../io'
import { auditSavedRegression, auditSizes, type RegressionBenchmark } from '../regressionAudit'
import { frozenFromRuns, parseFrozenRegression, ticketSignature, type FrozenRegression, type replayFrozenRegression } from '../regressionReplay'
import { useLab } from '../store'
import { Panel } from '../ui'
import { useLabWorker } from '../useLabWorker'

type ExactReport=ReturnType<typeof replayFrozenRegression>
const cell=(n?:number)=>n===undefined?'—':fmt(n,2)
const hits=(m:{exactPicks:number;dcPicks:number;exactHits?:number;dcHits?:number},key:'exact'|'dc')=>
  (m[key==='exact'?'exactHits':'dcHits'] ?? '—')+'/'+m[key==='exact'?'exactPicks':'dcPicks']

function AuditDetails({metrics}:{metrics:NonNullable<ExactReport[number]['metrics']>}) {
  return <>
    <p>Tickets évalués {metrics.hits?.length ?? 0} · Scores {metrics.hits?.join(' / ') ?? 'en attente'} · Marchés admissibles par match {fmt(metrics.poolAvailable,2)}
      {' · Couverture '+pct(metrics.marketCoverage)+' · Top 2 '+pct(metrics.top2)+' · Similarité '+pct(metrics.similarity)}</p>
    {!!metrics.issues.length && <ul>{metrics.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>}
    {!!metrics.losses?.length && metrics.perfectTickets===0 && <div className="scroll"><table><thead><tr><th>Meilleur ticket et match</th><th>Joué / réel</th>
      <th>P(réel)</th><th>DC admissible</th><th>Couverture réelle</th><th>Diagnostic</th></tr></thead>
      <tbody>{metrics.losses.map(e=><tr key={e.position}><td>T{(metrics.bestIndex ?? 0)+1} · {e.label}</td><td>{e.pick} / {e.actual}</td>
        <td>{pct(e.probability)}</td><td>{e.dc?e.dc+' · '+pct(e.dcProbability!):'—'}</td><td>{e.covered}/{e.exposure}</td>
        <td>{e.classification}{e.signals.filter(x=>x!==e.classification).map(x=>' · '+x)}</td></tr>)}</tbody>
    </table></div>}
  </>
}

export function RegressionPanel() {
  const {runs,observed}=useLab()
  const task=useLabWorker()
  const [report,setReport]=useState<RegressionBenchmark>()
  const [exact,setExact]=useState<ExactReport>()
  const [dataset,setDataset]=useState<FrozenRegression>()
  const [error,setError]=useState('')
  const [size,setSize]=useState(5)
  const [period,setPeriod]=useState('Test')
  const [group,setGroup]=useState('Versions')
  const [model,setModel]=useState('Current')
  const [date,setDate]=useState('')
  const [showSaved,setShowSaved]=useState(false)
  const [ids,setIds]=useState<string[]>([])
  const records=useMemo(()=>[...new Map([...Object.values(observed),...historicalMatches].map(r=>[r.match.id,r])).values()],[observed])
  const candidates=useMemo(()=>runs.filter(r=>r.tickets.length===4 && r.tickets.every(t=>t.picks.length===5)),[runs])
  const saved=useMemo(()=>showSaved?auditSavedRegression(candidates,records):[],[candidates,records,showSaved])
  const lines=report?.summary.filter(r=>r.period===period && r.size===size && r.group===group) ?? []
  const dates=report?.folds.filter(f=>f.period===period && f.size===size) ?? []
  const fold=dates.find(f=>f.date===date) ?? dates[0]
  const arms=fold?.rows.filter(a=>a.group===group) ?? []
  const highlighted=arms.find(a=>a.label===model) ?? arms[0]
  const selected=candidates.filter(r=>ids.includes(r.id))
  function prepareSaved() {
    const outcomes=Object.fromEntries(records.flatMap(r=>!r.status || r.status==='final'?[[r.match.id,r.result] as const]:[]))
    return frozenFromRuns(selected,outcomes)
  }
  function replay(input:FrozenRegression) {
    setDataset(input);setError('');setExact(undefined)
    task.run({kind:'regressionReplay',input},reply=>{if('regressionReplay' in reply)setExact(reply.regressionReplay)})
  }
  function exportSaved() {
    try {
      file('reference-v141-5x4.json',JSON.stringify(prepareSaved(),null,2),'application/json')
      setError('')
    } catch(e){setError(message(e))}
  }
  return <Panel title="V14.1 · Audit de régression">
    <p>Le cas de référence utilise cinq matchs et quatre tickets. Le benchmark historique et les rejeux de vos données sont affichés séparément.</p>
    <div className="actions">
      <button type="button" disabled={task.progress!==undefined} onClick={()=>task.run({kind:'regressionAudit',records:historicalMatches},reply=>{
        if('regressionAudit' in reply)setReport(reply.regressionAudit)
      })}>Rejouer les archives</button>
      <label className="field">Importer un test figé 5 × 4
        <input type="file" accept=".json,application/json" disabled={task.progress!==undefined} onChange={async e=>{
          const file=e.currentTarget.files?.[0]
          e.currentTarget.value=''
          if(!file) return
          try {replay(parseFrozenRegression(JSON.parse(await file.text())))} catch(error){setError(message(error))}
        }}/>
      </label>
    </div>
    {task.progress!==undefined && <div className="actions"><progress max={1} value={task.progress} aria-label="Progression V14.1"/>
      <button type="button" onClick={task.cancel}>Annuler</button></div>}
    {(error || task.error) && <p role="alert">{error || task.error}</p>}
    <details onToggle={e=>setShowSaved(e.currentTarget.open)}><summary>Vérifier vos tickets enregistrés de 5 matchs</summary>
      {showSaved && (saved.length?<>
        <p>Les anciens tickets peuvent être évalués avec les résultats disponibles. Le rejeu demande le pool complet et les réglages d’origine, enregistrés à la génération.</p>
        <ul>{saved.map(r=><li key={r.id}>
          <label className="check"><input type="checkbox" disabled={!r.exactInput} checked={ids.includes(r.id)} onChange={e=>
            setIds(e.target.checked?[...ids,r.id]:ids.filter(id=>id!==r.id))}/>
            {stamp(r.date)} · {r.label} · {r.saved.metrics?.hits?.join(' / ') ?? 'résultats incomplets'}{!r.exactInput && ' · données de rejeu incomplètes'}
          </label>
          {r.saved.error && <p>{r.saved.error}</p>}
          {r.saved.metrics && <details><summary>Détail</summary><AuditDetails metrics={r.saved.metrics}/></details>}
        </li>)}</ul>
        <div className="actions">
          <button type="button" disabled={!selected.length || task.progress!==undefined} onClick={()=>{try {replay(prepareSaved())} catch(e){setError(message(e))}}}>Rejouer les générations sélectionnées</button>
          <button type="button" disabled={!selected.length} onClick={exportSaved}>Exporter le test figé</button>
        </div>
      </>:<p>Aucune génération 5 × 4 enregistrée.</p>)}
    </details>
    {exact && <section><h3>Rejeu du test figé</h3><p>{dataset?.pool.length} matchs · {dataset?.configurations.length} modèles</p>
      {exact.map(row=>{
        const original=selected.find(r=>row.label.endsWith(r.id))
        return <details key={row.label} open><summary>{row.label} · {row.metrics?.hits?.join(' / ') ?? row.error}</summary>
          {original && row.signature && <p>{ticketSignature(original.tickets)===row.signature?'Sélections et cotes identiques au portefeuille enregistré.':'Le rejeu produit des sélections, des prix ou des probabilités différents.'}</p>}
          {row.metrics && <AuditDetails metrics={row.metrics}/>}
        </details>
      })}
    </section>}
    {report && <>
      <h3>Archives par longueur de ticket</h3>
      <div className="fields">
        <label className="field">Matchs par ticket<select value={size} onChange={e=>setSize(+e.target.value)}>{auditSizes.map(n=><option key={n}>{n}</option>)}</select></label>
        <label className="field">Période<select value={period} onChange={e=>setPeriod(e.target.value)}><option>Test</option><option>Entraînement</option></select></label>
        <label className="field">Comparaison<select value={group} onChange={e=>setGroup(e.target.value)}>
          {['Versions','Ablations','Méthodes'].map(x=><option key={x}>{x}</option>)}</select></label>
      </div>
      <p>Les seuils de portefeuille affichent le taux observé puis la probabilité du modèle. Les 20 méthodes sont comparées à la longueur de référence.</p>
      {lines.length>0 && <div className="scroll"><table><thead><tr><th>Modèle</th><th>Journées</th><th>Parfaits</th><th>Max / meilleur moyen</th><th>Moyenne tickets</th>
        {size===5 && <><th>4/5</th><th>3/5</th></>}<th>P(un ticket)</th><th>Au moins un parfait</th><th>≥90 %</th><th>≥80 %</th>
        <th>Top 2</th><th>Similarité</th><th>1X2</th><th>DC</th><th>Marchés admissibles</th></tr></thead><tbody>
        {lines.map(r=><tr key={r.label}><td>{r.label}</td><td>{r.dates}</td><td>{r.perfectTickets}</td><td>{r.best} / {cell(r.meanBest)}</td><td>{cell(r.meanHits)}</td>
          {size===5 && <><td>{r.n4}</td><td>{r.n3}</td></>}<td>{pct(r.one)}</td>
          {r.observed.map((n,i)=><td key={i}>{pct(n)} / {pct(r.modeled[i])}</td>)}<td>{pct(r.top2)}</td><td>{pct(r.similarity)}</td>
          <td>{hits(r,'exact')}</td><td>{hits(r,'dc')}</td><td>{fmt(r.available,2)}</td></tr>)}
      </tbody></table></div>}
      {!!fold && !!arms.length && <>
        <div className="fields">
          <label className="field">Journée<select value={fold.date} onChange={e=>setDate(e.target.value)}>{dates.map(f=><option key={f.date}>{f.date}</option>)}</select></label>
          <label className="field">Modèle détaillé<select value={highlighted?.label ?? ''} onChange={e=>setModel(e.target.value)}>{arms.map(a=><option key={a.label}>{a.label}</option>)}</select></label>
        </div>
        <p>{fold.pool} matchs simultanés · Recovery a retenu {fold.source} sur l’entraînement disponible.</p>
        {arms.filter(r=>r.error).map(r=><p key={r.label} className="muted">{r.label} · {r.error}</p>)}
        {highlighted?.metrics && <AuditDetails metrics={highlighted.metrics}/>}
      </>}
    </>}
  </Panel>
}
