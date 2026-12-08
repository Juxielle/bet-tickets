import { expect, it } from 'vitest'
import { kickoffCohorts } from './chronology'
import { historicalMatches } from './historical'
import { buildLongTickets } from './longTicketBuilder'
import { buildLastMile, failureIntroduction, marginalMarkets, optimizeLastMile } from './portfolioLastMile'
import { validateTicket } from './generator'
import { v11Reference } from './sizeAdaptive'

const pool=kickoffCohorts(historicalMatches,Infinity).find(f=>f.date==='2024-10-05')!.games.map(r=>r.match)
const config={...v11Reference,fixed:20,simulations:256}

it('rejoue Swindon et distingue couverture du match et chance parfaite du portefeuille',()=>{
  const result=buildLongTickets(pool,config,1,undefined,undefined,'strict',false)
  const swindon=pool.find(m=>m.home==='Swindon' && m.away==='Harrogate')!
  const selected=result.tickets[0].picks.find(p=>p.match.id===swindon.id)
  expect(selected?.market).toBe('12')
  expect(failureIntroduction(result.builder,undefined,result.tickets[0].id,swindon.id,'X')).toEqual({stage:12})
  const trials=marginalMarkets(result.tickets,0,swindon.id,pool,config)
  const cover=trials.find(row=>row.market==='1X')!
  expect(trials).toHaveLength(6)
  expect(cover.rejection).toBe('')
  expect(cover.gain).toBeCloseTo(0)
  expect(cover.deltaPerfect).toBeGreaterThan(0)
  expect(cover.p).toBeCloseTo(.794911,5)
},15000)

it('préserve le meilleur ticket, les verrous et la priorité du portefeuille parfait',()=>{
  const settings={...config,fixed:8,count:3}
  const built=buildLastMile(pool,settings,3,undefined,undefined,false)
  const trace=built.lastMile!
  expect(trace.elites).toHaveLength(5)
  expect(trace.elites[0].metrics).toEqual(trace.before)
  expect(trace.after.perfect).toBeGreaterThanOrEqual(trace.before.perfect-1e-12)
  expect(trace.after.individual).toBeGreaterThanOrEqual(trace.before.individual-1e-12)
  expect(built.tickets).toHaveLength(3)
  for(const ticket of built.tickets) {
    expect(ticket.picks).toHaveLength(8)
    expect(validateTicket(ticket.picks,settings,built.tickets.filter(t=>t!==ticket))).toBe('')
  }
  const first=built.tickets[0]
  const locked={...first.picks[0],locked:true}
  const initial=[{...first,picks:[locked,...first.picks.slice(1)]},...built.tickets.slice(1)]
  const refined=optimizeLastMile(initial,pool,settings,3,'coverage')
  expect(refined.tickets[0].picks[0]).toBe(locked)
},15000)

it('distingue une erreur initiale et une erreur introduite par un changement de marché',()=>{
  const result=buildLongTickets(pool,{...config,fixed:4},1,undefined,undefined,'strict',false)
  const t=result.tickets[0],p=t.picks[0],trace=optimizeLastMile(result.tickets,pool,{...config,fixed:4},2,'coverage').trace
  const wrong=p.market==='12'?'X':p.market==='1'||p.market==='1X'?'2':'1'
  const right=wrong==='1'?'2':'1'
  const builder=result.builder!
  const edited={...builder,root:builder.root.map(r=>r.ticket===t.id?{...r,picks:r.picks.map(q=>q.matchId===p.match.id?{...q,market:wrong as typeof p.market}:q)}:r)}
  const move={kind:'Marché' as const,before:trace.before,after:trace.after,changes:[{
    ticketId:t.id,fromId:p.match.id,fromLabel:'Match',fromMarket:wrong as typeof p.market,toId:p.match.id,toMarket:right as typeof p.market,label:'Match',
  }]}
  expect(failureIntroduction(edited,{...trace,moves:[move]},t.id,p.match.id,wrong)).toEqual({reallocation:1})
  expect(failureIntroduction(edited,{...trace,moves:[move]},t.id,p.match.id,'X')).toBeDefined()
})
