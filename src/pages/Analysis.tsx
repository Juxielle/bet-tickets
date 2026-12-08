import { useMemo } from 'react'
import { historicalMatches } from '../historical'
import { historicalFormRecords } from '../temporalForm'
import { prepareForecasts } from '../hybridForecast'
import { calibrationRecords } from '../predictionAudit'
import { TeamFormPanel } from './TeamFormPanel'
import type { FormFixture } from '../temporalForm'
import { marketCandidates,marketObjectives } from '../multiMarket'
import { pivotProfile } from '../pivots'
import { scenarioMatrix } from '../adaptive'
import { implied } from '../calculations'
import { fmt,pct } from '../io'

import { useLab } from '../store'
import { doubles, singles } from '../types'
import { Badge, Empty, Panel } from '../ui'
export function Analysis({day,onDay,fixtures}:{day:string;onDay:(day:string)=>void;fixtures?:FormFixture[]}) {
  const {matches,config,runs,observed}=useLab()
  const predicted=useMemo(()=>prepareForecasts(matches,config.predictionMode,historicalFormRecords(historicalMatches,observed),
    undefined,'kickoff',calibrationRecords(runs,observed)),[matches,config.predictionMode,runs,observed])
  const matrix=scenarioMatrix(predicted,config)
  return <><TeamFormPanel day={day} onDay={onDay} fixtures={fixtures}/>{matches.length ? <>
    <Panel title="Matrice des scénarios">
      <div className="scroll"><table><thead><tr><th>Match</th><th>Qualité</th><th>Profil V4</th><th>Principal</th><th>Alternative 1X2</th><th>Couvertures cotées</th><th>Risque</th></tr></thead><tbody>
      {matrix.map(row=>{const pivot=pivotProfile(row,config);return <tr key={row.match.id}><th scope="row">{row.match.home} – {row.match.away}</th><td>{row.quality.grade} · {pct(row.quality.score)}</td><td>{pivot.kind} · {pct(pivot.score)}</td><td><Badge market={row.principal}/></td><td><Badge market={row.alternative}/></td>
        <td>{row.protection.length ? row.protection.map(m=><Badge market={m} key={m}/>) : '—'}</td><td>{pct(row.quality.risk)}</td></tr>})}
      </tbody></table></div>
    </Panel>
    <div className="two-col">{matrix.map(row=>{
    const {match:m,analysis:a,scenarios:ranked,quality}=row
    const pivot=pivotProfile(row,config)
    return <Panel key={m.id} title={m.home+' – '+m.away} action={<span className="pill">{a.profile}</span>}>
      <p className="muted">Somme brute {pct(a.sum)} · Marge estimée {pct(a.margin)}</p>
      <div className="scroll"><table><thead><tr><th>Marché</th><th>Cote</th><th>Implicite</th><th>Normalisée / théorique</th><th>Écart DC</th></tr></thead><tbody>
        {[...singles,...doubles].map(key=>{
          const odds=m.odds[key]
          return <tr key={key}><td><Badge market={key}/></td><td>{odds ? fmt(odds) : '—'}</td><td>{odds ? pct(implied(odds)) : '—'}</td><td>{pct(a.probability[key])}</td><td>{odds && doubles.some(k=>k===key) ? fmt((a.probability[key]-implied(odds))*100,1)+' pts' : '—'}</td></tr>
        })}
      </tbody></table></div>
      <p>Équilibre {pct(a.balance)} · Incertitude {pct(a.uncertainty)} · Risque {pct(a.risk)} · Concentration {pct(a.concentration)}</p>
      <details><summary>Qualité du match · classe {quality.grade}</summary><ul>{quality.components.map(x=><li key={x.label}>{x.label} · {x.value===undefined?"indisponible":pct(x.value)} · poids {x.weight}</li>)}</ul></details>
      <details><summary>PivotScore · {pivot.kind} · {pct(pivot.score)}</summary><ul>{pivot.components.map(x=><li key={x.name}>{x.name} · {pct(x.value)} · poids {x.weight}</li>)}</ul></details>
      {a.tied && <p className="muted">Égalité au premier rang 1X2, ordre de départage 1, X, 2.</p>}
      <details><summary>Matrice de décision Multi-Market · {marketObjectives[config.marketObjective]}</summary>
        <div className="scroll"><table><thead><tr><th>Marché</th><th>Probabilité théorique</th><th>Probabilité implicite brute</th><th>Cote</th><th>Couverture</th><th>Risque</th><th>Confiance</th><th>MarketScore</th></tr></thead><tbody>
        {marketCandidates(m,config,a).sort((left,right)=>right.score-left.score).map(row=><tr key={row.market}><td><Badge market={row.market}/></td><td>{pct(row.theoreticalProbability)}</td>
          <td>{row.marketProbability===undefined?'—':pct(row.marketProbability)}</td><td>{row.odds===undefined?'—':fmt(row.odds)}</td>
          <td>{pct(row.coverage)}</td><td>{pct(row.risk)}</td><td>{pct(row.confidence)}</td><td>{row.odds===undefined?'Non coté':fmt(row.score,3)}</td></tr>)}
        </tbody></table></div>
      </details>
      <details><summary>Classement des six marchés</summary><div className="scroll"><table><thead><tr><th>Rang</th><th>Marché</th><th>Confiance</th><th>Risque</th><th>Rendement théorique</th><th>Évaluation</th></tr></thead><tbody>
        {ranked.map(s=><tr key={s.market}><td>{s.rank}</td><td><Badge market={s.market}/></td><td>{pct(s.confidence)}</td><td><progress max={1} value={s.risk} aria-label={pct(s.risk)}/> {pct(s.risk)}</td><td>{s.theoreticalReturn===undefined ? "—" : pct(s.theoreticalReturn)}</td><td>{s.explanation}</td></tr>)}
      </tbody></table></div></details>
      <p className="scenarios">Favori <Badge market={a.favorite}/> Alternatif <Badge market={a.alternative}/> Surprise <Badge market={a.outsider}/> Prudent {a.protectedMarket ? <Badge market={a.protectedMarket}/> : '—'} Sans nul <Badge market="12"/></p>
      <p className="muted">Écart premier–second {fmt(a.gap*100,1)} pts · Écart favori–outsider {fmt(a.spread*100,1)} pts</p>
    </Panel>
  })}</div></> : <Panel><Empty>Ajoutez des matchs pour analyser leurs cotes.</Empty></Panel>}</>
}
