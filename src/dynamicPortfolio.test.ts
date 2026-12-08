import { describe, expect, it } from 'vitest'
import { allocateBudget, analyzeDynamicDay, modelPerformance, optimizeDynamicPortfolio, settleDynamic,
  type DynamicEvidence, type DynamicRequest } from './dynamicPortfolio'
import { makePick } from './generator'
import { historicalMatches } from './historical'
import { matchDay } from './temporalForm'

const archive=historicalMatches.filter(r=>r.day==='2024-09-28').slice(0,10)
const day=matchDay(archive[0].match)
const pool=archive.map(r=>r.match)
const request:DynamicRequest={day,budget:399.99,minimum:50,maximum:200,objective:'Équilibre',risk:50,form:false,limit:8}
const sample:DynamicEvidence={day:'2024-09-21',availableAt:'2024-09-22T12:00:00Z',model:'Current',length:2,count:2,
  perfect:1,high:1,near:1,forecast:.7,best:2,expected:1.6,dc:.8,concentration:.15,diversity:.6}

describe('V15 dynamic portfolio',()=>{
  it('never spends above the budget and respects minimum, maximum and preferred stake',()=>{
    expect(allocateBudget({...request,budget:100.01,minimum:50,preferred:50.01},2,false))
      .toEqual({stake:50,total:100,remaining:.01})
    expect(allocateBudget({...request,budget:100.01,minimum:50},3,true)).toBeUndefined()
    const prudent=allocateBudget({...request,budget:100,minimum:10,preferred:90},1,true)
    expect(prudent).toEqual({stake:65,total:65,remaining:35})
  })
  it('uses only settled evidence from earlier dates with an exact length and count',()=>{
    const evidence=[sample,{...sample,day,perfect:0},{...sample,availableAt:day+'T12:00:00Z',perfect:0},
      {...sample,count:3,perfect:0}]
    expect(modelPerformance(evidence,day,'Current',2,2)).toMatchObject({days:1,perfect:1,correction:0})
    expect(modelPerformance(evidence,day,'V12',2,2).days).toBe(0)
  })
  it('filters duplicate and incomplete fixtures and computes double chance from exclusive outcomes',()=>{
    const original={...pool[0],odds:{'1':2,X:3,'2':4}}
    const included=analyzeDynamicDay([original,original,...pool.slice(1)],day,false,[])
    expect(included.rows).toHaveLength(pool.length)
    const row=included.rows.find(r=>r.match.id===original.id)!
    expect(row.probability['1X']).toBeCloseTo(row.probability['1']+row.probability.X)
    expect(row.probability.X2).toBeCloseTo(row.probability.X+row.probability['2'])
    expect(row.probability['12']).toBeCloseTo(row.probability['1']+row.probability['2'])
    expect(row.quotedDoubles).toEqual([])
    expect(analyzeDynamicDay(pool,day,false,[],Date.parse('2025-01-01')).pool).toHaveLength(0)
  })
  it('runs automatic search, reports honest intervals and respects a manual override',()=>{
    const report=optimizeDynamicPortfolio(pool,request,[sample],[])
    expect(report.candidates.length).toBeGreaterThan(0)
    expect(report.searched).toBeLessThanOrEqual(request.limit)
    const {configuration:c,tickets,forecast,remaining}=report.candidates[0]
    expect(c.totalStake).toBeLessThanOrEqual(request.budget)
    expect(c.totalStake+remaining).toBeCloseTo(request.budget,2)
    expect(tickets.every(t=>t.picks.length===c.matchCount && t.stake===c.stakePerTicket)).toBe(true)
    expect(tickets).toHaveLength(c.ticketCount)
    expect(forecast.intervals[0][0]).toBeLessThanOrEqual(forecast.perfect)
    expect(forecast.intervals[0][1]).toBeGreaterThanOrEqual(forecast.perfect)
    const fixed=optimizeDynamicPortfolio(pool,{...request,fixed:{model:'Current',length:5,count:2}},[],[])
    expect(fixed.candidates[0].configuration).toMatchObject({modelId:'Current',matchCount:5,ticketCount:2})
  },15000)
  it('counts exact 1X2 and covered double chance separately after settlement',()=>{
    const first=makePick(pool[0],'1')!
    const second=makePick(pool[1],'1X')!
    const ticket={id:'one',method:16,stake:100,picks:[first,second]}
    const result=settleDynamic([ticket],new Map([[first.match.id,'1'],[second.match.id,'X']]))
    expect(result[0]).toMatchObject({settled:true,hits:2,exact:1,dc:1})
    expect(result[0].gross).toBeCloseTo(100*first.odds*second.odds)
    expect(settleDynamic([ticket],new Map()).at(0)).toMatchObject({settled:false,gross:0})
  })
})
