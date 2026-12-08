import { randomSource } from './random'
import { analyze } from './calculations'
import { historicalMatches } from './historical'
import { scoreScenarios } from './scoring'
import { covers } from './simulation'
import { defaults, markets, singles, type Config, type Market, type Match, type Run, type Single, type Ticket } from './types'
import type { HistoricalMatch } from './backtesting'

export type Origin = 'Avant-match horodaté' | 'Rejeu de cotes archivées' | 'Horodatage non vérifiable' | 'Analyse après match'
export interface Prediction {
  match:Match; market:Market; at:string; origin:Origin; ticket:string; method:number;
  probability:Record<Market,number>; main:Single; alternative:Single; profile:string; confidence:number; risk:number
}
const archived = new Map(historicalMatches.map(row=>[row.match.id,row]))
const sameOdds=(a:Match,b:Match)=>markets.every(key=>a.odds[key]===b.odds[key])
export function capturePredictions(tickets:Ticket[],config:Config,at:string,observed:Record<string,HistoricalMatch>,prior:Prediction[]=[]) {
  const snapshots=[...prior]
  const latest=new Map(prior.map(row=>[JSON.stringify([row.ticket,row.match.id]),row]))
  for(const t of tickets) for(const p of t.picks) {
    const key=JSON.stringify([t.id,p.match.id])
    const previous=latest.get(key)
    if(previous?.market===p.market && previous.method===t.method && previous.match.date===p.match.date && sameOdds(previous.match,p.match) && JSON.stringify(previous.match.forecast)===JSON.stringify(p.match.forecast)) continue
    const archive=archived.get(p.match.id)
    const clock=Date.parse(at)
    const date=p.match.date
    const explicit=/T.*(?:Z|[+-]\d\d:\d\d)$/.test(date)
    const kickoff=Date.parse(date)
    const day=Date.parse(date.slice(0,10))
    // A local date without a zone can only establish pre-match capture before its earliest plausible midnight.
    const verified=explicit ? clock<kickoff : Number.isFinite(day) && clock<day-14*3600000
    const origin:Origin=archive && archive.match.home===p.match.home && archive.match.away===p.match.away && archive.match.date===p.match.date && markets.every(key=>p.match.odds[key]===archive.match.odds[key] || (key.length>1 && p.match.odds[key]===undefined)) ? 'Rejeu de cotes archivées' :
      observed[p.match.id] || (explicit && clock>=kickoff) || (Number.isFinite(day) && clock>=day+38*3600000) ? 'Analyse après match' :
      verified ? 'Avant-match horodaté' : 'Horodatage non vérifiable'
    const a=analyze(p.match,config)
    const score=scoreScenarios(p.match,config,a).find(s=>s.market===p.market)!
    snapshots.push({match:structuredClone(p.match),market:p.market,at,origin,ticket:t.id,method:t.method,
      probability:a.probability,main:a.favorite,alternative:a.alternative,profile:a.profile,confidence:score.confidence,risk:score.risk})
  }
  return snapshots
}
export function calibrationRecords(runs:Run[],observed:Record<string,HistoricalMatch>) {
  const records=new Map<string,HistoricalMatch>(historicalMatches.map(row=>[row.match.id,row]))
  for(const row of runs.flatMap(r=>r.predictions ?? []).sort((a,b)=>a.at.localeCompare(b.at))) {
    const outcome=observed[row.match.id]
    if(row.origin==='Avant-match horodaté' && outcome && !records.has(row.match.id)) records.set(row.match.id,{...outcome,match:row.match.forecast ? {...row.match,forecast:undefined} : row.match})
  }
  return [...records.values()]
}
const sources=['Favori battu','Nul non anticipé','Victoire de l’outsider','Double chance échouée','Classification à revoir','Scénario principal incorrect','Scénario alternatif incorrect']
export function evaluatePrediction(prediction:Prediction,result:Single) {
  const {market,main,alternative,probability,profile}=prediction
  const correct=covers(market,result)
  const outsider=singles.find(key=>key!==main && key!==alternative)!
  const flags=correct ? [] : [
    main!=='X' && result!=='X' && result!==main,
    result==='X',
    result===outsider && result!=='X',
    market.length>1,
    profile==='Favori très marqué' && result!==main,
    market===main,
    market===alternative,
  ].flatMap((flag,i)=>flag?[sources[i]]:[])
  const actual=Number(correct)
  const ranking=[...singles].sort((a,b)=>probability[b]-probability[a])
  return {...prediction,result,correct,flags,residual:actual-probability[market],actualRank:ranking.indexOf(result)+1,
    gap:probability[main]-probability[alternative],alternativeAvailable:prediction.match.odds[alternative]!==undefined,
    availableCover:markets.filter(key=>key.length>1 && prediction.match.odds[key]!==undefined),
    covering:markets.filter(key=>key.length>1 && key!==market && prediction.match.odds[key]!==undefined && covers(key,result))}
}
export type PredictionErrorProfile=ReturnType<typeof evaluatePrediction>
export function auditPredictions(runs:Run[],observed:Record<string,HistoricalMatch>,origin:Origin|'Tous',scope:'all'|'baseline'|'tickets'='all') {
  const records=calibrationRecords(runs,observed)
  const archivedBaseline=records.filter(r=>archived.has(r.match.id)).map(({match})=>{
    const market=analyze(match).favorite
    return capturePredictions([{id:'référence',method:1,stake:0,picks:[{
      match,market,odds:match.odds[market],probability:analyze(match).probability[market],scenario:'Favori',explanation:'Favori 1X2 du marché.'
    }]}],defaults,'',{})[0]
  })
  const ledger=runs.flatMap(run=>run.predictions ?? capturePredictions(run.tickets,run.config,run.date,observed)
    .map(row=>({...row,origin:(row.origin==='Avant-match horodaté' ? 'Horodatage non vérifiable' : row.origin) as Origin})))
  const actual=new Map([...Object.values(observed),...records].map(r=>[r.match.id,r.result]))
  // Count repeated identical forecasts once within each provenance; market and origin remain distinct.
  const distinct=new Map<string,Prediction>()
  const predictions=scope==="baseline" ? archivedBaseline : scope==="tickets" ? ledger : [...archivedBaseline,...ledger]
  for(const row of predictions.sort((a,b)=>a.at.localeCompare(b.at))) {
    if(origin!=='Tous' && row.origin!==origin) continue
    const key=JSON.stringify([row.match.id,row.market,row.origin,...markets.map(k=>row.match.odds[k])])
    if(!distinct.has(key)) distinct.set(key,row)
  }
  const evaluated=[...distinct.values()].flatMap(row=>{
    const result=actual.get(row.match.id)
    return result ? [evaluatePrediction(row,result)] : []
  })
  const misses=evaluated.filter(row=>!row.correct)
  const count=(fn:(row:typeof evaluated[number])=>string)=>
    aggregate(evaluated.map(row=>({key:fn(row),probability:row.probability[row.market],won:row.correct})))
  const marketSignals=records.flatMap(({match,result})=>{
    const a=analyze(match)
    return [['Favoris',a.favorite],['Nuls','X'],['Outsiders',a.outsider]].map(([key,market])=>
      ({key,probability:a.probability[market as Single],won:market===result}))
  })
  const counterfactual=aggregate(misses.flatMap(row=>markets.flatMap(key=>row.match.odds[key]===undefined ? [] :
    [{key,probability:row.probability[key],won:covers(key,row.result)}])))
  return {evaluated,misses,uniqueMatches:new Set(evaluated.map(r=>r.match.id)).size,
    categories:sources.map(name=>({name,count:misses.filter(row=>row.flags.includes(name)).length})),
    markets:count(row=>row.market),confidence:count(row=>row.confidence>=.5?'Élevée':row.confidence>=.25?'Moyenne':'Faible'),
    profiles:count(row=>row.profile),dates:count(row=>row.match.date.slice(0,10)||'Date inconnue').sort((a,b)=>a.key.localeCompare(b.key)),
    bins:count(row=>String(Math.min(9,Math.floor(row.probability[row.market]*10))*10).padStart(2,'0')+'–'+(Math.min(9,Math.floor(row.probability[row.market]*10))*10+10)+' %').sort((a,b)=>a.key.localeCompare(b.key)),
    prices:count(row=>{const n=row.match.odds[row.market]??0;return n<1.5?'Sous 1,50':n<2.5?'1,50 à 2,49':'2,50 et plus'}),
    marketSignals:aggregate(marketSignals),counterfactual,contexts:contextAudit(evaluated),alternativeUsed:evaluated.filter(row=>row.market===row.alternative).length}
}
function aggregate(rows:{key:string;probability:number;won:boolean}[]) {
  const values=new Map<string,{key:string;n:number;wins:number;forecast:number}>()
  for(const row of rows) {
    const value=values.get(row.key) ?? {key:row.key,n:0,wins:0,forecast:0}
    value.n++;value.wins+=Number(row.won);value.forecast+=row.probability
    values.set(row.key,value)
  }
  return [...values.values()].map(v=>({...v,predicted:v.forecast/v.n,observed:v.wins/v.n}))
}

function contextAudit(rows:PredictionErrorProfile[]) {
  const groups=new Map<string,Map<string,PredictionErrorProfile>>()
  for(const row of rows) {
    const {match,market}=row
    const spread=Math.abs((match.odds[row.main]??0)-(match.odds[row.alternative]??0))
    const time=match.date.includes('T') ? match.date.slice(11,13)+' h':'Horaire inconnu'
    const buckets=[
      ['Championnat',match.league||'Inconnu'],['Catégorie',match.category||'Inconnue'],['Écart de cote',spread<.5?'Sous 0,50':spread<1.5?'0,50 à 1,49':'1,50 et plus'],
      ['Profil',row.profile],['Probabilité du nul',row.probability.X<.2?'Sous 20 %':row.probability.X<.3?'20 à 29 %':'30 % et plus'],
      ['Horaire',time],['Marché',market],['Type',market.length>1?'Couverture':market===row.main?'Principal':market===row.alternative?'Alternatif':'Surprise']
    ]
    for(const [kind,key] of buckets) {
      const label=kind+' · '+key
      const group=groups.get(label)??new Map<string,PredictionErrorProfile>()
      group.set(JSON.stringify([match.id,market]),row);groups.set(label,group)
    }
  }
  return [...groups].map(([label,group])=>{
    const entries=[...group.values()]
    const days=new Map<string,number[]>()
    for(const row of entries) {
      const day=row.match.date.slice(0,10)
      if(/^\d{4}-\d{2}-\d{2}$/.test(day)) days.set(day,[...(days.get(day)??[]),row.residual])
    }
    const blocks=[...days.values()]
    const residual=entries.reduce((sum,r)=>sum+r.residual,0)/entries.length
    const rng=randomSource(42)
    const sample=blocks.length>=8 && blocks.reduce((sum,day)=>sum+day.length,0)>=50 ? Array.from({length:1500},()=>{
      let sum=0,n=0
      for(let i=0;i<blocks.length;i++) {const block=blocks[Math.floor(rng()*blocks.length)];for(const r of block) {sum+=r;n++}}
      return sum/n
    }).sort((a,b)=>a-b):[]
    return {label,n:entries.length,days:days.size,residual,interval:sample.length?[sample[37],sample[1462]]:undefined}
  }).sort((a,b)=>b.n-a.n || a.label.localeCompare(b.label))
}