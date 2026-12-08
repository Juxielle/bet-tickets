import { historicalResults } from '../historical'
import { useMemo, useState } from 'react'
import { calibrationRecords } from '../predictionAudit'
import { classifyV11, v11Miss, v11Modes, v11Portfolio, v11Sizes } from '../sizeAdaptive'
import type { V11Benchmark } from '../sizeAdaptiveBenchmark'
import type { Run } from '../types'
import { fmt, pct } from '../io'
import { useLab } from '../store'
import { useLabWorker } from '../useLabWorker'
import { Panel } from '../ui'

const labels=['100 %','90 %','80 %']
type Comparison=NonNullable<V11Benchmark['folds'][number]['comparisons']>[number]
type Matrix=ReturnType<typeof v11Portfolio>['matrix']
type MatchRow=Comparison['rows'][number]

function V11Matrix({rows,matrix}:{rows:MatchRow[];matrix:Matrix}) {
  const byId=new Map(matrix.map(row=>[row.id,row]))
  return <div className="scroll"><table><thead><tr><th>Match</th><th>Classe</th><th>Fiabilité / confiance</th><th>Écart 1–2 / incertitude</th>
    <th>Issues exactes classées</th><th>DC cotées</th><th>Issues couvertes</th>
    {matrix[0]?.selections.map((_,i)=><th key={i}>T{i+1}</th>)}</tr></thead>
    <tbody>{rows.map(row=>{
      const used=byId.get(row.id)
      return <tr key={row.id}><th>{row.label}</th><td>{row.kind}{row.pillar?' · Pilier':row.diversify?' · À diversifier':''}</td>
        <td>{pct(row.reliability)} / {pct(row.confidence)}</td><td>{pct(row.gap)} / {pct(row.uncertainty)}</td>
        <td>{row.ranked.map(r=>r.key+' '+pct(r.p)).join(' · ')}</td><td>{row.quotedDoubles}</td><td>{used?.distinct ?? 0}</td>
        {(used?.selections ?? matrix[0]?.selections.map(()=>undefined) ?? []).map((m,i)=><td key={i}>{m ?? '—'}</td>)}
      </tr>
    })}</tbody></table></div>
}

function PortfolioMetrics({metrics}:{metrics:Pick<ReturnType<typeof v11Portfolio>,'modeled'|'modeledExact'|'similarity'|'concentration'|'coverage'|'quality'|'marginal'|'fragile'|'floor'>}) {
  return <>
    <p>Probabilités modélisées d’au moins un ticket aux seuils {labels.map((label,i)=>label+' '+(metrics.modeled[i]===undefined?'—':pct(metrics.modeled[i]!))).join(' · ')}.
      {metrics.modeledExact?' Le seuil parfait est calculé exactement sous indépendance des matchs.':''}</p>
    <p>Qualité {pct(metrics.quality)} · Risque quadratique moyen {pct(metrics.fragile)} · Plancher moyen {pct(metrics.floor)} · Similarité {pct(metrics.similarity)} · Concentration des erreurs {pct(metrics.concentration)} · Couverture {pct(metrics.coverage)}.</p>
    <p>Contribution marginale à P(parfait) · {metrics.marginal.map((p,i)=>'T'+(i+1)+' '+fmt(p*100,2)+' pts').join(' · ')}</p>
  </>
}

function LosingTickets({results,size}:{results:Comparison['results'];size:number}) {
  const losses=results.filter(t=>t.misses.length)
  return losses.length ? <details><summary>Analyse des tickets perdants</summary>
    {losses.map(t=><section key={t.index}>
      <h3>Ticket {t.index} · {t.hits}/{size}</h3><ul>{t.misses.map(m=><li key={m.id}>{m.label} · {m.kind} · {m.market} → {m.result} · risque {pct(m.risk)} · classement {m.ranking.join(' / ')} · réel rang {m.actualRank} ({pct(m.actualProbability)}) · DC couvrantes {m.doubles.join(' / ') || '—'}</li>)}</ul>
    </section>)}
  </details> : null
}

export function V11SavedPortfolio({run}:{run:Run}) {
  const observed=useLab(state=>state.observed)
  const matches=useMemo(()=>[...new Map(run.tickets.flatMap(t=>t.picks.map(p=>[p.match.id,p.match] as const))).values()],[run])
  const rows=useMemo(()=>classifyV11(matches,run.config),[matches,run.config])
  const metrics=useMemo(()=>v11Portfolio(run.tickets,rows,run.config,1024),[run,rows])
  const details=rows.map(r=>({id:r.match.id,label:r.match.home+' – '+r.match.away,kind:r.kind,reliability:r.reliability,
    pillar:r.pillar,diversify:r.diversify,gap:r.analysis.gap,uncertainty:r.analysis.uncertainty,
    confidence:Math.max(...r.scenarios.map(s=>s.confidence)),quotedDoubles:r.quotedDoubles,
    ranked:[r.analysis.favorite,r.analysis.alternative,r.analysis.outsider].map(key=>({key,p:r.analysis.probability[key]}))}))
  const byId=new Map(rows.map(row=>[row.match.id,row]))
  const settled=run.tickets.flatMap((t,i)=>{
    const actual=t.picks.map(p=>historicalResults.get(p.match.id)?.result ?? observed[p.match.id]?.result)
    if(actual.some(result=>!result)) return []
    const misses=t.picks.flatMap((p,j)=>{
      const miss=v11Miss(p,actual[j]!,byId.get(p.match.id)!)
      return miss?[miss]:[]
    })
    return [{index:i+1,hits:t.picks.length-misses.length,misses}]
  })
  return <Panel collapsible title="V11 · Portefeuille généré">
    <p>{run.tickets[0].picks.length} matchs par ticket · {run.tickets.length} tickets · {v11Modes[run.config.sizeAdaptive]} · {run.optimization?.algorithm}</p>
    <PortfolioMetrics metrics={metrics}/>
    <details><summary>Fiabilité, piliers et répartition</summary><V11Matrix rows={details} matrix={metrics.matrix}/></details>
    <LosingTickets results={settled} size={run.tickets[0].picks.length}/>
  </Panel>
}

export function V11BenchmarkPanel() {
  const {runs,observed}=useLab()
  const task=useLabWorker()
  const [report,setReport]=useState<V11Benchmark>()
  const [size,setSize]=useState(4)
  const [index,setIndex]=useState(0)
  const [variant,setVariant]=useState(1)
  const windows=report?.folds.filter(f=>f.size===size && f.period==='Test' && f.comparisons) ?? []
  const comparison=windows[index]?.comparisons?.[variant]
  const summary=report?.summary.filter(r=>r.size===size && r.period==='Test') ?? []
  return <Panel title="V11 · Optimisation adaptative">
    <p>Quatre tickets par portefeuille, mêmes cotes et même ensemble de matchs par journée. Les stratégies V11 sélectionnent leur profil avec les journées antérieures admissibles. Les seuils sont arrondis au nombre entier supérieur.</p>
    <button disabled={task.progress!==undefined} onClick={()=>{
      setReport(undefined);setIndex(0)
      task.run({kind:'sizeAdaptive',records:calibrationRecords(runs,observed)},reply=>{if('sizeAdaptive' in reply)setReport(reply.sizeAdaptive)})
    }}>Lancer le backtest V11</button>
    {task.progress!==undefined && <div className="actions"><progress max={1} value={task.progress} aria-label="Progression V11"/><button onClick={task.cancel}>Annuler</button></div>}
    {task.error && <p role="alert">{task.error}</p>}
    {report && <>
      <label className="field">Matchs par ticket<select value={size} onChange={e=>{setSize(+e.target.value);setIndex(0)}}>
        {v11Sizes.map(n=><option key={n}>{n}</option>)}</select></label>
      <div className="scroll"><table><thead><tr><th>Stratégie</th><th>Dates / tickets</th><th>Hits moyens / max</th><th>Accuracy totale</th><th>1X2 exact / couverture DC</th><th>À un hit du parfait</th>
        {labels.map((label,i)=><th key={label}>≥{summary[0]?.thresholds[i].hits ?? '—'} · {label}<small>Tickets / fréquence portefeuille / modèle</small></th>)}</tr></thead>
        <tbody>{summary.map(r=><tr key={r.label}><th>{r.label}</th><td>{r.windows} / {r.tickets}</td>
          <td>{r.windows?fmt(r.mean,2)+' / '+r.best:'—'}</td><td>{r.windows?pct(r.accuracy):'—'}</td>
          <td>{r.singleAccuracy===undefined?'—':pct(r.singleAccuracy)} / {r.doubleAccuracy===undefined?'—':pct(r.doubleAccuracy)}</td><td>{r.almost}</td>
          {r.thresholds.map((t,i)=><td key={i}>{r.windows?t.tickets+' / '+pct(t.observed!)+' / '+pct(t.modeled!):'—'}</td>)}
        </tr>)}</tbody></table></div>
      {comparison && <>
        <label className="field">Fenêtre<select value={index} onChange={e=>setIndex(+e.target.value)}>
          {windows.map((f,i)=><option key={f.date} value={i}>{f.date}</option>)}</select></label>
        <label className="field">Stratégie<select value={variant} onChange={e=>setVariant(+e.target.value)}>
          {windows[index].comparisons?.map((r,i)=><option key={r.label} value={i}>{r.label}</option>)}</select></label>
        <p>{size} matchs · {comparison.results.length} tickets · {comparison.policy ?? comparison.label} · scores {comparison.results.map(t=>t.hits).join(' / ')}.</p>
        <PortfolioMetrics metrics={comparison.metrics}/>
        <details><summary>Fiabilité et répartition des scénarios</summary><V11Matrix rows={comparison.rows} matrix={comparison.metrics.matrix}/></details>
        <LosingTickets results={comparison.results} size={size}/>
      </>}
      {report.folds.some(f=>f.error) && <details><summary>Séries indisponibles</summary><ul>{report.folds.filter(f=>f.error).map(f=><li key={f.date+f.size}>{f.date} · {f.size} · {f.error}</li>)}</ul></details>}
    </>}
  </Panel>
}
