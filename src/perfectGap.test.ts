import { describe, expect, it } from 'vitest'
import { portfolioExactHitProbability } from './exactHits'
import { makePick } from './generator'
import { gapCoverage, gapWeights, marginalCoverage, optimizeGap } from './perfectGap'
import { analyzePerfectGap, correctionDistance } from './perfectGapAnalysis'
import { learnGapPatterns } from './perfectGapBenchmark'
import { demo } from './store'
import { defaults, type Market, type Match, type Single, type Ticket } from './types'

const cfg={...defaults,fixed:4,overlap:100,exposure:0,outsiders:true,draws:4,alternatives:4,favorites:0}
const fixtures=demo.slice(0,4)
const ticket=(id:string,markets:Market[]):Ticket=>({id,method:cfg.method,stake:0,
  picks:fixtures.map((m,i)=>makePick(m,markets[i])!)})
const truth=(outcomes:Single[])=>new Map(fixtures.map((m,i)=>[m.id,outcomes[i]]))

describe('V14 Perfect Ticket Gap Analyzer',()=>{
  it('distinguishes aggregate coverage from a winning combination',()=>{
    const a=ticket('A',['1','1','1','1'])
    const b=ticket('B',['X','X','1','1'])
    const outcomes=truth(['X','1','1','1'])
    const diagnosis=analyzePerfectGap([a,b],outcomes,cfg)
    expect(diagnosis.settled).toBe(true)
    if(!diagnosis.settled) return
    expect(diagnosis.perfect).toBe(false)
    expect(diagnosis.best.hits).toBe(3)
    expect(diagnosis.near).toHaveLength(2)
    expect(diagnosis.best.errors[0]).toMatchObject({primary:'D',covered:1,position:1,actual:'X'})
    expect(diagnosis.best.portfolioDistance).toBe(1)
    expect(diagnosis.best.marketDistance).toBe(1)
  })

  it('checks corrections of one, two and three changes and respects locks',()=>{
    const a=ticket('A',['1','1','1','1'])
    for(let n=1;n<=3;n++) {
      const real:Single[]=fixtures.map((_,i)=>i<n?'X':'1')
      expect(correctionDistance(a,[],truth(real),cfg)).toBe(n)
      expect(correctionDistance(a,[],truth(real),cfg,true)).toBeUndefined()
    }
    const locked={...a,picks:[{...a.picks[0],locked:true},...a.picks.slice(1)]}
    expect(correctionDistance(locked,[],truth(['X','1','1','1']),cfg)).toBeUndefined()
  })

  it('counts double chance as coverage for each issue, with no gain when duplicated',()=>{
    const a=ticket('A',['1X','1','1','1'])
    const row=gapCoverage([a],cfg).rows[0]
    expect(row.hitCounts).toEqual(row.ranked.map(o=>Number(o==='1'||o==='X')))
    expect(marginalCoverage(a.picks[0],[a.picks[0]],row.probability)).toBe(0)
    expect(marginalCoverage(a.picks[0],[],row.probability)).toBeCloseTo(row.probability['1']+row.probability.X)
  })

  it('can optimize an immutable ticket without touching settlement data',()=>{
    const a=ticket('A',['1','1','1','1'])
    const original=a.picks.map(p=>p.market)
    const protectedMatch={...a.picks[0].match,get result(){throw new Error('Result must stay unread')}} as Match
    a.picks[0]={...a.picks[0],locked:true,match:protectedMatch}
    const changed=optimizeGap([a],cfg,gapWeights)
    expect(changed[0].picks[0]).toBe(a.picks[0])
    expect(a.picks.map(p=>p.market)).toEqual(original)
    expect(analyzePerfectGap([a],new Map(),cfg)).toMatchObject({settled:false})
  })

  it('keeps the exact portfolio probability when processing restrictive fixtures first',()=>{
    const group=Array.from({length:8},(_,i)=>ticket(String(i),fixtures.map((_,j)=>i&(1<<j)?'X':'1X')))
    expect(portfolioExactHitProbability(group,cfg,true)).toBeCloseTo(portfolioExactHitProbability(group,cfg),12)
  })

  it('defers success-pattern scoring until winners and failures are available',()=>{
    const f={top2:.5,dc:.5,gap:.5,concentration:.5,selection:.5,pivot:.5,similarity:.5}
    expect(learnGapPatterns([{success:true,features:f}]).score(f)).toBeUndefined()
    const learn=learnGapPatterns([{success:false,features:f},{success:true,features:{...f,top2:.8}}])
    expect(learn.score({...f,top2:.8})).toBeGreaterThan(learn.score(f)!)
  })
})
