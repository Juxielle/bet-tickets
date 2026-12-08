import { describe, expect, it } from 'vitest'
import { runGenerationJob } from './generationJob'
import { effectiveGenerationConfig } from './generationSettings'
import { historicalMatches } from './historical'
import { auditPortfolio } from './regressionAudit'
import { parseFrozenRegression, replayFrozenRegression, ticketSignature } from './regressionReplay'
import { defaults } from './types'

const records=historicalMatches.filter(r=>r.day==='2024-09-14').slice(0,8)
const pool=records.map(r=>r.match)
const outcomes=Object.fromEntries(records.map(r=>[r.match.id,r.result]))
const config={...defaults,fixed:5,count:4,overlap:100,exposure:0}
const frozen={pool,outcomes,configurations:[{label:'Current',config}]}

describe('V14.1 regression audit',()=>{
  it('scopes V13 sharing without changing the regular generation settings',()=>{
    const configured={...defaults,max:5,matchSelection:4}
    expect(effectiveGenerationConfig(configured,true)).toMatchObject({fixed:5,overlap:100,exposure:0})
    expect(configured).toMatchObject({fixed:0,overlap:75,exposure:4})
    expect(effectiveGenerationConfig({...configured,matchSelection:0},true))
      .toEqual({...defaults,max:5})
  })

  it('keeps experimental fixed sizes and implicit pivot methods out of stored settings',()=>{
    for(const flag of ['sizeAdaptive','longBuilder','lastMile'] as const) {
      const configured={...defaults,[flag]:1,max:6}
      expect(effectiveGenerationConfig(configured,false)).toMatchObject({fixed:6,method:defaults.method})
      expect(configured.fixed).toBe(0)
    }
  })

  it('replays the full original entry point and validates exactly four tickets of five',()=>{
    const direct=runGenerationJob({matches:pool,configurations:[config]})
    expect('tickets' in direct).toBe(true)
    if(!('tickets' in direct)) return
    const replay=replayFrozenRegression(parseFrozenRegression(frozen))[0]
    expect(replay.signature).toBe(ticketSignature(direct.tickets[0]))
    expect(replay.metrics?.hits).toHaveLength(4)
    expect(replay.metrics?.issues).toEqual([])
    expect(replay.metrics!.exactPicks+replay.metrics!.dcPicks).toBe(20)
    expect(()=>auditPortfolio(direct.tickets[0].slice(0,3),config,new Map(Object.entries(outcomes)),pool)).toThrow(/3 \/ 4/)
  })

  it('rejects a reference with missing odds data, results or model settings',()=>{
    expect(()=>parseFrozenRegression({...frozen,outcomes:{}})).toThrow()
    expect(()=>parseFrozenRegression({...frozen,configurations:[{label:'Current',config:{fixed:5,count:4}}]})).toThrow()
    expect(()=>parseFrozenRegression({...frozen,pool:pool.map(m=>({...m,odds:{X:2}}))})).toThrow()
  })
})
