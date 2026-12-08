import {expect,it} from 'vitest'
import { scenarioMatrix } from './adaptive'
import { makePick,validateTicket } from './generator'
import { historicalMatches } from './historical'
import { optimize } from './optimizer'
import { benchmarkPivots,v4Thresholds } from './pivotBenchmark'
import { pivotPortfolio,pivotProfile,pivotQuota } from './pivots'
import { objective } from './portfolio'
import { defaults,type Match,type Market,type Ticket } from './types'

const config={...defaults,pivotAware:true,adaptiveMode:3,outsiders:true,exposure:0,overlap:100,simulations:100,computeLevel:0,seed:31}
function match(id:string,p:number,x:number,cover=false):Match {
  return {id,sport:'Football',country:'',league:'Ligue '+(Number(id)%3),category:'Seniors',date:'',home:'A'+id,away:'B'+id,
    odds:{'1':1/p,X:1/x,'2':1/(1-p-x),...(cover?{'1X':1.3}:{} )}}
}
const cohort=Array.from({length:68},(_,i)=>i%3===0?match(String(i),.66,.20,true):i%3===1?match(String(i),.52,.29,i%2===0):match(String(i),.36,.34,true))
it('classe stables, pivots et pièges indépendamment de la méthode et expose les composantes',()=>{
  const matrix=scenarioMatrix(cohort.slice(0,3),config)
  const ranks=matrix.map(row=>pivotProfile(row,config).kind)
  expect(ranks).toEqual(['Stable','Pivot','Piège'])
  expect(matrix.map(row=>pivotProfile(row,{...config,method:9,draws:0}).kind)).toEqual(ranks)
  expect(pivotProfile(matrix[0],config).components).toHaveLength(8)
})
it('répartit selon les probabilités, réserve une couverture cotée et exclut les marchés interdits',()=>{
  const [row]=scenarioMatrix([match('P',.53,.28,true)],config)
  const profile=pivotProfile(row,config)
  expect([...pivotQuota(row,profile,config,2)]).toEqual([['1',1],['X',1]])
  expect(pivotQuota(row,profile,config,4).get('1X')).toBe(1)
  for(const n of [4,10,20]){
    const r=pivotQuota(row,profile,config,n)
    expect([...r.values()].reduce((s,v)=>s+v,0)).toBe(n)
    expect(r.get('1')!).toBeGreaterThanOrEqual(r.get('X')!)
  }
  const constrained={...config,outsiders:false,draws:0,double:false}
  expect([...pivotQuota(row,pivotProfile(row,constrained),constrained,10)]).toEqual([['1',10]])
})
it('récompense la complémentarité en Couverture et ne recherche pas les grosses cotes en Max Hit',()=>{
  const game=match('P',.52,.29)
  const ticket=(market:Market,id:string):Ticket=>({id,method:1,stake:1,picks:[makePick(game,market)!]})
  const a=ticket('1','a'),b=ticket('1','b'),c=ticket('X','b')
  const coverage=objective([game],{...config,adaptiveMode:2})
  const maxHit=objective([game],{...config,adaptiveMode:4})
  expect(coverage([a,c])).toBeGreaterThan(coverage([a,b]))
  expect(maxHit([a,b])).toBeGreaterThan(maxHit([a,c]))
  const matrix=new Map(scenarioMatrix([game],config).map(row=>[row.match.id,row]))
  expect(pivotPortfolio([a,c],matrix,config)[0].coverage).toBeCloseTo(.81)
  expect(v4Thresholds(20)).toEqual([16,17,18,19,20])
})
it.each([[10,2],[20,4],[30,10],[40,10],[50,20]])('optimise des tickets de %i matchs avec %i tickets', (fixed,count)=>{
  const settings={...config,fixed,count,evaluationBudget:600000,timeBudget:16000}
  const result=optimize(cohort,settings)
  expect(result.tickets).toHaveLength(count)
  expect(result.elapsed).toBeLessThan(17000)
  expect(result.search?.peakStates).toBeLessThan(5000)
  expect(result.simulation?.thresholds[0]).toHaveLength(v4Thresholds(fixed).length)
  const keys=result.tickets.map(t=>JSON.stringify(t.picks.map(p=>[p.match.id,p.market]).sort()))
  expect(new Set(keys).size).toBe(count)
  result.tickets.forEach((ticket,i)=>{
    expect(ticket.picks).toHaveLength(fixed)
    expect(validateTicket(ticket.picks,settings,result.tickets.filter((_,j)=>j!==i))).toBe('')
  })
},20000)
it('reste reproductible et active le comportement universel avec chaque méthode',()=>{
  const settings={...config,fixed:10,count:2,beamWidth:12,localIterations:90}
  const matches=cohort.slice(0,15)
  const a=optimize(matches,settings)
  expect(optimize(matches,settings).tickets).toEqual(a.tickets)
  for(let method=1;method<=20;method++) {
    const result=optimize(matches,{...settings,method})
    expect(result.tickets.every(t=>t.method===method&&t.picks.length===10)).toBe(true)
  }
},20000)
it('compare les six variantes et signale les longueurs sans cohortes',()=>{
  const sample=historicalMatches.filter(row=>row.day==='2024-09-28')
  const report=benchmarkPivots(sample,defaults)
  expect(report.summary.filter(r=>r.size===10&&r.result)).toHaveLength(6)
  expect(report.summary.filter(r=>r.size===50&&r.days===0)).toHaveLength(6)
  expect(report.summary.every(r=>r.interval===undefined)).toBe(true)
},20000)
