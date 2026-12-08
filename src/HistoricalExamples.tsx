import { useState } from 'react'
import { calibrationRecords } from './predictionAudit'
import { historicalFormRecords } from './temporalForm'
import { allowedMarket } from './multiMarket'
import { doubles } from './types'
import { Database, WandSparkles } from 'lucide-react'
import { useLabWorker } from './useLabWorker'
import { archiveWithQuotedDoubles, fillArchivedDoubles, historicalConfig, historicalDate, historicalDays, historicalMatches, historicalSource } from './historical'
import { fmt, message } from './io'
import { useLab } from './store'
import { methods } from './strategies'
import { Badge, Panel } from './ui'

export function HistoricalExamples({openResults,notice}:{openResults:()=>void;notice:(text:string,error?:boolean)=>void}) {
  const {setMatches,addRun,matches,runs,observed,config:settings}=useLab()
  const task=useLabWorker()
  const [activeDay,setActiveDay]=useState('')
  const [failure,setFailure]=useState('')
  return <Panel title="Exemple sur des matchs réels">
    <p className="muted">Quatre dates de la saison anglaise 2024–2025. Les tickets utilisent les cotes 1X2 moyennes de clôture de Football-Data et les doubles chances 1xBet avant match, archivées par TipsterArea. Les scores réels servent à lire le résultat après génération. <a href={historicalSource} target="_blank" rel="noreferrer">Source Football-Data</a></p>
    {historicalDays.map(day=>{
      const games=archiveWithQuotedDoubles(day,matches)
      const hasDouble=games.some(row=>doubles.some(m=>row.match.odds[m]!==undefined))
      const offersDouble=settings.double && settings.maxDoubles>0 && games.some(row=>doubles.some(m=>allowedMarket(m,settings) && row.match.odds[m]!==undefined))
      const label=historicalDate(day)
      const importDay=()=>{
        const merged=new Map(useLab.getState().matches.map(match=>[match.id,match]))
        for(const {match} of games) merged.set(match.id,fillArchivedDoubles(merged.get(match.id) ?? match))
        setMatches([...merged.values()])
      }
      return <details key={day}>
        <summary>{label} · {games.length} matchs</summary>
        <p className="muted">{hasDouble ? offersDouble ? "Doubles chances cotées disponibles pour la génération." : "Cotes double chance présentes mais exclues par les réglages de génération." : "Les archives intégrées ne contiennent aucune cote double chance pour cette date."}</p>
        <form className="archive-form" noValidate onSubmit={event=>{
          event.preventDefault()
          if(task.progress!==undefined) return
          setActiveDay(day);setFailure('')
          const data=new FormData(event.currentTarget)
          const size=Number(data.get('size'))
          if(!Number.isInteger(size) || size<1 || size>Math.min(50,games.length)) {
            setFailure('Choisissez entre 1 et '+Math.min(50,games.length)+' matchs par ticket.')
            return
          }
          const stake=String(data.get('stake') ?? '').trim().replace(',', '.') || '0'
          if (!/^\d+(\.\d+)?$/.test(stake) || !Number.isFinite(Number(stake))) {
            setFailure('Saisissez une mise positive ou nulle, par exemple 1000 ou 12,50.')
            return
          }
          const config={...historicalConfig,predictionMode:settings.predictionMode,fixed:size,stake:Number(stake),method:Number(data.get('method')),
            double:settings.double,maxDoubles:settings.maxDoubles,marketMask:settings.marketMask,multiMarket:settings.multiMarket,marketObjective:settings.marketObjective,
            favorites:settings.multiMarket ? settings.favorites : historicalConfig.favorites}
          const pool=games.map(game=>game.match)
          task.run({kind:'optimization',matches:pool,config,selectedDay:day,formRecords:historicalFormRecords(historicalMatches,observed),trainingRecords:calibrationRecords(runs,observed)},reply=>{
            if(!('optimization' in reply)) return
            try {
              addRun(reply.optimization.tickets,config,reply.optimization,day,{pool,selectedDay:day,entry:'competition'})
              importDay()
              openResults()
            } catch(error) {
              if(useLab.getState().runs[0]?.tickets===reply.optimization.tickets) {
                openResults()
                notice('Tickets disponibles pour cette session. Le navigateur a refusé leur enregistrement local.',true)
              } else setFailure(message(error))
            }
          })
        }}>
          <div className="fields">
            <label className="field">Nombre de matchs par ticket<input name="size" type="number" min={1} max={Math.min(50,games.length)} step={1} defaultValue={historicalConfig.fixed} required/></label>
            <label className="field">Mise par ticket (facultative)<input name="stake" inputMode="decimal" defaultValue="0" placeholder="Ex. 1000 ou 0"/></label>
            <div className="field"><label htmlFor={'archive-method-'+day}>Méthode</label><select id={'archive-method-'+day} name="method" defaultValue={historicalConfig.method} required>
              {methods.slice(1).map((method,index)=>{
                const id=index+1
                const needsDoubleChance=(id===2 || id===8) && !offersDouble
                return <option key={method} value={id} disabled={needsDoubleChance}>{method}{id===16 ? ' · recommandée' : needsDoubleChance ? ' · cotes indisponibles' : ''}</option>
              })}
            </select></div>
          </div>
          <div className="actions archive-actions">
            <button type="button" onClick={()=>{importDay();notice(`${games.length} matchs du ${label} sont disponibles dans l’onglet Matchs.`)}}><Database size={16}/> Ajouter les matchs</button>
            <button className="primary" type="submit" disabled={task.progress!==undefined}><WandSparkles size={16}/> Générer 4 tickets pour cette date</button>
          </div>
          {activeDay===day && (task.progress!==undefined
            ? <p role="status">Optimisation en cours… <button type="button" onClick={task.cancel}>Annuler</button></p>
            : (failure || task.error) && <p className="alert" role="alert">{failure || task.error}</p>)}
        </form>
        <div className="scroll"><table><thead><tr><th>Rencontre</th><th>Compétition</th><th>1</th><th>X</th><th>2</th>{doubles.map(m=><th key={m}>{m}</th>)}<th>Source double chance</th><th>Score final</th><th>Résultat</th></tr></thead>
          <tbody>{games.map(({match,result,score,doubleChanceSource})=><tr key={match.id}><th scope="row">{match.home} – {match.away}</th><td>{match.league}</td><td>{fmt(match.odds['1'])}</td><td>{fmt(match.odds.X)}</td><td>{fmt(match.odds['2'])}</td>{doubles.map(m=><td key={m}>{match.odds[m]===undefined ? '—' : fmt(match.odds[m]!)}</td>)}<td>{doubleChanceSource && doubles.every(m=>match.odds[m]===doubleChanceSource.odds[m]) ? <a href={doubleChanceSource.source} target="_blank" rel="noreferrer" title={doubleChanceSource.publishedAt}>1xBet · TipsterArea</a> : hasDouble ? "Matchs" : "—"}</td><td>{score}</td><td><Badge market={result}/></td></tr>)}</tbody>
        </table></div>
      </details>
    })}
  </Panel>
}
