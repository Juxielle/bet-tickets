import { FormDetails } from './TeamFormPanel'
import { useState } from 'react'
import { calibrationRecords } from '../predictionAudit'
import { useLab } from '../store'
import { useLabWorker } from '../useLabWorker'
import type { WalkForwardResult } from '../walkForward'
import { fmt,pct } from '../io'
import { Panel } from '../ui'

export function WalkForwardPanel() {
  const {runs,observed}=useLab()
  const task=useLabWorker()
  const [result,setResult]=useState<WalkForwardResult>()
  return <Panel title="Walk-forward · V2 et V3">
    <p>Les paramètres de comparaison sont figés à l’avance. À chaque date, les profils comparables sont estimés sur les dates antérieures, puis les deux moteurs sont évalués sur la même cohorte de coups d’envoi. Les probabilités de marché alimentent les deux moteurs.</p>
    <button className="primary" disabled={task.progress!==undefined} onClick={()=>{
      setResult(undefined)
      task.run({kind:'walkForward',records:calibrationRecords(runs,observed)},reply=>{if('walkForward' in reply)setResult(reply.walkForward)})
    }}>Comparer V2 et V3</button>
    {task.progress!==undefined && <div className="actions"><progress aria-label="Progression du walk-forward" max={1} value={task.progress}/><span>{pct(task.progress)}</span><button onClick={task.cancel}>Annuler</button></div>}
    {task.error && <p className="alert" role="alert">{task.error}</p>}
    {result && <>
      <div className="scroll"><table><thead><tr><th>Longueur</th><th>Dates communes</th><th>Moteur</th><th>Tickets</th><th>Expected Hits</th><th>Moyenne</th><th>Médiane</th><th>Min. / max.</th><th>Seuils atteints</th><th>IC écart de moyenne</th></tr></thead>
      <tbody>{result.summary.flatMap(row=>row.old && row.next ? ([['V2',row.old],['V3',row.next]] as const).map(([label,s])=><tr key={row.size+label}>
        <td>{row.size}</td><td>{row.periods}</td><td>{label}</td><td>{s.n}</td><td>{fmt(s.expected)}</td><td>{fmt(s.mean)}</td><td>{fmt(s.median)}</td><td>{s.min} / {s.max}</td>
        <td>{s.thresholds.map(t=>'≥ '+t.hits+' : '+t.n+'/'+s.n+' ('+pct(t.n/s.n)+')').join(' · ')}</td>
        <td>{row.interval ? row.interval.map(n=>fmt(n)).join(' à ') : 'Échantillon insuffisant'}</td>
      </tr>) : [<tr key={row.size}><td>{row.size}</td><td>{row.periods}</td><td colSpan={8}>Cohorte commune indisponible</td></tr>])}</tbody></table></div>
      <details><summary>Détail des fenêtres chronologiques</summary>
        {result.folds.map(fold=><section key={fold.date} className="ticket-settings">
          <h3>{fold.date} · {fold.count} matchs testés</h3>
          <p>{fold.training} matchs antérieurs · {fold.learnedProfiles} profils exploitables · Marché 1X2 Brier {fmt(fold.market.brier,4)} · Log loss {fmt(fold.market.logLoss,4)} · Accuracy {pct(fold.market.accuracy)}</p>
          <details><summary>V10 · Forme connue avant la journée testée</summary>
            {fold.forms.map(form=><details key={form.matchId}><summary>{form.home.team} – {form.away.team}</summary><FormDetails form={form}/></details>)}
          </details>
          <ul>{fold.rows.map(row=><li key={row.size}>{row.size} matchs · {row.old && row.next
            ? 'V2 : '+fmt(row.old.mean)+' correctes sur '+row.size+' · '+pct(row.old.accuracy)+' · Brier '+fmt(row.old.brier,4)+' · Log loss '+fmt(row.old.logLoss,4)
             +' | V3 : '+fmt(row.next.mean)+' correctes sur '+row.size+' · '+pct(row.next.accuracy)+' · Brier '+fmt(row.next.brier,4)+' · Log loss '+fmt(row.next.logLoss,4)
            : row.error}</li>)}</ul>
        </section>)}
        <p className="muted">Les scores 1X2 sont multiclasses. Les scores des tickets sont binaires sur les marchés sélectionnés et peuvent porter sur des sélections différentes.</p>
      </details>
    </>}
  </Panel>
}
