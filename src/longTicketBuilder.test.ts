import { expect, it } from 'vitest'
import { portfolioExactHitProbability } from './exactHits'
import { validateTicket } from './generator'
import { historicalMatches } from './historical'
import { buildLongTickets } from './longTicketBuilder'
import { v11Reference } from './sizeAdaptive'

const pool=historicalMatches.filter(r=>r.day==='2024-09-28').slice(0,24).map(r=>r.match)
const config={...v11Reference,count:3,fixed:10,minOdds:5,simulations:256}

it('préserve la base et reconstruit chaque étape jusqu’au portefeuille final',()=>{
  const run=buildLongTickets(pool,config,1)
  const trace=run.builder!
  expect(run.tickets).toHaveLength(3)
  expect(trace.steps.map(s=>s.size)).toEqual([4,5,6,7,8,9,10])
  const actual=portfolioExactHitProbability(run.tickets,config)
  expect(trace.steps.at(-1)?.perfect).toBeCloseTo(actual,12)
  for(const [index,step] of trace.steps.entries()) {
    if(!index) continue
    expect(step.additions).toHaveLength(3)
    expect(step.perfect).toBeLessThanOrEqual(trace.steps[index-1].perfect+1e-12)
    for(const add of step.additions) expect(add.damage).toBeCloseTo(add.scoreBefore-add.scoreAfter,12)
  }
  for(const t of run.tickets) {
    const root=trace.root.find(r=>r.ticket===t.id)!
    expect(t.picks.slice(0,4).map(p=>[p.match.id,p.market])).toEqual(root.picks.map(p=>[p.matchId,p.market]))
    expect(validateTicket(t.picks,config,run.tickets.filter(o=>o!==t))).toBe('')
    for(const pick of t.picks) expect(pick.odds).toBe(pick.match.odds[pick.market])
  }
})

it('respecte l’interdiction des doubles chances et la taille de départ à cinq matchs',()=>{
  const settings={...config,fixed:8,count:2,double:false,minOdds:0}
  const run=buildLongTickets(pool,settings,2,undefined,undefined,'strict',false)
  expect(run.builder?.steps.map(s=>s.size)).toEqual([5,6,7,8])
  expect(run.tickets.every(t=>t.picks.length===8 && t.picks.every(p=>p.market.length===1))).toBe(true)
})

it('respecte les verrous et arrête clairement une extension infaisable',()=>{
  const raw=buildLongTickets(pool,{...config,fixed:4,count:1,minOdds:0},1,undefined,undefined,'strict',false)
  const root=raw.tickets[0]
  const locked={...root,picks:root.picks.map((p,i)=>i===0 ? {...p,locked:true} : p)}
  const next=buildLongTickets(pool,{...config,count:1,fixed:6,minOdds:0},5,undefined,[locked],'pillars',false)
  expect(next.tickets[0].picks.find(p=>p.locked)?.match.id).toBe(root.picks[0].match.id)
  expect(()=>buildLongTickets(pool.slice(0,5),config,1)).toThrow('10 matchs distincts')
})
