import { covered } from './adaptive'
import { analyze } from './calculations'
import { exposure } from './portfolio'
import { randomSource } from './random'
import type { Market, Match, Single, Ticket } from './types'

export const hitThresholds=(size:number)=>[...new Set([Math.ceil(size*.8-1e-9),Math.ceil(size*.9-1e-9),size])]
export const denseHitThresholds=(size:number)=>Array.from({length:size-Math.ceil(size*.8)+1},(_,i)=>Math.ceil(size*.8)+i)
export interface SimulationConfig { iterations:number; seed:number; batchSize?:number; denseThresholds?:boolean }
export const simulationLevels=[{label:'Rapide',iterations:1000},{label:'Standard',iterations:5000},{label:'Approfondie',iterations:30000}]
const masks:Record<Market,number>={'1':1,X:2,'2':4,'1X':3,X2:6,'12':5}
export function wilson(wins:number,n:number) {
  const p=wins/n
  const z=1.95996398454
  const denominator=1+z*z/n
  const center=(p+z*z/(2*n))/denominator
  const half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/denominator
  return [Math.max(0,center-half),Math.min(1,center+half)] as const
}
export const covers = covered
export type OutcomeModel = (matches:Match[],random:()=>number)=>()=>Single[]
export const independentModel:OutcomeModel = (matches,random) => {
  const probabilities=matches.map(m=>analyze(m).probability)
  return ()=>probabilities.map(p=>{
    const u=random()
    return u<p['1'] ? '1' : u<p['1']+p.X ? 'X' : '2'
  })
}
export function simulate(portfolios:Ticket[][],config:SimulationConfig,progress?:(fraction:number)=>void,model=independentModel) {
  if(!Number.isInteger(config.iterations) || config.iterations<1 || config.iterations>100000 || !Number.isSafeInteger(config.seed)) throw new Error('Paramètres de simulation invalides.')
  if(!portfolios.length || portfolios.some(p=>!p.length || p.some(t=>!t.picks.length))) throw new Error('La simulation nécessite des tickets avec des sélections.')
  const snapshots=new Map<string,Match>()
  for(const ticket of portfolios.flat()) for(const pick of ticket.picks) {
    if(!snapshots.has(pick.match.id)) snapshots.set(pick.match.id,pick.match)
  }
  const matches=[...snapshots.values()]
    .sort((a,b)=>a.id.localeCompare(b.id))
  const draw=model(matches,randomSource(config.seed))
  const positions=new Map(matches.map((m,i)=>[m.id,i]))
  const compiled=portfolios.map(ts=>ts.map(t=>({
    indices:Uint32Array.from(t.picks,p=>positions.get(p.match.id)!),
    masks:Uint8Array.from(t.picks,p=>masks[p.market])
  })))
  const outcomes=new Uint8Array(matches.length)
  const batch=Math.max(1,Math.min(4096,config.batchSize || 256))
  const payouts=portfolios.map(ts=>ts.map(t=>t.stake*t.picks.reduce((s,p)=>s*p.odds,1)))
  const totals=portfolios.map(ts=>({wins:ts.map(()=>0),uniqueWins:ts.map(()=>0),distribution:Array<number>(ts.length+1).fill(0),correct:0,gross:0,perTicket:ts.map(t=>new Uint32Array(t.picks.length+1)),hits:Array<number>(Math.max(...ts.map(t=>t.picks.length))+1).fill(0),maximum:Array<number>(Math.max(...ts.map(t=>t.picks.length))+1).fill(0)}))
  for(let i=0;i<config.iterations;i++) {
    const drawn=draw()
    for(let j=0;j<drawn.length;j++) outcomes[j]=masks[drawn[j]]
    compiled.forEach((portfolio,k)=>{
      const total=totals[k]
      let won=0, maximum=0, winner=-1
      portfolio.forEach((ticket,j)=>{
        let hits=0
        for(let k=0;k<ticket.indices.length;k++) hits+=Number(!!(outcomes[ticket.indices[k]] & ticket.masks[k]))
        total.hits[hits]++
        maximum=Math.max(maximum,hits)
        total.perTicket[j][hits]++
        total.correct+=hits
        if(hits===ticket.indices.length) {
          total.wins[j]++
          won++
          winner=j
          total.gross+=payouts[k][j]
        }
      })
      if(won===1) total.uniqueWins[winner]++
      total.distribution[won]++
      total.maximum[maximum]++
    })
    if((i+1)%batch===0 || i+1===config.iterations) progress?.((i+1)/config.iterations)
  }
  const n=config.iterations
  return totals.map((total,k)=>{
    const tickets=portfolios[k]
    const cost=tickets.reduce((s,t)=>s+t.stake,0)
    const rows=exposure(tickets).sort((a,b)=>b.count-a.count)
    const coverageRows=matches.filter(m=>tickets.some(t=>t.picks.some(p=>p.match.id===m.id))).flatMap(m=>{
      const a=analyze(m)
      return (['1','X','2'] as const).map(outcome=>({match:m,outcome,probability:a.probability[outcome],
        count:rows.filter(r=>r.pick.match.id===m.id && covers(r.pick.market,outcome)).reduce((s,r)=>s+r.count,0)}))
    })
    const thresholds=total.perTicket.map((histogram,j)=>(config.denseThresholds ? denseHitThresholds : hitThresholds)(tickets[j].picks.length).map(hits=>{
      const win=histogram.slice(hits).reduce((sum,n)=>sum+n,0)
      return {hits,rate:win/n,interval:wilson(win,n)}
    }))
    return {thresholds,tickets:total.wins.map(w=>w/n),ticketIntervals:total.wins.map(w=>wilson(w,n)),anyInterval:wilson(n-total.distribution[0],n),iterations:n,
      uniqueWins:total.uniqueWins.map(w=>w/n),maximumDistribution:total.maximum.map(w=>w/n),correctDistribution:total.hits.map(w=>w/(n*tickets.length)),distribution:total.distribution.map(w=>w/n),none:total.distribution[0]/n,
      any:1-total.distribution[0]/n,multiple:1-(total.distribution[0]+total.distribution[1])/n,
      meanCorrect:total.correct/(n*tickets.length),returnRate:cost ? total.gross/(n*cost)-1 : null,coverage:coverageRows}
  })
}
export type SimulationResult = ReturnType<typeof simulate>[number]
