import { useState } from 'react'
import { calibrationRecords } from '../predictionAudit'
import { fmt, pct } from '../io'
import { useLab } from '../store'
import { Panel } from '../ui'
import { useLabWorker } from '../useLabWorker'
import type { benchmarkExactValidation } from '../exactHitValidation'

type Validation=ReturnType<typeof benchmarkExactValidation>
const rate=(n:number)=>fmt(n*100,2)+' %'

export function ExactValidationPanel() {
  const {runs,observed}=useLab()
  const worker=useLabWorker()
  const [report,setReport]=useState<Validation>()
  const [period,setPeriod]=useState('Test')
  const [index,setIndex]=useState(0)
  const [arm,setArm]=useState(3)
  const successful=report?.folds.filter(f=>f.period===period && f.comparisons) ?? []
  const fold=successful[index]
  const row=fold?.comparisons?.[arm]
  const leyton=report?.leyton
  return <Panel title="V8.1 · Validation des 20/20">
    <p>Fenêtres de 20 matchs à cotes pré-match. Les fenêtres qui partagent une journée restent dans la même période. Les intervalles à 95 % regroupent les fenêtres par journée et tiennent compte de leurs recouvrements.</p>
    <button disabled={worker.progress!==undefined} onClick={()=>{
      setReport(undefined)
      setIndex(0)
      worker.run({kind:'exactValidation',records:calibrationRecords(runs,observed)},reply=>{
        if('exactValidation' in reply) setReport(reply.exactValidation)
      })
    }}>Lancer la validation V8.1</button>
    {worker.progress!==undefined && <div className="actions"><progress aria-label="Progression V8.1" max={1} value={worker.progress}/><button onClick={worker.cancel}>Annuler</button></div>}
    {worker.error && <p role="alert">{worker.error}</p>}
    {report && <>
      <p>{report.dates} journées admissibles · {report.folds.filter(f=>f.comparisons).length}/{report.folds.length} exécutions · {report.candidateBudget} candidats au maximum par raffinement.</p>
      <label className="field">Période<select value={period} onChange={e=>{setPeriod(e.target.value);setIndex(0)}}>
        <option>Test</option><option>Validation</option></select></label>
      <div className="scroll"><table><thead><tr><th>Tickets</th><th>Réglage</th><th>Stratégie</th><th>Fenêtres / dates</th>
        {[20,19,18,17,16].map(n=><th key={n}>≥{n} · réel / modèle</th>)}
        <th>Max. moyen</th><th>Hits moyens</th><th>Similarité / taille effective</th><th>Swaps / évaluations</th>
      </tr></thead><tbody>{report.summary.filter(r=>r.period===period).map(r=><tr key={r.count+r.arm+String(r.stress)}>
        <td>{r.count}</td><td>{r.stress?'Perturbé':'Standard'}</td><th>{r.arm}</th><td>{r.windows} / {r.dates}</td>
        {r.thresholds.map(t=><td key={t.hits}>{rate(t.observed.value)} / {rate(t.model)}
          {t.hits>=18 && <small>IC {pct(t.observed.lower)} à {pct(t.observed.upper)} · Δ vs V7 {rate(t.difference.value)} ({pct(t.difference.lower)} à {pct(t.difference.upper)})</small>}</td>)}
        <td>{fmt(r.meanMax,2)}</td><td>{fmt(r.meanHits,2)}</td><td>{pct(r.similarity)} / {fmt(r.effective,2)}</td><td>{r.swaps} / {r.evaluations}</td>
      </tr>)}</tbody></table></div>
      <details><summary>Calibration et contribution des doubles chances</summary>
        <p>Le contrefactuel remplace chaque double chance par le favori 1X2 du match, à ticket et autres sélections identiques.</p>
        <div className="scroll"><table><thead><tr><th>Tickets / stratégie</th><th>Brier 20 / 19+ / 18+</th><th>Seuils gagnés 20 / 19+ / 18+</th><th>Seuils perdus</th><th>Erreurs évitées / ajoutées</th></tr></thead>
          <tbody>{report.summary.filter(r=>r.period===period && !r.stress).map(r=><tr key={r.count+r.arm}><th>{r.count} · {r.arm}</th>
            <td>{r.thresholds.slice(0,3).map(t=>fmt(t.brier,4)).join(' / ')}</td><td>{r.dc.map(t=>t.helped).join(' / ')}</td>
            <td>{r.dc.map(t=>t.hurt).join(' / ')}</td><td>{r.errorsAvoided} / {r.errorsAdded}</td></tr>)}</tbody></table></div>
      </details>
      <details><summary>Robustesse · comparaison sur les mêmes fenêtres d’ancrage</summary>
        <ul>{[false,true].flatMap(stress=>['V7','V8','V8.1'].map(name=>{
          const rows=successful.filter(f=>f.count===6 && f.offset===0 && f.stress===stress)
          const best=rows.map(r=>r.comparisons!.find(c=>c.arm===name)!.best)
          return <li key={String(stress)+name}>{stress?'Perturbé':'Standard'} · {name} · {rows.length} fenêtres · {best.length?[20,19,18].map(n=>best.filter(v=>v>=n).length+'/'+best.length).join(' / '):'—'}</li>
        }))}</ul>
      </details>
      {report.folds.some(f=>f.error) && <details><summary>Fenêtres non calculées</summary><ul>{report.folds.filter(f=>f.error).map(f=><li key={f.date+f.count+f.offset+String(f.stress)}>{f.date} · {f.count} tickets · {f.error}</li>)}</ul></details>}
      <details><summary>Composition des tickets de 17 à 20 hits</summary>
        <p>Sur les fenêtres standards à six tickets de la période sélectionnée.</p>
        <ul>{[20,19,18,17].flatMap((hits,i)=>['V7','V8','V8.1'].map(name=>{
          const profiles=successful.filter(f=>f.count===6 && !f.stress)
            .flatMap(f=>f.comparisons?.filter(r=>r.arm===name).map(r=>r.profiles[i]) ?? [])
          const count=profiles.reduce((sum,r)=>sum+r.count,0)
          return <li key={hits+name}>{name} · {hits}/20 · {count} tickets{count>0 && ' · '+fmt(profiles.reduce((sum,r)=>sum+r.doubles,0)/count,2)+' doubles par ticket en moyenne'}</li>
        }))}</ul>
      </details>
      {row && <>
        <label className="field">Fenêtre<select value={index} onChange={e=>setIndex(Number(e.target.value))}>
          {successful.map((f,i)=><option key={i} value={i}>{f.date} · {f.count} tickets · décalage {f.offset}{f.stress?' · perturbé':''}</option>)}
        </select></label>
        <label className="field">Stratégie<select value={arm} onChange={e=>setArm(Number(e.target.value))}>
          {fold.comparisons?.map((r,i)=><option key={r.arm} value={i}>{r.arm}</option>)}
        </select></label>
        <p>Meilleur ticket {row.best}/20 · Moyenne {fmt(row.meanHits,2)} · {row.histogram.map((n,i)=>n+' à '+(20-i)+'/20').join(' · ')}.</p>
        {row.perfectTickets.map(t=><details key={t.ticket}><summary>20/20 · Ticket {t.ticket} · {t.variants} variantes</summary>
          <div className="scroll"><table><thead><tr><th>Match</th><th>Sélection</th><th>P(sélection)</th><th>Incertitude</th><th>Issue réelle</th><th>Couverture 1 / X / 2</th></tr></thead>
            <tbody>{t.matches.map(m=><tr key={m.match.id}><th>{m.match.home} – {m.match.away}</th><td>{m.market}</td><td>{pct(m.probability)}</td>
              <td>{pct(m.uncertainty)}</td><td>{m.result}</td><td>{m.alternatives.map(a=>a.count+' ('+pct(a.probability)+')').join(' / ')}</td>
            </tr>)}</tbody></table></div>
        </details>)}
        <details><summary>Matchs manqués par les meilleurs tickets et valeurs marginales testées</summary>
          <ul>{row.bottlenecks.map(r=><li key={r.match.id}>{r.match.home} – {r.match.away} · fréquence {pct(r.frequency)} · score {fmt(r.score,3)} · criticité {rate(r.critical)}</li>)}</ul>
          <ul>{[...row.marginal].sort((a,b)=>b.delta-a.delta).map(r=><li key={r.matchId+r.outcome}>{r.matchId} · issue {r.outcome} · Δ P20 {rate(r.delta)}</li>)}</ul>
        </details>
      </>}
      <details><summary>Matchs manqués récurrents · six tickets, test</summary><ul>
        {report.bottlenecks.slice(0,20).map(r=><li key={r.match.id}>{r.match.home} – {r.match.away} · {r.windows} fenêtres avec erreur · score cumulé {fmt(r.score,2)}</li>)}
      </ul></details>
      {leyton && <details><summary>Leyton Orient – Wrexham · reproduction V8</summary>
        <p>{Object.entries(leyton.probability).map(([market,value])=>market+' '+rate(value)).join(' · ')}</p>
        <p>{leyton.selected.map((m,i)=>'T'+(i+1)+' '+m).join(' · ')}. Minimum pour couvrir le nul sur un ticket · {leyton.selected.some(m=>m.includes('X'))?0:leyton.alternatives.length?1:'aucun swap simple faisable'}.</p>
        <ul>{leyton.alternatives.map(a=><li key={a.ticket+a.to}>T{a.ticket} · {a.from} → {a.to} · Δ P20 {rate(a.delta20)} · Δ P19+ {rate(a.delta19)}</li>)}</ul>
      </details>}
    </>}
  </Panel>
}
