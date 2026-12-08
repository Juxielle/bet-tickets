import { useState } from 'react'
import type { CeilingBenchmark } from '../ceilingBenchmark'
import { fmt, pct } from '../io'

const signed = (n:number) => (n>0?'+':'')+fmt(n,3)
type CoverageFold = NonNullable<CeilingBenchmark['folds'][number]['coverage']>

export function CoverageComparison({benchmark,foldIndex}:{benchmark:CeilingBenchmark;foldIndex:number}) {
  const [selected,setSelected]=useState('')
  const fold=benchmark.folds[foldIndex]
  const coverage=fold?.coverage
  const matchId=coverage?.before.matrix.some(r => r.match.id===selected) ? selected :
    coverage?.before.matrix.find(r => r.match.home==='Oxford' && r.match.away==='Burnley')?.match.id ??
    coverage?.swaps[0]?.matchId ?? coverage?.before.matrix[0]?.match.id
  const before=coverage?.before.matrix.find(r => r.match.id===matchId)
  const after=coverage?.after.matrix.find(r => r.match.id===matchId)
  return <details>
    <summary>V7.1 · Allocation des scénarios entre les tickets</summary>
    <p>Les probabilités simulées portent sur au moins un ticket au seuil. Chaque match est tiré indépendamment et son issue est commune à tous les tickets. Les taux observés par ticket figurent dans le tableau principal.</p>
    <div className="scroll"><table><thead><tr><th>Test</th><th>Version</th><th>Séries</th><th>Couverture</th><th>Couverture des issues incertaines</th><th>Similarité</th><th>Concentration</th><th>P(80 %+)</th><th>P(90 %+)</th><th>P(100 %)</th></tr></thead>
      <tbody>{[10,20,30,40,50].flatMap(size => {
        const rows=benchmark.folds.flatMap(f => f.size===size && f.period==='Test' && f.coverage ? [f.coverage] : [])
        if (!rows.length) return <tr key={size}><td>{size}</td><td colSpan={9}>Aucune série éligible</td></tr>
        return (['before','after'] as const).map(key => {
          const average=(get:(m:CoverageFold['before'])=>number) => pct(rows.reduce((sum,r) => sum+get(r[key]),0)/rows.length)
          return <tr key={size+key}><td>{size}</td><td>{key==='before'?'V7':'V7.1'}</td><td>{rows.length}</td>
            <td>{average(r => r.coverageScore)}</td><td>{average(r => r.uncertain)}</td><td>{average(r => r.redundancy)}</td><td>{average(r => r.failureConcentration)}</td>
            {[0,1,2].map(i => <td key={i}>{average(r => r.probability[i])}</td>)}</tr>
        })
      })}</tbody></table></div>
    {coverage && before && after && <>
      <p>Effet observé des swaps · {coverage.swaps.filter(s => s.observedHitDelta>0).length} hits gagnés, {coverage.swaps.filter(s => s.observedHitDelta<0).length} perdus et {coverage.swaps.filter(s => !s.observedHitDelta).length} inchangés.</p>
      <p>{fold.date} · {fold.size} matchs · {coverage.swaps.length} swaps acceptés sur {coverage.counts.tried} essais. {coverage.counts.invalid} invalides, {coverage.counts.nonPositive} sans gain, {coverage.counts.superseded} moins avantageux. {coverage.converged?'Recherche convergée.':'Limite de balayages atteinte.'}</p>
      <details><summary>Matrice complète du portefeuille</summary>
        <div className="scroll"><table><thead><tr><th>Match</th><th>Couverture</th>{before.selections.map((_,i) => <th key={i}>Ticket {i+1} · avant → après</th>)}</tr></thead>
          <tbody>{coverage.before.matrix.map((r,i) => {
            const next=coverage.after.matrix[i]
            return <tr key={r.match.id}><th>{r.match.home} – {r.match.away}</th><td>{pct(r.probability)} → {pct(next.probability)}</td>
              {r.selections.map((market,j) => <td key={j}>{market ?? '—'} → {next.selections[j] ?? '—'}</td>)}</tr>
          })}</tbody></table></div>
      </details>
      <label className="field">Match de la série<select value={matchId} onChange={e => setSelected(e.target.value)}>
        {coverage.before.matrix.map(r => <option key={r.match.id} value={r.match.id}>{r.match.home} – {r.match.away}</option>)}
      </select></label>
      <p>{before.profile} · Stabilité {pct(before.stabilityScore)} · Incertitude {pct(before.uncertaintyScore)} · Couverture {pct(before.probability)} → {pct(after.probability)}</p>
      <div className="scroll"><table><thead><tr><th>Match</th>{before.selections.map((_,i) => <th key={i}>Ticket {i+1}</th>)}</tr></thead>
        <tbody>{[before,after].map((r,i) => <tr key={i}><th>{i?'Après':'Avant'}</th>{r.selections.map((m,j) => <td key={j}>{m ?? '—'}</td>)}</tr>)}</tbody></table></div>
      <ul>{before.outcomes.map((o,i) => <li key={o.outcome}>Issue {o.outcome} · {pct(o.probability)} · {o.count} → {after.outcomes[i].count} tickets couvrants</li>)}</ul>
      <div className="scroll"><table><thead><tr><th>Ticket</th><th>Swap</th><th>Δ hits attendus</th><th>Δ couverture</th><th>Δ couverture incertaine</th><th>Δ P(80 %+)</th><th>Δ P(90 %+)</th><th>Δ P(total)</th><th>Δ similarité</th><th>Δ score</th></tr></thead>
        <tbody>{coverage.swaps.filter(s => s.matchId===matchId).map((s,i) => <tr key={i}><td>{s.ticket}</td><td>{s.from} → {s.to}</td>
          {[s.gain.expected,s.gain.coverage,s.gain.uncertaintyCoverage,s.gain.p80,s.gain.p90,s.gain.pFull,s.gain.redundancy,s.gain.score].map((v,j) => <td key={j}>{signed(v)}</td>)}</tr>)}</tbody></table></div>
    </>}
  </details>
}
