import { validateTicket } from './generator'
import type { MarketTrace } from './marketTrace'
import type { Config,Pick,Ticket } from './types'

interface SearchOptions {
  spend:()=>boolean
  maxPositions?:number
  trace?:MarketTrace
  candidate?:(valid:boolean)=>void
}
export function improveMarkets(initial:Ticket[],config:Config,optionsByMatch:Map<string,Pick[]>,grade:(tickets:Ticket[])=>number,options:SearchOptions) {
  let current=initial
  let score=grade(initial)
  const positions=Array.from({length:Math.max(0,...initial.map(t=>t.picks.length))},(_,j)=>
    initial.flatMap((t,i)=>j<t.picks.length ? [{i,j}] : [])).flat()
  let visited=0
  for(let pass=0;pass<2;pass++) {
    let improved=false
    for(const {i,j} of positions) {
      const ticket=current[i]
      const selected=ticket.picks[j]
      if(selected.locked) continue
      if(visited++>=(options.maxPositions ?? Infinity)) return {tickets:current,score}
      let best=selected
      let bestScore=score
      const others=current.filter((_,position)=>position!==i)
      for(const candidate of optionsByMatch.get(selected.match.id) ?? []) {
        if(candidate.market===selected.market) continue
        if(!options.spend()) return {tickets:current,score}
        options.trace?.record(candidate,'Recherche locale','Proposé')
        const picks=ticket.picks.map((p,index)=>index===j?candidate:p)
        const invalid=validateTicket(picks,{...config,stake:ticket.stake},others)
        options.candidate?.(!invalid)
        if(invalid) {options.trace?.record(candidate,'Recherche locale','Écarté',invalid);continue}
        const evaluated=grade(current.map((t,index)=>index===i?{...t,picks}:t))
        if(evaluated>bestScore+1e-10) {best=candidate;bestScore=evaluated}
        else options.trace?.record(candidate,'Recherche locale','Écarté','Le remplacement n’améliore pas le score à cette étape.')
      }
      if(best!==selected) {
        options.trace?.record(best,'Recherche locale','Accepté')
        current=current.map((t,index)=>index===i?{...t,picks:t.picks.map((p,k)=>k===j?best:p)}:t)
        score=bestScore;improved=true
      }
    }
    if(!improved) break
  }
  return {tickets:current,score}
}
