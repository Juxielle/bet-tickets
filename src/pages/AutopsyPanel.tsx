import { useMemo, useState } from 'react'
import { autopsy20, autopsyCauses, portfolioStructure } from '../autopsy20'
import type { AutopsyBenchmark } from '../autopsyBenchmark'
import type { HistoricalMatch } from '../backtesting'
import { historicalPerfect20 } from '../exactHitBenchmark'
import { fmt, pct } from '../io'
import { calibrationRecords } from '../predictionAudit'
import { methods } from '../strategies'
import { useLab } from '../store'
import { Panel } from '../ui'
import { useLabWorker } from '../useLabWorker'

const rate=(n:number)=>fmt(n*100,3)+' %'
function AutopsyDetails({audit}:{audit:ReturnType<typeof autopsy20>}) {
  if(!audit.settled) return <p>Aucun ticket à 20 matchs avec tous ses résultats.</p>
  return <>
    <p>{audit.settled} tickets évalués · meilleur score {audit.bestHits}/20
      {audit.structure && <> · similarité moyenne {pct(audit.structure.similarity)} · maximum {pct(audit.structure.maxSimilarity)} · taille effective {fmt(audit.structure.effective,2)}</>}.</p>
    <details><summary>Matrice des marchés</summary>
      <div className="scroll"><table><thead><tr><th>Match</th><th>Incertitude</th><th>Issue</th><th>P(issue)</th><th>Couvrent / manquent</th>
        {audit.matches[0]?.selections.map((_,i)=><th key={i}>T{i+1}</th>)}</tr></thead><tbody>{audit.matches.map(r=><tr key={r.match.id}>
          <th><details><summary>{r.match.home} – {r.match.away}</summary>
            <ul>{r.candidates.map(c=><li key={c.market}>{c.rank} · {c.market} · {pct(c.probability)} · cote {c.odds ?? '—'} · score {fmt(c.score,3)}</li>)}</ul>
          </details></th><td>{r.uncertainty} · {pct(r.entropy)}</td><td>{r.result}</td><td>{pct(r.probability)}</td><td>{r.covering} / {r.missing}</td>
          {r.selections.map((m,i)=><td key={i}>{m ?? '—'}</td>)}
        </tr>)}</tbody></table></div>
    </details>
    {audit.rows.filter(r=>r.hits===20).map(t=><details key={t.id}><summary>Ticket {t.id} · 20/20</summary>
      <ul>{audit.matches.flatMap(r=>{
        const market=r.selections[t.id-1]
        return market ? [<li key={r.match.id}>{r.match.home} – {r.match.away} · {market} {pct(r.probabilities[market])} · réel {r.result} {pct(r.probability)} · incertitude {pct(r.entropy)} · {r.covering} tickets couvrants</li>] : []
      })}</ul>
    </details>)}
    <details><summary>Oracle des marchés couvrants · erreurs à 18/20 et 19/20</summary>
      <ul>{audit.oracle.map(r=><li key={r.k}>Top {r.k} · {r.theoretical}/{r.total} théoriques · {r.available}/{r.total} admissibles au rang indiqué</li>)}</ul>
    </details>
    {audit.rows.filter(r=>r.hits===18 || r.hits===19).map(t=><details key={t.id}><summary>Ticket {t.id} · {t.hits}/20
      {t.best?.changes.length===20-t.hits?' · 20/20 accessible':''}</summary>
      {t.errors.map(e=>{
        const r=audit.matches.find(r=>r.match.id===e.matchId)!
        return <div key={e.matchId}>
          <p><strong>{r.match.home} – {r.match.away}</strong> · {e.market} → {r.result} · P(réel) {pct(r.probability)} · rang 1X2 {r.exactRank} · marché couvrant rang {r.coveringRank}
            {r.admittedRank>0 && ' · rang admissible '+r.admittedRank} · {r.covering} couvrent / {r.missing} manquent</p>
          <p>Alternative {e.alternative ?? '—'} · Double chance {e.double ?? '—'} · {e.tags.map(tag=>tag+' '+autopsyCauses[tag]).join(' · ')}</p>
        </div>
      })}
      {t.best ? <p>Correction rétrospective · {t.best.changes.map(c=>{
        const r=audit.matches.find(r=>r.match.id===c.id)!
        return r.match.home+' '+c.from+' → '+c.to+' ('+pct(c.probability)+')'
      }).join(' · ')} · {t.hits+t.best.changes.length}/20 · P(ticket corrigé) {rate(t.best.probability)} · coût logarithmique de cote {fmt(t.best.cost,3)} · Δ P20 portefeuille {rate(t.best.impact)}</p> : <p>Aucune substitution admissible à contraintes constantes.</p>}
    </details>)}
  </>
}

export function AutopsyPanel({records}:{records:Record<string,HistoricalMatch>}) {
  const {runs,observed}=useLab()
  const worker=useLabWorker()
  const [report,setReport]=useState<AutopsyBenchmark>()
  const [runId,setRunId]=useState('')
  const [count,setCount]=useState(6)
  const [offset,setOffset]=useState(0)
  const [version,setVersion]=useState(1)
  const run=runs.find(r=>r.id===runId)
  const saved=useMemo(()=>run && autopsy20(run.tickets,records,run.config),[run,records])
  const historic=useMemo(()=>runs.flatMap(run=>{
    const perfect=historicalPerfect20(run.tickets,records,run.config)
    if(!perfect.length) return []
    return [{run,perfect,structure:portfolioStructure(run.tickets,run.config)}]
  }),[runs,records])
  const windows=report?.folds.filter(f=>f.period==='Test' && f.count===count && f.comparisons) ?? []
  const fold=windows[offset]
  const detail=fold?.comparisons?.[version]
  return <Panel title="V9 · Autopsie des 18/20">
    <p>Les résultats réels servent à l’autopsie. Une correction accessible après match peut réduire la probabilité pré-match du portefeuille. Les catégories d’erreurs peuvent se cumuler.</p>
    <label className="field">Portefeuille enregistré<select value={runId} onChange={e=>setRunId(e.target.value)}>
      <option value="">Sélectionner un portefeuille</option>{runs.filter(r=>r.tickets.some(t=>t.picks.length===20))
        .map(r=><option key={r.id} value={r.id}>{r.date} · {r.tickets.length} tickets</option>)}
    </select></label>
    {saved && <AutopsyDetails audit={saved}/>}
    <details><summary>Anciens 20/20 enregistrés</summary>
      {historic.length===0 && <p>Aucun résultat complet à 20/20 dans les tickets enregistrés accessibles.</p>}
      {historic.map(({run,perfect,structure})=><details key={run.id}><summary>{run.date} · {perfect.length} parfait(s) · {run.tickets.length} variantes · similarité {pct(structure.similarity)}</summary>
        <p>Diversité {pct(structure.diversity)} · taille effective {fmt(structure.effective,2)}.</p>
        <details><summary>Configuration enregistrée</summary><pre>{JSON.stringify(run.config,null,2)}</pre></details>
        {perfect.map(t=><details key={t.ticket}><summary>T{t.ticket} · {methods[t.method]} · {t.doubles} doubles</summary>
          <ul>{t.matches.map(m=><li key={m.match.id}>{m.match.home} – {m.match.away} · {m.market} {pct(m.selectedProbability)} · réel {m.result} {pct(m.actualProbability)} · incertitude {pct(m.uncertainty)} · {m.covered} couvrent</li>)}</ul>
        </details>)}
      </details>)}
    </details>
    <button disabled={worker.progress!==undefined} onClick={()=>{
      setReport(undefined);setOffset(0)
      worker.run({kind:'autopsy',records:calibrationRecords(runs,observed)},reply=>{if('autopsy' in reply)setReport(reply.autopsy)})
    }}>Lancer le benchmark V9</button>
    {worker.progress!==undefined && <div className="actions"><progress max={1} value={worker.progress} aria-label="Progression V9"/><button onClick={worker.cancel}>Annuler</button></div>}
    {worker.error && <p role="alert">{worker.error}</p>}
    {report && <>
      <label className="field">Taille du portefeuille<select value={count} onChange={e=>{setCount(Number(e.target.value));setOffset(0)}}>
        <option value={6}>6 tickets</option><option value={20}>20 tickets</option></select></label>
      <div className="scroll"><table><thead><tr><th>Version</th><th>Fenêtres</th>
        {[20,19,18,17].map(n=><th key={n}>≥{n} réel / modèle</th>)}
        <th>Max / max. moyen / max. attendu</th><th>Hits moyens / médians</th><th>Distance moyenne / médiane</th><th>Similarité moyenne / max</th><th>Diversité / taille effective</th>
        <th>18 / 19 / 20 exacts</th><th>19 accessibles depuis 18</th><th>20 accessibles depuis 18 / 19</th><th>18 avec issue faible</th>
      </tr></thead><tbody>{report.summary.filter(r=>r.period==='Test' && r.count===count).map(r=><tr key={r.name}>
        <th>{r.name}</th><td>{r.windows}</td>{r.thresholds.map(t=><td key={t.hits}>{pct(t.observed)} / {rate(t.model)}</td>)}
        <td>{r.max} / {fmt(r.meanMax,2)} / {fmt(r.expectedMax,2)}</td><td>{fmt(r.mean,2)} / {fmt(r.median,2)}</td><td>{fmt(r.meanDistance,2)} / {fmt(r.medianDistance,2)}</td>
        <td>{pct(r.similarity)} / {pct(r.maxSimilarity)}</td><td>{pct(r.diversity)} / {fmt(r.effective,2)}</td><td>{r.near18} / {r.near19} / {r.perfect}</td>
        <td>{r.accessible19}</td><td>{r.accessible20} / {r.accessible19to20}</td><td>{r.low}</td>
      </tr>)}</tbody></table></div>
      <details><summary>Distribution de la distance et contribution des doubles</summary>
        <ul>{report.summary.filter(r=>r.period==='Test' && r.count===count).map(r=><li key={r.name}>{r.name} · {r.histogram.flatMap((n,i)=>n?[i+' erreur(s) : '+n]:[]).join(' · ')} · seuils 20/19+/18+ gagnés {r.dc.map(d=>d.helped).join('/')} et perdus {r.dc.map(d=>d.hurt).join('/')} face au favori 1X2</li>)}</ul>
      </details>
      {report.folds.some(f=>f.error) && <details><summary>Erreurs du benchmark</summary><ul>{report.folds.filter(f=>f.error).map(f=><li key={f.date+f.count+f.offset}>{f.date} · {f.count} · {f.error}</li>)}</ul></details>}
      {detail && <>
        <label className="field">Fenêtre de test<select value={offset} onChange={e=>setOffset(Number(e.target.value))}>{windows.map((f,i)=><option key={i} value={i}>{f.date} · décalage {f.offset} · V8 {f.comparisons?.[1].audit.bestHits}/20</option>)}</select></label>
        <label className="field">Version<select value={version} onChange={e=>setVersion(Number(e.target.value))}>{fold.comparisons?.map((v,i)=><option key={v.name} value={i}>{v.name}</option>)}</select></label>
        <AutopsyDetails audit={detail.audit}/>
      </>}
    </>}
  </Panel>
}
