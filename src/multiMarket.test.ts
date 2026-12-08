import {expect,it} from 'vitest'
import { scenarioMatrix } from './adaptive'
import { makePick,validateTicket } from './generator'
import { historicalMatches } from './historical'
import { allowedMarket,errorCoverage,marketBit,marketCandidates,marketPortfolio } from './multiMarket'
import { benchmarkMarkets } from './multiMarketBenchmark'
import { optimize } from './optimizer'
import { pivotPortfolio } from './pivots'
import { simulate } from './simulation'
import { defaults,markets,type Market,type Match,type Ticket } from './types'

const config={...defaults,multiMarket:true,marketObjective:2,favorites:0,count:2,outsiders:true,overlap:100,exposure:0,computeLevel:0,simulations:100,seed:21}
function game(id:string,home=.44,draw=.30,priced=true):Match {
  return {id,sport:'Football',country:'France',league:'Synthétique',category:'Seniors',date:'2024-01-01T15:00',home:'A'+id,away:'B'+id,
    odds:{'1':1/home,X:1/draw,'2':1/(1-home-draw),...(priced?{'1X':1.35,X2:1.7,'12':1.36}:{})}}
}
const games=Array.from({length:62},(_,i)=>game(String(i),.4+i%7*.03,.28+i%3*.02))
const dbl=['1X','X2','12'] as const
const strongest=(m:Match,c=config)=>marketCandidates(m,c).filter(x=>x.odds!==undefined).sort((a,b)=>b.score-a.score)[0]
it('conserve six candidats, des doubles chances chevauchantes et leurs propres prix',()=>{
  const rows=marketCandidates(game('a'),config)
  expect(rows.map(r=>r.market)).toEqual(markets)
  const at=(m:Market)=>rows.find(r=>r.market===m)!
  expect(at('1X').theoreticalProbability).toBeCloseTo(.74)
  expect(at('X2').theoreticalProbability).toBeCloseTo(.56)
  expect(at('12').theoreticalProbability).toBeCloseTo(.70)
  expect(at('1X').marketProbability).toBeCloseTo(1/1.35)
  expect(at('1X').probabilityGain).toBeCloseTo(.30)
  expect(at('1X').priceCost).toBeGreaterThan(0)
  expect(marketCandidates(game('b',.44,.30,false),config).find(x=>x.market==='1X')).toMatchObject({odds:undefined,marketProbability:undefined})
})
it('favorise une protection utile et conserve le favori stable quand le prix est trop amputé',()=>{
  const difficult=game('d')
  const stable={...game('s',.8,.14),odds:{'1':1.25,X:1/.14,'2':1/.06,'1X':1.01,X2:3,'12':1.04}}
  expect(strongest(difficult).market).toBe('1X')
  expect(strongest(stable,{...config,marketObjective:0}).market).toBe('1')
  expect(strongest(stable,{...config,marketObjective:1}).market).toBe('1X')
  const expensive={...difficult,odds:{...difficult.odds,'1X':1.01}}
  const protection=(m:Match)=>marketCandidates(m,config).find(row=>row.market==='1X')!.score
  expect(protection(expensive)).toBeLessThan(protection(difficult))
})
it('mesure couverture d’erreur, pivot et concentration sur des issues partagées',()=>{
  const match=game('P')
  const t=(market:Market,id:string):Ticket=>({id,method:1,stake:0,picks:[makePick(match,market)!]})
  const rows=new Map(scenarioMatrix([match],config).map(row=>[row.match.id,row]))
  const tickets=[t('1X','a'),t('12','b')]
  expect(errorCoverage(tickets[0].picks[0])).toBeCloseTo(.30/.56)
  const stats=marketPortfolio(tickets,rows)
  expect(stats).toMatchObject({counts:{'1X':1,'12':1},marketCoverage:1,failureConcentration:0})
  expect(stats.correlation).toBeLessThan(0)
  expect(stats.worst?.count).toBe(1)
  expect(pivotPortfolio(tickets,rows,config)[0].actual.get('12')).toBe(1)
  const [sim]=simulate([tickets],{iterations:1000,seed:42})
  expect(sim.any).toBe(1)
})
it.each([10,20,30,40,50])('optimise %i matchs avec les doubles chances comme candidats',size=>{
  const c={...config,fixed:size,marketMask:dbl.reduce((m,x)=>m|marketBit(x),0),candidatesPerMatch:1}
  const result=optimize(games,c)
  expect(result.tickets).toHaveLength(2)
  for(const t of result.tickets) {
    expect(t.picks).toHaveLength(size)
    expect(t.picks.every(p=>p.market.length===2)).toBe(true)
    expect(validateTicket(t.picks,c,result.tickets.filter(x=>x!==t))).toBe('')
  }
  expect(result.elapsed).toBeLessThan(10000)
},15000)
it('applique les six bits et refuse une double chance absente ou interdite',()=>{
  for(const market of markets) {
    const c={...config,fixed:1,count:1,marketMask:marketBit(market)}
    expect(allowedMarket(market,c)).toBe(true)
    expect(optimize(games.slice(0,4),c).tickets[0].picks[0].market).toBe(market)
  }
  expect(()=>optimize([game('b',.44,.30,false)],{...config,count:1,fixed:1,marketMask:marketBit('X2')})).toThrow()
})
it('fait les ablations sur une cohorte commune cotée et signale les archives sans doubles chances',()=>{
  const records=games.slice(0,12).map(match=>({match,result:'X' as const}))
  const synthetic=benchmarkMarkets(records,config)
  for(const label of ['A · 1X2','B · Doubles chances','C · Hybride']) {
    expect(synthetic.summary.find(r=>r.label===label&&r.size===10)?.result?.totalTickets).toBe(3)
  }
  const a=synthetic.summary.find(r=>r.label==='A · 1X2'&&r.size===10)!
  const b=synthetic.summary.find(r=>r.label==='B · Doubles chances'&&r.size===10)!
  expect(a.result?.groups[2].n).toBe(0)
  expect(b.result?.groups[1].n).toBe(0)
  const archive=benchmarkMarkets(historicalMatches.filter(r=>r.day==='2024-09-28').map(row=>({...row,match:{...row.match,odds:{'1':row.match.odds['1'],X:row.match.odds.X,'2':row.match.odds['2']}}})),config)
  expect(archive.doubleQuoted).toBe(0)
  expect(archive.summary.find(r=>r.label==='B · Doubles chances'&&r.size===10)?.result).toBeUndefined()
  expect(archive.folds[0].comparisons.find(r=>r.label==='V5')?.error).toMatch(/absente/)
},15000)
