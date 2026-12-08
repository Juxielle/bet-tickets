import type { HistoricalMatch } from './backtesting'
import { ticketStats } from './calculations'
import { kickoffCohorts } from './chronology'
import { generate, validateTicket } from './generator'
import { buildLongTickets } from './longTicketBuilder'
import { selectMatches } from './matchSelection'
import { optimize } from './optimizer'
import { gapMarkets, gapWeights, meanGap, optimizeGap } from './perfectGap'
import { analyzePerfectGap } from './perfectGapAnalysis'
import { buildLastMile } from './portfolioLastMile'
import { similarity } from './portfolio'
import { covers, simulate } from './simulation'
import { allocateScenarios, optimizeScenarios } from './selectionPipeline'
import { methods } from './strategies'
import { dayStart, knownBefore } from './temporalForm'
import { v11Reference } from './sizeAdaptive'
import { defaults, type Config, type Match, type Run, type Single, type Ticket } from './types'

export const auditSizes=[5,4,6,10,20]
type Diagnosis=Extract<ReturnType<typeof analyzePerfectGap>,{settled:true}>
const names=['Current','V12','V12.1','V13','V14-H'] as const
type Version=typeof names[number]
type Candidate={label:string;group:string;config:Config;tickets?:Ticket[];error?:string}
type AuditRow={label:string;group:string;error?:string;metrics?:ReturnType<typeof auditPortfolio>}
const controls={matchSelection:0,lastMile:0,longBuilder:0,sizeAdaptive:0}

export function auditPortfolio(tickets:Ticket[],config:Config,outcomes:ReadonlyMap<string,Single>,pool:Match[]) {
  if(tickets.length!==config.count || tickets.some(t=>t.picks.length!==config.fixed)) {
    throw new Error('Génération incomplète. '+tickets.length+' / '+config.count+' tickets.')
  }
  const issues=[...new Set(tickets.flatMap((t,i)=>{
    const issue=validateTicket(t.picks,{...config,method:t.method,stake:t.stake},tickets.filter((_,j)=>j!==i))
    return issue?[issue]:[]
  }))]
  if(config.budget && tickets.reduce((sum,t)=>sum+t.stake,0)>config.budget+1e-9) issues.push('Budget total dépassé.')
  const diagnostic=analyzePerfectGap(tickets,outcomes,config,pool)
  const known=diagnostic.settled
  const {rows,metrics}=diagnostic
  const minimum=meanGap(tickets.flatMap((t,i)=>tickets.slice(i+1).map(q=>similarity(t.picks,q.picks).selectionJaccard)))
  let exactHits=0,exactPicks=0,dcHits=0,dcPicks=0
  for(const {picks} of tickets) for(const pick of picks) {
    const actual=outcomes.get(pick.match.id)
    const correct=Number(actual!==undefined && covers(pick.market,actual))
    if(pick.market.length===1){exactPicks++;exactHits+=correct}
    else {dcPicks++;dcHits+=correct}
  }
  const best=known?diagnostic.best:undefined
  const labels={A:'PREDICTION_ERROR',B:'SCENARIO_SELECTION_ERROR',C:'DOUBLE_CHANCE_ERROR',
    D:'PORTFOLIO_ALLOCATION_ERROR',E:'MATCH_SELECTION_ERROR',F:'DIVERSIFICATION_ERROR',
    G:'CONSTRUCTION_ERROR',H:'PREDICTION_ERROR'}
  const losses=best?.errors.map(e=>({...e,classification:labels[e.primary],signals:[...new Set(e.causes.map(c=>labels[c]))]}))
  const sim=simulate([tickets],{iterations:2048,seed:config.seed^7691})[0]
  const thresholds=[config.fixed,Math.ceil(config.fixed*.9),Math.ceil(config.fixed*.8)]
  const modeled=thresholds.map(n=>n===config.fixed?metrics.perfect:Math.max(metrics.perfect,sim.maximumDistribution.slice(n).reduce((a,b)=>a+b,0)))
  return {issues,best:best?.hits, bestIndex:best?.index, losses,hits:known?diagnostic.hits:undefined,
    perfectTickets:known?diagnostic.hits.filter(n=>n===config.fixed).length:undefined,
    meanHits:known?meanGap(diagnostic.hits):undefined,observed:known?thresholds.map(n=>Number(diagnostic.best.hits>=n)):undefined,
    modeled,perfectOne:meanGap(tickets.map(t=>ticketStats(t).chance)),exactHits:known?exactHits:undefined,exactPicks,
    dcHits:known?dcHits:undefined,dcPicks,top2:metrics.top2,similarity:minimum,marketCoverage:meanGap(rows.map(r=>1-r.ranked.reduce(
      (sum,o,i)=>sum+(r.hitCounts[i]?0:r.probability[o]),0))),available:meanGap(rows.map(r=>r.available.length)),
    poolAvailable:meanGap(pool.map(m=>gapMarkets(m,config).available.length))}
}

function addCandidate(plans:Candidate[],label:string,group:string,config:Config,build:()=>Ticket[]) {
  try {plans.push({label,group,config,tickets:build()})}
  catch(error) {plans.push({label,group,config,error:error instanceof Error?error.message:String(error)})}
}

export function regressionPlans(pool:Match[],settings:Config,includeMethods=false) {
  const config={...settings,...controls}
  const shared={...config,overlap:100,overlapCount:0,exposure:0}
  const plans:Candidate[]=[]
  const add=(label:string,group:string,build:()=>Ticket[],c=config)=>addCandidate(plans,label,group,c,build)
  const current=()=>optimize(pool,config,undefined,undefined,false).tickets
  add('Current','Versions',current)
  const baseline=plans[0].tickets
  add('V12','Versions',()=>buildLongTickets(pool,config,1,undefined,undefined,'strict',false).tickets)
  add('V12.1','Versions',()=>buildLastMile(pool,config,3,undefined,undefined,false).tickets)
  const v13=()=>selectMatches(pool,config.fixed,shared,'Set Optimizer',{explain:false,stability:false}).matches
  add('V13','Versions',()=>{
    if(config.overlap<100 || config.overlapCount>0 && config.overlapCount<config.fixed || config.exposure>0 && config.exposure<config.count) {
      throw new Error('V13 requiert une autorisation explicite de partager les cinq à vingt matchs.')
    }
    return allocateScenarios(optimizeScenarios(v13(),config),config)
  })
  add('V14-H','Versions',()=>optimizeGap(baseline ?? current(),config,gapWeights,{criticalFirst:true}))
  const compare=(label:string,build:()=>Ticket[],c=config)=>add(label,'Ablations',build,c)
  // Each A–F arm stays with the documented parent engine for its comparison.
  compare('A · Sans sélection V13 (même allocation)',()=>allocateScenarios(optimizeScenarios((baseline ?? current())[0].picks.map(p=>p.match),shared),shared),shared)
  compare('A · V13 avec partage',()=>allocateScenarios(optimizeScenarios(v13(),shared),shared),shared)
  compare('B · Sans optimisation du portefeuille Current',()=>generate(pool,config))
  compare('C · V12.1 sans réallocation finale',()=>buildLongTickets(pool,config,1,undefined,undefined,'strict',false,
    {order:'coverage',protectLeader:true}).tickets)
  compare('D · Sans passe de raffinement des marchés',()=>optimize(pool,config,undefined,undefined,false,{skipMarketRefinement:true}).tickets)
  const noPivot={...config,disableAdaptivePivot:true,pivotCoverage:0}
  compare('E · Sans pivots adaptatifs',()=>optimize(pool,noPivot,undefined,undefined,false).tickets,noPivot)
  compare('F · Sans V14',()=>baseline ?? current())
  compare('G · Sans couches expérimentales',()=>generate(pool,noPivot),noPivot)
  const isolated={...config,overlap:defaults.overlap,overlapCount:defaults.overlapCount,exposure:defaults.exposure}
  compare('Réglages partagés isolés (seuil standard)',()=>optimize(pool,isolated,undefined,undefined,false).tickets,isolated)
  const leaked={...isolated,overlap:100,overlapCount:0,exposure:0}
  compare('Réglages partagés hérités de V13',()=>optimize(pool,leaked,undefined,undefined,false).tickets,leaked)
  if(includeMethods) for(let method=1;method<methods.length;method++) {
    const c={...config,method}
    add(methods[method],'Méthodes',()=>method===config.method && baseline?baseline:optimize(pool,c,undefined,undefined,false).tickets,c)
  }
  return plans
}

function evaluate(p:Candidate,actual:ReadonlyMap<string,Single>,pool:Match[]):AuditRow {
  try {
    return {label:p.label,group:p.group,error:p.error,metrics:p.tickets && auditPortfolio(p.tickets,p.config,actual,pool)}
  } catch(error) {return {label:p.label,group:p.group,error:error instanceof Error?error.message:String(error)}}
}

interface Training {date:string;games:HistoricalMatch[];rows:AuditRow[]}
function recoverySource(history:Training[],before:string):Version {
  const comparable=history.filter(h=>h.date<before && knownBefore(h.games,dayStart(before)).length===h.games.length)
  if(comparable.length<2) return 'Current'
  const score=(model:Version)=>{
    const metrics=comparable.map(day=>day.rows.find(r=>r.group==='Versions' && r.label===model)?.metrics)
    if(metrics.some(m=>m?.perfectTickets===undefined || m.issues.length)) return -1
    return metrics.filter(m=>m!.perfectTickets!>0).length
  }
  return names.reduce((best,next)=>next==='V14-H' || score(next)<=score(best)?best:next,'Current')
}

export function regressionBenchmark(records:HistoricalMatch[],progress:(p:number)=>void=()=>{}) {
  const cohorts=kickoffCohorts(records,Infinity).filter(d=>d.games.length>=5)
  const history=new Map<number,Training[]>()
  const total=cohorts.reduce((sum,d)=>sum+auditSizes.filter(size=>size<=d.games.length).length,0)
  let done=0
  const folds=cohorts.flatMap(({date,games},index)=>{
    const pool=games.map(r=>r.match)
    return auditSizes.filter(size=>size<=pool.length).map(size=>{
      // Same historical comparator preset as the V13 and V14 reports, with fixed size and count.
      const config={...v11Reference,count:4,fixed:size}
      const source=recoverySource(history.get(size) ?? [],date)
      const plans=regressionPlans(pool,config,size===5)
      const recovery=plans.find(p=>p.group==='Versions' && p.label===source)
      if(recovery) plans.push({...recovery,label:'V14.1 Recovery',group:'Versions'})
      const actual=new Map(games.flatMap(r=>!r.status || r.status==='final'?[[r.match.id,r.result] as const]:[]))
      const rows=plans.map(p=>evaluate(p,actual,pool))
      if(index<Math.ceil(cohorts.length/2)) history.set(size,[...history.get(size) ?? [],{date,games,rows}])
      progress(++done/total)
      return {date,size,pool:pool.length,rows,source,period:index<Math.ceil(cohorts.length/2)?'Entraînement':'Test'}
    })
  })
  const summary=['Entraînement','Test'].flatMap(period=>auditSizes.flatMap(size=>{
    const days=folds.filter(f=>f.period===period && f.size===size)
    const keys=[...new Map(days.flatMap(f=>f.rows.map(r=>[r.label,r.group] as const))).entries()]
    return keys.flatMap(([label,group])=>{
      const rows=days.flatMap(f=>f.rows.filter(r=>r.label===label && r.metrics?.observed && !r.metrics.issues.length).map(r=>r.metrics!))
      if(!rows.length) return []
      return [{label,group,size,period,dates:rows.length,perfectTickets:rows.reduce((s,r)=>s+r.perfectTickets!,0),
        best:Math.max(...rows.map(r=>r.best!)),meanBest:meanGap(rows.map(r=>r.best!)),meanHits:meanGap(rows.map(r=>r.meanHits!)),
        n4:rows.reduce((s,r)=>s+r.hits!.filter(n=>n===4).length,0),n3:rows.reduce((s,r)=>s+r.hits!.filter(n=>n===3).length,0),
        observed:[0,1,2].map(i=>meanGap(rows.map(r=>r.observed![i]))),modeled:[0,1,2].map(i=>meanGap(rows.map(r=>r.modeled[i]))),
        one:meanGap(rows.map(r=>r.perfectOne)),exactHits:rows.reduce((s,r)=>s+r.exactHits!,0),exactPicks:rows.reduce((s,r)=>s+r.exactPicks,0),
        dcHits:rows.reduce((s,r)=>s+r.dcHits!,0),dcPicks:rows.reduce((s,r)=>s+r.dcPicks,0),top2:meanGap(rows.map(r=>r.top2)),
        similarity:meanGap(rows.map(r=>r.similarity)),available:meanGap(rows.map(r=>r.poolAvailable))}]
    })
  }))
  return {folds,summary}
}

export function auditSavedRegression(runs:Run[],records:HistoricalMatch[]) {
  const actual=new Map(records.flatMap(r=>!r.status || r.status==='final'?[[r.match.id,r.result] as const]:[]))
  return runs.map(run=>{
    const config={...defaults,...run.config,fixed:5,count:4}
    const pool=run.replay?.pool ?? [...new Map(run.tickets.flatMap(t=>t.picks.map(p=>[p.match.id,p.match] as const))).values()]
    const label=run.optimization?.algorithm ?? methods[config.method]
    const saved=evaluate({label,group:'Tickets enregistrés',config,tickets:run.tickets},actual,pool)
    const exactInput=Boolean(run.replay && !run.replay.forced && config.predictionMode==='market' &&
      (run.replay.entry==='competition' || !config.qualityHistory && config.matchSelection!==6 && !config.sizeAdaptive))
    return {id:run.id,date:run.date,label,pool:pool.length,exactInput,saved}
  })
}

export type RegressionBenchmark=ReturnType<typeof regressionBenchmark>
