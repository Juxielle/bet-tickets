import { portfolioExactHitProbability } from './exactHits'
import type { HistoricalMatch } from './backtesting'
import { kickoffCohorts } from './chronology'
import { prepareForecasts } from './hybridForecast'
import { buildLongTickets } from './longTicketBuilder'
import { ablations, selectMatches, selectionCounts, selectionSizes, selectionStrategies, type SelectionStrategy, type SelectionTrace } from './matchSelection'
import { marketPortfolio } from './multiMarket'
import { optimize } from './optimizer'
import { buildLastMile } from './portfolioLastMile'
import { allocateScenarios, optimizeScenarios } from './selectionPipeline'
import { covers, simulate } from './simulation'
import { lengthThresholds, v11Reference } from './sizeAdaptive'
import { dayStart, knownBefore, matchDay } from './temporalForm'
import type { Config, Match, Single, Ticket } from './types'

const mean=(n:number[])=>n.length?n.reduce((s,x)=>s+x,0)/n.length:0
const max=(ns:number[])=>Math.max(0,...ns)
type Arm={label:string;tickets?:Ticket[];trace?:SelectionTrace;error?:string;group:'Stratégies'|'Ablation'|'Forme'|'Références'}

function actualHits(tickets:Ticket[],actual:Map<string,Single>) {
  return tickets.map(t=>t.picks.filter(p=>covers(p.market,actual.get(p.match.id)!)).length)
}

export function chooseSelectionStrategy(matches:Match[],config:Config,records:HistoricalMatch[]) {
  const dates=matches.map(matchDay)
  if(!dates.length || dates.some(d=>!d)) return 'Top-N qualité' as const
  const eligible=knownBefore(records,dayStart([...dates].sort()[0]))
  const cohorts=kickoffCohorts(eligible,Infinity).filter(c=>c.games.length>=config.fixed).slice(-3)
  if(cohorts.length<3) return 'Top-N qualité' as const
  const [full,near,good]=lengthThresholds(config.fixed)
  const validation=selectionStrategies.flatMap(strategy=>{
    const hits=cohorts.flatMap(({games})=>{
      try {
        const pool=games.map(r=>r.match)
        const selected=selectMatches(pool,config.fixed,config,strategy,{explain:false,stability:false})
        const tickets=allocateScenarios(optimizeScenarios(selected.matches,config),config)
        const actual=new Map(games.map(r=>[r.match.id,r.result]))
        return [max(actualHits(tickets,actual))]
      } catch {return []}
    })
    return hits.length===cohorts.length?[{strategy,score:[full,near,good].map(n=>hits.filter(h=>h>=n).length).concat(mean(hits))}]:[]
  })
  let best=validation[0]
  for(const candidate of validation.slice(1)) {
    const i=candidate.score.findIndex((s,i)=>s!==best.score[i])
    if(i>=0 && candidate.score[i]>best.score[i]) best=candidate
  }
  return best?.strategy ?? 'Top-N qualité'
}

function assess(arm:Arm,config:Config,actual:Map<string,Single>) {
  if(!arm.tickets) return {label:arm.label,group:arm.group,error:arm.error}
  const {tickets}=arm
  const [sim]=simulate([tickets],{iterations:512,seed:config.seed^7982})
  const size=config.fixed
  const hits=actualHits(tickets,actual)
  const pMean=mean(tickets.map(t=>t.picks.reduce((prod,p)=>prod*p.probability,1)))
  const reference=marketPortfolio(tickets,new Map())
  let exactHits=0,exactPicks=0,dcHits=0,dcPicks=0
  for(const t of tickets) for(const p of t.picks) {
    const correct=Number(covers(p.market,actual.get(p.match.id)!))
    if(p.market.length===1){exactPicks++;exactHits+=correct}
    else {dcPicks++;dcHits+=correct}
  }
  const perfect=portfolioExactHitProbability(tickets,config)
  const model=lengthThresholds(size).map(n=>n===size?perfect:
    Math.max(perfect,sim.maximumDistribution.slice(n).reduce((s,m)=>s+m,0)))
  const similarity=mean(tickets.flatMap((t,i)=>{
    const own=new Map(t.picks.map(p=>[p.match.id,p.market]))
    return tickets.slice(i+1).map(other=>other.picks.filter(p=>own.get(p.match.id)===p.market).length/size)
  }))
  const effective=pMean>0 && pMean<1?Math.min(tickets.length,Math.log1p(-perfect)/Math.log1p(-pMean)):tickets.length
  return {label:arm.label,group:arm.group,trace:arm.trace,hits,best:max(hits),model,expected:reference.expected,
    concentration:reference.failureConcentration,diversity:tickets.length>1?1-similarity:0,
    effective,exactHits,exactPicks,dcHits,dcPicks}
}

export function benchmarkSelection(records:HistoricalMatch[],progress:(value:number)=>void=()=>{}) {
  const cohorts=kickoffCohorts(records,Infinity).filter(f=>f.games.length>=4)
  const split=Math.ceil(cohorts.length/2)
  const total=cohorts.reduce((s,c)=>s+selectionSizes.filter(size=>c.games.length>=size).length*selectionCounts.length,0)
  let processed=0
  const folds=cohorts.flatMap(({date,games},d)=>{
    const period=d<split?'Validation':'Test'
    const matches=games.map(r=>r.match)
    const profiles=new Map<string,ReturnType<typeof selectMatches>>()
    const forecast={
      form:prepareForecasts(matches,'form',records,date,'day'),
      hybrid:prepareForecasts(matches,'hybrid',records,date,'day'),
    }
    return selectionSizes.filter(size=>games.length>=size).flatMap(size=>selectionCounts.map(count=>{
      const config={...v11Reference,count,fixed:size,simulations:128}
      const plans:Arm[]=[]
      const attempt=(label:string,group:Arm['group'],build:()=>Omit<Arm,'label'|'group'>)=>{
        try {plans.push({label,group,...build()})}
        catch(error) {plans.push({label,group,error:String(error)})}
      }
      for(const strategy of selectionStrategies) attempt(strategy,'Stratégies',()=>{
        const key=JSON.stringify([strategy,size,Math.min(count,3)])
        let selection=profiles.get(key)
        if(!selection) {
          selection=selectMatches(matches,size,config,strategy,{explain:count===4})
          profiles.set(key,selection)
        } else if(count===4 && selection.trace.rows.some(r=>r.selected && r.marginal===undefined)) {
          selection=selectMatches(matches,size,config,strategy)
          profiles.set(key,selection)
        }
        return {tickets:allocateScenarios(optimizeScenarios(selection.matches,config),config),trace:count===4?selection.trace:{...selection.trace,rows:[]}}
      })
      if(count===4) {
        attempt('Current Engine','Références',()=>({tickets:optimize(matches,config,undefined,undefined,false).tickets}))
        attempt('Matchs pivots','Références',()=>({tickets:optimize(matches,{...config,method:5,multiMarket:false,pivotAware:false,adaptiveMode:0},undefined,undefined,false).tickets}))
        attempt('Progressive 4','Références',()=>({tickets:buildLongTickets(matches,config,1,undefined,undefined,'strict',false).tickets}))
        attempt('V12 · Progressive + Global', 'Références',()=>({tickets:buildLongTickets(matches,config,5,undefined,undefined,'pillars',false).tickets}))
        attempt('V12.1 complet','Références',()=>({tickets:buildLastMile(matches,config,3,undefined,undefined,false).tickets}))
        attempt('V13 · Progressive','Références',()=>{
          const selected=profiles.get(JSON.stringify(['Set Optimizer',size,3]))!
          return {tickets:buildLongTickets(selected.matches,config,1,undefined,undefined,'strict',false).tickets,trace:selected.trace}
        })
      }
      if(count===4 && (size===4 || size===20)) {
        for(const factors of ablations) attempt('Ablation · '+factors,'Ablation',()=>{
          const selected=selectMatches(matches,size,config,'Set Optimizer',{ablation:factors,explain:false})
          return {tickets:allocateScenarios(optimizeScenarios(selected.matches,config),config),trace:selected.trace}
        })
        for(const mode of ['market','form','hybrid'] as const) attempt('Source · '+mode,'Forme',()=>{
          const source=mode==='market'?matches:forecast[mode]
          const selected=selectMatches(source,size,config,'Set Optimizer',{withForm:mode!=='market',explain:false})
          return {tickets:allocateScenarios(optimizeScenarios(selected.matches,config),config),trace:selected.trace}
        })
      }
      // Only after every strategy has generated its tickets.
      const actual=new Map(games.map(row=>[row.match.id,row.result]))
      const arms=plans.map(plan=>assess(plan,config,actual))
      progress(++processed/total)
      return {date,period,size,count,pool:matches.length,arms}
    }))
  })
  const labels=[...new Map(folds.flatMap(f=>f.arms.map(a=>[a.label,a.group] as const))).entries()]
  const summary=['Validation','Test'].flatMap(period=>selectionSizes.flatMap(size=>selectionCounts.flatMap(count=>labels.flatMap(([label,group])=>{
    const matching=folds.filter(f=>f.period===period && f.size===size && f.count===count)
      .filter(f=>f.arms.filter(a=>a.group===group).every(a=>a.hits))
    const rows=matching.flatMap(f=>f.arms.flatMap(a=>a.label===label && a.hits?[a]:[]))
    if(!rows.length) return []
    const countField=(field:'exactHits'|'exactPicks'|'dcHits'|'dcPicks')=>rows.reduce((s,r)=>s+(r[field] ?? 0),0)
    const stability=rows.flatMap(r=>r.trace?.stability===undefined?[]:[r.trace.stability])
    return [{period,size,count,label,group,dates:rows.length,minPool:Math.min(...matching.map(f=>f.pool)),maxPool:Math.max(...matching.map(f=>f.pool)),
      expected:mean(rows.map(r=>r.expected!)),best:mean(rows.map(r=>r.best!)),
      thresholds:lengthThresholds(size).map((hits,i)=>({hits,observed:mean(rows.map(r=>Number(r.best!>=hits))),model:mean(rows.map(r=>r.model![i]))})),
      concentration:mean(rows.map(r=>r.concentration!)),diversity:mean(rows.map(r=>r.diversity!)),effective:mean(rows.map(r=>r.effective!)),
      stability:stability.length?mean(stability):undefined,exactHits:countField('exactHits'),exactPicks:countField('exactPicks'),
      dcHits:countField('dcHits'),dcPicks:countField('dcPicks')}]
  }))))
  return {folds,summary,maxPool:max(cohorts.map(c=>c.games.length)),days:cohorts.length}
}
export type SelectionBenchmark=ReturnType<typeof benchmarkSelection>
