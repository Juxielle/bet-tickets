import type { HistoricalMatch } from './backtesting'
import { kickoffCohorts } from './chronology'
import { portfolioForecast } from './dynamicCoverage'
import { buildDynamicTickets, dynamicModels, dynamicSettings, optimizeDynamicPortfolio, settleDynamic,
  type DynamicEvidence, type DynamicRequest } from './dynamicPortfolio'
import { validateTicket } from './generator'
import type { Match, Single, Ticket } from './types'

export const benchmarkGrids=[[2,1],[2,2],[2,4],[2,6],[3,2],[3,4],[4,2],[4,4],[4,6],[5,4],[6,4],[10,4],[10,6],[20,4]] as const
export const benchmarkBudgets=[200,400,600]

function settle(tickets:Ticket[],actual:Map<string,Single>) {
  const results=settleDynamic(tickets,actual)
  if(!results.every(r=>r.settled)) throw new Error('Résultats définitifs incomplets.')
  const length=tickets[0].picks.length
  const best=Math.max(...results.map(r=>r.hits))
  return {best,perfect:Number(best===length),high:Number(best>=Math.ceil(.9*length)),near:Number(best>=Math.ceil(.8*length)),
    exact:results.reduce((s,r)=>s+r.exact,0),dc:results.reduce((s,r)=>s+r.dc,0),
    exactPicks:tickets.flatMap(t=>t.picks.filter(p=>p.market.length===1)).length,
    dcPicks:tickets.flatMap(t=>t.picks.filter(p=>p.market.length>1)).length,
    stake:tickets.reduce((s,t)=>s+t.stake,0),gross:results.reduce((s,r)=>s+r.gross,0)}
}
const requests=(day:string,budget:number):DynamicRequest=>({day,budget,minimum:100,maximum:100,preferred:100,
  objective:'Équilibre',risk:50,form:false,limit:24})
type Score=ReturnType<typeof settle>
type Entry={model:string;day:string;length:number;count:number;budget:number;score?:Score;forecast?:DynamicEvidence['forecast'];objective?:DynamicRequest['objective'];error?:string;selected?:string}

export function benchmarkDynamic(records:HistoricalMatch[],progress:(p:number)=>void=()=>{}) {
  const cohorts=kickoffCohorts(records,Infinity).filter(c=>c.games.length>=4)
  const historical:DynamicEvidence[]=[]
  const fixed:Entry[]=[]
  const automatic:Entry[]=[]
  const registry=dynamicModels
  cohorts.forEach(({date,games},index)=>{
    const pool=games.map(r=>r.match)
    const availableAt=games.map(g=>g.finalAt ?? g.observedAt ?? '').sort().at(-1) ?? ''
    const dated:{entry:Entry;tickets?:Ticket[];projection?:ReturnType<typeof portfolioForecast>}[]=[]
    const valid=(tickets:Ticket[],length:number,count:number)=>{
      const c=dynamicSettings(length,count)
      if(tickets.length!==count || tickets.some((t,i)=>t.picks.length!==length ||
        validateTicket(t.picks,{...c,method:t.method},tickets.filter((_,j)=>j!==i)))) throw new Error('Portefeuille incomplet.')
      return tickets
    }
    const record=(model:string,length:number,count:number,budget:number,run:()=>Ticket[],selected?:string)=>{
      const entry={model,day:date,length,count,budget,selected}
      try {
        const tickets=valid(run(),length,count).map(t=>({...t,stake:100}))
        dated.push({entry,tickets,projection:portfolioForecast(tickets,dynamicSettings(length,count),4096)})
      } catch(error) {dated.push({entry:{...entry,error:error instanceof Error?error.message:String(error)}})}
    }
    const plans=(matches:Match[],length:number,count:number,model:typeof registry[number])=>
      buildDynamicTickets(matches,dynamicSettings(length,count),model,historical,date)
    for(const [length,count] of benchmarkGrids) {
      if(length>pool.length) continue
      for(const model of registry) record(model,length,count,count*100,()=>plans(pool,length,count,model))
      if(index>=2 && [[4,4],[5,4],[6,4],[10,4],[10,6],[20,4]].some(([n,c])=>n===length && c===count)) {
        const recommendation=()=>{
          const selected=optimizeDynamicPortfolio(pool,{...requests(date,count*100),fixed:{length,count}},historical,[]).candidates[0]
          return selected
        }
        try {
          const decision=recommendation()
          record('V15',length,count,count*100,()=>decision.tickets,decision.configuration.modelId)
        } catch(error) {dated.push({entry:{model:'V15',day:date,length,count,budget:count*100,error:String(error)}})}
      }
    }
    const groups=benchmarkBudgets.flatMap(budget=>['V15','Current'].map(model=>({
      budget,model,objective:'Équilibre' as DynamicRequest['objective'],
    })))
    if(index>=2) for(const objective of ['Précision','Couverture','Personnalisé'] as const) groups.push({budget:400,model:'V15',objective})
    const unrestricted=groups.map(({model,budget,objective})=>{
      try {
        const request=requests(date,budget)
        const result=optimizeDynamicPortfolio(pool,{...request,objective,fixed:model==='Current'?{model:'Current'}:undefined},historical,[]).candidates[0]
        return {model,budget,objective,result}
      } catch(error) {return {model,budget,objective,error:String(error)}}
    })
    // Model building and budget choices finish before the evaluation reads the day's results.
    const actual=new Map(games.flatMap(r=>!r.status || r.status==='final'?[[r.match.id,r.result] as const]:[]))
    const today:DynamicEvidence[]=[]
    for(const {entry,tickets,projection} of dated) {
      if(tickets && projection && tickets.every(t=>t.picks.every(p=>actual.has(p.match.id)))) {
        const score=settle(tickets,actual)
        fixed.push({...entry,score,forecast:projection.perfect})
        const model=registry.find(m=>m===entry.model)
        if(model && availableAt && games.every(g=>(g.finalAt ?? g.observedAt) && actual.has(g.match.id))) today.push({
          day:date,availableAt,model,length:entry.length,count:entry.count,perfect:score.perfect,high:score.high,near:score.near,
          forecast:projection.perfect,best:score.best,expected:projection.expected,
          dc:score.dcPicks?score.dc/score.dcPicks:0,concentration:projection.concentration,diversity:projection.diversity,
        })
      } else fixed.push({...entry,error:entry.error ?? 'Résultats définitifs incomplets.'})
    }
    for(const {model,budget,objective,result,error} of unrestricted) {
      const cfg=result?.configuration
      automatic.push({model,budget,objective,day:date,length:cfg?.matchCount ?? 0,count:cfg?.ticketCount ?? 0,selected:cfg?.modelId,
        score:result && result.tickets.every(t=>t.picks.every(p=>actual.has(p.match.id)))?settle(result.tickets,actual):undefined,
        forecast:result?.forecast.perfect,error})
    }
    historical.push(...today)
    progress((index+1)/cohorts.length)
  })
  return {historical,fixed,automatic,testDays:cohorts.slice(2).map(x=>x.date),pools:cohorts.map(c=>({day:c.date,count:c.games.length}))}
}
export type DynamicBenchmark=ReturnType<typeof benchmarkDynamic>
