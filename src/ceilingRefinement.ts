import { ceilingProfile } from './ceilingAudit'
import { makePick, permitted } from './generator'
import { marketPortfolio } from './multiMarket'
import { improveMarkets } from './marketSearch'
import { covers } from './simulation'
import { markets, singles, type Config, type Match, type Pick, type Ticket } from './types'

export const ceilingObjectives = ['Expected Hits','P(90 %+)','MAX HIT 10','Portefeuille équilibré'] as const
export type CeilingObjective = typeof ceilingObjectives[number]

export function hitDistribution(probabilities: number[]) {
  const mass = [1]
  for (const p of probabilities) {
    mass.push(0)
    for (let k=mass.length-1;k>=0;k--) mass[k]=mass[k]*(1-p)+(mass[k-1] ?? 0)*p
  }
  return mass
}

const doubleCount = (ticket: Ticket) => ticket.picks.filter(p => p.market.length>1).length

export function refineCeiling(tickets: Ticket[], matches: Match[], config: Config, objective: CeilingObjective) {
  const profiles = new Map(matches.map(match => [match.id,ceilingProfile(match,config)]))
  const options = new Map(matches.map(match => {
    const {analysis,profile} = profiles.get(match.id)!
    const picks = markets.map(m => makePick(match,m,analysis)).filter((p):p is Pick => !!p && permitted(p,config))
    return [match.id,objective==='Portefeuille équilibré' && profile==='Stable' ? [] : picks] as const
  }))
  const limits = tickets.map(doubleCount)
  const grade = (portfolio: Ticket[]) => {
    const expected = portfolio.reduce((sum,t) => sum+t.picks.reduce((s,p) => s+p.probability,0)/t.picks.length,0)/portfolio.length
    if (objective==='Expected Hits') return expected
    if (objective==='MAX HIT 10') return Math.max(...portfolio.map(t => t.picks.reduce((p,pick) => p*pick.probability,1)))
    const thresholds = portfolio.map(t => {
      const distribution = hitDistribution(t.picks.map(p => p.probability))
      const tail = (rate:number) => distribution.slice(Math.ceil(rate*t.picks.length)).reduce((sum,p) => sum+p,0)
      return {near:tail(.9),good:tail(.8),full:distribution.at(-1)!}
    })
    const mean = (key:keyof typeof thresholds[number]) => thresholds.reduce((sum,t) => sum+t[key],0)/thresholds.length
    if (objective==='P(90 %+)') return mean('near')
    if (portfolio.some((t,i) => doubleCount(t)>limits[i])) return -Infinity
    const stats = marketPortfolio(portfolio,profiles)
    const contested = [...profiles].filter(([,r]) => r.profile==='Incertain' || r.profile==='Piège')
    const missed = contested.reduce((sum,[id,{analysis}]) => sum+singles.reduce((s,outcome) => s+
      (portfolio.some(t => t.picks.some(p => p.match.id===id && covers(p.market,outcome))) ? 0 : analysis.probability[outcome]),0),0)
    return expected+mean('good')+mean('near')+mean('full')-.5*stats.failureConcentration-.3*missed/Math.max(1,contested.length)
  }
  return improveMarkets(tickets,config,options,grade,{spend:()=>true}).tickets
}
