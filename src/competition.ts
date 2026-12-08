import { optimize } from './optimizer'
import { portfolioMetrics } from './portfolio'
import { simulate } from './simulation'
import { methods } from './strategies'
import type { Config, Match } from './types'

export function compete(matches:Match[],config:Config,ids:number[],progress?:(value:number)=>void) {
  const start=performance.now()
  const portfolios=[]
  const errors:{method:number;message:string}[]=[]
  const unique=[...new Set(ids)]
  if(!unique.length || unique.some(id=>!methods[id])) throw new Error('Sélectionnez des méthodes valides.')
  for(const method of unique) {
    try { portfolios.push({method,...optimize(matches,{...config,method})}) }
    catch(error) { errors.push({method,message:error instanceof Error ? error.message : String(error)}) }
    progress?.((portfolios.length+errors.length)/unique.length*.7)
  }
  const simulations=portfolios.length ? simulate(portfolios.map(p=>p.tickets),{iterations:config.simulations,seed:config.seed},p=>progress?.(.7+p*.3)) : []
  return {pool:matches,config,errors,elapsed:performance.now()-start,rows:portfolios.map((p,i)=>({...p,metrics:portfolioMetrics(p.tickets),simulation:simulations[i]}))}
}
export type CompetitionResult = ReturnType<typeof compete>
