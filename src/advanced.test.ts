import { expect,it,vi } from 'vitest'
import { analyze,ticketStats } from './calculations'
import { backtest, historicalDashboard } from './backtesting'
import { compete } from './competition'
import { makePick,validateTicket } from './generator'
import { historicalConfig,historicalDays,historicalMatches } from './historical'
import { optimize } from './optimizer'
import { portfolioMetrics,similarity } from './portfolio'
import { scoreScenarios } from './scoring'
import { simulate } from './simulation'
import { demo } from './store'
import { defaults,type Ticket,type Market } from './types'

const match={...demo[0],odds:{'1':3,X:3,'2':3,'1X':1.5,X2:1.5,'12':1.5}}
const ticket=(market:Market,id=market):Ticket=>({id,picks:[makePick(match,market)!],method:1,stake:2})
it('mesure équilibre, entropie, concentration et rendement théorique',()=>{
  const a=analyze(match)
  expect(a.overround).toBeCloseTo(1)
  expect(a.balance).toBeCloseTo(1)
  expect(a.uncertainty).toBeCloseTo(1)
  expect(a.concentration).toBeCloseTo(1/3)
  expect(a.tied).toBe(true)
  const lopsided=analyze({...match,odds:{'1':1.01,X:100,'2':100}})
  expect(lopsided.profile).toBe('Favori très marqué')
  expect(lopsided.uncertainty).toBeLessThan(.2)
  expect(scoreScenarios(match,defaults).find(s=>s.market==='1X')?.theoreticalReturn).toBeCloseTo(0)
})
it('distingue Jaccard des matchs, sélections identiques et Hamming commun',()=>{
  const a=[ticket('1').picks[0],makePick(demo[1],'X')!]
  const b=[ticket('X').picks[0],makePick(demo[1],'X')!,makePick(demo[2],'1')!]
  expect(similarity(a,b)).toEqual({common:2,identical:1,different:1,jaccard:2/3,selectionJaccard:1/4,hamming:.5})
})
it('simule les doubles chances avec la même issue et une graine reproductible',()=>{
  const teams=[[ticket('1X'),ticket('X2')],[ticket('1'),ticket('X'),ticket('2')]]
  const config={iterations:12000,seed:88}
  const results=simulate(teams,config)
  expect(results).toEqual(simulate(teams,config))
  expect(results[0].any).toBe(1)
  expect(results[0].none).toBe(0)
  expect(results[0].multiple).toBeCloseTo(1/3,1)
  expect(results[0].tickets[0]).toBeCloseTo(2/3,1)
  expect(results[1].distribution).toEqual([0,1,0,0])
  expect(results[1].returnRate).toBeCloseTo(0)
})
it('contrôle plafond de cote, budget, outsiders, marchés doubles et scénario répété',()=>{
  const c={...defaults,fixed:1,min:1,max:1,favorites:0,overlap:100,outsiders:true}
  expect(validateTicket(ticket('1').picks,{...c,maxOdds:2},[])).toMatch(/Cote/)
  expect(validateTicket(ticket('2').picks,{...c,maxOutsiders:0},[])).toMatch(/outsiders/)
  expect(validateTicket(ticket('1X').picks,{...c,maxDoubles:0},[])).toMatch(/doubles chances/)
  expect(validateTicket([ticket('1').picks[0],makePick(demo[2],'2')!],{...c,fixed:2,maxScenarioExposure:1},[ticket('1')])).toMatch(/sélection/)
  expect(()=>optimize(demo,{...defaults,count:2,stake:100,budget:150})).toThrow(/budget/)
})
it('intègre analyse, optimisation, simulation et comparaison des nouvelles méthodes',()=>{
  const config={...defaults,fixed:3,count:4,simulations:400,seed:77}
  const report=compete(demo,config,[1,17,18,19,20])
  expect(report.errors).toEqual([])
  expect(report.rows.map(row=>row.method)).toEqual([1,17,18,19,20])
  for(const row of report.rows) {
    expect(row.evaluated).toBeGreaterThan(0)
    expect(row.tickets.every(t=>t.picks.length===3 && Number.isFinite(ticketStats(t).odds))).toBe(true)
    row.tickets.forEach((t,i)=>expect(validateTicket(t.picks,{...config,method:row.method},row.tickets.filter((_,j)=>i!==j))).toBe(''))
    expect(row.simulation.any+row.simulation.none).toBeCloseTo(1)
    expect(portfolioMetrics(row.tickets).covered).toBeGreaterThan(0)
  }
})
it('sépare calibration, validation et test par date',()=>{
  expect(backtest([])).toHaveProperty('reason')
  const result=backtest(historicalMatches)
  expect(result).toMatchObject({train:81,validation:39,test:40,trainEnd:'2024-09-21',testStart:'2024-10-05'})
  if('reason' in result) throw new Error(result.reason)
  expect(result.brier).toBeGreaterThan(0)
  expect(result.interval).toBeUndefined()
  expect(result.scoreBins.reduce((sum,b)=>sum+b.train,0)).toBe(81*6)
  expect(result.scoreBins.reduce((sum,b)=>sum+b.test,0)).toBe(40*6)
})
it('restitue les résultats enregistrés et complète les anciens paramètres',async()=>{
  vi.resetModules()
  const item=new Map<string,string>()
  vi.stubGlobal('window',{localStorage:{getItem:(key:string)=>item.get(key)??null,setItem:(key:string,value:string)=>item.set(key,value),removeItem:(key:string)=>item.delete(key)}})
  try {
    const {useLab}=await import('./store')
    const match=historicalMatches.find(row=>row.day===historicalDays[0])!.match
    useLab.getState().setObserved(match.id,{match,result:'X'})
    expect(JSON.parse(item.get('bet-ticket-lab-v1')!).state.observed[match.id].result).toBe('X')
    useLab.setState({observed:{}})
    item.set('bet-ticket-lab-v1',JSON.stringify({state:{config:{method:3},observed:{[match.id]:{match,result:'X'}},runs:[]},version:0}))
    await useLab.persist.rehydrate()
    expect(useLab.getState().observed[match.id]).toMatchObject({match,result:'X'})
    expect(useLab.getState().config).toMatchObject({method:3,simulations:5000,maxDoubles:100})
  } finally { vi.unstubAllGlobals() }
})

it('distingue rendement reconstitué et montant réellement encaissé',()=>{
  const a={...ticket('1'),received:3}
  const b=ticket('X')
  const observed={[match.id]:{match,result:'1' as const}}
  const row=historicalDashboard([{id:'r',date:'2024-09-14',tickets:[a,b],config:defaults}],observed)
    .rows.find(r=>r.group==='Méthode 1')!
  expect(row).toMatchObject({stake:4,gross:6,received:3,recordedStake:2})
})