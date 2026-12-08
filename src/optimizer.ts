import type { SelectionTrace } from './matchSelection'
import type { LastMileTrace } from './portfolioLastMile'
import type { BuilderTrace } from './longTicketBuilder'
import { marketTrace, type MarketDebugReport, type MarketForce } from './marketTrace'
import { improveMarkets } from './marketSearch'
import { pivotProfile, usesPivots } from './pivots'
import { scenarioMatrix, type ComparableEvidence } from './adaptive'
import { beamPortfolio, budgetFor } from './beam'
import { checkConfig } from './schemas'
import { methods } from './strategies'
import { changePortfolioMethod, generate, makePick, marketRejection, permitted, validateTicket } from './generator'
import { objective } from './portfolio'
import { randomSource } from './random'
import { simulate } from './simulation'
import { defaults, markets, type Config, type Match, type Pick, type SavedSimulation, type SearchStats, type Ticket } from './types'

export const algorithms=['Automatique','Glouton amélioré','Backtracking borné','Recherche locale','Recuit simulé','Beam Search','Beam Search hiérarchique','Recherche taboue','Grand voisinage','Beam Search adaptatif']
export interface OptimizationResult { tickets:Ticket[]; evaluated:number; elapsed:number; algorithm:string; score:number; search?:SearchStats; simulation?:SavedSimulation; builder?:BuilderTrace; lastMile?:LastMileTrace; selection?:SelectionTrace; marketDebug?:MarketDebugReport }
export function optimize(matches:Match[],config:Config, previous?:Ticket[],history?:Map<string,ComparableEvidence>,reportSimulation=true,debug?:{enabled?:boolean;force?:MarketForce;skipMarketRefinement?:boolean}):OptimizationResult {
  config={...defaults,...config}
  const start=performance.now()
  if(previous?.length) {
    if(previous.length>30) throw new Error('Limite de 30 tickets par génération.')
    config={...config,count:previous.length}
  }
  const invalid=checkConfig(config)
  if(invalid || !methods[config.method]) throw new Error(invalid || 'Méthode inconnue.')
  const counter:{count:number;spend?:()=>boolean;stopped?:()=>boolean;candidate?:(valid:boolean)=>void;trace?:ReturnType<typeof marketTrace>}={count:0}
  const trace=debug?.enabled || debug?.force ? marketTrace(matches) : undefined
  counter.trace=trace
  const force=debug?.force
  const forcedMatch=force && matches.find(m=>m.id===force.matchId)
  const forcedPick=force && forcedMatch ? makePick(forcedMatch,force.market) : undefined
  if(force && previous) throw new Error('Le test forcé crée une nouvelle génération.')
  if(force && !forcedPick) throw new Error(forcedMatch ? 'Test forcé impossible : cote absente.' : 'Test forcé impossible : match introuvable.')
  const rejects=forcedPick && marketRejection(forcedPick,config)
  if(rejects) throw new Error('Test forcé impossible : '+rejects)
  const lockedForce=forcedPick && {...forcedPick,locked:true}
  const random=randomSource(config.seed)
  const matrix=scenarioMatrix(matches,config,history)
  const score=objective(matches,config,matrix)
  const size=config.fixed||config.max
  const universal=usesPivots(config)
  const algorithm=force ? (size>=20?6:5) : config.algorithm || ((config.adaptiveMode || universal ? size>=20 : size>20) ? 6 : (config.adaptiveMode || universal ? size>=10 : size>10) ? 9 : config.method===17 ? 1 : config.method===18 ? 2 : config.method===19 ? 3 : config.method===20 ? 4 :
    matches.length<=6 && config.count<=4 ? 2 : 3)
  const useBeam=algorithm===5 || algorithm===6 || algorithm===9 || (size>10 && algorithm!==1)
  const budget=budgetFor(config,size)
  counter.candidate=valid=>{budget.generated++;if(!valid) budget.eliminated++}
  const constrained=useBeam || Boolean(config.timeBudget || config.evaluationBudget || config.computeLevel!==1 || size>10)
  if(constrained) {counter.spend=budget.spend;counter.stopped=()=>!!budget.stop}
  let best:Ticket[]=[]
  let beamCandidates:Ticket[][]=[]
  let initialError:unknown
  try {
    if(useBeam) {
      beamCandidates=beamPortfolio(matches,algorithm===5 && !config.beamWidth ? {...config,beamWidth:24} : config,budget,algorithm===6,previous,[],[],undefined,matrix,lockedForce,trace)
      best=beamCandidates.reduce((a,b)=>score(b)>score(a) ? b : a)
      counter.count=budget.evaluated
    } else best=previous ? changePortfolioMethod(matches,config,previous,counter) : generate(matches,config,[],[],config.count,undefined,counter)
  } catch(error) {
    if(budget.stop) throw new Error(budget.stop+'. Aucun portefeuille complet trouvé.')
    if(useBeam || previous || algorithm!==2 || matches.length>8 || (config.budget && config.stake*config.count>config.budget+1e-9)) throw error
    initialError=error
  }
  const sawForce=(tickets:Ticket[])=>Boolean(force && tickets[0]?.picks.some(p=>p.match.id===force.matchId && p.market===force.market))
  const forceInBeam=sawForce(best)
  if(force && !forceInBeam) throw new Error('Le Beam a perdu le marché forcé.')
  let bestScore=best.length ? score(best) : -Infinity
  const useSimulation=!config.multiMarket && config.adaptiveMode!==4 && (config.method===20 || config.goal===4 || (config.adaptiveMode>=2 && size>=50))
  const simulationCandidates:Ticket[][]=useSimulation && best.length ? [best,...beamCandidates.filter(t=>t!==best)] : []
  const assess=(candidate:Ticket[])=>{
    counter.count++
    const value=score(candidate)
    if(useSimulation && (value>bestScore || (simulationCandidates.length<12 && value>=bestScore-.15))) {
      simulationCandidates.push(candidate)
      const forceAfterLocal=sawForce(best)
  if(force && !forceAfterLocal) throw new Error('La recherche locale a perdu le marché forcé.')
  if(simulationCandidates.length>12) simulationCandidates.splice(1,1)
    }
    if(value>bestScore) {best=candidate;bestScore=value}
    return value
  }
  const groups=matrix.map(({match,analysis:a,scenarios})=>{
    const scores=new Map(scenarios.map(s=>[s.market,s]))
    return markets.map(market=>makePick(match,market,a)).filter((p):p is Pick=>!!p&&permitted(p,config)).map(p=>({
      ...p,explanation:p.explanation+' '+scores.get(p.market)!.explanation+'.'
    }))
  })
  const shortlist=groups.flat()
  if(!previous && algorithm===2 && matches.length<=8) {
    const candidates:Ticket[]=[]
    let visits=0
    const size=config.fixed||config.max
    const min=config.fixed||config.min
    function enumerate(i:number,picks:Pick[]) {
      if((constrained && !budget.spend()) || ++visits>8000 || candidates.length>=250 || picks.length+groups.length-i<min) return
      if(i===groups.length || picks.length===size) {
        counter.count++
        const valid=!validateTicket(picks,config,[])
        counter.candidate?.(valid)
        if(valid) candidates.push({id:'',picks,method:config.method,stake:config.stake})
        return
      }
      for(const pick of groups[i]) {trace?.record(pick,'Backtracking','Proposé');enumerate(i+1,[...picks,pick])}
      enumerate(i+1,picks)
    }
    enumerate(0,[])
    budget.finalists+=candidates.length
    candidates.sort((a,b)=>score([b])-score([a]))
    visits=0
    function combine(start:number,tickets:Ticket[]) {
      if((constrained && !budget.spend()) || ++visits>5000) return
      if(tickets.length===config.count) {assess(tickets);return}
      for(let i=start;i<candidates.length && visits<5000 && !budget.stop;i++) {
        counter.count++
        const ticket=candidates[i]
        if(!validateTicket(ticket.picks,config,tickets)) combine(i+1,[...tickets,{...ticket,id:"ticket-"+(tickets.length+1)}])
      }
    }
    combine(0,[])
  }
  if(!best.length) throw initialError
  if(algorithm!==1 || universal) {
    let current=best
    let currentScore=bestScore
    const universalRanks=universal ? new Map(matrix.map(row=>[row.match.id,pivotProfile(row,config)])) : undefined
    const tabu=new Map<string,number>()
    const byId=new Map(groups.filter(g=>g.length).map(g=>[g[0].match.id,g]))
    if(!debug?.skipMarketRefinement && config.double && shortlist.some(p=>p.market.length>1)) {
      const total=best.reduce((sum,t)=>sum+t.picks.length,0)
      const maxPositions=total<=40 ? 2*total : Math.max(best.length,Math.min(60,Math.floor(9000/total)))
      const refined=improveMarkets(best,config,byId,score,{maxPositions,spend:()=>{
        if(!budget.spend()) return false
        counter.count++
        return true
      },trace,candidate:counter.candidate})
      if(refined.score>bestScore) {
        best=refined.tickets;bestScore=refined.score;current=best;currentScore=bestScore
        if(useSimulation) simulationCandidates.push(best)
      }
    }
    const iterations=config.localIterations || (size<=10 ? Math.min(900,150+config.count*20) : [180,500,1100][config.computeLevel])
    for(let i=0;i<iterations;i++) {
      if(budget.stop || (constrained && !budget.spend())) break
      const ti=Math.floor(random()*current.length)
      const ticket=current[ti]
      const pivotIndices=universal && i%3!==0 ? ticket.picks.flatMap((p,index)=>!p.locked&&universalRanks?.get(p.match.id)?.kind==="Pivot"?[index]:[]) : []
      const pi=pivotIndices.length ? pivotIndices[Math.floor(random()*pivotIndices.length)] : Math.floor(random()*ticket.picks.length)
      const swapIndex=i%4===0 ? Math.floor(random()*current.length) : ti
      const swapped=current[swapIndex]
      const second=Math.floor(random()*swapped.picks.length)
      const swap=swapIndex!==ti
      const blockSwap=(config.adaptiveMode || universal) && size>=40 && swap && i%12===0 ? 3 : 1
      const options=(pivotIndices.length || size>10 && i%2) ? byId.get(ticket.picks[pi].match.id) ?? shortlist : shortlist
      const pick=swap ? swapped.picks[second] : options[pivotIndices.length ? i%options.length : Math.floor(random()*options.length)]
      if(!pick || (size>10 && !swap && pick.scenario==="Surprise" && ticket.picks[pi].scenario!=="Surprise" && pick.probability<ticket.picks[pi].probability) || ticket.picks[pi].locked || (swap && pick.locked)) continue
      const next=current.map((t,j)=>{
        if(j===ti) {
          const picks=t.picks.map((p,k)=>k===pi ? pick : p)
          if(!swap && (algorithm===8 || (algorithm===6 && i%4===0))) {
            const offsets=2+Math.floor(random()*3)
            for(let z=1;z<offsets;z++) {
              const k=(pi+z)%picks.length
              if(k===pi || picks[k].locked) continue
              const choices=byId.get(picks[k].match.id) ?? shortlist
              const replacement=choices[Math.floor(random()*choices.length)]
              if(replacement && !(size>10 && replacement.scenario==="Surprise" && picks[k].scenario!=="Surprise" && replacement.probability<picks[k].probability)) picks[k]=replacement
            }
          }
          if(swap) for(let k=1;k<blockSwap;k++) {
            const index=(pi+k)%picks.length
            const incoming=swapped.picks[(second+k)%swapped.picks.length]
            if(!picks[index].locked && !incoming.locked) picks[index]=incoming
          }
          return {...t,picks}
        }
        if(swap && j===swapIndex) {
          const picks=t.picks.map((p,k)=>k===second ? ticket.picks[pi] : p)
          for(let k=1;k<blockSwap;k++) {
            const index=(second+k)%picks.length
            const incoming=ticket.picks[(pi+k)%ticket.picks.length]
            if(!picks[index].locked && !incoming.locked) picks[index]=incoming
          }
          return {...t,picks}
        }
        return t
      })
      counter.count++
      trace?.record(pick,'Recherche locale','Proposé')
      const invalid=[ti,...(swap?[swapIndex]:[])].map(index=>
        validateTicket(next[index].picks,{...config,stake:next[index].stake},next.filter((_,j)=>j!==index))).find(Boolean)
      counter.candidate?.(!invalid)
      if(invalid) {
        trace?.record(pick,'Recherche locale','Écarté',invalid)
        continue
      }
      const key=next[ti].picks.map(p=>JSON.stringify([p.match.id,p.market])).sort().join('|')
      if(algorithm===7 && (tabu.get(key) ?? -1)>i) continue
      const value=assess(next)
      const temp=.12*(1-i/(size<=10 && !config.localIterations ? 900 : iterations))
      if(value>currentScore || (!config.adaptiveMode && !universal && algorithm===4 && random()<Math.exp((value-currentScore)/temp)) || (!config.adaptiveMode && !universal && algorithm===7 && value>=currentScore-.05)) {
        if(algorithm===7) tabu.set(key,i+15)
        trace?.record(pick,'Recherche locale','Accepté')
        current=next;currentScore=value
      } else trace?.record(pick,'Recherche locale','Écarté','Score insuffisant pour remplacer le choix courant.')
    }
  }
  const forceAfterLocal=sawForce(best)
  if(force && !forceAfterLocal) throw new Error('La recherche locale a perdu le marché forcé.')
  if(simulationCandidates.length>1 && (!budget.stop || (config.adaptiveMode>=2 && size>=50 && budget.evaluated>=budget.limit))) {
    const simulated=simulate(simulationCandidates,{iterations:Math.min(config.simulations,2000),seed:(config.seed ^ 0xAC884031)>>>0})
    const rank=(row:typeof simulated[number],i:number)=>{
      const objectiveValue=score(simulationCandidates[i])
      const near=row.thresholds.reduce((s,t)=>s+(t[0]?.rate??0),0)/row.thresholds.length
      return config.adaptiveMode===1 ? objectiveValue : config.adaptiveMode===2 ? row.any*40+near+objectiveValue*.05 :
        row.any*8+near*.2+objectiveValue*.35
    }
    const choice=simulated.reduce((top,row,i)=>(config.adaptiveMode ? rank(row,i)>rank(simulated[top],top) : row.any>simulated[top].any) ? i : top,0)
    best=simulationCandidates[choice]
    bestScore=score(best)
  }
  const forceInFinal=sawForce(best)
  if(force && !forceInFinal) throw new Error('Le classement final a perdu le marché forcé.')
  const marketDebug=trace?.report(force,force ? {admitted:true,beam:forceInBeam,local:forceAfterLocal,final:forceInFinal} : undefined)
  const summary=reportSimulation ? simulate([best],{iterations:config.simulations,seed:(config.seed ^ 0xD3A27B61)>>>0,denseThresholds:universal})[0] : undefined
  const simulation=summary && {any:summary.any,none:summary.none,iterations:summary.iterations,anyInterval:summary.anyInterval,
    thresholds:summary.thresholds.map(rows=>rows.map(({hits,rate})=>({hits,rate})))}
  return {tickets:best,simulation,marketDebug,evaluated:constrained ? budget.evaluated : counter.count,search:{generated:budget.generated,eliminated:budget.eliminated,finalists:budget.finalists||best.length,peakStates:budget.peakStates,stop:budget.stop},elapsed:performance.now()-start,score:bestScore,algorithm:
    algorithms[algorithm===2 && useBeam ? 9 : algorithm===2 && (matches.length>8 || !!previous) ? 3 : algorithm]}
}
