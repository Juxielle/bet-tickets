import { matchDay } from './temporalForm'
import type { HistoricalMatch } from './backtesting'
import { analyze } from './calculations'
import { kickoffCohorts } from './chronology'
import { createHybridContext } from './hybridForecast'
import { optimize } from './optimizer'
import { covers } from './simulation'
import { defaults, doubles, predictionModes, singles, type Match, type PredictionMode, type Single } from './types'

const mean=(values:number[])=>values.length?values.reduce((sum,v)=>sum+v,0)/values.length:0

export function predictHybridDay(matches:Match[],day:string,mode:PredictionMode,history:readonly HistoricalMatch[]) {
  const forecast=createHybridContext(history)
  return matches.map(match=>({...match,forecast:forecast(match,mode,day,'day').snapshot}))
}

export function benchmarkHybrid(records:HistoricalMatch[],progress:(value:number)=>void=()=>{}) {
  const cohorts=kickoffCohorts(records,Infinity)
  const forecast=createHybridContext(records)
  const byDay=new Map<string,Map<string,HistoricalMatch>>()
  for(const record of records) {
    const day=matchDay(record.match)
    if(!day) continue
    const dayRows=byDay.get(day) ?? new Map<string,HistoricalMatch>()
    dayRows.set(record.match.id,record)
    byDay.set(day,dayRows)
  }
  const folds=cohorts.map(({date,games},i)=>{
    const recordsForDay=[...(byDay.get(date)?.values() ?? [])]
    const modes=predictionModes.map(mode=>{
      const matches=recordsForDay.map(({match})=>({...match,forecast:forecast(match,mode,date,'day').snapshot}))
      const config={...defaults,count:3,fixed:20,overlap:100,exposure:0,outsiders:true,computeLevel:0,
        multiMarket:true,pivotAware:true,adaptiveMode:3,predictionMode:mode}
      const byId=new Map(matches.map(m=>[m.id,m]))
      const comparisons=games.slice(0,20).map(row=>byId.get(row.match.id)!)
      try {
        const tickets=comparisons.length===20?optimize(comparisons,config,undefined,undefined,false).tickets:undefined
        return {mode,matches,tickets}
      } catch(error) {
        return {mode,matches,error:String(error)}
      }
    })
    const settled=new Map(recordsForDay.map(row=>[row.match.id,row.result]))
    const commonTickets=modes.every(mode=>mode.tickets?.length===3)
    const rows=modes.map(({mode,matches,tickets,error})=>{
      const predictions=matches.map(match=>{
        const result=settled.get(match.id)!
        const a=analyze(match)
        const dc=doubles.filter(m=>match.odds[m]!==undefined).sort((aKey,bKey)=>a.probability[bKey]-a.probability[aKey])[0]
        return {id:match.id,result,probability:a.probability,market:match.forecast!.market,weight:match.forecast!.weight,
          correct:a.favorite===result,brier:singles.reduce((s,m)=>s+(a.probability[m]-Number(result===m))**2,0),
          logLoss:-Math.log(Math.max(1e-12,a.probability[result])),
          dc:dc===undefined ? undefined : {market:dc,hit:covers(dc,result)}}
      })
      const counts=commonTickets?tickets!.map(t=>t.picks.filter(p=>covers(p.market,settled.get(p.match.id) as Single)).length):[]
      return {mode,predictions,counts,error}
    })
    progress((i+1)/cohorts.length)
    return {date,commonTickets,rows}
  })
  const summary=predictionModes.map((mode,i)=>{
    const rows=folds.map(f=>f.rows[i])
    const predictions=rows.flatMap(r=>r.predictions)
    const counts=rows.flatMap(r=>r.counts)
    const portfolios=rows.filter(r=>r.counts.length)
    const double=predictions.flatMap(r=>r.dc?[r.dc]:[])
    const calibration=Array.from({length:10},(_,band)=>({band,n:0,probability:0,actual:0}))
    for(const row of predictions) for(const key of singles) {
      const p=row.probability[key]
      const c=calibration[Math.min(9,Math.floor(p*10))]
      c.n++;c.probability+=p;c.actual+=Number(row.result===key)
    }
    return {mode,matches:predictions.length,active:predictions.filter(p=>p.weight>0).length,
      accuracy:mean(predictions.map(p=>Number(p.correct))),brier:mean(predictions.map(p=>p.brier)),
      logLoss:mean(predictions.map(p=>p.logLoss)),dc:double.length?mean(double.map(p=>Number(p.hit))):undefined,
      dcMatches:double.length,tickets:counts.length,portfolios:portfolios.length,
      perfectFrequency:portfolios.length?mean(portfolios.map(p=>Number(p.counts.includes(20)))):undefined,
      counts:[20,19,18].map(hits=>counts.filter(n=>n===hits).length),calibration}
  })
  return {folds,summary}
}
export type HybridBenchmark=ReturnType<typeof benchmarkHybrid>
