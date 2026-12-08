import { expect, it } from 'vitest'
import { optimizeCoverage } from './coverageOptimization'
import { makePick, validateTicket } from './generator'
import { defaults, type Market, type Match, type Ticket } from './types'

const oxford: Match = {
  id:'oxford', home:'Oxford', away:'Burnley', date:'2024-09-28T15:00', sport:'Football', country:'Angleterre',
  league:'Championship',category:'Seniors',odds:{'1':3.27,X:3.54,'2':2.16,'1X':1.81,X2:1.29,'12':1.29},
}
const stable: Match = {...oxford,id:'stable',odds:{'1':1.17,X:8,'2':13,'1X':1.05,X2:5,'12':1.12}}
const config = {...defaults,fixed:2,count:3,exposure:0,overlap:100,outsiders:true,multiMarket:true}
const ticket = (market:Market,i:number):Ticket => ({
  id:String(i),method:config.method,stake:0,picks:[makePick(oxford,market)!,{...makePick(stable,'1')!,locked:i===0}],
})

it('partage les issues entre tickets et préserve leurs contraintes et sélections stables', () => {
  const start = (['12','X2','1X'] as const).map(ticket)
  const result = optimizeCoverage(start,config)
  const row = result.before.matrix[0]
  expect(row.outcomes.find(o => o.outcome==='X')).toMatchObject({count:2,probability:expect.closeTo(.26871,4)})
  expect(row.probability).toBeCloseTo(1)
  expect(result.before.probability[0]).toBeGreaterThanOrEqual(result.before.probability[1])
  expect(result.before.probability[1]).toBeGreaterThanOrEqual(result.before.probability[2])
  expect(result.swaps.every(s => s.gain.score>0)).toBe(true)
  expect(result.counts.tried).toBe(result.counts.invalid+result.counts.nonPositive+result.counts.superseded+result.swaps.length)
  for (const [i,t] of result.tickets.entries()) {
    expect(t.picks[1]).toBe(start[i].picks[1])
    expect(validateTicket(t.picks,config,result.tickets.filter(r => r!==t))).toBe('')
  }
})
