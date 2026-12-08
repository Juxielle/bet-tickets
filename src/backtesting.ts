import { dayStart, knownBefore, matchDay } from './temporalForm'
import { analyze, ticketStats } from './calculations'
import { covers } from './simulation'
import { randomSource } from './random'
import { mean } from './portfolio'
import { scoreScenarios, type MarketScenario } from './scoring'
import { defaults, singles, type Match, type Run, type Single } from './types'
export interface HistoricalMatch { match:Match; result:Single; status?:'final'|'scheduled'|'cancelled'|'abandoned'; finalAt?:string; goals?:{home:number;away:number}; observedAt?:string; scenarios?:MarketScenario[] }
const bin = (p:number)=>Math.min(9,Math.floor(p*10))
type Probabilities = Record<Single,number>
function losses(p:Probabilities,y:Single) {
  return {brier:singles.reduce((sum,k)=>sum+(p[k]-Number(k===y))**2,0),logLoss:-Math.log(Math.max(1e-12,p[y]))}
}
function scoreCalibration(train:HistoricalMatch[],test:HistoricalMatch[]) {
  const observations=(rows:HistoricalMatch[])=>rows.flatMap(({match,result})=>
    scoreScenarios(match,defaults).filter(s=>s.odds!==undefined).map(s=>({score:s.score,won:Number(covers(s.market,result))})))
  const samples=observations(train)
  const ordered=samples.map(row=>row.score).sort((a,b)=>a-b)
  const limits=[.2,.4,.6,.8].map(q=>ordered[Math.floor(q*ordered.length)])
  const bucket=(score:number)=>{
    const index=limits.findIndex(value=>score<=value)
    return index<0 ? limits.length : index
  }
  const rows=Array.from({length:limits.length+1},(_,index)=>({index,train:0,trainWins:0,test:0,testWins:0}))
  for(const row of samples) {const bin=rows[bucket(row.score)];bin.train++;bin.trainWins+=row.won}
  for(const row of observations(test)) {const bin=rows[bucket(row.score)];bin.test++;bin.testWins+=row.won}
  return rows
}
export function backtest(input:HistoricalMatch[]) {
  const rows=[...new Map(input.filter(r=>matchDay(r.match)).map(r=>[r.match.id,r])).values()]
  const days=[...new Set(rows.map(r=>matchDay(r.match)))].sort()
  if(days.length<4 || rows.length<20) return {reason:'Ajoutez au moins 20 résultats datés sur quatre jours distincts.'} as const
  const split=Math.floor(days.length/2)
  const testStart=Math.min(days.length-1,split+Math.max(1,Math.floor(days.length/4)))
  const grouped=(from:number,to:number)=>rows.filter(row=>days.slice(from,to).includes(matchDay(row.match)))
  const train=knownBefore(grouped(0,split),dayStart(days[split]))
  const validation=knownBefore(grouped(split,testStart),dayStart(days[testStart]))
  const test=grouped(testStart,days.length)
  if(!train.length || !validation.length) return {reason:'Résultats horodatés insuffisants avant les coupures de validation et de test.'} as const
  const counts=Array.from({length:10},()=>({n:0,wins:0}))
  for(const {match,result} of train) {
    const {probability}=analyze(match)
    for(const key of singles) {
      const group=counts[bin(probability[key])]
      group.n++
      group.wins+=Number(key===result)
    }
  }
  function calibrated(p:Probabilities,strength:number):Probabilities {
    const adjusted=singles.map(key=>{
      const {n,wins}=counts[bin(p[key])]
      return (wins+strength*p[key])/(n+strength)
    })
    const total=adjusted.reduce((a,b)=>a+b,0)
    return {'1':adjusted[0]/total,X:adjusted[1]/total,'2':adjusted[2]/total}
  }
  const evaluate=(rows:HistoricalMatch[],strength?:number)=>rows.map(({match,result})=>{
    const {probability:p}=analyze(match)
    const prediction=strength===undefined ? p : calibrated(p,strength)
    const favorite=[...singles].sort((a,b)=>prediction[b]-prediction[a])[0]
    return {day:matchDay(match),favorite:favorite===result,...losses(prediction,result)}
  })
  const strength=[10,30,100].sort((a,b)=>mean(evaluate(validation,a).map(r=>r.brier))-mean(evaluate(validation,b).map(r=>r.brier)))[0]
  const base=evaluate(test)
  const model=evaluate(test,strength)
  const binned=Array.from({length:10},()=>({n:0,probability:0,observed:0}))
  for(const {match,result} of test) {
    const predicted=calibrated(analyze(match).probability,strength)
    for(const outcome of singles) {
      const row=binned[bin(predicted[outcome])]
      row.n++;row.probability+=predicted[outcome];row.observed+=Number(outcome===result)
    }
  }
  const diffs=days.slice(testStart).map(day=>mean(base.flatMap((r,i)=>r.day===day ? [model[i].brier-r.brier] : [])))
  const random=randomSource(42)
  const samples=diffs.length<5 ? [] : Array.from({length:2000},()=>mean(diffs.map(()=>diffs[Math.floor(random()*diffs.length)]))).sort((a,b)=>a-b)
  return {train:train.length,validation:validation.length,test:test.length,trainEnd:days[split-1],testStart:days[testStart],strength,
    baselineBrier:mean(base.map(r=>r.brier)),brier:mean(model.map(r=>r.brier)),baselineLogLoss:mean(base.map(r=>r.logLoss)),
    logLoss:mean(model.map(r=>r.logLoss)),favoriteRate:mean(base.map(r=>Number(r.favorite))),calibratedFavoriteRate:mean(model.map(r=>Number(r.favorite))),
    scoreBins:scoreCalibration(train,test),interval:samples.length ? [samples[50],samples[1950]] : undefined,bins:binned.map((row,index)=>({...row,index}))}
}
export type BacktestResult = ReturnType<typeof backtest>
export function historicalDashboard(runs:Run[],observed:Record<string,HistoricalMatch>) {
  const groups=new Map<string,{group:string;total:number;wins:number;stake:number;gross:number;simulatedGross:number;received:number;recordedStake:number}>()
  const add=(group:string,won:boolean,stake=0,gross=0,simulatedGross=0,received?:number)=>{
    const row=groups.get(group) ?? {group,total:0,wins:0,stake:0,gross:0,simulatedGross:0,received:0,recordedStake:0}
    row.total++;row.wins+=Number(won);row.stake+=stake;row.gross+=gross;row.simulatedGross+=simulatedGross
    if(received!==undefined && stake>0) {row.recordedStake+=stake;row.received+=received}
    groups.set(group,row)
  }
  let unsettled=0
  for(const run of runs) for(const ticket of run.tickets) {
    const outcomes=ticket.picks.map(p=>observed[p.match.id]?.result)
    ticket.picks.forEach((pick,i)=>{
      if(!outcomes[i]) return
      const won=covers(pick.market,outcomes[i])
      const score=scoreScenarios(pick.match,run.config ?? defaults).find(s=>s.market===pick.market)!
      const confidence=score.confidence
      add('Marché '+pick.market,won)
      add('Scénario '+pick.scenario,won)
      add('Confiance '+(confidence>=.5?'haute':confidence>=.25?'moyenne':'faible'),won)
    })
    if(!outcomes.every(Boolean)) {unsettled++;continue}
    const won=ticket.picks.every((p,i)=>covers(p.market,outcomes[i]))
    const stats=ticketStats(ticket)
    add('Méthode '+ticket.method,won,ticket.stake,won?stats.gross:0,stats.gross*stats.chance,ticket.received)
    const matchDays=ticket.picks.map(p=>p.match.date.slice(0,10)).filter(Boolean).sort()
    add('Date '+(matchDays.at(-1) ?? run.date.slice(0,10)),won,ticket.stake,won?stats.gross:0,stats.gross*stats.chance,ticket.received)
  }
  return {rows:[...groups.values()],unsettled}
}
