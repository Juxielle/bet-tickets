import { expect,it } from 'vitest'
import { historicalMatches } from './historical'
import { optimize } from './optimizer'
import { defaults, type Match } from './types'
import { validateTicket } from './generator'
import { simulate } from './simulation'
import { benchmarkAlgorithms,chronologicalLengths } from './longBenchmark'
import { ticketStats } from './calculations'

const synthetic:Match[]=Array.from({length:60},(_,i)=>({
  id:'synthetic-'+i,sport:'Football',country:'',league:'Ligue '+(i%4),category:'Seniors',date:'',
  home:'Domicile '+i,away:'Extérieur '+i,
  odds:{'1':1.35+(i%9)*.08,X:4+(i%5)*.25,'2':6+(i%8)*.4,'1X':1.12+(i%4)*.02}
}))
const config={...defaults,count:3,overlap:100,exposure:3,seed:129,simulations:1000,timeBudget:20000}
it.each([5,10,15,20,25,30,35,40,45,50])('produit trois tickets valides de %i matchs',size=>{
  const c={...config,fixed:size}
  const result=optimize(synthetic,c)
  expect(result.tickets).toHaveLength(3)
  for(const [i,ticket] of result.tickets.entries()){
    expect(ticket.picks).toHaveLength(size)
    expect(validateTicket(ticket.picks,c,result.tickets.filter((_,j)=>i!==j))).toBe('')
  }
  expect(result.elapsed).toBeLessThan(15000)
  if(size>10) {
    expect(result.search?.peakStates).toBeGreaterThan(0)
    expect(result.search?.peakStates).toBeLessThan(10000)
  }
},20000)
it('reproduit les longs portefeuilles et préserve un verrou et une mise',()=>{
  const c={...config,fixed:50,count:2}
  const initial=optimize(synthetic,c)
  expect(optimize(synthetic,c).tickets).toEqual(initial.tickets)
  const [a,b]=initial.tickets
  const locked={...a.picks[0],locked:true}
  const updated=optimize(synthetic,{...c,method:7},[{...a,picks:[locked,...a.picks.slice(1)],stake:5},b])
  expect(updated.tickets[0].picks).toContainEqual(locked)
  expect(updated.tickets[0].stake).toBe(5)
},20000)
it('signale profondeur, matchs manquants, doublons, cotes et limites incompatibles',()=>{
  const c={...config,fixed:50,algorithm:5}
  expect(()=>optimize(synthetic,{...c,beamDepth:49})).toThrow(/profondeur/)
  expect(()=>optimize(synthetic.slice(0,49),c)).toThrow(/50 matchs/)
  expect(()=>optimize(synthetic,{...c,overlap:30})).toThrow(/chevauchement/)
  expect(()=>optimize(synthetic,{...c,evaluationBudget:7})).toThrow(/Budget/)
  expect(()=>optimize(synthetic,{...c,minSelectionProbability:100})).toThrow(/admissible/)
  expect(()=>optimize(synthetic,{...c,maxOdds:1.1})).toThrow(/Beam Search/)
  const [{picks}]=optimize(synthetic,c).tickets
  expect(validateTicket([...picks.slice(1),picks[1]],c,[])).toMatch(/unicité/)
})
it('simule les sélections correctes de 50 matchs et quantifie les taux rares',()=>{
  const {tickets}=optimize(synthetic,{...config,fixed:50,count:2})
  const [a]=simulate([tickets],{iterations:2500,seed:21,batchSize:64})
  const [b]=simulate([tickets],{iterations:2500,seed:21,batchSize:111})
  expect(a).toEqual(b)
  expect(a.correctDistribution).toHaveLength(51)
  expect(a.correctDistribution.reduce((x,y)=>x+y,0)).toBeCloseTo(1)
  expect(a.anyInterval[1]).toBeGreaterThan(0)
  const favorite=tickets[0]
  const resolved=simulate([[favorite]],{iterations:10,seed:21},undefined,matches=>()=>matches.map(match=>{
    const pick=favorite.picks.find(p=>p.match.id===match.id)!
    return pick.market==="X" || pick.market==="X2" ? "X" : pick.market==="2" ? "2" : "1"
  }))[0]
  expect(resolved.any).toBe(1)
  expect(resolved.correctDistribution[50]).toBe(1)
  expect(Math.exp(ticketStats(tickets[0]).logChance)).toBe(ticketStats(tickets[0]).chance)
})
it('compare les algorithmes et refuse les tailles sans cohorte simultanée sans utiliser les résultats pour choisir les tickets',()=>{
  const rows=benchmarkAlgorithms(synthetic,{...config,fixed:20,count:2},[5,6,7,8,9],[],()=>{})
  expect(rows.every(row=>row.result?.historical.settled===0)).toBe(true)
  const lengths=chronologicalLengths(historicalMatches,{...config,count:1},()=>{})
  expect(lengths).toHaveLength(56)
  expect(lengths.filter(row=>row.size===50 && row.error)).toHaveLength(8)
  expect(lengths.filter(row=>row.size===10 && row.result?.settled===1)).toHaveLength(8)
},30000)
