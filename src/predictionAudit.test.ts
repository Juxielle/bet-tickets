import {expect,it} from 'vitest'
import { auditPredictions,calibrationRecords,capturePredictions,evaluatePrediction } from './predictionAudit'
import { calibrationStudy } from './calibrationStudy'
import { historicalMatches } from './historical'
import { makePick } from './generator'
import { lengthIntervals,observedTickets } from './longBenchmark'
import { defaults,type Market,type Run,type Ticket } from './types'

const archived=historicalMatches[0]
const match={...archived.match,id:'audit-new',date:'2024-09-14T13:00:00Z',odds:{'1':2,X:3.5,'2':4,'1X':1.35,X2:1.8,'12':1.32}}
const ticket=(market:Market='1'):Ticket=>({id:'ticket-1',method:1,stake:0,picks:[makePick(match,market)!]})
const at='2024-09-14T12:59:00Z'

it('fige la sélection, les cotes et la provenance au moment de la capture',()=>{
  const [before]=capturePredictions([ticket()],defaults,at,{})
  expect(before.origin).toBe('Avant-match horodaté')
  const revised=capturePredictions([ticket('X')],defaults,'2024-09-14T13:01:00Z',{},[before])
  expect(revised.map(row=>[row.market,row.origin])).toEqual([['1','Avant-match horodaté'],['X','Analyse après match']])
  expect(capturePredictions([{...ticket(),stake:10}],defaults,at,{},[before])).toHaveLength(1)
  const source=ticket()
  const [copy]=capturePredictions([source],defaults,at,{})
  source.picks[0].match={...match,odds:{...match.odds,'1':10}}
  expect(copy.match.odds['1']).toBe(2)
})
it('rejette du jeu calibré les cotes non prouvées et préserve les résultats d’archive',()=>{
  const t=ticket()
  const outcome={match,result:'X' as const}
  const edited={...t,picks:[makePick({...match,date:'2024-09-14T13:00'},'1')!]}
  expect(capturePredictions([edited],defaults,at,{})[0].origin).toBe('Horodatage non vérifiable')
  expect(capturePredictions([t],defaults,at,{[match.id]:outcome})[0].origin).toBe('Analyse après match')
  const create=(predictions:Run['predictions']):Run=>({id:'r',config:defaults,date:at,tickets:[t],predictions})
  const observed={[match.id]:outcome,[archived.match.id]:{...archived,result:archived.result==='1'?'2' as const:'1' as const}}
  expect(calibrationRecords([create(undefined)],observed)).toHaveLength(160)
  const history=calibrationRecords([create(capturePredictions([t],defaults,at,{}))],observed)
  expect(history).toHaveLength(161)
  expect(history.find(row=>row.match.id===archived.match.id)?.result).toBe(archived.result)
})
it('distingue les doubles chances des marchés simples et expose les contrefactuels cotés',()=>{
  const [p]=capturePredictions([ticket('1X')],defaults,at,{})
  const miss=evaluatePrediction(p,'2')
  expect(miss.flags).toContain('Double chance échouée')
  expect(miss.covering).toEqual(['X2','12'])
  expect(miss.residual).toBeCloseTo(-p.probability['1X'])
  expect(evaluatePrediction(p,'X').correct).toBe(true)
  const audit=auditPredictions([],{},'Rejeu de cotes archivées','baseline')
  expect(audit.uniqueMatches).toBe(160)
  expect(audit.markets.every(row=>row.key.length===1)).toBe(true)
})
it('ajuste les modèles sur le passé, choisit les réglages en validation et préserve le marché avec quatre dates',()=>{
  const baseline=calibrationStudy(historicalMatches)
  if('reason' in baseline) throw Error(baseline.reason)
  const changed=calibrationStudy(historicalMatches.map(row=>row.day===baseline.testFrom ? {...row,result:'X'} : row))
  if('reason' in changed) throw Error(changed.reason)
  expect(baseline).toMatchObject({train:81,validation:39,test:40,testDays:1,recommended:false,enough:false})
  expect(baseline.scores.map(s=>s.method)).toEqual(['Marché','Platt','Isotonique','Intervalles'])
  expect(changed.chosen).toBe(baseline.chosen)
  expect(changed.scores.map(s=>[s.validation,s.strength])).toEqual(baseline.scores.map(s=>[s.validation,s.strength]))
  expect(changed.scores[1].brier).not.toBe(baseline.scores[1].brier)
  expect(baseline.scores.every(s=>s.bins.reduce((n,b)=>n+b.n,0)===120)).toBe(true)
})
it('calcule médiane et taux des tickets, avec intervalle seulement sur des périodes informatives',()=>{
  const actual=[{match,result:'1' as const}]
  const r=observedTickets([ticket(),ticket('1X'),ticket('X')],actual)
  expect(r).toMatchObject({settled:3,won:2,median:1,distribution:{0:1,1:2}})
  const rows=Array.from({length:6},(_,i)=>({date:String(i),size:1,algorithm:1,elapsed:0,result:{...r,won:i%2}}))
  expect(lengthIntervals(rows.slice(0,2))[0].interval).toBeUndefined()
  expect(lengthIntervals(rows)[0].interval).toHaveLength(2)
})
