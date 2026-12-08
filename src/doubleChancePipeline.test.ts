import {expect,it} from 'vitest'
import { archiveWithQuotedDoubles,historicalDays,historicalMatches } from './historical'
import { makePick, marketRejection, validateTicket } from './generator'
import { improveMarkets } from './marketSearch'
import { evaluateMarketCandidate } from './multiMarket'
import { optimize } from './optimizer'
import { objective } from './portfolio'
import { defaults,doubles,markets,type Market,type Match,type Ticket } from './types'

const config={...defaults,multiMarket:true,marketObjective:2,outsiders:true,overlap:100,favorites:0,double:true,count:2,
  computeLevel:0,simulations:100,timeBudget:12000,evaluationBudget:200000}
function fixture(id:string,home=.35,draw=.25) {
  const away=1-home-draw
  const match:Match={id,sport:'Football',country:'',league:'Synthétique',category:'Seniors',date:'',home:'A'+id,away:'B'+id,
    odds:{'1':1/home,X:1/draw,'2':1/away,'1X':.97/(home+draw),X2:.97/(draw+away),'12':.97/(home+away)}}
  return match
}
const pool=Array.from({length:62},(_,i)=>fixture(String(i),.36+i%6*.025,.24+i%3*.025))
it('produces all six candidates with theoretical sums and distinguishes an absent quote from a blocked quote',()=>{
  const match=fixture('a')
  const candidates=markets.map(m=>evaluateMarketCandidate(match,m,{config}))
  expect(candidates.map(row=>row.market)).toEqual(markets)
  expect(candidates.slice(3).map(row=>row.probability).reduce((a,b)=>a+b,0)).toBeCloseTo(2)
  expect(candidates.find(row=>row.market==='12')?.probability).toBeCloseTo(.75)
  expect(marketRejection(makePick(match,'X2')!,{...config,double:false})).toMatch(/désactivées/)
  const without={...match,odds:{'1':match.odds['1'],X:match.odds.X,'2':match.odds['2']}}
  expect(evaluateMarketCandidate(without,'1X',{config}).rejectionReason).toMatch(/absente/)
})
it.each(doubles)('force %s through Beam, local search and the final ticket',market=>{
  const settings={...config,multiMarket:false,fixed:10,candidatesPerMatch:1}
  const result=optimize(pool.slice(0,15),settings,undefined,undefined,false,{force:{matchId:'0',market}})
  expect(result.tickets[0].picks.find(p=>p.match.id==='0')).toMatchObject({market,locked:true})
  expect(result.marketDebug?.checkpoint).toEqual({admitted:true,beam:true,local:true,final:true})
  expect(result.marketDebug?.matches.find(m=>m.match.id==='0')?.stages
    .find(s=>s.market===market)?.events.some(e=>e.phase==='Beam'&&e.result==='Accepté')).toBe(true)
  expect(validateTicket(result.tickets[0].picks,settings,result.tickets.slice(1))).toBe('')
})
it('proposes all six in the legacy Beam even if the stored candidate cap was one',()=>{
  const result=optimize([fixture('a'),fixture('b')],{...config,multiMarket:false,algorithm:5,count:1,fixed:1,candidatesPerMatch:1},
    undefined,undefined,false,{enabled:true})
  for(const row of result.marketDebug!.matches) {
    expect(row.stages.filter(s=>s.events.some(e=>e.phase==='Beam'&&e.result==='Proposé')).map(s=>s.market).sort()).toEqual([...markets].sort())
  }
})
it('tests changes in both directions and keeps only the one improving the global score',()=>{
  const match=fixture('a')
  const mk=(m:Market)=>makePick(match,m)!
  const options=new Map([[match.id,markets.map(mk)]])
  const t=(market:Market):Ticket=>({id:'T',picks:[mk(market)],method:config.method,stake:0})
  const c={...config,fixed:1,count:1}
  const improved=improveMarkets([t('1')],c,options,objective([match],c),{spend:()=>true})
  expect(improved.tickets[0].picks[0].market).toBe('12')
  const reverse=improveMarkets([t('1X')],c,options,series=>Number(series[0].picks[0].market==='1'),{spend:()=>true})
  expect(reverse.tickets[0].picks[0].market).toBe('1')
})
it('keeps real supplemental quotes on an archive without changing 1X2 or other fixtures',()=>{
  const archive=historicalMatches[0]
  const supplied={...archive.match,odds:{...archive.match.odds,'1':999,'1X':1.23,X2:1.72,'12':1.33}}
  const replay=archiveWithQuotedDoubles(archive.day,[supplied])
  expect(replay.find(r=>r.match.id===archive.match.id)?.match.odds).toMatchObject({
    '1':archive.match.odds['1'],'1X':1.23,X2:1.72,'12':1.33
  })
  expect(archive.match.odds['1X']).toBe(archive.doubleChanceSource?.odds['1X'])
  expect(archiveWithQuotedDoubles(archive.day,[{...supplied,away:'Autre'}]).find(r=>r.match.id===archive.match.id)?.match.odds).toEqual(archive.match.odds)
  expect(historicalDays).toHaveLength(4)
})
it('reports missing and blocked forced markets before attempting optimization',()=>{
  const force={matchId:'a',market:'1X' as const}
  expect(()=>optimize([fixture('a')],{...config,double:false},undefined,undefined,false,{force})).toThrow(/désactivées/)
  const m=fixture('a')
  delete m.odds['1X']
  expect(()=>optimize([m],config,undefined,undefined,false,{force})).toThrow(/cote absente/)
})
it.each([10,20,30,40,50])('selects some double chance without a quota at length %i',size=>{
  const c={...config,fixed:size}
  const result=optimize(pool,c,undefined,undefined,false)
  expect(result.tickets.every(t=>t.picks.length===size)).toBe(true)
  expect(result.tickets.flatMap(t=>t.picks).some(p=>p.market.length===2)).toBe(true)
  expect(result.tickets.every(t=>new Set(t.picks.map(p=>p.match.id)).size===size)).toBe(true)
},15000)

it('retains a stable simple market and a well-priced double chance in the same ticket',()=>{
  const stable=fixture('stable',.80,.14)
  stable.odds['1X']=1.001
  stable.odds.X2=3.5
  stable.odds['12']=1.002
  const difficult=fixture('difficult')
  const c={...config,count:1,fixed:2,algorithm:5,marketObjective:0}
  const {tickets}=optimize([stable,difficult],c,undefined,undefined,false)
  const byMatch=new Map(tickets[0].picks.map(p=>[p.match.id,p.market]))
  expect(byMatch.get('stable')).toBe('1')
  expect(byMatch.get('difficult')).toBe('12')
})