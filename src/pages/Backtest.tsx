import DynamicBacktest from './DynamicBacktest'
import { RegressionPanel } from './RegressionPanel'
import { PerfectGapBenchmarkPanel } from './PerfectGapPanel'
import { SelectionBenchmarkPanel } from './SelectionPanel'
import { BuilderBenchmarkPanel } from './BuilderBenchmarkPanel'
import { V11BenchmarkPanel } from './V11BenchmarkPanel'
import { HybridBenchmarkPanel } from './HybridBenchmarkPanel'
import { AutopsyPanel } from './AutopsyPanel'
import { ExactValidationPanel } from './ExactValidationPanel'
import { ExactHitPanel } from './ExactHitPanel'
import { CeilingPanel } from './CeilingPanel'
import { MarketBenchmarkPanel } from './MarketBenchmarkPanel'
import { PivotBenchmarkPanel } from './PivotBenchmarkPanel'
import { WalkForwardPanel } from './WalkForwardPanel'
import { LengthBenchmarks } from './LongBenchmarks'
import { useMemo } from 'react'
import { backtest, historicalDashboard } from '../backtesting'
import { calibrationRecords } from '../predictionAudit'
import { historicalMatches, historicalResults } from '../historical'
import { fmt,pct } from '../io'
import { useLab } from '../store'
import { methods } from '../strategies'
import type { Single } from '../types'
import { Panel } from '../ui'

export function Backtest() {
  const {matches,runs,observed,setObserved,setReceived}=useLab()
  const records=useMemo(()=>({...observed,...Object.fromEntries(historicalMatches.map(({match,result})=>[match.id,{match,result}]))}),[observed])
  const source=useMemo(()=>[...new Map([...matches,...runs.flatMap(run=>run.tickets.flatMap(t=>t.picks.map(p=>p.match)))].map(m=>[m.id,m])).values()],[matches,runs])
  const stats=useMemo(()=>historicalDashboard(runs,records),[runs,records])
  const performanceRows=stats.rows.slice().sort((a,b)=>a.group.localeCompare(b.group,'fr'))
  const validation=useMemo(()=>backtest(calibrationRecords(runs,observed)),[runs,observed])
  return <>
    <Panel title="Saisie des résultats réels">
      <p className="muted">Les archives intégrées et les résultats saisis servent à l’évaluation après match. Les cotes et réglages sont conservés dans les tickets enregistrés.</p>
      <div className="scroll"><table><thead><tr><th>Match</th><th>Date</th><th>Issue réelle</th></tr></thead><tbody>
      {source.map(m=><tr key={m.id}><td>{m.home} – {m.away}</td><td>{m.date || '—'}</td><td>
        <select aria-label={'Issue réelle '+m.home+' – '+m.away} disabled={historicalResults.has(m.id)} value={records[m.id]?.result ?? ''} onChange={e=>{
          const result=e.target.value as Single|''
          setObserved(m.id,result ? {match:m,result,observedAt:new Date().toISOString()} : undefined)
        }}><option value="">Inconnue</option><option>1</option><option>X</option><option>2</option></select>
      </td></tr>)}</tbody></table></div>
    </Panel>
    <Panel title="Performances observées">
      <p className="muted">{stats.unsettled} ticket(s) en attente de résultats. Le rendement théorique est calculé sous hypothèse d’indépendance.</p>
      <div className="scroll"><table><thead><tr><th>Groupe</th><th>Observations</th><th>Taux de réussite</th><th>Rendement théorique</th><th>Rendement selon scores</th><th>Rendement encaissé</th></tr></thead><tbody>
        {performanceRows.map(r=><tr key={r.group}><td>{r.group.startsWith('Méthode ') ? methods[Number(r.group.slice(8))] : r.group}</td><td>{r.total}</td><td>{pct(r.wins/r.total)}</td><td>{r.stake?pct(r.simulatedGross/r.stake-1):'—'}</td><td>{r.stake?pct(r.gross/r.stake-1):'—'}</td><td>{r.recordedStake?pct(r.received/r.recordedStake-1):'—'}</td></tr>)}
      </tbody></table></div>
    </Panel>
    <Panel title="Gains réellement encaissés">
      <p className="muted">Renseignez le montant brut reçu pour les tickets dont les issues sont connues. Une valeur de 0 correspond à un montant nul et un champ vide efface le montant enregistré.</p>
      <div className="scroll"><table><thead><tr><th>Ticket</th><th>Méthode</th><th>Mise</th><th>Montant brut reçu</th></tr></thead><tbody>
        {runs.flatMap(run=>run.tickets.flatMap((ticket,index)=>ticket.stake>0 && ticket.picks.every(p=>records[p.match.id]) ? [
          <tr key={run.id+ticket.id}><td>{run.date.slice(0,10)} · Ticket {index+1}</td><td>{methods[ticket.method]}</td><td>{fmt(ticket.stake)}</td>
            <td><form onSubmit={e=>{
              e.preventDefault()
              const raw=String(new FormData(e.currentTarget).get('received') ?? '').trim().replace(',','.')
              if(!raw || (/^\d+(\.\d+)?$/.test(raw) && Number.isFinite(Number(raw)))) setReceived(run.id,ticket.id,raw ? Number(raw) : undefined)
            }}><div className="actions"><input name="received" maxLength={18} defaultValue={ticket.received===undefined?'':String(ticket.received).replace('.',',')} inputMode="decimal" pattern="[0-9]+([,.][0-9]+)?" aria-label={'Montant encaissé du ticket '+(index+1)}/><button>Enregistrer</button></div></form></td>
          </tr>
        ] : []))}
      </tbody></table></div>
    </Panel>
    <DynamicBacktest/>
    <RegressionPanel/>
    <PerfectGapBenchmarkPanel/>
    <SelectionBenchmarkPanel/>
    <BuilderBenchmarkPanel lastMile/>
    <BuilderBenchmarkPanel/>
    <V11BenchmarkPanel/>
    <HybridBenchmarkPanel/>
    <AutopsyPanel records={records}/>
<ExactValidationPanel/>
    <ExactHitPanel records={records}/>
    <CeilingPanel records={records}/>
    <MarketBenchmarkPanel/>
    <PivotBenchmarkPanel/>
    <WalkForwardPanel/>
    <LengthBenchmarks/>
    <Panel title="Calibration et validation chronologique">
      {'reason' in validation ? <p>{validation.reason}</p> : <>
        <p>Entraînement {validation.train} matchs jusqu’au {validation.trainEnd} · Validation {validation.validation} · Test {validation.test} à partir du {validation.testStart}.</p>
        <p>Marché de référence · Brier {fmt(validation.baselineBrier,4)} · Log loss {fmt(validation.baselineLogLoss,4)} · Favoris corrects {pct(validation.favoriteRate)}</p>
        <p>Calibration par intervalles · Brier {fmt(validation.brier,4)} · Log loss {fmt(validation.logLoss,4)} · Issue de premier rang correcte {pct(validation.calibratedFavoriteRate)} · Régularisation {validation.strength}</p>
        <p>{validation.interval ? 'Intervalle bootstrap exploratoire par date de l’écart de Brier : '+validation.interval.map(n=>fmt(n,4)).join(' à ')+(validation.interval[0]<=0 && validation.interval[1]>=0 ? ' · l’intervalle inclut zéro.' : ' · l’intervalle exclut zéro sous les hypothèses du bootstrap.') : 'Échantillon de test insuffisant pour estimer un intervalle par date.'}</p>
        <div className="scroll"><table><thead><tr><th>Intervalle prédit</th><th>Observations</th><th>Prévision moyenne</th><th>Fréquence observée</th></tr></thead><tbody>
        {validation.bins.filter(b=>b.n).map(b=><tr key={b.index}><td>{b.index*10}–{b.index*10+10} %</td><td>{b.n}</td><td>{pct(b.probability/b.n)}</td><td><progress aria-label="Fréquence observée" max={1} value={b.observed/b.n}/> {pct(b.observed/b.n)}</td></tr>)}
        </tbody></table></div>
        <details><summary>Calibration du score de pertinence</summary>
          <p className="muted">Groupes de scores fixés par quintiles sur l’entraînement. Les marchés d’un même match peuvent se chevaucher.</p>
          <div className="scroll"><table><thead><tr><th>Quintile de score</th><th>Entraînement</th><th>Test</th><th>Observations du test</th></tr></thead><tbody>
          {validation.scoreBins.filter(b=>b.train||b.test).map(b=><tr key={b.index}><td>{b.index+1}</td><td>{b.train?pct(b.trainWins/b.train):'—'}</td><td>{b.test?pct(b.testWins/b.test):'—'}</td><td>{b.test}</td></tr>)}
          </tbody></table></div>
        </details>
      </>}
    </Panel>
  </>
}
