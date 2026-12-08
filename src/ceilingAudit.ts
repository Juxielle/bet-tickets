import { analyze } from './calculations'
import { makePick, marketRejection, validateTicket } from './generator'
import { marketPortfolio } from './multiMarket'
import { scoreScenarios } from './scoring'
import { covers } from './simulation'
import { defaults, singles, type Config, type Match, type Ticket } from './types'
import type { HistoricalMatch } from './backtesting'
import type { MarketDebugReport } from './marketTrace'

export function ceilingProfile(match: Match, config: Config) {
  const analysis = analyze(match, config)
  const principal = analysis.probability[analysis.favorite] * 100
  const gap = analysis.gap * 100
  const profile = principal >= config.pivotStableProbability && gap >= config.pivotStableGap ? 'Stable' :
    principal < config.pivotTrapProbability && gap < config.pivotTrapGap ? 'Piège' :
    gap < config.moderateGap ? 'Incertain' : 'Modéré'
  return { analysis, profile }
}

export function auditCeiling(tickets: Ticket[], records: HistoricalMatch[], config: Config, trace?: MarketDebugReport) {
  config = {...defaults,...config}
  const outcomes = new Map(records.map(row => [row.match.id, row.result]))
  const settled = tickets.filter(ticket => ticket.picks.length && ticket.picks.every(p => outcomes.has(p.match.id)))
  const pool = [...new Map(settled.flatMap(t => t.picks.map(p => [p.match.id, p.match] as const))).values()]
  const matches = pool.map(match => {
    const result = outcomes.get(match.id)!
    const { analysis, profile } = ceilingProfile(match, config)
    const candidates = scoreScenarios(match, config, analysis).map(candidate => {
      const pick = makePick(match, candidate.market, analysis)
      return {...candidate, hit:covers(candidate.market,result),
        rejection:pick ? marketRejection(pick,config) : 'Cote absente',
        events:trace?.matches.find(row => row.match.id === match.id)?.stages.find(row => row.market === candidate.market)?.events}
    })
    const actualRank = [...singles].sort((a,b) => analysis.probability[b]-analysis.probability[a]).indexOf(result)+1
    const probability = analysis.probability[result]
    const coveringRank = candidates.findIndex(c => c.hit)+1
    const availableRank = candidates.findIndex(c => c.hit && !c.rejection)+1
    return {match,result,profile,probability,actualRank,coveringRank,availableRank,candidates,
      alternative:analysis.alternative, favorite:analysis.favorite}
  })
  const byId = new Map(matches.map(row => [row.match.id,row]))
  const matrix = settled.map((ticket,index) => {
    const cells = ticket.picks.map(pick => {
      const row = byId.get(pick.match.id)!
      const hit = covers(pick.market,row.result)
      if (hit) return {id:pick.match.id,market:pick.market,hit}
      const others = tickets.filter(t => t !== ticket)
      const alternatives = row.candidates.filter(c => c.hit).map(c => {
        const replacement = makePick(pick.match,c.market,analyze(pick.match,config))
        const reason = c.rejection || (pick.locked ? 'Sélection verrouillée' : replacement &&
          validateTicket(ticket.picks.map(p => p === pick ? replacement : p), {...config,stake:ticket.stake},others))
        return {market:c.market,reason}
      })
      const feasible = alternatives.find(a => !a.reason)
      const shared = others.some(t => t.picks.some(p => p.match.id === pick.match.id && !covers(p.market,row.result)))
      const scenario = row.probability < config.pivotPlausibility/100 ? 'C' : row.actualRank === 1 ? 'A' : 'B'
      const cause: 'A'|'B'|'C'|'D'|'E'|'F'|'G' = scenario === 'C' ? 'G' : !row.availableRank && row.candidates.some(c => c.hit && c.odds === undefined) ? 'F' :
        !feasible ? 'C' : scenario === 'A' ? (shared ? 'D' : 'C') :
        pick.market.length > 1 && feasible.market.length > 1 && row.availableRank > 3 ? 'E' :
        row.availableRank > 3 ? 'B' : shared ? 'D' : 'A'
      return {id:pick.match.id,market:pick.market,hit,scenario,cause,alternatives}
    })
    return {id:ticket.id,index,hits:cells.filter(c => c.hit).length,size:cells.length,
      expected:ticket.picks.reduce((sum,p) => sum+p.probability,0),cells}
  })
  const matchStats = matches.map(row => {
    const cells = matrix.flatMap(t => t.cells.filter(c => c.id === row.match.id))
    const correct = cells.filter(c => c.hit).length
    return {...row,correct,errors:cells.length-correct,accuracy:correct/cells.length}
  })
  const correlations = matches.flatMap((a,i) => matches.slice(i+1).flatMap(b => {
    const joint = matrix.flatMap(t => {
      const x = t.cells.find(c => c.id === a.match.id)
      const y = t.cells.find(c => c.id === b.match.id)
      return x && y ? [[Number(!x.hit),Number(!y.hit)]] : []
    })
    const n = joint.length
    const x = joint.reduce((s,p) => s+p[0],0)
    const y = joint.reduce((s,p) => s+p[1],0)
    const both = joint.filter(p => p[0] && p[1]).length
    const denominator = Math.sqrt(x*y*(n-x)*(n-y))
    return n ? [{first:a.match.id,second:b.match.id,n,both,phi:denominator ? (n*both-x*y)/denominator : null}] : []
  }))
  const coverage = Array.from({length:6},(_,i) => ({
    k:i+1, theoretical:matches.filter(r => r.coveringRank <= i+1).length,
    admissible:matches.filter(r => r.availableRank && r.availableRank <= i+1).length,
    exact:matches.filter(r => r.actualRank <= i+1).length,
  }))
  const portfolio = marketPortfolio(settled,new Map(pool.map(match => [match.id,ceilingProfile(match,config)])))
  return { matrix, matches:matchStats, coverage, correlations, worst:portfolio.worst, unsettled:tickets.length-settled.length,
    concentration:portfolio.failureConcentration }
}

