import { expect, it } from 'vitest'
import { analyze } from './calculations'
import { historicalMatches } from './historical'
import { predictHybridDay } from './hybridBenchmark'
import { createHybridContext, prepareForecasts } from './hybridForecast'
import { makePick } from './generator'
import { optimize } from './optimizer'
import { independentModel } from './simulation'
import { defaults, singles } from './types'

const day='2024-10-05'
const matches=historicalMatches.filter(row=>row.day===day).map(row=>row.match)
const getActive=()=>predictHybridDay(matches,day,'form',historicalMatches).find(m=>m.forecast!.weight>0)!

it('passe les probabilités calibrées au moteur et conserve les cotes et les couvertures',()=>{
  const match=getActive()
  const market=analyze(match,defaults,false).probability
  const adjusted=analyze(match).probability
  expect(adjusted['1']).not.toBeCloseTo(market['1'],4)
  expect(singles.reduce((s,k)=>s+adjusted[k],0)).toBeCloseTo(1,12)
  expect(Object.values(adjusted).every(p=>p>=0 && p<=1)).toBe(true)
  expect(adjusted['1X']).toBeCloseTo(adjusted['1']+adjusted.X)
  expect(adjusted.X2).toBeCloseTo(adjusted.X+adjusted['2'])
  expect(adjusted['12']).toBeCloseTo(adjusted['1']+adjusted['2'])
  expect(makePick(match,'1X')).toMatchObject({odds:match.odds['1X'],probability:adjusted['1X']})
  expect(prepareForecasts([match],'market',[])[0].forecast).toBeUndefined()
  const low=Math.min(adjusted['1'],market['1']),high=Math.max(adjusted['1'],market['1'])
  const draw=(low+high)/2
  expect(independentModel([match],()=>draw)()).not.toEqual(independentModel([{...match,forecast:undefined}],()=>draw)())
  const config={...defaults,predictionMode:'form' as const,fixed:1,favorites:0,count:1,algorithm:1}
  const pick=optimize([match],config,undefined,undefined,false).tickets[0].picks[0]
  expect(pick.probability).toBeCloseTo(adjusted[pick.market])
  expect(pick.odds).toBe(match.odds[pick.market])
})

it('calibre avec des données antérieures et ignore complètement les résultats de la journée cible',()=>{
  const reference=predictHybridDay(matches,day,'form',historicalMatches)
  const protectedRows=historicalMatches.map(r=>r.day!==day?r:{
    match:r.match,finalAt:r.finalAt,
    get result():never {throw new Error('Résultat du test lu avant prédiction')},
  })
  expect(predictHybridDay(matches,day,'form',protectedRows)).toEqual(reference)
  const fit=createHybridContext(historicalMatches)(getActive(),'form',day,'day').calibration
  expect(fit?.train).toBeGreaterThanOrEqual(12)
  expect(fit?.validationDay && fit.validationDay<day).toBe(true)
})

it('revient au marché pour les quatre modes sans historique calibrable',()=>{
  const match=matches[0]
  const forecast=createHybridContext([])
  for(const mode of ['market','form','hybrid','auto'] as const) {
    const {snapshot}=forecast(match,mode,day,'day')
    expect(snapshot.weight).toBe(0)
    expect(snapshot.probability).toEqual(snapshot.market)
  }
})

it('active Hybride et Automatique lorsque la validation indépendante le justifie',()=>{
  const records=Array.from({length:6},(_,d)=>Array.from({length:12},(_,i)=>{
    const date='2024-08-'+String(1+d*3).padStart(2,'0')
    const match={...matches[0],id:'fixture-'+d+'-'+i,date:date+'T12:00:00Z',home:'Home '+i,away:'Away '+i,
      odds:{'1':4,X:3,'2':1.5}}
    return {match,result:'1' as const,finalAt:date+'T14:00:00Z',goals:{home:3,away:0}}
  })).flat()
  const target={...records[0].match,id:'cible',date:'2024-08-23T12:00:00Z'}
  const forecast=createHybridContext(records)
  for(const mode of ['hybrid','auto'] as const) {
    const {snapshot}=forecast(target,mode)
    expect(snapshot.weight).toBeGreaterThan(0)
    expect(snapshot.probability['1']).toBeGreaterThan(snapshot.market['1'])
  }
})
