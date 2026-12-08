import { type HistoricalMatch } from './backtesting'
import { kickoffCohorts } from './chronology'
import { makePick, validateTicket } from './generator'
import { buildLongTickets } from './longTicketBuilder'
import { selectMatches } from './matchSelection'
import { optimize } from './optimizer'
import { gapFeatures, gapMarkets, gapMetrics, gapModes, gapWeights, meanGap, optimizeGap, type GapFeature, type GapWeights } from './perfectGap'
import { analyzePerfectGap } from './perfectGapAnalysis'
import { buildLastMile } from './portfolioLastMile'
import { randomSource } from './random'
import { allocateScenarios, optimizeScenarios } from './selectionPipeline'
import { simulate } from './simulation'
import { v11Reference } from './sizeAdaptive'
import { dayStart, knownBefore } from './temporalForm'
import type { Config, Match, Single, Ticket } from './types'

export const gapCounts=[1,2,4,6,10,20]
type Diagnosis=Extract<ReturnType<typeof analyzePerfectGap>,{settled:true}>
type Features=Record<GapFeature,number>
type GapArm={model:string;group:string;error?:string;diagnosis?:Omit<Diagnosis,'rows'>;
  modeled?:number[];characteristics?:Features;patternScore?:number;rows?:Diagnosis['rows'];tickets?:Ticket[]}
type Sample={success:boolean;features:Features}
const label=(feature:GapFeature)=>'Transfert · '+feature
const zero:GapWeights={perfect:1,top2:0,dc:0,gap:0,critical:0,expected:0,concentration:0,similarity:0}

function features(d:Diagnosis):Features {
  const m=d.metrics
  return {top2:m.top2,dc:m.dc,gap:1-m.gap,concentration:1-m.concentration,pivot:m.pivot,similarity:1-m.similarity,
    selection:meanGap(d.rows.map(r=>r.probability[r.ranked[0]]))}
}

export function learnGapPatterns(past:Sample[]) {
  const winners=past.filter(s=>s.success)
  const others=past.filter(s=>!s.success)
  const deltas=Object.fromEntries(gapFeatures.map(feature=>[feature,winners.length && others.length?
    meanGap(winners.map(s=>s.features[feature]))-meanGap(others.map(s=>s.features[feature])):0])) as Features
  const score=(values:Features)=>{
    const normalization=gapFeatures.reduce((sum,f)=>sum+Math.abs(deltas[f]),0)
    return normalization?gapFeatures.reduce((sum,f)=>sum+Math.abs(deltas[f])*(deltas[f]<0?1-values[f]:values[f]),0)/normalization:undefined
  }
  return {deltas,winners:winners.length,others:others.length,score}
}

function baselines(pool:Match[],config:Config,random:boolean) {
  const rng=randomSource(config.seed^417)
  const rows=pool.map(match=>({match,...gapMarkets(match,config)})).sort((a,b)=>
    b.analysis.probability[b.analysis.favorite]-a.analysis.probability[a.analysis.favorite])
  const output:Ticket[]=[]
  for(let i=0;i<config.count*300 && output.length<config.count;i++) {
    const order=random?rows.map(r=>({r,sort:rng()})).sort((a,b)=>a.sort-b.sort).map(x=>x.r):
      i===0?rows:[...rows.slice(0,config.fixed-1-(i-1)%config.fixed),
        ...rows.slice(config.fixed+Math.floor((i-1)/config.fixed),config.fixed+Math.floor((i-1)/config.fixed)+1),
        ...rows.slice(config.fixed-1-(i-1)%config.fixed)]
    const picks=order.slice(0,config.fixed).flatMap(({match,analysis,available})=>{
      const selection=random?available[Math.floor(rng()*available.length)]:makePick(match,analysis.favorite,analysis)
      return selection?[selection]:[]
    })
    if(!validateTicket(picks,config,output)) output.push({id:'baseline-'+output.length,method:config.method,stake:config.stake,picks})
  }
  if(output.length!==config.count) throw new Error('Baseline : pas assez de tickets compatibles.')
  return output
}

function generateGapPlans(pool:Match[],config:Config,weights:GapWeights,patterns:Features,fullGrid:boolean,only?:ReadonlySet<string>) {
  const plans:{model:string;group:string;tickets?:Ticket[];error?:string}[]=[]
  const attempt=(model:string,group:string,build:()=>Ticket[])=>{
    if(only && !only.has(model)) return
    try {plans.push({model,group,tickets:build()})}
    catch(error) {plans.push({model,group,error:error instanceof Error?error.message:String(error)})}
  }
  const group='Modèles'
  const current=()=>optimize(pool,config,undefined,undefined,false).tickets
  attempt('Current',group,current)
  if(fullGrid) {
    attempt('Pivot',group,()=>optimize(pool,{...config,method:5,multiMarket:false,adaptiveMode:0},undefined,undefined,false).tickets)
    attempt('Progressive',group,()=>buildLongTickets(pool,config,1,undefined,undefined,'strict',false).tickets)
    attempt('V12',group,()=>buildLongTickets(pool,config,5,undefined,undefined,'pillars',false).tickets)
    attempt('V12.1',group,()=>buildLastMile(pool,config,3,undefined,undefined,false).tickets)
  }
  const selectedPool=()=>selectMatches(pool,config.fixed,config,'Set Optimizer',{explain:false,stability:false}).matches
  const v13=()=>allocateScenarios(optimizeScenarios(selectedPool(),config),config)
  attempt('V13',group,v13)
  attempt('Baseline Random',group,()=>baselines(pool,config,true))
  attempt('Baseline Top1',group,()=>baselines(pool,config,false))
  const initial=plans[0].tickets
  if(!initial) return plans
  const metricsCache=new Map<string,ReturnType<typeof gapMetrics>>()
  const measure=(tickets:Ticket[])=>{
    const key=JSON.stringify(tickets.map(t=>t.picks.map(p=>[p.match.id,p.market,p.probability])))
    const existing=metricsCache.get(key)
    if(existing) return existing
    const metrics=gapMetrics(tickets,config)
    metricsCache.set(key,metrics)
    return metrics
  }
  const base={...zero,perfect:weights.perfect}
  const refine=(w:GapWeights,criticalFirst=false,pivot=0,top1=0)=>optimizeGap(initial,config,w,{criticalFirst,pivot,top1,measure})
  attempt('V14-H',group,()=>refine(weights,true))
  if(fullGrid) {
    const ref='Ablations'
    const top2={top2:weights.top2}
    const dc={dc:weights.dc}
    const gap={gap:weights.gap}
    attempt('V14-A',ref,()=>refine(base,true))
    attempt('V14-B',ref,()=>refine({...base,...top2}))
    attempt('V14-C',ref,()=>refine({...base,...dc}))
    attempt('V14-D',ref,()=>refine({...base,...gap}))
    attempt('V14-E',ref,()=>refine({...base,...top2,...dc}))
    attempt('V14-F',ref,()=>refine({...base,...top2,...dc,...gap}))
    const learned=gapFeatures.reduce((w,f)=>f==='selection'||f==='pivot'?w:{...w,[f]:weights[f]*Math.max(-1,Math.min(1,patterns[f]*4))},base)
    attempt('V14-G',ref,()=>optimizeGap(patterns.selection>.05?(plans.find(p=>p.model==='V13')?.tickets ?? initial):initial,
      config,learned,{measure,pivot:Math.max(-.08,Math.min(.08,patterns.pivot))}))
    for(const mode of gapModes) attempt(mode,'Allocations',()=>refine(
      mode==='Precision'?base:mode==='Top2'?{...base,...top2}:mode==='DC'?{...base,...dc}:weights,false,0,mode==='Precision'?.10:0))
    for(const feature of gapFeatures) attempt(label(feature),'Transferts',()=>{
      if(feature==='selection') return optimize(selectedPool(),config,undefined,undefined,false).tickets
      if(feature==='pivot') return refine(base,false,patterns.pivot)
      return refine({...base,[feature]:weights[feature]})
    })
  }
  return plans
}

export function benchmarkPerfectGap(records:HistoricalMatch[],weights:GapWeights=gapWeights,threshold=.15,
  progress:(p:number)=>void=()=>{},counts:readonly number[]=gapCounts,only?:ReadonlySet<string>) {
  const cohorts=kickoffCohorts(records,Infinity).filter(f=>f.games.length>=12)
  const validation=Math.ceil(cohorts.length/2)
  const grid=[...counts.map(count=>({count,size:10})),{count:4,size:8},{count:4,size:12}]
  const history:{games:HistoricalMatch[];samples:Sample[]}[]=[]
  let total=0
  const folds=cohorts.flatMap(({date,games},index)=>{
    const pool=games.map(r=>r.match)
    const patterns=learnGapPatterns(history.filter(h=>knownBefore(h.games,dayStart(date)).length===h.games.length).flatMap(h=>h.samples))
    const samples:Sample[]=[]
    const result=grid.map(({size,count})=>{
      const cfg={...v11Reference,count,fixed:size,simulations:128}
      const plans=generateGapPlans(pool,cfg,weights,patterns.deltas,size===10,only)
      // Only after all tickets for this comparison have been generated.
      const actual=new Map<string,Single>(games.flatMap(r=>!r.status || r.status==='final'?[[r.match.id,r.result]]:[]))
      const arms=plans.map<GapArm>(p=>{
        if(!p.tickets) return {model:p.model,group:p.group,error:p.error}
        const diagnosis=analyzePerfectGap(p.tickets,actual,cfg,pool,threshold)
        if(!diagnosis.settled) return {model:p.model,group:p.group,error:'Résultats définitifs incomplets.'}
        const characteristics=features(diagnosis)
        if(size===10 && count===4 && p.group==='Modèles' && !p.model.startsWith('Baseline') && p.model!=='V14-H') {
          samples.push({success:diagnosis.perfect,features:characteristics})
        }
        const [sim]=simulate([p.tickets],{iterations:512,seed:cfg.seed^575})
        const modeled=[0,1,2,3].map(offset=>offset===0?diagnosis.metrics.perfect:
          Math.max(diagnosis.metrics.perfect,sim.maximumDistribution.slice(size-offset).reduce((a,b)=>a+b,0)))
        const {rows,...compact}=diagnosis
        return {model:p.model,group:p.group,diagnosis:compact,modeled,characteristics,patternScore:patterns.score(characteristics),
          ...(count===4?{rows,tickets:p.tickets}:{})}
      })
      progress(++total/(cohorts.length*grid.length))
      return {date,period:index<validation?'Validation':'Test',size,count,pool:pool.length,arms,
        patterns:{deltas:patterns.deltas,winners:patterns.winners,others:patterns.others}}
    })
    history.push({games,samples})
    return result
  })
  const summary=['Validation','Test'].flatMap(period=>grid.flatMap(({size,count})=>{
    const eligible=folds.filter(f=>f.period===period && f.size===size && f.count===count)
    const keys=[...new Map(eligible.flatMap(f=>f.arms.map(a=>[a.model,a.group] as const))).entries()]
    return keys.flatMap(([model,group])=>{
      const rows=eligible.flatMap(f=>f.arms.filter(a=>a.model===model && a.diagnosis))
      if(!rows.length) return []
      const get=(fn:(d:Diagnosis['metrics'])=>number)=>meanGap(rows.map(a=>fn(a.diagnosis!.metrics)))
      return [{period,size,count,model,group,dates:rows.length,
        thresholds:[0,1,2,3].map(i=>({hits:size-i,observed:meanGap(rows.map(a=>Number(a.diagnosis!.best.hits>=size-i))),
          modeled:meanGap(rows.map(a=>a.modeled![i]))})),
        best:meanGap(rows.map(a=>a.diagnosis!.best.hits)),
        lastMatch:rows.reduce((n,a)=>n+a.diagnosis!.near.length,0)/(rows.length*count),
        distances:rows.map(a=>a.diagnosis!.distance),
        top2:get(m=>m.top2),dc:get(m=>m.dc),gap:get(m=>m.gap),similarity:get(m=>m.similarity),
        patternScore:meanGap(rows.flatMap(a=>a.patternScore===undefined?[]:[a.patternScore]))}]
    })
  }))
  return {folds,summary,maxPool:Math.max(0,...cohorts.map(c=>c.games.length))}
}

export type PerfectGapBenchmark=ReturnType<typeof benchmarkPerfectGap>
