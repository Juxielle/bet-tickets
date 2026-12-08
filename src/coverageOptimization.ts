import { ceilingProfile } from './ceilingAudit'
import { makePick, permitted, validateTicket } from './generator'
import { randomSource } from './random'
import { covers } from './simulation'
import { markets, singles, type Config, type Market, type Pick, type Ticket } from './types'

export const coverageVariant = 'V7.1 · Couverture du portefeuille'
const searchSamples = 2048
const evaluationSamples = 16384

function coverageModel(tickets: Ticket[], config: Config, samples: number, seed: number) {
  const pool = [...new Map(tickets.flatMap(t => t.picks.map(p => [p.match.id,p.match] as const))).values()]
  const rng = randomSource(seed)
  const profiles = new Map(pool.map(match => {
    const {analysis,profile} = ceilingProfile(match,config)
    const probabilities = singles.map(s => analysis.probability[s])
    const uncertaintyScore = (analysis.uncertainty + (1-analysis.gap))/2
    const stabilityScore = (analysis.probability[analysis.favorite]+analysis.gap+1-analysis.uncertainty)/3
    const draws = Uint8Array.from({length:samples},() => {
      const u = rng()
      return u<probabilities[0] ? 0 : u<probabilities[0]+probabilities[1] ? 1 : 2
    })
    const hits = new Map(markets.map(m => [m,draws.map(i => Number(covers(m,singles[i])))]))
    return [match.id,{match,analysis,probabilities,profile,uncertaintyScore,stabilityScore,hits}] as const
  }))
  const hitCache = new WeakMap<Ticket,Uint8Array>()
  const ticketHits = (ticket:Ticket) => {
    const cached = hitCache.get(ticket)
    if (cached) return cached
    const counts = new Uint8Array(samples)
    for (const p of ticket.picks) {
      const hit = profiles.get(p.match.id)!.hits.get(p.market)!
      for (let i=0;i<samples;i++) counts[i]+=hit[i]
    }
    hitCache.set(ticket,counts)
    return counts
  }
  const assess = (portfolio:Ticket[]) => {
    const n = portfolio.length
    const picks = portfolio.map(t => new Map(t.picks.map(p => [p.match.id,p.market])))
    const pairs = n*(n-1)/2
    let coverage=0, uncertaintyCoverage=0, uncertaintyWeight=0, concentration=0
    let stableVariation=0, stableCount=0
    const matrix = pool.map(match => {
      const row = profiles.get(match.id)!
      const selections = picks.map(t => t.get(match.id))
      const outcomes = singles.map((outcome,i) => {
        const flags = selections.map(m => m!==undefined && covers(m,outcome))
        const count = flags.filter(Boolean).length
        const failed = selections.filter(Boolean).length-count
        const probability = row.probabilities[i]
        concentration += probability*failed*(failed-1)/2
        return {outcome,probability,count}
      })
      const probability = outcomes.reduce((sum,o) => sum+(o.count ? o.probability : 0),0)
      coverage += probability
      if (row.profile==='Stable') {
        stableCount++
        stableVariation += (new Set(selections.filter(Boolean)).size-1)/Math.max(1,n-1)
      } else {
        const weight = row.uncertaintyScore*(row.profile==='Piège'?1.5:1)
        uncertaintyWeight += weight
        // Diminishing returns for covering a plausible exact outcome on more than one ticket.
        uncertaintyCoverage += weight*outcomes.reduce((sum,o) =>
          sum+o.probability*(1-Math.pow(.40,o.count)),0)
      }
      return {match,profile:row.profile,stabilityScore:row.stabilityScore,uncertaintyScore:row.uncertaintyScore,
        selections,outcomes,probability}
    })
    // Probability-weighted Jaccard similarity of the markets, averaged across ticket pairs.
    const selectedMass = matrix.reduce((sum,row) => sum+row.outcomes.reduce((s,o) => s+o.count*o.probability,0),0)
    let jaccard = 0
    for (let a=0;a<n;a++) for (let b=a+1;b<n;b++) {
      let both=0, either=0
      for (const row of matrix) {
        const left = row.selections[a]
        const right = row.selections[b]
        for (const {outcome,probability} of row.outcomes) {
          const x = left!==undefined && covers(left,outcome)
          const y = right!==undefined && covers(right,outcome)
          if (x || y) either+=probability
          if (x && y) both+=probability
        }
      }
      jaccard+=either ? both/either : 0
    }
    const draws = portfolio.map(ticketHits)
    const thresholds = [80,90,100]
    const hits = thresholds.map(rate => portfolio.map(t => Math.ceil(t.picks.length*rate/100)))
    const tails = [0,0,0]
    for (const [k,target] of hits.entries()) for (let i=0;i<samples;i++) {
      for (let j=0;j<n;j++) if (draws[j][i]>=target[j]) { tails[k]++; break }
    }
    const expected = selectedMass/n
    const probability = tails.map(x => x/samples)
    const coverageScore = coverage/pool.length
    const uncertain = uncertaintyCoverage/(uncertaintyWeight || 1)
    const failureConcentration = concentration/((pairs || 1)*pool.length)
    const redundancy = jaccard/(pairs || 1)
    const unnecessaryDiversification = stableVariation/(stableCount || 1)
    const length = portfolio.reduce((sum,t) => sum+t.picks.length,0)/n
    const score = expected/length + .20*probability[0]+.30*probability[1]+.25*probability[2]+
      .35*coverageScore+.95*uncertain-.35*failureConcentration-.12*redundancy-.25*unnecessaryDiversification
    return {expected,probability,coverageScore,uncertain,failureConcentration,redundancy,score,matrix}
  }
  return {profiles,assess}
}

type Metrics = ReturnType<ReturnType<typeof coverageModel>['assess']>
function marginalGain(before:Metrics,after:Metrics) {
  return {expected:after.expected-before.expected,coverage:after.coverageScore-before.coverageScore,
    uncertaintyCoverage:after.uncertain-before.uncertain,
    p80:after.probability[0]-before.probability[0],p90:after.probability[1]-before.probability[1],
    pFull:after.probability[2]-before.probability[2],redundancy:after.redundancy-before.redundancy,
    concentration:after.failureConcentration-before.failureConcentration,score:after.score-before.score}
}

export function optimizeCoverage(initial:Ticket[], config:Config) {
  const model = coverageModel(initial,config,searchSamples,(config.seed ^ 0x1759)>>>0)
  const candidates = new Map([...model.profiles].map(([id,row]) => [id,markets
    .map(m => makePick(row.match,m,row.analysis)).filter((p):p is Pick => !!p && permitted(p,config))]))
  let tickets = initial
  let current = model.assess(initial)
  const swaps:{ticket:number;matchId:string;from:Market;to:Market;gain:ReturnType<typeof marginalGain>}[] = []
  const counts = {tried:0,invalid:0,nonPositive:0,superseded:0}
  const sweepLimit = 20
  let converged = false
  for (let sweep=0;sweep<sweepLimit;sweep++) {
    let changed = false
    for (let i=0;i<tickets.length;i++) for (let j=0;j<tickets[i].picks.length;j++) {
      const ticket = tickets[i]
      const pick = ticket.picks[j]
      if (pick.locked || model.profiles.get(pick.match.id)!.profile==='Stable') continue
      let best: {portfolio:Ticket[];metrics:Metrics;market:Market} | undefined
      const others = tickets.filter((_,index) => index!==i)
      for (const candidate of candidates.get(pick.match.id)!) {
        if (candidate.market===pick.market) continue
        counts.tried++
        const picks = ticket.picks.map((p,index) => index===j ? candidate : p)
        if (validateTicket(picks,{...config,stake:ticket.stake},others)) {counts.invalid++;continue}
        const portfolio=tickets.map((t,index) => index===i ? {...t,picks} : t)
        const metrics=model.assess(portfolio)
        if (metrics.score<=current.score+1e-10) {counts.nonPositive++;continue}
        if (best) counts.superseded++
        if (!best || metrics.score>best.metrics.score) best={portfolio,metrics,market:candidate.market}
      }
      if (!best) continue
      swaps.push({ticket:i+1,matchId:pick.match.id,from:pick.market,to:best.market,gain:marginalGain(current,best.metrics)})
      tickets=best.portfolio
      current=best.metrics
      changed=true
    }
    if (!changed) {converged=true;break}
  }
  const evaluation = coverageModel(initial,config,evaluationSamples,(config.seed ^ 0xf11684)>>>0)
  const before = evaluation.assess(initial)
  const after = evaluation.assess(tickets)
  return {tickets,before,after,swaps,counts,converged,samples:evaluationSamples}
}
