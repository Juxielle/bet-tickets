import { analyze } from './calculations'
import { ceilingProfile } from './ceilingAudit'
import { portfolioExactHitProbability } from './exactHits'
import { makePick, permitted, validateTicket } from './generator'
import { covers, simulate } from './simulation'
import { markets, singles, type Config, type Match, type Pick, type Ticket } from './types'

export const v9Conservative='V9 · Conservative'
export const v9Controlled='V9 · Diversification contrôlée'

function candidates(match:Match,config:Config) {
  const a=analyze(match,config)
  return markets.map(m=>makePick(match,m,a)).filter((p):p is Pick=>!!p && permitted(p,config))
    .sort((a,b)=>b.probability-a.probability)
}

export function simpleAutopsyBaseline(matches:Match[],config:Config) {
  const options=matches.map(match=>candidates(match,config))
  const picks=options.map(rows=>rows[0])
  if(picks.some(p=>!p)) throw new Error('Baseline impossible : marché admissible manquant.')
  const opportunities=options.flatMap((rows,i)=>rows.slice(1).map(p=>({i,p})))
    .sort((a,b)=>b.p.probability/picks[b.i].probability-a.p.probability/picks[a.i].probability)
  let favorites=picks.filter(p=>p.scenario==='Favori').length
  for(const {i,p} of opportunities) {
    if(favorites>=config.favorites) break
    if(p.scenario==='Favori' && picks[i].scenario!=='Favori') {picks[i]=p;favorites++}
  }
  const ticket=(choices:Pick[],i:number)=>({id:'ticket-'+(i+1),method:config.method,stake:config.stake,picks:choices})
  const baseline=validateTicket(picks,config,[])
  if(baseline) throw new Error('Baseline impossible : '+baseline)
  const result=[ticket(picks,0)]
  for(const {i,p} of opportunities) {
    if(result.length===config.count) break
    const variant=picks.map((pick,j)=>i===j?p:pick)
    if(!validateTicket(variant,config,result)) result.push(ticket(variant,result.length))
  }
  if(result.length!==config.count) throw new Error('Baseline : variations valides insuffisantes.')
  return result
}

function neighborScore(tickets:Ticket[],config:Config) {
  const mass=simulate([tickets],{iterations:1024,seed:config.seed^4283})[0].maximumDistribution
  return [19,18,17].map(n=>mass.slice(n).reduce((s,p)=>s+p,0)).concat(mass.reduce((s,p,i)=>s+p*i,0))
}
function ahead(candidate:number[],current:number[]) {
  const index=candidate.findIndex((v,i)=>Math.abs(v-current[i])>1e-12)
  return index>=0 && candidate[index]>current[index]
}

export function refineAutopsy(initial:Ticket[],matches:Match[],config:Config,controlled:boolean) {
  const lookup=new Map(matches.map(match=>[match.id,{...ceilingProfile(match,config),options:candidates(match,config)}]))
  const byTicket=new Map(initial.map(t=>[t.id,0]))
  const exact=(portfolio:Ticket[])=>portfolioExactHitProbability(portfolio,config)
  let tickets=initial,probability=exact(initial),evaluations=0,swaps=0
  let secondary:number[]|undefined
  const positions=matches.flatMap(match=>initial.flatMap((t,i)=>{
    const j=t.picks.findIndex(p=>p.match.id===match.id && !p.locked)
    return j<0 ? [] : [{id:match.id,i,j}]
  }))
  const coveredMass=(picks:Pick[],id:string)=>{
    const a=lookup.get(id)!.analysis
    return singles.reduce((sum,o)=>sum+(picks.some(p=>p.match.id===id && covers(p.market,o))?a.probability[o]:0),0)
  }
  for(let pass=0;pass<4 && evaluations<120;pass++) {
    let changed=false
    for(const {id,i,j} of positions) {
      const t=tickets[i]
      const pick=t.picks[j]
      const {analysis,profile,options}=lookup.get(id)!
      if(profile==='Stable' || (!controlled && (byTicket.get(t.id)!>=2 || pick.probability>=.75))) continue
      const others=tickets.filter((_,index)=>index!==i)
      const otherPicks=controlled?others.flatMap(t=>t.picks.filter(p=>p.match.id===id)):[]
      const mass=controlled?coveredMass([...otherPicks,pick],id):0
      const allowedLoss=profile==='Piège' || analysis.uncertainty>=.97 ? 0 : .025
      let best=tickets,bestP=probability,bestSecondary=secondary
      for(const option of options) {
        if(evaluations>=120) break
        if(option.market===pick.market || (!controlled && option.probability<pick.probability-.02)) continue
        if(controlled && coveredMass([...otherPicks,option],id)<mass-allowedLoss-1e-12) continue
        const picks=t.picks.map((p,index)=>index===j?option:p)
        if(validateTicket(picks,{...config,stake:t.stake},others)) continue
        const trial=tickets.map((ticket,index)=>index===i?{...ticket,picks}:ticket)
        const value=exact(trial)
        evaluations++
        if(!controlled && value<probability*1.01+1e-12) continue
        if(value>bestP+1e-12) {best=trial;bestP=value;bestSecondary=undefined}
        else if(controlled && Math.abs(value-bestP)<=1e-12) {
          const tie=neighborScore(trial,config)
          bestSecondary ??= neighborScore(best,config)
          if(ahead(tie,bestSecondary)) {best=trial;bestP=value;bestSecondary=tie}
        }
      }
      if(best!==tickets) {
        tickets=best;probability=bestP;secondary=bestSecondary
        byTicket.set(t.id,byTicket.get(t.id)!+1);swaps++;changed=true
      }
      if(evaluations>=120) break
    }
    if(!changed) break
  }
  return {tickets,evaluations,swaps}
}
