import type { HistoricalMatch } from './backtesting'
import { kickoffCohorts } from './chronology'
import { optimize } from './optimizer'
import { covers } from './simulation'
import { dayStart, knownBefore, matchDay } from './temporalForm'
import { classifyV11, chooseV11Policy, lengthThresholds, v11Candidates, v11Miss, v11Portfolio, v11Reference, v11Sizes, type V11Mode } from './sizeAdaptive'
import { singles, type Config, type Match, type Ticket } from './types'

const labels=['Modèle actuel','Matchs pivots','Matchs pivots V11','Global V11'] as const
const mean=(ns:number[])=>ns.length?ns.reduce((s,n)=>s+n,0)/ns.length:0
type Observation={policy:ReturnType<typeof chooseV11Policy>;size:number;max:number;date:string;mode:V11Mode;ids:string[]}

function best(tickets:Ticket[],actual:Map<string,HistoricalMatch['result']>) {
  return Math.max(...tickets.map(t=>t.picks.filter(p=>covers(p.market,actual.get(p.match.id)!)).length))
}

export function learnV11(matches:Match[],records:HistoricalMatch[],config:Config,mode:V11Mode) {
  const size=config.fixed || config.max
  const days=matches.map(matchDay)
  if(!days.length || days.some(day=>!day)) return chooseV11Policy([],size)
  const past=knownBefore(records,dayStart([...days].sort()[0]))
  const cohorts=kickoffCohorts(past,Infinity).filter(c=>c.games.length>=size).slice(-2)
  const observations=cohorts.flatMap(({games})=>{
    try {
      const settings={...v11Reference,fixed:size,multiMarket:config.multiMarket,method:config.method}
      const bundle=v11Candidates(games.map(r=>r.match),settings,mode)
      const actual=new Map(games.map(r=>[r.match.id,r.result]))
      return bundle.plans.map(plan=>({policy:plan.policy,size,max:best(plan.tickets,actual)}))
    } catch {return []}
  })
  return chooseV11Policy(observations,size)
}

function assess(tickets:Ticket[],rows:ReturnType<typeof classifyV11>,actual:Map<string,HistoricalMatch['result']>,config:Config) {
  const byId=new Map(rows.map(r=>[r.match.id,r]))
  const measures=v11Portfolio(tickets,rows,config)
  let singleHits=0,singleCount=0,doubleHits=0,doubleCount=0
  const results=tickets.map((ticket,index)=>{
    const misses=ticket.picks.flatMap(p=>{
      const result=actual.get(p.match.id)!
      const hit=covers(p.market,result)
      if(p.market.length===1){singleCount++;singleHits+=Number(hit)}
      else {doubleCount++;doubleHits+=Number(hit)}
      const miss=v11Miss(p,result,byId.get(p.match.id)!)
      return miss?[miss]:[]
    })
    return {index:index+1,hits:ticket.picks.length-misses.length,misses}
  })
  const {sim,...metrics}=measures
  return {metrics,results,singleHits,singleCount,doubleHits,doubleCount,best:Math.max(...results.map(t=>t.hits))}
}

export function benchmarkV11(records:HistoricalMatch[],progress:(value:number)=>void=()=>{}) {
  const days=kickoffCohorts(records,Infinity)
  const testFrom=days[Math.ceil(days.length/2)]?.date
  const windows=days.flatMap(({date,games})=>v11Sizes.filter(size=>games.length>=size).map(size=>({date,size,games})))
  const observations:Observation[]=[]
  const folds=windows.map(({date,size,games},index)=>{
    const period=testFrom && date>=testFrom?'Test':'Validation'
    try {
      const matches=games.map(g=>g.match)
      const settings={...v11Reference,fixed:size}
      const reference=optimize(matches,settings,undefined,undefined,false)
      const classicConfig={...settings,method:5,multiMarket:false,pivotAware:false,adaptiveMode:0}
      const classic=optimize(matches,classicConfig,undefined,undefined,false)
      const portfolioA=v11Candidates(matches,settings,1)
      const portfolioB=v11Candidates(matches,settings,2)
      const past=new Set(knownBefore(records,dayStart(date)).map(row=>row.match.id))
      const trained=observations.filter(o=>o.ids.every(id=>past.has(id)))
      const policies=([1,2] as const).map(mode=>chooseV11Policy(trained.filter(row=>row.mode===mode),size))
      const adaptive=[portfolioA,portfolioB].map((bundle,i)=>bundle.plans.find(p=>p.policy===policies[i])!)
      const actual=new Map(games.map(g=>[g.match.id,g.result]))
      for(const [i,bundle] of [portfolioA,portfolioB].entries()) {
        observations.push(...bundle.plans.map(plan=>({policy:plan.policy,size,date,mode:(i+1) as V11Mode,
          ids:[...new Set(plan.tickets.flatMap(t=>t.picks.map(p=>p.match.id)))],max:best(plan.tickets,actual)})))
      }
      const arms=[{tickets:reference.tickets,rows:classifyV11(matches,settings),config:settings},
        {tickets:classic.tickets,rows:classifyV11(matches,classicConfig),config:classicConfig},
        ...adaptive.map((plan,i)=>({tickets:plan.tickets,rows:[portfolioA,portfolioB][i].rows,config:[portfolioA,portfolioB][i].settings}))]
      const comparisons=arms.map(({tickets,rows,config},i)=>({label:labels[i],policy:i>=2?policies[i-2]:undefined,
        ...assess(tickets,rows,actual,config),rows:rows.map(r=>({
          id:r.match.id,label:r.match.home+' – '+r.match.away,kind:r.kind,reliability:r.reliability,pillar:r.pillar,
          diversify:r.diversify,uncertainty:r.analysis.uncertainty,gap:r.analysis.gap,
          confidence:Math.max(...r.scenarios.map(s=>s.confidence)),quotedDoubles:r.quotedDoubles,
          ranked:[...singles].sort((x,y)=>r.analysis.probability[y]-r.analysis.probability[x]).map(key=>({key,p:r.analysis.probability[key]})),
        }))}))
      return {date,size,period,comparisons}
    } catch(error) {
      return {date,size,period,error:String(error)}
    } finally {progress((index+1)/windows.length)}
  })
  const summary=['Validation','Test'].flatMap(period=>v11Sizes.flatMap(size=>labels.map((label,i)=>{
    const valid=folds.filter(f=>f.size===size && f.period===period && f.comparisons)
    const arms=valid.map(f=>f.comparisons![i])
    const results=arms.flatMap(a=>a.results)
    const thresholds=lengthThresholds(size).map((n,j)=>({hits:n,tickets:results.filter(t=>t.hits>=n).length,
      observed:arms.length?mean(arms.map(a=>Number(a.best>=n))):undefined,
      modeled:arms.length?mean(arms.map(a=>a.metrics.modeled[j] ?? 0)):undefined}))
    const count=(key:'singleCount'|'doubleCount'|'singleHits'|'doubleHits')=>arms.reduce((sum,a)=>sum+a[key],0)
    return {period,size,label,windows:arms.length,tickets:results.length,thresholds,
      almost:results.filter(t=>t.hits===size-1).length,mean:mean(results.map(t=>t.hits)),best:Math.max(0,...results.map(t=>t.hits)),
      accuracy:mean(results.map(t=>t.hits/size)),similarity:mean(arms.map(a=>a.metrics.similarity)),
      singleAccuracy:count('singleCount')?count('singleHits')/count('singleCount'):undefined,
      doubleAccuracy:count('doubleCount')?count('doubleHits')/count('doubleCount'):undefined,
      pillars:arms.reduce((n,a)=>n+a.rows.filter(r=>r.pillar).length,0),
      errors:['Stable','Assez stable','Incertain','Piège'].map(kind=>({kind,count:results.flatMap(t=>t.misses).filter(m=>m.kind===kind).length})),
    }
  })))
  return {folds,summary,testFrom}
}
export type V11Benchmark=ReturnType<typeof benchmarkV11>
