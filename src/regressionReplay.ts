import { z } from 'zod'
import { runGenerationJob } from './generationJob'
import { optimize } from './optimizer'
import { auditPortfolio } from './regressionAudit'
import { checkConfig, matchSchema } from './schemas'
import { methods } from './strategies'
import { defaults, singles, type Config, type Match, type Run, type Single, type Ticket } from './types'

const frozenSchema=z.object({
  pool:z.array(matchSchema).min(5),
  selectedDay:z.string().optional(),
  configurations:z.array(z.object({label:z.string().min(1),config:z.record(z.unknown()),
    entry:z.enum(['competition','generator']).optional()})).min(1),
  outcomes:z.record(z.enum(singles)),
})

type Model={label:string;config:Config;entry?:'competition'|'generator'}
export interface FrozenRegression {pool:Match[];selectedDay?:string;configurations:Model[];outcomes:Record<string,Single>}

export function parseFrozenRegression(input:unknown):FrozenRegression {
  const data=frozenSchema.parse(input)
  const ids=new Set(data.pool.map(m=>m.id))
  if(ids.size!==data.pool.length || data.pool.some(m=>!data.outcomes[m.id])) throw new Error('Identifiants uniques et résultats finaux requis pour tout le pool.')
  if(new Set(data.configurations.map(m=>m.label)).size!==data.configurations.length) throw new Error('Libellés de modèles uniques requis.')
  const configurations=data.configurations.map(row=>{
    for(const [key,value] of Object.entries(defaults)) {
      if(typeof row.config[key]!==typeof value) throw new Error(row.label+' · Réglage manquant ou invalide '+key)
    }
    const config={...defaults,...row.config} as Config
    const error=checkConfig(config)
    if(error) throw new Error(row.label+' · '+error)
    if((config.fixed!==5 && (config.fixed || config.min!==5 || config.max!==5)) || config.count!==4 || !methods[config.method])
      throw new Error(row.label+' · Le test exige 5 matchs, 4 tickets et une méthode valide.')
    if(config.predictionMode!=='market' || row.entry!=='competition' && (config.qualityHistory || config.matchSelection===6 || config.sizeAdaptive))
      throw new Error(row.label+' · Ce modèle requiert le contexte historique original en plus du pool et des cotes.')
    return {...row,config}
  })
  const outcomes=Object.fromEntries(data.pool.map(m=>[m.id,data.outcomes[m.id]]))
  return {...data,configurations,outcomes}
}

export function ticketSignature(tickets:Ticket[]) {
  return JSON.stringify(tickets.map(t=>[t.method,t.stake,t.picks.map(p=>[p.match.id,p.market,p.odds,p.probability])]))
}

export function replayFrozenRegression({pool,selectedDay,configurations,outcomes}:FrozenRegression) {
  const plans=configurations.map(({label,config,entry})=>{
    try {
      if(entry==='competition') return {label,config,tickets:optimize(pool,config).tickets}
      const result=runGenerationJob({matches:pool,selectedDay,configurations:[config]})
      if('error' in result) throw new Error(result.error)
      return {label,config,tickets:result.tickets[0]}
    } catch(error) {return {label,config,error:error instanceof Error?error.message:String(error)}}
  })
  const actual=new Map(Object.entries(outcomes))
  return plans.map(({label,config,tickets,error})=>{
    if(!tickets) return {label,error}
    try {return {label,signature:ticketSignature(tickets),metrics:auditPortfolio(tickets,{...config,fixed:5},actual,pool)}}
    catch(error) {return {label,error:error instanceof Error?error.message:String(error)}}
  })
}

export function frozenFromRuns(runs:Run[],outcomes:Record<string,Single>) {
  if(!runs.length || runs.some(r=>!r.replay || r.replay.forced)) throw new Error('Le pool initial n’a pas été conservé pour toutes ces générations.')
  const original=runs[0].replay!
  const poolSignature=(pool:Match[])=>JSON.stringify(pool.map(m=>[m.id,m.home,m.away,m.date,m.sport,m.country,m.league,m.category,m.odds]))
  const signature=poolSignature(original.pool)
  if(runs.some(r=>poolSignature(r.replay!.pool)!==signature || r.replay!.selectedDay!==original.selectedDay))
    throw new Error('Les générations sélectionnées ont des entrées différentes.')
  return parseFrozenRegression({pool:original.pool,selectedDay:original.selectedDay,outcomes,
    configurations:runs.map(r=>({label:methods[r.config.method]+' · '+r.id,config:r.config,entry:r.replay!.entry}))})
}
