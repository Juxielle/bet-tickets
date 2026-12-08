import { createHybridContext } from '../hybridForecast'
import { calibrationRecords } from '../predictionAudit'
import { ForecastDetails } from './ForecastDetails'
import { PredictionModeField } from './PredictionModeField'
import type { Match } from '../types'
import { useMemo, useState } from 'react'
import { historicalMatches } from '../historical'
import { useLab } from '../store'
import { createFormIndex, historicalFormRecords, matchDay, type MatchForm } from '../temporalForm'
import type { FormFixture } from '../temporalForm'
import { Panel } from '../ui'

const display=new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Libreville',dateStyle:'short',timeStyle:'short'})

export function FormDetails({form}:{form:MatchForm}) {
  return <>
    <p>Journée {form.day} · Match {form.matchDate} · Référence {display.format(new Date(form.cutoff))} (Libreville).</p>
    <p>{form.policy==='day'?'Backtest · résultats connus avant la journée.':
      'Chaque rencontre retenue a commencé et son résultat était disponible strictement avant la référence.'}</p>
    <div className="two-col">{[form.home,form.away].map((team,i)=><section key={i}>
      <h3>{team.team} · {team.games.length}/10 rencontres</h3>
      <p>{team.wins} victoire(s) · {team.draws} nul(s) · {team.losses} défaite(s)</p>
      {team.games.length ? <ul>{team.games.map(game=><li key={game.id}>
        {display.format(new Date(game.kickoff))} · {game.home} – {game.away} · {game.outcome}
      </li>)}</ul> : <p>Aucun résultat admissible dans les archives ou les résultats saisis.</p>}
    </section>)}</div>
  </>
}

export function TeamFormPanel({day,onDay,fixtures=[]}:{day:string;onDay:(day:string)=>void;fixtures?:FormFixture[]}) {
  const {matches,observed,runs,config,setConfig}=useLab()
  const [id,setId]=useState('')
  const records=useMemo(()=>historicalFormRecords(historicalMatches,observed),[observed])
  const predict=useMemo(()=>createHybridContext(records,calibrationRecords(runs,observed)),[records,runs,observed])
  const read=useMemo(()=>createFormIndex(records),[records])
  const choices=useMemo(()=>[...new Map([...records.map(r=>r.match),...matches,...fixtures].map(m=>[m.id,m])).values()]
    .filter(m=>matchDay(m)===day).sort((a,b)=>a.date.localeCompare(b.date)),[records,matches,fixtures,day])
  const match=choices.find(m=>m.id===id) ?? choices[0]
  const form=match && read(match,day)
  const priced=choices.find((candidate):candidate is Match=>candidate.id===match?.id && 'odds' in candidate)
  return <Panel title="V10 · Forme des équipes à la journée sélectionnée">
    <PredictionModeField mode={config.predictionMode} onChange={predictionMode=>setConfig({...config,predictionMode})}/>
    <label className="field">Journée de référence<input type="date" value={day} onChange={e=>{onDay(e.target.value);setId('')}}/></label>
    {!day ? <p>Sélectionnez une journée pour reconstituer la forme des équipes.</p> : !choices.length ?
      <p>Aucun match pour cette journée dans le calendrier chargé, les matchs enregistrés ou les archives.</p> : <>
      <label className="field">Match analysé<select value={match.id} onChange={e=>setId(e.target.value)}>
        {choices.map(m=><option key={m.id} value={m.id}>{m.home} – {m.away}</option>)}
      </select></label>
      {form && <FormDetails form={form}/>}
      {priced && <ForecastDetails match={priced} details={predict(priced,config.predictionMode,day)}/>}
    </>}
  </Panel>
}
