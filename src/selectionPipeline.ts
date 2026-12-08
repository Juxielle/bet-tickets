import { scenarioMatrix, type ComparableEvidence } from './adaptive'
import { makePick, permitted, validateTicket } from './generator'
import { optimize, type OptimizationResult } from './optimizer'
import { buildLongTickets } from './longTicketBuilder'
import { marketPortfolio } from './multiMarket'
import { checkConfig } from './schemas'
import { covers, simulate } from './simulation'
import { selectMatches, type SelectionStrategy } from './matchSelection'
import { singles, type Config, type Match, type Pick, type Ticket } from './types'

export function optimizeScenarios(matches:Match[],config:Config,history?:Map<string,ComparableEvidence>) {
  return scenarioMatrix(matches,config,history).map(row=>{
    const candidates=row.scenarios.flatMap(s=>{
      const p=makePick(row.match,s.market,row.analysis)
      return p && permitted(p,config)?[{...p,explanation:p.explanation+' '+s.explanation}]:[]
    }).sort((a,b)=>pickRating(b)-pickRating(a))
    return {...row,candidates}
  })
}
const pickRating=(p:Pick)=>p.probability+.045*Math.tanh(Math.log(p.odds*p.probability))

export function allocateScenarios(rows:ReturnType<typeof optimizeScenarios>,config:Config,previous?:Ticket[],
  history?:Map<string,ComparableEvidence>) {
  const matches=rows.map(r=>r.match)
  const fallback=()=>optimize(matches,config,previous,history,false).tickets
  const count=previous?.length ?? config.count
  if(previous || rows.some(r=>!r.candidates.length)) return fallback()
  let base=rows.map(r=>r.candidates[0])
  let favorites=base.filter(p=>p.scenario==='Favori').length
  const replacements=rows.flatMap((r,i)=>r.candidates.filter(p=>p.scenario==='Favori' && base[i].market!==p.market)
    .map(p=>({i,p,loss:pickRating(base[i])-pickRating(p)}))).sort((a,b)=>a.loss-b.loss)
  for(const {i,p} of replacements) {
    if(favorites>=config.favorites) break
    if(base[i].scenario==='Favori') continue
    base=base.map((q,j)=>i===j?p:q)
    favorites++
  }
  if(validateTicket(base,config,[])) return fallback()
  const tickets:Ticket[]=[{id:'ticket-1',picks:base,stake:config.stake,method:config.method}]
  if(count===1) return tickets
  // The first ticket is a high-probability anchor. All subsequent tickets share the selected set.
  while(tickets.length<count) {
    const all=rows.map((r,i)=>{
      const markets=tickets.map(t=>t.picks[i].market)
      return r.candidates.map(p=>{
        const already=markets.filter(m=>m===p.market).length
        const gain=singles.reduce((s,o)=>s+(covers(p.market,o) && !markets.some(m=>covers(m,o))?r.analysis.probability[o]:0),0)
        return {i,p,merit:pickRating(p)-pickRating(base[i])+.16*gain-.055*already/tickets.length}
      }).filter(v=>v.p.market!==base[i].market)
    }).flat().sort((a,b)=>b.merit-a.merit || a.i-b.i)
    let selected:Pick[]|undefined
    for(const {i,p} of all) {
      const picks=base.map((q,j)=>i===j?p:q)
      if(!validateTicket(picks,config,tickets)) {selected=picks;break}
    }
    if(!selected) for(const [i,a] of all.slice(0,24).entries()) {
      const b=all.slice(i+1).find(b=>a.i!==b.i && !validateTicket(base.map((p,j)=>j===a.i?a.p:j===b.i?b.p:p),config,tickets))
      if(b) {selected=base.map((p,j)=>j===a.i?a.p:j===b.i?b.p:p);break}
    }
    if(!selected) return fallback()
    tickets.push({id:'ticket-'+(tickets.length+1),picks:selected,stake:config.stake,method:config.method})
  }
  return tickets
}

export function checkFixedSelection(config:Config,count=config.count) {
  const invalid=checkConfig(config)
  if(invalid) throw new Error(invalid)
  if(!config.fixed) throw new Error('V13 nécessite une taille fixe.')
  if(count>1 && (config.overlap<100 || (config.overlapCount>0 && config.overlapCount<config.fixed) ||
    (config.exposure>0 && config.exposure<count))) {
    throw new Error('V13 partage le même ensemble de matchs avec tous les tickets. Autorisez 100 % de matchs communs et une exposition suffisante.')
  }
  if(config.budget && config.stake*count>config.budget+1e-9) throw new Error('Budget total dépassé.')
}

export function optimizeMatchSelection(matches:Match[],config:Config,strategy:SelectionStrategy,progressive=false,
  previous?:Ticket[],history?:Map<string,ComparableEvidence>):OptimizationResult {
  const start=performance.now()
  const settings={...config,count:previous?.length ?? config.count}
  checkFixedSelection(settings)
  const locked=new Set(previous?.flatMap(t=>t.picks.filter(p=>p.locked).map(p=>p.match.id)))
  if(locked.size>settings.fixed) throw new Error('Trop de matchs verrouillés pour l’ensemble V13.')
  const selected=selectMatches(matches,settings.fixed,settings,strategy,{required:locked})
  const matrix=optimizeScenarios(selected.matches,settings,history)
  // The progressive allocator can only extend inside the chosen set.
  const progressiveResult=progressive ? buildLongTickets(selected.matches,settings,1,history,previous,'strict',false):undefined
  const tickets=progressiveResult?.tickets ?? allocateScenarios(matrix,settings,previous,history)
  const [sim]=simulate([tickets],{iterations:settings.simulations,seed:settings.seed^22191})
  const score=marketPortfolio(tickets,new Map(matrix.map(r=>[r.match.id,r]))).expected
  return {...progressiveResult,tickets,selection:selected.trace,algorithm:'V13 · '+strategy+(progressive?' · progressive':''),
    score,elapsed:performance.now()-start,evaluated:progressiveResult?.evaluated ?? 0,
    simulation:{any:sim.any,none:sim.none,iterations:sim.iterations,anyInterval:sim.anyInterval,
      thresholds:sim.thresholds.map(ts=>ts.map(({hits,rate})=>({hits,rate})))}}
}
