import { ticketStats } from './calculations'
import { knownBefore, dayStart, matchDay, matchInstant } from './temporalForm'
import type { HistoricalMatch } from './backtesting'
import { prepareForecasts } from './hybridForecast'
import { rankMatches, selectMatches } from './matchSelection'
import { buildLongTickets } from './longTicketBuilder'
import { buildLastMile } from './portfolioLastMile'
import { optimize } from './optimizer'
import { gapWeights, optimizeGap } from './perfectGap'
import { outcomeMass, portfolioForecast, type PortfolioForecast } from './dynamicCoverage'
import { allocateScenarios, optimizeScenarios } from './selectionPipeline'
import { validateTicket } from './generator'
import { v11Reference } from './sizeAdaptive'
import { singles, type Config, type Match, type Single, type Ticket } from './types'

export const dynamicModels=['Current','Pivot','Max Hit','Progressive','V12','V12.1','V13','V14','Recovery'] as const
export type DynamicModel=typeof dynamicModels[number]
export const dynamicLengths=[2,3,4,5,6,7,8,10,12,15,20,30]
export const objectives=['Équilibre','Précision','Couverture','Personnalisé'] as const
export type DynamicObjective=typeof objectives[number]
export interface DynamicRequest {
  day:string;budget:number;minimum:number;maximum:number;preferred?:number;objective:DynamicObjective;risk:number;
  form:boolean;limit:number;fixed?:{model?:DynamicModel;length?:number;count?:number}
}
export interface DynamicEvidence {
  day:string; availableAt:string; model:DynamicModel; length:number; count:number;
  perfect:number; high:number; near:number; forecast:number; best:number; expected:number; dc:number;
  concentration:number; diversity:number
}
export interface DynamicPortfolioConfiguration {
  modelId:DynamicModel;matchSelectionStrategy:string;matchCount:number;ticketCount:number;stakePerTicket:number;totalStake:number;
  objective:DynamicObjective;scenarioAllocation:string;confidenceLevel:'Faible'|'Modérée'
}
const mean=(values:number[])=>values.length?values.reduce((s,n)=>s+n,0)/values.length:0
const clamp=(n:number)=>Math.min(1,Math.max(0,n))
const roundMoney=(amount:number)=>Math.round(amount*100)
export function validateDynamicRequest(request:DynamicRequest) {
  const amounts=[request.budget,request.minimum,request.maximum,request.preferred ?? request.minimum]
  if(amounts.some(x=>!Number.isFinite(x) || x<=0 || Math.abs(x*100-roundMoney(x))>1e-5 || !Number.isSafeInteger(roundMoney(x))))
    throw new Error('Saisissez des montants positifs, avec au plus deux décimales.')
  if(request.minimum>request.maximum || request.preferred!==undefined && (request.preferred<request.minimum || request.preferred>request.maximum))
    throw new Error('La mise préférée doit être comprise entre les deux limites.')
  if(request.budget<request.minimum) throw new Error('Le budget est inférieur à la mise minimale.')
  if(!Number.isFinite(dayStart(request.day)) || !objectives.includes(request.objective) || !Number.isFinite(request.risk) ||
    request.risk<0 || request.risk>100 || !Number.isInteger(request.limit) || request.limit<8 || request.limit>120 ||
    request.fixed?.model && !dynamicModels.includes(request.fixed.model) ||
    request.fixed?.count!==undefined && (!Number.isInteger(request.fixed.count) || request.fixed.count<1 || request.fixed.count>20) ||
    request.fixed?.length!==undefined && !dynamicLengths.includes(request.fixed.length)) throw new Error('Vérifiez la journée et les réglages.')
}
export function allocateBudget(request:DynamicRequest,count:number,prudent:boolean) {
  const budget=roundMoney(request.budget), min=roundMoney(request.minimum), max=roundMoney(request.maximum)
  const target=roundMoney(request.preferred ?? request.budget/4)
  const available=prudent?Math.max(min*count,Math.floor(budget*.65)):budget
  const stake=Math.min(max,Math.max(min,target),Math.floor(Math.min(available,budget)/count))
  if(stake<min) return
  return {stake:stake/100,total:stake*count/100,remaining:(budget-stake*count)/100}
}
export function modelPerformance(evidence:DynamicEvidence[],before:string,model:DynamicModel,length:number,count:number) {
  const rows=evidence.filter(r=>r.model===model && r.length===length && r.count===count &&
    r.day<before && Date.parse(r.availableAt)<dayStart(before))
  const perfect=mean(rows.map(r=>r.perfect))
  const correction=rows.length>=2?Math.max(-.15,Math.min(.15,(perfect-mean(rows.map(r=>r.forecast)))*rows.length/(rows.length+8))):0
  return {days:rows.length,perfect,high:mean(rows.map(r=>r.high)),near:mean(rows.map(r=>r.near)),
    expected:mean(rows.map(r=>r.expected)),dc:mean(rows.map(r=>r.dc)),concentration:mean(rows.map(r=>r.concentration)),
    diversity:mean(rows.map(r=>r.diversity)),brier:mean(rows.map(r=>(r.forecast-r.perfect)**2)),
    stability:rows.length>=2?1-(Math.max(...rows.map(r=>r.best))-Math.min(...rows.map(r=>r.best)))/length:0,
    correction}
}
export function recoveryModel(evidence:DynamicEvidence[],day:string,length:number,count:number):DynamicModel {
  const current=modelPerformance(evidence,day,'Current',length,count)
  if(current.days<2) return 'Current'
  return (['V12','V12.1','V13'] as const).reduce<DynamicModel>((best,model)=>{
    const currentBest=modelPerformance(evidence,day,best,length,count)
    const challenger=modelPerformance(evidence,day,model,length,count)
    return challenger.days===current.days && challenger.perfect>currentBest.perfect?model:best
  },'Current')
}
export function dynamicSettings(length:number,count:number):Config {
  return {...v11Reference,fixed:length,count,overlap:100,exposure:0,favorites:1,simulations:1024,
    localIterations:120,evaluationBudget:18000,timeBudget:650}
}
type DayRank=ReturnType<typeof rankMatches>[number]
export function analyzeDynamicDay(pool:Match[],day:string,form:boolean,records:HistoricalMatch[],cutoff?:number) {
  const matches=[...new Map(pool.filter(m=>matchDay(m)===day && singles.every(o=>Number.isFinite(m.odds[o]) && m.odds[o]>1) &&
    (cutoff===undefined || m.date.length>10 && matchInstant(m)>cutoff)).map(m=>[m.id,m])).values()]
  const before=knownBefore(records,Math.min(dayStart(day),cutoff ?? Infinity))
  const scored=form?prepareForecasts(matches,'auto',before,day,'kickoff',before):matches.map(m=>({...m,forecast:undefined}))
  return {pool:scored,rows:rankMatches(scored,dynamicSettings(2,1),undefined,form)}
}
export function buildDynamicTickets(pool:Match[],config:Config,model:DynamicModel,evidence:DynamicEvidence[],day:string,ranked?:DayRank[],preview=false) {
  const current=(c=config)=>optimize(pool,c,undefined,undefined,false).tickets
  if(model==='Recovery') return buildDynamicTickets(pool,config,recoveryModel(evidence,day,config.fixed,config.count),evidence,day,ranked)
  if(model==='Pivot') return current({...config,method:5,pivotAware:true})
  if(model==='Max Hit') return current({...config,adaptiveMode:4})
  if(model==='Progressive') return buildLongTickets(pool,config,1,undefined,undefined,'strict',false).tickets
  if(model==='V12') return buildLongTickets(pool,config,5,undefined,undefined,'pillars',false).tickets
  if(model==='V12.1') return buildLastMile(pool,config,3,undefined,undefined,false).tickets
  if(model==='V14') return optimizeGap(current(),config,gapWeights,{criticalFirst:true})
  if(model==='V13') {
    const selected=preview && ranked?
      ranked.filter(r=>r.multiple.length).slice(0,config.fixed).map(r=>r.match):
      selectMatches(pool,config.fixed,config,'Set Optimizer',{explain:false,stability:false,withForm:pool.some(m=>!!m.forecast?.weight)}).matches
    if(selected.length!==config.fixed) throw new Error('Pas assez de marchés admissibles.')
    return allocateScenarios(optimizeScenarios(selected,config),config)
  }
  return current()
}
export interface DynamicCandidate {
  configuration:DynamicPortfolioConfiguration;tickets:Ticket[];forecast:PortfolioForecast;
  score:number;history:ReturnType<typeof modelPerformance>;remaining:number;effectiveModel:DynamicModel
}
export interface DynamicRecommendation {
  day:string;request:DynamicRequest;pool:Match[];analysis:DayRank[];candidates:DynamicCandidate[];
  searched:number;screened:number;failures:number;limited:boolean;historicalReplay:boolean;elapsed:number
}
function scorePortfolio(metrics:PortfolioForecast,history:ReturnType<typeof modelPerformance>,request:DynamicRequest,
  length:number,spent:number,model:DynamicModel) {
  const risk=request.objective==='Précision'?0:request.objective==='Couverture'?1:request.objective==='Personnalisé'?request.risk/100:.5
  const historicalWeight=Math.min(.35,history.days/(history.days+10))
  const p=clamp(metrics.perfect+history.correction)
  const almostPerfect=Math.max(0,metrics.high-metrics.perfect)
  const near=Math.max(0,metrics.near-metrics.high)
  const modeled=(.76-.27*risk)*p+.12*almostPerfect+.05*near+
    (.03+.17*risk)*metrics.coverage+(.02+.11*risk)*metrics.diversity+.04*metrics.expected/length
  const observed=.76*history.perfect+.17*(history.high-history.perfect)+.07*(history.near-history.high)-.08*history.brier
  const weakComparison=!request.fixed?.model && model!=='Current' && history.days<2?.012:0
  return (1-historicalWeight)*modeled+historicalWeight*observed-.13*metrics.concentration-.025*metrics.similarity
    -.04*metrics.critical-weakComparison+.025*spent/request.budget
}

export function optimizeDynamicPortfolio(input:Match[],request:DynamicRequest,evidence:DynamicEvidence[],records:HistoricalMatch[],
  progress:(fraction:number)=>void=()=>{},cutoff?:number):DynamicRecommendation {
  const started=performance.now()
  validateDynamicRequest(request)
  const {pool,rows}=analyzeDynamicDay(input,request.day,request.form,records,cutoff)
  if(pool.length<2) throw new Error('Deux matchs admissibles avec des cotes sont nécessaires pour cette journée.')
  const maxCount=Math.min(20,Math.floor(roundMoney(request.budget)/roundMoney(request.minimum)))
  const counts=request.fixed?.count!==undefined?[request.fixed.count]:[...new Set([1,2,3,4,5,6,8,10,12,15,20,maxCount])].filter(c=>c<=maxCount)
  const lengths=dynamicLengths.filter(n=>n<=pool.length && (request.fixed?.length===undefined || n===request.fixed.length))
  const pairs=lengths.flatMap(length=>counts.map(count=>({length,count}))).filter(p=>p.count<=maxCount)
  if(!pairs.length) throw new Error('La configuration dépasse le pool ou le budget disponible.')
  const forecastCache=new Map<string,PortfolioForecast>()
  const models=request.fixed?.model?[request.fixed.model]:dynamicModels
  let screened=0,searched=0,failures=0
  const deadline=performance.now()+Math.max(4500,request.limit*200)
  function candidate(tickets:Ticket[],model:DynamicModel,length:number,count:number,iterations:number):DynamicCandidate {
    const config=dynamicSettings(length,count)
    if(tickets.length!==count || tickets.some((t,i)=>t.picks.length!==length ||
      validateTicket(t.picks,{...config,method:t.method},tickets.filter((_,j)=>j!==i)))) throw new Error('Portefeuille incomplet ou inadmissible.')
    const history=modelPerformance(evidence,request.day,model,length,count)
    const confidenceLevel=history.days>=5?'Modérée':'Faible'
    const money=allocateBudget(request,count,confidenceLevel==='Faible')
    if(!money) throw new Error('Mise minimum indisponible.')
    if(tickets.some(t=>!Number.isFinite(ticketStats({...t,stake:money.stake}).gross))) throw new Error('Gain théorique hors plage.')
    const key=JSON.stringify(tickets.map(t=>t.picks.map(p=>[p.match.id,p.market])))+'|'+iterations
    let forecast=forecastCache.get(key)
    if(!forecast){forecast=portfolioForecast(tickets,config,iterations);forecastCache.set(key,forecast)}
    if(count>1 && forecast.similarity>.90) throw new Error('Portefeuille trop redondant.')
    const effectiveModel=model==='Recovery'?recoveryModel(evidence,request.day,length,count):model
    return {configuration:{modelId:model,matchSelectionStrategy:effectiveModel==='V13'?'Set Optimizer':'Sélection du moteur retenu',matchCount:length,
      ticketCount:count,stakePerTicket:money.stake,totalStake:money.total,objective:request.objective,
      scenarioAllocation:effectiveModel==='V13'?'Allocation par couverture marginale':effectiveModel==='V14'?'Réallocation V14':'Allocation du moteur retenu',
      confidenceLevel},tickets:tickets.map(t=>({...t,stake:money.stake})),forecast,
      score:scorePortfolio(forecast,history,request,length,money.total,model),history,remaining:money.remaining,effectiveModel}
  }
  const shortcuts=pairs.map(({length,count},index)=>{
    let score=-Infinity
    if(performance.now()<deadline) {
      try {
        const config=dynamicSettings(length,count)
        const sample=buildDynamicTickets(pool,config,'V13',evidence,request.day,rows,true)
        score=candidate(sample,'V13',length,count,384).score
      } catch { failures++ }
      screened++
    }
    progress(.33*(index+1)/pairs.length)
    return {length,count,score}
  }).sort((a,b)=>b.score-a.score || a.count-b.count || a.length-b.length)
  const perPair=models.length===1?1:3
  const finalists=Math.max(2,Math.floor(request.limit/perPair))
  const shortlist=[...new Map([...shortcuts.slice(0,Math.ceil(finalists*.66)),
    ...lengths.flatMap(length=>shortcuts.find(c=>c.length===length) ?? [])]
    .map(c=>[c.length+':'+c.count,c])).values()].slice(0,finalists)
  const queue=shortlist.map(pair=>{
    const ranked=models.filter(m=>m!=='Current').map(model=>({model,h:modelPerformance(evidence,request.day,model,pair.length,pair.count)}))
      .sort((a,b)=>b.h.days-a.h.days || b.h.perfect-a.h.perfect || b.h.high-a.h.high || a.h.brier-b.h.brier)
    const chosen=request.fixed?.model?[request.fixed.model]:
      ['Current',...(ranked.some(m=>m.h.days>=2)?ranked.slice(0,2).map(m=>m.model):['V13','Max Hit'])] as DynamicModel[]
    return {pair,chosen:[...new Set(chosen)]}
  }).flatMap(({pair,chosen})=>chosen.map(model=>({...pair,model}))).slice(0,request.limit)
  const candidates:DynamicCandidate[]=[]
  const built=new Map<string,Ticket[]>()
  const seen=new Set<string>()
  for(const {model,length,count} of queue) {
    if(searched && (candidates.length || searched>=3) && performance.now()>=deadline) break
    searched++
    try {
      const key=(model==='Recovery'?recoveryModel(evidence,request.day,length,count):model)+':'+length+':'+count
      let tickets=built.get(key)
      if(!tickets){tickets=buildDynamicTickets(pool,dynamicSettings(length,count),model,evidence,request.day);built.set(key,tickets)}
      const entry=candidate(tickets,model,length,count,1536)
      const fingerprint=JSON.stringify(entry.tickets.map(t=>t.picks.map(p=>p.match.id+':'+p.market).sort()).sort())
      if(!seen.has(fingerprint)){seen.add(fingerprint);candidates.push(entry)}
    } catch {failures++}
    progress(.33+.65*searched/queue.length)
  }
  if(!candidates.length) throw new Error('Aucun portefeuille fiable dans les limites de budget et de calcul demandées.')
  const ranked=candidates.sort((a,b)=>b.score-a.score || a.configuration.totalStake-b.configuration.totalStake).slice(0,4)
  for(const entry of ranked) {
    entry.forecast=portfolioForecast(entry.tickets,dynamicSettings(entry.configuration.matchCount,entry.configuration.ticketCount),8192)
    entry.score=scorePortfolio(entry.forecast,entry.history,request,entry.configuration.matchCount,entry.configuration.totalStake,entry.configuration.modelId)
  }
  const viable=ranked.filter(entry=>entry.forecast.near>0 || entry.history.days>=2 && entry.history.near>0)
  if(!viable.length) throw new Error('Les simulations et l’historique sont insuffisants pour recommander cette configuration.')
  viable.sort((a,b)=>b.score-a.score)
  progress(1)
  return {day:request.day,request,pool,analysis:rows,candidates:viable,searched,screened,failures,
    historicalReplay:cutoff===undefined,elapsed:performance.now()-started,limited:searched<queue.length || screened<pairs.length}
}

export function settleDynamic(tickets:Ticket[],results:ReadonlyMap<string,Single>) {
  return tickets.map(ticket=>{
    const settled=ticket.picks.every(p=>results.has(p.match.id))
    const hits=ticket.picks.filter(p=>outcomeMass(p.market,results.get(p.match.id)))
    return {settled,hits:hits.length,exact:hits.filter(p=>p.market.length===1).length,dc:hits.filter(p=>p.market.length>1).length,
      errors:ticket.picks.flatMap(p=>results.has(p.match.id) && !outcomeMass(p.market,results.get(p.match.id))?[{
        match:p.match.home+' – '+p.match.away,pick:p.market,actual:results.get(p.match.id)
      }]:[]),gross:settled && hits.length===ticket.picks.length?ticketStats(ticket).gross:0}
  })
}
