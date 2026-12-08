import type { FormFixture } from '../temporalForm'
import { valuePlusOdds, valuePlusSource } from '../valuePlusQuotes'
import { doubles, markets, singles } from '../types'
import { analyze } from '../calculations'
import { fmt } from '../io'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { Empty, Panel } from '../ui'
import type { Match } from '../types'

const timeZone='Africa/Libreville'
const dayFormat=new Intl.DateTimeFormat('fr-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'})
const timeFormat=new Intl.DateTimeFormat('fr-FR',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export function fixtureDay(date:Date) {
  const parts=Object.fromEntries(dayFormat.formatToParts(date).map(({type,value})=>[type,value]))
  return [parts.year,parts.month,parts.day].join('-')
}
export const fixtureTime=(date:Date)=>timeFormat.format(date)
const status=z.object({type:z.object({name:z.string(),state:z.string()})})
const price=z.object({close:z.object({odds:z.string()})})
const quote=z.object({provider:z.object({name:z.string()}).optional(),
  moneyline:z.object({home:price.optional(),draw:price.optional(),away:price.optional()})})
function decimalOdds(value:string|undefined) {
  if (value==='EVEN') return 2
  if (!value || !/^[+-]d+$/.test(value)) return undefined
  const price=Number(value)
  if (!Number.isFinite(price) || Math.abs(price)<100) return undefined
  return price>0 ? 1+price/100 : 1-100/price
}
const event=z.object({
  id:z.string(),date:z.string(),status:status.optional(),
  competitions:z.array(z.object({timeValid:z.boolean().optional(),status:status.optional(),
    odds:z.array(z.unknown()).optional(), competitors:z.array(z.object({homeAway:z.string(),team:z.object({displayName:z.string().min(1)})})),
  })).min(1),
})
interface Fixture {id:string;date:string;home:string;away:string;timeValid:boolean;status:string;scheduled:boolean;odds?:Match['odds'];bookmaker?:string}
async function load(day:string,signal:AbortSignal) {
  const midnight=Date.parse(day+'T00:00:00Z')
  const responses=await Promise.allSettled([-1,0,1].map(async offset=>{
    const date=new Date(midnight+offset*86400000).toISOString().slice(0,10).replaceAll('-','')
    const response=await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates='+date,{signal})
    if (!response.ok) throw new Error('Calendrier indisponible')
    return z.object({events:z.array(z.unknown())}).parse(await response.json()).events
  }))
  if (responses[1].status!=='fulfilled') throw new Error('Calendrier indisponible')
  const fixtures=new Map<string,Fixture>()
  for (const response of responses) {
    if (response.status!=='fulfilled') continue
    for (const raw of response.value) {
      const parsed=event.safeParse(raw)
      if (!parsed.success) continue
      const {id,date,competitions}=parsed.data
      const kickoff=new Date(date)
      if (!Number.isFinite(kickoff.getTime()) || fixtureDay(kickoff)!==day) continue
      const [game]=competitions
      const home=game.competitors.find(c=>c.homeAway==='home')?.team.displayName
      const away=game.competitors.find(c=>c.homeAway==='away')?.team.displayName
      if (!home || !away) continue
      const type=(game.status ?? parsed.data.status)?.type
      const status=type?.name==='STATUS_POSTPONED'?'Reporté':type?.name==='STATUS_CANCELED'?'Annulé':
        type?.state==='post'?'Terminé':type?.state==='in'?'En cours':type?.state==='pre'?'À venir':'—'
      const quotes=(game.odds ?? []).map(raw=>quote.safeParse(raw)).flatMap(result=>result.success?[result.data]:[])
      const prices=quotes.map(({provider,moneyline})=>({
        bookmaker:provider?.name,home:decimalOdds(moneyline.home?.close.odds),
        draw:decimalOdds(moneyline.draw?.close.odds),away:decimalOdds(moneyline.away?.close.odds),
      })).find(p=>p.home && p.draw && p.away)
      const published=valuePlusOdds(id,day)
      const odds=published ?? (prices && {'1':prices.home!,X:prices.draw!,'2':prices.away!})
      fixtures.set(id,{id,date,home,away,odds,bookmaker:published ? 'Value Plus' : prices?.bookmaker,timeValid:game.timeValid!==false,status,scheduled:type?.name==='STATUS_SCHEDULED'})
    }
  }
  return {fixtures:[...fixtures.values()].sort((a,b)=>Number(b.timeValid)-Number(a.timeValid) || Date.parse(a.date)-Date.parse(b.date)),
    partial:responses.some(response=>response.status==='rejected')}
}

function asMatch(fixture:Fixture,saved?:Match):Match|undefined {
  if (saved) {
    const odds={...fixture.odds,...saved.odds}
    for (const key of doubles) odds[key]=saved.odds[key] ?? fixture.odds?.[key]
    return {...saved,date:fixture.date,odds}
  }
  if (!fixture.odds) return
  return {id:'espn-'+fixture.id,home:fixture.home,away:fixture.away,date:fixture.date,
    sport:'Football',league:'',country:'',category:'Seniors',odds:fixture.odds}
}
export function DailyFixtures({matches,onAdd,onGenerate,onAnalyze,selectedDay,onDay}:{matches:Match[];onAdd:(fixture:Fixture)=>void;
  onGenerate:(matches:Match[],day:string)=>void;onAnalyze:(matches:FormFixture[],day:string)=>void;selectedDay:string;onDay:(day:string)=>void}) {
  const [today,setToday]=useState(()=>fixtureDay(new Date()))
  const day=selectedDay || today
  const [reload,setReload]=useState(0)
  const [loaded,setData]=useState<{day:string;data:Awaited<ReturnType<typeof load>>}>()
  const data=loaded?.day===day ? loaded.data : undefined
  const [error,setError]=useState(false)
  const saved=matches.filter(m=>{
    if (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(m.date)) return m.date.slice(0,10)===day
    const kickoff=new Date(m.date)
    return Number.isFinite(kickoff.getTime()) && fixtureDay(kickoff)===day
  })
  const savedById=new Map(matches.map(m=>[m.id,m]))
  const upcoming=(fixture:Fixture)=>fixture.scheduled && fixture.timeValid && Date.parse(fixture.date)>Date.now()
  const ready=data?.fixtures.filter(upcoming).flatMap(fixture=>{
    const match=asMatch(fixture,savedById.get('espn-'+fixture.id))
    return match ? [match] : []
  }) ?? []
  useEffect(()=>{
    const timer=window.setInterval(()=>setToday(fixtureDay(new Date())),30000)
    return ()=>window.clearInterval(timer)
  },[])
  useEffect(()=>{
    const controller=new AbortController()
    const timeout=window.setTimeout(()=>{controller.abort();setError(true)},12000)
    setData(undefined)
    setError(false)
    load(day,controller.signal).then(result=>{
      if (!controller.signal.aborted) setData({day,data:result})
    }).catch(()=>{
      if (!controller.signal.aborted) setError(true)
    }).finally(()=>window.clearTimeout(timeout))
    return ()=>{window.clearTimeout(timeout);controller.abort()}
  },[day,reload])
  return <Panel title="Matchs du jour" action={<button onClick={()=>setReload(n=>n+1)}>Actualiser</button>}>
    <p className="muted">{new Intl.DateTimeFormat('fr-FR',{dateStyle:'full',timeZone}).format(new Date(day+'T12:00:00Z'))} · Heure de Libreville · <a href="https://www.espn.com/soccer/scoreboard" target="_blank" rel="noreferrer">Calendrier ESPN</a></p>
    {data?.fixtures.some(f=>f.bookmaker==='Value Plus') && <p>Cotes 1X2 et doubles chances importées de la <a href={valuePlusSource} target="_blank" rel="noreferrer">grille indicative Value Plus du 24 novembre</a>.</p>}
    {data && <p>Les autres cotes 1X2 viennent d’ESPN lorsqu’elles sont disponibles. Les doubles chances estimées sont des cotes théoriques issues du 1X2. Ajoutez une cote réelle pour utiliser ce marché dans un ticket.</p>}
    <label className="field">Journée du calendrier<input type="date" value={day} onChange={e=>onDay(e.target.value)}/></label>
    <div className="actions">
      <button className="primary" disabled={!ready.length} onClick={()=>onGenerate(ready,day)}>Configurer les tickets ({ready.length} matchs)</button>
      <button onClick={()=>onAnalyze(data?.fixtures.map(f=>asMatch(f,savedById.get('espn-'+f.id)) ?? ({id:'espn-'+f.id,date:f.timeValid?f.date:day,home:f.home,away:f.away,
        sport:'Football',country:''})) ?? [],day)}>Analyser la forme des équipes</button>
    </div>
    {saved.length>0 && <p>Déjà enregistrés · {saved.map(m=>m.home+' – '+m.away).join(' · ')}</p>}
    {error ? <p role="status">Le calendrier ESPN est indisponible. Réessayez avec Actualiser.</p> :
      !data ? <p role="status">Chargement des rencontres…</p> : <>
        {data.partial && <p role="status">Le calendrier peut être incomplet.</p>}
        {data.fixtures.length ? <div className="scroll"><table><thead><tr><th>Heure</th><th>Rencontre</th><th>Statut</th>{markets.map(m=><th key={m}>{m}</th>)}<th>Actions</th></tr></thead>
          <tbody>{data.fixtures.map(fixture=>{
            const savedMatch=savedById.get('espn-'+fixture.id)
            const match=asMatch(fixture,savedMatch)
            const probabilities=match && analyze(match).probability
            return <tr key={fixture.id}>
              <td>{fixture.timeValid?fixtureTime(new Date(fixture.date)):'À confirmer'}</td>
              <td><strong>{fixture.home} – {fixture.away}</strong><small>{savedMatch?'Cotes enregistrées':fixture.bookmaker ?? 'ESPN'}</small></td>
              <td>{fixture.status}</td>
              {singles.map(m=><td key={m}>{match?fmt(match.odds[m],3):'—'}</td>)}
              {doubles.map(m=><td key={m}>{match?.odds[m] ? fmt(match.odds[m]!,3) : probabilities ? <span title="Cote théorique sans marge">≈ {fmt(1/probabilities[m],3)}</span> : '—'}</td>)}
              <td>{upcoming(fixture) && <button onClick={()=>onAdd(fixture)}>{match?'Vérifier ou compléter':'Saisir les cotes'}</button>}</td>
            </tr>
          })}</tbody></table></div> : <Empty>Aucune rencontre publiée pour aujourd’hui.</Empty>}
      </>}
  </Panel>
}
