import { describe, expect, it } from 'vitest'
import { historicalMatches } from './historical'
import { rankMatches, selectMatches, selectionStrategies } from './matchSelection'
import { chooseSelectionStrategy } from './selectionBenchmark'
import { optimizeMatchSelection } from './selectionPipeline'
import { defaults, type Match } from './types'

const pool:Match[]=Array.from({length:40},(_,i)=>{
  const source=historicalMatches[i].match
  return {...source,id:'synthetic-'+i,home:'Home '+i,away:'Away '+i,date:'2026-11-24T16:00:00+01:00'}
})
const config={...defaults,fixed:10,count:4,overlap:100,exposure:0,simulations:128}

describe('V13 match selection',()=>{
  it('selects N distinct matches from 40 and explains forced exchanges',()=>{
    const top=selectMatches(pool,10,config,'Top-N qualité')
    const optimized=selectMatches(pool,10,config,'Set Optimizer')
    expect(new Set(optimized.matches.map(m=>m.id)).size).toBe(10)
    expect(optimized.trace.rows.filter(r=>!r.selected)).toHaveLength(30)
    expect(optimized.trace.rows.filter(r=>r.selected).every(r=>Number.isFinite(r.marginal))).toBe(true)
    expect(optimized.trace.rows.some(r=>!r.selected && r.swap)).toBe(true)
    expect(optimized.trace.metrics.score).toBeGreaterThanOrEqual(top.trace.metrics.score-1e-9)
    expect(optimized.trace.perturb.map(r=>r.change)).toEqual([-.02,.02])
    for(const r of optimized.trace.perturb) expect(r.overlap).toBeGreaterThanOrEqual(0)
  })

  it('compares the six strategies for 4 of 40 and restricts Progressive to the chosen set',()=>{
    const settings={...config,fixed:4}
    for(const strategy of selectionStrategies) {
      const result=optimizeMatchSelection(pool,settings,strategy)
      expect(result.selection?.analyzed).toBe(40)
      expect(result.tickets).toHaveLength(4)
      expect(result.tickets.every(t=>t.picks.length===4)).toBe(true)
    }
    const result=optimizeMatchSelection(pool,{...settings,fixed:5},'Set Optimizer',true)
    const chosen=result.selection!.rows.filter(r=>r.selected).map(r=>r.matchId).sort()
    expect(result.builder).toBeDefined()
    for(const ticket of result.tickets) expect(ticket.picks.map(p=>p.match.id).sort()).toEqual(chosen)
  })

  it('ranks by the strongest eligible probability in probability mode',()=>{
    const ranked=rankMatches(pool,config).filter(r=>r.multiple.length).sort((a,b)=>b.bestProbability-a.bestProbability)
    const selected=selectMatches(pool,10,config,'Top-N probabilité').trace.rows.filter(r=>r.selected)
    expect(selected.map(r=>r.bestProbability).sort((a,b)=>b-a)).toEqual(ranked.slice(0,10).map(r=>r.bestProbability))
  })

  it('keeps a required match and allocates the same set on all tickets',()=>{
    const required=rankMatches(pool,config).filter(r=>r.multiple.length).at(-1)!.match.id
    expect(selectMatches(pool,10,config,'Hybrid',{required:new Set([required])}).matches.some(m=>m.id===required)).toBe(true)
    const result=optimizeMatchSelection(pool,config,'Hybrid')
    const ids=result.selection!.rows.filter(r=>r.selected).map(r=>r.matchId).sort()
    expect(result.tickets).toHaveLength(4)
    for(const ticket of result.tickets) expect(ticket.picks.map(p=>p.match.id).sort()).toEqual(ids)
    expect(()=>optimizeMatchSelection(pool,{...config,overlap:75},'Hybrid')).toThrow(/100 %/)
  })

  it('keeps future results out of automatic strategy selection',()=>{
    const result=()=>{throw new Error('Future result read')}
    const future={match:{...pool[0],date:'2026-11-25T16:00:00+01:00'},get result(){return result()}}
    expect(chooseSelectionStrategy(pool,config,[future])).toBe('Top-N qualité')
  })
})
