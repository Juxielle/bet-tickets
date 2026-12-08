import {expect,it} from 'vitest'
import { covered, hitCovariance, hitStats, portfolioRisk, qualityOfMatch, scenarioMatrix } from './adaptive'
import { analyze } from './calculations'
import { makePick, validateTicket } from './generator'
import { historicalMatches } from './historical'
import { optimize } from './optimizer'
import { objective } from './portfolio'
import { hitThresholds, simulate } from './simulation'
import { buildFold, evidenceByProfile, walkForward } from './walkForward'
import { defaults, type Market, type Match, type Ticket } from './types'

const fixture:Match[]=Array.from({length:60},(_,i)=>({
  id:'v3-'+i,sport:'Football',country:'France',league:'Ligue '+i%4,category:'Seniors',date:'',
  home:'Domicile '+i,away:'Extérieur '+i,odds:{'1':1.42+i%9*.09,X:3.8+i%5*.2,'2':6+i%8*.35,'1X':1.14+i%4*.02}
}))
const even={...fixture[0],odds:{'1':3,X:3,'2':3}}
const ticket=(market:Market,id:string=market):Ticket=>({id,method:1,stake:0,picks:[makePick(even,market)!]})
const base={...defaults,adaptiveMode:3,count:3,overlap:100,exposure:3,computeLevel:0,simulations:1000,timeBudget:12000,seed:29}
it('classe les matchs et distingue prix manquants, historique et probabilités',()=>{
  const a=qualityOfMatch(even,base)
  expect(a.grade).toBe('C')
  expect(a.components.find(x=>x.label==='Cohérence double chance')?.value).toBeUndefined()
  const stronger=qualityOfMatch(fixture[0],base)
  expect(stronger.score).toBeGreaterThan(a.score)
  const matrix=scenarioMatrix([even,even,fixture[1]],base)
  expect(matrix).toHaveLength(2)
  expect(matrix[0].analysis.probability).toEqual(analyze(even).probability)
  expect(matrix[0].protection).toEqual([])
})
it('calcule espérance, variance, covariance et échecs partagés sans indépendance intra-match',()=>{
  const first=ticket('1')
  const same=ticket('1','same')
  const other=ticket('X')
  const matrix=new Map(scenarioMatrix([even],base).map(row=>[row.match.id,row]))
  expect(hitStats(first.picks).expected).toBeCloseTo(1/3)
  expect(hitStats(first.picks).variance).toBeCloseTo(2/9)
  expect(hitCovariance(first.picks,other.picks,matrix)).toBeCloseTo(-1/9)
  expect(portfolioRisk([first,same],matrix,base).failureConcentration).toBeCloseTo(2/3)
  const risk=portfolioRisk([first,other],matrix,base)
  expect(risk.failureConcentration).toBeCloseTo(1/3)
  expect(risk.hitCorrelation).toBeCloseTo(-.5)
  expect(risk.pivots[0]).toMatchObject({target:2,coveredOutcomes:2})
  const score=objective([even],{...base,adaptiveMode:2})
  expect(score([first,other])).toBeGreaterThan(score([first,same]))
})
it('déduit les seuils Monte-Carlo de la longueur et les évalue avec un tirage partagé',()=>{
  expect([10,20,30,40,50].map(hitThresholds)).toEqual([[8,9,10],[16,18,20],[24,27,30],[32,36,40],[40,45,50]])
  const [s]=simulate([[ticket('1'),ticket('X')]],{iterations:20,seed:2},undefined,()=>()=>['X'])
  expect(s.thresholds[0][0].rate).toBe(0)
  expect(s.thresholds[1][0].rate).toBe(1)
  expect(s.any).toBe(1)
  expect(covered('12','X')).toBe(false)
})
it.each([10,20,30,40,50])('optimise les tickets V3 de %i matchs dans le budget',size=>{
  const config={...base,fixed:size}
  const result=optimize(fixture,config)
  expect(result.tickets).toHaveLength(3)
  expect(result.elapsed).toBeLessThan(15000)
  expect(result.search?.peakStates).toBeLessThan(5000)
  expect(result.simulation?.thresholds[0].map(row=>row.hits)).toEqual(hitThresholds(size))
  for(const [i,t] of result.tickets.entries()){
    expect(t.picks).toHaveLength(size)
    expect(validateTicket(t.picks,config,result.tickets.filter((_,j)=>i!==j))).toBe('')
  }
},20000)
it('rejoue des fenêtres chronologiques et laisse les issues du test hors génération',()=>{
  const observed=historicalMatches
  const report=walkForward(observed)
  expect(report.folds.map(f=>[f.date,f.training,f.learnedProfiles])).toEqual([
    ['2024-09-21',40,0],['2024-09-28',81,0],['2024-10-05',120,0]
  ])
  const sample=observed.filter(g=>g.day==='2024-09-21')
  const past=observed.filter(g=>g.day<'2024-09-21')
  const prior=evidenceByProfile(past)
  const changed=sample.map(r=>({...r,result:'X' as const}))
  expect(buildFold(sample.map(r=>r.match),10,3,prior)).toEqual(buildFold(changed.map(r=>r.match),10,3,prior))
  expect(report.summary.find(r=>r.size===50)?.periods).toBe(0)
  expect(report.summary.find(r=>r.size===10)?.interval).toBeUndefined()
},20000)
