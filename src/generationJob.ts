import { optimizeMatchSelection } from './selectionPipeline'
import { chooseSelectionStrategy } from './selectionBenchmark'
import { buildLastMile, type LastMileMode } from './portfolioLastMile'
import { buildLongTickets, type BuilderMode } from './longTicketBuilder'
import { finishV11, v11Candidates } from './sizeAdaptive'
import { learnV11 } from './sizeAdaptiveBenchmark'
import { prepareForecasts } from './hybridForecast'
import type { MarketForce } from './marketTrace'
import { priorEvidence } from './adaptive'
import type { HistoricalMatch } from './backtesting'
import { beamPortfolio, budgetFor } from './beam'
import { optimize, type OptimizationResult } from './optimizer'
import { generate, makePick } from './generator'
import type { Config, Match, Pick, Ticket } from './types'
export interface Job { matches: Match[]; configurations: Config[]; existing?: Ticket[]; locks?: Pick[]; limit?: number; excluded?: Ticket; portfolio?: Ticket[]; records?: HistoricalMatch[]; formRecords?:HistoricalMatch[]; selectedDay?:string; debug?: {enabled?:boolean;force?:MarketForce} }
export type Reply = { tickets: Ticket[][]; optimization?: OptimizationResult[] } | {error: string}
export function runGenerationJob(data:Job):Reply {
  let reply:Reply
  try {
    const input=[...new Map([...data.portfolio?.flatMap(t=>t.picks.map(p=>p.match)) ?? [],
      ...data.locks?.map(p=>p.match) ?? [],...data.matches].map(m=>[m.id,m])).values()]
    const calibrated=new Map<Config['predictionMode'],Map<string,Match>>()
    function prepare(config:Config) {
      const mode=config.predictionMode ?? 'market'
      let byId=calibrated.get(mode)
      if(!byId) {
        const forecast=prepareForecasts(input,mode,data.formRecords ?? data.records ?? [],data.selectedDay,'kickoff',data.records ?? [])
        byId=new Map(forecast.map(m=>[m.id,m]))
        calibrated.set(mode,byId)
      }
      const matches=data.matches.map(m=>byId!.get(m.id)!)
      const refresh=(p:Pick)=>{
        const forecast=byId!.get(p.match.id)?.forecast
        const match={...p.match,forecast}
        const pick=makePick(match,p.market)
        return pick ? {...p,...pick} : {...p,match}
      }
      return {matches,locks:data.locks?.map(refresh),
        portfolio:data.portfolio?.map(t=>({...t,picks:t.picks.map(refresh)}))}
    }
    if(data.existing || data.locks || data.limit !== undefined) {
      reply={tickets:data.configurations.map(config=>{
        const {matches,locks}=prepare(config)
        const size=config.fixed||config.max
        if(size>10 && (data.limit ?? 1)===1 && config.algorithm!==1) {
          const single={...config,count:1}
          return beamPortfolio(matches,single,budgetFor(single,size),size>20,undefined,data.existing,locks,data.excluded)[0]
        }
        return generate(matches,config,data.existing,locks,data.limit,data.excluded)
      })}
    } else {
      const optimization=data.configurations.map(config=>{
        const {matches,portfolio}=prepare(config)
        const evidence=config.qualityHistory && data.records ? priorEvidence(matches,data.records) : undefined
        if(!data.debug?.force && config.matchSelection) {
          const modes = ['Top-N qualit\u00e9','Top-N qualit\u00e9','Pivot','Set Optimizer','Set Optimizer','Hybrid'] as const
          const strategy = config.matchSelection === 6 ? chooseSelectionStrategy(matches,config,data.records ?? []) : modes[config.matchSelection]
          return optimizeMatchSelection(matches,config,strategy,config.matchSelection===3,portfolio,evidence)
        }
        if(!data.debug?.force && config.lastMile) {
          return buildLastMile(matches,config,config.lastMile as LastMileMode,evidence,portfolio)
        }
        if(!data.debug?.force && config.longBuilder) {
          return buildLongTickets(matches,config,config.longBuilder as BuilderMode,evidence,portfolio)
        }
        if(!data.debug?.force && (config.sizeAdaptive===1 || config.sizeAdaptive===2)) {
          if(!config.fixed) throw new Error('Choisissez une taille fixe pour la génération V11.')
          const mode=config.sizeAdaptive
          const bundle=v11Candidates(matches,config,mode,evidence,portfolio)
          return finishV11(bundle,learnV11(matches,data.records ?? [],config,mode))
        }
        return optimize(matches,config,portfolio,config.adaptiveMode ? evidence : undefined,true,data.debug)
      })
      reply={tickets:optimization.map(result=>result.tickets),optimization}
    }
  }
  catch(error) {reply={error:error instanceof Error ? error.message : String(error)}}
  return reply
}
