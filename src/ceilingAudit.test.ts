import { describe, expect, it } from 'vitest'
import { auditCeiling } from './ceilingAudit'
import { hitDistribution, refineCeiling } from './ceilingRefinement'
import { makePick, validateTicket } from './generator'
import { defaults, markets, singles, type Match, type Ticket } from './types'

const match: Match = {
  id:'match', home:'A', away:'B', date:'2024-09-21T15:00', sport:'Football', country:'', league:'', category:'',
  odds:{'1':2,X:3.3,'2':4.5,'1X':1.24,X2:1.8,'12':1.4},
}
const config = {...defaults,fixed:1,favorites:0,count:3,overlap:100,exposure:0,outsiders:true,multiMarket:true}
const ticket = (market:typeof markets[number]): Ticket => ({
  id:market,method:config.method,stake:0,picks:[makePick(match,market)!],
})

describe('V7', () => {
  it('évalue les six marchés avec les trois issues, et laisse les résultats inconnus en attente', () => {
    const tickets = markets.map(ticket)
    expect(auditCeiling(tickets,[],config).unsettled).toBe(6)
    const expected = [['1','1X','12'],['X','1X','X2'],['2','X2','12']]
    for (const [i,result] of singles.entries()) {
      const report = auditCeiling(tickets,[{match,result}],config)
      expect(report.matrix.filter(t => t.hits===1).map(t => t.id)).toEqual(expected[i])
      expect(report.matches[0]).toMatchObject({correct:3,errors:3,accuracy:.5})
      expect(report.coverage[5].theoretical).toBe(1)
    }
  })

  it('calcule la distribution exacte des hits sous indépendance', () => {
    const mass = hitDistribution([.5,.75])
    expect(mass).toEqual([.125,.5,.375])
  })

  it('préserve les contraintes, verrouillages et plafonds de doubles du portefeuille équilibré', () => {
    const initial = [ticket('1'),ticket('X'),ticket('12')]
    initial[0].picks[0].locked = true
    const result = refineCeiling(initial,[match],config,'Portefeuille équilibré')
    expect(result[0].picks[0]).toBe(initial[0].picks[0])
    for (const [i,t] of result.entries()) {
      expect(validateTicket(t.picks,config,result.filter(r => r!==t))).toBe('')
      expect(t.picks.filter(p => p.market.length===2).length).toBeLessThanOrEqual(initial[i].picks.filter(p => p.market.length===2).length)
    }
  })
})
