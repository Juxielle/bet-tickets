import type { DynamicSnapshot } from './dynamicSnapshot'
import { createFormIndex, historicalFormRecords, matchDay } from './temporalForm'
import { fillArchivedDoubles, historicalMatches } from './historical'
import { capturePredictions } from './predictionAudit'
import { scoreScenarios } from './scoring'
import type { HistoricalMatch } from './backtesting'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { defaults, type Config, type Match, type ReplayInput, type Run, type Ticket } from './types'
interface Lab {
  matches: Match[]
  config: Config
  runs: Run[]
  observed: Record<string, HistoricalMatch>
  setObserved: (id: string, outcome?: HistoricalMatch) => void
  active: string
  setMatches: (matches: Match[]) => void
  setConfig: (config: Config) => void
  addRun: (tickets: Ticket[], config: Config, optimization?: Run['optimization'], selectedDay?:string, replay?:ReplayInput, dynamic?:DynamicSnapshot) => void
  setActive: (id: string) => void
  setReceived: (runId:string,ticketId:string,amount?:number) => void
  setTickets: (tickets: Ticket[], config?: Config, optimization?: Run['optimization']) => void
}
function captureForms(tickets:Ticket[],observed:Record<string,HistoricalMatch>,prior:Run['forms']={},selectedDay?:string) {
  const read=createFormIndex(historicalFormRecords(historicalMatches,observed))
  const matches=new Map(tickets.flatMap(ticket=>ticket.picks.map(p=>[p.match.id,p.match] as const)))
  return Object.fromEntries([...matches].flatMap(([id,match])=>{
    const previous=prior[id]
    const form=previous?.matchDate===match.date ? previous : read(match,selectedDay || matchDay(match))
    return form?[[id,form]]:[]
  }))
}

function captureAnalyses(tickets:Ticket[],config:Config) {
  const matches=new Map(tickets.flatMap(ticket=>ticket.picks.map(pick=>[pick.match.id,pick.match] as const)))
  return Object.fromEntries([...matches].map(([id,match])=>[id,scoreScenarios(match,config)]))
}
export const useLab = create<Lab>()(persist(set => ({
  matches:[], config:defaults, runs:[], active:'', observed:{},
  setObserved:(id,outcome)=>set(state=>{
    const observed={...state.observed}
    if(outcome) observed[id]={...outcome,scenarios:observed[id]?.scenarios ?? scoreScenarios(outcome.match,state.config)}
    else delete observed[id]
    return {observed}
  }),
  setMatches: matches=>set({matches}),
  setConfig: config=>set({config}),
  addRun: (tickets,config,optimization,selectedDay,replay,dynamic)=>{
    const run = { replay, dynamic, id:crypto.randomUUID(), date:new Date().toISOString(), tickets, analyses:captureAnalyses(tickets,config), optimization:optimization && {evaluated:optimization.evaluated, elapsed:optimization.elapsed, algorithm:optimization.algorithm, score:optimization.score,search:optimization.search,simulation:optimization.simulation,builder:optimization.builder,lastMile:optimization.lastMile,selection:optimization.selection,marketDebug:optimization.marketDebug}, config:{...config} }
    set(state=>({runs:[{...run,forms:captureForms(tickets,state.observed,undefined,selectedDay),predictions:capturePredictions(tickets,config,run.date,state.observed)},...state.runs],active:run.id}))
  },
  setActive: active=>set({active}),
  setReceived:(runId,ticketId,received)=>set(state=>({runs:state.runs.map(run=>run.id!==runId ? run :
    {...run,tickets:run.tickets.map(ticket=>ticket.id!==ticketId ? ticket : {...ticket,received})})})),
  setTickets: (tickets,config,optimization)=>set(state=>({runs:state.runs.map(run=>{
    if(run.id!==state.active) return run
    const nextConfig=config ?? run.config
    const prior=run.predictions ?? capturePredictions(run.tickets,run.config,run.date,state.observed).map(p=>({
      ...p,origin:p.origin==='Avant-match horodaté' ? 'Horodatage non vérifiable' as const : p.origin
    }))
    return {...run,replay:undefined,tickets,forms:captureForms(tickets,state.observed,run.forms),config:nextConfig,analyses:captureAnalyses(tickets,nextConfig),
      predictions:capturePredictions(tickets,nextConfig,new Date().toISOString(),state.observed,prior),
      optimization:!optimization && run.optimization?.selection ?
        {...run.optimization,simulation:undefined} : optimization && {evaluated:optimization.evaluated,elapsed:optimization.elapsed,algorithm:optimization.algorithm,score:optimization.score,search:optimization.search,simulation:optimization.simulation,builder:optimization.builder,lastMile:optimization.lastMile,selection:optimization.selection,marketDebug:optimization.marketDebug}}
  })})),
}),{name:'bet-ticket-lab-v1',merge:(saved,current)=>{
  const previous=saved as Partial<Lab> | undefined
  return {...current,...previous,matches:(previous?.matches ?? []).map(fillArchivedDoubles),config:{...defaults,...previous?.config},
    runs:(previous?.runs ?? []).map(run=>({...run,config:{...defaults,...run.config}}))}
}}))
const teams = [
  ['Olympique d’Azur','Union de Valmont',1.52,4.2,6.4],
  ['Racing de Belrive','AS Montclair',2.05,3.45,3.7],
  ['Stade de Lormont','AC Rochebrune',3.9,3.6,1.87],
  ['Athletic de Sologne','Étoile de Mirande',2.62,3.05,2.81],
  ['Nordville FC','Sporting de Clairval',1.7,3.95,5.1],
  ['US Port-Lumière','Dynamo de Bréval',2.97,3.2,2.42],
  ['Cercle des Dunes','AS Haute-Rive',1.91,3.55,4.15],
  ['Boréal FC','Union des Pins',2.73,3.1,2.65],
] as const
export const demo: Match[] = teams.map(([home,away,a,b,c],index)=>({
  id:'demo-'+index, sport:'Football', country:'France', league:'Ligue fictive', category:'Seniors', date:'',home,away,
  odds:{'1':a,X:b,'2':c,'1X':1.2+index*.05,X2:1.63-index*.035,'12':1.27+index*.01},
}))
