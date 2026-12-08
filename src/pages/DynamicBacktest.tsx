import { useState } from 'react'
import type { DynamicBenchmark } from '../dynamicBenchmark'
import { fmt, pct } from '../io'
import { Panel } from '../ui'

type Results=Omit<DynamicBenchmark,'historical'>
const grids=[[4,4],[5,4],[6,4],[10,4],[10,6],[20,4]]
function ratio(n:number,total:number) {return total?n+'/'+total:'—'}

export default function DynamicBacktest() {
  const [data,setData]=useState<Results>()
  const [error,setError]=useState('')
  const [grid,setGrid]=useState(1)
  const [budget,setBudget]=useState(400)
  const [length,count]=grids[grid]
  const rows=data?.fixed.filter(r=>r.length===length && r.count===count && data.testDays.includes(r.day)) ?? []
  const grouped=[...new Set(rows.map(r=>r.model))].map(model=>({model,days:rows.filter(r=>r.model===model)}))
  const automatic=data?.automatic.filter(r=>r.budget===budget && (!r.objective || r.objective==='Équilibre') && data.testDays.includes(r.day)) ?? []
  return <Panel title="V15 · Backtest à budget commun">
    {!data && <button type="button" onClick={()=>import('../dynamic-results.json').then(({default:report})=>setData(report as Results),
      ()=>setError('Impossible de charger les résultats V15.'))}>Afficher les résultats V15</button>}
    {error && <p role="alert">{error}</p>}
    {data && <>
      <p>{data.testDays.length} journées hors échantillon · Pool simultané de {Math.min(...data.pools.map(p=>p.count))} à {Math.max(...data.pools.map(p=>p.count))} matchs.</p>
      <label className="field">Configuration fixe<select value={grid} onChange={e=>setGrid(+e.target.value)}>
        {grids.map(([n,c],i)=><option key={i} value={i}>{n} matchs × {c} tickets</option>)}</select></label>
      <div className="scroll"><table><thead><tr><th>Modèle</th><th>Parfait</th><th>90 %+</th><th>80 %+</th><th>Meilleur moyen</th><th>1X2 exact</th><th>DC couverte</th></tr></thead>
        <tbody>{grouped.map(({model,days})=>{
          const results=days.flatMap(r=>r.score?[r.score]:[])
          const sum=(key:'perfect'|'high'|'near'|'best'|'exact'|'dc'|'exactPicks'|'dcPicks')=>results.reduce((s,r)=>s+r[key],0)
          return <tr key={model}><th>{model}</th><td>{ratio(sum('perfect'),results.length)}</td>
            <td>{ratio(sum('high'),results.length)}</td><td>{ratio(sum('near'),results.length)}</td>
            <td>{results.length?fmt(sum('best')/results.length,2):'—'}</td><td>{ratio(sum('exact'),sum('exactPicks'))}</td>
            <td>{ratio(sum('dc'),sum('dcPicks'))}</td></tr>
        })}</tbody>
      </table></div>
      <label className="field">Budget automatique<select value={budget} onChange={e=>setBudget(+e.target.value)}>
        {[200,400,600].map(n=><option key={n}>{n}</option>)}</select></label>
      <div className="scroll"><table><thead><tr><th>Journée</th><th>Comparateur</th><th>Modèle choisi</th><th>Matchs × tickets</th><th>Parfait estimé</th><th>Meilleur observé</th><th>Engagé</th></tr></thead>
        <tbody>{automatic.map(r=><tr key={r.day+r.model}><td>{r.day}</td><td>{r.model}</td><td>{r.selected ?? '—'}</td>
          <td>{r.length} × {r.count}</td><td>{r.forecast===undefined?'—':pct(r.forecast)}</td>
          <td>{r.score?r.score.best+'/'+r.length:r.error ?? '—'}</td><td>{r.score?fmt(r.score.stake):'—'}</td></tr>)}</tbody>
      </table></div>
      <p className="muted">Même budget et mise unitaire de 100 pour chaque comparaison. Le comparateur automatique Current garde ce modèle et recherche lui aussi la longueur et le nombre de tickets.</p>
    </>}
  </Panel>
}
