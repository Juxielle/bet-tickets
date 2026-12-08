import { prepareTemporalReplay } from './temporalForm'
import { analyze } from './calculations'
import { covered, evidenceByProfile, hitStats, type ComparableEvidence } from './adaptive'
import { kickoffCohorts } from './chronology'
import type { HistoricalMatch } from './backtesting'
import { optimize } from './optimizer'
import { mean } from './portfolio'
import { randomSource } from './random'
import { hitThresholds } from './simulation'
import { defaults, singles, type Match, type Ticket } from './types'

export { evidenceByProfile } from './adaptive'
function settled(tickets:Ticket[],games:HistoricalMatch[],size:number) {
  const actual=new Map(games.map(g=>[g.match.id,g.result]))
  const counts=tickets.map(ticket=>ticket.picks.reduce((n,p)=>n+Number(covered(p.market,actual.get(p.match.id)!)),0)).sort((a,b)=>a-b)
  const errors=tickets.flatMap(t=>t.picks.map(p=>{
    const y=Number(covered(p.market,actual.get(p.match.id)!))
    return {brier:(p.probability-y)**2,logLoss:-Math.log(Math.max(1e-12,y?p.probability:1-p.probability))}
  }))
  return {counts,mean:mean(counts),median:(counts[Math.floor((counts.length-1)/2)]+counts[Math.floor(counts.length/2)])/2,
    min:counts[0],max:counts.at(-1)!,accuracy:mean(counts)/size,
    expected:mean(tickets.map(t=>hitStats(t.picks).expected)),
    thresholds:hitThresholds(size).map(hits=>({hits,n:counts.filter(n=>n>=hits).length})),
    brier:mean(errors.map(e=>e.brier)),logLoss:mean(errors.map(e=>e.logLoss))}
}
function marketMetrics(games:HistoricalMatch[]) {
  const scores=games.map(({match,result})=>{
    const a=analyze(match)
    return {brier:singles.reduce((n,k)=>n+(a.probability[k]-Number(k===result))**2,0),
      logLoss:-Math.log(Math.max(1e-12,a.probability[result])),correct:Number(a.favorite===result)}
  })
  return {brier:mean(scores.map(s=>s.brier)),logLoss:mean(scores.map(s=>s.logLoss)),accuracy:mean(scores.map(s=>s.correct))}
}
export function buildFold(matches:Match[],size:number,adaptiveMode:number,history?:Map<string,ComparableEvidence>) {
  const settings={...defaults,adaptiveMode,qualityHistory:1,fixed:size,count:3,overlap:100,exposure:0,
    computeLevel:0,simulations:1000,seed:42}
  return optimize(matches,settings,undefined,history,false).tickets
}
export function walkForward(records:HistoricalMatch[],progress:(fraction:number)=>void=()=>{}) {
  const cohorts=kickoffCohorts(records)
  if(cohorts.length<2) throw new Error('Il faut au moins deux journées datées.')
  const sizes=[10,20,30,40,50]
  let completed=0
  const folds=cohorts.slice(1).map(({date,games})=>{
    const {matches,past,forms}=prepareTemporalReplay(games.map(g=>g.match),records,date)
    const evidence=evidenceByProfile(past)
    const rows=sizes.map(size=>{
      try{
        if(matches.length<size) return {size,error:'Seulement '+matches.length+' matchs simultanés.'}
        const baseline=buildFold(matches,size,0)
        const adaptive=buildFold(matches,size,3,evidence)
        return {size,old:settled(baseline,games,size),next:settled(adaptive,games,size)}
      } catch(error) {return {size,error:error instanceof Error?error.message:String(error)}}
      finally {progress(++completed/((cohorts.length-1)*sizes.length))}
    })
    return {date,forms,training:past.length,learnedProfiles:evidence.size,rows,market:marketMetrics(games),count:games.length}
  })
  const summary=sizes.map(size=>{
    const pairs=folds.flatMap(f=>f.rows.filter(r=>r.size===size).flatMap(r=>r.old && r.next ? [{old:r.old,next:r.next}] : []))
    const sum=(side:'old'|'next')=>{
      const counts=pairs.flatMap(row=>row[side].counts).sort((a,b)=>a-b)
      if(!counts.length) return undefined
      return {n:counts.length,mean:mean(counts),median:(counts[Math.floor((counts.length-1)/2)]+counts[Math.floor(counts.length/2)])/2,
        min:counts[0],max:counts.at(-1)!,expected:mean(pairs.map(r=>r[side].expected)),
        thresholds:hitThresholds(size).map(hits=>({hits,n:counts.filter(n=>n>=hits).length}))}
    }
    const effects=pairs.map(p=>p.next.mean-p.old.mean)
    const rng=randomSource(42)
    const bootstrap=effects.length>=8 ? Array.from({length:2000},()=>mean(effects.map(()=>effects[Math.floor(rng()*effects.length)]))).sort((a,b)=>a-b) : []
    return {size,periods:pairs.length,old:sum('old'),next:sum('next'),interval:bootstrap.length && bootstrap[50]<bootstrap[1950] ? [bootstrap[50],bootstrap[1950]] : undefined}
  })
  return {folds,summary}
}
export type WalkForwardResult=ReturnType<typeof walkForward>
