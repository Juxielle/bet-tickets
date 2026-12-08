import { ceilingProfile } from './ceilingAudit'
import { makePick, permitted, validateTicket } from './generator'
import { marketPortfolio } from './multiMarket'
import { scoreScenarios } from './scoring'
import { covers, simulate } from './simulation'
import { singles, type Config, type Market, type Pick, type Ticket } from './types'

export function prepareExactProfiles(tickets:Ticket[],config:Config) {
  const pool=[...new Map(tickets.flatMap(t=>t.picks.map(p=>[p.match.id,p.match] as const))).values()]
  return pool.map(match=>({match,...ceilingProfile(match,config)}))
}
type Profile=ReturnType<typeof prepareExactProfiles>[number]

function outcomeMasks(tickets:Ticket[],profiles:Profile[]) {

  const picks=tickets.map(t=>new Map(t.picks.map(p=>[p.match.id,p.market])))
  return profiles.map(({match,analysis})=>singles.map(outcome=>({
    probability:analysis.probability[outcome],
    mask:picks.reduce((mask,byId,i)=>{
      const market=byId.get(match.id)
      return market===undefined || covers(market,outcome) ? mask | (1n<<BigInt(i)) : mask
    },0n),
  })))
}

// Merge exact outcome paths whenever the same subset of tickets can still finish perfectly.
function survivorProbability(rows:ReturnType<typeof outcomeMasks>,count:number,ignore=-1) {
  if(!count) return 0
  if(count<=30) {
    let numeric=new Map([[2**count-1,1]])
    for(const [index,row] of rows.entries()) {
      if(index===ignore) continue
      const next=new Map<number,number>()
      for(const {mask,probability} of row) {
        const bits=Number(mask)
        for(const [survivors,mass] of numeric) {
          const alive=survivors & bits
          if(alive) next.set(alive,(next.get(alive) ?? 0)+mass*probability)
        }
      }
      numeric=next
    }
    return Math.min(1,[...numeric.values()].reduce((sum,p)=>sum+p,0))
  }
  let states=new Map([[(1n<<BigInt(count))-1n,1]])
  for(const [index,row] of rows.entries()) {
    if(index===ignore) continue
    const next=new Map<bigint,number>()
    for(const [survivors,mass] of states) for(const {mask,probability} of row) {
      const alive=survivors & mask
      if(alive) next.set(alive,(next.get(alive) ?? 0)+mass*probability)
    }
    states=next
  }
  return Math.min(1,[...states.values()].reduce((sum,p)=>sum+p,0))
}

export function portfolioExactHitProbability(tickets:Ticket[],config:Config,mostConstrainingFirst=false) {
  if(tickets.some(t=>!t.picks.length)) throw new Error('Un ticket vide ne peut pas être évalué.')
  const rows=outcomeMasks(tickets,prepareExactProfiles(tickets,config))
  if(!mostConstrainingFirst) return survivorProbability(rows,tickets.length)
  const ordered=rows.map(row=>({row,survivors:row.reduce((sum,{mask,probability})=>{
    let alive=0
    for(let bits=mask;bits;bits&=bits-1n) alive++
    return sum+probability*alive
  },0)})).sort((a,b)=>a.survivors-b.survivors)
  return survivorProbability(ordered.map(({row})=>row),tickets.length)
}

function tail(mass:number[],threshold:number) {
  return mass.slice(threshold).reduce((sum,p)=>sum+p,0)
}

function secondary(tickets:Ticket[],config:Config) {
  const size=tickets[0].picks.length
  const [row]=simulate([tickets],{iterations:1024,seed:config.seed ^ 35431})
  const mass=row.maximumDistribution
  return [tail(mass,size-1),tail(mass,size-2),mass.reduce((sum,p,i)=>sum+p*i,0),row.meanCorrect]
}

function improves(after:number[],before:number[]) {
  for(const [i,value] of after.entries()) {
    const delta=value-before[i]
    if(Math.abs(delta)>1e-12) return delta>0
  }
  return false
}

export function refineExactHits(initial:Ticket[],config:Config) {
  const profiles=prepareExactProfiles(initial,config)
  const exact=(tickets:Ticket[])=>survivorProbability(outcomeMasks(tickets,profiles),tickets.length)
  const candidates=new Map(profiles.map(({match,analysis,profile})=>[match.id,profile==='Stable' ? [] :
    scoreScenarios(match,config,analysis).map(row=>makePick(match,row.market,analysis)).filter((p):p is Pick=>!!p && permitted(p,config))]))
  let tickets=initial
  let probability=exact(initial)
  let tieBreak:number[]|undefined
  const swaps:{ticket:number;matchId:string;from:Market;to:Market;deltaExact:number;delta19Plus:number;delta18Plus:number;deltaExpected:number;deltaCoverage:number}[]=[]
  let converged=false
  for(let pass=0;pass<8;pass++) {
    let changed=false
    for(const [i,ticket] of tickets.entries()) for(let j=0;j<ticket.picks.length;j++) {
      const active=tickets[i]
      const pick=active.picks[j]
      if(pick.locked) continue
      const others=tickets.filter((_,index)=>index!==i)
      let best=tickets
      let bestProbability=probability
      let bestTie=tieBreak
      for(const option of candidates.get(pick.match.id) ?? []) {
        if(option.market===pick.market) continue
        const picks=active.picks.map((p,index)=>index===j ? option : p)
        if(validateTicket(picks,{...config,stake:active.stake},others)) continue
        const trial=tickets.map((t,index)=>index===i ? {...t,picks} : t)
        const trialProbability=exact(trial)
        if(trialProbability>bestProbability+1e-12) {
          best=trial
          bestProbability=trialProbability
          bestTie=undefined
        } else if(Math.abs(trialProbability-bestProbability)<=1e-12) {
          bestTie ??= secondary(best,config)
          const trialTie=secondary(trial,config)
          if(improves(trialTie,bestTie)) {best=trial;bestProbability=trialProbability;bestTie=trialTie}
        }
      }
      if(best===tickets) continue
      const before=tieBreak ?? secondary(tickets,config)
      const after=bestTie ?? secondary(best,config)
      const coverage=(portfolio:Ticket[])=>marketPortfolio(portfolio,new Map(profiles.map(r=>[r.match.id,r]))).marketCoverage
      swaps.push({ticket:i+1,matchId:pick.match.id,from:pick.market,to:best[i].picks[j].market,
        deltaExact:bestProbability-probability,delta19Plus:after[0]-before[0],delta18Plus:after[1]-before[1],
        deltaExpected:after[3]-before[3],deltaCoverage:coverage(best)-coverage(tickets)})
      tickets=best
      probability=bestProbability
      tieBreak=after
      changed=true
    }
    if(!changed) {converged=true;break}
  }
  return {tickets,swaps,converged}
}

export function exactHitMetrics(tickets:Ticket[],config:Config,simulation:ReturnType<typeof simulate>[number]) {
  const profiles=prepareExactProfiles(tickets,config)
  const masks=outcomeMasks(tickets,profiles)
  const exact=survivorProbability(masks,tickets.length)
  const portfolio=marketPortfolio(tickets,new Map(profiles.map(r=>[r.match.id,r])))
  const signatures=tickets.map(t=>JSON.stringify(t.picks.map(p=>[p.match.id,p.market]).sort()))
  const size=tickets[0].picks.length
  const mass=simulation.maximumDistribution
  const thresholds=Array.from({length:Math.min(size,4)+1},(_,offset)=>({
    hits:size-offset,probability:offset ? Math.max(exact,tail(mass,size-offset)) : exact,
  }))
  return {exact,thresholds,expectedMax:mass.reduce((sum,p,i)=>sum+p*i,0),
    expectedHits:simulation.meanCorrect, duplicates:tickets.length-new Set(signatures).size,
    coverage:portfolio.marketCoverage,doubles:portfolio.counts['1X']+portfolio.counts.X2+portfolio.counts['12'],
    markets:profiles.map(({match,analysis,profile},i)=>{
      const selections=tickets.map(t=>t.picks.find(p=>p.match.id===match.id)?.market)
      return {match,profile,uncertainty:analysis.uncertainty,
        critical:Math.max(0,survivorProbability(masks,tickets.length,i)-exact),
        selections, candidates:scoreScenarios(match,config,analysis).map(c=>({...c,safety:1-c.risk,
          outcomes:singles.filter(outcome=>covers(c.market,outcome))})),
        outcomes:singles.map(outcome=>({outcome,probability:analysis.probability[outcome],
          count:selections.filter(m=>m!==undefined && covers(m,outcome)).length})),
      }
    }),
  }
}
