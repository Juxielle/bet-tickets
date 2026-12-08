import type { HistoricalMatch } from './backtesting'
import { analyze } from './calculations'
import { createFormIndex, dayStart, knownBefore, matchDay, type MatchForm, type TeamForm } from './temporalForm'
import { defaults, singles, type Match, type MatchForecast, type PredictionMode, type Single } from './types'

export const predictionLabels:Record<PredictionMode,string>={market:'Marché',form:'Forme',hybrid:'Hybride',auto:'Automatique'}
export const hybridCalibration={halfLifeDays:35, trainMinimum:12, validationMinimum:8, ridge:.08, iterations:220,
  learningRate:.25, weights:[0,.25,.5,.75], automaticMargin:.005} as const
type P=Record<Single,number>
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const average=(values:number[])=>values.length?values.reduce((n,v)=>n+v,0)/values.length:0
function teamScores(form:TeamForm,cutoff:number,venue:'home'|'away') {
  const rows=form.games.map(g=>({g,w:2**(-Math.max(0,cutoff-Date.parse(g.kickoff))/86400000/hybridCalibration.halfLifeDays)}))
  const scored=rows.filter(({g})=>g.goalsFor!==undefined && g.goalsAgainst!==undefined)
  const weighted=(collection:typeof rows,score:(g:typeof rows[number]['g'])=>number,neutral=.5,prior=2)=>{
    const mass=collection.reduce((s,r)=>s+r.w,0)
    return (collection.reduce((s,{g,w})=>s+w*score(g),0)+neutral*prior)/(mass+prior)
  }
  const points=(g:typeof rows[number]['g'])=>clamp((g.outcome==='V'?1:g.outcome==='N'?1/3:0)+.2*((g.opponentStrength ?? 1/3)-1/3))
  const overall=(weighted(rows,points)+weighted(rows.slice(0,5),points))/2
  const attack=weighted(scored,g=>Math.min(g.goalsFor!,4)/4)
  const defense=weighted(scored,g=>1-Math.min(g.goalsAgainst!,4)/4)
  const regularity=(weighted(scored,g=>Number(g.goalsFor!>0))+weighted(scored,g=>Number(g.goalsAgainst!<=1)))/2
  const homeAway=weighted(rows.filter(r=>r.g.venue===venue),points,overall)
  const drawRate=weighted(rows,g=>Number(g.outcome==='N'),1/3)
  const reliability=clamp(rows.reduce((n,r)=>n+r.w,0)/5)*(.8+.2*scored.length/Math.max(1,rows.length))
  return {overall,attack,defense,regularity,homeAway,drawRate,reliability,matches:rows.length,scored:scored.length}
}

export function compareForm(form:MatchForm) {
  const cutoff=Date.parse(form.cutoff)
  const home=teamScores(form.home,cutoff,'home')
  const away=teamScores(form.away,cutoff,'away')
  const gap=home.overall-away.overall
  const balance=1-Math.abs(gap)
  const drawRisk=(home.drawRate+away.drawRate)/2
  const reliability=Math.min(home.reliability,away.reliability)
  const features=[1,gap,home.attack-away.attack,home.defense-away.defense,home.homeAway-away.homeAway,
    home.regularity-away.regularity,balance*(drawRisk-1/3)]
  return {home,away,gap,balance,drawRisk,uncertainty:1-reliability,reliability,features}
}

function softmax(weights:number[][],features:number[]):P {
  const logits=weights.map(row=>row.reduce((s,w,i)=>s+w*features[i],0))
  const peak=Math.max(...logits)
  const mass=logits.map(x=>Math.exp(x-peak))
  const sum=mass.reduce((s,x)=>s+x,0)
  return {'1':mass[0]/sum,X:mass[1]/sum,'2':mass[2]/sum}
}
type Datum={features:number[];market:P;result:Single;reliability:number;minGames:number}
function fit(rows:Datum[]) {
  const weights=singles.map(()=>rows[0].features.map(()=>0))
  for(let step=0;step<hybridCalibration.iterations;step++) {
    const gradient=weights.map(w=>w.map(()=>0))
    for(const row of rows) {
      const prediction=softmax(weights,row.features)
      for(const [s,key] of singles.entries()) for(const [i,value] of row.features.entries()) {
        gradient[s][i]+=(prediction[key]-Number(row.result===key))*value
      }
    }
    for(const [s,vector] of weights.entries()) for(const [i,w] of vector.entries()) {
      vector[i]-=hybridCalibration.learningRate*(gradient[s][i]/rows.length+(i?hybridCalibration.ridge*w:0))
    }
  }
  return weights
}

function mix(market:P,form:P,weight:number):P {
  return {'1':(1-weight)*market['1']+weight*form['1'],X:(1-weight)*market.X+weight*form.X,
    '2':(1-weight)*market['2']+weight*form['2']}
}
const loss=(p:P,y:Single)=>-Math.log(Math.max(1e-12,p[y]))
const formWeight=(minGames:number,reliability:number)=>minGames>=3 && reliability>=.25 ? 1 : 0

export function createHybridContext(records:readonly HistoricalMatch[],trainingRecords:readonly HistoricalMatch[]=records) {
  const read=createFormIndex(records)
  const cache=new Map<string,ReturnType<typeof calibrate>>()
  function calibrate(day:string) {
    const available=knownBefore(trainingRecords,dayStart(day))
    const dates=[...new Set(available.map(r=>matchDay(r.match)).filter(Boolean))].sort()
    if(dates.length<3) return
    const validationDay=dates[Math.floor(dates.length*2/3)]
    const dated=(row:HistoricalMatch)=>matchDay(row.match)
    const build=(input:HistoricalMatch[]):Datum[]=>input.flatMap(row=>{
      const form=read(row.match,dated(row),'day')
      if(!form) return []
      const stats=compareForm(form)
      const minGames=Math.min(stats.home.matches,stats.away.matches)
      if(!minGames) return []
      return [{features:stats.features,market:analyze(row.match,defaults,false).probability,result:row.result,
        reliability:stats.reliability,minGames}]
    })
    const train=build(knownBefore(available,dayStart(validationDay)))
    const val=build(available.filter(r=>dated(r)>=validationDay))
    if(train.length<hybridCalibration.trainMinimum || val.length<hybridCalibration.validationMinimum) return
    const weights=fit(train)
    const validation=(factor:(row:Datum)=>number)=>average(val.map(row=>
      loss(mix(row.market,softmax(weights,row.features),factor(row)),row.result)))
    const marketLoss=validation(()=>0)
    const hybrid=hybridCalibration.weights.map(weight=>({weight,error:validation(row=>weight*row.reliability)}))
      .reduce((a,b)=>b.error<a.error-1e-10?b:a)
    const formLoss=validation(row=>formWeight(row.minGames,row.reliability))
    return {weights,validationDay,train:train.length,validation:val.length,marketLoss,hybrid,formLoss}
  }

  function forecast(match:Match,mode:PredictionMode,day=matchDay(match),policy:'kickoff'|'day'='kickoff') {
    const market=analyze(match,defaults,false).probability
    const form=read(match,day,policy)
    const stats=form && compareForm(form)
    const trainingDay=day && form ? [day,matchDay(match)].sort()[0] : ''
    if(mode!=='market' && trainingDay && !cache.has(trainingDay)) cache.set(trainingDay,calibrate(trainingDay))
    const model=mode==='market'?undefined:cache.get(trainingDay)
    const reliability=stats?.reliability ?? 0
    const enough=stats ? formWeight(Math.min(stats.home.matches,stats.away.matches),reliability) : 0
    let weight=0
    let reason='Référence de marché.'
    if(mode!=='market') {
      if(!model) reason='Calibration chronologique insuffisante.'
      else if(!stats || !reliability) reason='Historique insuffisant pour une des équipes.'
      else if(mode==='form') {
        weight=enough
        reason=weight?'Modèle de forme calibré.':'Forme peu fiable : trois matchs et une fiabilité de 25 % sont requis pour chaque équipe.'
      } else if(mode==='hybrid') {
        weight=model.hybrid.weight*reliability
        reason=weight?'Poids choisi en validation, réduit selon la fiabilité des deux équipes.':'Le marché obtient la meilleure log loss en validation.'
      } else {
        const hybridWeight=model.hybrid.weight*reliability
        if(enough && model.formLoss+hybridCalibration.automaticMargin<Math.min(model.marketLoss,model.hybrid.error)) weight=1
        else if(model.hybrid.error+hybridCalibration.automaticMargin<model.marketLoss) weight=hybridWeight
        reason=weight?'Gain retenu sur la période de validation et données admissibles.':'Gain en validation ou fiabilité insuffisants.'
      }
    }
    const probability=weight && model && stats ? mix(market,softmax(model.weights,stats.features),weight):market
    const snapshot:MatchForecast={mode,day,cutoff:form?.cutoff ?? '',market,probability,reliability,weight,reason}
    return {snapshot,stats,calibration:model}
  }
  return forecast
}

export function prepareForecasts(matches:Match[],mode:PredictionMode,records:readonly HistoricalMatch[],day?:string,policy:'kickoff'|'day'='kickoff',trainingRecords=records) {
  if(mode==='market') return matches.map(match=>match.forecast ? {...match,forecast:undefined} : match)
  const forecast=createHybridContext(records,trainingRecords)
  return matches.map(match=>({...match,forecast:forecast(match,mode,day,policy).snapshot}))
}
